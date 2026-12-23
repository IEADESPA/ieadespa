// shared/respostaUniforme.js — a resposta uniforme das rotas de entrada: a hora em que a resposta sai é fixa, contada em performance.now().
// minimoMs lê a variável de ambiente (os testes usam 0 = sem espera); vazia ou com lixo, vale o padrão.
function minimoMs(variavel, padrao, teto = 5000) {
  const v = Number.parseInt(process.env[variavel], 10);
  return v >= 0 ? Math.min(v, teto) : padrao;
}
// A recusa da entrada (matrícula e senha, ou o código): bem acima do trabalho todo (na homologação, ~0,3 s) e pouco para quem errou.
const minimoDaRecusa = () => minimoMs("ENTRAR_FALHA_MIN_MS", 1000);

// Em laço: depois da conferência da senha (que segura o Node) o temporizador pode vencer antes da hora.
async function esperarAte(instante) {
  for (let falta; (falta = instante - performance.now()) > 0;) await new Promise((r) => setTimeout(r, Math.ceil(falta)));
}

module.exports = { minimoMs, minimoDaRecusa, esperarAte };
