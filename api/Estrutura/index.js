// Estrutura (FASE 10, módulo 3; desenho aprovado nas rodadas 32 a 35).
// GET  /api/estrutura/inicio             -> o nível de quem vê (local, área ou Geral), o texto de "quem está vendo", as congregações e as áreas que alcança
//                                           e `assinante` (PRESIDENTE, SECRETARIO ou null: o item "Termos para assinar" do menu)
// GET  /api/estrutura/painel             -> o painel da estrutura (r32-painel): o que está desatualizado no nível de quem vê (shared/estruturaPainel.js)
// GET  /api/estrutura/congregacoes/{id}  -> a ficha da congregação (r32-ficha): o número, a área, a diretoria do ano com o vago, os pontos de culto, as pessoas
// GET  /api/estrutura/areas/{id}         -> a ficha da área: a diretoria da área e as congregações pelo número, com o dirigente, os vagos e a situação
// GET  /api/estrutura/candidatos?cargoId=&lugarTipo=&lugarId=&busca=  -> a busca de "Quem" de "Preencher o cargo" (r32-posse)
// POST /api/estrutura/mandatos           -> "Dar a posse" / "Pôr o dirigente" (r32-posse): o cargo vago preenchido, valendo no cadastro
// ESCOPO: a permissão "estrutura" (auth.exigirPermissao devolve a VISÃO dela) e o lugar no alcance (shared/estruturaDb.js). A congregação ou a área que não
// existe e a que está fora do escopo recebem a MESMA resposta (404): a rota não serve de sonda. Quem põe cada cargo: shared/estrutura.js (podePor).
// Id malformado ou pedido lixo: 400, sem ir ao banco.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const regras = require("../shared/estrutura");
const db = require("../shared/estruturaDb");
const links = require("../shared/linkCriarSenha");
const termoDb = require("../shared/estruturaTermoDb");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const NAO_ACHOU = { congregacoes: "Congregação não encontrada.", areas: "Área não encontrada." };
const ROTAS = { GET: ["inicio", "painel", "congregacoes", "areas", "candidatos"], POST: ["mandatos"] };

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
      const alvo = regras.validarAlvo(q);
      if (alvo.erro) { responder(400, { sucesso: false, mensagem: alvo.erro }); return; }
      const r = await db.candidatos(await getPool(), visao, { ...alvo, busca: typeof q.busca === "string" ? q.busca : "" }, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      responder(200, { sucesso: true, lista: r.lista });
      return;
    }
    if (acao === "mandatos") {
      const pedido = regras.validarPosse(req.body, hoje);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      // F5: o cargo que chega zera o acesso de antes e manda o link de criar a senha (o endereço do link vem do pedido, como na tela de Permissões)
      const r = await db.porNoCargo(await getPool(), visao, pedido, hoje, { base: links.baseDoLink(req), log: context.log });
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
    responder(500, { sucesso: false, mensagem: acao === "mandatos" ? "Não deu para dar a posse agora. Tente de novo em instantes." : "Não deu para abrir a Estrutura agora. Tente de novo em instantes." });
  }
};
