// prova-conferir.js — issue #117 (17/12/2026): a faixa do alto da página PÚBLICA que o QR da carteirinha abre (app/conferir.html). Abre a página de
// verdade no Edge sem tela (sempre com --disable-gpu), com a CSP final, no notebook (1280 px) e no celular (390 px), no claro e no escuro, em cada
// situação que a API devolve (respostas de mentira no formato de api/shared/carteirinha.js, situacaoConferencia) e prova:
// - a faixa legível: o título, a frase e o ícone com contraste de leitura (4,5:1 ou mais) contra o fundo da faixa;
// - a faixa de quem saiu do rol como no desenho aprovado (rodada 11, opção 2): o fundo vermelho (#B91C1C) com o texto e o ícone brancos, e no
//   mais igual à faixa das outras situações (a letra, o tamanho e o espaço: só a cor do fundo muda);
// - com COMPARAR=<o arquivo de ESTILOS de antes>: as outras situações e o aviso de erro da página de completar o cadastro (que usa a mesma folha
//   de estilo) sem mudança nenhuma no estilo calculado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook):
//   node tools/front-membros/prova-conferir.js   (PUPPETEER_CORE = a pasta do puppeteer-core; ESTILOS=<arquivo> grava os estilos calculados;
//                                                COMPARAR=<arquivo> compara com eles; FOTOS=<pasta> guarda as fotos; LISTA=1 mostra cada caso)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const RAIZ = path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 400)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};

// as respostas de mentira, uma por situação (nomes inventados)
const CODIGO = "AAAABBBBCCCCDDDD";
const SITUACOES = {
  EM_COMUNHAO: { situacao: "EM_COMUNHAO", nome: "Débora Lima (Fictícia)", iniciais: "DL", cargo: "Diaconisa", funcao: "Professora da EBD", congregacao: "Vila Nova", area: "Área 2", membroDesde: "03/2011", exerceCargo: true },
  CONGREGADO: { situacao: "CONGREGADO", nome: "Caio Rocha (Fictício)", iniciais: "CR", congregacao: "Vila Nova", area: "Área 2" },
  EM_ATUALIZACAO: { situacao: "EM_ATUALIZACAO", nome: "Ester Prado (Fictícia)", iniciais: "EP" },
  DISCIPLINA: { situacao: "DISCIPLINA", nome: "Davi Mota (Fictício)", iniciais: "DM" },
  SAIU: { situacao: "SAIU", nome: "Carlos Moreira (Fictício)", iniciais: "CM" },
  NAO_ENCONTRADA: { situacao: "NAO_ENCONTRADA", sucesso: false, mensagem: "Carteirinha não encontrada. Confira se o QR é desta Igreja." }
};
const TAMANHOS = [["notebook", 1280], ["celular", 390]];
const MODOS = ["light", "dark"];
const MINIMO = 4.5;

// contraste de leitura (a fórmula da WCAG 2): a luminância relativa de cada cor, (maior + 0,05) / (menor + 0,05)
function rgb(txt) {
  const m = String(txt).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const v = m[1].split(",").map((x) => parseFloat(x));
  return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 };
}
function sobre(c, fundo) { return { r: c.r * c.a + fundo.r * (1 - c.a), g: c.g * c.a + fundo.g * (1 - c.a), b: c.b * c.a + fundo.b * (1 - c.a), a: 1 }; }
function luz(c) {
  const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function contraste(a, b) { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

// o estilo calculado da faixa e do que mora dentro dela (o que a pessoa vê)
const PROPS = ["color", "background-color", "font-weight", "font-size", "line-height", "margin", "padding", "min-height", "opacity", "text-align", "display"];
function lerEstilos(page, seletores) {
  return page.evaluate((sel, props) => {
    const r = {};
    for (const s of sel) {
      const el = document.querySelector(s);
      if (!el) { r[s] = null; continue; }
      const cs = getComputedStyle(el);
      r[s] = Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
    }
    return r;
  }, seletores, PROPS);
}
const DA_FAIXA = ["#selo", "#seloTitulo", "#seloTexto", "#seloIcone", "#seloIcone svg", "main", ".pessoa h2", ".nota"];

let nav, srv;
const estilos = {};

async function abrir(arquivo, largura, modo, resposta) {
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: largura, height: 800, isMobile: largura < 700, hasTouch: largura < 700 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: modo }, { name: "prefers-reduced-motion", value: "reduce" }]);
  const erros = [];
  page.on("pageerror", (e) => erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.pathname.startsWith("/api/")) {
      const corpo = u.pathname === `/api/conferencia/${CODIGO}` && resposta ? resposta : { sucesso: false, mensagem: "Não encontrado." };
      return req.respond({ status: corpo.situacao === "NAO_ENCONTRADA" || !resposta ? 404 : 200, contentType: "application/json; charset=utf-8", body: JSON.stringify(corpo) });
    }
    return req.continue();
  });
  await page.goto(`${srv.url}/${arquivo}`, { waitUntil: "networkidle0" });
  return { ctx, page, erros };
}

