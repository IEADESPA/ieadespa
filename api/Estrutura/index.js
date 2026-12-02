// Estrutura (FASE 10, módulo 3; desenho aprovado nas rodadas 32 a 35) — a LEITURA do módulo novo.
// GET /api/estrutura/inicio             -> o nível de quem vê (local, área ou Geral), o texto de "quem está vendo", as congregações e as áreas que alcança
// GET /api/estrutura/congregacoes/{id}  -> a ficha da congregação (r32-ficha): o número, a área, a diretoria do ano com o vago, os pontos de culto, as pessoas
// GET /api/estrutura/areas/{id}         -> a ficha da área: a diretoria da área e as congregações pelo número, com o dirigente, os vagos e a situação
// ESCOPO: a permissão "estrutura" (auth.exigirPermissao devolve a VISÃO dela) e o lugar no alcance (shared/estruturaDb.js). A congregação ou a área que não
// existe e a que está fora do escopo recebem a MESMA resposta (404): a rota não serve de sonda. Id malformado: 400, sem ir ao banco.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const db = require("../shared/estruturaDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const NAO_ACHOU = { congregacoes: "Congregação não encontrada.", areas: "Área não encontrada." };

module.exports = async function (context, req) {
  const visao = auth.exigirPermissao(req, context, "estrutura");
  if (!visao) return;
  const dados = context.bindingData || {};
  const acao = dados.acao || "";
  const metodo = String(req.method || "GET").toUpperCase();
  const responder = (status, body) => { context.res = { status, headers: SEM_CACHE, body }; };

  if (metodo !== "GET" || !["inicio", "congregacoes", "areas"].includes(acao)) {
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } };
    return;
  }
  try {
    if (acao === "inicio") {
      const pool = await getPool();
      responder(200, { sucesso: true, ...(await db.inicio(pool, visao, hojeBrasilia())) });
      return;
    }
    const id = auth.idDeRota(dados.id);
    if (!id) { responder(400, { sucesso: false, mensagem: acao === "areas" ? "Área inválida." : "Congregação inválida." }); return; }
    const pool = await getPool();
    const ficha = acao === "areas" ? await db.fichaArea(pool, visao, id, hojeBrasilia()) : await db.fichaCongregacao(pool, visao, id, hojeBrasilia());
    if (!ficha) { responder(404, { sucesso: false, mensagem: NAO_ACHOU[acao] }); return; }
    responder(200, { sucesso: true, ...ficha });
  } catch (e) {
    context.log.error("[Estrutura]", acao, e && e.message);
    responder(500, { sucesso: false, mensagem: "Não deu para abrir a Estrutura agora. Tente de novo em instantes." });
  }
};
