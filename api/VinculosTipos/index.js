// VinculosTipos (#245, rodada 41, r41-familia: Configurações › Listas do sistema › Vínculos de família) — como uma pessoa é parente da outra, até o 2º grau.
// GET /api/vinculos-tipos -> { sucesso, tipos: [{ tipoVinculoId, codigo, umLado, outroLado (null = igual dos dois lados), grau (null = casal ou criado à mão), ligacoes }] }
// Só a Secretaria Geral, com a permissão "pessoas" (a mesma do catálogo): a contagem é da Igreja toda. Só lê.
const { getPool } = require("../shared/db");
const { exigirGeral } = require("../shared/escopoRotas");
const { listarTipos } = require("../shared/vinculosFamiliares");

module.exports = async function (context, req) {
  if (!exigirGeral(req, context, "pessoas")) return;
  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, tipos: await listarTipos(await getPool()) } };
};
