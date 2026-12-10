// shared/prazoAcesso.js (issue #148, decisão do responsável de 10/12/2026) — o prazo do acesso dado em Permissões (uma a uma e em lote, api/GestaoLideranca):
// em MESES contados do dia, como sempre, ou por DATA exata ("vale até dd/mm/aaaa"; os acessos da gestão vencem em 31/12/2027). A data vale até o dia,
// inclusive (shared/sessaoLideranca.js: suspensa quando AtivoAte < hoje). Regra pura; quem grava é a GestaoLideranca.
const { hojeBrasilia } = require("./dataBrasilia");

const MESES_MAX = 600;   // 50 anos, o mesmo teto do mandato em api/GestaoAssentos
const vazio = (v) => v === undefined || v === null || v === "";
const dataBr = (iso) => iso.split("-").reverse().join("/");

function dataIsoValida(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const a = Number(m[1]), me = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(a, me - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === me - 1 && dt.getUTCDate() === d;
}

// Devolve { ok: true, duracaoMeses: N | null, ativoAte: "aaaa-mm-dd" | null } ou { ok: false, mensagem }.
function lerPrazo({ duracaoMeses, ativoAte } = {}, hoje = hojeBrasilia()) {
  const temMeses = !vazio(duracaoMeses), temData = !vazio(ativoAte);
  if (temMeses && temData) return { ok: false, mensagem: "Escolha o prazo em meses OU a data final, não os dois." };
  if (temData) {
    if (typeof ativoAte !== "string" || !dataIsoValida(ativoAte)) return { ok: false, mensagem: "A data final do acesso não é uma data válida. Use o calendário do campo." };
    if (ativoAte < hoje) return { ok: false, mensagem: `A data final do acesso (${dataBr(ativoAte)}) já passou: escolha hoje ou um dia depois.` };
    const [a, m, d] = hoje.split("-");
    if (ativoAte > `${Number(a) + MESES_MAX / 12}-${m}-${d}`) return { ok: false, mensagem: "A data final do acesso passa de 50 anos: confira o ano." };
    return { ok: true, duracaoMeses: null, ativoAte };
  }
  if (temMeses) {
    const n = typeof duracaoMeses === "boolean" ? NaN : Number(duracaoMeses);
    if (!Number.isInteger(n) || n < 1 || n > MESES_MAX) return { ok: false, mensagem: `O prazo em meses vai de 1 a ${MESES_MAX}.` };
    return { ok: true, duracaoMeses: n, ativoAte: null };
  }
  return { ok: true, duracaoMeses: null, ativoAte: null };
}

module.exports = { lerPrazo };
