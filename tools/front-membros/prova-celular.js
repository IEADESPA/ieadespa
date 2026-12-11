// prova-celular.js — issue #163 (regra dele de 11/12/2026: toda função do notebook chega ao celular). Abre a casca de app/ e o build de verdade
// de app/svelte no Edge sem tela (sempre com --disable-gpu), com a CSP final, no celular de 360 e de 412 px, e prova cada CAMINHO NOVO do Membros:
// a Geral, a área, a congregação, quem só vê (pessoas_ver) e o membro comum. As rotas de Membros respondem com dados de mentira nos formatos reais
// (dados-celular.js) e cada pedido fica gravado: o roteiro confere o que a tela mostra E o que ela manda ao servidor. O resto da casca usa a API
// simulada do equipamento da CSP (tools/csp-e2e). Em cada página: nenhum erro de script e nenhuma rolagem para o lado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-membros/prova-celular.js     (PUPPETEER_CORE = a pasta do puppeteer-core; LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos)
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

// as sessões de mentira (as permissões do modelo da CSP; o nível muda o que cada tela mostra)
const semPessoas = modelo.permissoes.filter((p) => p !== "pessoas");
const PERFIS = {
  geral: { authNome: "João da Silva", authPermissoes: modelo.permissoes, authMatricula: "700002", authNivel: "GLOBAL", authGeral: "1" },
  area: { authNome: "Marta Teste Área", authPermissoes: modelo.permissoes, authMatricula: "700003", authNivel: "AREA", authGeral: "0" },
  local: { authNome: "Paulo Teste Local", authPermissoes: modelo.permissoes, authMatricula: "700004", authNivel: "CONGREGACAO", authGeral: "0" },
  sover: { authNome: "Silas Teste Só Vê", authPermissoes: [...semPessoas, "pessoas_ver"], authMatricula: "700005", authNivel: "GLOBAL", authGeral: "1" },
  membro: { authNome: "Rute Teste Membro", authPermissoes: [], authMatricula: "4501", authNivel: "", authGeral: "0" }
};

