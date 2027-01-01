// AcessoPorEmail (issue #356, 31/12/2026) — a secretaria envia o acesso ao e-mail da ficha: a pessoa sem senha recebe a matrícula e um botão, e cria a senha
// dela. Quem pode é quem pode gerar a senha provisória (GestaoPinMembro): "pessoas" de verdade, a pessoa no escopo, a régua do nível de cima para quem tem
// cargo (com a confirmação recente) e nunca a si mesmo. As regras em shared/acessoEmailDb.js.
// GET  /api/acesso-email?ids=1,2          -> { pessoas: [{ membroId, nome, congregacao, email (encurtado), acesso: { estado, em }, impede }], naoAchadas }
// POST /api/acesso-email { matriculas }   -> { enviados, naFila, naoSairam, ficam, naoAchadas, ate } (até 50)
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { criarLimitador } = require("../shared/limiteTaxa");
const db = require("../shared/acessoEmailDb");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const semCache = { "Content-Type": "application/json", "Cache-Control": "no-store" };

module.exports = async function (context, req) {
  const visao = auth.exigirPermissaoParaAgir(req, context, "pessoas");
  if (!visao) return;
  const lim = limitador.registrar(`p${visao.membroId}`);
  if (!lim.permitido) {
    context.res = { status: 429, headers: { ...semCache, "Retry-After": String(lim.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitos pedidos seguidos. Aguarde um minuto." } };
    return;
  }
  const pool = await getPool();
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const r = String(req.method).toUpperCase() === "POST"
    ? await db.pedir(pool, visao, corpo, { confirmado: () => auth.exigirFatorRecente(req, context), log: context.log })
    : await db.formulario(pool, visao, req.query && req.query.ids);
  if (!r) return;   // falta a confirmação recente (428): a resposta já foi dada
  context.res = r.erro ? { status: r.erro.status, headers: semCache, body: r.erro.body } : { status: 200, headers: semCache, body: r };
};