async function situacao(nome, largura, modo, tam) {
  const rot = `${nome} · ${tam} · ${modo === "dark" ? "escuro" : "claro"}`;
  const s = await abrir(`conferir.html?c=${CODIGO}`, largura, modo, SITUACOES[nome]);
  try {
    await s.page.waitForFunction(() => !/espera/.test(document.getElementById("selo").className), { timeout: 5000 });
    const e = await lerEstilos(s.page, DA_FAIXA);
    estilos[rot] = e;
    const fundo = rgb(e["#selo"]["background-color"]);
    const partes = { "o título": e["#seloTitulo"].color, "a frase": e["#seloTexto"].color, "o ícone": e["#seloIcone svg"] && e["#seloIcone svg"].color };
    for (const [parte, cor] of Object.entries(partes)) {
      const c = cor && rgb(cor);
      const r = c && fundo ? contraste(sobre(c, fundo), fundo) : 0;
      ok(r >= MINIMO, `${rot}: ${parte} da faixa legível (contraste ${r.toFixed(2).replace(".", ",")}:1, o mínimo é 4,5:1)`, { cor, fundo: e["#selo"]["background-color"] });
    }
    ok(s.erros.length === 0, `${rot}: nenhum erro de script`, s.erros);
    if (nome === "SAIU") {
      // o desenho aprovado (rodada 11, opção 2): o topo vermelho forte, o ✕, o título e a frase em branco
      ok(e["#selo"]["background-color"] === "rgb(185, 28, 28)", `${rot}: o fundo da faixa é o vermelho do desenho (#B91C1C)`, e["#selo"]["background-color"]);
      for (const k of ["#seloTitulo", "#seloTexto", "#seloIcone svg"]) ok(e[k] && e[k].color === "rgb(255, 255, 255)", `${rot}: ${k} em branco, como no desenho`, e[k] && e[k].color);
      const titulo = await s.page.$eval("#seloTitulo", (el) => el.textContent);
      ok(titulo === "Não é mais membro desta Igreja", `${rot}: o título da faixa`, titulo);
    }
    if (FOTOS) await s.page.screenshot({ path: path.join(FOTOS, `conferir-${nome.toLowerCase()}-${tam}-${modo === "dark" ? "escuro" : "claro"}.png`), fullPage: true });
  } finally {
    await s.ctx.close();
  }
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-conferir-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
  });
  try {
    for (const [tam, largura] of TAMANHOS) {
      for (const modo of MODOS) {
        console.log(`${tam} (${largura} px), ${modo === "dark" ? "escuro" : "claro"}`);
        for (const nome of Object.keys(SITUACOES)) {
          try { await situacao(nome, largura, modo, tam); } catch (e) { falhas++; total++; console.log(`  ✗ ${nome}: ERRO no roteiro: ${e && e.message}`); }
        }
        // a faixa de quem saiu igual à das outras situações, menos a cor do fundo (a letra, o tamanho e o espaço vêm da mesma regra)
        const rot = (n) => `${n} · ${tam} · ${modo === "dark" ? "escuro" : "claro"}`;
        const semFundo = (e) => e && JSON.stringify(DA_FAIXA.map((k) => Object.assign({}, e[k], { "background-color": k === "#selo" ? "-" : e[k] && e[k]["background-color"] })));
        ok(semFundo(estilos[rot("SAIU")]) === semFundo(estilos[rot("DISCIPLINA")]), `${rot("SAIU")}: a faixa igual à de "Em disciplina", só com outra cor de fundo`,
          ["#selo", "#seloTexto"].map((k) => estilos[rot("SAIU")] && estilos[rot("SAIU")][k]));
        // o aviso de erro da página de completar o cadastro (a mesma folha de estilo): continua vermelho sobre o branco
        const c = await abrir("completar-cadastro.html", largura, modo, null);
        try { estilos[`completar-cadastro · ${tam} · ${modo === "dark" ? "escuro" : "claro"}`] = await lerEstilos(c.page, ["#erro"]); } finally { await c.ctx.close(); }
      }
    }
  } finally {
    await nav.close();
    await srv.fechar();
  }
  if (process.env.ESTILOS) fs.writeFileSync(process.env.ESTILOS, JSON.stringify(estilos, null, 1));
  if (process.env.COMPARAR) {
    // as outras situações e o aviso do cadastro sem mudança: o estilo calculado igual ao de antes, propriedade por propriedade
    const antes = JSON.parse(fs.readFileSync(process.env.COMPARAR, "utf8"));
    console.log("sem mudança nas outras situações (contra o estilo de antes)");
    for (const rot of Object.keys(antes)) {
      if (rot.startsWith("SAIU ")) continue;
      ok(JSON.stringify(estilos[rot]) === JSON.stringify(antes[rot]), `${rot}: o mesmo estilo de antes`, { antes: antes[rot], agora: estilos[rot] });
    }
  }
  console.log(`\nprova-conferir (a faixa da página do QR da carteirinha, #117): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
