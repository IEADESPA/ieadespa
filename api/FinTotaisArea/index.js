// FinTotaisArea (#330, decisão do responsável de 30/12/2026) — OS TOTAIS DO FINANCEIRO PARA O PASTOR DE ÁREA: quanto entrou e quanto saiu no mês, em cada
// congregação da área dele, e mais nada (as somas estão em shared/finTotaisAreaDb.js).
//  GET financeiro/totais-area?mes=AAAA-MM   sem mês, o de hoje; nada antes de janeiro de 2027 (a abertura do Financeiro: até lá, ela abre em janeiro)
// Quem vê: só a permissão "financeiro_totais" (o módulo "fin_totais" do perfil do cargo, migração 517), no alcance do cargo que a dá. Ela não vale em nenhuma outra
// rota: o nome de quem deu e o valor de cada dízimo, oferta ou despesa não chegam a quem só tem os totais. A rota não recebe congregação: não há o que pedir de outra área.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { mesDaTela, DIA_DA_ABERTURA } = require("../shared/finLancamentos");
const db = require("../shared/finTotaisAreaDb");

const SEM_CACHE = { "Cache-Control": "no-store" };

module.exports = async function (context, req) {
  const usuario = auth.exigirPermissao(req, context, "financeiro_totais");
  if (!usuario) return;
  const dia = hojeBrasilia(), hoje = dia < DIA_DA_ABERTURA ? DIA_DA_ABERTURA : dia;
  const mes = mesDaTela((req.query || {}).mes, hoje);
  if (!mes || mes < DIA_DA_ABERTURA) { context.res = { status: 422, headers: SEM_CACHE, body: { sucesso: false, mensagem: "Mês inválido." } }; return; }
  context.res = { status: 200, headers: SEM_CACHE, body: { sucesso: true, hoje, mes, ...(await db.totais(await getPool(), { visao: usuario, mes })) } };
};
