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
// POST /api/estrutura-igrejas/ponto-encerrar/{id} -> "Encerrar este ponto" (r37Ponto) { pontoId, desde } (desde: o primeiro dia sem o ponto; hoje, na hora;
//                                                   depois, a rotina das 7h; null desmarca). Os membros dele continuam na congregação
// Quem alcança a área inteira:
// GET  /api/estrutura-igrejas/area/{id}          -> o aviso da área: a congregação nova (aberta nos últimos 30 dias) e a que chega numa mudança marcada
// A área nova e trocar o pastor de área (r36-area, 08/12/2026), só a Geral:
// GET  /api/estrutura-igrejas/pastor?q=          -> quem pode ser pastor de área, pelo nome (com o cadeado de quem ainda não tem os 90 dias de membro)
// GET  /api/estrutura-igrejas/area-nova          -> o formulário: o próximo número, o nome sugerido e as congregações (com a área de hoje)
// POST /api/estrutura-igrejas/area-nova          -> cria { nome, pastorMembroId, congregacaoIds[], senha }; o pastor recebe o termo de posse
// GET  /api/estrutura-igrejas/trocar-pastor/{id} -> a área, o pastor de hoje e a troca já marcada
// POST /api/estrutura-igrejas/trocar-pastor/{id} -> troca { membroId, desde, decididoPor, senha }: o de hoje acaba na véspera, as sessões dele caem
// Mudar de área, fechar ou juntar (r35-mudar, F10b), só a Geral, com a senha de quem faz; com data (hoje: na hora; depois: a rotina das 7h):
// GET  /api/estrutura-igrejas/mudar/{id}         -> o formulário de mudar de área: a congregação, as áreas e a mudança já marcada
// POST /api/estrutura-igrejas/mudar/{id}         -> marca { areaId, desde, motivo?, senha } (marcar de novo vale por cima)
// GET  /api/estrutura-igrejas/juntar/{id}        -> o formulário de fechar e juntar: as que podem receber e o número, que continua dela
// POST /api/estrutura-igrejas/juntar/{id}        -> marca { recebeId, em, senha }: os membros, o dízimo e os pontos passam; os cargos acabam e as sessões caem
// POST /api/estrutura-igrejas/desmarcar/{id}     -> desmarca a mudança ou o fechamento que ainda não valeu
// Excluir a congregação desativada e vazia (#333, 30/12/2026), só a Geral, com a senha de quem faz:
// GET  /api/estrutura-igrejas/excluir/{id}       -> a congregação e o que ela ainda tem (vazio = pode excluir)
// POST /api/estrutura-igrejas/excluir/{id}       -> exclui { senha }: some das listas, do site e do mapa; nada se apaga
// POST /api/estrutura-igrejas/trazer/{id}        -> traz a excluída de volta { senha } (a lista delas vem em "areas")
// A congregação (e quem a alcança):
// GET  /api/estrutura-igrejas/troca/{id}         -> a troca do pastor de área marcada (r36AreaLocal), ou nada
// GET  /api/estrutura-igrejas/chegaram/{id}      -> os que chegaram de uma congregação que fechou e se juntou a esta (r35MuLocal, 30 dias)
// ESCOPO: a permissão "estrutura" (a VISÃO dela). A congregação ou a área de fora e a que não existe recebem a MESMA resposta (404). Id malformado ou
// corpo que não é objeto: 400, sem ir ao banco. As regras e o banco em shared/estruturaIgrejas.js e shared/estruturaIgrejasDb.js.
const auth = require("../shared/auth");
const { exigirGeral } = require("../shared/escopoRotas");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const db = require("../shared/estruturaIgrejasDb");
const dbAreas = require("../shared/estruturaAreasDb");
const dbMud = require("../shared/estruturaMudancasDb");
const dbExc = require("../shared/estruturaExclusaoDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const ROTAS = {
  GET: ["areas", "nova", "ponto", "responsavel", "area", "pastor", "area-nova", "trocar-pastor", "troca", "mudar", "juntar", "excluir", "chegaram"],
  POST: ["nova", "ponto", "ponto-encerrar", "area-nova", "trocar-pastor", "mudar", "juntar", "excluir", "trazer", "desmarcar"]
};
const SO_GERAL = new Set(["GET areas", "GET nova", "POST nova", "GET pastor", "GET area-nova", "POST area-nova", "GET trocar-pastor", "POST trocar-pastor",
  "GET mudar", "POST mudar", "GET juntar", "POST juntar", "GET excluir", "POST excluir", "POST trazer", "POST desmarcar"]);
const COM_ID = new Set(["ponto", "ponto-encerrar", "responsavel", "area", "trocar-pastor", "troca", "mudar", "juntar", "excluir", "trazer", "desmarcar", "chegaram"]);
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
      "POST ponto-encerrar": () => db.encerrarPonto(pool, visao, id, corpo, hoje),
      // o aviso da área: a congregação nova (r35IgArea) e a que chega numa mudança marcada (r35MuArea); a área de fora e a que não existe, o mesmo 404
      "GET area": async () => {
        const r = await db.avisosDaArea(pool, visao, id, hoje);
        return r.erro ? r : { ...r, chegando: await dbMud.chegandoNaArea(pool, id, hoje) };
      },
      "GET pastor": () => dbAreas.buscarPastor(pool, busca, hoje),
      "GET area-nova": () => dbAreas.formAreaNova(pool, hoje),
      "POST area-nova": () => dbAreas.criarArea(pool, visao, corpo, hoje),
      "GET trocar-pastor": () => dbAreas.formTroca(pool, id, hoje),
      "POST trocar-pastor": () => dbAreas.trocarPastor(pool, visao, id, corpo, hoje),
      "GET troca": () => dbAreas.trocaDaCongregacao(pool, visao, id, hoje),
      "GET mudar": () => dbMud.formMudar(pool, id, hoje),
      "POST mudar": () => dbMud.marcarMudanca(pool, visao, id, corpo, hoje),
      "GET juntar": () => dbMud.formJuntar(pool, id, hoje),
      "POST juntar": () => dbMud.marcarFechamento(pool, visao, id, corpo, hoje),
      "GET excluir": () => dbExc.formExcluir(pool, id, hoje),
      "POST excluir": () => dbExc.excluir(pool, visao, id, corpo, hoje),
      "POST trazer": () => dbExc.trazerDeVolta(pool, visao, id, corpo, hoje),
      "POST desmarcar": () => dbMud.desmarcar(pool, visao, id),
      "GET chegaram": () => dbMud.chegaram(pool, visao, id, hoje)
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
