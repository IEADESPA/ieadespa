// FinCentrosCusto (FASE 10, Financeiro, parte 7, 03/12/2026) — OS SALDOS DE ABERTURA de cada centro de custo (migração 209; regra em
// shared/finAbertura.js, consultas em shared/finAberturaDb.js). Tela aprovada: rodada 27, "r27-saldos-abertura", opção 1 (versão única).
//  GET  financeiro/centros-custo                    a Tesouraria Geral: os gerais, as congregações e o formulário; o Conselho Fiscal (só a permissão
//                                                   "conselho_fiscal"): o que espera a conferência e o que já vale; a área: as congregações dela
//  POST financeiro/centros-custo/lancar {centro, valor, sinal, comprovante: {tipo, base64, nome}}   só a Tesouraria Geral, com a confirmação recente
//  POST financeiro/centros-custo/votar {id, voto: CONFIRMA|DEVOLVE, motivo}   só os titulares do Conselho Fiscal, com a confirmação recente
//  GET  financeiro/centros-custo/comprovante?id=    o endereço assinado e curto do comprovante (a Tesouraria Geral e o Conselho Fiscal)
// Sem "financeiro" nem "conselho_fiscal" é 403 em qualquer ação; quem não pode lançar ou votar recebe o mesmo 403, exista o saldo ou não; o
// comprovante que não existe, o 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const regra = require("../shared/finAbertura");
const db = require("../shared/finAberturaDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_GERAL = "Quem lança o saldo de abertura é a Tesouraria Geral.";
const MSG_SO_CONSELHO = "Só o Conselho Fiscal confere o saldo de abertura.";
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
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

  if (metodo === "GET" && !acao) {
    const pool = await getPool();
    const corpo = daGeral ? await db.painelGeral(pool) : doConselho ? await db.painelConselho(pool, eu) : await db.painelArea(pool, financeiro);
    context.res = { status: 200, headers: SEM_CACHE, body: corpo };
    return;
  }
  if (metodo === "GET" && acao === "comprovante") {
    if (!daGeral && !doConselho) return erro(context, 403, MSG_SO_CONSELHO);
    const id = auth.idDeRota((req.query || {}).id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.comprovante(await getPool(), id, { urlAssinada: storage.urlDocumentoComSas }));
  }
  if (metodo === "POST" && acao === "lancar") {
    if (!daGeral) return erro(context, 403, MSG_SO_GERAL);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    if (corpo.comprovante === undefined || corpo.comprovante === null) return erro(context, 422, "Anexe o comprovante (o extrato ou a planilha do fechamento de 2026).");
    const v = anexo.validar(corpo.comprovante);
    if (!v.ok) return erro(context, 422, v.mensagem);
    const arquivo = regra.nomeDoArquivo(corpo.comprovante.nome);
    if (!arquivo) return erro(context, 422, "O comprovante veio sem o nome do arquivo: anexe de novo.");
    return responder(context, await db.lancar(await getPool(), { dados: corpo, por: eu, comprovante: v, arquivo,
      guardar: storage.salvarComprovanteAbertura, apagar: storage.excluirDocumento }), 201);
  }
  if (metodo === "POST" && acao === "votar") {
    if (!doConselho) return erro(context, 403, MSG_SO_CONSELHO);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    const id = auth.idDeRota(corpo.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.votar(await getPool(), { id, dados: corpo, eu }));
  }
  return erro(context, 404, "Registro não encontrado.");
});
