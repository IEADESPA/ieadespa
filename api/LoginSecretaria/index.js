// LoginSecretaria — APOSENTADA (login novo, issue #120, 03/12/2026). A liderança entra pela mesma porta do membro, auth/entrar (AuthEntrar), com a senha
// própria; a senha velha do cargo, se boa, vira a senha própria na primeira entrada. Nada de código por e-mail; na Geral, a chave do aparelho.
const rotaAposentada = require("../shared/rotaAposentada");

module.exports = async function (context) { rotaAposentada(context); };
