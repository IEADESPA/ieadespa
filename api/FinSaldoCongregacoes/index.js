// FinSaldoCongregacoes (FASE 10, Financeiro, parte 7, 03/12/2026) — QUANTO CADA CONGREGAÇÃO TEM NA GERAL, como um extrato de banco, sem mês (regra em
// shared/finSaldos.js, consultas em shared/finSaldosDb.js). Tela aprovada: rodada 26, "r26-saldo-congregacoes", opção 1 (versão única), com o saldo de
// abertura da rodada 27 ("r27-saldos-abertura") como a 1ª linha do extrato e o cartão dele na tela da congregação.
//  GET financeiro/saldo-congregacoes                    a Geral: os números da Igreja toda, as áreas e a lista de uma (?area=, a 1ª se não disser);
//                                                       a área: as congregações dela; a congregação (uma só no escopo): o extrato dela
//  GET financeiro/saldo-congregacoes?congregacao=ID     o extrato de uma congregação do escopo (o lado direito da Geral; a área que escolheu uma)
// Sem a permissão "financeiro" é 403; a congregação fora do escopo e a que não existe têm o mesmo 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo } = require("../shared/escopoRotas");
const db = require("../shared/finSaldosDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const NAO_ACHOU = "Congregação não encontrada.";

module.exports = async function (context, req) {
  // a porta vem antes de tudo: sem sessão é 401 e sem a permissão é 403
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  if (String(req.method || "GET").toUpperCase() !== "GET") return erro(context, 404, "Registro não encontrado.");
  const q = req.query || {};
  const pool = await getPool();

  if (q.congregacao !== undefined && q.congregacao !== "") {
    const id = auth.idDeRota(q.congregacao);
    if (!id || !(await congregacaoNoEscopo(pool, usuario, id))) return erro(context, 404, NAO_ACHOU);
    const r = await db.extrato(pool, id);
    if (r.naoExiste) return erro(context, 404, NAO_ACHOU);
    context.res = { status: 200, headers: SEM_CACHE, body: r };
    return;
  }
  if (ehGeral(usuario)) {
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
};
