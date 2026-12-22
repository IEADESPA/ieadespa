// prova-saidas.js — issue #78, fatia 3 (22/12/2026): as saídas do rol na secretaria (r29-saida, r31-pedido e r31-carta). Abre a casca de app/ e o build de
// app/svelte no Edge sem tela (sempre com --disable-gpu), com a CSP final, no notebook (1280 px) e no celular (360, 390 e 412 px), e prova cada nível: a
// congregação, a área, a Geral e quem só vê; o pedido da carta por alguém, da busca à impressão; quem pediu; e a carta de uma saída. Os dados são os do desenho
// (nomes inventados), nos formatos da api/SaidasDoRol; a carta sai da regra de verdade (shared/cartaEntrega.js). Em cada tela: os textos, nenhum erro de script
// e nada rolando para o lado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-membros/prova-saidas.js   (PUPPETEER_CORE = a pasta do puppeteer-core; EDGE = o navegador; FOTOS=<pasta>; LISTA=1 mostra cada caso)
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
const { cartaParaATela } = require("../../api/shared/cartaEntrega.js");
const RAIZ = path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 700)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- os dados do desenho ----------
const HOJE = "2026-11-25";
const COMO = { APLICATIVO: "carta pelo aplicativo", SECRETARIA: "carta pedida pela secretaria", JUNTO: "junto com o pai", FALECIMENTO: "faleceu", ABANDONO: "abandono confirmado" };
let n = 0;
const s = (nome, sexo, congregacao, dia, como, sub, carta = true) => ({ membroId: 2000 + ++n, nome, sexo, congregacao, area: "Área 2", dia: `2026-11-${dia}`, como, texto: COMO[como], sub,
  pelaSecretaria: como === "SECRETARIA", cartaId: carta ? 100 + n : null });
const DE_VILA_NOVA = [s("Carlos Moreira", "M", "Vila Nova", "25", "APLICATIVO", "com os 2 filhos menores"), s("Beatriz Moreira", "F", "Vila Nova", "25", "JUNTO", "15 anos"),
  s("Lucas Moreira", "M", "Vila Nova", "25", "JUNTO", "8 anos"), s("Ana Paula Moreira", "F", "Vila Nova", "25", "APLICATIVO", ""), s("Rute Almeida", "F", "Vila Nova", "18", "APLICATIVO", ""),
  s("José Ribeiro", "M", "Vila Nova", "18", "FALECIMENTO", "a ficha fica guardada", false), s("Maria José Cardoso", "F", "Vila Nova", "12", "SECRETARIA", "não usa o aplicativo")];
const DA_AREA = [...DE_VILA_NOVA, s("Sílvia Matos", "F", "Cidade Jardim", "16", "APLICATIVO", ""), s("Gérson Lima", "M", "Monte Sião", "10", "ABANDONO", "sem carta", false)];
const LISTAS = {
  local: { numeros: { total: 7, aplicativo: 5, secretaria: 1, abandono: null, falecimento: 1 }, itens: DE_VILA_NOVA, congregacoes: [{ nome: "Vila Nova", area: "Área 2" }],
    vagos: ["Tesoureiro de Vila Nova", "Professor dos Jovens (EBD)"].map((cargo) => ({ cargo, de: "Carlos Moreira", congregacao: "Vila Nova", dia: HOJE })) },
  area: { numeros: { total: 9, aplicativo: 6, secretaria: 1, abandono: 1, falecimento: 1 }, itens: DA_AREA, vagos: [],
    congregacoes: ["Cidade Jardim", "Monte Sião", "Vila Nova"].map((nome) => ({ nome, area: "Área 2" })) },
  geral: { numeros: { total: 27, aplicativo: 20, secretaria: 3, abandono: 1, falecimento: 3 },
    areas: [["Área 1", 9, 1, 0, 1], ["Área 2", 11, 2, 1, 2]].map(([nome, aplicativo, secretaria, abandono, falecimento]) => ({ nome, aplicativo, secretaria, abandono, falecimento,
      total: aplicativo + secretaria + abandono + falecimento })) }
};
LISTAS.sover = LISTAS.local;
const PEDIDAS = [["Sebastião Freitas", "Monte Sião", "Canaã dos Carajás - PA", "Elias Prado · Área 2", "2026-11-25 15:40", "EMAIL"], ["Osvaldo Brito", "Boa Esperança", "Marabá - PA", "Rosa Melo · Boa Esperança",
  "2026-11-14 16:20", "SEM_EMAIL"]].map(([nome, congregacao, cidade, pedidaPor, quando, aviso], i) => ({ saidaId: 50 + i, nome, congregacao, area: "Área 2", cidade, pedidaPor, quando, aviso, cartaId: i ? null : 50 }));
