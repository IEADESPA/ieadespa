// shared/congregacaoAberta.js (#370, 01/01/2027) — a congregação aberta, num lugar só, para quem vai pôr alguém nela: o fechamento, a mudança de área e o acesso
// de cargo. `travar`: dentro de uma transação, trava a linha dela até o fim, sempre ANTES das outras travas (a ordem do fechamento). Quem a fecha no mesmo
// instante espera; quem chega depois do fechamento espera e recebe null. Devolve null também se ela não existe.
const { sql } = require("./db");

const FECHOU = "Esta congregação fechou. Escolha outra.";

async function congregacaoAberta(rq, id, { travar = false } = {}) {
  const r = await rq().input("id", sql.Int, id).query(`
    SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome FROM Congregacoes c ${travar ? "WITH (UPDLOCK, ROWLOCK)" : ""}
    LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @id AND c.Ativa = 1`);
  return r.recordset[0] || null;
}

module.exports = { congregacaoAberta, FECHOU };
