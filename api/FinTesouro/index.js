// FinTesouro (FASE 10, Financeiro, parte 9, issue #126, 08/12/2026) — O TESOURO: os 3 centros de custo da Geral (o Presidente, o Tesouro Geral e
// a Convenção), que recebem o que o rateio divide dos 60% e pagam as saídas (regra em shared/finTesouro.js; o painel em shared/finTesouroDb.js; o
// livro, a saída, o estorno e o comprovante em shared/finCentrosDb.js, o conjunto "tesouro"). Tela aprovada: rodada 21, "r21-tesouro", opção 1.
//  GET  financeiro/tesouro                          o painel de hoje (a Tesouraria Geral e o Conselho Fiscal)
//  GET  financeiro/tesouro/livro?centro=&pagina=    o livro de um dos 3 centros (40 por página; sem página, a última)
//  POST financeiro/tesouro/saida {centro, dia, valor, descricao, comprovante}   a Geral (sempre com a foto da nota ou do recibo)
//  POST financeiro/tesouro/estornar {movimento, motivo}   a Geral, com a confirmação recente (a saída; a linha do rateio se corrige no rateio)
//  GET  financeiro/tesouro/comprovante-movimento?id=      o comprovante de uma saída (a Geral e o Conselho Fiscal)
// A congregação e a área veem o que os 60% delas levaram a cada centro na rota do rateio (financeiro/rateio), como o desenho. Sem "financeiro"
// nem "conselho_fiscal" é 403 em qualquer ação; quem não vê o tesouro recebe o mesmo 403 em tudo; o centro ou o movimento que não é do tesouro,
// o mesmo 404 do que não existe. Não há entrada à mão: o que entra é o rateio.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const { nomeDoArquivo } = require("../shared/finAbertura");
const livros = require("../shared/finCentrosDb");
const db = require("../shared/finTesouroDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_VER = "O tesouro, só a Tesouraria Geral e o Conselho Fiscal veem.";
const MSG_LANCAR = "Quem lança no tesouro é a Tesouraria Geral.";
const TESOURO = "tesouro";
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { naoExiste, conflito, proibido, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : proibido ? 403 : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401, sem uma das duas permissões é 403, mesmo numa ação que não existe
  const usuario = auth.exigirAlgumaPermissao(req, context, ["financeiro", "conselho_fiscal"]);
  if (!usuario) return;
  const financeiro = auth.visaoDaPermissao(usuario, "financeiro");
  const daGeral = !!financeiro && ehGeral(financeiro);
  const ve = daGeral || auth.temPermissao(usuario, "conselho_fiscal");
  const q = req.query || {};

  if (metodo === "GET" && !acao) {
    if (!ve) return erro(context, 403, MSG_VER);
    context.res = { status: 200, headers: SEM_CACHE, body: await db.painel(await getPool()) };
    return;
  }
  if (metodo === "GET" && acao === "livro") {
    if (!ve) return erro(context, 403, MSG_VER);
    const centro = auth.idDeRota(q.centro);
    if (!centro) return erro(context, 404, "Registro não encontrado.");
    const pagina = q.pagina === undefined || q.pagina === "" ? null : auth.idDeRota(q.pagina);
    return responder(context, await livros.livro(await getPool(), centro, pagina, TESOURO));
  }
  if (metodo === "GET" && acao === "comprovante-movimento") {
    if (!ve) return erro(context, 403, MSG_VER);
    const id = auth.idDeRota(q.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await livros.comprovante(await getPool(), id, { urlAssinada: storage.urlDocumentoComSas }, TESOURO));
  }
  if (metodo === "POST" && acao === "saida") {
    if (!daGeral) return erro(context, 403, MSG_LANCAR);
    const corpo = corpoDe(req);
    if (corpo.comprovante === undefined || corpo.comprovante === null) return erro(context, 422, "Anexe a foto da nota ou do recibo.");
    const v = anexo.validar(corpo.comprovante);
    if (!v.ok) return erro(context, 422, v.mensagem);
    const arquivo = nomeDoArquivo(corpo.comprovante.nome);
    if (!arquivo) return erro(context, 422, "O comprovante veio sem o nome do arquivo: anexe de novo.");
    return responder(context, await livros.lancar(await getPool(), "SAIDA", { dados: corpo, por: Number(usuario.membroId), comprovante: v, arquivo,
      guardar: storage.salvarComprovanteCentro, apagar: storage.excluirDocumento }, TESOURO), 201);
  }
  if (metodo === "POST" && acao === "estornar") {
    if (!daGeral) return erro(context, 403, MSG_LANCAR);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    const id = auth.idDeRota(corpo.movimento);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await livros.estornar(await getPool(), { id, dados: corpo, por: Number(usuario.membroId) }, TESOURO), 201);
  }
  return erro(context, 404, "Registro não encontrado.");
});
