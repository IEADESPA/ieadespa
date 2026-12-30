// RegistrarPresenca (Portaria / Check-in)
// Desde que AbrirReuniao passou a permitir reuniões de órgãos diferentes abertas
// ao mesmo tempo (só a Assembleia Geral é exclusiva — ver AbrirReuniao), o check-in
// não pode mais assumir "a" única sessão aberta:
// 1. A senha digitada localiza a(s) sessão(ões) ABERTA(S) com essa SenhaAcesso
//    (cada reunião recebe sua própria senha, então normalmente já é só uma).
// 2. A matrícula precisa existir e estar no universo do órgão de cada candidata
//    (shared/universo.js), e ainda não ter batido ponto nela.
// 3. No raríssimo caso de duas reuniões concorrentes com a mesma senha e a pessoa
//    sendo elegível pras duas, devolve precisaEscolher pro front perguntar qual
//    (reenvia com sessaoId preenchido).
const { getPool, sql } = require("../shared/db");
const { universoDoOrgao } = require("../shared/universo");
const { registrarAuditoria } = require("../shared/auditoria");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { comConflito } = require("../shared/violacaoUnica");

// fecho da v7.5 — a porta é anônima por desenho (a senha da reunião, dita na sala, é a credencial), mas a senha é texto livre e não havia limite: quem testasse senhas
// de reunião aberta marcaria presença de qualquer matrícula. Contenção por origem (por instância); alta o bastante para uma congregação inteira no mesmo wi-fi entrar
// em poucos minutos.
const limitador = criarLimitador({ janelaMs: 60000, maximo: 120 });

// v8.1 (revisão, capacidade): na Sessão Magna o universo junta a CLI e todos os oficiais — várias consultas a cada check-in. Fica lembrado por reunião por 2 minutos nesta
// instância (quem mudou de situação nesse meio tempo entra na próxima leitura; o encerramento recalcula o universo inteiro).
const LEMBRANCA_MS = 120000;
const lembranca = new Map();
async function universoLembrado(pool, sessao, calcular) {
  const agora = Date.now();
  const atual = lembranca.get(sessao.sessaoId);
  if (atual && agora - atual.em < LEMBRANCA_MS) return atual.universo;
  const universo = await calcular();
  lembranca.set(sessao.sessaoId, { em: agora, universo });
  if (lembranca.size > 50) for (const [k, v] of lembranca) if (agora - v.em >= LEMBRANCA_MS) lembranca.delete(k);
  return universo;
}

