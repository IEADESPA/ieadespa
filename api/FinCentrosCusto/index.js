// FinCentrosCusto (FASE 10, Financeiro, parte 7, 03/12/2026) — OS SALDOS DE ABERTURA de cada centro de custo (migração 209; regra em
// shared/finAbertura.js, consultas em shared/finAberturaDb.js). Tela aprovada: rodada 27, "r27-saldos-abertura", opção 1 (versão única).
//  GET  financeiro/centros-custo                    a Tesouraria Geral: os gerais, as congregações, os departamentos e o formulário; o Conselho Fiscal
//                                                   (só a permissão "conselho_fiscal"): as mesmas listas, só para ver; a área: as congregações dela
//  POST financeiro/centros-custo/lancar {centro, valor, sinal, comprovante: {tipo, base64, nome}}   só a Tesouraria Geral, com a confirmação recente
//                                                   (vale na hora, sem o voto do Conselho Fiscal: #313, 29/12/2026)
//  POST financeiro/centros-custo/estornar-abertura {id, motivo}   só a Tesouraria Geral, com a confirmação recente: o centro pode receber o saldo certo
//  GET  financeiro/centros-custo/comprovante?id=    o endereço assinado e curto do comprovante (a Tesouraria Geral e o Conselho Fiscal)
// Issue #86 (aprovado por ele em 03/12/2026): os centros GERAIS dos departamentos e das secretarias (migração 212; regra em shared/finCentros.js,
// consultas em shared/finCentrosDb.js). Só a Tesouraria Geral e o Conselho Fiscal veem; só a Tesouraria Geral lança. Telas: r21-tesouro, r27, r21-caixa.
// O saldo de abertura de cada um entra pela mesma ação "lancar", um por vez (#313, 29/12/2026; antes, os 8 juntos).
//  GET  financeiro/centros-custo/departamentos?todas=1   o painel do mês: os 3 números, cada centro e as 20 entradas e as 20 saídas mais novas do
//                                                   mês, com quantas são (todas=1: todas, até 1.000)
//  GET  financeiro/centros-custo/livro?centro=&pagina=   o livro de um centro (40 por página; sem página, a última)
//  POST financeiro/centros-custo/entrada {centro, dia, categoria, valor, descricao, comprovante?}   a Geral
//  POST financeiro/centros-custo/saida {centro, dia, valor, descricao, comprovante}   a Geral (sempre com a foto da nota ou do recibo)
//  POST financeiro/centros-custo/estornar {movimento, motivo}   a Geral, com a confirmação recente
//  GET  financeiro/centros-custo/comprovante-movimento?id=   o comprovante de uma entrada ou de uma saída (a Geral e o Conselho Fiscal)
// Sem "financeiro" nem "conselho_fiscal" é 403 em qualquer ação; quem não pode lançar nem estornar recebe o mesmo 403, exista o saldo ou não; o
// comprovante que não existe, o 404.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { ehGeral } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const regra = require("../shared/finAbertura");
const db = require("../shared/finAberturaDb");
const livros = require("../shared/finCentrosDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG_SO_GERAL = "Quem lança e estorna o saldo de abertura é a Tesouraria Geral.";
const MSG_COMPROVANTE = "O comprovante do saldo de abertura, só a Tesouraria Geral e o Conselho Fiscal abrem.";
const MSG_VER_CENTROS = "Os livros dos departamentos e das secretarias, só a Tesouraria Geral e o Conselho Fiscal veem.";
const MSG_LANCAR_CENTROS = "Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral.";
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
    const corpo = daGeral ? await db.painelGeral(pool) : doConselho ? await db.painelGeral(pool, "conselho") : await db.painelArea(pool, financeiro);
    context.res = { status: 200, headers: SEM_CACHE, body: corpo };
    return;
  }
  if (metodo === "GET" && acao === "comprovante") {
    if (!daGeral && !doConselho) return erro(context, 403, MSG_COMPROVANTE);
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
  if (metodo === "POST" && acao === "estornar-abertura") {
    if (!daGeral) return erro(context, 403, MSG_SO_GERAL);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    const id = auth.idDeRota(corpo.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await db.estornar(await getPool(), { id, dados: corpo, por: eu }));
  }
  // ---- o livro dos centros dos departamentos e das secretarias (a Geral e o Conselho Fiscal veem; a Geral lança) ----
  const veCentros = daGeral || doConselho;
  if (metodo === "GET" && acao === "departamentos") {
    if (!veCentros) return erro(context, 403, MSG_VER_CENTROS);
    context.res = { status: 200, headers: SEM_CACHE, body: await livros.painel(await getPool(), { todas: (req.query || {}).todas === "1" }) };
    return;
  }
  if (metodo === "GET" && acao === "livro") {
    if (!veCentros) return erro(context, 403, MSG_VER_CENTROS);
    const q = req.query || {};
    const centro = auth.idDeRota(q.centro);
    if (!centro) return erro(context, 404, "Registro não encontrado.");
    const pagina = q.pagina === undefined || q.pagina === "" ? null : auth.idDeRota(q.pagina);
    return responder(context, await livros.livro(await getPool(), centro, pagina));
  }
  if (metodo === "GET" && acao === "comprovante-movimento") {
    if (!veCentros) return erro(context, 403, MSG_VER_CENTROS);
    const id = auth.idDeRota((req.query || {}).id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await livros.comprovante(await getPool(), id, { urlAssinada: storage.urlDocumentoComSas }));
  }
  if (metodo === "POST" && (acao === "entrada" || acao === "saida")) {
    if (!daGeral) return erro(context, 403, MSG_LANCAR_CENTROS);
    const corpo = corpoDe(req);
    const temComprovante = corpo.comprovante !== undefined && corpo.comprovante !== null;
    if (acao === "saida" && !temComprovante) return erro(context, 422, "Anexe a foto da nota ou do recibo.");
    let v = null, arquivo = null;
    if (temComprovante) {
      v = anexo.validar(corpo.comprovante);
      if (!v.ok) return erro(context, 422, v.mensagem);
      arquivo = regra.nomeDoArquivo(corpo.comprovante.nome);
      if (!arquivo) return erro(context, 422, "O comprovante veio sem o nome do arquivo: anexe de novo.");
    }
    return responder(context, await livros.lancar(await getPool(), acao === "entrada" ? "ENTRADA" : "SAIDA", { dados: corpo, por: eu, comprovante: v, arquivo,
      guardar: storage.salvarComprovanteCentro, apagar: storage.excluirDocumento }), 201);
  }
  if (metodo === "POST" && acao === "estornar") {
    if (!daGeral) return erro(context, 403, MSG_LANCAR_CENTROS);
    if (!auth.exigirFatorRecente(req, context)) return;
    const corpo = corpoDe(req);
    const id = auth.idDeRota(corpo.movimento);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    return responder(context, await livros.estornar(await getPool(), { id, dados: corpo, por: eu }), 201);
  }
  return erro(context, 404, "Registro não encontrado.");
});
