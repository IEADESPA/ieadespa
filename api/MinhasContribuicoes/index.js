// MinhasContribuicoes (FASE 10, Financeiro, parte 11a, issue #134, 08/12/2026) — "MINHAS CONTRIBUIÇÕES", na Minha vida do membro (a regra em
// shared/finContribuicoes.js, as consultas em shared/finContribuicoesDb.js). Tela aprovada: rodada 37, "r37-contribuicoes", opção 1 (o "Meus dízimos"
// da r22 cresce).
//  GET minhas-contribuicoes/{matricula}   o que a tesouraria lançou no nome dele, mês a mês, desde 01/01/2027; os Pix esperando o recibo e os não
//                                         confirmados, com o motivo; a conta do Pix e a congregação (informar um Pix continua em meu-dizimo-digital)
// Autoatendimento: a matrícula da rota tem de ser a da sessão (exigirTitular: 401 sem sessão, 400 malformada, 403 de outra pessoa, exista ou não).
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const db = require("../shared/finContribuicoesDb");

const SEM_CACHE = { "Cache-Control": "no-store" };

module.exports = async function (context, req) {
  const usuario = auth.exigirTitular(req, context, context.bindingData && context.bindingData.matricula);
  if (!usuario) return;
  if (String(req.method || "GET").toUpperCase() !== "GET") {
    context.res = { status: 405, headers: SEM_CACHE, body: { sucesso: false, mensagem: "Método não permitido." } };
    return;
  }
  context.res = { status: 200, headers: SEM_CACHE, body: await db.contribuicoes(await getPool(), { membroId: Number(usuario.membroId) }) };
};
