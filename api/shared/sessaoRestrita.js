// shared/sessaoRestrita.js (FASE 10, Membros, missão B, fatia 1, 02/12/2026; decisão D3) — a sessão que só alcança uma lista curta de rotas.
// Quem sai do rol com a carta de mudança entra por 30 dias SÓ para baixar as cartas (r29/r31, "Minhas cartas": "o acesso fica aberto só para as cartas").
// A sessão dele leva `restrita: "CARTAS"` (MinhaSaida, depois da saída; e a entrada por PIN ou código de quem saiu com a carta ainda viva). O ponto único de
// entrada (shared/entrada.js) nega por padrão: fora desta lista, 403 antes de carregar o handler. Rota nova nasce negada; para abrir, entra aqui.
// O teste shared/__tests__/sessaoRestrita.test.js varre todas as pastas de função.
const PASTAS = Object.freeze({
  // sair (encerra a sessão). "Minhas cartas" (a lista e o PDF) entra quando a rota existir (fatia 1, pedaço das cartas).
  CARTAS: Object.freeze(["LogoutSecretaria"])
});
const MENSAGENS = Object.freeze({
  CARTAS: "Você saiu do rol de membros: o acesso fica aberto só para baixar as suas cartas, em “Minhas cartas”."
});

/** a pasta (o nome da função) é alcançada pela sessão com esta restrição? A restrição desconhecida não alcança nada. */
function pastaPermitida(restrita, pasta) {
  const lista = Object.prototype.hasOwnProperty.call(PASTAS, restrita) ? PASTAS[restrita] : null;
  return !!lista && lista.includes(pasta);
}

/** a recusa da entrada para a sessão restrita (null quando a pasta é alcançada, ou a sessão não tem restrição) */
function recusaDaRestricao(sessao, pasta) {
  if (!sessao || sessao.restrita === undefined || sessao.restrita === null) return null;
  if (pastaPermitida(sessao.restrita, pasta)) return null;
  const restrita = String(sessao.restrita);
  return { status: 403, headers: { "Content-Type": "application/json" },
    body: { sucesso: false, restrita, mensagem: MENSAGENS[restrita] || "Esta sessão não alcança esta parte do sistema." } };
}

module.exports = { PASTAS, MENSAGENS, pastaPermitida, recusaDaRestricao };
