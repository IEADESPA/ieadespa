// EditarMarcoMembro
// Corrige um marco já lançado na Linha do Tempo (era teste, data errada etc.) — v1.6.
// Restrito a papel de nível GLOBAL, sempre com justificativa (mesmo padrão de
// AJUSTAR_PRAZO em EvoluirProcessoDisciplinar). A correção NUNCA apaga o marco nem
// mexe na Auditoria já existente — gera um NOVO registro de auditoria com
// dadosAntes/dadosDepois, provando quem corrigiu o quê e por quê.
// POST /api/marcos-membro/{marcoId}/editar -> body: { descricao?, dataMarco?, dataAproximada?, justificativa }
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { exigirGeral } = require("../shared/escopoRotas");
const { dataISOValida } = require("../shared/escopoFichas");

module.exports = async function (context, req) {
  if (!auth.exigirPost(req, context)) return;   // só POST: o GET e o HEAD não entram nem para quem só vê (I-1 do portão de 10/12/2026)
  // Corrigir marco de QUALQUER pessoa é do nível GERAL (papel Global com escopo de todas as congregações): o nível do papel sozinho não prova o alcance.
  // v8.1 (revisão): com a permissão "pessoas" — o papel novo "Reitor da AFM" (Global, só "afm") passaria só pelo nível.
  const usuario = exigirGeral(req, context, "pessoas");
  if (!usuario) return;

  const marcoIdBruto = context.bindingData.marcoId;
  const marcoId = auth.idDeRota(marcoIdBruto);
  const { descricao, dataMarco, dataAproximada, justificativa } = req.body || {};
  if (!marcoIdBruto) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe marcoId na rota." } };
    return;
  }
  if (!justificativa || !String(justificativa).trim()) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Justificativa é obrigatória para corrigir um marco." } };
    return;
  }
  if (dataMarco && !dataISOValida(dataMarco)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "dataMarco inválida — use AAAA-MM-DD." } };
    return;
  }
  // v8.5: como no registro, a data do marco não é no futuro (um passo "futuro" travaria a trilha de discipulado da pessoa)
  if (dataMarco && String(dataMarco).slice(0, 10) > require("../shared/dataBrasilia").hojeBrasilia()) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "A data do marco não pode ser no futuro." } };
    return;
  }

  const pool = await getPool();
  const atualResult = marcoId ? await pool.request().input("id", sql.Int, marcoId).query(`SELECT * FROM MarcosMembro WHERE MarcoId = @id`) : { recordset: [] };
  const atual = atualResult.recordset[0];
  if (!atual) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Marco não encontrado." } };
    return;
  }

  // Trava 8-B — a mesma regra do registro: o marco "só do nível geral" (o batismo no Espírito Santo conta para a escada) não se corrige na própria pessoa
  if (Number(atual.MembroId) === Number(usuario.membroId)) {
    const tipo = (await pool.request().input("c", sql.NVarChar(30), atual.Tipo).query(`SELECT TOP 1 SoNivelGeral FROM TiposMarco WHERE Codigo = @c`)).recordset[0];
    if (tipo && tipo.SoNivelGeral) {
      context.res = { status: 422, body: { sucesso: false, mensagem: "Ninguém corrige em si mesmo um marco só do nível geral: peça a outra pessoa do nível geral." } };
      return;
    }
  }

  // volta 9 (decisão de 25/11): a conversão corrigida também vem antes do batismo (no mesmo dia vale) e nunca no futuro (shared/batismo.js)
  if (atual.Tipo === "CONVERSAO" && dataMarco) {
    const f = (await pool.request().input("m", sql.Int, atual.MembroId)
      .query(`SELECT CONVERT(varchar(10), DataBatismo, 120) AS DataBatismo FROM MembroReferencia WHERE MembroId = @m`)).recordset[0];
    const recusa = require("../shared/batismo").recusaDaConversao(dataMarco, f && f.DataBatismo, require("../shared/dataBrasilia").hojeBrasilia());
    if (recusa) {
      context.res = { status: 400, body: { sucesso: false, mensagem: recusa } };
      return;
    }
  }

  const descricaoFinal = descricao !== undefined ? String(descricao).trim().slice(0, 500) : atual.Descricao;
  const dataMarcoFinal = dataMarco !== undefined ? dataMarco : atual.DataMarco;
  const dataAproximadaFinal = dataAproximada !== undefined ? Boolean(dataAproximada) : atual.DataAproximada;

  await pool.request()
    .input("id", sql.Int, marcoId)
    .input("descricao", sql.NVarChar(500), descricaoFinal)
    .input("dataMarco", sql.Date, dataMarcoFinal || null)
    .input("dataAproximada", sql.Bit, dataAproximadaFinal)
    .input("justificativa", sql.NVarChar(300), String(justificativa).trim())
    .input("atualizadoPor", sql.Int, usuario.membroId)
    .query(`
      UPDATE MarcosMembro SET Descricao = @descricao, DataMarco = @dataMarco, DataAproximada = @dataAproximada,
             Justificativa = @justificativa, AtualizadoPor = @atualizadoPor, AtualizadoEm = SYSUTCDATETIME()
      WHERE MarcoId = @id
    `);

  await registrarAuditoria({
    tabela: "MarcosMembro",
    registroId: Number(marcoId),
    acao: "Corrigiu marco da linha do tempo",
    usuarioId: usuario.membroId,
    dadosAntes: { descricao: atual.Descricao, dataMarco: atual.DataMarco, dataAproximada: atual.DataAproximada },
    dadosDepois: { descricao: descricaoFinal, dataMarco: dataMarcoFinal, dataAproximada: dataAproximadaFinal, justificativa: String(justificativa).trim() }
  });

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Marco corrigido — a correção ficou registrada na Auditoria." } };
};
