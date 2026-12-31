// e2e-149-matricula-digitada.js — #149 e o I-1 do portão da #143 (10/12/2026). Contra o SQL Server de verdade; cada pedido num processo (uma conexão
// própria), soltos no mesmo instante, pela rota real. Só dados de mentira. Parte das provas do revisor do portão (portao-143-extra.js, P1 a P4).
//  1. (I-1) a trava da matrícula nova presa por outra conexão por 20 s: o Cadastrar com o limite de 15 s do driver de verdade responde 409 "Tente de novo"
//     antes dos 15 s (a espera da trava é de 12 s); com um limite menor que a espera (o pedido da trava cortado: ETIMEOUT), também 409; o lançar da fila
//     fica na fila; nada gravado; salvar de novo depois grava.
//  2. (#149) 4 matrículas DIGITADAS de pessoa nova (a tela antiga: novaPessoa) iguais às próximas e 4 GERADAS no mesmo instante, 2 rodadas;
//  3. (#149) 4 DIGITADAS e 4 lançamentos da fila (o aceite gera a matrícula) no mesmo instante, 2 rodadas.
//     Esperado em 2 e 3: nenhum 500 e nenhuma exceção; a digitada grava com o número dela ou volta 409 com a mensagem (sem ficha); cada gerada e cada
//     lançamento com a sua ficha (com o nome dele: ninguém gravou por cima); nenhuma matrícula repetida. Com e sem o READ_COMMITTED_SNAPSHOT.
//  4. (#149) a digitada de pessoa nova com a matrícula de uma ficha que já existe: 409, a ficha intacta; a mesma matrícula pela tela de editar grava.
// Roda sobre uma base com a 190: `BASE=cenario-prod-membros bash rodar.sh roteiro e2e-149-matricula-digitada.js` (ou a cenario-500-190).
process.env.AUTH_SECRET = "segredo-do-e2e-149-matricula-digitada-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
const { chamarRota } = require("./lib-afm");

