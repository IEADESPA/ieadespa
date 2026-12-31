// ExcluirFichas (issue #341, 30/12/2026) — excluir a ficha que não devia ter entrado: quem veio na planilha e já tinha saído do ministério. Só a Geral, com a
// permissão "pessoas" de verdade ("pessoas_ver" não serve nem para ler), e só até a data de shared/excluirFicha.js. Não é a saída do rol.
// GET  /api/excluir-fichas             -> { pode, ate, maximo, motivos }: a tela só mostra os botões com "pode"
// GET  /api/excluir-fichas?ids=1,2     -> também as fichas, cada uma com o que a impede de sair (vazio = sai)
// POST /api/excluir-fichas             -> { matriculas: [1, 2], motivo, senha }: exclui as que podem; responde as que saíram e as que ficaram, com o porquê
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { criarLimitador } = require("../shared/limiteTaxa");
const db = require("../shared/excluirFichaDb");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 20 });   // cada pedido confere o banco inteiro
const semCache = { "Content-Type": "application/json", "Cache-Control": "no-store" };

module.exports = async function (context, req) {
  const visao = auth.exigirPermissaoParaAgir(req, context, "pessoas");
  if (!visao) return;
  const responder = (status, body) => { context.res = { status, headers: semCache, body }; };
  if (!ehGeral(visao)) { responder(403, { sucesso: false, mensagem: "Excluir a ficha é só da Secretaria Geral." }); return; }
  const metodo = String(req.method || "GET").toUpperCase();
  const comFichas = metodo === "POST" || (req.query && req.query.ids !== undefined);
  if (comFichas) {
    const lim = limitador.registrar(`p${visao.membroId}`);
    if (!lim.permitido) {
      context.res = { status: 429, headers: { ...semCache, "Retry-After": String(lim.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitos pedidos seguidos. Aguarde um minuto." } };
      return;
    }
  }
  const pool = await getPool();
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const r = metodo === "POST" ? await db.excluir(pool, visao, corpo, hojeBrasilia()) : await db.formulario(pool, visao, comFichas ? req.query.ids : undefined, hojeBrasilia());
  if (r.erro) responder(r.erro.status, r.erro.body);
  else responder(200, r.body || r);
};
