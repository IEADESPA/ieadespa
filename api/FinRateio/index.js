// FinRateio (FASE 10, Financeiro, parte 8, issue #125, 08/12/2026) — O RATEIO dos 60% da Geral (migração 213; regra em shared/finRateio.js,
// consultas em shared/finRateioDb.js). Tela aprovada: rodada 21, "r21-rateio", opção 1 (versão única, as duas páginas, a congregação e a área).
//  GET  financeiro/rateio?de=&ate=           a Tesouraria Geral: a página 1 (os repasses conferidos no período e ainda não rateados, cada um
//                                            com os 60% dele; sem período, hoje); a congregação: para onde foram os 60% dela num mês
//                                            (?mes=AAAA-MM-01; sem mês, o último que teve rateio); a área: o rateio de HOJE, como o desenho (ele,
//                                            11/12/2026; o mês pedido não muda nada), e escolhe uma (?congregacao=ID)
//  GET  financeiro/rateio/ver?id=            a página 2: um rateio (só a Tesouraria Geral)
//  POST financeiro/rateio/ratear {repasses: [id]}                 só a Tesouraria Geral
//  POST financeiro/rateio/estornar {rateio, linhas: [id], motivo}  só a Tesouraria Geral, com a confirmação recente
// Sem a permissão "financeiro" é 403 em qualquer ação; a área e a congregação recebem o MESMO 403 na página 2, no ratear e no estornar, exista o
// rateio ou não; o rateio que não existe e a congregação fora do escopo, o mesmo 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { congregacoesDoEscopo } = require("../shared/finLancamentosDb");
const L = require("../shared/finLancamentos");
const regra = require("../shared/finRateio");
const db = require("../shared/finRateioDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_GERAL = "O rateio é da Tesouraria Geral.";
const RX_MES = /^\d{4}-\d{2}-01$/;
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { naoExiste, conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401 e sem a permissão é 403, mesmo numa ação que não existe
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  const geral = ehGeral(usuario);
  const q = req.query || {};

  if (metodo === "GET" && !acao) {
    const pool = await getPool();
    if (geral) {
      const p = regra.lerPeriodo({ de: q.de, ate: q.ate }, hojeBrasilia());
      if (!p.ok) return erro(context, 422, p.mensagem);
      return responder(context, await db.paginaUm(pool, { de: p.de, ate: p.ate }));
    }
    let mes = null;
    if (q.mes !== undefined && q.mes !== "") {
      if (typeof q.mes !== "string" || !RX_MES.test(q.mes) || !L.dataValida(q.mes)) return erro(context, 422, "Confira o mês.");
      mes = q.mes;
    }
    let congregacaoId = null;
    if (q.congregacao !== undefined && q.congregacao !== "") {
      congregacaoId = auth.idDeRota(q.congregacao);
      if (!congregacaoId || !(await congregacaoNoEscopo(pool, usuario, congregacaoId))) return erro(context, 404, "Congregação não encontrada.");
    }
    const minhas = await congregacoesDoEscopo(pool, usuario);
    const local = usuario.nivel === "CONGREGACAO" && minhas.length === 1;
    // a área vê o rateio de hoje, como o desenho (ele, 11/12/2026); a congregação, o mês
    const r = await db.daCongregacoes(pool, usuario, { mes, congregacaoId, hoje: !local });
    context.res = { status: 200, headers: SEM_CACHE, body: { ...r, nivel: local ? "local" : "area",
      congregacao: local ? minhas[0].nome : null, congregacaoId: local ? minhas[0].id : null, area: local ? null : (minhas.find((x) => x.area) || {}).area || null,
      congregacoes: local ? [] : minhas.map((x) => ({ id: x.id, nome: x.nome })) } };
    return;
  }
  if (metodo === "GET" && acao === "ver") {
    if (!geral) return erro(context, 403, MSG_SO_GERAL);
    const id = auth.idDeRota(q.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.ver(await getPool(), id));
  }
  if (metodo === "POST" && acao === "ratear") {
    if (!geral) return erro(context, 403, MSG_SO_GERAL);
    return responder(context, await db.ratear(await getPool(), { dados: corpoDe(req), por: Number(usuario.membroId) }), 201);
  }
  if (metodo === "POST" && acao === "estornar") {
    if (!geral) return erro(context, 403, MSG_SO_GERAL);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    const id = auth.idDeRota(corpo.rateio);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.estornar(await getPool(), { rateioId: id, dados: corpo, por: Number(usuario.membroId) }), 201);
  }
  return erro(context, 404, "Registro não encontrado.");
});