let nav, srv;
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** abre a casca como `perfil`, no celular de `largura` px; `ir` = a rota de Membros (ou "minhavida") */
async function abrir(perfil, largura, ir, mexer) {
  const estado = novoEstado();
  if (mexer) mexer(estado);
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: largura, height: 800, isMobile: largura < 700, hasTouch: largura < 700 });
  const erros = [];
  page.on("pageerror", (e) => erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    let corpo = null;
    try { corpo = req.postData() ? JSON.parse(req.postData()) : null; } catch (_) { corpo = req.postData(); }
    const r = u.pathname.startsWith("/api/") ? responder(estado, req.method(), u, corpo) : null;
    if (!r) { req.continue(); return; }
    req.respond({ status: r.status || 200, contentType: r.tipo || "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: r.texto !== undefined ? r.texto : JSON.stringify(r.corpo) });
  });
  const s = PERFIS[perfil];
  const sessao = { authToken: `tok-${perfil}-simulado`, authNome: s.authNome, authPermissoes: JSON.stringify(s.authPermissoes), authMatricula: s.authMatricula, authNivel: s.authNivel, authGeral: s.authGeral };
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((x) => {
    try { localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1"); } catch (e) { }
    if (!sessionStorage.getItem("__p")) { for (const k in x) if (x[k]) sessionStorage.setItem(k, x[k]); sessionStorage.setItem("__p", "1"); }
  }, sessao);
  await page.goto(srv.url + "/index.html", { waitUntil: "load" });
  await calmo(page);
  if (ir === "minhavida") await page.evaluate(() => mostrarSubAbaMeupainel("minhavida"));
  else {
    await page.evaluate(() => entrarModulo("membresia"));
    await calmo(page);
    if (ir) await page.evaluate((r) => abrirMembrosCasca(r), ir);
  }
  await calmo(page);
  await pausa(300);
  await calmo(page);
  return { page, ctx, erros, estado };
}
// o texto como está no código (o innerText traz o MAIÚSCULO do CSS); "~" no começo = contém, em vez de começa com (o avatar vem antes do nome)
const visivel = (page, seletor, comeco) => page.evaluate((sel, c) => [...document.querySelectorAll(sel)].some((b) => b.offsetParent !== null
  && (c.startsWith("~") ? (b.textContent || "").replace(/\s+/g, " ").trim().includes(c.slice(1)) : (b.textContent || "").replace(/\s+/g, " ").trim().startsWith(c))), seletor, comeco);
async function clicar(page, seletor, comeco) {
  const achou = await page.evaluate((sel, c) => {
    const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim();
    const b = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null && (c.startsWith("~") ? t(x).includes(c.slice(1)) : t(x).startsWith(c)));
    if (b) b.click();
    return !!b;
  }, seletor, comeco);
  await calmo(page);
  await pausa(150);
  return achou;
}
const textoTela = (page) => page.evaluate(() => (document.getElementById("membrosRaiz") || document.body).innerText + "\n" + (document.getElementById("mvFicha") || document.body).innerText);
const semRolagemLado = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const pediu = (estado, caminho, trecho = "") => estado.pedidos.some((p) => p.caminho === caminho && p.busca.includes(trecho));
// leva o texto (o elemento mais de dentro que começa com ele) ao meio da tela, para a foto
const rolarPara = (page, texto) => page.evaluate((t) => {
  const el = [...document.querySelectorAll("#membrosRaiz *, #mvFicha *")].filter((x) => x.offsetParent !== null && (x.textContent || "").replace(/\s+/g, " ").trim().startsWith(t)).pop();
  if (el) el.scrollIntoView({ block: "center" });
}, texto);
async function foto(s, nome, largura) { if (FOTOS) await s.page.screenshot({ path: path.join(FOTOS, `${nome}-${largura}.png`), fullPage: false }); }
async function fim(s, rotulo) {
  ok(await semRolagemLado(s.page), `${rotulo}: nenhuma rolagem para o lado`);
  ok(!s.erros.length, `${rotulo}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

// ---------------------------------------------------------------- o painel
async function painel(largura) {
  const rot = `painel ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "painel" });
  // 1. a congregação: a área e a Geral escolhem (o notebook tem o chip no cabeçalho)
  ok(await visivel(s.page, ".painel .esc button.botao", "Sede administrativa"), `${rot}: o chip da congregação aparece`);
  await foto(s, "painel-congregacao", largura);
  ok(await clicar(s.page, ".painel .esc button.botao", "Sede administrativa"), `${rot}: abre a lista das congregações`);
  ok(await clicar(s.page, ".painel .esc li button", "Jardim"), `${rot}: escolhe Jardim das Flores`);
  ok(pediu(s.estado, "/pessoas", "congregacaoId=8"), `${rot}: o painel pede o resumo de Jardim das Flores`, s.estado.pedidos.filter((p) => p.caminho === "/pessoas").map((p) => p.busca));
  // 2. "Mostrar": quantidade ou porcentagem (o notebook tem na gaveta "Ajustar os gráficos")
  ok(await visivel(s.page, ".painel .esc button.botao", "Mostrar: Quantidade"), `${rot}: o chip "Mostrar: Quantidade" aparece`);
  ok(await clicar(s.page, ".painel .esc button.botao", "Mostrar: Quantidade"), `${rot}: abre o "Mostrar"`);
  ok(await clicar(s.page, ".painel .esc li button", "Porcentagem"), `${rot}: escolhe Porcentagem`);
  ok(await s.page.evaluate(() => [...document.querySelectorAll(".painel .legenda strong")].some((x) => /%$/.test(x.innerText.trim()))), `${rot}: a legenda do gráfico passa a mostrar a porcentagem`);
  // 3. os avisos: todos, e o filtro "Só o que eu preciso resolver" × "Tudo da Igreja"
  ok(await visivel(s.page, ".painel button", "Ver todos os avisos"), `${rot}: "Ver todos os avisos" aparece`);
  ok(await clicar(s.page, ".painel button", "Ver todos os avisos"), `${rot}: abre todos os avisos`);
  ok(await visivel(s.page, ".painel button", "Tudo da Igreja"), `${rot}: o filtro "Tudo da Igreja" aparece`);
  ok(await clicar(s.page, ".painel button", "Tudo da Igreja"), `${rot}: escolhe "Tudo da Igreja"`);
  ok((await textoTela(s.page)).includes("sem CPF no rol"), `${rot}: o aviso que não é "meu" (sem CPF) aparece`);
  await rolarPara(s.page, "Tudo da Igreja");
  await foto(s, "painel-avisos", largura);
  await fim(s, rot);
}

// quem só vê (pessoas_ver, #147): sem a pílula da fila (o notebook não tem a fila) e com os avisos que são para acompanhar
async function soVe(largura) {
  const rot = `painel ${largura} (só vê)`;
  const s = await abrir("sover", largura, { tela: "painel" });
  const pilulas = await s.page.evaluate(() => [...document.querySelectorAll(".pilulas-topo button")].map((b) => b.innerText.trim()));
  ok(pilulas.length === 3 && !pilulas.some((p) => p.startsWith("Fila")), `${rot}: as pílulas não têm a Fila (Painel, Pessoas, Transferências)`, pilulas);
  ok(await clicar(s.page, ".painel button", "Ver todos os avisos"), `${rot}: "Ver todos os avisos" abre`);
  ok(await clicar(s.page, ".painel button", "Tudo da Igreja"), `${rot}: escolhe "Tudo da Igreja"`);
  ok((await textoTela(s.page)).includes("sem CPF no rol"), `${rot}: vê os avisos de acompanhar (sem CPF)`);
  await foto(s, "sover-painel", largura);
  await fim(s, rot);
}

