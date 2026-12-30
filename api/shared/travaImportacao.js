// shared/travaImportacao.js — a importação dos membros e a numeração das congregações não andam ao mesmo tempo (#333, 30/12/2026). O lote da importação é
// uma transação de até 200 linhas que trava uma congregação de cada vez; a exclusão, a volta e a numeração que desce travam várias de uma vez: juntas, dariam
// impasse. A ordem é uma só nos dois lados: a trava da importação PRIMEIRO, antes de qualquer linha. Quem pede é a própria importação
// (shared/importacaoMembrosDb.js), a exclusão e a volta (shared/estruturaExclusaoDb.js) e a rotina da numeração (shared/estruturaMudancasDb.js).
const { sql } = require("./db");

const TRAVA = "importacao-membros";
const IMPORTANDO = "A importação da planilha está em andamento. Espere ela terminar.";

/** a primeira coisa da transação: pega a trava (a importação que quiser começar espera esta transação acabar) e diz se há importação em andamento, no meio de
 *  um lote ou entre dois lotes. true = não mexa na numeração agora */
async function importacaoEmAndamento(rq) {
  const r = await rq().input("r", sql.NVarChar(255), TRAVA).query(`
    DECLARE @rc INT; EXEC @rc = sp_getapplock @Resource = @r, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @rc AS rc`);
  if (Number(r.recordset[0].rc) < 0) return true;
  // num comando à parte: a leitura por versão (RCSI) vê o que foi gravado antes de a trava chegar aqui
  return (await rq().query("SELECT TOP 1 1 AS ha FROM ImportacoesMembros WHERE Situacao = N'IMPORTANDO'")).recordset.length > 0;
}

module.exports = { TRAVA, IMPORTANDO, importacaoEmAndamento };
