// O `fetch` com tempo limite: sem ele, um Directus que não responde prende a chamada (e a vaga dela em `contarErros`, ver rateLimit.js). Lança erro no fim do prazo.
const PRAZO_MS = Number.parseInt(process.env.DIRECTUS_PRAZO_MS, 10) || 20000;

module.exports = (url, opcoes = {}) => fetch(url, { ...opcoes, signal: AbortSignal.timeout(PRAZO_MS) });