// ---------------------------------------------------------------- a lista e a ficha
async function pessoas(largura) {
  const rot = `pessoas ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "pessoas" });
  ok(await visivel(s.page, ".pessoas .esc button.botao", "Ordem: Nome"), `${rot}: o chip "Ordem: Nome" aparece`);
  await foto(s, "pessoas-ordem", largura);
  ok(await clicar(s.page, ".pessoas .esc button.botao", "Ordem: Nome"), `${rot}: abre a ordem`);
  ok(await clicar(s.page, ".pessoas .esc li button", "Matrícula"), `${rot}: escolhe Matrícula`);
  ok(pediu(s.estado, "/pessoas", "ordem=matricula&direcao=asc"), `${rot}: a lista é pedida pela matrícula, crescente`);
  ok(await clicar(s.page, ".pessoas .esc button.botao", "Ordem: Matrícula"), `${rot}: abre a ordem de novo`);
  ok(await clicar(s.page, ".pessoas .esc li button", "Matrícula"), `${rot}: escolhe Matrícula de novo`);
  ok(pediu(s.estado, "/pessoas", "ordem=matricula&direcao=desc"), `${rot}: a mesma coluna de novo inverte (decrescente), como o cabeçalho do notebook`);
  await fim(s, rot);
}
async function ficha(largura) {
  const rot = `ficha ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "ficha", id: 4101, secao: "resumo" });
  // os botões do alto (Editar, Transferência, Senha para entrar) cabem na tela: nenhum cortado na borda
  const botoes = await s.page.evaluate(() => [...document.querySelectorAll(".botoes-cel button")].map((b) => ({ t: b.innerText.trim(), dir: Math.round(b.getBoundingClientRect().right) })));
  ok(botoes.length === 3 && botoes.every((b) => b.dir <= largura), `${rot}: Editar, Transferência e Senha para entrar cabem na tela`, botoes);
  ok(await visivel(s.page, ".sv h3, .sv h2, .sv strong, .sv span", "Dados pessoais"), `${rot}: o cartão "Dados pessoais" aparece no resumo`);
  ok(await visivel(s.page, ".sv h3, .sv h2, .sv strong, .sv span", "Vida espiritual"), `${rot}: o cartão "Vida espiritual" aparece no resumo`);
  ok(await clicar(s.page, ".sv button", "Mostrar"), `${rot}: o "Mostrar" do CPF (só a Geral) aparece e é tocado`);
  ok(pediu(s.estado, "/pessoas/4101", "ver=cpf"), `${rot}: pede o CPF inteiro ao servidor`);
  ok((await textoTela(s.page)).includes("123.456.789-09"), `${rot}: o CPF inteiro aparece`);
  await rolarPara(s.page, "Dados pessoais");
  await foto(s, "ficha-dados-pessoais", largura);
  await fim(s, rot);
}

// ---------------------------------------------------------------- a fila, o completar e as repetidas
async function fila(largura) {
  const rot = `fila ${largura} (local)`;
  const s = await abrir("local", largura, { tela: "fila" });
  ok(await visivel(s.page, ".fila h2, .fila h3, .fila strong", "Entraram sozinhos hoje"), `${rot}: "Entraram sozinhos hoje" aparece`);
  await rolarPara(s.page, "Entraram sozinhos hoje");
  await foto(s, "fila-entraram", largura);
  ok(await clicar(s.page, ".fila button", "~Elias Teste Sozinho"), `${rot}: toca em quem entrou sozinho`);
  ok(pediu(s.estado, "/pessoas", "matricula=4201"), `${rot}: abre a ficha dele (matrícula 4201)`);
  await fim(s, rot);
}
async function completar(largura) {
  const rot = `completar ${largura} (local)`;
  const s = await abrir("local", largura, { tela: "completar", matricula: 4401, congregacaoId: null });
  ok(await visivel(s.page, ".completar button", "Pular esta"), `${rot}: "Pular esta" aparece`);
  await rolarPara(s.page, "Pular esta");
  await foto(s, "completar-pular", largura);
  ok(await clicar(s.page, ".completar button", "Pular esta"), `${rot}: toca em "Pular esta"`);
  ok(pediu(s.estado, "/arrolamento/ficha", "matricula=4402"), `${rot}: abre a próxima ficha (4402)`);
  ok((await textoTela(s.page)).includes("Lucas Teste Arrol"), `${rot}: a próxima ficha aparece`);
  await fim(s, rot);
}
async function repetidas(largura) {
  const rot = `repetidas ${largura} (área)`;
  const s = await abrir("area", largura, { tela: "repetidas", aba: "parecidas" });
  ok(await visivel(s.page, ".rep button.filtro", "Marcadas"), `${rot}: os filtros das duplas aparecem`);
  await foto(s, "repetidas-filtros", largura);
  ok(await clicar(s.page, ".rep button.filtro", "Marcadas"), `${rot}: escolhe "Marcadas"`);
  const t = await textoTela(s.page);
  ok(t.includes("Helena Teste") && !t.includes("Gabriel Teste"), `${rot}: só a dupla marcada fica na lista`);
  await fim(s, rot);
}

