// e2e-500d-tempo-da-entrada.js — a issue #213 (22/12/2026), contra o SQL Server de verdade: o tempo da recusa em auth/entrar não conta se a matrícula existe.
// Mede, uma de cada vez e intercaladas, TENTATIVAS (100) recusas de cada caso: a matrícula que não existe, a que existe com a senha errada, a que existe sem
// senha e a pessoa bloqueada. Prova:
//   1. com o tempo mínimo da recusa (aqui 300 ms, para caber em cerca de 2 minutos; no sistema, 1 s), as medianas ficam a menos de 2 ms umas das outras;
//   2. o controle, sem o tempo mínimo: a que existe com a senha errada demora mais (o defeito aparece, então a medida presta).
// Base cenario-500: `BASE=cenario-500 bash rodar.sh roteiro e2e-500d-tempo-da-entrada.js`. SO_CONTROLE=1 mede só sem o tempo mínimo.
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
const { chamarRota } = require("./lib-afm");

const BASE_ID = 5080000;
const TENTATIVAS = 100;
const MINIMO = 300;
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.76.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });
const mediana = (l) => { const o = [...l].sort((a, b) => a - b); return (o[(o.length - 1) >> 1] + o[o.length >> 1]) / 2; };

async function principal() {
  const senhaPessoa = require(L.path.join(L.API, "shared/senhaPessoa.js"));
  const pool = await obterPool();
  const cong = await escalar("SELECT TOP 1 CongregacaoId FROM Congregacoes WHERE Ativa = 1");
  const pessoa = async (n, rotulo, comSenha) => {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, 'M', '1980-01-01', '2015-03-01')`, { id: BASE_ID + n, n: `Pessoa ${rotulo} E2E500D`, c: cong });
    if (comSenha) await senhaPessoa.gravarSenha(pool, BASE_ID + n, "Açaizeiro na beira do rio");
    return BASE_ID + n;
  };
  const errada = await pessoa(1, "com senha", true);
  const semSenha = await pessoa(2, "sem senha", false);
  const bloqueada = await pessoa(3, "bloqueada", true);
  await q("INSERT INTO AcessoTentativas (MembroId, Canal, Falhas, UltimaFalhaEm, BloqueadoAte) VALUES (@m, N'SENHA', 5, SYSUTCDATETIME(), DATEADD(DAY, 1, SYSUTCDATETIME()))", { m: bloqueada });
  const casos = [["não existe", BASE_ID + 999], ["senha errada", errada], ["sem senha", semSenha], ["bloqueada", bloqueada]];

  const medir = async (minimo) => {
    process.env.ENTRAR_FALHA_MIN_MS = String(minimo);
    const tempos = Object.fromEntries(casos.map(([c]) => [c, []]));
    const respostas = new Set();
    for (let i = -3; i < TENTATIVAS; i++) {
      for (let k = 0; k < casos.length; k++) {
        const [caso, m] = casos[(k + i + 3) % casos.length];               // a ordem gira: nenhum caso vem sempre depois do mesmo
        await q("UPDATE AcessoTentativas SET Falhas = 0, UltimaFalhaEm = NULL WHERE MembroId = @m", { m: errada });   // sem isto, a 5ª bloqueia
        const t = performance.now();
        const r = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: m, senha: "Senha errada de propósito 1" }, headers: ip() });
        const ms = performance.now() - t;
        respostas.add(JSON.stringify({ s: r.status, b: r.body }));
        if (i >= 0) tempos[caso].push(ms);                                    // as 3 primeiras aquecem
      }
    }
    const m = Object.fromEntries(casos.map(([c]) => [c, mediana(tempos[c])]));
    console.log(`  mínimo ${minimo} ms, ${TENTATIVAS} de cada — medianas: ${casos.map(([c]) => `${c} ${m[c].toFixed(2)} ms`).join(" | ")}`);
    return { m, respostas };
  };

  const semMinimo = await medir(0);
  ok(semMinimo.m["senha errada"] - semMinimo.m["não existe"] > 2, "o controle: sem o tempo mínimo, a matrícula que existe demora mais que a que não existe", semMinimo.m);
  if (process.env.SO_CONTROLE) return;
  const com = await medir(MINIMO);
  for (const [caso] of casos.slice(1)) {
    const d = Math.abs(com.m[caso] - com.m["não existe"]);
    ok(d < 2, `com o tempo mínimo: "${caso}" × "não existe", a diferença das medianas fica abaixo de 2 ms`, `${d.toFixed(2)} ms`);
  }
  ok(com.respostas.size === 1 && semMinimo.respostas.size === 1, "a resposta é uma só, em todos os casos", [...com.respostas]);
}

principal().then(() => fim("e2e-500d (#213: o tempo da recusa não conta quem existe)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
