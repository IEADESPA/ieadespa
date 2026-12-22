// prova-cartas.js — issue #241 (22/12/2026): as Cartas de Trânsito da Minha vida na igreja e a impressão da Carta de Recomendação. Abre a casca de app/
// no Edge sem tela (sempre com --disable-gpu), com a CSP final, no notebook (1280 px) e no celular (360, 390 e 412 px), como o membro de mentira, e prova:
// - o caminho Minha vida na igreja > Cartas de trânsito, o texto, o toque duplo (um pedido só) e o recado da carta tirada;
// - a lista: tabela no notebook; no celular uma linha por carta, com Imprimir e Baixar PDF à vista (44 px), sem rolar para o lado; as datas em dd/mm/aaaa;
// - a impressão em cada situação (a regra é a de verdade: api/shared/cartaSituacao.js), sem destino nem observação, e a frase de quem não é mais do rol;
// - a lista da secretaria (renderizarCartas): a Recomendação sem o papel para quem não o tem.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook):
//   node tools/front-membros/prova-cartas.js     (PUPPETEER_CORE = a pasta do puppeteer-core; EDGE = o navegador; LISTA=1 mostra cada caso; FOTOS=<pasta>)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const { instrumento } = require(path.join(EQUIP, "instrumento.js"));
const modelo = require(path.join(EQUIP, "modelo-respostas.json"));
const { novoEstado, responder } = require("./dados-celular.js");
const { comSituacaoDaCarta } = require("../../api/shared/cartaSituacao.js");
const RAIZ = path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 600)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);

const LARGURAS = [1280, 360, 390, 412];
const NOME = "Rute Teste Membro";
const FRASE = "A Carta de Recomendação não sai pelo sistema neste momento. Procure a secretaria da sua congregação.";
// a carta como a API a devolve (com o destino e a observação de uma carta antiga: a regra os tira)
const carta = (cartaId, situacaoMembro, marcas = {}) => comSituacaoDaCarta({
  cartaId, membroId: 4501, nome: NOME, congregacao: "Vila de Mentira", tipo: "RECOMENDACAO", status: "EMITIDA", destino: "Destino livre", motivoSaida: "Observação livre",
  declaracaoCiencia: `Eu, ${NOME}, solicito esta Carta de Recomendação diretamente pelo sistema (Reg. Art. 131 §1º).`, dataEmissao: "2026-12-22", dataValidade: "2027-01-21",
  dataPedido: "2026-12-22", dataAdmissao: "2015-03-01", funcao: null, cargoMinisterial: null, situacaoMembro, estadoCivil: "CASADO", statusNoRol: "ATIVO", sobDisciplina: 0, excluido: 0, ...marcas
});
const IMPRESSOES = [
  ["ARROLAMENTO", {}, /Situação nesta Igreja: cadastro em atualização\./],
  ["EM_COMUNHAO", { sobDisciplina: 1 }, /\(X\) Membro[\s\S]*por se achar em: Observação\./],
  ["EM_COMUNHAO", {}, /\(X\) Membro[\s\S]*por se achar em: Comunhão\./],
  ["SEM_COMUNHAO", {}, /\(X\) Membro[\s\S]*por se achar em: Observação\./],
  ["CONGREGADO", {}, /\(X\) Congregado[\s\S]*por se achar em: Paz\./],
  ["NOVO_CONVERTIDO", {}, /\(X\) Congregado[\s\S]*por se achar em: Paz\./]
];

let nav, srv;

async function abrir(largura) {
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  const s = { ctx, page, erros: [], posts: [], pdfs: [], lista: [carta(8, "ARROLAMENTO")] };
  const estado = novoEstado();
  await page.setViewport({ width: largura, height: 800, isMobile: largura < 700, hasTouch: largura < 700 });
  page.on("pageerror", (e) => s.erros.push(String(e.message)));
  await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const u = new URL(req.url());
    let r = null;
    if (u.pathname === "/api/cartas/minhas" && req.method() === "POST") {
      s.posts.push(JSON.parse(req.postData()));
      await pausa(300);   // o tempo do 2º toque chegar com o pedido ainda no ar
      s.lista = [carta(9, "ARROLAMENTO"), ...s.lista];
      r = { status: 201, corpo: { sucesso: true, mensagem: "✅ Carta emitida — já pode imprimir.", cartaId: 9 } };
    } else if (u.pathname === "/api/cartas/minhas") r = { corpo: s.lista };
    else if (/^\/api\/cartas\/\d+\/pdf$/.test(u.pathname)) { s.pdfs.push(u.pathname); r = { texto: "%PDF-1.4", tipo: "application/pdf" }; }
    else if (u.pathname.startsWith("/api/")) r = responder(estado, req.method(), u, null);
    if (!r) return req.continue();
    return req.respond({ status: r.status || 200, contentType: r.tipo || "application/json; charset=utf-8", body: r.texto !== undefined ? r.texto : JSON.stringify(r.corpo) });
  });
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((nome) => {
    localStorage.setItem("ieadespaTema", "claro");
    localStorage.setItem("primeiroAcessoVisto", "1");
    const sessao = { authToken: "tok-membro-simulado", authNome: nome, authPermissoes: "[]", authMatricula: "4501", authGeral: "0" };
    for (const k of Object.keys(sessao)) sessionStorage.setItem(k, sessao[k]);
  }, NOME);
  await page.goto(`${srv.url}/index.html`, { waitUntil: "load" });
  await calmo(page);
  return s;
}

