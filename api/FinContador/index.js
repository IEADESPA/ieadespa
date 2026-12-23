// FinContador (FASE 10, Financeiro, parte 13, issue #129, 08/12/2026) — PARA O CONTADOR (regra em shared/finContador.js, consultas em
// shared/finContadorDb.js, migração 216). Tela aprovada: rodada 21, "r21-contador" (o ano numa linha e, ao mandar, o resumo), com as respostas
// dele de 08/12/2026.
//  GET  financeiro/contador?ano=AAAA                  (a Geral) o ano numa linha, o pacote, o escritório e as entregas
//  GET  financeiro/contador/resumo?ano=AAAA           (a Geral) o resumo que abre ao mandar: o resultado do período e o pacote
//  GET  financeiro/contador/pacote?ano=AAAA           (a Geral) o pacote inteiro, para a planilha: o diário, o razão, os balancetes e o resultado
//  POST financeiro/contador/mandar     { ano }        (a Geral) anota "mandado em dd/mm por fulano" (a planilha ela baixa e manda; sem e-mail)
//  POST financeiro/contador/escritorio { escritorio, contador }   (a Geral) cadastra ou troca o escritório de contabilidade
//  POST financeiro/contador/anotar     { ano, item, dia }         (a Geral) o dia da ECD, da ECF ou das demonstrações aprovadas
// Tudo é só da Tesouraria Geral, desde a observação dele na r38 (18/12/2026, #137): a área e a congregação não veem mais "o que falta para o
// contador". Sem sessão é 401; sem "financeiro", 403; os outros níveis, 403; o ano malformado é 422.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const regra = require("../shared/finContador");
const db = require("../shared/finContadorDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_GERAL = "“Para o contador” é da Tesouraria Geral.";
const ACOES = new Map([["", "GET"], ["resumo", "GET"], ["pacote", "GET"], ["mandar", "POST"], ["escritorio", "POST"], ["anotar", "POST"]]);
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => { context.res = { status: r.sucesso ? statusOk : 422, headers: SEM_CACHE, body: r }; };
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

module.exports = async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401 e sem "financeiro" é 403, mesmo numa ação que não existe
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  if (!ACOES.has(acao)) return erro(context, 404, "Registro não encontrado.");
  if (ACOES.get(acao) !== metodo) return erro(context, 405, "Método não permitido.");
  if (!ehGeral(usuario)) return erro(context, 403, MSG_SO_GERAL);
  const hoje = hojeBrasilia();
  const q = req.query || {};
  // o ano: da query (GET) ou do corpo (mandar)
  const anoQ = metodo === "GET" ? regra.anoPedido(q.ano, hoje) : null;
  if (anoQ === false) return erro(context, 422, "Ano inválido.");

  if (!acao) return responder(context, await db.daGeral(await getPool(), { ano: anoQ, hoje }));
  const por = Number(usuario.membroId);
  if (acao === "resumo") return responder(context, await db.resumo(await getPool(), { ano: anoQ, hoje }));
  if (acao === "pacote") return responder(context, await db.pacote(await getPool(), { ano: anoQ, hoje }));
  if (acao === "escritorio") return responder(context, await db.cadastrarEscritorio(await getPool(), { dados: corpoDe(req), por }), 201);
  if (acao === "anotar") return responder(context, await db.anotar(await getPool(), { dados: corpoDe(req), por, hoje }), 201);
  // mandar: o ano do corpo (um número de 2027 até o de hoje)
  const ano = corpoDe(req).ano;
  if (!Number.isInteger(ano) || regra.anoPedido(String(ano), hoje) !== ano) return erro(context, 422, "Ano inválido.");
  return responder(context, await db.mandar(await getPool(), { ano, por, hoje }), 201);
};