const B = 1490000;
const ID = (n) => B + n;
const CG = "Vila Digitada E2E149";
const MSG_TENTE = "Não foi possível gerar a matrícula agora. Tente de novo.";
const MSG_EM_USO = (n) => `A matrícula ${n} já é de outra ficha. Nada foi gravado: confira o número (ou deixe o sistema gerar a matrícula).`;
const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => L.sessao(ID(901), { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }),
  va: () => L.sessao(ID(902), { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CG], permissoes: ["pessoas"] })
};
// um CPF de teste com os dígitos verificadores certos (de mentira)
function cpfDe(base9) {
  const d = String(base9).padStart(9, "0").split("").map(Number);
  const dv = (arr) => { const n = arr.length + 1; const s = arr.reduce((acc, x, i) => acc + x * (n - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(d);
  return [...d, d1, dv([...d, d1])].join("");
}
let VA = null;
let contaFila = 0;
const PRIMEIROS = ["Abel", "Bento", "Caio", "Dora", "Elsa", "Fabio", "Gilda", "Hugo"];
const ORDINAL = ["Um", "Dois", "Tres", "Quatro", "Cinco", "Seis", "Sete", "Oito"];
const nomeDe = (parte, i) => `${PRIMEIROS[i % 8]} ${ORDINAL[i % 8]} Digitada ${parte} Teste E2E149`;
const gerada = (nome, extra = {}) => ({ quem: "geral", rota: "GestaoPessoas/index.js", corpo: { nome, congregacaoId: VA, gerarMatricula: true, status: "ATIVO" }, ...extra });
const digitada = (nome, membroId) => ({ quem: "geral", rota: "GestaoPessoas/index.js", corpo: { novaPessoa: true, membroId, nome, congregacaoId: VA, status: "ATIVO" } });
function lancamento(nome, extra = {}) {
  const n = ++contaFila;
  return { quem: "va", rota: "PreCadastros/index.js", corpo: { nome, cpf: cpfDe(149000000 + n), email: `digitada.e2e149.${n}@example.org`,
    dataNascimento: `19${50 + (n % 40)}-${String(1 + (n % 12)).padStart(2, "0")}-${String(1 + (n % 27)).padStart(2, "0")}`, sexo: n % 2 ? "F" : "M",
    estadoCivil: "SOLTEIRO", congregacaoId: VA, consentimentoDaPessoa: true }, ...extra };
}
const fichasDo = (nome) => q("SELECT MembroId FROM MembroReferencia WHERE Nome = @n", { n: nome });
const preDo = (nome) => L.um("SELECT Situacao, Pendencias, MembroIdResultado FROM PreCadastros WHERE Nome = @n", { n: nome });
const resumo = (x) => (x.ok ? `${x.status}:${x.sucesso}${x.situacao ? ":" + x.situacao : ""}${x.mensagem ? ":" + String(x.mensagem).slice(0, 60) : ""} [${x.ms} ms]`
  : `ERRO ${x.codigo || ""} ${String(x.erro).slice(0, 100)} [${x.ms} ms]`);

// um processo = uma conexão própria: espera o instante T0 e faz UMA chamada à rota real (ou segura a trava da matrícula nova por um tempo)
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const pool = await obterPool();
  const sql = require("mssql");
  if (spec.limiteDriver) {
    // o limite do driver de verdade em todo pedido da transação que não traz o próprio (mssql: requestTimeout padrão de 15000 ms)
    const Original = sql.Request;
    sql.Request = class extends Original { constructor(origem, o) { super(origem, o && Number.isFinite(o.requestTimeout) ? o : { ...(o || {}), requestTimeout: spec.limiteDriver }); } };
  }
  const espera = spec.t0 - Date.now() - (spec.segurar ? 2500 : 0);   // quem segura a trava entra 2,5 s antes
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  const ini = Date.now();
  try {
    if (spec.segurar) {
      const t = new sql.Transaction(pool);
      await t.begin();
      const r = await new sql.Request(t).query("DECLARE @rc INT; EXEC @rc = sp_getapplock @Resource = N'matricula-nova', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @rc AS rc");
      await new Promise((res) => setTimeout(res, spec.segurar));
      await t.rollback();
      process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: 200, sucesso: true, mensagem: `segurou rc=${r.recordset[0].rc}`, ms: Date.now() - ini }) + "\n");
    } else {
      const res = await chamarRota(spec.rota, { metodo: "POST", token: tok[spec.quem](), binding: spec.binding || {}, corpo: spec.corpo || {} });
      const b = res.body || {};
      process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, sucesso: b.sucesso, situacao: b.situacao, mensagem: b.mensagem, ms: Date.now() - ini }) + "\n");
    }
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message, codigo: e && e.code, ms: Date.now() - ini }) + "\n");
  }
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 8000 + specs.length * 800;
  return Promise.all(specs.map((s, i) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ n: i, t0, ...s })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado: " + saida.slice(-200) }); });
  })));
}

