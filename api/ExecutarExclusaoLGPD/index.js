// ExecutarExclusaoLGPD — Encarregado de Dados executa o direito de exclusão
// (LGPD Art. 18, VI). Exige a permissão "protecaodedados" E o nível GERAL.
//
// Não é um DELETE de verdade: como o Regimento (Processo Disciplinar, Assentos,
// Consagrações etc.) depende do MembroId para funcionar e o próprio README exige
// que "nenhuma atualização pode apagar dados reais" (seção 2.4), a exclusão aqui
// é uma ANONIMIZAÇÃO dos dados de contato coletados por consentimento (Telefone/
// E-mail/Endereço, v0.2) — os dados cadastrais/disciplinares ficam, com base legal
// em cumprimento de obrigação legal e exercício regular de direitos (Art. 16, I e II).
// POST /api/lgpd/dpo/solicitacoes/{id}/excluir  body: { respostaTexto? }
//
// GERAL: anonimiza a ficha de QUALQUER membro (irreversível), então não basta a permissão: só o papel Global com escopo de todas as congregações (shared/escopoRotas.js).
// Só executa solicitação EM ABERTO (PENDENTE ou EM_ANALISE): uma já ATENDIDA ou NEGADA não é executada (a negada tem de ser reaberta antes, em ResponderSolicitacaoLGPD).
// A anonimização, as revogações de consentimento e o fechamento da solicitação ficam numa transação só — ou tudo, ou nada — e a solicitação é "tomada" com UPDATE
// condicional, então duas execuções ao mesmo tempo não anonimizam duas vezes.
//
// Trava 7-B (20/10/2026) — check-in infantil e consentimento do responsável, na MESMA transação:
//   - a saúde da criança (alergia/condição): a linha de CheckinInfantilSaude sai e as cópias nos registros de check-in são esvaziadas (o gatilho TR_CheckinRegistros_Protegido deixa
//     mudar só as colunas de saúde; é a mesma regra de checkinInfantilDb.apagarSaudeDoMenor, aqui dentro da transação). Vale para quem for o titular: quem já fez 18 anos e
//     ainda tinha sobra também a perde;
//   - os consentimentos do responsável sobre o menor (IMAGEM e SAUDE_CRACHA) que ainda concedem ganham a linha de revogação (menoresConsentimentoDb.revogarNaExclusaoLgpd);
//   - o titular adulto que aparece como autorizado a retirar uma criança (CheckinInfantilAutorizados.AutorizadoMembroId) tem essas autorizações revogadas (RevogadoEm; nada se apaga).
// O registro de custódia (quem trouxe e quem retirou cada criança, a que horas, de qual sala) NÃO se apaga nem se anonimiza aqui: é prova guardada por 5 anos (PoliticasRetencao,
// migração 145) e a rotina diária o anonimiza no fim do prazo.
//
// v7.11 — cuidado pastoral, na MESMA transação: as notas pastorais sobre o titular (e o registro de quem as abriu) são apagadas, os acompanhamentos sobre ele são encerrados e
// perdem a identificação, e os pedidos de oração que ele fez perdem o texto e o nome (cuidadoPastoralDb.exclusaoLgpd).
//
// v7.12 — comunicação, na MESMA transação: o histórico de consentimento (canal × categoria) é apagado, o registro de entrega dos comunicados perde o nome (o que ainda estava na
// fila é cancelado), e as preferências de aviso e os aparelhos inscritos para aviso no celular saem (antes ficavam).
//
// v7.14 — identidade visual, na MESMA transação: as sugestões de tema e as artes perdem o nome; a sugestão que não foi finalista perde também o texto; a imagem da arte que não
// foi a escolhida sai (o arquivo é apagado do armazenamento depois da transação). As contagens, os finalistas e a identidade escolhida ficam.
//
// FASE 10, Estrutura (o portão de 15/12/2026, I-5), na MESMA transação: o texto guardado dos termos de posse da pessoa perde o CPF e o endereço da qualificação
// (as cláusulas que ela aceitou, o mandato e as assinaturas ficam; estruturaTermoDb.exclusaoLgpd).
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { desfazerTransacao } = require("../shared/transacao");
const storage = require("../shared/storage");
const { LIMPAR_ENDERECO_LINHAS } = require("../shared/territorio");   // v9.5: as linhas do endereço saem junto com a linha única
const { exigirGeral } = require("../shared/escopoRotas");
const mcDb = require("../shared/menoresConsentimentoDb");
const cuidadoDb = require("../shared/cuidadoPastoralDb");
const comunicacaoDb = require("../shared/comunicacaoDb");
const identidadeDb = require("../shared/identidadeVisualDb");
const criseSegurancaDb = require("../shared/criseSegurancaDb");
const estruturaTermoDb = require("../shared/estruturaTermoDb");

