// e2e-500e-codigo-por-email.js — o teto dos códigos de acesso por e-mail (28/12/2026), pelas rotas de verdade contra o SQL Server:
//   1. no máximo 10 por minuto e 50 por hora ao todo, 30 por conexão, e os números mudam em Catálogos → Prazos;
//   2. a resposta do pedido é a mesma, no mesmo tempo, para quem existe e quem não existe, com folga e no teto;
//   3. o e-mail que o serviço recusa não conta contra a pessoa, e o código anterior dela segue valendo;
//   4. corridas de verdade (um processo por pedido), com o READ_COMMITTED_SNAPSHOT ligado, como o Azure SQL: nunca passa do teto.
// Monta o próprio cenário; nenhum e-mail sai. Base cenario-prod: `BASE=cenario-prod bash rodar.sh roteiro e2e-500e-codigo-por-email.js`.
delete process.env.ACS_CONNECTION_STRING;   // os processos das corridas usam o módulo de e-mail de verdade: sem a conexão, ele não manda nada
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, escalar, path, API, GERAL } = L;
const { chamarRota } = require("./lib-afm");
let correio = "aceita";
const emails = [];
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: {
  enviarEmailNotificacao: async (m) => { if (correio === "recusa") return false; emails.push(m); return true; }, enviarEmailComunicado: async () => ({ ok: false }) } };

