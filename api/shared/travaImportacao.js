// shared/travaImportacao.js — a trava da importação dos membros no banco: uma importação de cada vez (shared/importacaoMembrosDb.js), e nenhuma ficha
// excluída (shared/excluirFichaDb.js, #341) nem congregação fechada (shared/estruturaMudancasDb.js, #336) enquanto ela anda: o
// lote é uma transação de até 200 linhas, que numera e grava uma ficha de cada vez.
const { sql } = require("./db");

const TRAVA = "importacao-membros";
const IMPORTANDO = "A importação da planilha está em andamento. Espere ela terminar.";

/** a primeira coisa da transação: pega a trava (a importação que quiser começar espera esta transação acabar) e diz se há importação em andamento, no meio de
 *  um lote ou entre dois lotes. true = não mexa nas fichas agora */
async function importacaoEmAndamento(rq) {
  const r = await rq().input("r", sql.NVarChar(255), TRAVA).query(`
    DECLARE @rc INT; EXEC @rc = sp_getapplock @Resource = @r, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @rc AS rc`);
  if (Number(r.recordset[0].rc) < 0) return true;
  // num comando à parte: a leitura por versão (RCSI) vê o que foi gravado antes de a trava chegar aqui
  return (await rq().query("SELECT TOP 1 1 AS ha FROM ImportacoesMembros WHERE Situacao = N'IMPORTANDO'")).recordset.length > 0;
}

module.exports = { TRAVA, IMPORTANDO, importacaoEmAndamento };
