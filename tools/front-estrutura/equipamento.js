// equipamento.js — o equipamento das provas da Estrutura no celular (#163): abre a casca de app/ e o build de verdade de app/svelte no Edge sem
// tela (sempre com --disable-gpu), com a CSP final, como local, área ou Geral, na largura pedida; as rotas da Estrutura respondem com dados de
// mentira (dados-celular.js e dados-telas.js) e cada pedido fica gravado; o resto da casca usa a API simulada do equipamento da CSP (tools/csp-e2e).
// Usado por prova-celular.js (a 1ª passada, 15/12/2026) e prova-telas.js (a 2ª, 17/12/2026).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const { instrumento } = require(path.join(EQUIP, "instrumento.js"));
const modelo = require(path.join(EQUIP, "modelo-respostas.json"));
const dados = require("./dados-celular.js");
const RAIZ = process.env.APP ? path.resolve(process.env.APP) : path.join(__dirname, "..", "..", "app");   // APP=<outra pasta app> prova outra versão
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 400)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};

// as sessões de mentira de cada nível (o nível de verdade vem do GET estrutura/inicio)
const sessao = (nome, nivel, geral) => ({ authToken: `tok-${nivel}-simulado`, authNome: nome, authPermissoes: JSON.stringify(geral ? modelo.permissoes : ["pessoas", "estrutura"]),
  authMatricula: "700101", authNivel: nivel, authGeral: geral ? "1" : "0", authPermissoesGerais: "[]" });
const PERFIS = { local: sessao("Abel Teste Local", "CONGREGACAO", false), area: sessao("Davi Teste Área", "AREA", false), geral: sessao("João Teste Geral", "GLOBAL", true) };

let nav, srv;
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** abre a casca como `nivel` (local, area, geral), na `largura` px, e entra na Estrutura (o painel). `extra` vai para o estado dos dados de mentira
 *  (ex.: { presidente: true }); `responder` troca as respostas (o padrão é o de dados-celular.js); `permissoes` troca as da sessão; `pelosCartoes`
 *  para no Início, sem entrar na Estrutura (a prova entra pelo cartão, como quem usa). */
async function abrir(nivel, largura, { extra = {}, responder = dados.responder, permissoes = null, pelosCartoes = false } = {}) {
  const estado = Object.assign(dados.novoEstado(nivel), extra);
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: largura, height: largura < 700 ? 800 : 860, isMobile: largura < 700, hasTouch: largura < 700 });
  const erros = [];
  page.on("pageerror", (e) => erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text()); });
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    let corpo = null;
    try { corpo = req.postData() ? JSON.parse(req.postData()) : null; } catch (_) { corpo = req.postData(); }
    const r = u.pathname.startsWith("/api/") ? responder(estado, req.method(), u, corpo) : null;
    if (!r) { req.continue(); return; }
    req.respond({ status: r.status || 200, contentType: "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: JSON.stringify(r.corpo) });
  });
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((x) => {
    try { localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1"); } catch (e) { }
    if (!sessionStorage.getItem("__p")) { for (const k in x) if (x[k]) sessionStorage.setItem(k, x[k]); sessionStorage.setItem("__p", "1"); }
  }, permissoes ? { ...PERFIS[nivel], authPermissoes: JSON.stringify(permissoes) } : PERFIS[nivel]);
  await page.goto(srv.url + "/index.html", { waitUntil: "load" });
  await calmo(page);
  if (pelosCartoes) return { page, ctx, erros, estado, nivel, largura };
  await page.evaluate(() => entrarModulo("territorio"));
  await page.waitForSelector(".sv.estrutura .painel", { timeout: 15000 }).catch(() => null);
  await calmo(page);
  return { page, ctx, erros, estado, nivel, largura };
}
const limpo = (t) => (t || "").replace(/\s+/g, " ").trim();
// o elemento visível (seletor) cujo texto começa com `comeco` ("~" no começo = contém)
const achar = (page, seletor, comeco) => page.evaluate((sel, c) => {
  const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim();
  const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null && (c.startsWith("~") ? t(x).includes(c.slice(1)) : t(x).startsWith(c)));
  return el ? { texto: t(el), href: el.getAttribute("href"), marcado: el.getAttribute("aria-checked"), apertado: el.getAttribute("aria-pressed"), desligado: !!el.disabled } : null;
}, seletor, comeco);
const visivel = async (page, seletor, comeco) => !!(await achar(page, seletor, comeco));
async function clicar(page, seletor, comeco) {
  const achou = await page.evaluate((sel, c) => {
    const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim();
    const b = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null && (c.startsWith("~") ? t(x).includes(c.slice(1)) : t(x).startsWith(c)));
    if (b) b.click();
    return !!b;
  }, seletor, comeco);
  await calmo(page);
  await pausa(150);
  await calmo(page);
  return achou;
}
// os itens do menu da Estrutura (na gaveta do celular): o clique de verdade do item, como quem usa; o grupo fechado abre antes
const GRUPO = { "Painel da estrutura": "Painel", "Ficha da congregação": "Igrejas", "Ficha da área": "Igrejas", "Cultos e pontos": "Igrejas", "Mapa": "Igrejas",
  "Diretoria e cargos": "Diretoria", "Acessos dos cargos": "Diretoria", "Termos de posse": "Diretoria", "Termos para assinar": "Diretoria",
  "Agenda padrão": "Só a Geral", "Modelos do termo": "Só a Geral", "Perfis de acesso": "Só a Geral", "Bairros da cidade": "Só a Geral", "Áreas e números": "Só a Geral" };
