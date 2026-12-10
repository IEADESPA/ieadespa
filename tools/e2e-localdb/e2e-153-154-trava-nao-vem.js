// e2e-153-154-trava-nao-vem.js — #153 e #154 (portão de 10/12/2026): a trava que não vem responde 409 "tente de novo", nunca 500, e nada se grava.
// Contra o SQL Server de verdade: outro processo (uma conexão própria) SEGURA a trava (sp_getapplock, dona a transação) e o roteiro chama a rota real,
// que espera e desiste. Só dados de mentira.
//  1. o Financeiro (#153): o Rateio Geral com a trava dele presa responde 409, nada gravado, e a recusa vem ANTES dos 15 s do corte do driver
//     (a espera é de 12 s; antes era de 15 s, o mesmo corte);
//  2. a fila de cadastros (#154): o lançar com a trava do CPF presa fica PENDENTE na fila, como sempre. O aceitar com a trava ainda presa responde 409,
//     sem gravar (antes, um erro 500). Solta a trava, o aceitar entra: ACEITO, com a ficha.
// Roda sobre a cenario-prod-membros: `BASE=cenario-prod-membros bash rodar.sh roteiro e2e-153-154-trava-nao-vem.js`.
process.env.AUTH_SECRET = "segredo-do-e2e-153-154-trava-nao-vem-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, sql } = L;
const { chamarRota } = require("./lib-afm");

const GERAL = 1530901;
const CG = "Vila Trava E2E153";
const CPF = "15315315398";   // de mentira, com os dígitos verificadores certos
const tokGeral = () => L.sessao(GERAL, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS",
  permissoes: ["pessoas", "financeiro"] });

// o processo que segura a trava: abre a transação, pega a trava e avisa; depois de `ms`, desfaz (solta) e sai
async function segurar() {
  const { recurso, ms } = JSON.parse(process.argv[3]);
  const pool = await obterPool();
  const t = new sql.Transaction(pool);
  await t.begin();
  const r = await new sql.Request(t).input("r", sql.NVarChar(255), recurso)
    .query("DECLARE @rc INT; EXEC @rc = sp_getapplock @Resource = @r, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @rc AS rc");
  process.stdout.write(`@@PRESA@@${r.recordset[0].rc}\n`);
  await new Promise((ok2) => setTimeout(ok2, ms));
  await t.rollback();
  L.shimEncerrar();
}
// lança o processo e espera ele avisar que a trava está presa; devolve a promessa do fim dele
function prender(recurso, ms) {
  return new Promise((pronta, falhou) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), __filename, "segurar", JSON.stringify({ recurso, ms })], { env: process.env });
    let saida = "";
    const acabou = new Promise((ok2) => p.on("exit", ok2));
    p.stdout.on("data", (d) => {
      saida += d;
      const m = /@@PRESA@@(-?\d+)/.exec(saida);
      if (m) { if (Number(m[1]) >= 0) pronta({ acabou }); else falhou(new Error(`a trava ${recurso} não veio no processo que segura (${m[1]})`)); }
    });
    p.on("exit", (c) => { if (!/@@PRESA@@/.test(saida)) falhou(new Error(`o processo que segura a trava saiu sem pegar (${c}): ${saida.slice(0, 300)}`)); });
  });
}
async function cronometrar(fazer) {
  const t0 = Date.now();
  try { return { res: await fazer(), ms: Date.now() - t0 }; } catch (e) { return { erro: e, ms: Date.now() - t0 }; }
}