const PREVIA = { pessoa: { membroId: 1208, nome: "Maria José Cardoso", sexo: "F", congregacaoId: 7, congregacao: "Vila Nova", area: "Área 2", departamento: "Senhoras", idade: 79 },
  situacao: { codigo: "COMUNHAO", rotulo: "membro em comunhão" }, filhos: [], conjuge: null, historico: { chegada: null, batismoAguas: null, batismoEspirito: null, consagracoes: [], cargos: [] },
  vagos: [], funcao: null, credencial: false, emailMascarado: "c••••@exemplo.org", dia: HOJE, ultimoDia: "2026-12-25", pedidoPor: { nome: "Débora Lima", onde: "secretaria de Vila Nova" } };
const CONTEUDO = { v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0287", codigo: "M3D-8R2", emitidaEm: HOJE, tratamento: "a irmã", destino: "Belém - PA", junto: null,
  pessoa: { nome: "Maria José Cardoso", matricula: 1208, sexo: "F", menor: false }, situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" }, congregacao: "Vila Nova", area: "Área 2",
  pedido: { como: "SECRETARIA", por: "Débora Lima", onde: "secretaria de Vila Nova" },
  historico: { chegada: { data: "1991-01-06", forma: "BATISMO", congregacao: "Vila Nova" }, batismoAguas: { data: "1991-01-06", local: "Congregação Vila Nova" }, batismoEspirito: { data: "1992-07-19" },
    consagracoes: [], cargos: [{ nome: "Dirigente do Círculo de Oração de Vila Nova", grau: 2, inicio: "2010-02-01", fim: "2019-12-01", ativo: false }], estadoCivil: "VIUVO", saida: { dia: HOJE } },
  curto: { funcao: null, cargos: [] }, assinaturas: { pastor: { nome: "Pr. Abel Nogueira", rotulo: "pastor da congregação" }, secretaria: { nome: "Débora Lima", rotulo: "secretária" } } };
const CARTA = { ...cartaParaATela({ SaidaId: 9, MembroId: 1208, Protocolo: CONTEUDO.protocolo, ImpressaoDigital: "a".repeat(64), Conteudo: JSON.stringify(CONTEUDO) }),
  pedida: { por: "Débora Lima, secretaria de Vila Nova", quando: "2026-11-25 10:12", pelaSecretaria: true } };

const PERMISSOES = modelo.permissoes, SO_VE = [...PERMISSOES.filter((p) => p !== "pessoas"), "pessoas_ver"];
const PERFIS = {
  geral: ["João da Silva", PERMISSOES, "GLOBAL", "1"], area: ["Elias Prado", PERMISSOES, "AREA", "0"], local: ["Débora Lima", PERMISSOES, "CONGREGACAO", "0"], sover: ["Silas Teste", SO_VE, "CONGREGACAO", "0"]
};
let nav, srv;
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);

