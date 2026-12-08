// EstruturaIgrejas (FASE 10, módulo 3, F10; desenho aprovado: r35-igrejas, 27/11/2026).
// Só a Geral (exigirGeral):
// GET  /api/estrutura-igrejas/areas              -> as áreas e os números: cada área pelo número, com o pastor e as congregações (pelo número, com o
//                                                    dirigente); os totais e o próximo número; os níveis acima da área (ligados ou não)
// GET  /api/estrutura-igrejas/nova               -> o formulário da congregação nova: as áreas, o próximo número e os pontos de culto que podem virar
// POST /api/estrutura-igrejas/nova               -> cadastra { nome, areaId, abertaEm, cepNumero?, bairroId?, pontoId?, senha } (com a senha de quem cadastra)
// A congregação (e quem a alcança):
// GET  /api/estrutura-igrejas/ponto/{id}         -> os pontos de culto da congregação (para o formulário do ponto novo ou do que se muda)
// GET  /api/estrutura-igrejas/responsavel/{id}?q -> quem pode ser o responsável pelo ponto (membro da congregação, em comunhão), pelo nome
// POST /api/estrutura-igrejas/ponto/{id}         -> o ponto de culto novo ou o que se muda { pontoId?, bairroId, dia, hora, responsavelMembroId, endereco? }
// Quem alcança a área inteira:
// GET  /api/estrutura-igrejas/area/{id}          -> o aviso da congregação nova na área (aberta nos últimos 30 dias)
// ESCOPO: a permissão "estrutura" (a VISÃO dela). A congregação ou a área de fora e a que não existe recebem a MESMA resposta (404). Id malformado ou
// corpo que não é objeto: 400, sem ir ao banco. As regras e o banco em shared/estruturaIgrejas.js e shared/estruturaIgrejasDb.js.
const auth = require("../shared/auth");
const { exigirGeral } = require("../shared/escopoRotas");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const db = require("../shared/estruturaIgrejasDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const ROTAS = { GET: ["areas", "nova", "ponto", "responsavel", "area"], POST: ["nova", "ponto"] };
const SO_GERAL = new Set(["GET areas", "GET nova", "POST nova"]);
const COM_ID = new Set(["ponto", "responsavel", "area"]);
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
  const busca = req.query && typeof req.query.q === "string" ? req.query.q : "";

  try {
    const pool = await getPool();
    const hoje = hojeBrasilia();
    const ATOS = {
      "GET areas": () => db.areasDaGeral(pool, hoje),
      "GET nova": () => db.formNova(pool, hoje),
      "POST nova": () => db.criarCongregacao(pool, visao, corpo, hoje),
      "GET ponto": () => db.formPonto(pool, visao, id, hoje),
      "GET responsavel": () => db.buscarResponsavel(pool, visao, id, busca),
      "POST ponto": () => db.salvarPonto(pool, visao, id, corpo, hoje),
      "GET area": () => db.avisosDaArea(pool, visao, id, hoje)
    };
    const r = await ATOS[`${metodo} ${acao}`]();
    if (r.erro) { responder(r.erro.status, r.erro.body); return; }
    if (metodo === "GET") { responder(200, { sucesso: true, ...r }); return; }
    responder(r.status, r.body);
  } catch (e) {
    context.log.error("[EstruturaIgrejas]", acao, e && e.message);
    responder(500, { sucesso: false, mensagem: metodo === "GET" ? "Não deu para abrir agora. Tente de novo em instantes." : "Não deu para gravar agora. Tente de novo em instantes." });
  }
};
