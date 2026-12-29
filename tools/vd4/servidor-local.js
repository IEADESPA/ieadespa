// servidor-local.js — o sistema inteiro neste computador, para a prova no navegador: a pasta app/ com a CSP de verdade e as rotas REAIS de api/ (pelo
// function.json de cada uma), sobre o SQL Server local (o mesmo equipamento de tools/e2e-localdb). Nada aqui toca a homologação nem a produção.
// Semeia pessoas de mentira, com a mesma senha (a de SENHA_PROVA):
//   5051001 e 5051004  da Geral, com uma chave de acesso feita NOUTRO aparelho (que aqui não existe);
//   5051002  do Conselho Fiscal da área, sem chave;       5051003  só membro.
// Uso (com a base restaurada e a trava do LocalDB): node -r ../e2e-localdb/shim-mssql.js servidor-local.js [porta 4280]
//   RAIZ=<outra cópia do repositório> serve outra versão (a de antes, para ver a prova falhar);
//   APP=<outra pasta app> cruza a tela de uma versão com o servidor da outra (os minutos da publicação).
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-da-prova-local-da-entrada-" + "x".repeat(24);
const fs = require("fs"), http = require("http"), path = require("path");
const RAIZ = path.resolve(process.env.RAIZ || path.join(__dirname, "..", ".."));
const API = path.join(RAIZ, "api"), APP = path.resolve(process.env.APP || path.join(RAIZ, "app"));
const PORTA = Number(process.argv[2]) || 4280;
const SENHA = process.env.SENHA_PROVA || "Jabuticabeira da prova local";
const { getPool, sql } = require(path.join(API, "shared/db.js"));

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon" };
const CABECALHOS = JSON.parse(fs.readFileSync(path.join(APP, "staticwebapp.config.json"), "utf8")).globalHeaders || {};

