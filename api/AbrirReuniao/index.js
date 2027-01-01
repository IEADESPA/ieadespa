// AbrirReuniao
// Motor único de sessão, reaproveitado por QUALQUER órgão (Assembleia, CLI,
// Diretoria, CEI, Conselho Fiscal — ver GetOrgaos). Prioridade em vez de trava
// global: a Assembleia Geral é exclusiva (órgão soberano do Regimento) — enquanto
// ela está aberta, nada mais abre, e ela não abre se já houver outra reunião em
// andamento.
//
// Os demais órgãos travam por SOBREPOSIÇÃO REAL DE PESSOAS, não por "mesmo
// órgão": a CLI tem composição mista (Regimento Art. 15 — Diretoria + Conselho
// Fiscal + CEI + Dirigentes entram por Função, Assentos) e comparecimento
// obrigatório (Art. 27 — faltas consecutivas tiram o assento), então não dá
// pra abrir a reunião da CLI ao mesmo tempo que a da Diretoria: quem está nas
// duas seria contado como falta numa delas só por causa do horário, não por
// ausência de verdade. Calculado a partir de shared/universo.js (o mesmo motor
// que decide quem falta quando a reunião encerra), não de uma tabela de
// prioridade configurada à mão — cobre qualquer composição futura sozinho.
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { universoDoOrgao, lugaresDoOrgao, pelaEstrutura } = require("../shared/universo");
const { resolverOrgao, membroAutorizadoNoOrgaoLocal } = require("../shared/escopo");
const afm = require("../shared/afm");
const { hojeBrasilia, HOJE_BRASILIA_SQL } = require("../shared/dataBrasilia");
const juntarFichasDb = require("../shared/juntarFichasDb");
const { recusaDaReuniaoGeral } = require("../shared/reunioesDaGeral");

function chaveOrgao(row) {
  return row.orgaoId ? `central:${row.orgaoId}` : `local:${row.orgaoLocalId}`;
}

