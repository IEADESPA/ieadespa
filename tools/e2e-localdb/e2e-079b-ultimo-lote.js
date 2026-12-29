// e2e-079b-ultimo-lote.js — O ÚLTIMO LOTE DA IMPORTAÇÃO (#79, 28/12/2026), contra o SQL Server de verdade. Só pessoas inventadas (gerar-massa.js).
// Até aqui, a conclusão regravava TODAS as linhas da importação num comando só, para apagar os dados pessoais. No banco menor isso pode passar dos 15 s que o
// driver dá a cada comando: o lote se desfaz, "Continuar" repete o mesmo comando e a importação não termina. Agora cada linha se limpa quando a pessoa entra.
// O que se prova:
//   1. o comando final não cresce com o número de pessoas (o log que ele grava, medido na própria transação);
//   2. nenhum dado pessoal fica na linha de quem já entrou, mesmo com a importação no meio;
//   3. a queda no meio do último passo, pelos dois caminhos (o tempo do comando esgotado e o processo morto com a transação aberta): nada fica pela metade, a
//      importação continua em andamento, "Continuar" termina, e ninguém entra duas vezes.
// Roda sobre a base cenario-prod: BASE=cenario-prod bash rodar.sh roteiro e2e-079b-ultimo-lote.js (LINHAS_079B muda o tamanho; padrão 1000)
process.env.AUTH_SECRET = "segredo-do-ultimo-lote-" + "x".repeat(24);
const { spawn, execFileSync } = require("child_process");
const L = require("./lib");
const sql = require("mssql");
const { gerarMassa } = require("../ensaio-importacao/gerar-massa");
const { ok, fim, q, escalar, obterPool } = L;
const camada = require(L.path.join(L.API, "shared/importacaoMembrosDb"));

const GERAL = 9791, QUEM = { membroId: GERAL };
const LINHAS = Number(process.env.LINHAS_079B || 1000);
const ehOFim = (t) => /SET Situacao = N'CONCLUIDA'/.test(t);
const PESSOAIS = ["IgrejaArquivo", "CongregacaoId", "Sexo", "DataNascimento", "EstadoCivil", "Email", "Telefone", "NomeMae", "NomePai", "Cpf", "DataAdmissao", "FormaAdmissao", "DataBatismo", "Escolaridade"];

// a porta por onde passa o comando final: null (nada), "medir" (o log que ele grava), "tempo" (o banco demora mais que o limite do comando) ou "parado" (o banco
// fica no comando até o processo morrer)
let modo = null, logDoFim = null;
const original = sql.Request.prototype.query;
const logDaTransacao = async (tr) => Number((await original.call(new sql.Request(tr), `SELECT CAST(ISNULL(SUM(database_transaction_log_bytes_used), 0) AS BIGINT) AS b
  FROM sys.dm_tran_database_transactions WHERE database_id = DB_ID() AND transaction_id = (SELECT transaction_id FROM sys.dm_tran_current_transaction)`)).recordset[0].b);
sql.Request.prototype.query = async function (texto) {
  if (!modo || !ehOFim(texto)) return original.call(this, texto);
  if (modo === "tempo") { this._limiteMs = 1500; return original.call(this, `${texto}\nWAITFOR DELAY '00:00:10';`); }
  if (modo === "parado") return original.call(this, `${texto}\nWAITFOR DELAY '00:01:00';`);
  const antes = await logDaTransacao(this._transacao);
  const r = await original.call(this, texto);
  logDoFim = await logDaTransacao(this._transacao) - antes;
  return r;
};

const estado = async (id) => ({
  situacao: await escalar("SELECT Situacao FROM ImportacoesMembros WHERE ImportacaoId = @i", { i: id }),
  linhas: (await q("SELECT Estado, COUNT(*) AS n FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i GROUP BY Estado ORDER BY Estado", { i: id })).map((l) => `${l.Estado} ${l.n}`).join(", "),
  fichas: await escalar("SELECT COUNT(*) FROM MembroReferencia"),
  pendencias: await escalar("SELECT COUNT(*) FROM FichasPendencias WHERE Origem = N'IMPORTACAO'"),
  trilha: await escalar("SELECT COUNT(*) FROM AuditLog")
});
const comDado = (id, onde) => escalar(`SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND ${onde} AND (${PESSOAIS.map((c) => `${c} IS NOT NULL`).join(" OR ")})`, { i: id });

// o processo que morre: chama o último lote e fica parado no comando final
async function filho(id) {
  await obterPool();
  modo = "parado";
  await camada.importarLote(await obterPool(), QUEM, id);
}

