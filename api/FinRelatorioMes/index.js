// FinRelatorioMes (FASE 10, Financeiro, parte 11b, issue #135, 08/12/2026) — O RELATÓRIO DO MÊS FECHADO, a aba "Relatório do sistema" do Relatório
// do mês (consultas em shared/finRelatorioMesDb.js). Tela aprovada: rodada 37, "r37-relatorio" (a congregação, a área, a Geral e o Conselho Fiscal).
//  GET financeiro/relatorio-mes?mes=AAAA-MM&congregacao=ID&nivel=conselho
//      a congregação (uma só no escopo): o relatório dela; a área e a Geral: a lista das congregações (com congregacao=, o relatório de uma do
//      escopo); o Conselho Fiscal (só a permissão "conselho_fiscal", ou nivel=conselho): a lista de todas e o relatório de cada uma, com o caminho
//      para pedir a reabertura do último mês fechado. Sem mês: o último fechado pelo Conselho Fiscal.
// Sem "financeiro" nem "conselho_fiscal" é 403; a congregação fora do escopo e a que não existe têm o mesmo 404; o mês malformado é 422. Só leitura.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const regra = require("../shared/finFechamentoMes");
const lancamentos = require("../shared/finLancamentosDb");
const db = require("../shared/finRelatorioMesDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const NAO_ACHOU = "Congregação não encontrada.";
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
// o mês pedido: de janeiro de 2027 até o de hoje; vazio = o padrão; false = inválido
function mesPedido(v) {
  if (v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return false;
  const hoje = regra.mesDe(hojeBrasilia());
  return v >= regra.PRIMEIRO_MES && v <= (hoje < regra.PRIMEIRO_MES ? regra.PRIMEIRO_MES : hoje) ? v : false;
}

module.exports = async function (context, req) {
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401 e sem "financeiro" nem "conselho_fiscal" é 403
  const usuario = auth.exigirAlgumaPermissao(req, context, ["financeiro", "conselho_fiscal"]);
  if (!usuario) return;
  if (metodo !== "GET") return erro(context, 405, "Método não permitido.");
  const q = req.query || {};
  const mes = mesPedido(q.mes);
  if (mes === false) return erro(context, 422, "Mês inválido.");
  const financeiro = auth.visaoDaPermissao(usuario, "financeiro");
  const doConselho = auth.temPermissao(usuario, "conselho_fiscal");
  const pool = await getPool();

  // o nível e as congregações que a pessoa vê: o Conselho Fiscal e a Geral, todas; a área, as dela; a congregação, a dela
  let nivel, congregacoes;
  if (doConselho && (q.nivel === "conselho" || !financeiro)) {
    nivel = "conselho";
    // o Conselho Fiscal audita a igreja inteira: todas as congregações ativas
    congregacoes = await lancamentos.congregacoesDoEscopo(pool, { escopoCongregacoes: "TODAS" });
  } else {
    congregacoes = await lancamentos.congregacoesDoEscopo(pool, financeiro);
    nivel = ehGeral(financeiro) ? "geral" : financeiro.nivel === "CONGREGACAO" && congregacoes.length === 1 ? "local" : "area";
  }

  let congregacaoId = null;
  if (q.congregacao !== undefined && q.congregacao !== "") {
    congregacaoId = auth.idDeRota(q.congregacao);
    const ve = congregacaoId && (nivel === "conselho" ? congregacoes.some((x) => x.id === congregacaoId) : await congregacaoNoEscopo(pool, financeiro, congregacaoId));
    if (!ve) return erro(context, 404, NAO_ACHOU);
  } else if (nivel === "local") congregacaoId = congregacoes[0].id;

  if (congregacaoId) {
    const r = await db.relatorio(pool, { congregacaoId, mes });
    if (r.naoExiste) return erro(context, 404, NAO_ACHOU);
    const reabrir = nivel === "conselho" ? await db.reabrirDoConselho(pool, r.mes) : null;
    context.res = { status: 200, headers: SEM_CACHE, body: { ...r, nivel, reabrir, lista: nivel !== "local" } };
    return;
  }
  context.res = { status: 200, headers: SEM_CACHE, body: { ...(await db.lista(pool, { congregacoes, mes })), nivel } };
};
