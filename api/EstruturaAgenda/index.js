// EstruturaAgenda (FASE 10, módulo 3, F8; desenho aprovado: r34-cultos, r35-agenda e a correção da ceia geral no SÁBADO, 26/11).
// A congregação (a secretaria, a área e a Geral, no alcance):
// GET  /api/estrutura-agenda/congregacao/{id}         -> os cultos e pontos da congregação: o padrão que vale para ela (com as mudanças aceitas e o pedido
//                                                        que espera), os domingos do mês, os próximos meses, o fim de semana da ceia geral, os acrescentados,
//                                                        os pontos de culto e o texto do site
// POST /api/estrutura-agenda/conferir/{id}            -> "Está tudo certo" (os dados conferidos, a cada 6 meses)
// GET  /api/estrutura-agenda/endereco/{id}            -> o formulário do endereço (r37-endereco): o bairro da lista, o link do mapa, quem pode mudar, quem mudou, o
//                                                        pedido que espera a Geral e a última recusa (#222)
// POST /api/estrutura-agenda/endereco/{id}            -> SÓ A GERAL (#222, 22/12/2026): o endereço e o contato { endereco, bairroId, cep, telefone } e o link do Google
//                                                        Maps ({ mapsUrl }); o site acompanha. De outro nível, 403 antes do banco
// POST /api/estrutura-agenda/pedir-endereco/{id}      -> a congregação e a área SUGEREM { endereco, bairroId, cep, telefone, motivo, visto }; nada muda até a Geral
//                                                        aceitar. "visto" é a ficha que a pessoa via: se ela já mudou, 409
// POST /api/estrutura-agenda/pedir/{id}               -> o pedido de mudança de um culto do padrão { chave, oQue, novaHora|novoDia|domingo+novoNome, motivo }
// POST /api/estrutura-agenda/acrescentar/{id}         -> o culto acrescentado { dia, hora, nome, repete } (entra na hora)
// POST /api/estrutura-agenda/acrescentado/{id}        -> muda um acrescentado (o id é do acrescentado)
// POST /api/estrutura-agenda/tirar-acrescentado/{id}  -> tira um acrescentado
// GET  /api/estrutura-agenda/area/{id}                -> a área acompanha: por congregação, os acrescentados e as mudanças do padrão
// Só a Geral (exigirGeral):
// GET  /api/estrutura-agenda/padrao                   -> a agenda padrão (o rascunho ou a última mandada), as mudanças do rascunho, os pedidos, as ceias,
//                                                        "como fica nos próximos meses"
// POST /api/estrutura-agenda/cultos                   -> um culto do padrão no rascunho { chave?, dia, hora, nome, paraQuem, porDomingo }
// POST /api/estrutura-agenda/tirar-culto              -> tira um culto do rascunho { chave }
// POST /api/estrutura-agenda/domingos                 -> os tipos dos domingos no rascunho { domingos: [{ qual, sede, cong, tardeHora?, tardeNome? }] }
// POST /api/estrutura-agenda/mandar                   -> manda o rascunho: vale a partir do próximo domingo
// GET  /api/estrutura-agenda/ceias                    -> as ceias gerais de hoje em diante
// POST /api/estrutura-agenda/ceias                    -> marca (ou muda, com ceiaId) uma ceia geral { sabado, hora, onde }
// POST /api/estrutura-agenda/desmarcar-ceia           -> desmarca { ceiaId }
// POST /api/estrutura-agenda/regra-ceias              -> a regra das ceias gerais { porAno, mesInicial, diaSemana, posicao, hora, onde }: recalcula as datas
//                                                        futuras (shared/estruturaCeiaRegraDb.js; a regra que vale vem no GET padrao)
// GET  /api/estrutura-agenda/pedidos                  -> os pedidos que esperam (os dos cultos e, em "enderecos", os de endereço) e os cultos acrescentados na semana
// POST /api/estrutura-agenda/responder-endereco/{id}  -> aceita (o que foi pedido muda na ficha e no site) ou recusa { aceitar, motivo, visto }. A ficha mudou
//                                                        depois do pedido: 409, até a Geral mandar em "visto" o de hoje que ela conferiu
// POST /api/estrutura-agenda/responder/{id}           -> aceita ou recusa { aceitar, motivo }
// ESCOPO: a permissão "estrutura" (a VISÃO dela) e a congregação no alcance (shared/estruturaAgendaDb.js). A que não existe e a de fora recebem a MESMA
// resposta (404). Id malformado ou corpo que não é objeto: 400, sem ir ao banco.
const auth = require("../shared/auth");
const { exigirGeral, ehGeral } = require("../shared/escopoRotas");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { SO_A_GERAL_MUDA_O_ENDERECO } = require("../shared/estruturaAgenda");
const db = require("../shared/estruturaAgendaDb");
const enderecoDb = require("../shared/estruturaEnderecoPedidosDb");
const regraDb = require("../shared/estruturaCeiaRegraDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const ROTAS = {
  GET: ["congregacao", "area", "endereco", "padrao", "ceias", "pedidos"],
  POST: ["conferir", "endereco", "pedir", "acrescentar", "acrescentado", "tirar-acrescentado", "cultos", "tirar-culto", "domingos", "mandar", "ceias", "desmarcar-ceia", "regra-ceias", "responder", "pedir-endereco",
    "responder-endereco"]
};
const SO_GERAL = new Set(["GET padrao", "GET ceias", "GET pedidos", "POST cultos", "POST tirar-culto", "POST domingos", "POST mandar", "POST ceias", "POST desmarcar-ceia", "POST regra-ceias", "POST responder",
  "POST responder-endereco"]);