async function principal() {
  console.log("== o cenário: a importação concluída, uma congregação e a Geral (pessoas e financeiro) ==");
  await L.importacaoConcluida();
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Trava E2E153'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const va = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (@n, @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: CG, a: area }))[0].id;
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) VALUES (${GERAL}, N'Geral Trava Teste E2E153', N'ATIVO', N'CONGREGADO', ${va})`);

  console.log("== 1. o Financeiro (#153): o Rateio Geral com a trava presa por outro processo ==");
  const rateiosAntes = Number(await escalar("SELECT COUNT(*) FROM RateiosGerais"));
  const presa1 = await prender("RateioGeral", 20000);
  const r1 = await cronometrar(() => chamarRota("GestaoRateioGeral/index.js", { metodo: "POST", token: tokGeral(), corpo: { mesReferencia: "2026-11" } }));
  ok(!r1.erro && r1.res.status === 409 && r1.res.body && r1.res.body.sucesso === false, "o Rateio Geral sem a trava responde 409 (não 500)",
    r1.erro ? String(r1.erro.message) : r1.res);
  ok(r1.ms >= 11000 && r1.ms < 15000, `a recusa vem da própria trava, antes dos 15 s do corte do driver (${(r1.ms / 1000).toFixed(1)} s)`, r1.ms);
  ok(Number(await escalar("SELECT COUNT(*) FROM RateiosGerais")) === rateiosAntes, "nada gravado (nenhum Rateio Geral novo)");
  await presa1.acabou;

  console.log("== 2. a fila de cadastros (#154): o lançar e o aceitar com a trava do CPF presa ==");
  const pessoa = { nome: "Rute Trava Teste E2E153", cpf: CPF, email: "rute.trava.e2e153@example.org", dataNascimento: "1991-04-12", sexo: "F",
    estadoCivil: "SOLTEIRO", congregacaoId: va, consentimentoDaPessoa: true };
  const presa2 = await prender(`precad-cpf:${CPF}`, 60000);
  const lancou = await chamarRota("PreCadastros/index.js", { metodo: "POST", token: tokGeral(), corpo: pessoa });
  const id = lancou.body && lancou.body.preCadastroId;
  const linha = () => L.um("SELECT Situacao, MembroIdResultado FROM PreCadastros WHERE PreCadastroId = @id", { id });
  ok(lancou.status === 200 && id && lancou.body.situacao === "PENDENTE", "o lançar com a trava presa: o pré-cadastro fica PENDENTE na fila (como sempre)", lancou.body);
  const fichasAntes = Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = @n", { n: pessoa.nome }));
  const r2 = await cronometrar(() => chamarRota("PreCadastros/index.js", { metodo: "POST", token: tokGeral(), binding: { id: String(id), acao: "aceitar" }, corpo: {} }));
  ok(!r2.erro && r2.res.status === 409 && r2.res.body && r2.res.body.sucesso === false && /Tente de novo/.test(r2.res.body.mensagem || ""),
    "o aceitar com a trava presa responde 409 'tente de novo' (não 500)", r2.erro ? String(r2.erro.message) : r2.res);
  ok((await linha()).Situacao === "PENDENTE" && fichasAntes === 0 && Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = @n", { n: pessoa.nome })) === 0,
    "nada gravado: o pré-cadastro continua PENDENTE e nenhuma ficha nasceu", await linha());
  await presa2.acabou;
  const aceitou = await chamarRota("PreCadastros/index.js", { metodo: "POST", token: tokGeral(), binding: { id: String(id), acao: "aceitar" }, corpo: {} });
  const depois = await linha();
  ok(aceitou.status === 200 && aceitou.body.sucesso === true && aceitou.body.situacao === "ACEITO" && depois.Situacao === "ACEITO" && depois.MembroIdResultado,
    "solta a trava, o aceitar entra: ACEITO, com a ficha", { resposta: aceitou.body && { situacao: aceitou.body.situacao, mensagem: aceitou.body.mensagem }, depois });
  fim("e2e-153-154 (a trava que não vem: 409 'tente de novo', nada gravado)");
}
if (process.argv[2] === "segurar") segurar().catch((e) => { process.stdout.write(`@@ERRO@@${e && e.message}\n`); L.shimEncerrar(); process.exitCode = 1; });
else principal().catch((e) => { console.log("ERRO no roteiro:", e && e.stack ? e.stack : e); process.exitCode = 1; L.shimEncerrar(); });