const BASE_ID = 5090000, PESSOAS = 120;
let seq = 0;
const outraRede = () => ({ "x-forwarded-for": `177.90.${(seq >> 8) & 255}.${seq++ & 255}:1, 40.70.146.136:2` });
const pedir = (matricula, headers = outraRede()) => chamarRota("SolicitarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula }, headers });
const envelhecer = (minutos) => q("UPDATE CodigosAcessoMembro SET CriadoEm = DATEADD(MINUTE, -@m, CriadoEm), ExpiraEm = DATEADD(MINUTE, -@m, ExpiraEm)", { m: minutos });
const naHora = () => escalar("SELECT COUNT(*) FROM CodigosAcessoMembro WHERE CriadoEm >= DATEADD(HOUR, -1, SYSUTCDATETIME()) AND ExpiraEm > CriadoEm");
const limpar = () => q("DELETE FROM CodigosAcessoMembro");
const id = (n) => BASE_ID + n;
const res = (r) => `${r.status} ${JSON.stringify(r.body)}`;

(async () => {
  const cong = await escalar("SELECT TOP 1 CongregacaoId FROM Congregacoes WHERE Ativa = 1");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Email, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
    SELECT @b + n, CONCAT(N'Pessoa ', n, N' E2E500E'), CONCAT(N'pessoa', n, N'@e2e500e.invalid'), N'ATIVO', N'EM_COMUNHAO', @c, 'M', '1980-01-01', '2015-03-01'
    FROM (SELECT TOP (@t) ROW_NUMBER() OVER (ORDER BY (SELECT 1)) AS n FROM sys.all_objects) x`, { b: BASE_ID, c: cong, t: PESSOAS });
  await limpar();

  console.log("== 1. o teto geral, a conexão e o Catálogo ==");
  const primeiros = []; for (let n = 1; n <= 12; n++) primeiros.push(await pedir(id(n)));
  ok(emails.length === 10 && (await naHora()) === 10, "12 pedidos no mesmo minuto: 10 códigos saem", emails.length);
  ok(primeiros.slice(0, 10).every((r) => /chega em poucos minutos/.test(r.body.mensagem)) && /Muita gente/.test(primeiros[11].body.mensagem), "a frase de cada um", primeiros.map(res)[11]);
  await envelhecer(2);
  await pedir(id(11));
  ok(emails.length === 11, "quem ficou de fora pede de novo no minuto seguinte e recebe");
  for (let n = 13; n <= 100; n++) { if (n % 8 === 0) await envelhecer(1); await pedir(id(n)); }
  ok(emails.length === 50 && (await naHora()) === 50, "na hora, 50 ao todo", emails.length);
  await envelhecer(61);
  const wifi = { "x-forwarded-for": "177.91.0.1:1, 40.70.146.136:2" };
  emails.length = 0;
  for (let n = 1; n <= 45; n++) { if (n % 8 === 0) await envelhecer(1); await pedir(id(n), wifi); }
  ok(emails.length === 30, "uma conexão só: 30 na hora", emails.length);
  await envelhecer(1); await pedir(id(101));
  ok(emails.length === 31, "outra conexão segue recebendo");
  await limpar(); emails.length = 0;
  for (const [sigla, dias] of [["CODIGO_ACESSO_EMAILS_POR_MINUTO", 3], ["CODIGO_ACESSO_EMAILS_POR_HORA", 5]]) {
    const r = await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: GERAL(1, ["pessoas"]), binding: { catalogo: "prazos" }, corpo: { sigla, nome: `Acesso, códigos por e-mail (${sigla})`, dias } });
    ok(r.status >= 200 && r.status < 300, `a Geral cria ${sigla} em Catálogos → Prazos`, res(r));
  }
  for (let n = 1; n <= 5; n++) await pedir(id(n));
  const noMinuto = emails.length; await envelhecer(1);
  for (let n = 11; n <= 15; n++) await pedir(id(n));
  ok(noMinuto === 3 && emails.length === 5, "o número novo vale na hora, sem publicar", [noMinuto, emails.length]);

  console.log("== 2. a mesma resposta, no mesmo tempo ==");
  process.env.PEDIR_CODIGO_MS = "400";
  const mediana = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  for (const [quando, porHora] of [["no teto", 5], ["com folga", 3000]]) {
    await q("UPDATE Prazos SET Dias = @d WHERE Sigla LIKE 'CODIGO[_]ACESSO[_]%'", { d: porHora });
    const t = { existe: [], nao: [] }, corpos = new Set();
    // a ordem gira (o temporizador do Windows anda de 15 em 15 ms): nenhum caso vem sempre depois do mesmo
    for (let k = 0; k < 40; k++) for (const caso of k % 2 ? ["existe", "nao"] : ["nao", "existe"]) {
      const m = caso === "existe" ? id(60 + k) : BASE_ID + 900 + k, inicio = performance.now(), r = await pedir(m); t[caso].push(performance.now() - inicio); corpos.add(res(r));
    }
    const [a, b] = [mediana(t.existe), mediana(t.nao)];
    ok(corpos.size === 1, `${quando}: uma resposta só`, [...corpos]);
    ok(a >= 400 && b >= 400 && Math.abs(a - b) < 15, `${quando}: o mesmo tempo (${a.toFixed(0)} e ${b.toFixed(0)} ms)`, [a, b]);
    console.log(`  ${quando}: medianas ${a.toFixed(1)} ms (existe) e ${b.toFixed(1)} ms (não existe)`);
  }
  process.env.PEDIR_CODIGO_MS = "0";
  await q("DELETE FROM Prazos WHERE Sigla LIKE 'CODIGO[_]ACESSO[_]%'");

  console.log("== 3. o e-mail que o serviço recusa ==");
  await limpar(); emails.length = 0;
  await pedir(id(70)); await envelhecer(2);
  const codigo = /\b\d{6}\b/.exec(emails[0].titulo)[0];
  correio = "recusa";
  const recusado = await pedir(id(70));
  ok(!/enviado/.test(recusado.body.mensagem), "a frase não diz que foi enviado", res(recusado));
  for (let k = 0; k < 6; k++) await pedir(id(70));
  correio = "aceita";
  const antigo = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: id(70), codigo }, headers: outraRede() });
  ok(antigo.body.sucesso === true && antigo.body.criarSenha === "ESQUECI", "o código que já estava na caixa dela segue valendo", res(antigo));
  await pedir(id(70));
  ok(emails.length === 2, "7 recusas seguidas não gastam o pedido dela: o seguinte sai na hora", emails.length);
  const novo = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: id(70), codigo: /\b\d{6}\b/.exec(emails[1].titulo)[0] }, headers: outraRede() });
  ok(novo.body.sucesso === true && !novo.body.token, "o código novo abre \"crie a sua senha\"", res(novo));

  console.log("== 4. corridas (um processo por pedido) ==");
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const disparar = (specs) => { const t0 = Date.now() + 9000; return Promise.all(specs.map((spec) => new Promise((pronto) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let s = ""; p.stdout.on("data", (d) => { s += d; }); p.on("close", () => { const l = s.split("@@RESULTADO@@")[1]; pronto(l ? JSON.parse(l) : { status: 0, erro: s.slice(-200) }); });
  }))); };
  for (let volta = 1; volta <= 3; volta++) {
    await limpar();
    const r = await disparar(Array.from({ length: 8 }, (_, k) => ({ funcao: { modulo: "codigoAcesso", nome: "registrarCodigo", args: [id(80 + k), "123456", { porHora: 50, porMinuto: 3 }] } })));
    const gravados = await escalar("SELECT COUNT(*) FROM CodigosAcessoMembro");
    ok(r.every((x) => x.status === 200) && gravados === 3 && r.filter((x) => x.resultado).length === 3, `volta ${volta}: 8 ao mesmo tempo, teto de 3: ficam 3`, { gravados, r });
  }
  await limpar();
  await q("DELETE FROM MembroReferencia WHERE MembroId BETWEEN @a AND @b AND NOT EXISTS (SELECT 1 FROM AcessoTentativas t WHERE t.MembroId = MembroReferencia.MembroId)", { a: BASE_ID, b: BASE_ID + PESSOAS });
  fim("e2e-500e código por e-mail");
})().catch((e) => { console.error(e); L.shimEncerrar(); process.exit(1); });
