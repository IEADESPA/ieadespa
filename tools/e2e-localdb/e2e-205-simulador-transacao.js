// e2e-205-simulador-transacao.js — o simulador (shim-mssql.js + ponte.ps1) segue o driver na transação JÁ FECHADA (issue #205, o M1 do portão do
// PR #203, 18/12/2026). No driver de verdade (mssql 12.7.2, lib/base/transaction.js, `_commit` e `_rollback`): commit ou rollback de uma transação
// que não começou, ou que já fez commit ou rollback, falham com ENOTBEGUN ("Transaction has not begun. Call begin() first.") e NÃO avisam "commit"
// (o aviso só vem quando o `_commit` termina sem erro). Antes, o simulador mandava o commit à ponte, que respondia "ok" sem transação: o fecho
// dobrado passava calado no e2e (na produção ele dá ENOTBEGUN e, desde o #203, sobe como erro 500), e o aviso "commit" de uma transação desfeita
// derrubava a sessão de mentira no auth.js. Pior: a ponte tem UMA conexão, e o commit perdido de uma transação velha gravava a transação NOVA que
// estivesse aberta. A tabela é do próprio roteiro; roda em qualquer base:
//   E2E_INSTANCIA=psc8 E2E_BANCO=ieadespa_e2e205 E2E_CS='Server=(localdb)\psc8;Database=ieadespa_e2e205;Integrated Security=true' BASE=cenario bash rodar.sh roteiro e2e-205-simulador-transacao.js
const L = require("./lib");
const { sql, q, escalar, ok, fim, obterPool } = L;

const TABELA = "dbo.E2E205_Simulador";
// o código do erro (ENOTBEGUN, EREQINPROG...) ou "SEM ERRO"
async function codigo(f) { try { await f(); return "SEM ERRO"; } catch (e) { return e.code || `sem código: ${String(e.message).slice(0, 60)}`; } }
// uma transação nova que conta os avisos "commit"
async function abrir(pool) {
  const t = new sql.Transaction(pool);
  t.avisos = 0;
  t.on("commit", () => { t.avisos += 1; });
  await t.begin();
  return t;
}
const linhas = async (marca) => Number(await escalar(`SELECT COUNT(*) FROM ${TABELA} WHERE Marca = @m`, { m: marca }));

(async () => {
  const pool = await obterPool();
  await q(`IF OBJECT_ID(N'${TABELA}') IS NOT NULL DROP TABLE ${TABELA}; CREATE TABLE ${TABELA} (Id INT IDENTITY PRIMARY KEY, Marca NVARCHAR(20) NOT NULL)`);
  const gravar = (t, marca) => new sql.Request(t).input("m", sql.NVarChar(20), marca).query(`INSERT INTO ${TABELA} (Marca) VALUES (@m)`);

  console.log("== o caminho certo continua: o commit grava e avisa uma vez; o rollback desfaz e não avisa ==");
  const tc = await abrir(pool);
  await gravar(tc, "gravou");
  ok(await codigo(() => tc.commit()) === "SEM ERRO" && tc.avisos === 1 && await linhas("gravou") === 1, "commit: grava a linha e avisa \"commit\" uma vez", { avisos: tc.avisos });
  const tr = await abrir(pool);
  await gravar(tr, "desfez");
  ok(await codigo(() => tr.rollback()) === "SEM ERRO" && tr.avisos === 0 && await linhas("desfez") === 0, "rollback: desfaz a linha e não avisa \"commit\"", { avisos: tr.avisos });

  console.log("== a transação já fechada: ENOTBEGUN, como o driver, e nenhum aviso ==");
  ok(await codigo(() => tc.commit()) === "ENOTBEGUN", "o commit dobrado dá ENOTBEGUN");
  ok(tc.avisos === 1, "o commit dobrado não avisa \"commit\" de novo (o driver avisa uma vez só)", { avisos: tc.avisos });
  ok(await codigo(() => tc.rollback()) === "ENOTBEGUN", "o rollback depois do commit dá ENOTBEGUN");
  ok(await codigo(() => tr.commit()) === "ENOTBEGUN", "o commit depois do rollback dá ENOTBEGUN");
  ok(tr.avisos === 0, "a transação desfeita nunca avisa \"commit\" (o auth.js não derruba a sessão dela)", { avisos: tr.avisos });
  ok(await codigo(() => tr.rollback()) === "ENOTBEGUN", "o rollback dobrado dá ENOTBEGUN");
  const nunca = new sql.Transaction(pool);
  ok(await codigo(() => nunca.commit()) === "ENOTBEGUN", "o commit sem begin dá ENOTBEGUN");
  ok(await codigo(() => nunca.rollback()) === "ENOTBEGUN", "o rollback sem begin dá ENOTBEGUN");

  console.log("== o commit de uma transação velha não grava a transação nova (a ponte tem uma conexão só) ==");
  const nova = await abrir(pool);
  await gravar(nova, "nova");
  ok(await codigo(() => tc.commit()) === "ENOTBEGUN", "o commit da transação velha, com a nova aberta, dá ENOTBEGUN");
  ok(await codigo(() => nova.rollback()) === "SEM ERRO", "a nova se desfaz sem erro");
  ok(await linhas("nova") === 0, "e a linha dela não ficou gravada", { linhas: await linhas("nova") });
  ok(nova.avisos === 0, "nem houve aviso \"commit\" na nova", { avisos: nova.avisos });

  console.log("== depois de tudo, a conexão segue boa ==");
  ok(Number(await escalar("SELECT 1")) === 1 && await linhas("gravou") === 1, "uma consulta fora de transação responde, e a linha do commit certo está lá");

  await q(`DROP TABLE ${TABELA}`);
  fim("e2e-205 (o simulador na transação já fechada: ENOTBEGUN e nenhum aviso \"commit\")");
})().catch((e) => { console.error(e); ok(false, "o roteiro quebrou: " + e.message); fim("e2e-205"); });