const COM_ID = new Set(["congregacao", "area", "conferir", "endereco", "pedir", "acrescentar", "acrescentado", "tirar-acrescentado", "responder", "pedir-endereco", "responder-endereco"]);
const SEM_CORPO = new Set(["conferir", "mandar", "tirar-acrescentado"]);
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
  if (metodo === "POST" && !SEM_CORPO.has(acao) && !objeto(req.body)) { responder(400, { sucesso: false, mensagem: "Pedido inválido." }); return; }
  const corpo = objeto(req.body) ? req.body : {};
  // o endereço vai ao site e o link do mapa é o perfil da igreja: só a Geral muda (#222; os outros mandam o pedido, em pedir-endereco)
  if (metodo === "POST" && acao === "endereco" && !ehGeral(visao)) {
    responder(403, { sucesso: false, mensagem: SO_A_GERAL_MUDA_O_ENDERECO });
    return;
  }

  try {
    const hoje = hojeBrasilia();
    const pool = await getPool();
    if (metodo === "GET") {
      if (acao === "congregacao" || acao === "area") {
        const r = acao === "area" ? await db.cultosDaArea(pool, visao, id) : await db.cultosDaCongregacao(pool, visao, id, hoje);
        if (!r) { responder(404, { sucesso: false, mensagem: acao === "area" ? "Área não encontrada." : "Congregação não encontrada." }); return; }
        responder(200, { sucesso: true, hoje, ...r });
        return;
      }
      if (acao === "endereco") {
        const r = await db.formEndereco(pool, visao, id);
        if (!r) { responder(404, { sucesso: false, mensagem: "Congregação não encontrada." }); return; }
        responder(200, { sucesso: true, hoje, ...r, ...(await enderecoDb.daCongregacao(pool, id)) });
        return;
      }
      if (acao === "padrao") { responder(200, { sucesso: true, hoje, ...(await db.agendaPadrao(pool, hoje)) }); return; }
      if (acao === "ceias") { responder(200, { sucesso: true, hoje, ceias: await db.lerCeias(pool, hoje) }); return; }
      const [dosCultos, enderecos] = await Promise.all([db.pedidosDaGeral(pool, hoje), enderecoDb.pendentes(pool, hoje)]);
      responder(200, { sucesso: true, hoje, ...dosCultos, enderecos });
      return;
    }
    const ATOS = {
      conferir: () => db.conferir(pool, visao, id),
      endereco: () => enderecoDb.mudarEndereco(pool, visao, id, corpo),
      pedir: () => db.pedir(pool, visao, id, corpo, hoje),
      acrescentar: () => db.acrescentar(pool, visao, id, corpo),
      acrescentado: () => db.mudarAcrescentado(pool, visao, id, corpo, false),
      "tirar-acrescentado": () => db.mudarAcrescentado(pool, visao, id, null, true),
      cultos: () => db.salvarCulto(pool, visao, corpo),
      "tirar-culto": () => db.tirarCulto(pool, visao, corpo),
      domingos: () => db.salvarDomingos(pool, visao, corpo),
      mandar: () => db.mandar(pool, visao, hoje),
      ceias: () => db.marcarCeia(pool, visao, corpo, hoje),
      "desmarcar-ceia": () => db.desmarcarCeia(pool, visao, corpo),
      "regra-ceias": () => regraDb.salvarRegra(pool, visao, corpo, hoje),
      responder: () => db.responder(pool, visao, id, corpo),
      "pedir-endereco": () => enderecoDb.pedir(pool, visao, id, corpo),
      "responder-endereco": () => enderecoDb.responder(pool, visao, id, corpo)
    };
    const r = await ATOS[acao]();
    if (r.erro) { responder(r.erro.status, r.erro.body); return; }
    responder(r.status, r.body);
  } catch (e) {
    context.log.error("[EstruturaAgenda]", acao, e && e.message);
    responder(500, { sucesso: false, mensagem: metodo === "GET" ? "Não deu para abrir a agenda agora. Tente de novo em instantes." : "Não deu para gravar agora. Tente de novo em instantes." });
  }
};
