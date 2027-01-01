// shared/rotaAposentada.js (login novo, issue #120, 03/12/2026) — a resposta das rotas de entrada que saíram: MembroEntrar (matrícula + PIN), MembroPin
// (criar o PIN), LoginSecretaria (a senha do cargo + o código por e-mail) e SegundoFator (a chave depois da senha; #320, 29/12/2026). Todas deram lugar à porta única auth/entrar, com a senha própria.
// 410 (não 404) com a frase para a pessoa: é a página antiga que ficou aberta num aparelho, e recarregar resolve.
const MENSAGEM = "O jeito de entrar mudou: agora é a matrícula e a sua senha. Recarregue a página (puxe a tela para baixo ou aperte F5).";

module.exports = function rotaAposentada(context) {
  context.res = { status: 410, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: { sucesso: false, aposentada: true, mensagem: MENSAGEM } };
};
module.exports.MENSAGEM = MENSAGEM;