const STATUS_EXECUTAVEIS = ["PENDENTE", "EM_ANALISE"];

module.exports = async function (context, req) {
  const usuario = exigirGeral(req, context, "protecaodedados");
  // vD.4 — executar a exclusão LGPD (irreversível) exige confirmação recente de quem executa (chave de acesso ou código)
  if (usuario && !require("../shared/auth").exigirFatorRecente(req, context)) return;
  if (!usuario) return;

  const id = auth.idDeRota(context.bindingData.id);
  if (!context.bindingData.id) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o id na rota." } };
    return;
  }
  const { respostaTexto } = req.body || {};

  const pool = await getPool();
  const solicitacaoResult = id ? await pool.request().input("id", sql.Int, id).query(`SELECT * FROM SolicitacoesTitularLGPD WHERE SolicitacaoId = @id`) : { recordset: [] };
  const solicitacao = solicitacaoResult.recordset[0];
  if (!solicitacao) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Solicitação não encontrada." } };
    return;
  }
  if (solicitacao.Tipo !== "EXCLUSAO") {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Essa solicitação não é do tipo EXCLUSAO." } };
    return;
  }
  if (solicitacao.Status === "ATENDIDA") {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Essa solicitação já foi atendida." } };
    return;
  }
  if (!STATUS_EXECUTAVEIS.includes(solicitacao.Status)) {
    context.res = { status: 200, body: { sucesso: false, mensagem: `Essa solicitação está "${solicitacao.Status}" e não pode ser executada — recoloque em análise antes.` } };
    return;
  }

  const membroAntes = await pool.request().input("mat", sql.Int, solicitacao.MembroId)
    .query(`SELECT Telefone, Email, Endereco, FotoUrl FROM MembroReferencia WHERE MembroId = @mat`);

  const resposta = String(respostaTexto || "Contato e foto anonimizados; saúde do check-in infantil apagada e autorizações (imagem, saúde, retirada de criança) revogadas, se havia; notas pastorais apagadas e pedidos de oração e acompanhamentos anonimizados; consentimento de comunicação apagado; comunicados, sugestões e artes da identidade visual anonimizados. Cadastro e processos ficam por obrigação legal e exercício regular de direitos (LGPD Art. 16), assim como o registro de entrega e retirada de crianças (prova de custódia, 5 anos).").slice(0, 500);

  const transaction = new sql.Transaction(pool);
  const r = () => new sql.Request(transaction);
  const contagem = (x) => Number((((x && x.recordset) || [])[0] || {}).n) || 0;
  let checkin = { saudeApagada: false, consentimentosRevogados: [], autorizacoesRevogadas: 0 };
  let cuidado = { notas: 0, itens: 0, pedidos: 0 };
  let comunicacao = { consentimentos: 0, entregas: 0, preferencias: 0, aparelhos: 0 };
  let identidade = { sugestoes: 0, artes: 0, arquivos: [] };
  let seguranca = { equipeSeguranca: 0 };
  let estrutura = { termos: 0 };
  await transaction.begin();
  try {
    // Trava 7-C: a trava da saúde do titular ANTES de qualquer tabela (a mesma da revogação, da gravação da saúde e do check-in): uma gravação de saúde simultânea não
    // grava depois do apagar daqui, e a ordem de aquisição é a mesma de todos (não fecha ciclo).
    if (!(await require("../shared/checkinInfantilDb").travarSaude(r, [solicitacao.MembroId]))) {
      await desfazerTransacao(transaction);
      context.res = { status: 409, body: { sucesso: false, mensagem: "O cadastro desta pessoa está ocupado com outra operação. Tente de novo em instantes." } };
      return;
    }
    // "Toma" a solicitação: só quem a encontra ainda em aberto segue adiante.
    const tomada = await r()
      .input("id", sql.Int, id)
      .input("respostaTexto", sql.NVarChar(500), resposta)
      .input("atendidoPor", sql.Int, usuario.membroId)
      .query(`UPDATE SolicitacoesTitularLGPD SET Status = 'ATENDIDA', RespostaTexto = @respostaTexto,
              DataResposta = SYSUTCDATETIME(), AtendidoPor = @atendidoPor WHERE SolicitacaoId = @id AND Status IN ('PENDENTE','EM_ANALISE')`);
    if (tomada.rowsAffected[0] === 0) {
      await desfazerTransacao(transaction);
      context.res = { status: 200, body: { sucesso: false, mensagem: "Essa solicitação já foi atendida." } };
      return;
    }

    await r().input("mat", sql.Int, solicitacao.MembroId)
      .query(`UPDATE MembroReferencia SET Telefone = NULL, Email = NULL, Endereco = NULL, FotoUrl = NULL, ${LIMPAR_ENDERECO_LINHAS} WHERE MembroId = @mat;
              IF COL_LENGTH('dbo.MembroReferencia', 'Cpf') IS NOT NULL
                EXEC sp_executesql N'UPDATE dbo.MembroReferencia SET Cpf = NULL, NomeMae = NULL, NomePai = NULL, Escolaridade = NULL WHERE MembroId = @m', N'@m INT', @m = @mat;`);
    // v10.1b (migração 174) — o CPF, a filiação e a escolaridade saem junto com o contato (não são registro que o Regimento mande guardar)
    // v8.6 — a justificativa de ausência no exame bienal da AFM (pode citar saúde) sai junto, na mesma transação
    await require("../shared/educacaoContinuadaDb").aplicarRetencao({ request: r }, { membroId: solicitacao.MembroId });
    // v10.1b passo 6 (migração 179) — o que uma junção de fichas guardou da ficha que entrou nesta (a ficha que saiu, com o contato e o CPF, e as linhas arquivadas)
    await require("../shared/juntarFichasDb").apagarArquivosDaPessoa(r, solicitacao.MembroId);

    await r()
      .input("mat", sql.Int, solicitacao.MembroId)
      .input("registradoPor", sql.Int, usuario.membroId)
      .query(`INSERT INTO ConsentimentosLGPD (MembroId, Tipo, Concedido, BaseLegal, Observacao, RegistradoPor)
              VALUES (@mat, 'DADOS_CONTATO', 0, 'OBRIGACAO_LEGAL', 'Revogado automaticamente pela execução do direito de exclusão.', @registradoPor)`);

    await r()
      .input("mat", sql.Int, solicitacao.MembroId)
      .input("registradoPor", sql.Int, usuario.membroId)
      .query(`INSERT INTO ConsentimentosLGPD (MembroId, Tipo, Concedido, BaseLegal, Observacao, RegistradoPor)
              VALUES (@mat, 'FOTO', 0, 'OBRIGACAO_LEGAL', 'Revogado automaticamente pela execução do direito de exclusão.', @registradoPor)`);

    // Trava 7-B — a saúde da criança, os consentimentos do responsável sobre ela e as autorizações de retirada em que o titular é o autorizado (ver o cabeçalho)
    const saude = await r().input("mat", sql.Int, solicitacao.MembroId).query(`DELETE FROM CheckinInfantilSaude WHERE MenorMembroId = @mat; SELECT @@ROWCOUNT AS n`);
    const copias = await r().input("mat", sql.Int, solicitacao.MembroId).query(`
      UPDATE CheckinInfantilRegistros SET SaudeTexto = NULL, SaudeOrigem = NULL, SaudeTextoVersao = NULL, SaudeTextoHash = NULL
      WHERE MenorMembroId = @mat AND SaudeTexto IS NOT NULL; SELECT @@ROWCOUNT AS n`);
    const consentimentosRevogados = await mcDb.revogarNaExclusaoLgpd(r, { menorId: solicitacao.MembroId, por: usuario.membroId, solicitacaoId: Number(id) });
    const autorizados = await r().input("mat", sql.Int, solicitacao.MembroId).input("por", sql.Int, usuario.membroId).query(`
      UPDATE CheckinInfantilAutorizados SET RevogadoEm = SYSUTCDATETIME(), RevogadoPorMembroId = @por WHERE AutorizadoMembroId = @mat AND RevogadoEm IS NULL; SELECT @@ROWCOUNT AS n`);
    checkin = { saudeApagada: contagem(saude) + contagem(copias) > 0, consentimentosRevogados, autorizacoesRevogadas: contagem(autorizados) };
    // v7.11 — notas pastorais, acompanhamentos e pedidos de oração (ver o cabeçalho)
    cuidado = await cuidadoDb.exclusaoLgpd(r, solicitacao.MembroId);
    comunicacao = await comunicacaoDb.exclusaoLgpd(r, solicitacao.MembroId);
    identidade = await identidadeDb.exclusaoLgpd(r, solicitacao.MembroId);
    // v7.15 — a pessoa sai da equipe de segurança e o nome sai do registro (o histórico da crise é registro institucional e fica: ver criseSegurancaDb.exclusaoLgpd)
    seguranca = await criseSegurancaDb.exclusaoLgpd(r, solicitacao.MembroId);
    // FASE 10, Estrutura (o portão de 15/12/2026, I-5) — o texto guardado dos termos de posse da pessoa perde o CPF e o endereço (ver estruturaTermoDb.exclusaoLgpd)
    estrutura = await estruturaTermoDb.exclusaoLgpd(r, solicitacao.MembroId);

    await transaction.commit();
  } catch (e) {
    await desfazerTransacao(transaction);
    context.log.error("Falha ao executar a exclusão LGPD:", e.message);
    context.res = { status: 500, body: { sucesso: false, mensagem: "Não foi possível executar a exclusão agora; nada foi alterado. Tente de novo." } };
    return;
  }

  // Trava 7-C — os acompanhamentos abertos de que o titular era o responsável ficaram sem responsável (na transação): o degrau de cada um é avisado agora (fail-soft).
  const { itensSoltos = [], ...cuidadoContagens } = cuidado;
  cuidado = cuidadoContagens;
  if (itensSoltos.length) await cuidadoDb.avisarItensSoltos(pool, itensSoltos, solicitacao.MembroId);

  // Best-effort — o dado principal (FotoUrl) já foi zerado no SQL independentemente
  // do resultado da chamada ao Storage.
  if (membroAntes.recordset[0] && membroAntes.recordset[0].FotoUrl) {
    await storage.excluirFoto(solicitacao.MembroId);
  }
  // v7.14 — as imagens das artes não escolhidas (a linha já não aponta para elas)
  await identidadeDb.apagarArquivos(identidade.arquivos);

  // Trava 6-B: a trilha de auditoria é encadeada por hash e não pode ser
  // corrigida depois — gravar aqui o telefone/e-mail/endereço "de antes"
  // guardava para sempre exatamente o dado que a exclusão apagou. Fica só
  // QUAIS campos estavam preenchidos.
  const antes = membroAntes.recordset[0] || {};
  await registrarAuditoria({
    tabela: "MembroReferencia", registroId: solicitacao.MembroId, acao: "Executou exclusão LGPD (anonimizou dados de contato e foto)",
    usuarioId: usuario.membroId,
    dadosAntes: { telefonePreenchido: !!antes.Telefone, emailPreenchido: !!antes.Email, enderecoPreenchido: !!antes.Endereco, tinhaFoto: !!antes.FotoUrl },
    dadosDepois: { telefone: null, email: null, endereco: null, fotoUrl: null }
  });
  // nunca o texto da saúde nem nomes: só o que foi feito
  if (checkin.saudeApagada || checkin.consentimentosRevogados.length || checkin.autorizacoesRevogadas) {
    await registrarAuditoria({
      tabela: "CheckinInfantilSaude", registroId: solicitacao.MembroId, acao: "Exclusão LGPD: saúde do check-in apagada e autorizações revogadas",
      usuarioId: usuario.membroId, dadosDepois: { ...checkin, motivo: "EXCLUSAO_LGPD" }
    });
  }
  // só as contagens: nunca texto de nota nem de pedido
  if (cuidado.notas || cuidado.itens || cuidado.pedidos || cuidado.soltos) {
    await registrarAuditoria({
      tabela: "NotasPastorais", registroId: solicitacao.MembroId, acao: "Exclusão LGPD: notas pastorais apagadas e cuidado pastoral anonimizado",
      usuarioId: usuario.membroId, dadosDepois: { ...cuidado, motivo: "EXCLUSAO_LGPD" }
    });
  }
  if (comunicacao.consentimentos || comunicacao.entregas || comunicacao.preferencias || comunicacao.aparelhos) {
    await registrarAuditoria({
      tabela: "ComunicacaoConsentimentos", registroId: solicitacao.MembroId, acao: "Exclusão LGPD: consentimento de comunicação apagado e entregas anonimizadas",
      usuarioId: usuario.membroId, dadosDepois: { ...comunicacao, motivo: "EXCLUSAO_LGPD" }
    });
  }
  if (identidade.sugestoes || identidade.artes) {
    await registrarAuditoria({
      tabela: "IdentidadeSugestoes", registroId: solicitacao.MembroId, acao: "Exclusão LGPD: sugestões de tema e artes da identidade visual anonimizadas",
      usuarioId: usuario.membroId, dadosDepois: { sugestoes: identidade.sugestoes, artes: identidade.artes, imagens: identidade.arquivos.length, motivo: "EXCLUSAO_LGPD" }
    });
  }
  if (seguranca.equipeSeguranca) {
    await registrarAuditoria({
      tabela: "SegurancaEquipe", registroId: solicitacao.MembroId, acao: "Exclusão LGPD: saída da equipe de segurança e nome retirado do registro",
      usuarioId: usuario.membroId, dadosDepois: { ...seguranca, motivo: "EXCLUSAO_LGPD" }
    });
  }
  // só quantos termos: nunca o texto
  if (estrutura.termos) {
    await registrarAuditoria({
      tabela: "EstruturaTermos", registroId: solicitacao.MembroId, acao: "Exclusão LGPD: o CPF e o endereço saíram do texto dos termos de posse",
      usuarioId: usuario.membroId, dadosDepois: { termos: estrutura.termos, motivo: "EXCLUSAO_LGPD" }
    });
  }
  await registrarAuditoria({
    tabela: "SolicitacoesTitularLGPD", registroId: Number(id), acao: "Atendeu solicitação de exclusão LGPD",
    usuarioId: usuario.membroId, dadosDepois: { status: "ATENDIDA" }
  });

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: {
    sucesso: true, ...checkin,
    mensagem: "✅ Exclusão executada: dados de contato e foto anonimizados."
      + (checkin.saudeApagada ? " Dado de saúde do check-in infantil apagado." : "")
      + (checkin.consentimentosRevogados.length ? " Autorização do responsável (imagem/saúde) revogada." : "")
      + (checkin.autorizacoesRevogadas ? ` ${checkin.autorizacoesRevogadas} autorização(ões) para retirar criança revogada(s): avise os responsáveis.` : "")
      + " O registro de entrega e retirada de crianças fica guardado (prova de custódia, 5 anos)."
  } };
};