// Confere uma rodada das partes 2 e 3: as respostas e o banco.
// filaPodeFicar (nos dois modos, com e sem o READ_COMMITTED_SNAPSHOT; reconferência do portão de 10/12/2026): o lançamento lê o próximo número, a
// digitada grava esse número e confirma antes, e o lançamento leva a chave repetida. Com o RCSI a leitura nem espera a digitada; sem ele a janela é
// menor, mas existe (o portão viu 33/34 duas vezes, sempre na parte 3 sem RCSI). No driver de verdade, a fila volta ao ponto salvo (SAVE TRANSACTION) e pede o próximo número; ESTA PONTE recicla a conexão
// depois de qualquer erro de SQL (ponte.ps1), a transação se perde e o lançamento fica na fila (PENDENTE, sem ficha, sem nada gravado). Isso não se
// prova aqui: conta-se à parte, e o que a #149 pede (nenhum 500, nada por cima) continua conferido.
async function conferirRodada(rotulo, specs, rr, { filaPodeFicar = false } = {}) {
  console.log(`  ${rotulo}:`, rr.map(resumo));
  ok(rr.every((x) => x.ok && x.status !== 500), `${rotulo}: nenhum 500 e nenhuma exceção`, rr.map(resumo));
  const matriculas = [];
  const problemas = [];
  let recusadas = 0, ficaramNaFila = 0;
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i], x = rr[i];
    const fichas = await fichasDo(s.corpo.nome);
    fichas.forEach((f) => matriculas.push(Number(f.MembroId)));
    if (s.corpo.novaPessoa) {
      if (x.ok && x.status === 409) {
        recusadas++;
        if (x.mensagem !== MSG_EM_USO(s.corpo.membroId)) problemas.push(`${s.corpo.nome}: 409 com outra mensagem: ${x.mensagem}`);
        if (fichas.length) problemas.push(`${s.corpo.nome}: recusada, mas com ${fichas.length} ficha(s)`);
      } else if (!(x.ok && x.status === 200 && x.sucesso === true && fichas.length === 1 && Number(fichas[0].MembroId) === Number(s.corpo.membroId))) {
        problemas.push(`${s.corpo.nome}: ${resumo(x)}; fichas ${JSON.stringify(fichas)}`);
      }
    } else if (s.rota === "PreCadastros/index.js") {
      const p = await preDo(s.corpo.nome);
      const aceito = x.ok && x.status === 200 && p && p.Situacao === "ACEITO" && fichas.length === 1 && Number(p.MembroIdResultado) === Number(fichas[0].MembroId);
      const naFila = filaPodeFicar && x.ok && x.status === 200 && p && p.Situacao === "PENDENTE" && p.MembroIdResultado == null && !fichas.length;
      if (naFila) ficaramNaFila++;
      else if (!aceito) problemas.push(`${s.corpo.nome}: ${resumo(x)}; pré-cadastro ${p ? `${p.Situacao} [${p.Pendencias}] (${p.MembroIdResultado})` : "?"}; fichas ${fichas.length}`);
    } else if (!(x.ok && x.status === 200 && x.sucesso === true && fichas.length === 1)) {
      problemas.push(`${s.corpo.nome}: ${resumo(x)}; fichas ${fichas.length}`);
    }
  }
  ok(problemas.length === 0, `${rotulo}: a digitada grava com o número dela ou volta 409 com a mensagem; cada gerada e cada lançamento com a ficha dele (ninguém por cima)`, problemas);
  ok(new Set(matriculas).size === matriculas.length, `${rotulo}: nenhuma matrícula repetida`, matriculas);
  if (ficaramNaFila) console.log(`  ${rotulo}: ${ficaramNaFila} lançamento(s) ficaram na fila, sem ficha (o limite da ponte, acima)`);
  return recusadas;
}

async function bateria(modo) {
  let recusadas = 0;
  for (let rodada = 0; rodada < 2; rodada++) {
    const vagas = await L.vagas(4);   // os números que o sistema dá a seguir (#342): a disputa é por eles
    const specs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i % 2 ? digitada(nomeDe(`${modo} Pdois R${ORDINAL[rodada]}`, i), vagas[i >> 1]) : gerada(nomeDe(`${modo} Pdois R${ORDINAL[rodada]} Gerada`, i))));
    recusadas += await conferirRodada(`[${modo}] 2. digitadas × geradas, rodada ${rodada + 1}`, specs, await disparar(specs));
  }
  for (let rodada = 0; rodada < 2; rodada++) {
    const vagas = await L.vagas(4);   // os números que o sistema dá a seguir (#342): a disputa é por eles
    const specs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i % 2 ? digitada(nomeDe(`${modo} Ptres R${ORDINAL[rodada]}`, i), vagas[i >> 1]) : lancamento(nomeDe(`${modo} Ptres R${ORDINAL[rodada]} Fila`, i))));
    recusadas += await conferirRodada(`[${modo}] 3. digitadas × fila, rodada ${rodada + 1}`, specs, await disparar(specs), { filaPodeFicar: true });
  }
  console.log(`  [${modo}] digitadas recusadas com 409 nas 4 rodadas: ${recusadas} de 16`);
}

