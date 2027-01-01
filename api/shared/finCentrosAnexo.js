// shared/finCentrosAnexo.js (FASE 10, Financeiro, issue #339, 31/12/2026) — a foto que acompanha a entrada ou a saída no livro de um centro de custo,
// conferida do mesmo jeito nas três rotas que lançam (FinCentrosCusto, FinTesouro e FinSaldoCongregacoes): na saída ela é obrigatória; na entrada, não.
const anexo = require("./anexoSugestao");
const { nomeDoArquivo } = require("./finAbertura");

/** { ok: true, comprovante, arquivo } (os dois null quando não veio e não é obrigatória) ou { ok: false, mensagem } */
function anexoDoLivro(comprovante, { obrigatorio }) {
  if (comprovante === undefined || comprovante === null) return obrigatorio ? { ok: false, mensagem: "Anexe a foto da nota ou do recibo." } : { ok: true, comprovante: null, arquivo: null };
  const v = anexo.validar(comprovante);
  if (!v.ok) return { ok: false, mensagem: v.mensagem };
  const arquivo = nomeDoArquivo(comprovante.nome);
  if (!arquivo) return { ok: false, mensagem: "O comprovante veio sem o nome do arquivo: anexe de novo." };
  return { ok: true, comprovante: v, arquivo };
}

module.exports = { anexoDoLivro };
