// FinFechamento (FASE 10, Financeiro, parte 11b, issue #135, 08/12/2026) — O FECHAMENTO DO MÊS PELO CONSELHO FISCAL (migração 215; regra em
// shared/finFechamentoMes.js, consultas em shared/finFechamentoMesDb.js). Telas aprovadas: rodada 28, "r28-fechamento" (a auditoria ao vivo, o
// pedido de correção, o voto final), com o "reabrir" da r27.
//  GET  financeiro/fechamento?mes=AAAA-MM&nivel=conselho   o painel de quem pergunta, no mês da auditoria (o mais velho ainda aberto, ou o pedido):
//                                                   a Tesouraria Geral e o Conselho Fiscal (todas as notas; nivel=conselho para quem tem as duas
//                                                   permissões), a área (cada congregação dela, em números) e a congregação (os repasses dela)
//  GET  financeiro/fechamento/nota?id=R12|M34|D5    uma nota com a trilha (a congregação e a área, só os repasses delas)
//  GET  financeiro/fechamento/ata?id=               o endereço assinado e curto da ata do Ministério (o Conselho Fiscal e a Geral)
//  GET  financeiro/fechamento/comprovante?id=M34    o comprovante de uma entrada ou de uma saída da Geral (o Conselho Fiscal e a Geral: o "Abrir")
//       financeiro/fechamento/comprovante?id=D5&qual=nota|comprovante   a nota ou o comprovante da despesa de uma congregação (#218)
//  POST financeiro/fechamento/conferir {nota, voto: CONFERE|PROBLEMA, motivo}           o Conselho Fiscal, com a confirmação recente
//  POST financeiro/fechamento/responder {nota, texto}       a Tesouraria Geral (qualquer nota) e a congregação (o repasse dela): o problema corrigido
//  POST financeiro/fechamento/pedir-correcao {nota, campo: VALOR, valor, justificativa}   a Tesouraria Geral, com a confirmação recente
//  POST financeiro/fechamento/votar-correcao {id, voto: ACEITA|RECUSA, motivo}          o Conselho Fiscal, com a confirmação recente
//  POST financeiro/fechamento/votar {mes, voto: FECHAR|AINDA_NAO, motivo}               o Conselho Fiscal, com a confirmação recente
//  POST financeiro/fechamento/prestacao {mes, prestacao}    o Conselho Fiscal: a data da prestação de contas
//  POST financeiro/fechamento/pedir-reabertura {mes, motivo}                            o Conselho Fiscal, com a confirmação recente
//  POST financeiro/fechamento/votar-reabertura {id, voto: REABRIR|NAO}                  o Conselho Fiscal, com a confirmação recente
//  POST financeiro/fechamento/ministerio {id, data, ata?: {tipo, base64, nome}}         o Conselho Fiscal, com a confirmação recente
// Sem "financeiro" nem "conselho_fiscal" é 403 em qualquer ação; quem não pode votar recebe o mesmo 403, exista o pedido ou não; a nota de fora do
// escopo e a que não existe, o mesmo 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const { nomeDoArquivo } = require("../shared/finAbertura");
const saldos = require("../shared/finSaldosDb");
const db = require("../shared/finFechamentoMesDb");
const livros = require("../shared/finCentrosDb");
const despesas = require("../shared/finDespesasDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_CONSELHO = "Só os titulares do Conselho Fiscal votam no fechamento do mês.";
const MSG_SO_GERAL = "Quem pede a correção de uma nota é a Tesouraria Geral.";
const MSG_RESPONDER = "Quem corrige a nota é a tesouraria que lançou.";
const NAO_ACHOU = "Registro não encontrado.";
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, NAO_ACHOU);
  const { naoExiste, conflito, proibido, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : proibido ? 403 : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401, sem uma das duas permissões é 403, mesmo numa ação que não existe
  const usuario = auth.exigirAlgumaPermissao(req, context, ["financeiro", "conselho_fiscal"]);
  if (!usuario) return;
  const financeiro = auth.visaoDaPermissao(usuario, "financeiro");
  const daGeral = !!financeiro && ehGeral(financeiro);
  const doConselho = auth.temPermissao(usuario, "conselho_fiscal");
  const eu = Number(usuario.membroId);
  const q = req.query || {};

  /** o nível de quem pergunta e as congregações que ele vê (a congregação e a área) */
  async function nivelDe(pool, querConselho) {
    if (querConselho && doConselho) return { nivel: "conselho", congregacoes: null };
    if (daGeral) return { nivel: "geral", congregacoes: null };
    if (financeiro) {
      const minhas = await saldos.congregacoes(pool, financeiro);
      const ids = new Set(minhas.map((x) => x.id));
      return { nivel: financeiro.nivel === "CONGREGACAO" && minhas.length === 1 ? "local" : "area", congregacoes: ids };
    }
    return { nivel: "conselho", congregacoes: null };
  }

  if (metodo === "GET" && !acao) {
    const pool = await getPool();
    const n = await nivelDe(pool, q.nivel === "conselho");
    context.res = { status: 200, headers: SEM_CACHE, body: await db.painel(pool, { ...n, eu, mes: q.mes || null }) };
    return;
  }
  if (metodo === "GET" && acao === "nota") {
    if (!db.lerNota(q.id)) return erro(context, 404, NAO_ACHOU);
    const pool = await getPool();
    const n = await nivelDe(pool, q.nivel === "conselho");
    const r = await db.nota(pool, { ref: q.id, eu, nivel: n.nivel });
    // a congregação e a área só veem os repasses delas: o de fora é o mesmo 404
    if (r.sucesso && n.congregacoes && !(r.nota.tipo === "REPASSE" && n.congregacoes.has(r.nota.congregacaoId))) return erro(context, 404, NAO_ACHOU);
    return responder(context, r);
  }
  if (metodo === "GET" && acao === "ata") {
    if (!daGeral && !doConselho) return erro(context, 403, MSG_SO_CONSELHO);
    const id = auth.idDeRota(q.id);
    if (!id) return erro(context, 404, NAO_ACHOU);
    return responder(context, await db.ataDaReabertura(await getPool(), id, { urlAssinada: storage.urlDocumentoComSas }));
  }
  if (metodo === "GET" && acao === "comprovante") {
    if (!daGeral && !doConselho) return erro(context, 403, MSG_SO_CONSELHO);
    const ref = db.lerNota(q.id);
    if (ref && ref.tipo === "DESPESA") {
      if (q.qual !== "nota" && q.qual !== "comprovante") return erro(context, 404, NAO_ACHOU);
      return responder(context, await despesas.arquivoDaPaga(await getPool(), ref.id, q.qual));
    }
    if (!ref || ref.tipo !== "MOVIMENTO") return erro(context, 404, NAO_ACHOU);
    // as entradas e as saídas da Geral estão nos livros dos departamentos e das secretarias, nos do tesouro ou no caixa da congregação (#339)
    const pool = await getPool();
    const chaves = { urlAssinada: storage.urlDocumentoComSas };
    let r = await livros.comprovante(pool, ref.id, chaves, "departamentos");
    if (r.naoExiste) r = await livros.comprovante(pool, ref.id, chaves, "tesouro");
    if (r.naoExiste) r = await livros.comprovante(pool, ref.id, chaves, "congregacoes");
    return responder(context, r);
  }
  if (metodo !== "POST") return erro(context, 404, NAO_ACHOU);
  const corpo = corpoDe(req);

  if (acao === "responder") {
    const pool = await getPool();
    const n = await nivelDe(pool, false);
    if (n.nivel !== "geral" && n.nivel !== "local") return erro(context, 403, MSG_RESPONDER);
    if (!db.lerNota(corpo.nota)) return erro(context, 404, NAO_ACHOU);
    return responder(context, await db.responder(pool, { ref: corpo.nota, dados: corpo, eu, nivel: n.nivel, congregacoes: n.congregacoes }), 201);
  }
  if (acao === "pedir-correcao") {
    if (!daGeral) return erro(context, 403, MSG_SO_GERAL);
    if (!auth.exigirFatorRecente(req, context)) return;
    if (!db.lerNota(corpo.nota)) return erro(context, 404, NAO_ACHOU);
    return responder(context, await db.pedirCorrecao(await getPool(), { ref: corpo.nota, dados: corpo, eu }), 201);
  }
  const ACOES_DO_CONSELHO = ["conferir", "votar-correcao", "votar", "prestacao", "pedir-reabertura", "votar-reabertura", "ministerio"];
  if (!ACOES_DO_CONSELHO.includes(acao)) return erro(context, 404, NAO_ACHOU);
  // quem não é do Conselho Fiscal recebe o mesmo 403, exista o que pediu ou não
  if (!doConselho) return erro(context, 403, MSG_SO_CONSELHO);
  if (acao !== "prestacao" && !auth.exigirFatorRecente(req, context)) return;
  const pool = await getPool();
  if (acao === "conferir") {
    if (!db.lerNota(corpo.nota)) return erro(context, 404, NAO_ACHOU);
    return responder(context, await db.conferir(pool, { ref: corpo.nota, dados: corpo, eu }), 201);
  }
  if (acao === "votar") return responder(context, await db.votarFechamento(pool, { mes: corpo.mes, dados: corpo, eu }), 201);
  if (acao === "prestacao") return responder(context, await db.prestacao(pool, { mes: corpo.mes, dados: corpo, eu }));
  if (acao === "pedir-reabertura") return responder(context, await db.pedirReabertura(pool, { mes: corpo.mes, dados: corpo, eu }), 201);
  const id = auth.idDeRota(corpo.id);
  if (!id) return erro(context, 404, NAO_ACHOU);
  if (acao === "votar-correcao") return responder(context, await db.votarCorrecao(pool, { id, dados: corpo, eu }), 201);
  if (acao === "votar-reabertura") return responder(context, await db.votarReabertura(pool, { id, dados: corpo, eu }), 201);
  // ministerio: a ata é opcional; se vier, foto ou PDF, com o nome
  let ata = null, arquivo = null;
  if (corpo.ata !== undefined && corpo.ata !== null) {
    ata = anexo.validar(corpo.ata);
    if (!ata.ok) return erro(context, 422, ata.mensagem);
    arquivo = nomeDoArquivo(corpo.ata.nome);
    if (!arquivo) return erro(context, 422, "A ata veio sem o nome do arquivo: anexe de novo.");
  }
  return responder(context, await db.ministerio(pool, { id, dados: corpo, eu, ata, arquivo, guardar: storage.salvarAtaMinisterio, apagar: storage.excluirDocumento }), 201);
});
