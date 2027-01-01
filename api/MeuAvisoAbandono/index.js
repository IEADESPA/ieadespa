// MeuAvisoAbandono (FASE 10, Membros, missão B, fatia 4, 23/12/2026, #78) — a própria pessoa e o aviso dos 15 dias (r29-abandono, membro): quer voltar a frequentar
// (o pedido é arquivado, e quem pediu fica sabendo), quer conversar com o pastor (o dirigente recebe o recado) ou quer a carta de mudança (essa resposta é o
// próprio pedido da carta, api/MinhaSaida, que arquiva o pedido de abandono). Vale até a Câmara de liderança decidir.
//
// GET  /api/meu-aviso-abandono?matricula=123                    -> { aviso } (null quando não há aviso aberto)
// POST /api/meu-aviso-abandono/responder { matricula, resposta } -> resposta: "VOLTAR" ou "PASTOR"
// Autoatendimento: a matrícula é a da sessão (auth.exigirTitular).
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const banco = require("../shared/abandonoDb");
const avisos = require("../shared/abandonoAvisos");
const { pedidoDeFora } = require("../shared/abandono");
const { lerDirigente } = require("../shared/saidaRolDb");
const { hojeBrasilia } = require("../shared/dataBrasilia");

const json = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };

module.exports = async function (context, req) {
  const acao = String(((context && context.bindingData) || {}).acao || "").toLowerCase();
  const metodo = String(req.method || "").toUpperCase();
  if (metodo !== "GET" && metodo !== "POST") return json(context, 405, { sucesso: false, mensagem: "Método não suportado." });
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const usuario = auth.exigirTitular(req, context, metodo === "GET" ? (req.query || {}).matricula : corpo.matricula);
  if (!usuario) return;
  if (acao !== (metodo === "GET" ? "" : "responder")) return json(context, 404, { sucesso: false, mensagem: "Ação não reconhecida." });
  const membroId = Number(usuario.membroId), hoje = hojeBrasilia(), pool = await getPool();

  if (metodo === "GET") {
    const aberto = await banco.lerAvisoDaPessoa(pool, membroId, hoje);
    if (!aberto) return json(context, 200, { sucesso: true, hoje, aviso: null });
    const dirigente = await lerDirigente(pool, sql, { congregacaoId: aberto.congregacaoId, membroId, dia: hoje });
    const { congregacao, prazoAte, resposta, respondidoEm } = aberto.caso, pedidoOnde = pedidoDeFora(aberto.caso.pedidoOnde, congregacao);
    return json(context, 200, { sucesso: true, hoje, aviso: { congregacao, pedidoOnde, prazoAte, resposta, respondidoEm, pastor: dirigente && dirigente.nome } });
  }
  if (corpo.resposta !== "VOLTAR" && corpo.resposta !== "PASTOR") return json(context, 400, { sucesso: false, mensagem: "Escolha uma das respostas." });
  const feito = await banco.responder(pool, { membroId, resposta: corpo.resposta, hoje });
  if (!feito.ok) return json(context, 200, { sucesso: false, mensagem: feito.mensagem });
  const dirigente = corpo.resposta === "PASTOR" ? await lerDirigente(pool, sql, { congregacaoId: feito.congregacaoId, membroId, dia: hoje }) : null;
  await avisos.avisarResposta(pool, { resposta: corpo.resposta, caso: feito.caso, dirigente, hoje });
  return json(context, 200, { sucesso: true });
};
