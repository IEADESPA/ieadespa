// FinCaixa (FASE 10, Financeiro, parte 6, 02/12/2026) — O CAIXA ÚNICO, só da Tesouraria Geral (migração 208; regra em shared/finCaixa.js,
// consultas em shared/finCaixaDb.js). Tela aprovada: rodada 21, "r21-caixa", opção 1 (versão única, em 4 passos; os passos 1 e 2 são o "Receber o
// repasse" do r27, parte 5).
//  GET  financeiro/caixa                          o dia: o livro de hoje, a espécie no caixa, o Pix na conta geral hoje e o passo
//  POST financeiro/caixa/virar {como, valor, comprovante: {tipo, base64}}   a espécie toda do caixa virou Pix (BANCO ou PIX), com a foto
//  GET  financeiro/caixa/comprovante?id=          o endereço assinado e curto da foto do comprovante
// Quem não é da Tesouraria Geral recebe o mesmo 403 em qualquer ação (a rota não serve de sonda); o comprovante que não existe, o 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const db = require("../shared/finCaixaDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_GERAL = "O caixa único é da Tesouraria Geral.";
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { naoExiste, conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401, sem a permissão ou fora da Geral é 403, mesmo numa ação que não existe
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  if (!ehGeral(usuario)) return erro(context, 403, MSG_SO_GERAL);

  if (metodo === "GET" && !acao) {
    context.res = { status: 200, headers: SEM_CACHE, body: await db.painel(await getPool()) };
    return;
  }
  if (metodo === "GET" && acao === "comprovante") {
    const id = auth.idDeRota((req.query || {}).id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.comprovante(await getPool(), id, { urlAssinada: storage.urlDocumentoComSas }));
  }
  if (metodo === "POST" && acao === "virar") {
    const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    if (corpo.comprovante === undefined || corpo.comprovante === null) return erro(context, 422, "Anexe a foto do comprovante do depósito ou do Pix.");
    const v = anexo.validar(corpo.comprovante);
    if (!v.ok) return erro(context, 422, v.mensagem);
    return responder(context, await db.virar(await getPool(), { dados: corpo, por: Number(usuario.membroId), comprovante: v,
      guardar: storage.salvarComprovanteCaixa, apagar: storage.excluirDocumento }), 201);
  }
  return erro(context, 404, "Registro não encontrado.");
});
