// shared/congregacaoAberta.js (#370, 01/01/2027) — a congregação aberta, num lugar só, para quem vai pôr alguém nela: o fechamento, a mudança de área e o acesso
// de cargo. `travar`: dentro de uma transação, trava a linha dela até o fim, sempre ANTES das outras travas (a ordem do fechamento). Quem a fecha no mesmo
// instante espera; quem chega depois do fechamento espera e recebe null. Devolve null também se ela não existe.
// A fila das mudanças: fechar, reabrir, abrir nova, mudar de área e a área nova entram uma por vez, antes de qualquer outra trava. Cada uma trava várias linhas de
// Congregacoes, e duas no mesmo instante podiam se cruzar.
const { sql } = require("./db");
const { obterTrava } = require("./financeiroSeguro");

const FILA = "congregacoes-mudancas";
const OCUPADA = "Outra mudança de congregação está sendo gravada. Tente de novo em instantes.";
const entrarNaFila = (rq) => obterTrava(rq, FILA);

const FECHOU = "Esta congregação fechou. Escolha outra.";

async function congregacaoAberta(rq, id, { travar = false } = {}) {
  const r = await rq().input("id", sql.Int, id).query(`
    SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome FROM Congregacoes c ${travar ? "WITH (UPDLOCK, ROWLOCK)" : ""}
    LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @id AND c.Ativa = 1`);
  return r.recordset[0] || null;
}

module.exports = { congregacaoAberta, FECHOU, entrarNaFila, OCUPADA };
