// equipamento.js — o equipamento das provas dos Departamentos (#194): abre a casca de app/ e o build de verdade de app/svelte no Edge sem tela (sempre com
// --disable-gpu), com a CSP final, como cada pessoa de mentira (servidor-de-mentira.js › PERFIS), na largura e NO DIA pedidos: os relatórios só começam em
// janeiro de 2027, então o relógio da página é adiantado. O resto da casca usa a API simulada do equipamento da CSP (tools/csp-e2e).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const { instrumento } = require(path.join(EQUIP, "instrumento.js"));
const modelo = require(path.join(EQUIP, "modelo-respostas.json"));
const mentira = require("./servidor-de-mentira.js");
const RAIZ = process.env.APP ? path.resolve(process.env.APP) : path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0, nav, srv;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 500)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);

const NIVEIS = { LOCAL: ["CONGREGACAO", false], AREA: ["AREA", false], GERAL: ["DEPARTAMENTO", true], SECRETARIA: ["GLOBAL", true] };
function sessao(perfil) {
  const p = mentira.PERFIS[perfil], [nivel, geral] = NIVEIS[p.cargo];
  return { authToken: `tok-${perfil}-simulado`, authNome: p.nome, authPermissoes: JSON.stringify(perfil === "joao" ? modelo.permissoes : ["relatorios_departamentais"]), authMatricula: "700194", authNivel: nivel, authGeral: geral ? "1" : "0", authPermissoesGerais: JSON.stringify(perfil === "joao" ? modelo.permissoes : []) };
}

/** abre o módulo como `perfil`, com o estado já montado (`e.hoje` é o dia da página) */
async function abrir(e, largura, { responder = mentira.responder, modulo = "departamentos" } = {}) {
  const ctx = await nav.createBrowserContext(), page = await ctx.newPage();
  await page.setViewport({ width: largura, height: largura < 700 ? 800 : 860, isMobile: largura < 700, hasTouch: largura < 700 });
  const erros = [];
  page.on("pageerror", (x) => erros.push(String(x.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text()); });
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    let corpo = null;
    try { corpo = req.postData() ? JSON.parse(req.postData()) : null; } catch (_) { corpo = req.postData(); }
    const r = u.pathname.startsWith("/api/") ? responder(e, req.method(), u, corpo) : null;
    if (!r) { req.continue(); return; }
    req.respond({ status: r.status || 200, contentType: "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: JSON.stringify(r.corpo) });
  });
  await page.evaluateOnNewDocument(instrumento, { modelo });
  // depois do instrumento, que prende o relógio em 04/10/2026: aqui ele fica preso no dia pedido
  await page.evaluateOnNewDocument((alvo) => {
    const D = Date, salto = new D(alvo).getTime() - D.now();
    globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + salto); } static now() { return D.now() + salto; } };
    window.__printou = 0; window.print = () => { window.__printou++; window.__impresso = document.body.lastElementChild.innerText; setTimeout(() => window.dispatchEvent(new Event("afterprint")), 20); };
  }, `${e.hoje}T14:00:00-03:00`);
  await page.evaluateOnNewDocument((x) => {
    try { localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1"); } catch (_) { }
    if (!sessionStorage.getItem("__p")) { for (const k in x) if (x[k]) sessionStorage.setItem(k, x[k]); sessionStorage.setItem("__p", "1"); }
  }, sessao(e.perfil));
  await page.goto(srv.url + "/index.html", { waitUntil: "load" });
  await calmo(page);
  await page.evaluate((m) => entrarModulo(m), modulo);
  await page.waitForSelector(`.sv.${modulo} .tela`, { timeout: 15000 }).catch(() => null);
  await calmo(page);
  return { page, ctx, erros, e, modulo, raiz: `.sv.${modulo}`, largura, celular: largura < 700 };
}
const limpo = (t) => (t || "").replace(/\s+/g, " ").trim();
const RAIZ_TELA = ".sv.departamentos";
const texto = (s, seletor = s.raiz) => s.page.evaluate((q) => [...document.querySelectorAll(q)].filter((x) => x.offsetParent !== null || x.tagName === "DIALOG").map((x) => x.innerText).join("\n").replace(/ /g, " ").replace(/\s+/g, " "), seletor);
/** o elemento visível cujo texto (ou nome falado) começa com `comeco` ("~": contém) */
const ACHAR = `(sel, c) => { const t = (x) => ((x.getAttribute("aria-label") || "") + "\\n" + (x.textContent || "")).replace(/[ \\t]+/g, " "); const bate = (x) => t(x).split("\\n").some((y) => (c.startsWith("~") ? y.includes(c.slice(1)) : y.trim().startsWith(c))) || (x.textContent || "").replace(/\\s+/g, " ").trim().startsWith(c);
  return [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null && bate(x)) || null; }`;