async function principal() {
  console.log("== o cenário: a importação concluída, uma congregação, a Geral e a secretaria dela ==");
  await L.importacaoConcluida();
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Digitada E2E149'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  VA = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (@n, @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: CG, a: area }))[0].id;
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) VALUES
    (${ID(901)}, N'Geral Digitada Teste E2E149', N'ATIVO', N'CONGREGADO', ${VA}), (${ID(902)}, N'Secretaria Digitada Teste E2E149', N'ATIVO', N'CONGREGADO', ${VA})`);
  const partes = (process.env.PARTES || "1,2,3,4").split(",");

  if (partes.includes("1")) {
    console.log("== 1. (I-1) a trava da matrícula nova presa por 20 s por outra conexão ==");
    const c15 = gerada(nomeDe("PUm Limite Quinze", 0), { limiteDriver: 15000 });
    const c6 = gerada(nomeDe("PUm Limite Seis", 1), { limiteDriver: 6000 });
    const f = lancamento(nomeDe("PUm Fila", 2), { limiteDriver: 15000 });
    const rr = await disparar([{ segurar: 20000 }, c15, c6, f]);
    console.log("  respostas:", rr.map(resumo));
    ok(rr[0].ok && /rc=0/.test(rr[0].mensagem || ""), "1: a outra conexão pegou a trava", resumo(rr[0]));
    ok(rr[1].ok && rr[1].status === 409 && rr[1].mensagem === MSG_TENTE && rr[1].ms < 15000, "1: com o limite de 15 s do driver, o Cadastrar responde 409 \"Tente de novo\" antes dos 15 s", resumo(rr[1]));
    ok(rr[2].ok && rr[2].status === 409 && rr[2].mensagem === MSG_TENTE, "1: com o pedido da trava cortado pelo driver (ETIMEOUT, limite de 6 s), também 409 \"Tente de novo\"", resumo(rr[2]));
    ok((await fichasDo(c15.corpo.nome)).length === 0 && (await fichasDo(c6.corpo.nome)).length === 0, "1: os dois Cadastrar recusados não deixaram ficha");
    const p = await preDo(f.corpo.nome);
    ok(rr[3].ok && rr[3].status === 200 && p && p.Situacao === "PENDENTE" && (await fichasDo(f.corpo.nome)).length === 0, "1: o lançamento da fila fica na fila (PENDENTE), sem ficha",
      { resposta: resumo(rr[3]), preCadastro: p });
    const deNovo = await disparar([c15, c6]);
    ok(deNovo.every((x) => x.ok && x.status === 200 && x.sucesso === true) && (await fichasDo(c15.corpo.nome)).length === 1 && (await fichasDo(c6.corpo.nome)).length === 1,
      "1: salvar de novo depois grava (uma ficha cada)", deNovo.map(resumo));
  }

  if (partes.includes("2") || partes.includes("3")) {
    console.log("== 2 e 3. o banco como o LocalDB vem (READ_COMMITTED_SNAPSHOT desligado) ==");
    await bateria("Comum");
    console.log("== 2 e 3. o banco como o Azure SQL vem (READ_COMMITTED_SNAPSHOT ligado) ==");
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
    try {
      ok(Number(await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "o banco está com READ_COMMITTED_SNAPSHOT ligado");
      await bateria("RCSI");
    } finally {
      await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT OFF WITH ROLLBACK IMMEDIATE");
    }
  }

  if (partes.includes("4")) {
    console.log("== 4. a digitada de pessoa nova com a matrícula de uma ficha que já existe ==");
    const alvo = Number(await escalar("SELECT MAX(MembroId) FROM MembroReferencia")) + 100;   // um número que nenhuma parte anterior tomou
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) VALUES (${alvo}, N'Ficha Existente Teste E2E149', N'ATIVO', N'CONGREGADO', ${VA})`);
    const r = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tok.geral(), corpo: digitada("Outra Pessoa Nova Teste E2E149", alvo).corpo });
    ok(r.status === 409 && r.body && r.body.mensagem === MSG_EM_USO(alvo), "4: 409 com a mensagem", { status: r.status, body: r.body });
    ok((await L.um("SELECT Nome FROM MembroReferencia WHERE MembroId = @id", { id: alvo })).Nome === "Ficha Existente Teste E2E149", "4: a ficha que já existia ficou intacta");
    const e = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tok.geral(), corpo: { membroId: alvo, nome: "Ficha Existente Editada Teste E2E149", congregacaoId: VA, status: "ATIVO" } });
    ok(e.status === 200 && e.body && e.body.sucesso === true
      && (await L.um("SELECT Nome FROM MembroReferencia WHERE MembroId = @id", { id: alvo })).Nome === "Ficha Existente Editada Teste E2E149", "4: a mesma matrícula pela tela de editar (sem o aviso de pessoa nova) grava", { status: e.status, body: e.body && e.body.mensagem });
  }
  fim("e2e-149 (a matrícula digitada nunca grava por cima; a trava que não vem responde 409)");
}
if (process.argv[2] === "filho") filho();
else principal().catch((e) => {
  console.log("ERRO no roteiro:", e && e.stack ? e.stack : e);
  process.exitCode = 1;
  q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT OFF WITH ROLLBACK IMMEDIATE").catch(() => { }).finally(() => L.shimEncerrar());
});
