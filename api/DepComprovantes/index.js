// DepComprovantes (#194, 22/12/2026) — a Tesouraria Geral confere os COMPROVANTES DOS DEPARTAMENTOS (Financeiro › Comprovantes dos departamentos; r39,
// aprovada em 18/12/2026). Consultas e regra em shared/depComprovantesDb.js. Só a Tesouraria Geral: a permissão "financeiro" no nível geral.
//  GET  financeiro/comprovantes-departamentos?mes=2027-02      a fila (o que espera e o que não bateu, de qualquer mês) e o que já foi lançado no mês
//  GET  financeiro/comprovantes-departamentos/foto?id=         o endereço assinado e curto da foto
//  POST financeiro/comprovantes-departamentos/conferir {id}    bate com a conta: lança a parte inteira no centro de custo
//  POST financeiro/comprovantes-departamentos/nao-bate {id, valorVisto, motivo}   nada entra; a congregação é avisada
//  POST financeiro/comprovantes-departamentos/estornar {id, motivo}   o estorno no livro do centro, com a confirmação recente; volta à fila
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const storage = require("../shared/storage");
const { mesDaChave } = require("../shared/depFichaDb");
const db = require("../shared/depComprovantesDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? 200 : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  if (!ehGeral(usuario)) return erro(context, 403, "Quem confere os comprovantes dos departamentos é a Tesouraria Geral.");
  const q = req.query || {}, corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {}, por = Number(usuario.membroId);

  if (metodo === "GET" && !acao) {
    const mes = mesDaChave(q.mes);
    return mes ? responder(context, await db.painel(await getPool(), mes)) : erro(context, 404, "Registro não encontrado.");
  }
  const id = auth.idDeRota(metodo === "GET" ? q.id : corpo.id);
  if (metodo === "GET" && acao === "foto" && id) return responder(context, await db.foto(await getPool(), id, null, { urlAssinada: storage.urlDocumentoComSas }));
  if (metodo === "POST" && acao === "conferir" && id) return responder(context, await db.conferir(await getPool(), { id, por }));
  if (metodo === "POST" && acao === "nao-bate" && id) return responder(context, await db.naoBate(await getPool(), { id, dados: corpo, por }));
  if (metodo === "POST" && acao === "estornar") {
    if (!auth.exigirFatorRecente(req, context)) return;
    if (id) return responder(context, await db.estornar(await getPool(), { id, dados: corpo, por }));
  }
  return erro(context, 404, "Registro não encontrado.");
}, "Outra pessoa conferiu este comprovante agora. Abra de novo.");
