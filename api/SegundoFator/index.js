// SegundoFator — aposentada (#320, 29/12/2026): era a 2ª etapa da entrada da Geral e do Conselho Fiscal (a chave do aparelho depois da senha). A senha certa
// sempre entra (shared/entradaPessoa.aposSenha); a chave de acesso ficou só para a confirmação reforçada (ChavesAcesso). Quem a chama é a página antiga que
// ficou aberta nessa etapa: 410 com a frase para entrar com a senha, sem tocar o banco.
module.exports = async function (context) { require("../shared/rotaAposentada")(context); };