// Uma presença por pessoa por reunião também no banco (índice UX_Presencas_Sessao_Membro, migração 128): dois toques ao mesmo tempo furam o SELECT de "já registrou", e o
// segundo recebe o 409 com a mesma frase do caso comum em vez de um 500.
module.exports = comConflito(async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const { senha, sessaoId } = req.body || {};
  const matricula = require("../shared/auth").idDeRota((req.body || {}).matricula) || ((req.body || {}).matricula ? -1 : null);   // v8.1: "abc" ou 2**40 eram 500

  if (!matricula || !senha) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe matrícula e senha da reunião." } };
    return;
  }

  const pool = await getPool();

  const abertasResult = await pool.request().query(`
    SELECT s.SessaoId AS sessaoId, s.OrgaoId AS orgaoId, s.OrgaoLocalId AS orgaoLocalId, s.Descricao AS descricao, s.SenhaAcesso AS senhaAcesso,
           COALESCE(o.Sigla, ol.Sigla) AS orgaoSigla, COALESCE(o.Nome, ol.Nome) AS orgaoNome, ol.Nivel AS nivel, ol.ReferenciaId AS referenciaId, s.TipoSessao AS tipoSessao,
           CONVERT(varchar(10), s.DataSessao, 120) AS dataSessao
    FROM Sessoes s
    LEFT JOIN Orgaos o ON o.OrgaoId = s.OrgaoId
    LEFT JOIN OrgaosLocais ol ON ol.OrgaoLocalId = s.OrgaoLocalId
    WHERE s.Status = 'ABERTA'`);
  if (abertasResult.recordset.length === 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Nenhuma reunião aberta no momento." } };
    return;
  }

  const candidatasSenha = abertasResult.recordset.filter(s => String(s.senhaAcesso).trim() === String(senha).trim());
  if (candidatasSenha.length === 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Senha da reunião incorreta." } };
    return;
  }

  const membroResult = await pool.request().input("mat", sql.Int, matricula)
    .query(`SELECT MembroId AS membroId, Nome AS nome FROM MembroReferencia WHERE MembroId = @mat`);
  const membro = membroResult.recordset[0];
  if (!membro) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Matrícula não encontrada no sistema." } };
    return;
  }

  let algumNoUniverso = false;
  let algumJaRegistrado = false;
  const elegiveis = [];
  for (const sessao of candidatasSenha) {
    // v8.1 — na Sessão Magna da AFM a turma da Academia também bate ponto (Regimento Art. 69); a marca de quem era esperado por quem vai junto com a presença.
    const universo = await universoLembrado(pool, sessao, () => universoDoOrgao(pool, { orgaoId: sessao.orgaoId, orgaoLocalId: sessao.orgaoLocalId, sigla: sessao.orgaoSigla, nivel: sessao.nivel, referenciaId: sessao.referenciaId },
      { dia: sessao.dataSessao, magnaAFM: sessao.orgaoSigla === "CLI" && ["MAGNA_AFM", "SEMINARIO_AFM"].includes(sessao.tipoSessao), comSuplentes: true }));   // #227: o suplente pode vir no lugar do titular
    const noUniverso = universo.find(m => String(m.membroId) === String(membro.membroId));
    if (!noUniverso) continue;
    sessao.esperado = sessao.orgaoSigla === "CLI" ? { cli: !!noUniverso.esperadoCLI, afm: !!noUniverso.esperadoAFM } : null;
    algumNoUniverso = true;
    const jaRegistrado = await pool.request().input("sessaoId", sql.Int, sessao.sessaoId).input("mat", sql.Int, matricula)
      .query(`SELECT 1 AS x FROM Presencas WHERE SessaoId = @sessaoId AND MembroId = @mat`);
    if (jaRegistrado.recordset.length > 0) { algumJaRegistrado = true; continue; }
    elegiveis.push(sessao);
  }

  if (elegiveis.length === 0) {
    const mensagem = algumJaRegistrado ? "Presença JÁ REGISTRADA para hoje!" : (algumNoUniverso ? "Presença já registrada nesta reunião." : "Você não está na lista de participantes desta convocação.");
    context.res = { status: 200, body: { sucesso: false, mensagem } };
    return;
  }

  let sessaoEscolhida = elegiveis[0];
  if (elegiveis.length > 1) {
    if (sessaoId) {
      sessaoEscolhida = elegiveis.find(s => String(s.sessaoId) === String(sessaoId));
      if (!sessaoEscolhida) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Reunião escolhida não é mais válida." } };
        return;
      }
    } else {
      context.res = {
        status: 200,
        body: {
          sucesso: false,
          precisaEscolher: true,
          mensagem: "Você pode participar de mais de uma reunião aberta agora. Escolha qual:",
          sessoes: elegiveis.map(s => ({ sessaoId: s.sessaoId, descricao: s.descricao, orgaoNome: s.orgaoNome }))
        }
      };
      return;
    }
  }

  const esperado = sessaoEscolhida.esperado;
  await pool.request().input("sessaoId", sql.Int, sessaoEscolhida.sessaoId).input("mat", sql.Int, matricula)
    .input("cli", sql.Bit, esperado ? esperado.cli : null).input("afm", sql.Bit, esperado ? esperado.afm : null)
    .query(`INSERT INTO Presencas (SessaoId, MembroId, Presente, EsperadoCLI, EsperadoAFM) VALUES (@sessaoId, @mat, 1, @cli, @afm)`);

  await registrarAuditoria({
    tabela: "Presencas", registroId: Number(sessaoEscolhida.sessaoId), acao: "Registrou presença (Portaria)",
    usuarioId: Number(matricula), dadosDepois: { sessaoId: sessaoEscolhida.sessaoId, membroId: membro.membroId }
  });

  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: { sucesso: true, mensagem: `✅ Presença confirmada: ${membro.nome} (${sessaoEscolhida.orgaoNome})` }
  };
}, "Presença JÁ REGISTRADA para hoje!");
