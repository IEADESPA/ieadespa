// ConferirTermo (FASE 10, módulo 3, F4) — a leitura PÚBLICA do QR do termo de posse (sem login): o que a página conferir-termo.html mostra (r34-qr).
//
// O QR do PDF leva o código de conferência (9 letras e números). A resposta traz só o que o desenho manda: o documento, o protocolo, o nome, o cargo, o
// mandato e as quatro assinaturas (quem e quando). NUNCA o CPF, o endereço nem o texto das três partes (é o modelo do cargo, igual para todos). O código
// que não existe e o código malformado respondem igual (404). A integridade: o resumo do texto guardado é recalculado; se não bater, a página diz.
//
// GET /api/conferir-termo/{codigo} — 30 leituras por minuto por origem (por instância — shared/limiteTaxa.js), como a carteirinha.
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const db = require("../shared/estruturaTermoDb");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });

module.exports = async function (context, req) {
  const cabecalhos = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { ...cabecalhos, "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas leituras seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  try {
    const r = await db.conferir(await getPool(), (context.bindingData || {}).codigo, hojeBrasilia());
    if (!r) {
      context.res = { status: 404, headers: cabecalhos, body: { sucesso: false, situacao: "NAO_ENCONTRADO", mensagem: "Termo não encontrado. Confira se o QR é desta Igreja." } };
      return;
    }
    context.res = { status: 200, headers: cabecalhos, body: { sucesso: true, ...r, consultadoEm: new Date().toISOString() } };
  } catch (e) {
    context.log.error("[ConferirTermo] erro:", e && e.message);
    context.res = { status: 500, headers: cabecalhos, body: { sucesso: false, mensagem: "Não foi possível conferir agora. Tente de novo." } };
  }
};