// ---------------------------------------------------------------- as carteirinhas e a minha vida
async function carteirinhas(largura) {
  const rot = `carteirinhas ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "carteirinhas", congregacaoId: null });
  ok(await visivel(s.page, ".pilha h4, .pilha h3", "Modelos guardados"), `${rot}: os "Modelos guardados" aparecem`);
  ok(!(await visivel(s.page, ".pilha button", "Editar o modelo")), `${rot}: "Editar o modelo" continua só no computador (a exceção dele)`);
  await rolarPara(s.page, "Modelos guardados");
  await foto(s, "carteirinhas-guardados", largura);
  ok(await clicar(s.page, ".pilha button", "Usar este modelo"), `${rot}: toca em "Usar este modelo"`);
  ok(s.estado.pedidos.some((p) => p.metodo === "POST" && p.caminho === "/carteirinhas/ativar/54"), `${rot}: o pedido de usar o modelo guardado vai ao servidor`);
  await fim(s, rot);
}
// a importação do sistema pago (só a Geral): no passo 2, as listas e o "Baixar"; no resultado, a trilha e o "Baixar"
async function importarPrevia(largura) {
  const rot = `importar, os números ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "importar" });
  ok(await visivel(s.page, ".imp h2", "Matrícula a acertar (2)"), `${rot}: a lista "Matrícula a acertar" aparece`);
  ok(pediu(s.estado, "/importacao-membros/lista", "filtro=acertar"), `${rot}: a lista é lida do servidor`);
  ok((await textoTela(s.page)).includes("Otávio Teste Planilha"), `${rot}: a pessoa da lista aparece, com o número que recebe`);
  ok(await clicar(s.page, ".imp button", "Ver as 1"), `${rot}: abre as possíveis repetidas`);
  ok((await textoTela(s.page)).includes("Quitéria Teste Planilha"), `${rot}: a possível repetida aparece`);
  await rolarPara(s.page, "Matrícula a acertar");
  await foto(s, "importar-numeros", largura);
  ok(await clicar(s.page, ".imp button", "Baixar a lista, sem CPF"), `${rot}: toca em "Baixar a lista, sem CPF"`);
  ok(pediu(s.estado, "/importacao-membros/lista.csv", "importacaoId=9"), `${rot}: a lista sem CPF é pedida ao servidor`);
  ok(await visivel(s.page, ".imp button", "Confirmar e trazer"), `${rot}: o "Confirmar" continua lá`);
  await fim(s, rot);
}
async function importarFeita(largura) {
  const rot = `importar, o resultado ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "importar" }, (e) => { e.importacaoFeita = true; });
  ok(await visivel(s.page, ".imp h2", "A trilha"), `${rot}: a trilha aparece`);
  ok((await textoTela(s.page)).includes("importou"), `${rot}: a trilha diz quem importou`);
  await rolarPara(s.page, "A trilha");
  await foto(s, "importar-trilha", largura);
  ok(await clicar(s.page, ".imp button", "Baixar a lista do que aconteceu"), `${rot}: toca em "Baixar a lista do que aconteceu"`);
  ok(pediu(s.estado, "/importacao-membros/lista.csv", "importacaoId=9"), `${rot}: a lista é pedida ao servidor`);
  await fim(s, rot);
}

// o notebook continua como era (os pedaços que passaram a servir aos dois: o lugar do painel, o filtro dos avisos, a 4ª coluna da fila, os cartões
// da ficha, os modelos guardados, as listas e a trilha da importação)
async function notebook() {
  const rot = "notebook 1280 (Geral)";
  let s = await abrir("geral", 1280, { tela: "painel" });
  ok(await visivel(s.page, ".painel .esc button.botao", "Sede administrativa"), `${rot}: o chip da congregação no cabeçalho`);
  ok(await visivel(s.page, ".painel button", "Ajustar os gráficos"), `${rot}: "Ajustar os gráficos" (a gaveta)`);
  ok(!(await visivel(s.page, ".painel .esc button.botao", "Mostrar:")), `${rot}: o chip "Mostrar" é só do celular`);
  ok(await visivel(s.page, ".painel .avisos-col button", "Tudo da Igreja"), `${rot}: o filtro dos avisos na coluna da direita`);
  ok(!(await visivel(s.page, ".painel button", "Ver todos os avisos")), `${rot}: "Ver todos os avisos" é só do celular`);
  await fim(s, `${rot}, painel`);
  s = await abrir("geral", 1280, { tela: "fila" });
  ok((await s.page.evaluate(() => document.querySelectorAll(".fila .quadro > section.col").length)) === 4, `${rot}: a fila com as 4 colunas`);
  ok(await visivel(s.page, ".fila .quadro button", "~Elias Teste Sozinho"), `${rot}: quem entrou sozinho na 4ª coluna`);
  await fim(s, `${rot}, fila`);
  s = await abrir("geral", 1280, { tela: "ficha", id: 4101, secao: "resumo" });
  ok(await visivel(s.page, ".sv button", "Mostrar"), `${rot}: o "Mostrar" do CPF na ficha`);
  await fim(s, `${rot}, ficha`);
  s = await abrir("geral", 1280, { tela: "carteirinhas", congregacaoId: null });
  ok(await visivel(s.page, ".pilha button", "Editar o modelo") && await visivel(s.page, ".pilha button", "Usar este modelo"), `${rot}: editar e usar o modelo`);
  await fim(s, `${rot}, carteirinhas`);
  s = await abrir("geral", 1280, { tela: "importar" });
  ok(await visivel(s.page, ".imp .cab span", "Pessoa"), `${rot}: a tabela da matrícula a acertar com o cabeçalho`);
  await fim(s, `${rot}, importar`);
}

const PARTES_VIDA = ["Família", "Vida espiritual", "Na igreja", "Contato", "Transferências", "Escola Bíblica"];
async function minhaVida(largura) {
  const rot = `minha vida ${largura} (membro)`;
  const s = await abrir("membro", largura, "minhavida");
  const pilulas = await s.page.evaluate(() => [...document.querySelectorAll("#mvFicha nav.pilulas button")].map((b) => b.innerText.trim()));
  for (const p of PARTES_VIDA) ok(pilulas.some((x) => x.startsWith(p)), `${rot}: a pílula "${p}" aparece`, pilulas);
  ok(await clicar(s.page, "#mvFicha nav.pilulas button", "Transferências"), `${rot}: toca em "Transferências"`);
  ok(await s.page.evaluate(() => { const b = [...document.querySelectorAll("#mvFicha nav.pilulas button")].find((x) => x.innerText.trim().startsWith("Transferências")); return !!b && b.getAttribute("aria-current") === "page"; }),
    `${rot}: a pílula "Transferências" fica marcada`);
  ok(await visivel(s.page, "#mvFicha button", "Pedir a transferência"), `${rot}: o pedido de transferência aparece`);
  await s.page.evaluate(() => document.querySelector("#mvFicha nav.pilulas button[aria-current='page']")?.scrollIntoView({ inline: "center", block: "nearest" }));
  await foto(s, "minhavida-transferencias", largura);
  await fim(s, rot);
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-membros-cel-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
  });
  const so = process.env.SO ? process.env.SO.split(",") : null;
  const provas = { painel, soVe, pessoas, ficha, fila, completar, repetidas, carteirinhas, importarPrevia, importarFeita, minhaVida };
  try {
    if (!so || so.includes("notebook")) { console.log("notebook (1280 px)"); try { await notebook(); } catch (e) { falhas++; total++; console.log(`  ✗ notebook: ERRO no roteiro: ${e && e.message}`); } }
    for (const largura of [360, 412]) {
      for (const [nome, f] of Object.entries(provas)) {
        if (so && !so.includes(nome)) continue;
        console.log(`${nome} (${largura} px)`);
        try { await f(largura); } catch (e) { falhas++; total++; console.log(`  ✗ ${nome} ${largura}: ERRO no roteiro: ${e && e.message}`); }
      }
    }
  } finally {
    await nav.close();
    await srv.fechar();
  }
  console.log(`\nprova-celular (os caminhos novos do Membros no celular, #163): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
