// FinRepasses (FASE 10, Financeiro, parte 5, 02/12/2026) — O REPASSE E O RECIBO DO REPASSE (migração 207; regra em shared/finRepasses.js, consultas
// em shared/finRepassesDb.js). Tela aprovada: rodada 27, "r27-repasse", opção 1 (versão única).
//  GET  financeiro/repasses?congregacaoId=            (financeiro, no escopo) os repasses do mês da congregação, o que espera a Geral (com os passos)
//                                                     ou o próximo a mandar, o saldo na Geral e a espécie a entregar; a de quem tem uma só vem sozinha
//  GET  financeiro/repasses/area                      (financeiro, no escopo) a área acompanha: cada congregação, como repassa, quantos repasses, o
//                                                     relatório do mês, o recebido no mês, quanto ficou com ela e a espécie a entregar
//  GET  financeiro/repasses/recibo?id=                (financeiro, no escopo) o recibo do repasse aceito, com o QR
//  POST financeiro/repasses/mandar  {congregacaoId, vaiLevar, ultimo}   (a congregação, ou a Geral por ela) manda o repasse para a Geral conferir
//  POST financeiro/repasses/aceitar {id, entregue}    (só a Tesouraria Geral) aceita, com a espécie contada na hora, e dá o recibo; o último do mês
//                                                     fecha o relatório
// A área acompanha (o mesmo 403 para qualquer congregação ao gravar); quem tem os dois cargos (#265) manda pela congregação dele, e só por ela. Fora do escopo e o que não existe têm a mesma resposta (404).
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo, visaoPelaCongregacao, ageNaCongregacao } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const { gerarMatriz, caminhoDoQr } = require("../shared/certificadoQr");
const { urlPublicaBase } = require("../shared/certificados");
const lancamentos = require("../shared/finLancamentosDb");
const db = require("../shared/finRepassesDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_ACOMPANHA = "Quem manda o repasse é a congregação (ou a Tesouraria Geral por ela); a área acompanha.";
const MSG_SO_GERAL = "Quem recebe o repasse e dá o recibo é a Tesouraria Geral.";
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { naoExiste, conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
// o endereço que o QR do recibo abre (a página pública de conferência vem com a folha do mural, parte 10: para conferir)
const urlDoCodigo = (codigo) => `${urlPublicaBase()}/conferir-financeiro.html?c=${encodeURIComponent(codigo)}`;
// o QR como o lado e o caminho (a tela desenha o SVG; nada de HTML pronto do servidor)
const qrDoCodigo = (url) => caminhoDoQr(gerarMatriz(url));

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401 e sem a permissão é 403, mesmo numa ação que não existe (a rota não serve de sonda)
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  const geral = ehGeral(usuario);
  const quemManda = visaoPelaCongregacao(usuario, "financeiro");   // null: só acompanha
  const q = req.query || {};

  // a congregação pedida, no escopo (a de quem tem uma só vem sozinha); null quando a Geral ainda não escolheu; false fora do escopo
  async function congregacaoPedida(pool, valor, visao = usuario) {
    if (valor !== undefined && valor !== "") {
      const id = auth.idDeRota(valor);
      return id && (await congregacaoNoEscopo(pool, visao, id)) ? id : false;
    }
    if (geral) return null;
    const minhas = await lancamentos.congregacoesDoEscopo(pool, visao);
    return minhas.length === 1 ? minhas[0].id : null;
  }

  if (metodo === "GET" && !acao) {
    const pool = await getPool();
    const congregacaoId = await congregacaoPedida(pool, q.congregacaoId);
    if (congregacaoId === false) return erro(context, 404, "Congregação não encontrada.");
    if (!congregacaoId) { context.res = { status: 200, headers: SEM_CACHE, body: { sucesso: true, congregacao: null, podeMandar: quemManda === usuario, podeReceber: geral } }; return; }
    const podeMandar = await ageNaCongregacao(pool, usuario, quemManda, congregacaoId);
    return responder(context, await db.painel(pool, { congregacaoId, podeMandar, podeReceber: geral }));
  }
  if (metodo === "GET" && acao === "area") {
    context.res = { status: 200, headers: SEM_CACHE, body: await db.area(await getPool(), usuario) };
    return;
  }
  if (metodo === "GET" && acao === "recibo") {
    const id = auth.idDeRota(q.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.recibo(await getPool(), usuario, { geral, id, urlDoCodigo, qrDoCodigo }));
  }
  if (metodo === "POST" && (acao === "mandar" || acao === "aceitar")) {
    const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const por = Number(usuario.membroId);
    if (acao === "aceitar") {
      if (!geral) return erro(context, 403, MSG_SO_GERAL);
      return responder(context, await db.aceitar(await getPool(), { dados: corpo, por }));
    }
    if (!quemManda) return erro(context, 403, MSG_SO_ACOMPANHA);
    const pool = await getPool();
    const congregacaoId = await congregacaoPedida(pool, corpo.congregacaoId, quemManda);
    if (!congregacaoId) return erro(context, 404, "Congregação não encontrada.");
    return responder(context, await db.mandar(pool, quemManda, { congregacaoId, dados: corpo, por, pelaGeral: geral }));
  }
  return erro(context, 404, "Ação inválida.");
}, "Outra gravação do mesmo repasse chegou ao mesmo tempo. Confira a lista e tente de novo.");
