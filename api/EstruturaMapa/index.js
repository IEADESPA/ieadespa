// EstruturaMapa (FASE 10, módulo 3, F9; desenho aprovado: r32-mapa e r33-mapa, 25/11/2026).
// A congregação (só ela vê cada membro):
// GET  /api/estrutura-mapa/congregacao/{id}   -> o mapa da congregação: cada membro com o ponto (o arrastado até a casa ou o meio do bairro da ficha),
//                                                o resumo, os pontos de culto e o ponto da congregação. A área e a Geral recebem 403.
// GET  /api/estrutura-mapa/membro/{membroId}  -> o alfinete de um membro (a ficha dele, "O alfinete da casa"): o ponto, o meio do bairro e o desenho
// POST /api/estrutura-mapa/ponto/{membroId}   -> a secretaria solta o alfinete na casa { lat, lng } (vale enquanto a rua e o número forem os mesmos)
// POST /api/estrutura-mapa/pedir-bairro/{id}  -> o bairro que não está na lista: o pedido à Geral { nome } (o id é o da congregação que pede)
// A área e a Geral (e a congregação, a dela):
// GET  /api/estrutura-mapa/contagem           -> a contagem por bairro da ficha, sem pessoa; as fichas sem bairro da lista; onde falta igreja
// GET  /api/estrutura-mapa/escolher           -> a lista dos bairros e vilas para escolher na ficha (com a marca da zona rural), sem dado de ninguém
// Só a Geral (exigirGeral):
// GET  /api/estrutura-mapa/bairros            -> a lista dos bairros de Parauapebas (pela ficha, o meio posto ou não), os pedidos e os escritos à mão
// POST /api/estrutura-mapa/bairro             -> o bairro novo { nome, lat?, lng?, rural? }
// POST /api/estrutura-mapa/bairro-mudar       -> muda o nome, o meio ou a marca { bairroId, versao, nome?, lat?, lng?, rural? }
// POST /api/estrutura-mapa/pedido/{id}        -> responde o pedido { acao: POR | MESMO | RECUSAR, bairroId? }
// POST /api/estrutura-mapa/passar             -> passa os escritos à mão para um bairro da lista { textos: [...], bairroId }
// ESCOPO: a permissão "estrutura" (a VISÃO dela). A congregação ou o membro de fora e o que não existe recebem a MESMA resposta (404). Id malformado ou
// corpo que não é objeto: 400, sem ir ao banco. As regras e o banco em shared/estruturaMapa.js e shared/estruturaMapaDb.js.
const auth = require("../shared/auth");
const { exigirGeral } = require("../shared/escopoRotas");
const { getPool } = require("../shared/db");
const db = require("../shared/estruturaMapaDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const ROTAS = { GET: ["congregacao", "membro", "contagem", "escolher", "bairros"], POST: ["ponto", "pedir-bairro", "bairro", "bairro-mudar", "pedido", "passar"] };
const SO_GERAL = new Set(["GET bairros", "POST bairro", "POST bairro-mudar", "POST pedido", "POST passar"]);
const COM_ID = new Set(["congregacao", "membro", "ponto", "pedir-bairro", "pedido"]);
const objeto = (b) => !!b && typeof b === "object" && !Array.isArray(b);

module.exports = async function (context, req) {
  const dados = context.bindingData || {};
  const acao = dados.acao || "";
  const metodo = String(req.method || "GET").toUpperCase();
  if (!(ROTAS[metodo] || []).includes(acao)) {
    // a sessão primeiro: sem login, 401 (a rota não diz o que existe)
    if (!auth.exigirPermissao(req, context, "estrutura")) return;
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } };
    return;
  }
  const visao = SO_GERAL.has(`${metodo} ${acao}`) ? exigirGeral(req, context, "estrutura") : auth.exigirPermissao(req, context, "estrutura");
  if (!visao) return;
  const responder = (status, body) => { context.res = { status, headers: SEM_CACHE, body }; };
  const id = COM_ID.has(acao) ? auth.idDeRota(dados.id) : null;
  if (COM_ID.has(acao) && !id) { responder(400, { sucesso: false, mensagem: "Pedido inválido." }); return; }
  if (metodo === "POST" && !objeto(req.body)) { responder(400, { sucesso: false, mensagem: "Pedido inválido." }); return; }
  const corpo = objeto(req.body) ? req.body : {};

  try {
    const pool = await getPool();
    const ATOS = {
      "GET congregacao": () => db.mapaDaCongregacao(pool, visao, id),
      "GET membro": () => db.pontoDoMembro(pool, visao, id),
      "GET contagem": () => db.contagem(pool, visao),
      "GET escolher": () => db.paraEscolher(pool),
      "GET bairros": () => db.bairrosDaGeral(pool),
      "POST ponto": () => db.porPonto(pool, visao, id, corpo),
      "POST pedir-bairro": () => db.pedirBairro(pool, visao, id, corpo),
      "POST bairro": () => db.bairroNovo(pool, visao, corpo),
      "POST bairro-mudar": () => db.mudarBairro(pool, visao, corpo),
      "POST pedido": () => db.responderPedido(pool, visao, id, corpo),
      "POST passar": () => db.passarEscritos(pool, visao, corpo)
    };
    const r = await ATOS[`${metodo} ${acao}`]();
    if (r.erro) { responder(r.erro.status, r.erro.body); return; }
    if (metodo === "GET") { responder(200, { sucesso: true, ...r }); return; }
    responder(r.status, r.body);
  } catch (e) {
    context.log.error("[EstruturaMapa]", acao, e && e.message);
    responder(500, { sucesso: false, mensagem: metodo === "GET" ? "Não deu para abrir o mapa agora. Tente de novo em instantes." : "Não deu para gravar agora. Tente de novo em instantes." });
  }
};