// as rotas de verdade: "chaves-acesso/{*acao}" vira uma expressão; a parte fixa mais longa ganha
const rotas = fs.readdirSync(API).filter((d) => fs.existsSync(path.join(API, d, "function.json"))).flatMap((d) => {
  const b = (JSON.parse(fs.readFileSync(path.join(API, d, "function.json"), "utf8")).bindings || []).find((x) => x.type === "httpTrigger");
  if (!b) return [];
  const nomes = [];
  const partes = (b.route || d).split("/").map((p) => {
    const m = /^\{(\*?)([^:?}]+)[^}]*?(\??)\}$/.exec(p);
    if (!m) return `/${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
    nomes.push(m[2]);
    return m[1] ? "(?:/(.*))?" : m[3] ? "(?:/([^/]+))?" : "/([^/]+)";
  });
  return [{ d, nomes, re: new RegExp(`^${partes.join("")}$`, "i"), metodos: (b.methods || []).map((x) => x.toUpperCase()), fixas: partes.filter((p) => !p.includes("(")).length }];
}).sort((a, b) => b.fixas - a.fixas);

async function api(req, res, url, corpo) {
  const caminho = decodeURIComponent(url.pathname.slice("/api".length));
  const rota = rotas.find((r) => r.metodos.includes(req.method) && r.re.test(caminho));
  if (!rota) { res.writeHead(404); res.end(); return; }
  const achado = rota.re.exec(caminho), bindingData = {};
  rota.nomes.forEach((n, i) => { if (achado[i + 1] !== undefined) bindingData[n] = achado[i + 1]; });
  const log = Object.assign(() => {}, { error: (...a) => console.error("[rota]", rota.d, ...a), warn() {}, info() {}, verbose() {} });
  const ctx = { bindingData, log };
  let body = corpo; try { body = JSON.parse(corpo); } catch { /* sem JSON, vai o texto */ }
  try { await require(path.join(API, rota.d, "index.js"))(ctx, { method: req.method, headers: { ...req.headers, "x-forwarded-for": "177.71.0.1" }, query: Object.fromEntries(url.searchParams), body: corpo ? body : undefined }); }
  catch (e) { console.error("[rota]", rota.d, e); ctx.res = { status: 500, body: { sucesso: false } }; }
  const r = ctx.res || {};
  const texto = typeof r.body === "string" || Buffer.isBuffer(r.body) ? r.body : JSON.stringify(r.body === undefined ? null : r.body);
  res.writeHead(r.status || 200, { "Content-Type": "application/json", ...(r.headers || {}) }); res.end(texto);
}

async function semear() {
  const pool = await getPool();
  const q = async (texto, p = {}) => { const r = pool.request(); for (const [k, v] of Object.entries(p)) r.input(k, v === null || typeof v === "string" ? sql.NVarChar : sql.Int, v); return (await r.query(texto)).recordset || []; };
  const { TERMOS } = require(path.join(API, "shared/termos.js"));
  const senhas = require(path.join(API, "shared/senhaPessoa.js"));
  const { congregacao, area } = (await q("SELECT TOP 1 CongregacaoId AS congregacao, AreaId AS area FROM Congregacoes WHERE Ativa = 1 AND AreaId IS NOT NULL"))[0];
  const papel = async (nome, nivel, permissoes) => { await q("IF NOT EXISTS (SELECT 1 FROM Papeis WHERE Nome = @n) INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes });
    return (await q("SELECT PapelId AS id FROM Papeis WHERE Nome = @n", { n: nome }))[0].id; };
  const geral = await papel("Secretaria Geral (prova local)", "GLOBAL", "pessoas,permissoes,relatorios,estrutura");
  const conselho = await papel("Conselho Fiscal da área (prova local)", "AREA", "conselho_fiscal");
  for (const [id, nome, papelId, tipo, escopo] of [[5051001, "Helena da Prova (Fictícia)", geral, "GLOBAL", null], [5051002, "Otávio da Prova (Fictício)", conselho, "AREA", area], [5051003, "Lívia da Prova (Fictícia)", null, null, null], [5051004, "Raquel da Prova (Fictícia)", geral, "GLOBAL", null]]) {
    await q("DELETE FROM ChavesAcesso WHERE MembroId = @m; DELETE FROM Notificacoes WHERE DestinatarioMembroId = @m; DELETE FROM Lideranca WHERE MembroId = @m; DELETE FROM AcessoTentativas WHERE MembroId = @m", { m: id });
    await q(`IF NOT EXISTS (SELECT 1 FROM MembroReferencia WHERE MembroId = @m) INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@m, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1980-05-10', '2010-03-07', 'F')`, { m: id, n: nome, c: congregacao });
    for (const [t, x] of Object.entries(TERMOS)) await q("IF NOT EXISTS (SELECT 1 FROM TermosAssinados WHERE MembroId = @m AND TipoTermo = @t) INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, @t, @v)", { m: id, t, v: x.versao });
    if (papelId) await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, @t, @e, NULL)", { m: id, p: papelId, t: tipo, e: escopo });
    await senhas.gravarSenha(pool, id, SENHA);
  }
  for (const m of [5051001, 5051004]) await q("INSERT INTO ChavesAcesso (MembroId, CredencialId, ChavePublica, Transportes, Apelido, DispositivoInfo) VALUES (@m, @c, N'Y2hhdmUtZGUtbWVudGlyYQ', N'internal,hybrid', N'Celular de casa', N'Prova local')",
    { m, c: Buffer.from(`chave-de-mentira-${m}`).toString("base64url") });
}

semear().then(() => http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORTA}`);
  if (url.pathname.startsWith("/api/")) { const p = []; req.on("data", (c) => p.push(c)); req.on("end", () => api(req, res, url, Buffer.concat(p).toString("utf8"))); return; }
  const arq = path.join(APP, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
  if (!arq.startsWith(APP + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { ...CABECALHOS, "Content-Type": TIPOS[path.extname(arq)] || "application/octet-stream", "Cache-Control": "no-store" }); fs.createReadStream(arq).pipe(res);
}).listen(PORTA, "127.0.0.1", () => console.log(`no ar: http://localhost:${PORTA} (${RAIZ})`))).catch((e) => { console.error(e); process.exit(1); });