const menu = (page, item) => page.evaluate((i, g) => {
  const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim();
  const acha = () => [...document.querySelectorAll("#estruturaMenuRaiz button.item")].find((x) => t(x).startsWith(i));
  if (!acha()) { const cab = [...document.querySelectorAll("#estruturaMenuRaiz button.cab")].find((x) => t(x).startsWith(g)); if (cab) cab.click(); }
  return new Promise((r) => setTimeout(() => { const b = acha(); if (b) b.click(); r(!!b); }, 50));
}, item, GRUPO[item] || "").then(async (r) => { await calmo(page); await pausa(150); await calmo(page); return r; });
const textoTela = (page) => page.evaluate(() => (document.querySelector(".sv.estrutura") || document.body).innerText);
const semRolagemLado = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const pediu = (estado, caminho, metodo) => estado.pedidos.some((p) => p.caminho === caminho && (!metodo || p.metodo === metodo));
async function foto(s, nome) { if (FOTOS && (s.largura === 360 || s.largura === 412 || s.largura > 700)) await s.page.screenshot({ path: path.join(FOTOS, `${nome}-${s.largura}.png`), fullPage: false }); }
const rolarPara = (page, seletor, comeco) => page.evaluate((sel, c) => {
  const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null && (x.textContent || "").replace(/\s+/g, " ").trim().startsWith(c));
  if (el) el.scrollIntoView({ block: "center" });
}, seletor, comeco);
// o medidor de corte (o mesmo do Financeiro, tools/front-financeiro/cortes.js, dentro da tela da Estrutura): o que passa da borda da tela e o texto
// que some em reticências, fora das fileiras que rolam de lado de propósito
const cortes = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth, achados = [];
  const rola = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; } return false; };
  for (const el of document.querySelectorAll(".sv.estrutura *")) {
    if (!el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) continue;   // o que está escondido de propósito (o select por cima do "Vendo:", o texto só para o leitor de tela)
    if ((r.right > w + 1 || r.left < -1) && !rola(el)) achados.push(`fora da tela: ${el.tagName} ${el.textContent.trim().slice(0, 30)}`);
    if (getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) achados.push(`reticências: ${el.textContent.trim().slice(0, 40)}`);
  }
  return achados.slice(0, 6);
});
/** fecha a página: nenhuma rolagem para o lado, nada cortado (no celular) e nenhum erro de script */
async function fim(s, rotulo, { medirCortes = false } = {}) {
  ok(await semRolagemLado(s.page), `${rotulo}: nenhuma rolagem para o lado`);
  if (medirCortes && s.largura < 700) { const c = await cortes(s.page); ok(!c.length, `${rotulo}: nada cortado`, c); }
  ok(!s.erros.length, `${rotulo}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

/** roda as provas: `notebook` (uma função, a 1280 px) e `provas` ({ nome: [função(largura)] }) a 360, 390 e 412 px. SO=<nomes> roda só essas. */
async function rodar(titulo, provas, notebook) {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-estrutura-cel-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1",
      ...(process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage"] : [])]   // no CI (#305), como em tools/csp-e2e/cobertor.js
  });
  const so = process.env.SO ? process.env.SO.split(",") : null;
  try {
    if (notebook && (!so || so.includes("notebook"))) { console.log("notebook (1280 px)"); try { await notebook(); } catch (e) { falhas++; total++; console.log(`  ✗ notebook: ERRO no roteiro: ${e && e.message}`); } }
    for (const largura of [360, 390, 412]) {
      for (const [nome, fs_] of Object.entries(provas)) {
        if (so && !so.includes(nome)) continue;
        for (const f of fs_) {
          console.log(`${f.name} (${largura} px)`);
          try { await f(largura); } catch (e) { falhas++; total++; console.log(`  ✗ ${f.name} ${largura}: ERRO no roteiro: ${e && e.message}`); }
        }
      }
    }
  } finally {
    await nav.close();
    await srv.fechar();
  }
  console.log(`\n${titulo}: ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
}

module.exports = { ok, abrir, limpo, achar, visivel, clicar, menu, textoTela, semRolagemLado, pediu, foto, rolarPara, cortes, fim, rodar, pausa, calmo, FOTOS };