module.exports = async function (context, req) {
  const usuario = auth.exigirAlgumaPermissao(req, context, ["reunioes", "assembleia", "cli"]);
  if (!usuario) return;

  const { orgaoId, orgaoLocalId, descricao, senhaAcesso, sessaoId: sessaoConvocadaId, tipoSessao } = req.body || {};
  const usuarioId = usuario.membroId;

  const pool = await getPool();

  // Assembleia Geral não abre na hora (Art. 20 — precisa de Edital com
  // antecedência): quem cria a linha é ConvocarAssembleia, aqui só transiciona
  // uma convocação existente (CONVOCADA) pra ABERTA, no dia previsto ou depois.
  if (sessaoConvocadaId) {
    const naoE = recusaDaReuniaoGeral(usuario, { sigla: "ASSEMBLEIA_GERAL" });
    if (naoE) { context.res = naoE; return; }
    if (!senhaAcesso) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a senha de acesso pra Portaria." } };
      return;
    }
    const convocadaResult = await pool.request().input("id", sql.Int, sessaoConvocadaId).query(`
      SELECT s.SessaoId AS sessaoId, s.OrgaoId AS orgaoId, s.Status AS status,
             CONVERT(varchar(10), s.DataPrevista, 120) AS dataPrevista, o.Sigla AS sigla, o.Nome AS nome
      FROM Sessoes s JOIN Orgaos o ON o.OrgaoId = s.OrgaoId WHERE s.SessaoId = @id`);
    const convocada = convocadaResult.recordset[0];
    if (!convocada || convocada.status !== "CONVOCADA") {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Convocação não encontrada ou já iniciada." } };
      return;
    }
    const hoje = hojeBrasilia();
    if (convocada.dataPrevista > hoje) {
      const [ano, mes, dia] = convocada.dataPrevista.split("-");
      context.res = { status: 200, body: { sucesso: false, mensagem: `Ainda não chegou a data prevista — aguarde ${dia}/${mes}/${ano}.` } };
      return;
    }

    const qualquerAberta = await pool.request().query(`SELECT TOP 1 1 AS x FROM Sessoes WHERE Status = 'ABERTA'`);
    if (qualquerAberta.recordset.length > 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Já existe outra reunião em andamento — encerre-a antes de abrir a Assembleia Geral (ela é exclusiva)." } };
      return;
    }

    // FASE 10, v10.1b passo 6 (decisão do responsável, 13/11/2026): não abrir a assembleia geral com cadastro repetido ou com o número a acertar pendente — a mesma
    // pessoa com duas fichas votaria duas vezes. O sistema AVISA e pede a confirmação de quem abre; a escolha fica na trilha (shared/juntarFichasDb.js).
    const pendCadastro = await juntarFichasDb.contarPendenciasGerais(() => pool.request());
    const alertaCadastro = juntarFichasDb.textoDoAlerta(pendCadastro);
    if (alertaCadastro.precisaConfirmar && !(req.body && req.body.confirmarCadastrosPendentes === true)) {
      context.res = { status: 200, body: { sucesso: false, precisaConfirmar: true, mensagem: alertaCadastro.mensagem, contagem: pendCadastro } };
      return;
    }

    await pool.request().input("id", sql.Int, sessaoConvocadaId).input("senha", sql.NVarChar(50), senhaAcesso)
      .query(`UPDATE Sessoes SET Status = 'ABERTA', SenhaAcesso = @senha, DataSessao = ${HOJE_BRASILIA_SQL} WHERE SessaoId = @id`);

    await registrarAuditoria({ tabela: "Sessoes", registroId: Number(sessaoConvocadaId), acao: "Iniciou Assembleia convocada", usuarioId,
      ...(alertaCadastro.precisaConfirmar ? { dadosDepois: { abriuComCadastrosPendentes: pendCadastro } } : {}) });

    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: { sucesso: true, mensagem: `✅ Assembleia iniciada!\nSenha: ${senhaAcesso}`, sessaoId: Number(sessaoConvocadaId) }
    };
    return;
  }

  if ((!orgaoId && !orgaoLocalId) || !descricao || !senhaAcesso) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Campos obrigatórios: órgão (central ou territorial), descricao, senhaAcesso." } };
    return;
  }

  const resolvido = await resolverOrgao(pool, sql, { orgaoId, orgaoLocalId });
  if (!resolvido.valido) {
    context.res = { status: 200, body: { sucesso: false, mensagem: resolvido.mensagem } };
    return;
  }
  const orgao = { orgaoId: resolvido.orgaoId, orgaoLocalId: resolvido.orgaoLocalId, sigla: resolvido.sigla, nome: resolvido.nome, nivel: resolvido.nivel, referenciaId: resolvido.referenciaId };
  const naoE = recusaDaReuniaoGeral(usuario, orgao);
  if (naoE) { context.res = naoE; return; }
  if (orgao.sigla === "ASSEMBLEIA_GERAL") {
    context.res = { status: 200, body: { sucesso: false, mensagem: "A Assembleia Geral precisa ser convocada com antecedência (Edital) antes de ser iniciada — use \"Convocar Assembleia\"." } };
    return;
  }
  // v3.6.2 — só quem tem Lideranca (Papel+Escopo) vinculada àquele órgão
  // territorial pode abrir reunião nele (ou GLOBAL) — não é mais só ter a
  // permissão genérica "reunioes".
  if (orgao.orgaoLocalId && !(await membroAutorizadoNoOrgaoLocal(pool, sql, usuarioId, orgao.orgaoLocalId))) {
    context.res = { status: 200, body: { sucesso: false, mensagem: `Você não tem vínculo com o órgão territorial ${orgao.nome}.` } };
    return;
  }

  // v8.1 — a reunião da CLI diz o tipo (shared/afm.js, TIPOS_SESSAO_CLI): Ordinária e Sessão Magna da AFM contam para as 3 faltas (Estatuto Art. 27; Regimento Art. 69);
  // Extraordinária não. Sem tipo informado vale Ordinária (a mensal, o caso comum). Os demais órgãos não têm tipo.
  // (revisão) o tipo é obrigatório na CLI (nada de "Ordinária" por omissão).
  let tipo = "ORDINARIA";
  if (orgao.sigla === "CLI") {
    if (typeof tipoSessao !== "string" || !Object.prototype.hasOwnProperty.call(afm.TIPOS_SESSAO_CLI, tipoSessao)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Escolha o tipo da reunião da CLI: Ordinária, Extraordinária, Sessão Magna da AFM ou Seminário de novembro." } };
      return;
    }
    tipo = tipoSessao;
    // Trava 8-B — Regimento Art. 70 §1º: o Seminário Anual é no último domingo de novembro (aberto em outro mês, deixaria de contar a falta da CLI)
    if (tipo === "SEMINARIO_AFM" && Number(hojeBrasilia().slice(5, 7)) !== 11) {
      context.res = { status: 422, body: { sucesso: false, mensagem: "O Seminário Anual de Obreiros é em novembro (Regimento, Art. 70 §1º). Em outro mês, abra como Ordinária ou Sessão Magna." } };
      return;
    }
    // Uma reunião que conta falta por dia (Regimento Art. 79, III, b: a reunião da CLI ou da AFM é no último domingo): a segunda no mesmo dia daria duas faltas à mesma pessoa.
    if (afm.TIPOS_SESSAO_CLI[tipo].contaFaltas) {
      const jaHoje = await pool.request().input("orgaoId", sql.Int, orgao.orgaoId)
        .query(`SELECT TOP 1 1 AS x FROM Sessoes WHERE OrgaoId = @orgaoId AND ContaFaltasCLI = 1 AND DataSessao = ${HOJE_BRASILIA_SQL}`);
      if (jaHoje.recordset.length) {
        context.res = { status: 422, body: { sucesso: false, mensagem: "Já houve hoje uma reunião da CLI que conta falta. Outra no mesmo dia, abra como Extraordinária (ou marque a anterior como \"não conta falta\", se foi aberta por engano)." } };
        return;
      }
    }
  }
  const contaFaltasCLI = orgao.sigla === "CLI" && afm.TIPOS_SESSAO_CLI[tipo].contaFaltas;
  const magnaAFM = orgao.sigla === "CLI" && afm.TIPOS_SESSAO_CLI[tipo].magna;

  const assembleiaAberta = await pool.request().query(
    `SELECT TOP 1 1 AS x FROM Sessoes s JOIN Orgaos o ON o.OrgaoId = s.OrgaoId WHERE s.Status = 'ABERTA' AND o.Sigla = 'ASSEMBLEIA_GERAL'`
  );
  if (assembleiaAberta.recordset.length > 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "A Assembleia Geral está em andamento — nenhuma outra reunião pode ser aberta até ela encerrar." } };
    return;
  }

  // v8.1 — na Sessão Magna a turma da Academia também está na sala: o conflito considera os dois públicos.
  const universoNovo = await universoDoOrgao(pool, orgao, { magnaAFM });
  // #282 — o órgão central formado por cadeiras (Diretoria, Conselho Fiscal, CEI, Conselho Consultivo) só se reúne com alguém valendo. A CLI e o Colégio de
  // Dirigentes têm composição calculada, e o órgão local, a do território: abrem como sempre.
  if (orgao.orgaoId && orgao.sigla !== "CLI" && orgao.sigla !== "COLEGIO_DIRIGENTES" && !universoNovo.length) {
    // #227 — os nomes da Diretoria e do Conselho Fiscal se põem na Estrutura; os dos outros órgãos, em Órgãos
    // quem está no cargo mas não conta (a ficha a completar, sem comunhão): a mensagem é outra, porque o nome já está posto
    const { titulares } = await lugaresDoOrgao(pool, orgao, hojeBrasilia());
    const aCompletar = titulares.filter(m => m.situacaoMembro === "ARROLAMENTO").map(m => m.nome);
    const mensagem = aCompletar.length
      ? `A reunião não abre: quem está no cargo no órgão ${orgao.nome} ainda não conta. A ficha está a completar: ${aCompletar.join(", ")}. Complete em Membros e tente de novo.`
      : titulares.length ? `A reunião não abre: quem está no cargo no órgão ${orgao.nome} não conta na reunião hoje. Confira em Membros a situação de cada um.`
      : pelaEstrutura(orgao.sigla)
      ? `A reunião não abre: ${orgao.sigla === "CONSELHO_FISCAL" ? "nenhum titular" : "ninguém"} do órgão ${orgao.nome} está no cargo hoje. Veja no Painel da Estrutura os cargos vagos e ponha os nomes. Se já foram postos, confira se algum espera a confirmação ou ainda não começou.`
      : `A reunião não abre: ${orgao.sigla === "CEI" ? "nenhum titular" : "ninguém"} tem cadeira valendo hoje no órgão ${orgao.nome}. Ponha os nomes em Órgãos, na parte "Cadeiras (Assentos)", e tente de novo.`;
    context.res = { status: 200, body: { sucesso: false, mensagem } };
    return;
  }

  // A partir daqui orgao.sigla nunca é ASSEMBLEIA_GERAL (tratada acima, via
  // convocação) — trava só por sobreposição real de pessoas entre órgãos.
  const abertasResult = await pool.request().query(`
    SELECT s.OrgaoId AS orgaoId, s.OrgaoLocalId AS orgaoLocalId, COALESCE(o.Sigla, ol.Sigla) AS sigla, COALESCE(o.Nome, ol.Nome) AS nome,
           ol.Nivel AS nivel, ol.ReferenciaId AS referenciaId, s.TipoSessao AS tipoSessao, CONVERT(varchar(10), s.DataSessao, 120) AS dataSessao
    FROM Sessoes s
    LEFT JOIN Orgaos o ON o.OrgaoId = s.OrgaoId
    LEFT JOIN OrgaosLocais ol ON ol.OrgaoLocalId = s.OrgaoLocalId
    WHERE s.Status = 'ABERTA'`);
  if (abertasResult.recordset.length > 0) {
    const idsNovo = new Set(universoNovo.map(m => m.membroId));
    for (const sessaoAberta of abertasResult.recordset) {
      const mesmoOrgao = chaveOrgao(sessaoAberta) === chaveOrgao(orgao);
      const universoExistente = mesmoOrgao ? universoNovo : await universoDoOrgao(pool, sessaoAberta, { dia: sessaoAberta.dataSessao, magnaAFM: sessaoAberta.sigla === "CLI" && ["MAGNA_AFM", "SEMINARIO_AFM"].includes(sessaoAberta.tipoSessao) });
      const conflito = universoExistente.find(m => idsNovo.has(m.membroId));
      if (conflito) {
        context.res = {
          status: 200,
          body: {
            sucesso: false,
            mensagem: mesmoOrgao
              ? `Já existe uma reunião ABERTA do ${orgao.nome}. Encerre-a antes de abrir outra.`
              : `Não dá pra abrir: ${conflito.nome} participa tanto do ${orgao.nome} quanto do ${sessaoAberta.nome}, que já está com reunião aberta. Encerre-a antes (senão essa pessoa levaria falta numa das duas só por causa do horário).`
          }
        };
        return;
      }
    }
  }

  const result = await pool.request()
    .input("orgaoId", sql.Int, orgao.orgaoId)
    .input("orgaoLocalId", sql.Int, orgao.orgaoLocalId)
    .input("descricao", sql.NVarChar(200), descricao)
    .input("senha", sql.NVarChar(50), senhaAcesso)
    .input("tipo", sql.NVarChar(30), tipo)
    .input("conta", sql.Bit, contaFaltasCLI)
    .query(`
      INSERT INTO Sessoes (OrgaoId, OrgaoLocalId, Descricao, DataSessao, Status, SenhaAcesso, TipoSessao, ContaFaltasCLI)
      OUTPUT INSERTED.SessaoId
      VALUES (@orgaoId, @orgaoLocalId, @descricao, ${HOJE_BRASILIA_SQL}, 'ABERTA', @senha, @tipo, @conta)
    `);
  const sessaoId = result.recordset[0].SessaoId;

  await registrarAuditoria({
    tabela: "Sessoes",
    registroId: sessaoId,
    acao: "Abriu reunião",
    usuarioId,
    dadosDepois: { descricao, orgaoId: orgao.orgaoId, orgaoLocalId: orgao.orgaoLocalId, orgaoSigla: orgao.sigla, tipoSessao: orgao.sigla === "CLI" ? tipo : undefined }
  });

  context.res = {
    status: 201,
    headers: { "Content-Type": "application/json" },
    body: { sucesso: true, mensagem: `✅ Reunião aberta!\nSenha: ${senhaAcesso}`, sessaoId }
  };
};
