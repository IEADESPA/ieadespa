// MembroEntrar — APOSENTADA (login novo, issue #120, 03/12/2026). A entrada pela matrícula e o PIN de 4 números deu lugar à porta única auth/entrar
// (AuthEntrar), com a senha própria; quem ainda tem o PIN o digita lá uma última vez, só para criar a senha (shared/senhaPessoa.js, a passagem).
const rotaAposentada = require("../shared/rotaAposentada");

module.exports = async function (context) { rotaAposentada(context); };