const achar = (s, seletor, comeco) => s.page.evaluate(`(() => { const el = (${ACHAR})(${JSON.stringify(seletor)}, ${JSON.stringify(comeco)}); return el ? { texto: (el.textContent || "").replace(/\\s+/g, " ").trim(), desligado: !!el.disabled, marcado: el.getAttribute("aria-checked"), valor: el.value } : null; })()`);
async function clicar(s, comeco, seletor = `${s.raiz} button`) {
  const achou = await s.page.evaluate(`(() => { const b = (${ACHAR})(${JSON.stringify(seletor)}, ${JSON.stringify(comeco)}); if (b && !b.disabled) b.click(); return !!b && !b.disabled; })()`);
  await calmo(s.page); await pausa(120); await calmo(s.page);
  return achou;
}
/** escreve num campo pelo rótulo, como quem digita */
async function escrever(s, rotulo, valor, raiz = s.raiz) {
  const h = await s.page.evaluateHandle((r, c) => {
    const dentro = [...document.querySelectorAll(r)];
    for (const d of dentro) for (const l of d.querySelectorAll("label")) if (l.offsetParent !== null && l.textContent.trim().startsWith(c)) return document.getElementById(l.getAttribute("for"));
    for (const d of dentro) for (const i of d.querySelectorAll("input,textarea")) if (i.offsetParent !== null && (i.getAttribute("aria-label") || "").startsWith(c)) return i;
    return null;
  }, raiz, rotulo);
  const el = h.asElement();
  if (!el) return false;
  await el.evaluate((x) => { x.scrollIntoView({ block: "center" }); x.focus(); });
  await pausa(30);
  await el.evaluate((x) => x.select());
  await s.page.keyboard.type(valor);
  return true;
}
async function menu(s, item) {
  const r = await s.page.evaluate((i, raiz) => {
    const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim(), itens = () => [...document.querySelectorAll(`${raiz} button.item`)];
    if (!itens().some((x) => t(x).startsWith(i))) for (const c of document.querySelectorAll(`${raiz} button.cab`)) { c.click(); if (itens().some((x) => t(x).startsWith(i))) break; }
    return new Promise((ok) => setTimeout(() => { const b = itens().find((x) => t(x).startsWith(i)); if (b) b.click(); ok(!!b); }, 60));
  }, item, `#${s.modulo}MenuRaiz`);
  await calmo(s.page); await pausa(120); await calmo(s.page);
  return r;
}
async function foto(s, nome, inteira = false) {
  if (!FOTOS || (![360, 390].includes(s.largura) && s.largura < 700)) return;
  if (inteira) { const h = await s.page.evaluate(() => { const c = document.querySelector(".conteudo"); return c ? c.scrollHeight - c.clientHeight : 0; }); if (h > 0) { const v = s.page.viewport(); await s.page.setViewport({ ...v, height: v.height + h + 10 }); await pausa(150); await s.page.screenshot({ path: path.join(FOTOS, `${nome}-${s.largura}.png`) }); await s.page.setViewport(v); await pausa(60); return; } }
  await s.page.screenshot({ path: path.join(FOTOS, `${nome}-${s.largura}.png`) });
}
const cortes = (s) => s.page.evaluate((raiz) => {
  const w = document.documentElement.clientWidth, achados = [];
  const rola = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const el of document.querySelectorAll(`${raiz} *`)) {
    if (!el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) continue;
    if ((r.right > w + 1 || r.left < -1) && !rola(el)) achados.push(`fora da tela: ${el.tagName} ${el.textContent.trim().slice(0, 30)}`);
    if (getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) achados.push(`reticências: ${el.textContent.trim().slice(0, 40)}`);
    // dois textos lado a lado que se atropelam: o filho direto de texto maior que a caixa dele
    if (!el.children.length && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow === "visible" && getComputedStyle(el).display !== "inline" && !(el instanceof SVGElement)) achados.push(`passa da caixa: ${el.textContent.trim().slice(0, 40)}`);
  }
  return achados.slice(0, 6);
}, s.raiz);
/** em cada passo: nada cortado nem para fora, e nenhum código interno à vista */
async function limpa(s, rotulo) {
  ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${rotulo}: nenhuma rolagem para o lado`);
  const c = await cortes(s); ok(!c.length, `${rotulo}: nada cortado`, c);
  // o número que não cabe na caixa some pela metade ("10" vira "1C"), sem a página transbordar
  const caixas = await s.page.evaluate((r) => [...document.querySelectorAll(`${r} input:not([type=radio],[type=checkbox],[type=file])`)].filter((i) => i.offsetParent && i.value && i.scrollWidth > i.clientWidth + 1).map((i) => `${i.value} (${i.scrollWidth} em ${i.clientWidth})`), s.raiz);
  ok(!caixas.length, `${rotulo}: o que se digita cabe na caixa`, caixas);
  const t = await texto(s);
  ok(!/\b(undefined|null|NaN|NA_AREA|NA_GERAL|NAO_BATE|EM_PARECER|RASCUNHO)\b|Minist[ée]rio/.test(t), `${rotulo}: nenhum código interno na tela`, t.match(/.{20}\b(undefined|null|NaN|NA_\w+|NAO_BATE|RASCUNHO)\b.{10}|.{20}Minist[ée]rio/));
}
async function fim(s, rotulo) { await limpa(s, rotulo); ok(!s.erros.length, `${rotulo}: nenhum erro de script`, s.erros); await s.ctx.close(); }

/** roda as provas em 1280 (notebook) e em 360, 390 e 412 px. SO=<nomes>: só essas; LARGURAS=1280,390 */
async function rodar(titulo, provas) {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({ executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-deptos-")), args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"] });
  const so = process.env.SO ? process.env.SO.split(",") : null;
  try {
    for (const largura of (process.env.LARGURAS || "1280,360,390,412").split(",").map(Number)) for (const [nome, f] of Object.entries(provas)) {
      if (so && !so.includes(nome)) continue;
      console.log(`${nome} (${largura} px)`);
      try { await f(largura); } catch (e) { falhas++; total++; console.log(`  ✗ ${nome} ${largura}: ERRO no roteiro: ${e && e.message}`); }
    }
  } finally { await nav.close(); await srv.fechar(); }
  console.log(`\n${titulo}: ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
}

module.exports = { ok, abrir, limpo, achar, clicar, escrever, menu, texto, foto, limpa, fim, rodar, pausa, calmo, RAIZ_TELA };
