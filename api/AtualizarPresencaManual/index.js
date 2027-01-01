// AtualizarPresencaManual
// Secretaria corrige uma presença/falta lançada errado, sem reabrir a reunião.
// #227 — o suplente (do Conselho Fiscal ou do CEI) não leva falta, por isso não tem linha até a presença: a de quem veio no lugar de um titular e não digitou a
// senha nasce aqui, e tirar a presença dele apaga a linha, em vez de virar falta.
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const afmDb = require("../shared/afmDb");
const { suplentesDaReuniao } = require("../shared/universo");
const { violouUnicidade } = require("../shared/violacaoUnica");
const { recusaDaReuniaoGeral, recusaDaPropriaPresenca } = require("../shared/reunioesDaGeral");

module.exports = async function (context, req) {
  const usuario = auth.exigirAlgumaPermissao(req, context, ["reunioes", "assembleia", "cli"]);
  if (!usuario) return;

  // v8.1 (e2e-48): identificador malformado ou fora do Int dava 500 no banco; agora é 400.
  const sessaoId = auth.idDeRota(context.bindingData.sessaoId);
  const membroId = auth.idDeRota((req.body || {}).membroId);
  const { presente } = req.body || {};

  if (!sessaoId || !membroId || typeof presente !== "boolean") {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe sessaoId (rota), membroId e presente (true/false)." } };
    return;
  }

  const pool = await getPool();
  const alvo = await pool.request().input("id", sql.Int, membroId)
    .query(`SELECT c.Nome AS Congregacao FROM MembroReferencia m
            LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @id`);
  if (!auth.estaNoEscopo(usuario, alvo.recordset[0] ? alvo.recordset[0].Congregacao : null)) {
    context.res = { status: 403, body: { sucesso: false, mensagem: "Este obreiro está fora do seu escopo de acesso." } };
    return;
  }

  const reuniao = (await pool.request().input("id", sql.Int, sessaoId).query(`
    SELECT s.OrgaoId AS orgaoId, s.OrgaoLocalId AS orgaoLocalId, o.Sigla AS sigla, s.Status AS status, s.ContaFaltasCLI AS contaFaltasCLI, CONVERT(varchar(10), s.DataSessao, 120) AS dataSessao
    FROM Sessoes s LEFT JOIN Orgaos o ON o.OrgaoId = s.OrgaoId WHERE s.SessaoId = @id`)).recordset[0];
  const naoE = reuniao && (recusaDaReuniaoGeral(usuario, reuniao) || recusaDaPropriaPresenca(usuario, membroId, reuniao));
  if (naoE) { context.res = naoE; return; }
  const suplente = reuniao && ["ABERTA", "ENCERRADA"].includes(reuniao.status) ? (await suplentesDaReuniao(pool, reuniao, reuniao.dataSessao)).find((s) => s.membroId === membroId) : null;
  const daPessoa = () => pool.request().input("sessaoId", sql.Int, sessaoId).input("mat", sql.Int, membroId);

  const upd = suplente && !presente ? await daPessoa().query("DELETE FROM Presencas WHERE SessaoId = @sessaoId AND MembroId = @mat") : await pool.request()
    .input("sessaoId", sql.Int, sessaoId).input("membroId", sql.Int, membroId).input("presente", sql.Bit, presente)
    .query(`UPDATE Presencas SET Presente = @presente,
            FaltaJustificada = CASE WHEN @presente = 1 THEN 0 ELSE FaltaJustificada END,
            MotivoJustificativa = CASE WHEN @presente = 1 THEN NULL ELSE MotivoJustificativa END,
            MotivoCodigo = CASE WHEN @presente = 1 THEN NULL ELSE MotivoCodigo END,
            ComprovanteConferido = CASE WHEN @presente = 1 THEN NULL ELSE ComprovanteConferido END,
            JustificativaPendente = CASE WHEN @presente = 1 THEN NULL ELSE JustificativaPendente END,
            PendenteCodigo = CASE WHEN @presente = 1 THEN NULL ELSE PendenteCodigo END
            WHERE SessaoId = @sessaoId AND MembroId = @membroId`);
  const nasce = upd.rowsAffected[0] === 0 && presente && !!suplente && suplente.podeVir;
  if (nasce) {
    // dois cliques juntos: o índice único recusa a segunda, e a presença já está lançada
    try { await daPessoa().query("INSERT INTO Presencas (SessaoId, MembroId, Presente) VALUES (@sessaoId, @mat, 1)"); } catch (e) { if (!violouUnicidade(e)) throw e; }
  } else if (upd.rowsAffected[0] === 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Não há registro de frequência para esse membro nesta reunião." } };
    return;
  }

  await registrarAuditoria({
    tabela: "Presencas",
    registroId: Number(membroId),
    acao: nasce ? "Lançou à mão a presença do suplente" : suplente && !presente ? "Tirou a presença do suplente" : "Corrigiu presença manualmente",
    usuarioId: usuario.membroId,
    dadosDepois: { sessaoId: Number(sessaoId), presente }
  });

  // v8.1 — corrigir presença numa reunião que conta falta refaz a apuração das 3 faltas (pode excluir ou desfazer uma exclusão).
  let apuracao = "";
  if (reuniao && reuniao.sigla === "CLI" && reuniao.contaFaltasCLI) apuracao = afmDb.resumoDaApuracao(await afmDb.apurarSemFalhar(pool, { membroIds: [Number(membroId)] }, context.log.error));

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: `✅ Presença atualizada.${apuracao}` } };
};
