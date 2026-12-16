// e2e-143-matricula-corrida.js — #143 (Membros na produção): vários cadastros NOVOS no mesmo instante não podem dar erro por causa da matrícula nova.
// Contra o SQL Server de verdade; cada pedido num processo (uma conexão própria), todos soltos no mesmo instante, pela rota real. Só dados de mentira.
//  1. o Cadastrar (a matrícula gerada): 4 rodadas de 8 cadastros de nomes diferentes;
//  2. a fila de cadastros (o lançar da secretaria, com o aceite automático, que gera a matrícula): 2 rodadas de 8 lançamentos;
//  3. os dois caminhos juntos: 4 cadastros e 4 lançamentos no mesmo instante;
//  4. a matrícula liberada ao juntar fichas (MatriculasLivres) continua saindo primeiro: 3 livres e 6 cadastros no mesmo instante.
// Tudo duas vezes: com o banco como o LocalDB vem e com READ_COMMITTED_SNAPSHOT ligado (como o Azure SQL vem: a leitura comum não espera a gravação em curso).
// Esperado em cada um: nenhum erro (nenhuma exceção, nenhum "tente de novo"), cada pedido com a sua ficha, nenhuma matrícula repetida, nenhuma ficha em dobro.
// Roda sobre uma base com a 190 (o login novo não é preciso): `BASE=cenario-500-190 bash rodar.sh roteiro e2e-143-matricula-corrida.js` (ou a cenario-prod-membros).
process.env.AUTH_SECRET = "segredo-do-e2e-143-matricula-corrida-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
const { chamarRota } = require("./lib-afm");

const B = 1430000;   // as matrículas DIGITADAS deste roteiro (as de quem chama); as geradas vêm depois da maior do banco
const ID = (n) => B + n;
const CG = "Vila Corrida E2E143";
const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => L.sessao(ID(901), { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }),
  va: () => L.sessao(ID(902), { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CG], permissoes: ["pessoas"] })
};
const PRIMEIROS = ["Abel", "Bento", "Caio", "Dora", "Elsa", "Fabio", "Gilda", "Hugo"];
const ORDINAL = ["Um", "Dois", "Tres", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];

