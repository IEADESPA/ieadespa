// FinSaldoCongregacoes (FASE 10, Financeiro, parte 7, 03/12/2026) — QUANTO CADA CONGREGAÇÃO TEM NA GERAL, como um extrato de banco, sem mês (regra em
// shared/finSaldos.js, consultas em shared/finSaldosDb.js). Tela aprovada: rodada 26, "r26-saldo-congregacoes", opção 1 (versão única), com o saldo de
// abertura da rodada 27 ("r27-saldos-abertura") como a 1ª linha do extrato e o cartão dele na tela da congregação.
//  GET financeiro/saldo-congregacoes                    a Geral: os números da Igreja toda, as áreas e a lista de uma (?area=, a 1ª se não disser);
//                                                       a área: as congregações dela; a congregação (uma só no escopo): o extrato dela
//  GET financeiro/saldo-congregacoes?congregacao=ID     o extrato de uma congregação do escopo (o lado direito da Geral; a área que escolheu uma)
// A entrada que a Geral lança à mão no caixa da congregação (#339, 31/12/2026: o saldo anterior ou outra; fora da folha, do relatório do mês e da
// divisão 60/40), pelo livro dos centros (shared/finCentrosDb.js, o conjunto "congregacoes"). Só a Tesouraria Geral, e só ela abre o comprovante:
//  POST financeiro/saldo-congregacoes/entrada {centro, dia, categoria, valor, descricao, comprovante?}
//  POST financeiro/saldo-congregacoes/estornar {movimento, motivo}   com a confirmação recente
//  GET  financeiro/saldo-congregacoes/comprovante-movimento?id=
// Sem a permissão "financeiro" é 403 em qualquer ação; a congregação fora do escopo e a que não existe têm o mesmo 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const { anexoDoLivro } = require("../shared/finCentrosAnexo");
const storage = require("../shared/storage");
const livros = require("../shared/finCentrosDb");
const db = require("../shared/finSaldosDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const NAO_ACHOU = "Congregação não encontrada.";
const NAO_EXISTE = "Registro não encontrado.";
const MSG_LANCAR = "Quem lança no caixa da congregação é a Tesouraria Geral.";
const MSG_COMPROVANTE = "O comprovante da entrada, só a Tesouraria Geral abre.";
const CONJUNTO = "congregacoes";
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, NAO_EXISTE);
  const { naoExiste, conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

module.exports = comConflito(async function (context, req) {
  // a porta vem antes de tudo: sem sessão é 401 e sem a permissão é 403
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  const daGeral = ehGeral(usuario);
  const q = req.query || {};

  if (metodo === "POST" && acao === "entrada") {
    if (!daGeral) return erro(context, 403, MSG_LANCAR);
    const corpo = corpoDe(req);
    const a = anexoDoLivro(corpo.comprovante, { obrigatorio: false });
    if (!a.ok) return erro(context, 422, a.mensagem);
    return responder(context, await livros.lancar(await getPool(), "ENTRADA", { dados: corpo, por: Number(usuario.membroId), comprovante: a.comprovante, arquivo: a.arquivo,
      guardar: storage.salvarComprovanteCentro, apagar: storage.excluirDocumento }, CONJUNTO), 201);
  }
  if (metodo === "POST" && acao === "estornar") {
    if (!daGeral) return erro(context, 403, MSG_LANCAR);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    const id = auth.idDeRota(corpo.movimento);
    if (!id) return erro(context, 404, NAO_EXISTE);
    return responder(context, await livros.estornar(await getPool(), { id, dados: corpo, por: Number(usuario.membroId) }, CONJUNTO), 201);
  }
  if (metodo === "GET" && acao === "comprovante-movimento") {
    if (!daGeral) return erro(context, 403, MSG_COMPROVANTE);
    const id = auth.idDeRota(q.id);
    if (!id) return erro(context, 404, NAO_EXISTE);
    return responder(context, await livros.comprovante(await getPool(), id, { urlAssinada: storage.urlDocumentoComSas }, CONJUNTO));
  }
  if (metodo !== "GET" || acao) return erro(context, 404, NAO_EXISTE);
  const pool = await getPool();

  if (q.congregacao !== undefined && q.congregacao !== "") {
    const id = auth.idDeRota(q.congregacao);
    if (!id || !(await congregacaoNoEscopo(pool, usuario, id))) return erro(context, 404, NAO_ACHOU);
    const agir = auth.visaoParaAgir(usuario, "financeiro");
    const r = await db.extrato(pool, id, { daGeral, lanca: !!agir && ehGeral(agir) });
    if (r.naoExiste) return erro(context, 404, NAO_ACHOU);
    context.res = { status: 200, headers: SEM_CACHE, body: r };
    return;
  }
  if (daGeral) {
    const areaPedida = q.area === "0" ? 0 : auth.idDeRota(q.area);
    context.res = { status: 200, headers: SEM_CACHE, body: await db.painelGeral(pool, usuario, areaPedida) };
    return;
  }
  const minhas = await db.congregacoes(pool, usuario);
  if (usuario.nivel === "CONGREGACAO" && minhas.length === 1) {
    const r = await db.extrato(pool, minhas[0].id, { comDespesas: true });
    context.res = { status: 200, headers: SEM_CACHE, body: { ...r, nivel: "local" } };
    return;
  }
  context.res = { status: 200, headers: SEM_CACHE, body: await db.painelArea(pool, minhas) };
});