async function principal() {
  const pool = await obterPool();
  console.log("== o cenário ==");
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros") === 0, "nenhuma importação na base");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área E2E079B'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const congs = Array.from({ length: 8 }, (_, i) => `Congregação E2E079B ${i + 1}`);
  for (const n of congs) await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n, a: area });
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro)
    SELECT @id, N'Secretaria Geral E2E079B', CongregacaoId, N'ATIVO', N'EM_COMUNHAO' FROM Congregacoes WHERE Nome = @n`, { id: GERAL, n: congs[0] });
  const fichasAntes = await escalar("SELECT COUNT(*) FROM MembroReferencia");
  const { texto } = gerarMassa({ linhas: LINHAS, semente: 79, congregacoes: congs });
  const p = await camada.criarPrevia(pool, QUEM, { nomeArquivo: "e2e079b.csv", texto });
  ok(p.sucesso === true, "a prévia passou", p);
  const id = p.importacaoId;
  const c = await camada.confirmar(pool, QUEM, id);
  ok(c.sucesso === true && c.restantes > 400, "confirmada", c);

  console.log("== os lotes comuns: quem entrou já não deixa dado pessoal na linha ==");
  let r;
  do { r = await camada.importarLote(pool, QUEM, id); } while (r.sucesso && r.restantes > 200);
  ok(r.sucesso === true && r.concluida === false && r.restantes > 0, "parou antes do último lote", r);
  ok(await comDado(id, "Estado = N'IMPORTADA'") === 0, "nenhuma linha de quem já entrou guarda dado pessoal (com a importação ainda no meio)", await comDado(id, "Estado = N'IMPORTADA'"));
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Estado = N'PENDENTE' AND CongregacaoId IS NULL", { i: id }) === 0
    && await comDado(id, "Estado = N'PENDENTE'") === r.restantes, "as que faltam continuam inteiras");

  console.log("== a queda pelo tempo do comando, no último passo ==");
  const antes = await estado(id);
  modo = "tempo";
  for (const vez of [1, 2]) {
    let erro = null;
    try { await camada.importarLote(pool, QUEM, id); } catch (e) { erro = e; }
    ok(erro && erro.code === "ETIMEOUT", `${vez}ª vez: o comando final passou do limite`, erro && erro.message);
    const agora = await estado(id);
    ok(JSON.stringify(agora) === JSON.stringify(antes), `${vez}ª vez: nada pela metade (a situação, as linhas, as fichas, as pendências e a trilha como antes)`, { antes, agora });
  }

  console.log("== a queda do processo, com o último passo aberto no banco ==");
  modo = null;
  const morto = spawn(process.execPath, ["-r", "./shim-mssql.js", __filename], { cwd: __dirname, env: { ...process.env, FILHO_079B: String(id) }, stdio: "ignore" });
  let parado = 0;
  for (let i = 0; i < 240 && !parado; i++) {
    await new Promise((f) => setTimeout(f, 500));
    parado = await escalar("SELECT COUNT(*) FROM sys.dm_exec_requests WHERE database_id = DB_ID() AND wait_type = N'WAITFOR'");
  }
  ok(parado === 1, "o outro processo está no meio do último passo", parado);
  execFileSync("taskkill", ["/PID", String(morto.pid), "/T", "/F"], { stdio: "ignore" });
  for (let i = 0; i < 60 && await escalar("SELECT COUNT(*) FROM sys.dm_tran_locks WHERE resource_type = N'APPLICATION' AND resource_database_id = DB_ID()"); i++) await new Promise((f) => setTimeout(f, 500));
  const depoisDaMorte = await estado(id);
  ok(JSON.stringify(depoisDaMorte) === JSON.stringify(antes), "o processo morreu: o banco desfez o lote inteiro", { antes, depoisDaMorte });

  console.log("== Continuar: termina, e ninguém entra duas vezes ==");
  const e = await camada.estado(pool);
  ok(e.emAndamento === true && e.restantes === r.restantes, "a tela oferece continuar, com as mesmas que faltavam", { emAndamento: e.emAndamento, restantes: e.restantes });
  modo = "medir";
  const u = await camada.importarLote(pool, QUEM, id);
  modo = null;
  ok(u.sucesso === true && u.concluida === true && u.importadas === r.restantes, "o último lote terminou a importação", u);
  const importadas = await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Estado = N'IMPORTADA'", { i: id });
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia") === fichasAntes + importadas && importadas === c.restantes && u.resultado.importadas === importadas,
    `uma ficha para cada pessoa que entra (${importadas})`, u.resultado);
  ok(await escalar("SELECT COUNT(DISTINCT MatriculaFinal) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Estado = N'IMPORTADA'", { i: id }) === importadas, "nenhuma matrícula em duas linhas");
  ok(await escalar(`SELECT COUNT(*) FROM (SELECT NomeChave FROM MembroReferencia WHERE NomeChave IS NOT NULL GROUP BY NomeChave HAVING COUNT(*) > 1) x`) === 0, "nenhum nome em duas fichas");
  ok(await escalar("SELECT COUNT(*) FROM FichasPendencias WHERE Origem = N'IMPORTACAO' AND Tipo = N'ARROLAMENTO'") === importadas, "uma pendência de arrolamento para cada uma");
  ok(await comDado(id, "1 = 1") === 0, "no fim, nenhum dado pessoal em linha nenhuma (nem na de quem ficou de fora)");
  ok(u.resultado.semCongregacao === 0, "ninguém entrou sem congregação", u.resultado.semCongregacao);
  // o comando final, antes: ~430 bytes por pessoa importada. Agora só as de fora (e a linha da importação)
  const teto = 20000 + u.resultado.fora * 1000;
  ok(logDoFim > 0 && logDoFim <= teto, `o comando final não cresce com as pessoas: ${logDoFim} bytes de log (teto ${teto}, com ${u.resultado.fora} de fora)`, logDoFim);
  ok((await camada.importarLote(pool, QUEM, id)).concluida === true && await escalar("SELECT COUNT(*) FROM MembroReferencia") === fichasAntes + importadas, "chamar de novo depois do fim não muda nada");
  fim("e2e-079b-ultimo-lote");
}

if (process.env.FILHO_079B) filho(Number(process.env.FILHO_079B)).catch(() => process.exit(1));
else principal().catch((e) => { ok(false, "o roteiro parou no meio", e && e.stack); fim("e2e-079b-ultimo-lote"); });
