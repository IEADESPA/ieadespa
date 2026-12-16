// MembroPin — APOSENTADA (login novo, issue #120, 03/12/2026). Não se cria mais o PIN de 4 números: a pessoa cria a senha própria (auth/criar-senha) e a
// troca em Meu Painel → Segurança (auth/senha).
const rotaAposentada = require("../shared/rotaAposentada");

module.exports = async function (context) { rotaAposentada(context); };
