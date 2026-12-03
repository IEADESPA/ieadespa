// LogoutSecretaria — "Sair": encerra a sessão DE VERDADE (o token deixa de valer em segundos em qualquer instância, e na hora nesta).
// Login novo (issue #120, 03/12/2026): também esquece o APARELHO LEMBRADO — encerra a sessão do cookie (só com o segredo certo) e apaga o cookie. O cookie só
// vem para /api/auth (shared/aparelhoLembrado.js), por isso o sair continua em auth/logout.
const auth = require("../shared/auth");
const aparelho = require("../shared/aparelhoLembrado");
const { getPool, sql } = require("../shared/db");

module.exports = async function (context, req) {
  // v7.6 — o token vem por onde a aplicação manda (x-auth-token, com Authorization de reserva: auth.extrairToken).
  const token = auth.extrairToken(req);
  const lido = aparelho.lerCookie(req);
  if (token || lido) {
    const pool = await getPool();
    if (token) await auth.encerrarSessao(pool, sql, token);
    if (lido) await aparelho.esquecer(pool, lido);
  }

  context.res = { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": aparelho.cookieApagado() }, body: { sucesso: true } };
};