// a lista dentro de `sel`: o que rola para o lado, os botões à vista e as datas
const medir = (page, sel) => page.evaluate((seletor) => {
  const caixa = document.querySelector(seletor), tabela = caixa.querySelector("table"), r = tabela.getBoundingClientRect();
  return {
    rola: tabela.scrollWidth - tabela.clientWidth, display: getComputedStyle(tabela).display, cabecalho: caixa.querySelector("thead").getBoundingClientRect().height,
    datas: caixa.innerText.match(/\d{2}\/\d{2}\/\d{4}/g), iso: /\d{4}-\d{2}-\d{2}/.test(caixa.innerText),
    linhas: [...tabela.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("button")].map((b) => b.textContent.trim())),
    botoes: [...tabela.querySelectorAll("button")].map((b) => {
      const q = b.getBoundingClientRect();
      return { dentro: q.width > 0 && q.left >= r.left - 1 && q.right <= Math.min(r.right, innerWidth) + 1, altura: Math.round(q.height) };
    })
  };
}, sel);
const foto = async (page, nome) => { if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `${nome}.png`) }); };

async function prova(largura) {
  const celular = largura < 700, rot = `${largura} px`;
  const s = await abrir(largura), { page } = s;
  try {
    await page.evaluate(() => irMenuPrincipalCasca("vida"));
    const atalho = await page.waitForFunction(() => {
      const b = [...document.querySelectorAll("#minhaVidaMais button")].find((x) => /Cartas de trânsito/.test(x.textContent));
      return b && b.offsetParent !== null ? b : false;
    }, { timeout: 10000 }).catch(() => null);
    ok(!!atalho, `${rot}: Minha vida na igreja tem o atalho das Cartas de trânsito`);
    if (!atalho) return;
    await atalho.evaluate((b) => b.click());
    await page.waitForSelector("#cxMinhasCartas table", { timeout: 10000 });
    const tela = () => page.evaluate(() => ({
      texto: document.getElementById("subMeupainelCartas").innerText, linhas: document.querySelectorAll("#cxMinhasCartas tbody tr").length,
      recado: document.getElementById("resultadoSolicitacaoCarta").textContent, cabe: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    ok(/sai na hora, sem ninguém liberar, diz a sua situação de hoje na Igreja e vale por 30 dias/.test((await tela()).texto), `${rot}: o texto diz que a carta sai na hora`);
    await page.evaluate(() => {
      const b = document.querySelector("#subMeupainelCartas [data-on-click=solicitarCarta]");
      b.scrollIntoView({ block: "center" }); b.click(); b.click();
    });
    await page.waitForFunction(() => document.querySelectorAll("#cxMinhasCartas tbody tr").length === 2, { timeout: 10000 }).catch(() => null);
    const t = await tela();
    ok(JSON.stringify(s.posts) === JSON.stringify([{ matricula: 4501, tipo: "RECOMENDACAO" }]), `${rot}: o toque duplo manda um pedido só, com a matrícula e o tipo`, s.posts);
    ok(/Carta emitida/.test(t.recado) && t.linhas === 2 && t.cabe, `${rot}: o recado e as duas cartas na lista, sem rolar a página para o lado`, t);

    let m = await medir(page, "#cxMinhasCartas");
    ok(m.linhas.every((l) => /Imprimir/.test(l[0]) && /Baixar PDF/.test(l[1])) && m.botoes.every((b) => b.dentro && (!celular || b.altura >= 44)) && m.rola <= 0,
      `${rot}: Imprimir e Baixar PDF à vista, sem rolar a lista`, m);
    ok(!m.iso && m.datas[0] === "22/12/2026" && m.datas[1] === "21/01/2027", `${rot}: as datas em dd/mm/aaaa`, m.datas);
    ok(celular ? m.cabecalho <= 1 : m.display === "table" && m.cabecalho > 10, `${rot}: ${celular ? "uma linha por carta" : "a tabela"}`, m);
    await page.evaluate(() => document.getElementById("subMeupainelCartas").scrollIntoView());
    await foto(page, `cartas-${largura}`);
    await page.evaluate(() => document.querySelector("#cxMinhasCartas [data-on-click=baixarPdfCarta]").click());
    await pausa(400);
    ok(JSON.stringify(s.pdfs) === '["/api/cartas/9/pdf"]', `${rot}: Baixar PDF pede a carta certa`, s.pdfs);

    // a lista da secretaria, montada na mesma caixa para medir com o mesmo estilo: a Recomendação sem o papel, com o papel e o Atestado
    await page.evaluate(() => {
      const caixa = document.getElementById("cxMinhasCartas"), outra = document.getElementById("resultadoListaCartas");
      outra.id = "outraLista"; caixa.id = "resultadoListaCartas";
      const base = { membroId: 4501, nome: "Rute Teste Membro", status: "EMITIDA", dataPedido: "2026-12-22", dataValidade: "2027-01-21" };
      cartasCache = [{ ...base, cartaId: 9, tipo: "RECOMENDACAO", papel: false }, { ...base, cartaId: 8, tipo: "RECOMENDACAO", papel: true },
        { ...base, cartaId: 7, tipo: "ATESTADO_SUPLETIVO", destino: "Igreja de Mentira do Bairro Novo" }];
      renderizarCartas();
    });
    m = await medir(page, "#resultadoListaCartas");
    ok(m.linhas[0].join() === "Cancelar" && [1, 2].every((i) => m.linhas[i].length === 3 && /Baixar PDF/.test(m.linhas[i][2])), `${rot}: na secretaria, o papel da Recomendação só para quem o tem`, m.linhas);
    ok(!m.iso && (!celular || (m.rola <= 0 && m.botoes.every((b) => b.dentro && b.altura >= 44))), `${rot}: a lista da secretaria cabe na tela`, m);
    await foto(page, `secretaria-${largura}`);

    for (const [situacao, marcas, esperado] of IMPRESSOES) {
      const html = await imprimir(page, carta(8, situacao, marcas));
      const papel = await s.ctx.newPage();
      await papel.setViewport({ width: celular ? largura : 800, height: 820 });
      await papel.setContent(html.papel || "<p></p>");
      const texto = await papel.evaluate(() => document.body.innerText.replace(/\u00a0/g, " "));
      const semNome = texto.split(NOME).join("");
      ok(esperado.test(texto) && /Vale sem assinatura/.test(texto) && !/Pastor Congregacional|livre|OBS:/.test(texto) && (situacao !== "ARROLAMENTO" || !/Membro|Comunhão|2015/.test(semNome)),
        `${rot}: a impressão de ${situacao}${marcas.sobDisciplina ? " com processo em curso" : ""}`, texto);
      if (FOTOS && (marcas.sobDisciplina || situacao === "ARROLAMENTO")) await foto(papel, `impressao-${situacao}-${largura}`);
      await papel.close();
    }
    const fora = await imprimir(page, carta(8, "EM_COMUNHAO", { statusNoRol: "DESLIGADO" }));
    ok(fora.papel === "" && fora.aviso.includes(FRASE), `${rot}: quem não é mais do rol lê a frase, sem o papel`, fora);
    ok(s.erros.length === 0, `${rot}: nenhum erro de script`, s.erros);
  } finally { await s.ctx.close(); }
}

// o Imprimir de verdade, com a janela nova trocada por uma que guarda o que foi escrito; `aviso` = o texto da página depois do toque
const imprimir = (page, c) => page.evaluate((umaCarta) => {
  let papel = "";
  const abrirJanela = window.open;
  window.open = () => ({ document: { write: (x) => { papel += x; }, close() {} }, focus() {}, print() {} });
  try { minhasCartasCache = [umaCarta]; imprimirMinhaCarta(umaCarta.cartaId); } finally { window.open = abrirJanela; }
  return { papel, aviso: document.body.innerText };
}, c);

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-membros-cartas-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
  });
  try { for (const largura of LARGURAS) await prova(largura); } finally { await nav.close(); await srv.fechar(); }
  console.log(`prova-cartas: ${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
