// EvoluirProcedimentoAbandono
// O que ficou na tela antiga (Perda de membresia) para um procedimento de Abandono já aberto (Reg. Art. 11). Desde 23/12/2026 (#78) a perda da membresia só
// acontece em Membros › Abandono (api/Abandono): a Geral confere e a Câmara de liderança aprova na reunião. HOMOLOGAR aqui só aponta para lá.
//   ARQUIVAR  -> o membro voltou a comparecer antes da aprovação; encerra sem perda.
//   RECURSO   -> registra o Recurso à Assembleia (30 dias da ciência da decisão, sem efeito suspensivo — a perda já vale). O resultado da Assembleia é lançado
//                manualmente aqui depois (não integra com o módulo de votação ainda).
// Exige a permissão "disciplina". POST /api/procedimentos-abandono/{procedimentoId}/evoluir
//
// Auditoria de escopo (02/10/2026): qualquer ação só vale para procedimento de membro DENTRO do escopo de quem chama (fora dele, a mesma resposta de
// "procedimento não encontrado"); RECURSO é só do nível GERAL.
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const estatuto = require("../shared/estatuto");
const { ABERTOS } = require("../shared/abandono");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { exigirGeral, pessoaAlcancavel } = require("../shared/escopoRotas");

const RESULTADOS_RECURSO_VALIDOS = ["PENDENTE", "MANTIDO", "REVERTIDO"];
const ACOES_DA_CLI = ["HOMOLOGAR", "RECURSO"];
const MSG_NAO_HOMOLOGA_AQUI = "A perda da membresia por abandono agora é em Membros › Abandono: a Geral confere e a Câmara de liderança aprova na reunião.";

const afetadas = (r) => (r && r.rowsAffected && r.rowsAffected[0]) || 0;

module.exports = async function (context, req) {
  const acaoPedida = req.body && req.body.acao;
  const usuario = ACOES_DA_CLI.includes(acaoPedida)
    ? exigirGeral(req, context, "disciplina")
    : auth.exigirPermissao(req, context, "disciplina");
  if (!usuario) return;

  const { acao } = req.body || {};
  if (!context.bindingData.procedimentoId || !acao) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe procedimentoId na rota e 'acao' no corpo (HOMOLOGAR, ARQUIVAR ou RECURSO)." } };
    return;
  }
  const naoEncontrado = () => { context.res = { status: 200, body: { sucesso: false, mensagem: "Procedimento não encontrado." } }; };
  const procedimentoId = auth.idDeRota(context.bindingData.procedimentoId);
  if (!procedimentoId) { naoEncontrado(); return; }

  const pool = await getPool();
  const atualResult = await pool.request().input("id", sql.Int, procedimentoId)
    .query(`SELECT MembroId, Tipo, Status, DataHomologacao, CienciaEm FROM ProcedimentosAbandono WHERE ProcedimentoId = @id`);
  const atual = atualResult.recordset[0];
  // Procedimento de membro fora do escopo = "não existe".
  const pessoa = atual ? await pessoaAlcancavel(pool, usuario, atual.MembroId) : null;
  if (!atual || !pessoa) {
    naoEncontrado();
    return;
  }

  // ---- HOMOLOGAR: não é mais aqui (#78, 23/12/2026) ----
  if (acao === "HOMOLOGAR") {
    context.res = { status: 200, body: { sucesso: false, mensagem: MSG_NAO_HOMOLOGA_AQUI } };
    return;
  }

  // ---- ARQUIVAR: membro voltou a comparecer, sem perda ----
  if (acao === "ARQUIVAR") {
    if (!ABERTOS.includes(atual.Status)) {
      context.res = { status: 200, body: { sucesso: false, mensagem: `Procedimento com status "${atual.Status}" não pode ser arquivado.` } };
      return;
    }
    const arquivou = await pool.request().input("id", sql.Int, procedimentoId).input("hoje", sql.Date, hojeBrasilia()).input("por", sql.Int, usuario.membroId)
      .query(`UPDATE ProcedimentosAbandono SET Status = 'ARQUIVADO', MotivoEncerramento = N'VOLTOU', EncerradoEm = @hoje, EncerradoPor = @por
              WHERE ProcedimentoId = @id AND Status IN ('NOTIFICADO', 'CONFERIDO')`);
    if (afetadas(arquivou) !== 1) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Este procedimento já foi homologado ou arquivado por outra pessoa." } };
      return;
    }
    await registrarAuditoria({ tabela: "ProcedimentosAbandono", registroId: Number(procedimentoId), acao: `Arquivou procedimento de Abandono ${atual.Tipo === "DIGITAL" ? "Digital" : "Material"}`, usuarioId: usuario.membroId });
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Procedimento arquivado." } };
    return;
  }

  // ---- RECURSO: registra o Recurso à Assembleia (sem efeito suspensivo) ----
  if (acao === "RECURSO") {
    if (atual.Status !== "HOMOLOGADO") {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Só é possível recorrer de um procedimento já homologado." } };
      return;
    }
    // DATE chega do driver como objeto Date; estatuto.diasDesde só entende "AAAA-MM-DD" (com o Date dava null e o prazo de recurso nunca vencia).
    // conta da ciência da pessoa (Estatuto, art. 11, § 3º, IV); nos homologados de antes, sem ela, da homologação.
    const conta = atual.CienciaEm || atual.DataHomologacao;
    const dias = estatuto.diasDesde(conta instanceof Date ? conta.toISOString().slice(0, 10) : conta);
    if (dias !== null && dias > estatuto.DIAS_RECURSO_ASSEMBLEIA) {
      context.res = { status: 200, body: { sucesso: false, mensagem: `Prazo de recurso (${estatuto.DIAS_RECURSO_ASSEMBLEIA} dias da ${atual.CienciaEm ? "ciência da decisão" : "homologação"}) já venceu.` } };
      return;
    }
    const { resultadoRecurso } = req.body || {};
    if (resultadoRecurso && !RESULTADOS_RECURSO_VALIDOS.includes(resultadoRecurso)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: `resultadoRecurso inválido. Use um de: ${RESULTADOS_RECURSO_VALIDOS.join(", ")}.` } };
      return;
    }

    await pool.request()
      .input("id", sql.Int, procedimentoId)
      .input("resultado", sql.NVarChar(30), resultadoRecurso || "PENDENTE")
      .query(`UPDATE ProcedimentosAbandono SET RecursoInterposto = 1, DataRecurso = CAST(SYSUTCDATETIME() AS DATE), ResultadoRecurso = @resultado
              WHERE ProcedimentoId = @id AND Status = 'HOMOLOGADO'`);

    await registrarAuditoria({
      tabela: "ProcedimentosAbandono",
      registroId: Number(procedimentoId),
      acao: "Registrou Recurso à Assembleia",
      usuarioId: usuario.membroId,
      dadosDepois: { resultadoRecurso: resultadoRecurso || "PENDENTE" }
    });

    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Recurso registrado (sem efeito suspensivo — a perda de membresia já vale)." } };
    return;
  }

  context.res = { status: 400, body: { sucesso: false, mensagem: "Ação inválida. Use 'HOMOLOGAR', 'ARQUIVAR' ou 'RECURSO'." } };
};