async function abrir(perfil, largura, rota) {
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  const v = { ctx, page, erros: [], pedidos: [] }, estado = novoEstado();
  await page.setViewport({ width: largura, height: 800, isMobile: largura < 700, hasTouch: largura < 700 });
  page.on("pageerror", (e) => v.erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) v.erros.push(m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url()), p = u.pathname;
    let r = null;
    if (p.startsWith("/api/saidas-do-rol")) {
      const corpo = req.postData() ? JSON.parse(req.postData()) : null;
      v.pedidos.push({ metodo: req.method(), p: p.replace("/api/saidas-do-rol", ""), q: u.search, corpo });
      if (p.endsWith("/pedir")) r = { corpo: { sucesso: true, dia: HOJE, aviso: "EMAIL", saidas: [{ saidaId: 9, membroId: 1208, nome: "Maria José Cardoso", papel: "a sua", situacao: "membro em comunhão", protocolo: "CARTA-2026-0287" }] } };
      else if (p.endsWith("/pedidas")) r = { corpo: { sucesso: true, hoje: HOJE, mes: "2026-11", itens: PEDIDAS } };
      else if (p.includes("/previa/")) r = { corpo: { sucesso: true, ...PREVIA } };
      else if (p.includes("/carta/")) r = u.searchParams.get("formato") === "pdf" ? { texto: "%PDF-1.4", tipo: "application/pdf" } : { corpo: { sucesso: true, ...CARTA } };
      else r = { corpo: { sucesso: true, hoje: HOJE, mes: u.searchParams.get("mes") || "2026-11", ...LISTAS[perfil] } };
    } else if (p.startsWith("/api/")) r = responder(estado, req.method(), u, null);
    if (!r) return req.continue();
    return req.respond({ status: 200, contentType: r.tipo || "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: r.texto !== undefined ? r.texto : JSON.stringify(r.corpo) });
  });
  const [authNome, permissoes, authNivel, authGeral] = PERFIS[perfil];
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((x) => {
    localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1");
    for (const k in x) sessionStorage.setItem(k, x[k]);
  }, { authToken: `tok-${perfil}-simulado`, authNome, authPermissoes: JSON.stringify(permissoes), authMatricula: "700004", authNivel, authGeral });
  await page.goto(`${srv.url}/index.html`, { waitUntil: "load" });
  await calmo(page);
  await page.evaluate(() => entrarModulo("membresia"));
  await calmo(page);
  await page.evaluate((r) => abrirMembrosCasca(r), rota);
  await calmo(page); await pausa(400); await calmo(page);
  return v;
}
const texto = (page) => page.evaluate(() => (document.getElementById("membrosRaiz") || document.body).innerText.replace(/\s+/g, " "));
async function clicar(page, comeco) {
  const achou = await page.evaluate((c) => {
    const b = [...document.querySelectorAll("#membrosRaiz button, .modmenu button, aside button, nav button")].find((x) => x.offsetParent !== null && (x.textContent || "").replace(/\s+/g, " ").trim().startsWith(c));
    if (b) b.click();
    return !!b;
  }, comeco);
  await calmo(page); await pausa(250); await calmo(page);
  return achou;
}
async function conferir(v, rot, nome, largura, tem, naoTem = []) {
  const t = await texto(v.page);
  for (const x of tem) ok(t.includes(x), `${rot}: "${x.slice(0, 70)}"`, t);
  for (const x of naoTem) ok(!t.includes(x), `${rot}: sem "${x}"`, t);
  const m = await v.page.evaluate(() => ({ lado: document.documentElement.scrollWidth - innerWidth,
    fora: [...document.querySelectorAll("#membrosRaiz *")].filter((e) => e.offsetParent && !e.closest(".pilulas-topo, .encolhido, svg, .oculto") && e.getBoundingClientRect().width > 2 && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName}.${e.className}`).slice(0, 4),
    toque: innerWidth < 700 ? [...document.querySelectorAll("#membrosRaiz .tela button")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 36).map((e) => e.textContent.trim().slice(0, 30)) : [] }));
  ok(m.lado <= 1 && !m.fora.length, `${rot}: nada rola nem vaza para o lado`, m);
  ok(!m.toque.length, `${rot}: os botões com altura de toque`, m.toque);
  ok(!v.erros.length, `${rot}: nenhum erro de script`, v.erros);
  if (FOTOS) await v.page.screenshot({ path: path.join(FOTOS, `saidas-${nome}-${largura}.png`), fullPage: false });
}
async function com(perfil, largura, rota, rot, fn) {
  let v;
  try { v = await abrir(perfil, largura, rota); await fn(v); } catch (e) { total++; falhas++; console.log(`  ✗ ${rot}: ERRO no roteiro: ${e && e.message}`); } finally { if (v) await v.ctx.close(); }
}

async function prova(largura) {
  const cel = largura < 700, L = `${largura} px`;
  await com("local", largura, { tela: "saidas" }, `${L} local`, async (v) => {
    await conferir(v, `${L} local`, "local", largura, cel
      ? ["Hoje: o Carlos Moreira saiu com carta, com os 2 filhos; a Ana Paula Moreira saiu com carta. 2 cargos ficaram vagos.", "saídas · nov", "cargos vagos", "carta pelo aplicativo · 25/11", "Carta ›", "Pedir a carta por alguém"]
      : ["Saídas de Vila Nova", "pelo aplicativo, na hora; aqui você acompanha · 25/11/2026", "Hoje, 25/11: o Carlos Moreira saiu com carta, levando os filhos Beatriz e Lucas; a Ana Paula Moreira saiu com carta.",
        "Os cargos de tesoureiro de Vila Nova e professor dos Jovens (EBD) ficaram vagos.", "7 saídas em novembro", "2 cargos vagos", "com os 2 filhos menores", "junto com o pai", "15 anos", "a ficha fica guardada",
        "Ficaram vagos", "Pedir a carta por alguém"], ["Desligamentos"]);
    ok(await clicar(v.page, "Carta ›"), `${L} local: a carta abre`);
    await conferir(v, `${L} carta`, "carta", largura, cel ? ["Baixar", "Compartilhar", "CARTA DE MUDANÇA", "Belém - PA"]
      : ["CARTA DE MUDANÇA", "Pedida por", "Débora Lima, secretaria de Vila Nova", "25/11/2026, às 10:12", "CARTA-2026-0287 · código M3D-8R2", "Imprimir de novo", "Baixar o PDF", "O que a carta leva", "diz no rodapé quem pediu"]);
  });
  await com("area", largura, { tela: "saidas" }, `${L} área`, async (v) => {
    await conferir(v, `${L} área`, "area", largura, ["9", "pelo aplicativo", "pela secretaria", "Como saiu: todas", "As 3 da Área 2", "Novembro de 2026", "Sílvia Matos", "Gérson Lima", "Pedir a carta por alguém"]
      .concat(cel ? ["pela secretaria · Vila Nova · 12/11"] : ["Saídas da Área 2", "a área acompanha as 3 congregações; ninguém confirma · 25/11/2026", "+ 2 filhos menores", "sem carta"]), ["Beatriz Moreira"]);
    await clicar(v.page, "Como saiu: todas"); await clicar(v.page, "Abandono");
    const t = await texto(v.page);
    ok(t.includes("Gérson Lima") && !t.includes("Sílvia Matos"), `${L} área: o filtro do jeito`, t);
    await clicar(v.page, "Novembro de 2026"); await clicar(v.page, "Outubro de 2026");
    ok(v.pedidos.some((p) => p.q === "?mes=2026-10"), `${L} área: o mês vai ao servidor`, v.pedidos);
  });
  await com("geral", largura, { tela: "saidas" }, `${L} Geral`, async (v) => {
    await conferir(v, `${L} Geral`, "geral", largura, ["27", "Área 1", "Área 2", "Cartas pedidas pela secretaria", "Ver quem pediu ›", "O abandono continua com a Geral"]
      .concat(cel ? ["11 pelo aplicativo · 2 pela secretaria · 1 abandono"] : ["Saídas da Igreja toda", "ninguém confirma: a Geral acompanha por área · 25/11/2026", "Falecimento"]));
    ok(await clicar(v.page, "Ver quem pediu"), `${L} Geral: abre quem pediu`);
    await conferir(v, `${L} quem pediu`, "pedidas", largura, ["Sebastião Freitas", "Osvaldo Brito", "Pedir a carta por alguém"].concat(cel
      ? ["Canaã dos Carajás - PA · Elias Prado", "sem e-mail"] : ["em novembro · a congregação, a área ou a Geral pediu", "Elias Prado · Área 2", "25/11 15:40", "sem e-mail na ficha", "Sem prova, mas com trilha"]));
  });
  await com("local", largura, { tela: "pedirPorAlguem", membroId: null }, `${L} pedir`, async (v) => {
    const { page } = v;
    await page.type('#membrosRaiz input[type="search"]', "Maria");
    await pausa(400); await calmo(page); await pausa(200);
    await page.evaluate(() => document.querySelector("#membrosRaiz .busca li button").click());
    await calmo(page); await pausa(300);
    await conferir(v, `${L} pedir`, "pedir", largura, ["Maria José Cardoso", "matrícula 1.208 · 79 anos · Senhoras · não usa o aplicativo", "Ela pediu pessoalmente, aqui na secretaria", "não precisa de papel nem de prova",
      "Para qual cidade ela vai?", "Ela sai do rol de membros de Vila Nova hoje, 25/11/2026", "Não tinha cargo: nada fica vago", "Ela recebe um aviso no e-mail da ficha", "Pedir a carta e imprimir"].concat(cel
      ? ["Fica registrado: Débora Lima, 25/11/2026, às"] : ["para quem não sabe usar o aplicativo · Congregação Vila Nova · ela veio à secretaria · 25/11/2026", "membro em comunhão", "Quem pediu", "fica registrado sozinho",
        "Débora Lima, secretaria de Vila Nova", "Filhos menores que saem junto: nenhum.", "A partir de 25/12/2026, os dados começam a ser apagados, aos poucos", "Ela leva a carta impressa, com o histórico"]));
    await page.type("#cidade-da-carta", "Lugar que não existe");
    await clicar(page, "Pedir a carta e imprimir");
    ok(!v.pedidos.some((p) => p.metodo === "POST") && (await texto(page)).includes("Escolha a cidade e o estado da lista"), `${L} pedir: a cidade fora da lista não pede`);
    await page.evaluate(() => { const c = document.getElementById("cidade-da-carta"); c.value = ""; });
    await page.type("#cidade-da-carta", "belem - pa");
    await pausa(200);
    await clicar(page, "Pedir a carta e imprimir");
    await pausa(400); await calmo(page);
    const post = v.pedidos.filter((p) => p.metodo === "POST");
    ok(post.length === 1 && JSON.stringify(post[0].corpo) === JSON.stringify({ membroId: 1208, destino: "Belém - PA", filhos: [] }), `${L} pedir: um pedido só, com a cidade certa`, post);
    ok(v.pedidos.some((p) => p.p === "/carta/9" && p.q === "?formato=pdf"), `${L} pedir: o PDF para imprimir`, v.pedidos);
    ok((await texto(page)).includes("CARTA DE MUDANÇA"), `${L} pedir: a carta abre`);
    ok(!v.erros.length, `${L} pedir: nenhum erro de script`, v.erros);
  });
  await com("sover", largura, { tela: "saidas" }, `${L} só vê`, async (v) => {
    const t = await texto(v.page);
    ok(t.includes("Carlos Moreira") && !t.includes("Pedir a carta por alguém"), `${L} só vê: a lista, sem o botão de pedir`, t);
  });
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({ executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "prova-saidas-")), args: ["--disable-gpu", "--no-first-run"] });
  try { for (const l of (process.env.LARGURAS || "1280,360,390,412").split(",").map(Number)) await prova(l); } finally { await nav.close(); await srv.fechar(); }
  console.log(`\nprova-saidas (as saídas na secretaria, #78): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
