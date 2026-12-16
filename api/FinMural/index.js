// FinMural (FASE 10, Financeiro, parte 10, issue #127, 08/12/2026) — A FOLHA DO MURAL de um mês fechado (regra em shared/finMural.js, consultas em
// shared/finMuralDb.js). Tela aprovada: rodada 26, "r26-folha-mural", opção 1 (versão única), no "Relatório do mês", aba "Folha do mural".
//  GET financeiro/mural?congregacaoId=&mes=AAAA-MM   as folhas do mural (50 nomes por folha, sem valor; na última as contas, as 3 assinaturas), cada uma
//                                             com o código e o QR da conferência pública; sem mês, o último mês fechado; antes do fechamento (o
//                                             último repasse aceito pela Tesouraria Geral), { vazio: true }
// Quem vê: a tesouraria (financeiro), no escopo dela (a congregação, a área, a Geral), e o Conselho Fiscal. A de quem tem uma congregação só vem
// sozinha; a área e a Geral escolhem (sem escolher, a 1ª da lista). Fora do escopo e o que não existe têm a mesma resposta (404). Só leitura.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { congregacaoNoEscopo } = require("../shared/escopoRotas");
const { gerarMatriz, caminhoDoQr } = require("../shared/certificadoQr");
const { urlPublicaBase } = require("../shared/certificados");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const L = require("../shared/finLancamentos");
const lancamentos = require("../shared/finLancamentosDb");
const db = require("../shared/finMuralDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
// a página pública que o QR abre (a mesma do recibo do repasse) e o endereço que o papel mostra para digitar o código
const PAGINA = "/conferir-financeiro.html";
const urlDoCodigo = (codigo) => `${urlPublicaBase()}${PAGINA}?c=${encodeURIComponent(codigo)}`;
const enderecoNoPapel = () => `${urlPublicaBase().replace(/^https?:\/\//, "")}${PAGINA}`;
// o mês pedido ("2026-11", como a planilha): vazio = o último fechado; senão o dia 1 dele (de 2020 até o de agora); false = inválido
const mesPedido = (v) => (v === undefined || v === "" ? null : typeof v === "string" && /^\d{4}-\d{2}$/.test(v) ? L.mesDaTela(v, hojeBrasilia()) || false : false);

module.exports = async function (context, req) {
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401 e sem "financeiro" nem "conselho_fiscal" é 403
  const usuario = auth.exigirAlgumaPermissao(req, context, ["financeiro", "conselho_fiscal"]);
  if (!usuario) return;
  if (metodo !== "GET") return erro(context, 405, "Método não permitido.");
  const q = req.query || {};
  const mes = mesPedido(q.mes);
  if (mes === false) return erro(context, 422, "Mês inválido.");

  const pool = await getPool();
  const congregacoes = await lancamentos.congregacoesDoEscopo(pool, usuario);
  let congregacaoId;
  if (q.congregacaoId !== undefined && q.congregacaoId !== "") {
    congregacaoId = auth.idDeRota(q.congregacaoId);
    if (!congregacaoId || !(await congregacaoNoEscopo(pool, usuario, congregacaoId))) return erro(context, 404, "Congregação não encontrada.");
  } else {
    if (!congregacoes.length) return erro(context, 404, "Congregação não encontrada.");
    congregacaoId = congregacoes[0].id;
  }
  const congregacao = congregacoes.find((x) => x.id === congregacaoId) || null;
  if (!congregacao) return erro(context, 404, "Congregação não encontrada.");

  const r = await db.mural(pool, { congregacaoId, mes });
  if (r.naoExiste) return erro(context, 404, "Congregação não encontrada.");
  const mural = r.mural && { ...r.mural, folhas: r.mural.folhas.map((f) => { const url = urlDoCodigo(f.codigo); return { ...f, url, qr: caminhoDoQr(gerarMatriz(url)) }; }) };
  context.res = {
    status: 200, headers: SEM_CACHE,
    body: { sucesso: true, congregacao, congregacoes: congregacoes.length > 1 ? congregacoes : [], vazio: r.vazio, mes: r.mes, mural, endereco: enderecoNoPapel() }
  };
};
