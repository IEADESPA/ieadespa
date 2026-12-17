// Mede o cabeçalho do site público em várias larguras e tira as fotos de conferência (issues #101 e #140, 09/12/2026).
// Uso (com o site no ar, por exemplo `npx astro dev --port 4381` dentro de site/):
//   node tools/site-cabecalho/medir.js <endereço-da-página> <pasta-das-fotos> [--com-botao]
//   LARGURAS=1280,1366 node tools/site-cabecalho/medir.js ...   (só essas larguras)
// Mede no modo normal e no de leitura fácil (o "A+", tudo 25% maior; portão de 16/12/2026: só o normal deixava passar
// o cabeçalho fora da tela de 1.280 a 1.440 px com a leitura fácil). MODOS=normal (ou MODOS=leitura) mede só um.
// Código de saída 0 = em toda largura de 768 a 1.920 px, nos dois modos: o logotipo inteiro (2,5rem: 40 px no normal,
// 50 px na leitura fácil), o menu ao alcance (o menu do topo, com cada item numa linha e nada encavalado, nem com o
// logotipo, ou o botão do menu do celular), tudo dentro do cabeçalho e sem rolagem lateral; com --com-botao, o "Quero
// me cadastrar" à vista onde o menu do topo aparece.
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
  : [768, 1024, 1180, 1279, 1280, 1366, 1440, 1536, 1600, 1920];
const MODOS = (process.env.MODOS || "normal,leitura").split(",");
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
    // o logotipo inteiro tem 2,5rem (40 px no modo normal, 50 px na leitura fácil)
    const logoCheio = 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const links = [...cab.querySelectorAll("nav a.nav-link")].map((a) => {
      const r = a.getBoundingClientRect();
      // quebrado = mais alto que duas vezes a letra (uma linha fica abaixo disso nos dois modos)
      const quebrado = r.height > 2 * parseFloat(getComputedStyle(a).fontSize);
      return { t: a.textContent.trim(), w: r.width, quebrado, l: Math.round(r.left), r: Math.round(r.right) };
    }).filter((x) => x.w > 0);
    const botao = [...cab.querySelectorAll("a")].find((a) => a.textContent.trim() === "Quero me cadastrar");
    const rb = botao ? botao.getBoundingClientRect() : null;
    const visivel = Boolean(rb && rb.width > 0);
    const botaoMenu = cab.querySelector("[data-mobile-menu-toggle]").getBoundingClientRect();
    // a borda direita do que se vê no cabeçalho (o último ícone, o botão do menu do celular...)
    const fim = Math.max(...[...cab.querySelectorAll("*")].map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0).map((r) => r.right));
    let encavalado = Boolean(links.length && logo.right > links[0].l);
    for (let i = 1; i < links.length; i++) if (links[i].l < links[i - 1].r) encavalado = true;
    if (visivel && links.length && rb.left < links[links.length - 1].r) encavalado = true;
    return {
      logo: Math.round(logo.width),
      logoInteiro: logo.width >= logoCheio - 0.5,
      menu: links.length ? links[0].l + "-" + links[links.length - 1].r : (botaoMenu.width > 0 ? "o do celular" : "-"),
      menuAoAlcance: links.length > 0 || botaoMenu.width > 0,
      menuDoTopo: links.length > 0,
      botao: visivel ? Math.round(rb.left) + "-" + Math.round(rb.right) : null,
      fim: Math.round(fim),
      limite: Math.round(cab.getBoundingClientRect().right),
      quebrados: links.filter((x) => x.quebrado).map((x) => x.t),
      encavalado,
      // contra a área à vista sem a barra de rolagem (o innerWidth conta a barra e escondia até 15 px a mais)
      rolagemLateral: document.documentElement.scrollWidth - document.documentElement.clientWidth,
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
    for (const modo of MODOS) for (const tema of ["claro", "escuro"]) {
      const rotulo = (modo === "leitura" ? "leitura fácil " : "") + tema;
      for (const w of [...LARGURAS, 390]) {
        const celular = w === 390;
        const p = await nav.newPage();
        await p.setViewport({ width: w, height: celular ? 844 : 800, deviceScaleFactor: 1, isMobile: celular, hasTouch: celular });
        await p.evaluateOnNewDocument((t, leitura) => {
          try {
            localStorage.setItem("ieadespa-theme", t === "escuro" ? "dark" : "light");
            localStorage.setItem("ieadespa-readable", String(leitura));
          } catch (_) { /* sem armazenamento */ }
        }, tema, modo === "leitura");
        await p.goto(URL_PAGINA, { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 400));
        const ligado = await p.evaluate(() => document.documentElement.dataset.readable === "true");
        if (ligado !== (modo === "leitura")) throw new Error("o modo " + modo + " não ficou como pedido (data-readable=" + ligado + ")");
        const nome = (modo === "leitura" ? "leitura-" : "") + tema + "-" + (celular ? "celular-390" : String(w));
        if (celular) {
          await p.screenshot({ path: path.join(PASTA, nome + ".png") });
          const menu = await p.$("[data-mobile-menu-toggle]");
          if (menu) {
            await menu.click();
            await new Promise((r) => setTimeout(r, 400));
            await p.screenshot({ path: path.join(PASTA, nome + "-menu.png") });
          }
          const rl = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (rl > 0) ruins++;
          console.log((rl > 0 ? "RUIM " : "OK   ") + rotulo + " celular 390 px: rolagem lateral " + rl);
        } else {
          const m = await medir(p);
          const ok = m.logoInteiro && m.menuAoAlcance && m.quebrados.length === 0 && !m.encavalado &&
            m.fim <= m.limite + 1 && m.rolagemLateral <= 0 && (!COM_BOTAO || !m.menuDoTopo || m.botao !== null);
          if (!ok) ruins++;
          console.log((ok ? "OK   " : "RUIM ") + rotulo + " " + w + " px: logo " + m.logo + " px; menu " + m.menu +
            "; botão " + (m.botao || "não aparece") + "; fim " + m.fim + " de " + m.limite + "; quebrados [" +
            m.quebrados.join(", ") + "]; encavalado " + m.encavalado + "; rolagem lateral " + m.rolagemLateral);
          await p.screenshot({ path: path.join(PASTA, nome + ".png"), clip: { x: 0, y: 0, width: w, height: 120 } });
          if (!m.menuDoTopo) {
            // sem o menu do topo (abaixo de 1.280 px), o menu do celular tem de abrir
            await p.click("[data-mobile-menu-toggle]");
            await new Promise((r) => setTimeout(r, 400));
            const abriu = await p.evaluate(() => {
              const painel = document.getElementById("mobile-menu-panel");
              return Boolean(painel && !painel.hidden && painel.getBoundingClientRect().width > 0);
            });
            if (!abriu) ruins++;
            console.log((abriu ? "OK   " : "RUIM ") + rotulo + " " + w + " px: o menu do celular " + (abriu ? "abre" : "NÃO abre"));
            await p.screenshot({ path: path.join(PASTA, nome + "-menu.png") });
          }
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
