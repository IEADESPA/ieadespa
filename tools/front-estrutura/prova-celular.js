// prova-celular.js — issue #163 (regra dele de 11/12/2026: o notebook é o padrão; toda função do notebook chega ao celular, adaptada). Abre a casca
// de app/ e o build de verdade de app/svelte no Edge sem tela (sempre com --disable-gpu), com a CSP final, no celular de 360, 390 e 412 px, e prova cada
// CAMINHO NOVO da Estrutura: a ficha da congregação (a aba Histórico, o "Vendo:" da área e da Geral, o "Ver no site"), o endereço ("Quem mudou o
// endereço"), o painel (todos os números; o "o que fazer" do cargo vago chega ao "O 2º passa a 1º") e a agenda padrão (todas as mudanças do rascunho).
// No notebook (1280 px), o que já existia continua, e o título "As pessoas" da ficha fica numa linha. As rotas da Estrutura respondem com dados de
// mentira nos formatos reais (dados-celular.js) e cada pedido fica gravado; o resto da casca usa a API simulada do equipamento da CSP (tools/csp-e2e).
// Em cada página: nenhum erro de script e nenhuma rolagem para o lado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-estrutura/prova-celular.js   (PUPPETEER_CORE = a pasta do puppeteer-core; LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as
//   fotos de 390 e 1280 px; SO=ficha,endereco,painel,agenda,notebook roda só essas; APP=<pasta app> prova outra versão, ex.: a de antes)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const { instrumento } = require(path.join(EQUIP, "instrumento.js"));
const modelo = require(path.join(EQUIP, "modelo-respostas.json"));
const { novoEstado, responder, MUDANCAS } = require("./dados-celular.js");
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

