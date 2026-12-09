// Mede o cabeçalho do site público em várias larguras e tira as fotos de conferência (issue #101, 09/12/2026).
// Uso (com o site no ar, por exemplo `npx astro dev --port 4381` dentro de site/):
//   node tools/site-cabecalho/medir.js <endereço-da-página> <pasta-das-fotos> [--com-botao]
//   LARGURAS=1280,1366 node tools/site-cabecalho/medir.js ...   (só essas larguras)
// Código de saída 0 = em toda largura de computador: o logotipo inteiro (40 px), cada item do menu numa linha, nada
// encavalado, tudo dentro do cabeçalho e sem rolagem lateral (e, com --com-botao, o "Quero me cadastrar" à vista).
// Navegador: o Edge desta máquina (ou NAVEGADOR=<caminho>), sem cabeça e SEMPRE com --disable-gpu.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "..", "csp-e2e", "node_modules", "puppeteer-core"));

const args = process.argv.slice(2);
const COM_BOTAO = args.includes("--com-botao");
const [URL_PAGINA, PASTA] = args.filter((a) => !a.startsWith("--"));
const LARGURAS = process.env.LARGURAS
  ? process.env.LARGURAS.split(",").map(Number)
  : [1280, 1366, 1440, 1536, 1600, 1920];
const NAVEGADOR = process.env.NAVEGADOR || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORTA = Number(process.env.PORTA || 9334);

if (!URL_PAGINA || !PASTA) {
  console.error("uso: node medir.js <endereço-da-página> <pasta-das-fotos> [--com-botao]");
  process.exit(2);
}

function medir(pagina) {
  return pagina.evaluate(() => {
    const cab = document.querySelector(".site-header .inner");
    const logo = cab.querySelector(".wordmark img").getBoundingClientRect();
    const links = [...cab.querySelectorAll("nav a.nav-link")].map((a) => {
      const r = a.getBoundingClientRect();
      return { t: a.textContent.trim(), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right) };
    });
    const botao = [...cab.querySelectorAll("a")].find((a) => a.textContent.trim() === "Quero me cadastrar");
    const rb = botao ? botao.getBoundingClientRect() : null;
    const visivel = Boolean(rb && rb.width > 0);
    const fim = cab.querySelector("[data-theme-toggle]").getBoundingClientRect();
    let encavalado = false;
    for (let i = 1; i < links.length; i++) if (links[i].l < links[i - 1].r) encavalado = true;
    if (visivel && links.length && rb.left < links[links.length - 1].r) encavalado = true;
    return {
      logo: Math.round(logo.width),
      menu: links.length ? links[0].l + "-" + links[links.length - 1].r : "-",
      botao: visivel ? Math.round(rb.left) + "-" + Math.round(rb.right) : null,
      fim: Math.round(fim.right),
      limite: Math.round(cab.getBoundingClientRect().right),
      quebrados: links.filter((x) => x.h > 20).map((x) => x.t),
      encavalado,
      rolagemLateral: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
}

async function abrirNavegador() {
  // 09/12/2026: com uma atualização do Edge pendente, o msedge.exe repassa para a versão nova e sai com 0, e o
  // puppeteer.launch perde o navegador (que fica aberto, órfão). Abrir com a porta de depuração e conectar evita isso.
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "site-cabecalho-"));
  spawn(NAVEGADOR, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--lang=pt-BR", "--remote-debugging-port=" + PORTA, "--user-data-dir=" + perfil, "about:blank",
  ], { detached: true, stdio: "ignore" }).unref();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      return await puppeteer.connect({ browserURL: "http://127.0.0.1:" + PORTA, defaultViewport: null });
    } catch (_) { /* ainda subindo */ }
  }
  throw new Error("o navegador não abriu a porta de depuração " + PORTA);
}

(async () => {
  fs.mkdirSync(PASTA, { recursive: true });
  const nav = await abrirNavegador();
  let ruins = 0;
  try {
    for (const tema of ["claro", "escuro"]) {
      for (const w of [...LARGURAS, 390]) {
        const celular = w === 390;
        const p = await nav.newPage();
        await p.setViewport({ width: w, height: celular ? 844 : 800, deviceScaleFactor: 1, isMobile: celular, hasTouch: celular });
        await p.evaluateOnNewDocument((t) => {
          try { localStorage.setItem("ieadespa-theme", t === "escuro" ? "dark" : "light"); } catch (_) { /* sem armazenamento */ }
        }, tema);
        await p.goto(URL_PAGINA, { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 400));
        const nome = tema + "-" + (celular ? "celular-390" : String(w));
        if (celular) {
          await p.screenshot({ path: path.join(PASTA, nome + ".png") });
          const menu = await p.$("[data-mobile-menu-toggle]");
          if (menu) {
            await menu.click();
            await new Promise((r) => setTimeout(r, 400));
            await p.screenshot({ path: path.join(PASTA, nome + "-menu.png") });
          }
          const rl = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (rl > 0) ruins++;
          console.log((rl > 0 ? "RUIM " : "OK   ") + tema + " celular 390 px: rolagem lateral " + rl);
        } else {
          const m = await medir(p);
          const ok = m.logo >= 40 && m.quebrados.length === 0 && !m.encavalado && m.fim <= m.limite + 1 &&
            m.rolagemLateral <= 0 && (!COM_BOTAO || m.botao !== null);
          if (!ok) ruins++;
          console.log((ok ? "OK   " : "RUIM ") + tema + " " + w + " px: logo " + m.logo + " px; menu " + m.menu +
            "; botão " + (m.botao || "não aparece") + "; fim " + m.fim + " de " + m.limite + "; quebrados [" +
            m.quebrados.join(", ") + "]; encavalado " + m.encavalado + "; rolagem lateral " + m.rolagemLateral);
          await p.screenshot({ path: path.join(PASTA, nome + ".png"), clip: { x: 0, y: 0, width: w, height: 120 } });
        }
        await p.close();
      }
    }
  } finally {
    await nav.close();
  }
  console.log(ruins ? "CABEÇALHO COM DEFEITO em " + ruins + " largura(s)" : "CABEÇALHO OK em todas as larguras");
  process.exit(ruins ? 1 : 0);
})().catch((e) => { console.error("ERRO: " + e.message); process.exit(2); });
