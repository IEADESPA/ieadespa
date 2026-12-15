// FinContador (FASE 10, Financeiro, parte 13, issue #129, 08/12/2026) — PARA O CONTADOR (regra em shared/finContador.js, consultas em
// shared/finContadorDb.js, migração 216). Tela aprovada: rodada 21, "r21-contador" (o ano numa linha e, ao mandar, o resumo), com as respostas
// dele de 08/12/2026.
//  GET  financeiro/contador?ano=AAAA&congregacao=ID   a Tesouraria Geral: o ano numa linha, o pacote, o escritório e as entregas; a área: o que
//                                                     falta de cada congregação dela (com congregacao=, de uma só); a congregação: o que falta dela
//  GET  financeiro/contador/resumo?ano=AAAA           (a Geral) o resumo que abre ao mandar: o resultado do período e o pacote
//  GET  financeiro/contador/pacote?ano=AAAA           (a Geral) o pacote inteiro, para a planilha: o diário, o razão, os balancetes e o resultado
//  POST financeiro/contador/mandar     { ano }        (a Geral) anota "mandado em dd/mm por fulano" (a planilha ela baixa e manda; sem e-mail)
//  POST financeiro/contador/escritorio { escritorio, contador }   (a Geral) cadastra ou troca o escritório de contabilidade
//  POST financeiro/contador/anotar     { ano, item, dia }         (a Geral) o dia da ECD, da ECF ou das demonstrações aprovadas
// Sem sessão é 401; sem "financeiro", 403; o que é da Geral pedido por outro nível, 403; a congregação fora do escopo e a que não existe têm o
// mesmo 404; o ano malformado é 422.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { congregacoesDoEscopo } = require("../shared/finLancamentosDb");
const regra = require("../shared/finContador");
const db = require("../shared/finContadorDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_GERAL = "O pacote do contador é da Tesouraria Geral.";
const NAO_ACHOU = "Congregação não encontrada.";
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
  const geral = ehGeral(usuario);
  const hoje = hojeBrasilia();
  const q = req.query || {};
  // o ano: da query (GET) ou do corpo (mandar)
  const anoQ = metodo === "GET" ? regra.anoPedido(q.ano, hoje) : null;
  if (anoQ === false) return erro(context, 422, "Ano inválido.");

  if (!acao) {
    const pool = await getPool();
    if (geral) return responder(context, await db.daGeral(pool, { ano: anoQ, hoje }));
    const minhas = await congregacoesDoEscopo(pool, usuario);
    if (!minhas.length) return erro(context, 404, NAO_ACHOU);
    const local = usuario.nivel === "CONGREGACAO" && minhas.length === 1;
    let alvo = minhas;
    if (q.congregacao !== undefined && q.congregacao !== "") {
      const id = auth.idDeRota(q.congregacao);
      if (!id || !(await congregacaoNoEscopo(pool, usuario, id))) return erro(context, 404, NAO_ACHOU);
      alvo = minhas.filter((x) => x.id === id);
      if (!alvo.length) return erro(context, 404, NAO_ACHOU);
    }
    const r = await db.dasCongregacoes(pool, { congregacoes: alvo, ano: anoQ, hoje });
    const areas = [...new Set(minhas.map((x) => x.area).filter(Boolean))];
    context.res = { status: 200, headers: SEM_CACHE, body: { ...r, nivel: local ? "local" : "area", area: local ? null : areas[0] || null,
      total: minhas.length, umaSo: !local && alvo.length === 1, todas: local ? [] : minhas.map((x) => ({ id: x.id, nome: x.nome, area: x.area || null })) } };
    return;
  }
  // o resto é da Tesouraria Geral
  if (!geral) return erro(context, 403, MSG_SO_GERAL);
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
