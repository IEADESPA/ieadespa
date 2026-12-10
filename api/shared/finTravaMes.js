// shared/finTravaMes.js (FASE 10, Financeiro, parte 11b, issue #135, 08/12/2026) — a TRAVA do fechamento do mês (migração 215), à parte para que
// o livro dos centros (shared/finCentrosDb.js) a consulte sem depender do resto do fechamento (shared/finFechamentoMesDb.js).
// - O mês fechado pelo Conselho Fiscal (a rodada que vale, com FechadoEm): nada mais entra nele (o que chegar depois cai no mês aberto).
// - A nota travada (2 dos 3 conselheiros conferiram na rodada de agora): ninguém muda; só pelo pedido de correção, no Fechamento do mês.
const { sql } = require("./db");
const { obterTrava } = require("./financeiroSeguro");

/** a trava de aplicação das ações do fechamento (finFechamentoMesDb): o lançar e o estornar dos centros pegam a mesma, para não correr com o voto
 *  que fecha o mês (A1 do portão de 09/12: o voto lê as notas e só depois grava o FechadoEm) nem com a conferência que trava a nota */
const TRAVA_DO_FECHAMENTO = "fin-fechamento";
const OCUPADO = "O Conselho Fiscal está gravando um voto agora. Tente de novo.";
/** pega a trava do fechamento dentro da transação de quem lança ou estorna (false: não conseguiu na espera) */
const pegarTravaDoFechamento = (pedirSql) => obterTrava(pedirSql, TRAVA_DO_FECHAMENTO);

/** o mês do dia ("AAAA-MM-DD") está fechado pelo Conselho Fiscal? */
async function mesFechadoNoDia(pedirSql, dia) {
  const r = await pedirSql().input("d", sql.Date, dia).query(`
    SELECT TOP 1 1 AS Fechado FROM FinMesesFechamento
    WHERE Mes = DATEFROMPARTS(YEAR(@d), MONTH(@d), 1) AND FechadoEm IS NOT NULL AND ReabertoEm IS NULL`);
  return r.recordset.length > 0;
}

/** a nota deste movimento está travada (2 conferências na rodada de agora)? */
async function movimentoTravado(pedirSql, movimentoId) {
  const r = await pedirSql().input("id", sql.Int, movimentoId).query(`
    SELECT COUNT(*) AS N FROM FinNotas n JOIN FinNotasVotos v ON v.NotaId = n.NotaId AND v.Rodada = n.Rodada AND v.Voto = N'CONFERE'
    WHERE n.MovimentoId = @id`);
  return Number(r.recordset[0].N) >= 2;
}

module.exports = { TRAVA_DO_FECHAMENTO, OCUPADO, pegarTravaDoFechamento, mesFechadoNoDia, movimentoTravado };
