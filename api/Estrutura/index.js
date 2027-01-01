// Estrutura (FASE 10, módulo 3; desenho aprovado nas rodadas 32 a 35).
// GET  /api/estrutura/inicio             -> o nível de quem vê (local, área ou Geral), o texto de "quem está vendo", as congregações e as áreas que alcança
//                                           e `assinante` (PRESIDENTE, SECRETARIO ou null: o item "Termos para assinar" do menu)
// GET  /api/estrutura/painel             -> o painel da estrutura (r32-painel): o que está desatualizado no nível de quem vê (shared/estruturaPainel.js)
// GET  /api/estrutura/congregacoes/{id}  -> a ficha da congregação (r32-ficha): o número, a área, a diretoria do ano com o vago, os pontos de culto, as pessoas
// GET  /api/estrutura/areas/{id}         -> a ficha da área: a diretoria da área e as congregações pelo número, com o dirigente, os vagos e a situação
// GET  /api/estrutura/candidatos?cargoId=&lugarTipo=&lugarId=&busca=  -> a busca de "Quem" de "Preencher o cargo" (r32-posse)
// GET  /api/estrutura/candidatos/{membroId}?cargoId=&lugarTipo=&lugarId= -> F6d (r36-varios): a pessoa escolhida já tem cargo? Os cargos dela e "como fica
//                                           o acesso" com o novo (shared/estruturaVariosCargos.js); fora do alcance da busca, o mesmo 404 de quem não existe.
//                                           #325: `completar`, quando a ficha ainda está no arrolamento: os campos que faltam, ou a quem pedir (quem
//                                           completa é POST /api/arrolamento/completar, com as regras de sempre)
// POST /api/estrutura/mandatos           -> "Dar a posse" / "Pôr o dirigente" (r32-posse): o cargo vago preenchido, valendo no cadastro
// GET  /api/estrutura/perfis             -> F6a (r36-perfis): o perfil de acesso de cada cargo (os módulos e quantas pessoas têm o cargo); só a Geral
// GET  /api/estrutura/perfis/{cargoId}   -> "Quem tem este cargo": quem está no cargo agora (só a Geral)
// POST /api/estrutura/perfis/{cargoId}   -> { modulos: [...] } salvar o perfil (só a Geral, com a confirmação reforçada: 428 até a senha de novo ou a chave de acesso)
// GET  /api/estrutura/acessos[?congregacao=|?area=] -> F6b (r36-varios): os acessos dos cargos do lugar (sem lugar: o do nível de quem vê)
// POST /api/estrutura/lembrar/{mandatoId} -> "Lembrar": o aviso no sino de quem foi posto no cargo e ainda não aceitou o termo
// POST /api/estrutura/confirmar/{mandatoId} -> #242: confirmar o cargo da Geral que já existia (o acesso e a cadeira; só quem o poria, com a confirmação
//                                            reforçada: 428 até a senha de novo ou a chave de acesso; shared/estruturaConfirmarDb.js)
// GET  /api/estrutura/tirar/{mandatoId}  -> #271 "Tirar do cargo": quem é, a situação do cargo e o que vai acontecer (quem pode pôr aquele cargo, nunca a si mesmo)
// POST /api/estrutura/tirar/{mandatoId}  -> { motivo } o cargo acaba hoje, com o acesso, a cadeira e as sessões; o porquê fica na trilha (a confirmação
//                                            reforçada: 428 até a senha de novo ou a chave de acesso; shared/estruturaTirarDb.js)
// GET  /api/estrutura/sem-cargo           -> F6c (r36-varios "dar"): os acessos sem cargo de hoje, os perfis que se podem dar, os lugares e o máximo (só a Geral)
// GET  /api/estrutura/sem-cargo/quem?busca= -> a busca de "Quem" (só a Geral)
// POST /api/estrutura/sem-cargo           -> { membroId, perfilCargoId, lugar, fim, motivo } dar o acesso sem cargo, a exceção (só a Geral, com a confirmação
//                                            reforçada: 428 até a senha de novo ou a chave de acesso)
// POST /api/estrutura/sem-cargo/{mandatoId} -> "Tirar": o acesso sem cargo acaba hoje e as sessões da pessoa caem (só a Geral)
// GET  /api/estrutura/vagos              -> F6e (r36-vago): os cargos vagos do nível de quem vê, o que falta e quem resolve; a causa e quem saiu, só a Geral
// GET  /api/estrutura/subir/{mandatoId}  -> "O 2º passa a 1º": a tela (o mandato do 2º; quem põe aquele cargo, com o 1º vago)
// POST /api/estrutura/subir/{mandatoId}  -> { confirmo: true } o 2º passa a 1º: o mandato de 2º fecha (SUBIU), o de 1º nasce hoje com o termo novo; o acesso
//                                           não para (shared/estruturaVagoDb.js)
// GET  /api/estrutura/virada            -> a virada do ano (r33-posse "virada"): os dirigentes e os pastores de área de agora, quem continua no ano que vem
//                                           e quem não continua (shared/estruturaVirada.js); só a Geral
// POST /api/estrutura/virada            -> { ano, mandatos } "Mandar os N termos de AAAA": o mandato do ano que vem e o termo de quem continua, de uma vez
//                                           (shared/estruturaViradaDb.js); só a Geral
// POST /api/estrutura/virada/{mandatoId} -> { continua } a marca da linha ("não continua · sai em 31/12"); só a Geral, até o termo do ano que vem sair
// GET  /api/estrutura/diretoria-do-ano/{id} -> a diretoria de janeiro (r33-posse "janeiro"): o dirigente cadastra a do ano novo, cargo por cargo; ?tipo=area,
//                                          a da área (o pastor de área). Fora do escopo e o que não existe: o mesmo 404
// GET  /api/estrutura/departamentos[?departamento=][&area=|&congregacao=] -> #244 (r41-deptos): quem lidera cada departamento e secretaria, no nível de quem
//                                          vê, e se a tela mostra "Pôr" ou "Trocar" (shared/estruturaDepartamentosDb.js). Fora do escopo: o mesmo 404
// ESCOPO: a permissão "estrutura" (auth.exigirPermissao devolve a VISÃO dela) e o lugar no alcance (shared/estruturaDb.js). A congregação ou a área que não
// existe e a que está fora do escopo recebem a MESMA resposta (404): a rota não serve de sonda. Quem põe cada cargo: shared/estrutura.js (podePor).
// Id malformado ou pedido lixo: 400, sem ir ao banco.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const regras = require("../shared/estrutura");
const db = require("../shared/estruturaDb");
const termoDb = require("../shared/estruturaTermoDb");
const perfisDb = require("../shared/estruturaPerfisDb");
const acessosDb = require("../shared/estruturaAcessosDb");
const semCargoDb = require("../shared/estruturaSemCargoDb");
const variosDb = require("../shared/estruturaVariosCargos");
const vagoDb = require("../shared/estruturaVagoDb");
const confirmarDb = require("../shared/estruturaConfirmarDb");
const tirarDb = require("../shared/estruturaTirarDb");
const viradaRegras = require("../shared/estruturaVirada");
const viradaDb = require("../shared/estruturaViradaDb");
const deptosDb = require("../shared/estruturaDepartamentosDb");
const anoDb = require("../shared/estruturaDiretoriaDoAnoDb");
const arrolamentoDb = require("../shared/arrolamentoDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const NAO_ACHOU = { congregacoes: "Congregação não encontrada.", areas: "Área não encontrada." };
const ROTAS = { GET: ["inicio", "painel", "congregacoes", "areas", "candidatos", "perfis", "acessos", "sem-cargo", "vagos", "subir", "tirar", "virada", "diretoria-do-ano", "departamentos"],
  POST: ["mandatos", "perfis", "lembrar", "confirmar", "sem-cargo", "subir", "tirar", "virada"] };
const MODULOS = ["membros", "financeiro", "estrutura", "fin_totais", "deptos", "despesas", "despesas_ver"];
// os módulos do perfil: uma lista só com os departamentos (#194), os três e as despesas (#137: "despesas" ou "despesas_ver", nunca os dois), sem repetir (vai na ordem da tela);
// qualquer outra coisa é null
function lerModulos(corpo) {
  const lista = corpo && typeof corpo === "object" ? corpo.modulos : undefined;
  if (!Array.isArray(lista) || lista.length > MODULOS.length) return null;
  if (lista.some((m) => !MODULOS.includes(m)) || new Set(lista).size !== lista.length) return null;
  if (lista.includes("despesas") && lista.includes("despesas_ver")) return null;
  if (lista.includes("financeiro") && lista.includes("fin_totais")) return null;   // #330: o Financeiro inteiro ou só os totais
  return MODULOS.filter((m) => lista.includes(m));
}

module.exports = async function (context, req) {
  const visao = auth.exigirPermissao(req, context, "estrutura");
  if (!visao) return;
  const dados = context.bindingData || {};
  const acao = dados.acao || "";
  const metodo = String(req.method || "GET").toUpperCase();
  const responder = (status, body) => { context.res = { status, headers: SEM_CACHE, body }; };

  if (!(ROTAS[metodo] || []).includes(acao)) {
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } };
    return;
  }
  try {
    const hoje = hojeBrasilia();
    if (acao === "inicio") {
      const pool = await getPool();
      // `hoje` (Brasília): o "Começa em" do formulário parte da data do servidor, não do relógio do aparelho
      // `assinante`: o Presidente e o Secretário Geral (o mandato vigente) veem "Termos para assinar" no menu (r34Grupos); o servidor confere de novo na rota
      const [ini, papeis] = await Promise.all([db.inicio(pool, visao, hoje), termoDb.papeisDaGeral(pool, visao.membroId, hoje)]);
      responder(200, { sucesso: true, hoje, ...ini, assinante: papeis[0] || null });
      return;
    }
    if (acao === "painel") {
      responder(200, { sucesso: true, hoje, ...(await db.painel(await getPool(), visao, hoje)) });
      return;
    }
    if (acao === "candidatos") {
      const q = req.query || {};
      const comId = dados.id != null && dados.id !== "";
      const membroId = comId ? auth.idDeRota(dados.id) : null;
      if (comId && !membroId) { responder(400, { sucesso: false, mensagem: "Pessoa inválida." }); return; }
      const alvo = regras.validarAlvo(q);
      if (alvo.erro) { responder(400, { sucesso: false, mensagem: alvo.erro }); return; }
      if (membroId) {
        const r = await variosDb.comoFicaDaPosse(await getPool(), visao, alvo, membroId, hoje);
        if (r.erro) { responder(r.erro.status, r.erro.body); return; }
        // quem completa é a permissão "pessoas" de verdade (só ver o cadastro não basta), no escopo dela, que pode não ser o da Estrutura
        const completar = r.faltaCompletar
          ? await arrolamentoDb.fichaParaOCargo(await getPool(), auth.visaoParaAgir(auth.exigirLogin(req, context), "pessoas"), membroId, r.faltaCompletar.congregacao, hoje) : null;
        responder(200, { sucesso: true, jaTem: r.jaTem, ...(completar ? { completar } : {}) });
        return;
      }
      const r = await db.candidatos(await getPool(), visao, { ...alvo, busca: typeof q.busca === "string" ? q.busca : "" }, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(200, { sucesso: true, lista: r.lista, ...(r.deFora ? { deFora: r.deFora } : {}) });
      return;
    }
    if (acao === "acessos") {
      // o lugar: a congregação OU a área (nenhum: o do nível de quem vê); o id malformado é 400 sem ir ao banco
      const q = req.query || {};
      const tem = (k) => q[k] !== undefined && q[k] !== null && q[k] !== "";
      const pedido = {};
      if (tem("congregacao") && tem("area")) { responder(400, { sucesso: false, mensagem: "Escolha a congregação ou a área, não as duas." }); return; }
      for (const k of ["congregacao", "area"]) {
        if (!tem(k)) continue;
        const id = typeof q[k] === "string" ? auth.idDeRota(q[k]) : null;
        if (!id) { responder(400, { sucesso: false, mensagem: k === "area" ? "Área inválida." : "Congregação inválida." }); return; }
        pedido[k] = id;
      }
      const r = await acessosDb.acessos(await getPool(), visao, pedido, hoje);
      if (!r) { responder(404, { sucesso: false, mensagem: "Lugar não encontrado." }); return; }
      responder(200, { sucesso: true, hoje, ...r });
      return;
    }
    if (acao === "departamentos") {
      const q = req.query || {}, pedido = {};
      for (const k of ["departamento", "area", "congregacao"]) {
        if (q[k] === undefined || q[k] === "") continue;
        pedido[k] = typeof q[k] === "string" ? auth.idDeRota(q[k]) : null;
        if (!pedido[k]) { responder(400, { sucesso: false, mensagem: "Pedido inválido." }); return; }
      }
      const r = await deptosDb.departamentos(await getPool(), visao, pedido, hoje);
      if (!r) { responder(404, { sucesso: false, mensagem: "Não encontrado." }); return; }
      responder(200, { sucesso: true, hoje, ...r });
      return;
    }
    if (acao === "vagos") {
      responder(200, { sucesso: true, hoje, ...(await vagoDb.vagos(await getPool(), visao, hoje)) });
      return;
    }
    if (acao === "subir") {
      // o id é o do mandato do 2º; o POST pede a marca de quem confirma ("Confirmo que a Sueli Rocha passa a 1ª tesoureira...")
      const mandatoId = auth.idDeRota(dados.id);
      if (!mandatoId) { responder(400, { sucesso: false, mensagem: "Cargo inválido." }); return; }
      if (metodo === "GET") {
        const r = await vagoDb.telaDoSubir(await getPool(), visao, mandatoId, hoje);
        if (r.erro) { responder(r.erro.status, r.erro.body); return; }
        responder(200, { sucesso: true, hoje, ...r.tela });
        return;
      }
      const corpo = req.body;
      if (!corpo || typeof corpo !== "object" || Array.isArray(corpo) || corpo.confirmo !== true) {
        responder(400, { sucesso: false, mensagem: "Marque a confirmação de quem sobe." });
        return;
      }
      // muda o cargo (e o acesso): a confirmação reforçada, como o perfil e o acesso sem cargo (o portão da Estrutura, I-2)
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await vagoDb.subir(await getPool(), visao, mandatoId, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "lembrar") {
      const mandatoId = auth.idDeRota(dados.id);
      if (!mandatoId) { responder(400, { sucesso: false, mensagem: "Cargo inválido." }); return; }
      const r = await acessosDb.lembrar(await getPool(), visao, mandatoId, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "confirmar") {
      const mandatoId = auth.idDeRota(dados.id);
      if (!mandatoId) { responder(400, { sucesso: false, mensagem: "Cargo inválido." }); return; }
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await confirmarDb.confirmar(await getPool(), visao, mandatoId, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "tirar") {
      const mandatoId = auth.idDeRota(dados.id);
      if (!mandatoId) { responder(400, { sucesso: false, mensagem: "Cargo inválido." }); return; }
      if (metodo === "GET") {
        const r = await tirarDb.tela(await getPool(), visao, mandatoId, hoje);
        if (r.erro) { responder(r.erro.status, r.erro.body); return; }
        responder(200, { sucesso: true, hoje, ...r.tela });
        return;
      }
      const { motivo, erro } = regras.lerMotivo(req.body && typeof req.body === "object" ? req.body.motivo : undefined);
      if (erro) { responder(400, { sucesso: false, mensagem: erro }); return; }
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await tirarDb.tirar(await getPool(), visao, mandatoId, motivo, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "perfis") {
      // só a Secretaria Geral cuida dos perfis (r35/r36); GET sem id: os perfis; GET com id: quem tem o cargo; POST com o id do cargo: salvar
      if (regras.nivelDaVisao(visao) !== "geral") { responder(403, { sucesso: false, mensagem: "Os perfis de acesso, só a Secretaria Geral cuida." }); return; }
      const comId = dados.id != null && dados.id !== "";
      if (metodo === "POST" && !comId) { context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } }; return; }
      if (metodo === "GET" && !comId) { responder(200, { sucesso: true, hoje, ...(await perfisDb.perfis(await getPool(), hoje)) }); return; }
      const cargoId = auth.idDeRota(dados.id);
      if (metodo === "GET") {
        if (!cargoId) { responder(400, { sucesso: false, mensagem: "Cargo inválido." }); return; }
        const quem = await perfisDb.quemTem(await getPool(), visao, cargoId, hoje);
        if (!quem) { responder(404, { sucesso: false, mensagem: "Cargo não encontrado." }); return; }
        responder(200, { sucesso: true, ...quem });
        return;
      }
      const modulos = lerModulos(req.body);
      if (!cargoId || !modulos) { responder(400, { sucesso: false, mensagem: !cargoId ? "Cargo inválido." : "Os módulos do perfil: membros, financeiro (inteiro ou só os totais), estrutura, departamentos e as despesas (cadastra ou só vê), sem repetir." }); return; }
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await perfisDb.salvarPerfil(await getPool(), visao, cargoId, modulos, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "sem-cargo") {
      // só a Secretaria Geral dá, vê e tira (r35/r36: a exceção); GET sem id: a tela; GET quem: a busca; POST sem id: dar; POST com o id do mandato: tirar
      if (regras.nivelDaVisao(visao) !== "geral") { responder(403, { sucesso: false, mensagem: "O acesso sem cargo, só a Secretaria Geral dá." }); return; }
      const comId = dados.id != null && dados.id !== "";
      if (metodo === "GET" && !comId) { responder(200, { sucesso: true, hoje, ...(await semCargoDb.tela(await getPool(), hoje)) }); return; }
      if (metodo === "GET") {
        if (dados.id !== "quem") { context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } }; return; }
        const busca = typeof (req.query || {}).busca === "string" ? req.query.busca.trim().slice(0, 60) : "";
        responder(200, { sucesso: true, lista: busca.length < 2 ? [] : await semCargoDb.quem(await getPool(), busca, hoje) });
        return;
      }
      if (comId) {
        const mandatoId = auth.idDeRota(dados.id);
        if (!mandatoId) { responder(400, { sucesso: false, mensagem: "Acesso inválido." }); return; }
        const r = await semCargoDb.tirar(await getPool(), visao, mandatoId, hoje);
        if (r.erro) { responder(r.erro.status, r.erro.body); return; }
        responder(r.status, r.body);
        return;
      }
      const pedido = regras.validarSemCargo(req.body, hoje);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await semCargoDb.dar(await getPool(), visao, pedido, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "diretoria-do-ano") {
      // a diretoria do ano novo do lugar: a congregação (o padrão) ou a área (?tipo=area); o lixo para antes do banco
      const tipoPedido = req.query ? req.query.tipo : undefined;
      const tipo = tipoPedido === undefined || tipoPedido === "" || tipoPedido === "congregacao" ? "CONGREGACAO" : tipoPedido === "area" ? "AREA" : null;
      if (!tipo) { responder(400, { sucesso: false, mensagem: "Pedido inválido." }); return; }
      const lugarId = auth.idDeRota(dados.id);
      if (!lugarId) { responder(400, { sucesso: false, mensagem: tipo === "AREA" ? "Área inválida." : "Congregação inválida." }); return; }
      const r = await anoDb.diretoriaDoAno(await getPool(), visao, tipo, lugarId, hoje);
      if (!r) { responder(404, { sucesso: false, mensagem: tipo === "AREA" ? NAO_ACHOU.areas : NAO_ACHOU.congregacoes }); return; }
      responder(200, { sucesso: true, hoje, ...r });
      return;
    }
    if (acao === "virada") {
      // só a Secretaria Geral monta a virada (r33: "só o executivo, renovado pela Geral"); a área e o local recebem o mesmo 403, com ou sem o mandato
      if (regras.nivelDaVisao(visao) !== "geral") { responder(403, { sucesso: false, mensagem: "A virada do ano, só a Secretaria Geral faz." }); return; }
      const comId = dados.id != null && dados.id !== "";
      if (metodo === "GET") {
        if (comId) { context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } }; return; }
        responder(200, { sucesso: true, hoje, ...(await viradaDb.virada(await getPool(), hoje)) });
        return;
      }
      if (comId) {
        const mandatoId = auth.idDeRota(dados.id);
        if (!mandatoId) { responder(400, { sucesso: false, mensagem: "Cargo inválido." }); return; }
        const marca = viradaRegras.validarMarca(req.body);
        if (marca.erro) { responder(400, { sucesso: false, mensagem: marca.erro }); return; }
        const r = await viradaDb.marcar(await getPool(), visao, mandatoId, marca.continua, hoje);
        if (r.erro) { responder(r.erro.status, r.erro.body); return; }
        responder(r.status, r.body);
        return;
      }
      const pedido = viradaRegras.validarMandar(req.body, hoje);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await viradaDb.mandar(await getPool(), visao, pedido, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    if (acao === "mandatos") {
      const pedido = regras.validarPosse(req.body, hoje);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      if (!auth.exigirFatorRecente(req, context)) return;
      const r = await db.porNoCargo(await getPool(), visao, pedido, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(r.status, r.body);
      return;
    }
    const id = auth.idDeRota(dados.id);
    if (!id) { responder(400, { sucesso: false, mensagem: acao === "areas" ? "Área inválida." : "Congregação inválida." }); return; }
    const pool = await getPool();
    const ficha = acao === "areas" ? await db.fichaArea(pool, visao, id, hoje) : await db.fichaCongregacao(pool, visao, id, hoje);
    if (!ficha) { responder(404, { sucesso: false, mensagem: NAO_ACHOU[acao] }); return; }
    responder(200, { sucesso: true, ...ficha });
  } catch (e) {
    context.log.error("[Estrutura]", acao, e && e.message);
    const falha = acao === "mandatos" ? "Não deu para dar a posse agora." : acao === "confirmar" || (acao === "subir" && metodo === "POST") ? "Não deu para confirmar agora." : acao === "tirar" && metodo === "POST" ? "Não deu para tirar do cargo agora." : acao === "perfis" && metodo === "POST" ? "Não deu para salvar o perfil agora." : acao === "lembrar" ? "Não deu para lembrar agora."
      : acao === "sem-cargo" && metodo === "POST" ? (dados.id ? "Não deu para tirar o acesso agora." : "Não deu para dar o acesso agora.")
      : acao === "virada" && metodo === "POST" ? (dados.id ? "Não deu para marcar agora." : "Não deu para mandar os termos agora.") : "Não deu para abrir a Estrutura agora.";
    responder(500, { sucesso: false, mensagem: `${falha} Tente de novo em instantes.` });
  }
};