// um CPF de teste com os dígitos verificadores certos (de mentira)
function cpfDe(base9) {
  const d = String(base9).padStart(9, "0").split("").map(Number);
  const dv = (arr) => { const n = arr.length + 1; const s = arr.reduce((acc, x, i) => acc + x * (n - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(d);
  return [...d, d1, dv([...d, d1])].join("");
}
let VA = null;
let contaFila = 0;   // cada lançamento com o seu CPF, o seu e-mail e o seu nascimento (nada repete entre eles)
const cadastro = (nome) => ({ quem: "geral", rota: "GestaoPessoas/index.js", corpo: { nome, congregacaoId: VA, gerarMatricula: true, status: "ATIVO" } });
function lancamento(nome) {
  const n = ++contaFila;
  return { quem: "va", rota: "PreCadastros/index.js", corpo: { nome, cpf: cpfDe(143000000 + n), email: `corrida.e2e143.${n}@example.org`,
    dataNascimento: `19${50 + (n % 40)}-${String(1 + (n % 12)).padStart(2, "0")}-${String(1 + (n % 27)).padStart(2, "0")}`, sexo: n % 2 ? "F" : "M",
    estadoCivil: "SOLTEIRO", congregacaoId: VA, consentimentoDaPessoa: true } };
}
const nomeDe = (modo, parte, rodada, i) => `${PRIMEIROS[i % 8]} ${ORDINAL[i]} Corrida ${modo} ${parte} Rodada ${ORDINAL[rodada]} Teste E2E143`;

// o que cada nome virou no banco: as fichas com ele (deve ser uma) e, na fila, a situação e a matrícula do pré-cadastro
const fichasDo = (nome) => q("SELECT MembroId FROM MembroReferencia WHERE Nome = @n", { n: nome });
const preDo = (nome) => L.um("SELECT Situacao, Pendencias, MembroIdResultado FROM PreCadastros WHERE Nome = @n", { n: nome });

// Confere uma rodada: as respostas (nenhum erro) e o banco (uma ficha por nome, a do pré-cadastro aceito, matrículas todas diferentes).
async function conferir(rotulo, specs, rr) {
  const respostas = rr.map((x) => (x.ok ? `${x.status}:${x.sucesso}${x.situacao ? ":" + x.situacao : ""}${x.mensagem ? ":" + String(x.mensagem).slice(0, 50) : ""}` : `ERRO ${String(x.erro).slice(0, 70)}`));
  ok(rr.every((x) => x.ok && x.status === 200 && x.sucesso === true), `${rotulo}: todos os ${specs.length} pedidos respondem 200 com sucesso (nenhum erro)`, respostas);
  const matriculas = [];
  const problemas = [];
  for (const s of specs) {
    const fichas = await fichasDo(s.corpo.nome);
    if (fichas.length !== 1) problemas.push(`${s.corpo.nome}: ${fichas.length} ficha(s)`);
    fichas.forEach((f) => matriculas.push(Number(f.MembroId)));
    if (s.rota === "PreCadastros/index.js") {
      const p = await preDo(s.corpo.nome);
      if (!p || p.Situacao !== "ACEITO" || !fichas.length || Number(p.MembroIdResultado) !== Number(fichas[0].MembroId)) {
        problemas.push(`${s.corpo.nome}: pré-cadastro ${p ? p.Situacao : "?"} [${p ? p.Pendencias : "?"}] (${p ? p.MembroIdResultado : "?"})`);
      }
    }
  }
  ok(problemas.length === 0, `${rotulo}: cada pedido com a sua ficha (o lançamento da fila ACEITO, com a ficha dele)`, problemas);
  ok(new Set(matriculas).size === matriculas.length, `${rotulo}: nenhuma matrícula repetida`, matriculas);
  return matriculas;
}

async function bateria(modo) {
  // 1. o Cadastrar com a matrícula gerada
  for (let rodada = 0; rodada < 4; rodada++) {
    const specs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => cadastro(nomeDe(modo, "Cadastro", rodada, i)));
    await conferir(`[${modo}] 1. o Cadastrar, rodada ${rodada + 1} (8 ao mesmo tempo)`, specs, await disparar(specs));
  }
  // 2. a fila de cadastros (o aceite automático gera a matrícula)
  for (let rodada = 0; rodada < 2; rodada++) {
    const specs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => lancamento(nomeDe(modo, "Fila", rodada, i)));
    await conferir(`[${modo}] 2. a fila de cadastros, rodada ${rodada + 1} (8 ao mesmo tempo)`, specs, await disparar(specs));
  }
  // 3. os dois caminhos juntos
  const juntos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i % 2 ? lancamento(nomeDe(modo, "Juntos", 0, i)) : cadastro(nomeDe(modo, "Juntos", 0, i))));
  await conferir(`[${modo}] 3. o Cadastrar e a fila juntos (4 + 4 ao mesmo tempo)`, juntos, await disparar(juntos));
  // 4. as matrículas livres (liberadas ao juntar fichas) saem primeiro, cada uma uma vez só
  const maior = Number(await escalar("SELECT MAX(MembroId) FROM MembroReferencia"));
  const base = modo === "RCSI" ? 60 : 50;
  const livres = [ID(base), ID(base + 1), ID(base + 2)];
  await q("DELETE FROM MatriculasLivres");
  await q(`INSERT INTO MatriculasLivres (MembroId) VALUES (${livres.join("), (")})`);
  const seis = [0, 1, 2, 3, 4, 5].map((i) => cadastro(nomeDe(modo, "Livres", 0, i)));
  const usadas = await conferir(`[${modo}] 4. as matrículas livres (3 livres, 6 cadastros ao mesmo tempo)`, seis, await disparar(seis));
  const deLivre = usadas.filter((m) => livres.includes(m)).sort();
  const novas = usadas.filter((m) => !livres.includes(m));
  ok(deLivre.length === 3 && new Set(deLivre).size === 3 && novas.length === 3 && novas.every((m) => m > maior),
    `[${modo}] 4. as 3 livres foram usadas primeiro (uma vez cada) e as outras 3 vieram depois da maior`, { usadas, livres, maior });
  ok(Number(await escalar("SELECT COUNT(*) FROM MatriculasLivres")) === 0, `[${modo}] 4. as livres usadas saíram da lista`);
}

// um processo = uma conexão própria: espera o instante T0 e faz UMA chamada à rota real (o mesmo jeito das corridas do e2e-91 e do e2e-108)
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  await obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota(spec.rota, { metodo: "POST", token: tok[spec.quem](), binding: spec.binding || {}, corpo: spec.corpo || {} });
    const b = res.body || {};
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, sucesso: b.sucesso, situacao: b.situacao, mensagem: b.mensagem }) + "\n");
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message }) + "\n");
  }
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((s, i) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ n: i, t0, ...s })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}

async function principal() {
  console.log("== o cenário: a importação concluída (as matrículas novas liberadas), uma congregação, a Geral e a secretaria dela ==");
  await L.importacaoConcluida();
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Corrida E2E143'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  VA = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (@n, @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: CG, a: area }))[0].id;
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) VALUES
    (${ID(901)}, N'Geral Corrida Teste E2E143', N'ATIVO', N'CONGREGADO', ${VA}), (${ID(902)}, N'Secretaria Corrida Teste E2E143', N'ATIVO', N'CONGREGADO', ${VA})`);

  console.log("== o banco como o LocalDB vem (READ_COMMITTED_SNAPSHOT desligado) ==");
  ok(Number(await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 0, "o banco começa com READ_COMMITTED_SNAPSHOT desligado");
  await bateria("Comum");

  console.log("== o banco como o Azure SQL vem (READ_COMMITTED_SNAPSHOT ligado) ==");
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  try {
    ok(Number(await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "o banco está com READ_COMMITTED_SNAPSHOT ligado");
    await bateria("RCSI");
  } finally {
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT OFF WITH ROLLBACK IMMEDIATE");
  }
  fim("e2e-143 (vários cadastros novos no mesmo instante, sem erro de matrícula)");
}
if (process.argv[2] === "filho") filho();
else principal().catch((e) => {
  console.log("ERRO no roteiro:", e && e.stack ? e.stack : e);
  process.exitCode = 1;
  q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT OFF WITH ROLLBACK IMMEDIATE").catch(() => { }).finally(() => L.shimEncerrar());
});
