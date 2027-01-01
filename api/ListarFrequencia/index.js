// ListarFrequencia
// Roster de uma sessão: matrícula, nome, função eclesiástica, presente/falta/
// justificada — filtrado pelo escopo de quem está logado (um Dirigente só vê
// gente da(s) congregação(ões) dele). O quórum, por ser um dado institucional
// (não individual), é calculado sobre TODO o universo do órgão, não só o
// escopo de quem está vendo.
const auth = require("../shared/auth");
const { getPool, sql } = require("../shared/db");
const estatuto = require("../shared/estatuto");
const { quorumDaReuniao } = require("../shared/universo");

module.exports = async function (context, req) {
  const usuario = auth.exigirAlgumaPermissao(req, context, ["reunioes", "assembleia", "cli"]);
  if (!usuario) return;

  const sessaoId = auth.idDeRota(context.bindingData.sessaoId);   // v8.1: "abc" ou 2**40 eram 500
  if (!sessaoId) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o sessaoId na rota." } };
    return;
  }

  const pool = await getPool();
  const sessaoResult = await pool.request().input("id", sql.Int, sessaoId).query(`
    SELECT SessaoId AS sessaoId, OrgaoId AS orgaoId, OrgaoLocalId AS orgaoLocalId, Descricao AS descricao,
           CONVERT(varchar(10), DataSessao, 120) AS dataSessao, Status AS status,
           QuorumTipo AS quorumTipo, VinculadaSessaoId AS vinculadaSessaoId, Materias AS materias,
           TipoSessao AS tipoSessao, ContaFaltasCLI AS contaFaltasCLI
    FROM Sessoes WHERE SessaoId = @id`);
  const sessao = sessaoResult.recordset[0];
  if (!sessao) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Reunião não encontrada." } };
    return;
  }

  const presencasResult = await pool.request().input("id", sql.Int, sessaoId).query(`
    SELECT m.MembroId AS membroId, m.Nome AS nome, COALESCE(cm.Nome, m.Funcao) AS funcao, m.CongregacaoId AS congregacaoId,
           c.Nome AS congregacao, p.Presente AS presente, p.FaltaJustificada AS faltaJustificada,
           p.MotivoJustificativa AS motivoJustificativa, p.JustificativaPendente AS justificativaPendente,
           p.MotivoCodigo AS motivoCodigo, p.PendenteCodigo AS pendenteCodigo, p.EsperadoCLI AS esperadoCLI, p.EsperadoAFM AS esperadoAFM
    FROM Presencas p
    JOIN MembroReferencia m ON m.MembroId = p.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN CargosMinisteriais cm ON cm.Sigla = m.CargoMinisterial
    WHERE p.SessaoId = @id`);

  // v8.1 (revisão): o texto da justificativa da CLI pode citar saúde — fora do nível geral, a linha diz só "justificada" e o motivo do catálogo some.
  const geral = require("../shared/escopoRotas").ehGeral(auth.visaoDaPermissao(usuario, ["reunioes", "assembleia", "cli"]));
  const frequencia = presencasResult.recordset
    .filter(item => auth.estaNoEscopo(usuario, item.congregacao))
    .map(item => (geral || (!item.motivoCodigo && !item.pendenteCodigo)) ? item
      : { ...item, motivoJustificativa: null, motivoCodigo: null, justificativaPendente: item.pendenteCodigo ? "(pedido aguardando a Secretaria Geral)" : item.justificativaPendente, pendenteCodigo: null })
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const orgaoResult = await pool.request().input("id", sql.Int, sessao.orgaoId).input("idLocal", sql.Int, sessao.orgaoLocalId).query(`
    SELECT o.OrgaoId AS orgaoId, o.Sigla AS sigla, o.QuorumMinimoPct AS quorumMinimoPct, NULL AS orgaoLocalId, NULL AS nivel, NULL AS referenciaId FROM Orgaos o WHERE o.OrgaoId = @id
    UNION ALL
    SELECT NULL, ol.Sigla, NULL, ol.OrgaoLocalId, ol.Nivel, ol.ReferenciaId FROM OrgaosLocais ol WHERE ol.OrgaoLocalId = @idLocal
  `);
  const orgao = orgaoResult.recordset[0] || null;
  sessao.orgaoSigla = orgao ? orgao.sigla : null;   // v8.1 — a tela usa o catálogo de justificativa nas reuniões da CLI

  // v8.1 (revisão): na Sessão Magna a turma da Academia também bate ponto; o quórum da CLI conta só quem a CLI esperava (EsperadoCLI; nulo = reunião antiga ou outro órgão)
  const contagem = await quorumDaReuniao(pool, orgao, { status: sessao.status, dia: sessao.dataSessao, presencas: presencasResult.recordset });
  const totalAtivos = contagem.esperados, totalPresentesGeral = contagem.presentes;
  // #227 — o suplente não leva falta: a linha dele vai marcada, e o que não registrou a presença vai à parte, para a Secretaria lançar se ele veio
  const idsSuplentes = new Set(contagem.suplentes.map(s => s.membroId)), comRegistro = new Set(presencasResult.recordset.map(p => Number(p.membroId)));
  for (const item of frequencia) if (idsSuplentes.has(Number(item.membroId))) item.suplente = true;
  const suplentes = contagem.suplentes.filter(s => s.podeVir && !comRegistro.has(s.membroId) && auth.estaNoEscopo(usuario, s.congregacao)).map(s => ({ membroId: s.membroId, nome: s.nome }));
  const percentualPresenca = totalAtivos > 0 ? Math.round((totalPresentesGeral / totalAtivos) * 100) : 0;

  // v2.2 — o quórum aplicável agora vem do QuorumTipo gravado na própria sessão
  // (derivado das matérias na convocação — ver ConvocarAssembleia/estatuto.js),
  // não mais implícito só pelo órgão. REFORMA_DESTITUICAO (Art. 21, II) e
  // REFORMA_DIFICULTADA (Art. 71 §1º) só existem pra Assembleia Geral; CLI e os
  // demais órgãos continuam sempre em GERAL (2 estágios, ou percentual fixo
  // genérico enquanto não tiverem regra própria).
  let quorum;
  if (sessao.quorumTipo === "REFORMA_DESTITUICAO") {
    const r = estatuto.avaliarQuorumReformaDestituicao(totalPresentesGeral, totalAtivos, !!sessao.vinculadaSessaoId);
    quorum = { totalAtivos, totalPresentes: totalPresentesGeral, percentualPresenca, quorumMinimoPct: null, ...r, mensagemQuorum: r.mensagem };
  } else if (sessao.quorumTipo === "REFORMA_DIFICULTADA") {
    const r = estatuto.avaliarQuorumReformaDificultada(totalPresentesGeral);
    quorum = { totalAtivos, totalPresentes: totalPresentesGeral, percentualPresenca, quorumMinimoPct: null, quorumAtingido: null, ...r, mensagemQuorum: r.mensagem };
  } else {
    const quorumEstatuto = orgao ? estatuto.avaliarQuorumInstalacao(orgao.sigla, totalPresentesGeral, totalAtivos) : null;
    quorum = quorumEstatuto
      ? {
          totalAtivos,
          totalPresentes: totalPresentesGeral,
          percentualPresenca,
          quorumMinimoPct: null,
          quorumAtingido: quorumEstatuto.maioriaAbsolutaAtingida,
          maioriaAbsolutaNecessaria: quorumEstatuto.maioriaAbsolutaNecessaria,
          mensagemQuorum: quorumEstatuto.mensagem
        }
      : {
          totalAtivos,
          totalPresentes: totalPresentesGeral,
          percentualPresenca,
          quorumMinimoPct: orgao ? orgao.quorumMinimoPct : null,
          quorumAtingido: orgao && orgao.quorumMinimoPct != null ? percentualPresenca >= orgao.quorumMinimoPct : null,
          mensagemQuorum: null
        };
  }

  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: { sucesso: true, sessao, frequencia, suplentes, quorum }
  };
};