/** abre a casca como `nivel` (local, area, geral), na `largura` px, e entra na Estrutura (o painel) */
async function abrir(nivel, largura) {
  const estado = novoEstado(nivel);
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
  }, PERFIS[nivel]);
  await page.goto(srv.url + "/index.html", { waitUntil: "load" });
  await calmo(page);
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
  return el ? { texto: t(el), href: el.getAttribute("href"), marcado: el.getAttribute("aria-checked") } : null;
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
const GRUPO = { "Mapa": "Igrejas", "Ficha da congregação": "Igrejas", "Agenda padrão": "Só a Geral" };
const menu = (page, item) => page.evaluate((i, g) => {
  const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim();
  const acha = () => [...document.querySelectorAll("#estruturaMenuRaiz button.item")].find((x) => t(x).startsWith(i));
  if (!acha()) { const cab = [...document.querySelectorAll("#estruturaMenuRaiz button.cab")].find((x) => t(x).startsWith(g)); if (cab) cab.click(); }
  return new Promise((r) => setTimeout(() => { const b = acha(); if (b) b.click(); r(!!b); }, 50));
}, item, GRUPO[item] || "").then(async (r) => { await calmo(page); await pausa(150); await calmo(page); return r; });
const textoTela = (page) => page.evaluate(() => (document.querySelector(".sv.estrutura") || document.body).innerText);
const semRolagemLado = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const pediu = (estado, caminho) => estado.pedidos.some((p) => p.caminho === caminho);
// escolhe no "Vendo:" (o select de verdade por cima, transparente) a congregação `nome`
async function escolherVendo(page, nome) {
  const achou = await page.evaluate((n) => {
    const s = [...document.querySelectorAll(".sv.estrutura .ficha .vendo select")].find((x) => x.closest(".vendo").offsetParent !== null);
    const o = s && [...s.options].find((x) => x.textContent.includes(n));
    if (!s || !o) return false;
    s.value = o.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, nome);
  await calmo(page); await pausa(150); await calmo(page);
  return achou;
}
const h1Ficha = (page) => page.evaluate(() => { const h = [...document.querySelectorAll(".sv.estrutura .ficha h1")].find((x) => x.offsetParent !== null); return h ? (h.textContent || "").trim() : ""; });
async function foto(s, nome) { if (FOTOS && s.largura === 390) await s.page.screenshot({ path: path.join(FOTOS, `${nome}-${s.largura}.png`), fullPage: false }); }
const rolarPara = (page, seletor, comeco) => page.evaluate((sel, c) => {
  const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null && (x.textContent || "").replace(/\s+/g, " ").trim().startsWith(c));
  if (el) el.scrollIntoView({ block: "center" });
}, seletor, comeco);
async function fim(s, rotulo) {
  ok(await semRolagemLado(s.page), `${rotulo}: nenhuma rolagem para o lado`);
  ok(!s.erros.length, `${rotulo}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}
const PILULA = ".sv.estrutura .ficha [role='radiogroup'] button";

// ---------------------------------------------------------------- a ficha da congregação
async function fichaLocal(largura) {
  const rot = `ficha ${largura} (congregação)`;
  const s = await abrir("local", largura);
  ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
  ok((await h1Ficha(s.page)).startsWith("Vila Nova"), `${rot}: a ficha de Vila Nova abre`, await h1Ficha(s.page));
  // o "Ver no site" (o notebook tem no alto, para a congregação e a área)
  const site = await achar(s.page, ".sv.estrutura .ficha a", "Ver no site");
  ok(!!site && site.href === "https://ieadespa.org.br/vila-nova", `${rot}: o "Ver no site" aparece e leva ao site de Vila Nova`, site);
  ok(!(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo")), `${rot}: sem o "Vendo:" (a congregação só tem a dela)`);
  await foto(s, "ficha-local-resumo");
  // a aba "Histórico" (o notebook tem; hoje mostra "em construção" nos dois)
  ok(await visivel(s.page, PILULA, "Histórico"), `${rot}: a pílula "Histórico" aparece`);
  // as 5 pílulas quebram a linha bem: cada uma inteira dentro da fileira, nenhuma por cima da outra
  const pilulas = await s.page.evaluate((sel) => {
    const bs = [...document.querySelectorAll(sel)].filter((b) => b.offsetParent !== null);
    const pai = bs[0] && bs[0].parentElement.getBoundingClientRect();
    const r = bs.map((b) => b.getBoundingClientRect());
    const dentro = r.every((x) => x.left >= pai.left - 0.5 && x.right <= pai.right + 0.5) && bs.every((b) => b.scrollWidth <= b.clientWidth + 1);
    const sobrepoe = r.some((a, i) => r.some((b, j) => j > i && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
    return { n: bs.length, dentro, sobrepoe };
  }, PILULA);
  ok(pilulas.n === 5 && pilulas.dentro && !pilulas.sobrepoe, `${rot}: as 5 pílulas inteiras, sem cortar nem sobrepor`, pilulas);
  ok(await clicar(s.page, PILULA, "Histórico"), `${rot}: toca em "Histórico"`);
  ok((await achar(s.page, PILULA, "Histórico"))?.marcado === "true", `${rot}: a pílula "Histórico" fica marcada`);
  ok((await textoTela(s.page)).includes("Esta parte da ficha já foi aprovada"), `${rot}: o Histórico mostra o mesmo do notebook (em construção)`);
  await foto(s, "ficha-local-historico");
  await fim(s, rot);
}

async function fichaArea(largura) {
  const rot = `ficha ${largura} (área)`;
  const s = await abrir("area", largura);
  // a área chega à ficha da congregação pela lista do painel ("Quem precisa de atenção primeiro")
  ok(await clicar(s.page, ".sv.estrutura .painel .lista-cel button", "~Monte Sião"), `${rot}: abre Monte Sião pela lista do painel`);
  ok((await h1Ficha(s.page)).startsWith("Monte Sião"), `${rot}: a ficha de Monte Sião abre`, await h1Ficha(s.page));
  ok(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo"), `${rot}: o "Vendo:" aparece`);
  const site = await achar(s.page, ".sv.estrutura .ficha a", "Ver no site");
  ok(!!site && site.href === "https://ieadespa.org.br/monte-siao", `${rot}: o "Ver no site" leva ao site de Monte Sião`, site);
  await foto(s, "ficha-area-vendo");
  ok(await escolherVendo(s.page, "Vila Nova"), `${rot}: escolhe Vila Nova no "Vendo:"`);
  ok(pediu(s.estado, "/estrutura/congregacoes/7"), `${rot}: a ficha pede Vila Nova ao servidor`);
  ok((await h1Ficha(s.page)).startsWith("Vila Nova"), `${rot}: a ficha passa a ser a de Vila Nova`, await h1Ficha(s.page));
  await fim(s, rot);
}

async function fichaGeral(largura) {
  const rot = `ficha ${largura} (Geral)`;
  const s = await abrir("geral", largura);
  ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
  ok((await h1Ficha(s.page)).startsWith("Sede"), `${rot}: a ficha da Sede abre (a primeira)`, await h1Ficha(s.page));
  ok(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo"), `${rot}: o "Vendo:" aparece`);
  // como no notebook: a Geral tem o "Ver no site" na aba do endereço (no resumo, as ações dela)
  ok(!(await visivel(s.page, ".sv.estrutura .ficha a", "Ver no site")), `${rot}: no resumo, sem o "Ver no site" (igual ao notebook)`);
  ok(await escolherVendo(s.page, "Monte Sião"), `${rot}: escolhe Monte Sião no "Vendo:"`);
  ok(pediu(s.estado, "/estrutura/congregacoes/9") && (await h1Ficha(s.page)).startsWith("Monte Sião"), `${rot}: a ficha passa a ser a de Monte Sião`, await h1Ficha(s.page));
  ok(await clicar(s.page, PILULA, "Endereço"), `${rot}: toca em "Endereço"`);
  const site = await achar(s.page, ".sv.estrutura .ficha a", "Ver no site");
  ok(!!site && site.href === "https://ieadespa.org.br/monte-siao", `${rot}: na aba do endereço, o "Ver no site" aparece`, site);
  await fim(s, rot);
}

// ---------------------------------------------------------------- o endereço: "Quem mudou o endereço" (a Geral)
async function endereco(largura) {
  for (const nivel of ["geral", "local"]) {
    const rot = `endereço ${largura} (${nivel === "geral" ? "Geral" : "congregação"})`;
    const s = await abrir(nivel, largura);
    ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
    if (nivel === "geral") await escolherVendo(s.page, "Vila Nova");
    ok(await clicar(s.page, PILULA, "Endereço"), `${rot}: toca em "Endereço"`);
    await s.page.waitForSelector(".sv.estrutura .end form", { timeout: 10000 }).catch(() => null);
    // o CEP e o telefone inteiros à vista (a letra de 16 px do celular cortava o telefone ao lado do CEP: "(94) 90000-00…")
    for (const [id, nome] of [["en-cep", "o CEP"], ["en-tel", "o telefone"]]) {
      const c = await s.page.evaluate((i) => { const el = document.getElementById(i); return el ? { valor: el.value, cabe: el.scrollWidth <= el.clientWidth + 1, sw: el.scrollWidth, cw: el.clientWidth } : null; }, id);
      ok(!!c && !!c.valor && c.cabe, `${rot}: ${nome} aparece inteiro no campo`, c);
    }
    if (FOTOS && nivel === "local") await s.page.screenshot({ path: path.join(FOTOS, `endereco-local-form-${largura}.png`) });   // nas 3 larguras
    const quem = await visivel(s.page, ".sv.estrutura .end h2", "Quem mudou o endereço");
    if (nivel === "geral") {
      ok(quem, `${rot}: o cartão "Quem mudou o endereço" aparece`);
      const t = await textoTela(s.page);
      ok(t.includes("Débora Teste: o telefone") && t.includes("20/09/2026") && t.includes("Secretaria Geral: o link do mapa"), `${rot}: as mudanças aparecem com a data e quem mudou`);
      await rolarPara(s.page, ".sv.estrutura .end h2", "Quem mudou o endereço");
      await foto(s, "endereco-geral-quem-mudou");
    } else ok(!quem, `${rot}: sem "Quem mudou o endereço" (é só da Geral, como no notebook)`);
    await fim(s, rot);
  }
}

// ---------------------------------------------------------------- o painel: todos os números; o "o que fazer"
const numeros = (page) => page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .painel .nums .num")].filter((x) => x.offsetParent !== null)
  .map((x) => (x.innerText || "").replace(/\s+/g, " ").trim()));
async function painel(largura) {
  const esperado = { local: ["1 cargo vago", "1 termo", "1 conferir", "6 de 7"], area: ["2 cargos vagos", "1 sem dirigente", "3 termos", "2 para conferir"],
    geral: ["4 cargos vagos", "1 sem dirigente", "5 termos", "3 para conferir", "12 de 45"] };
  for (const nivel of ["local", "area", "geral"]) {
    const rot = `painel ${largura} (${nivel})`;
    const s = await abrir(nivel, largura);
    const ns = await numeros(s.page);
    ok(ns.length === esperado[nivel].length, `${rot}: os ${esperado[nivel].length} números do notebook aparecem`, ns);
    for (const e of esperado[nivel]) ok(ns.some((x) => x.startsWith(e)), `${rot}: o número "${e}" aparece`, ns);
    // cada número inteiro à vista (nem cortado nem por cima do outro)
    ok(await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .painel .nums .num strong")].every((x) => x.scrollWidth <= x.clientWidth + 1)),
      `${rot}: os números cabem nas caixas`);
    if (nivel === "local") {
      await foto(s, "painel-local-numeros");
      // o "o que fazer": o único passo com botão no notebook ("Passar a 1ª ›") é o mesmo que o botão dourado do celular faz
      ok(await visivel(s.page, ".sv.estrutura #o-que-fazer h2", "1º tesoureiro vago: o que fazer"), `${rot}: o "o que fazer" do cargo vago aparece`);
      ok(await visivel(s.page, ".sv.estrutura #o-que-fazer .passos li", "~Escolher o novo 2º tesoureiro"), `${rot}: os 2 passos aparecem`);
      await rolarPara(s.page, ".sv.estrutura #o-que-fazer h2", "1º tesoureiro vago");
      await foto(s, "painel-local-o-que-fazer");
      ok(await clicar(s.page, ".sv.estrutura .painel button", "~Passar a Sueli a 1ª"), `${rot}: o botão "Passar a Sueli a 1ª" aparece e abre`);
      ok(pediu(s.estado, "/estrutura/subir/8801"), `${rot}: abre "O 2º passa a 1º" do mandato do passo 1 (o mesmo do "Passar a 1ª ›" do notebook)`);
    } else if (nivel === "geral") await foto(s, "painel-geral-numeros");
    await fim(s, rot);
  }
}

// ---------------------------------------------------------------- a agenda padrão: todas as mudanças do rascunho
// o mapa de quem tem só a Estrutura (o portão, I-4): sem os membros, com a contagem; o aviso no lugar dos atalhos; sem a camada "Membros"
async function mapa(largura) {
  const rot = `mapa ${largura} (congregação, só a Estrutura)`;
  const s = await abrir("local", largura);
  ok(await menu(s.page, "Mapa"), `${rot}: o menu abre o mapa`);
  await s.page.waitForSelector(".sv.estrutura .mapa", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Cada membro no mapa, com o nome e a casa, só quem vê o cadastro (Membros) da congregação.") && /Na casa 20 de 64/.test(t), `${rot}: o aviso e a contagem`, t.slice(0, 600));
  ok(!t.includes("Conferir os") && !t.includes("Escolher o bairro") && !t.includes("o nome ao tocar"), `${rot}: sem os atalhos dos membros nem a legenda do membro`, t.slice(0, 600));
  ok(!(await visivel(s.page, ".sv.estrutura button.pil", "Membros")), `${rot}: sem a camada "Membros"`);
  await foto(s, "mapa-sem-membros");
  await fim(s, rot);
}

async function agenda(largura) {
  const rot = `agenda ${largura} (Geral)`;
  const s = await abrir("geral", largura);
  ok(await menu(s.page, "Agenda padrão"), `${rot}: o menu abre a agenda padrão`);
  await s.page.waitForSelector(".sv.estrutura .rasc", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .rasc", "~" + MUDANCAS[0].texto), `${rot}: o rascunho mostra a 1ª mudança`);
  await foto(s, "agenda-rascunho-fechado");
  ok(await clicar(s.page, ".sv.estrutura .rasc button", "e mais 2"), `${rot}: o "e mais 2" abre as outras mudanças`);
  const t = limpo(await s.page.evaluate(() => (document.querySelector(".sv.estrutura .rasc") || {}).innerText || ""));
  for (const m of MUDANCAS) ok(t.includes(m.texto), `${rot}: a mudança "${m.texto.slice(0, 40)}…" aparece`, t);
  ok(t.includes("As igrejas só veem depois de “Mandar”"), `${rot}: o rascunho diz quem só vê depois de "Mandar" (como no notebook)`, t);
  await foto(s, "agenda-rascunho-todas");
  await fim(s, rot);
}

// ---------------------------------------------------------------- o notebook: o que já existia continua; "As pessoas" numa linha
async function notebook() {
  const L = 1280;
  let s = await abrir("local", L);
  ok(await menu(s.page, "Ficha da congregação"), "notebook (congregação): o menu abre a ficha");
  const pessoas = await s.page.evaluate(() => {
    const h = [...document.querySelectorAll(".sv.estrutura .ficha h2")].find((x) => (x.textContent || "").trim() === "As pessoas");
    if (!h) return null;
    const r = document.createRange(); r.selectNodeContents(h);
    return { linhas: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, corta: h.scrollWidth > h.clientWidth + 1 };
  });
  ok(!!pessoas && pessoas.linhas === 1 && !pessoas.corta, 'notebook (congregação): o título "As pessoas" fica numa linha, inteiro', pessoas);
  ok(await visivel(s.page, ".sv.estrutura .ficha a", "Ver no site"), 'notebook (congregação): o "Ver no site" continua no alto');
  ok((await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .ficha nav.abas button")].map((b) => b.textContent.trim()))).join("|")
    === "Resumo|Diretoria|Cultos e pontos de culto|Endereço e site|Histórico", "notebook (congregação): as 5 abas continuam");
  if (FOTOS) await s.page.screenshot({ path: path.join(FOTOS, "notebook-ficha-local-1280.png") });
  await fim(s, "notebook (congregação)");
  s = await abrir("local", L);
  ok((await numeros(s.page)).length === 4, "notebook (painel da congregação): os 4 números continuam");
  ok(await visivel(s.page, ".sv.estrutura #o-que-fazer button", "Passar a 1ª"), 'notebook (painel): o "Passar a 1ª ›" do passo 1 continua');
  await fim(s, "notebook (painel)");
  s = await abrir("geral", L);
  ok(await menu(s.page, "Ficha da congregação"), "notebook (Geral): o menu abre a ficha");
  ok(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo"), 'notebook (Geral): o "Vendo:" continua no alto');
  ok(await clicar(s.page, ".sv.estrutura .ficha nav.abas button", "Endereço e site"), "notebook (Geral): abre a aba do endereço");
  await s.page.waitForSelector(".sv.estrutura .end form", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .end h2", "Quem mudou o endereço"), 'notebook (Geral): "Quem mudou o endereço" continua');
  await fim(s, "notebook (Geral, ficha)");
  s = await abrir("geral", L);
  ok(await menu(s.page, "Agenda padrão"), "notebook (Geral): o menu abre a agenda padrão");
  await s.page.waitForSelector(".sv.estrutura .rasc", { timeout: 10000 }).catch(() => null);
  const t = limpo(await s.page.evaluate(() => (document.querySelector(".sv.estrutura .rasc") || {}).innerText || ""));
  ok(MUDANCAS.every((m) => t.includes(m.texto)), "notebook (Geral): o rascunho continua com as 3 mudanças", t);
  await fim(s, "notebook (Geral, agenda)");
  await mapa(L);
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-estrutura-cel-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
  });
  const so = process.env.SO ? process.env.SO.split(",") : null;
  const provas = { ficha: [fichaLocal, fichaArea, fichaGeral], endereco: [endereco], painel: [painel], agenda: [agenda], mapa: [mapa] };
  try {
    if (!so || so.includes("notebook")) { console.log("notebook (1280 px)"); try { await notebook(); } catch (e) { falhas++; total++; console.log(`  ✗ notebook: ERRO no roteiro: ${e && e.message}`); } }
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
  console.log(`\nprova-celular (os caminhos novos da Estrutura no celular, #163): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
