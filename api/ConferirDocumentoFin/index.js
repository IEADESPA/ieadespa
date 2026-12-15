// ConferirDocumentoFin (FASE 10, Financeiro, parte 10, issue #127, 08/12/2026) — a leitura PÚBLICA (sem login) do código dos papéis do Financeiro:
// o que a página conferir-financeiro.html mostra quando alguém aponta a câmera para o QR ou digita o código.
//
// - O recibo do repasse ("R4VN-27KD", o QR do recibo da parte 5): o número, a congregação, o mês, o dia do aceite, a espécie entregue e se fechou o mês.
// - A folha do mural ("M7QX-3HPA-2": o código próprio do mural do mês, FinRepasses.CodigoMural da 217, sorteado no aceite do último repasse e nunca
//   igual ao do recibo, com o número da folha): a congregação, o mês, "folha 2 de 3", quantas linhas
//   e de qual folha a qual; na última, as contas do mês. NUNCA os nomes (os dizimistas nem quem assina): quem confere compara com o papel.
// O código é um segredo portador (8 letras de um alfabeto de 31, ~40 bits, com o limitador): não há listagem nem busca. "Não encontrado" e "código com
// formato inválido" respondem igual (404). Regra em shared/finMural.js; consulta em shared/finMuralDb.js.
//
// GET /api/conferencia-financeira/{codigo} — 30 leituras por minuto por origem (por instância — shared/limiteTaxa.js), como a carteirinha.
const { getPool } = require("../shared/db");
const regra = require("../shared/finMural");
const db = require("../shared/finMuralDb");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const NAO_ENCONTRADO = { sucesso: false, situacao: "NAO_ENCONTRADO", mensagem: "Documento não encontrado. Confira o código e se o papel é desta Igreja." };

module.exports = async function (context, req) {
  const cabecalhos = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { ...cabecalhos, "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas leituras seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const lido = regra.lerCodigo(context.bindingData && context.bindingData.codigo);
  if (!lido) { context.res = { status: 404, headers: cabecalhos, body: NAO_ENCONTRADO }; return; }
  try {
    const r = await db.conferir(await getPool(), lido);
    if (!r) { context.res = { status: 404, headers: cabecalhos, body: NAO_ENCONTRADO }; return; }
    context.res = { status: 200, headers: cabecalhos, body: { sucesso: true, codigo: lido.folha ? `${lido.codigo}-${lido.folha}` : lido.codigo, ...r, consultadoEm: new Date().toISOString() } };
  } catch (e) {
    context.log.error("[ConferirDocumentoFin] erro:", e);
    context.res = { status: 500, headers: cabecalhos, body: { sucesso: false, mensagem: "Não foi possível conferir agora. Tente de novo." } };
  }
};
