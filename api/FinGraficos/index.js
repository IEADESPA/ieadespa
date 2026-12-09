// FinGraficos (FASE 10, Financeiro, parte 12, issue #128, 08/12/2026) — "MONTE O SEU GRÁFICO" (regra em shared/finGraficos.js, consultas em
// shared/finGraficosDb.js). Tela aprovada: rodada 20, "r20-relatorios", opção 3, a aba "Meus gráficos" da Visão geral.
//  GET  financeiro/graficos?ate=AAAA-MM   os valores de cada congregação do escopo, mês a mês, nos 13 meses até o mês (sem mês, o de hoje), os números
//                                         do nível e os gráficos guardados da pessoa
//  POST financeiro/graficos/guardar       { nome, montagem: { numeros, jeito, periodo, por } } → o gráfico guardado (até 8 por pessoa)
//  POST financeiro/graficos/apagar        { id } → apaga um gráfico da própria pessoa
// Quem vê: a tesouraria (financeiro) no escopo dela e o Conselho Fiscal. A Tesouraria Geral e o Conselho Fiscal veem a Igreja toda (com os 3
// centros da Geral); a área, as congregações dela; a congregação, a dela. O gráfico guardado é só da pessoa: o de outra pessoa e o que não existe
// têm a mesma resposta (404).
// Quem só VÊ o Financeiro ("financeiro_ver", issue #142: o Secretário Geral, ou quem tiver só ele) também guarda e apaga os PRÓPRIOS gráficos, no nível em que
// os vê: não mexe no dinheiro, só na montagem dele (sempre pelo membroId de quem pede). Lançar, fechar e pagar continuam recusados nas outras rotas.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const regra = require("../shared/finGraficos");
const db = require("../shared/finGraficosDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const ACOES = new Map([["", "GET"], ["guardar", "POST"], ["apagar", "POST"]]);
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { naoExiste, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : 422, headers: SEM_CACHE, body: corpo };
};
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

module.exports = async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401, sem "financeiro", "financeiro_ver" nem "conselho_fiscal" é 403, mesmo numa ação que não existe
  const usuario = auth.exigirAlgumaPermissao(req, context, ["financeiro", "financeiro_ver", "conselho_fiscal"]);
  if (!usuario) return;
  const financeiro = auth.visaoDaPermissao(usuario, ["financeiro", "financeiro_ver"]);
  const conselho = auth.temPermissao(usuario, "conselho_fiscal");
  const nivel = regra.nivelDaVisao({ daGeral: !!financeiro && ehGeral(financeiro), conselho, nivel: financeiro && financeiro.nivel });
  // a Igreja toda vê todas as congregações (o Conselho Fiscal também, como no tesouro); a área e a congregação, o escopo da tesouraria
  const visao = nivel === "geral" ? { ...(financeiro || usuario), escopoCongregacoes: "TODAS" } : financeiro;
  const membroId = Number(usuario.membroId) || null;
  // cada ação tem o seu método: a que não existe é 404; o método errado numa que existe, 405
  if (!ACOES.has(acao)) return erro(context, 404, "Registro não encontrado.");
  if (ACOES.get(acao) !== metodo) return erro(context, 405, "Método não permitido.");

  if (!acao) {
    const ate = regra.mesPedido((req.query || {}).ate, hojeBrasilia());
    if (!ate) return erro(context, 422, "Mês inválido.");
    const pool = await getPool();
    const d = await db.dados(pool, { visao, nivel, ate });
    const areas = [...new Set(d.congregacoes.map((x) => x.area).filter(Boolean))];
    const rotulo = nivel === "geral" ? "Igreja toda" : nivel === "area" ? (areas[0] || "A área") : ((d.congregacoes[0] || {}).nome || "A congregação");
    context.res = {
      status: 200, headers: SEM_CACHE,
      body: { sucesso: true, nivel, rotulo, ate, meses: d.meses, numeros: regra.numerosDo(nivel), padrao: regra.PADRAO[nivel], por: regra.POR[nivel],
        congregacoes: d.congregacoes, linhas: d.linhas, guardados: await db.guardados(pool, membroId, nivel), maxGuardados: regra.MAX_GUARDADOS }
    };
    return;
  }
  if (acao === "guardar") return responder(context, await db.guardar(await getPool(), { membroId, nivel, dados: corpoDe(req) }), 201);
  const id = auth.idDeRota(corpoDe(req).id);
  if (!id) return erro(context, 404, "Registro não encontrado.");
  return responder(context, await db.apagar(await getPool(), { membroId, nivel, id }));
};
