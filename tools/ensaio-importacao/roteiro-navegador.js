// tools/ensaio-importacao/roteiro-navegador.js — o ensaio da importação dos membros (05/12/2026, #79) num navegador SEM CABEÇA, pela tela de
// verdade: a conta fictícia 900013 (Secretário Geral, sem e-mail e sem chave) entra, escolhe a massa em Membros → "Importar do sistema pago",
// confere a prévia com o gabarito do plantio e, só com --confirmar, confirma e espera os lotes até o fim. A confirmação reforçada (o 428) vem de
// uma chave de acesso cadastrada num AUTENTICADOR VIRTUAL do navegador, no mesmo caminho já provado da tools/vd4/prova-chave-acesso.js
// (cadastrar, sair, entrar pela chave, confirmar), e a chave é removida no fim. Roteiro do dia: docs/plano/ensaio-importacao-05-12.md (3.4 e 4).
//
// Uso (a senha das contas fictícias vem de SEED_SENHA ou do texto do semeador; nunca é mostrada):
//   node roteiro-navegador.js                    só lê: entra, confere a conta e o estado da importação e abre a tela (não grava nada)
//   node roteiro-navegador.js --previa massa-homolog.csv --plantio plantio-homolog.json [--har ensaio-navegador.har]
//                                                a chave, a prévia e a conferência com o gabarito; depois descarta a prévia e remove a chave
//   ... --previa <csv> --plantio <json> --confirmar
//                                                a prévia, a conferência e, se tudo bater, a importação (UMA VEZ SÓ) até o último lote
//   --base <url>   a homologação (o padrão) ou um endereço local (localhost); qualquer outro é recusado
//   --prazo-min N  quanto esperar pelos lotes (padrão 60)
// O navegador é o Edge do Windows (NAVEGADOR = outro caminho), sempre com --disable-gpu.
//
// As proteções: só a homologação ou localhost; na homologação, só a 900013 (quem tem e-mail e nenhuma chave recebe o código já no login, e a
// homologação usa o mesmo serviço de e-mail da produção); todo pedido de código por e-mail é barrado no navegador e conta como FALHA; a prévia só
// com o estado vazio, e a importação só com a prévia igual ao gabarito; a chave cadastrada é removida no fim, também no Ctrl+C e com o navegador
// caído (a credencial fica só na memória deste processo para isso). O HAR (--har) só tem a rota da importação: o método, o endereço, o código, os
// tempos e o tamanho do corpo, sem corpo nem cabeçalho (sem a planilha e sem o token). Leia-o com ler-har.js.
"use strict";
const fs = require("fs");
const path = require("path");
const { lerHar, resumir } = require("./ler-har");

const HOMOLOGACAO = "white-grass-048208e0f-21.eastus2.6.azurestaticapps.net";
const LOCAIS = ["localhost", "127.0.0.1"];
const MATRICULA = 900013;
const ROTA_IMPORTACAO = /\/api\/importacao-membros(\/|\?|$)/;
const PEDIDO_DE_CODIGO = "*codigo/enviar*";
const APELIDO_DA_CHAVE = "Ensaio da importação (navegador sem cabeça)";

// ---------------------------------------------------------------------------------------------------------------------------------------------
// As partes sem navegador (testadas em testar-ferramentas.js)

/** a base aceita: a homologação, por https e com o nome exato, ou um endereço local; qualquer outro alvo é recusado */
function conferirAlvo(base) {
  let u;
  try { u = new URL(base); } catch { return { erro: `endereço inválido: ${base}` }; }
  const local = LOCAIS.includes(u.hostname);
  if (!local && !(u.protocol === "https:" && u.hostname === HOMOLOGACAO)) {
    return { erro: `só a homologação (${HOMOLOGACAO}) ou localhost; recusado: ${u.hostname}` };
  }
  return { base: u.origin, local };
}

/** nada de importação antes: nem feita, nem em andamento, nem prévia guardada */
function estadoVazio(estado) {
  return !!estado && estado.feita === false && !estado.emAndamento && !estado.importacao;
}

const codigosDosAvisos = (resumo) => (resumo.avisosGerais || []).map((a) => a.codigo).sort();

/** a prévia de verdade contra o gabarito do plantio: tudo exato, menos as possíveis repetidas (pelo menos as do gabarito) */
function conferirPrevia(resumo, g) {
  if (!Array.isArray(g.avisosGerais) || !g.primeiraMatriculaNova) {
    throw new Error("o plantio não tem os avisos gerais nem o primeiro número novo: gere a massa com --maior-matricula-sistema");
  }
  const avisos = codigosDosAvisos(resumo);
  const esperados = [...g.avisosGerais].sort();
  return [
    { nome: `o total (${g.total})`, ok: resumo.total === g.total, valor: resumo.total },
    { nome: `as de fora (${g.problemas})`, ok: resumo.problemas === g.problemas, valor: resumo.problemas },
    { nome: `as que entram (${g.entram})`, ok: resumo.novas === g.entram, valor: resumo.novas },
    { nome: `com a próxima matrícula (${g.numeroNovo})`, ok: resumo.numeroNovo === g.numeroNovo, valor: resumo.numeroNovo },
    { nome: `as possíveis repetidas (pelo menos ${g.possivelRepetidaNoMinimo})`, ok: resumo.possivelRepetida >= g.possivelRepetidaNoMinimo, valor: resumo.possivelRepetida },
    { nome: `os avisos gerais (${esperados.join(", ")})`, ok: JSON.stringify(avisos) === JSON.stringify(esperados), valor: avisos.join(", ") },
    { nome: `o primeiro número novo (${g.primeiraMatriculaNova})`, ok: resumo.primeiraMatriculaNova === g.primeiraMatriculaNova, valor: resumo.primeiraMatriculaNova }
  ];
}

/** o tamanho do corpo pelo cabeçalho Content-Length (qualquer caixa); -1 se não veio */
function tamanhoPeloCabecalho(cabecalhos) {
  for (const [k, v] of Object.entries(cabecalhos || {})) if (k.toLowerCase() === "content-length" && /^\d+$/.test(String(v))) return Number(v);
  return -1;
}

/** só o que o HAR usa de cada evento do protocolo (Network.*): nada de corpo nem cabeçalho fica guardado, nem na memória */
function enxugarEvento(metodo, p) {
  switch (metodo) {
    case "Network.requestWillBeSent": {
      if (!ROTA_IMPORTACAO.test(p.request.url)) return null;
      const corpo = typeof p.request.postData === "string" ? Buffer.byteLength(p.request.postData) : tamanhoPeloCabecalho(p.request.headers);
      return { requestId: p.requestId, wallTime: p.wallTime, timestamp: p.timestamp, request: { url: p.request.url, method: p.request.method, bodySize: corpo } };
    }
    case "Network.requestWillBeSentExtraInfo": return { requestId: p.requestId, bodySize: tamanhoPeloCabecalho(p.headers) };
    case "Network.responseReceived": return { requestId: p.requestId, response: { status: p.response.status, timing: p.response.timing || null } };
    case "Network.loadingFinished": return { requestId: p.requestId, timestamp: p.timestamp };
    case "Network.loadingFailed": return { requestId: p.requestId, timestamp: p.timestamp };
    default: return null;
  }
}

/** o HAR (1.2) dos pedidos à rota da importação, montado dos eventos enxutos: o ler-har.js lê como lê o HAR exportado no F12 */
function montarHar(eventos) {
  const pedidos = new Map();
  const tamanhos = new Map();   // o ExtraInfo pode chegar antes do pedido
  for (const { metodo, params } of eventos) {
    if (!params) continue;
    const id = params.requestId;
    if (metodo === "Network.requestWillBeSent") {
      pedidos.set(id, { url: params.request.url, metodo: params.request.method, inicio: params.wallTime, ts: params.timestamp, corpo: params.request.bodySize, status: 0, espera: -1, fim: null });
    } else if (metodo === "Network.requestWillBeSentExtraInfo") {
      if (params.bodySize >= 0) tamanhos.set(id, params.bodySize);
    } else if (pedidos.has(id)) {
      const e = pedidos.get(id);
      if (metodo === "Network.responseReceived") {
        e.status = params.response.status;
        const t = params.response.timing;
        if (t && t.receiveHeadersEnd >= 0 && t.sendEnd >= 0) e.espera = t.receiveHeadersEnd - t.sendEnd;
      } else if (metodo === "Network.loadingFinished" || metodo === "Network.loadingFailed") {
        e.fim = params.timestamp;
      }
    }
  }
  const entries = [...pedidos.entries()].map(([id, e]) => {
    const corpo = e.corpo >= 0 ? e.corpo : (tamanhos.has(id) ? tamanhos.get(id) : -1);
    const total = e.fim != null ? Math.max(0, (e.fim - e.ts) * 1000) : 0;
    return {
      startedDateTime: new Date(e.inicio * 1000).toISOString(),
      time: total,
      request: { method: e.metodo, url: e.url, httpVersion: "", cookies: [], headers: [], queryString: [], headersSize: -1, bodySize: corpo },
      response: { status: e.status, statusText: "", httpVersion: "", cookies: [], headers: [], content: { size: -1, mimeType: "" }, redirectURL: "", headersSize: -1, bodySize: -1 },
      cache: {},
      timings: { send: 0, wait: e.espera >= 0 ? e.espera : 0, receive: 0 }
    };
  });
  entries.sort((a, b) => a.startedDateTime.localeCompare(b.startedDateTime));
  return { log: { version: "1.2", creator: { name: "roteiro-navegador.js (ensaio da importação)", version: "1" }, entries } };
}

/** a senha das contas fictícias: SEED_SENHA, ou o padrão lido como TEXTO do semeador (nunca require: ele grava no banco que a configuração
 *  local apontar, e ela pode ser a produção) */
function senhaDasContasDeTeste() {
  if (process.env.SEED_SENHA) return process.env.SEED_SENHA;
  const texto = fs.readFileSync(path.join(__dirname, "..", "..", "api", "scripts", "semear-homologacao.js"), "utf8");
  const m = /process\.env\.SEED_SENHA \|\| "([^"]+)"/.exec(texto);
  if (!m) throw new Error("defina SEED_SENHA (a senha das contas fictícias da semeadura)");
  return m[1];
}

function lerOpcoes(argv) {
  const valor = (n) => { const i = argv.indexOf("--" + n); return i >= 0 ? argv[i + 1] : undefined; };
  const op = {
    base: valor("base") || "https://" + HOMOLOGACAO,
    previa: valor("previa"),
    plantio: valor("plantio"),
    har: valor("har"),
    confirmar: argv.includes("--confirmar"),
    prazoMin: Number(valor("prazo-min") || 60)
  };
  if (op.confirmar && !op.previa) throw new Error("--confirmar só junto com --previa e --plantio (a prévia é feita e conferida na mesma vez)");
  if (op.previa && !op.plantio) throw new Error("--previa pede o --plantio (o gabarito)");
  if (!(op.prazoMin > 0)) throw new Error("--prazo-min: um número de minutos");
  return op;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// O navegador

const checks = [];
const ok = (nome, cond, detalhe = "") => { checks.push(!!cond); console.log(`${cond ? "OK   " : "FALHA"} ${nome}${detalhe !== "" ? "  — " + detalhe : ""}`); return !!cond; };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const hora = () => new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });
class Parada extends Error {}
const parar = (motivo) => { throw new Parada(motivo); };

function carregarPuppeteer() {
  const caminhos = [process.env.PUPPETEER_CORE, "puppeteer-core", path.join(__dirname, "..", "csp-e2e", "node_modules", "puppeteer-core")].filter(Boolean);
  for (const c of caminhos) { try { return require(c); } catch { /* o próximo */ } }
  throw new Error("puppeteer-core não encontrado: rode de dentro do repositório com tools/csp-e2e instalado, ou defina PUPPETEER_CORE");
}

async function abrirNavegador(puppeteer) {
  const args = ["--no-first-run", "--no-default-browser-check", "--disable-gpu", "--disable-dev-shm-usage", "--lang=pt-BR"];
  const executablePath = process.env.NAVEGADOR || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  // o Ctrl+C é nosso: a chave é removida antes de o navegador fechar
  return puppeteer.launch({ executablePath, headless: true, args, timeout: 90000, protocolTimeout: 180000, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
}

/** a página com o autenticador virtual, o bloqueio dos pedidos de código por e-mail e (se pedido) a coleta dos eventos de rede */
async function prepararPagina(browser, estado, { coletar }) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  page.on("pageerror", (e) => estado.errosJs.push(String(e).slice(0, 160)));
  page.on("dialog", (d) => { estado.dialogos.push(d.message().slice(0, 120)); d.dismiss().catch(() => {}); });
  const cdp = await page.createCDPSession();
  cdp.on("Fetch.requestPaused", (ev) => {
    estado.bloqueados.push(new URL(ev.request.url).pathname);
    cdp.send("Fetch.failRequest", { requestId: ev.requestId, errorReason: "BlockedByClient" }).catch(() => {});
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: PEDIDO_DE_CODIGO, requestStage: "Request" }] });
  if (coletar) {
    for (const m of ["Network.requestWillBeSent", "Network.requestWillBeSentExtraInfo", "Network.responseReceived", "Network.loadingFinished", "Network.loadingFailed"]) {
      cdp.on(m, (p) => { const params = enxugarEvento(m, p); if (params) estado.eventos.push({ metodo: m, params }); });
    }
    await cdp.send("Network.enable");
  }
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  return { page, cdp, authenticatorId };
}

/** entra com a senha; com chave cadastrada, a segunda etapa é automática (o autenticador virtual confirma sozinho) */
async function entrar(page, base, senha) {
  await page.goto(base + "/", { waitUntil: "networkidle2", timeout: 120000 });
  await page.waitForSelector("#matriculaPainel", { visible: true, timeout: 20000 }).catch(async () => {
    await page.evaluate(() => { const a = Array.from(document.querySelectorAll("a, button")).find((el) => /acessar meu painel/i.test(el.textContent || "")); if (a) a.click(); });
    await page.waitForSelector("#matriculaPainel", { visible: true, timeout: 30000 });
  });
  await page.type("#matriculaPainel", String(MATRICULA));
  await page.type("#senhaPainel", senha);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => (document.querySelector("#gradeModulos") && document.querySelector("#gradeModulos").children.length > 0)
    || document.querySelector("#resultadoLogin").textContent
    || (document.querySelector("#cxSegundoFator").style.display === "block" && document.querySelector("#btnUsarChaveAcesso").style.display === "none"), { timeout: 120000 }).catch(() => {});
  await dormir(1500);
  return page.evaluate(() => ({
    entrou: !!(document.querySelector("#gradeModulos") && document.querySelector("#gradeModulos").children.length),
    segundaEtapa: document.querySelector("#cxSegundoFator").style.display === "block",
    msg: (document.querySelector("#resultadoLogin").textContent || "").trim().slice(0, 160)
  }));
}

const lerJson = (page, caminho) => page.evaluate(async (c) => {
  const t = sessionStorage.getItem("authToken");
  const r = await fetch(c, { headers: { "x-auth-token": t, Authorization: "Bearer " + t } });
  return { status: r.status, corpo: await r.json().catch(() => null) };
}, caminho);
const postarJson = (page, caminho, corpo) => page.evaluate(async (c, b) => {
  const t = sessionStorage.getItem("authToken");
  const r = await fetch(c, { method: "POST", headers: { "Content-Type": "application/json", "x-auth-token": t, Authorization: "Bearer " + t }, body: JSON.stringify(b) });
  return { status: r.status, corpo: await r.json().catch(() => null) };
}, caminho, corpo);

/** o que a tela da importação mostra agora (roda na página). Só dentro da raiz do Membros: a casca tem outros campos de arquivo escondidos */
function lerTela() {
  const raiz = document.getElementById("membrosRaiz");
  if (!raiz) return { arquivo: false, lido: false, conferir: false, caixa: false, confirmar: "", confirmarLigado: false, andamento: "", resultado: false, erro: "" };
  const txt = (el) => ((el && el.textContent) || "").replace(/\s+/g, " ").trim();
  const botoes = Array.from(raiz.querySelectorAll("button"));
  const botao = (re) => botoes.find((b) => re.test(txt(b)));
  // o aviso de erro da tela, o erro ao carregar o estado ou a recusa da casca ao abrir o Membros
  const erro = raiz.querySelector(".aviso.erro, .erro[role=alert], .aviso-recusa");
  const confirmar = botao(/^Confirmar e trazer/);
  return {
    arquivo: !!raiz.querySelector('input[type="file"][accept*=".csv"]'),
    lido: Array.from(raiz.querySelectorAll(".etq.verde")).some((e) => txt(e) === "lido"),
    conferir: !!botao(/^Conferir os números/),
    caixa: !!raiz.querySelector("label.marcar input[type=checkbox]"),
    confirmar: confirmar ? txt(confirmar) : "",
    confirmarLigado: !!confirmar && !confirmar.disabled,
    andamento: txt(raiz.querySelector("p.andamento")),
    resultado: !!botao(/Baixar a lista do que aconteceu/),
    erro: erro ? txt(erro).slice(0, 200) : ""
  };
}

/** espera a tela chegar a um ponto, perguntando ao DOM aos poucos (nada de pedido a mais à API na janela medida) */
async function esperarTela(page, condicao, prazoMs, rotulo, estado, aCada) {
  const fim = Date.now() + prazoMs;
  let ultimoAviso = 0;
  for (;;) {
    if (estado.interrompido) parar("interrompido (Ctrl+C)");
    const t = await page.evaluate(lerTela);
    if (condicao(t)) return t;
    if (t.erro) return t;
    if (aCada && Date.now() - ultimoAviso >= 30000) { ultimoAviso = Date.now(); aCada(t); }
    if (Date.now() > fim) parar(`a tela não chegou a "${rotulo}" em ${Math.round(prazoMs / 60000)} min`);
    await dormir(2000);
  }
}

async function clicarBotao(page, re) {
  const feito = await page.evaluate((fonte) => {
    const re = new RegExp(fonte);
    const raiz = document.getElementById("membrosRaiz");
    const b = raiz && Array.from(raiz.querySelectorAll("button")).find((x) => re.test(((x.textContent) || "").replace(/\s+/g, " ").trim()));
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }, re.source);
  if (!feito) parar(`o botão /${re.source}/ não está na tela (ou está desligado)`);
}

/** remove as chaves da conta e confere que não sobrou nenhuma. Só roda depois de o roteiro conferir que a conta começou SEM chave: então
 *  qualquer chave que houver é a deste roteiro (mesmo que a lista tenha falhado logo depois do cadastro) */
async function removerChaves(page) {
  const antes = await lerJson(page, "/api/chaves-acesso");
  const lista = antes.corpo && Array.isArray(antes.corpo.chaves) ? antes.corpo.chaves : null;
  if (!lista) return { ok: false, motivo: `a lista das chaves não veio (${antes.status})` };
  const status = [];
  for (const k of lista) status.push((await postarJson(page, "/api/chaves-acesso/remover", { chaveId: k.chaveId })).status);
  const depois = await lerJson(page, "/api/chaves-acesso");
  const restam = depois.corpo && Array.isArray(depois.corpo.chaves) ? depois.corpo.chaves.length : null;
  return { ok: restam === 0, removidas: lista.length, status, restam };
}

/** o navegador caiu com a chave ativa: um navegador novo recebe a mesma credencial (só na memória), entra pela chave e a remove */
async function recuperarERemover(puppeteer, base, senha, credencial) {
  const browser = await abrirNavegador(puppeteer);
  try {
    const estado = { errosJs: [], dialogos: [], bloqueados: [], eventos: [], interrompido: false };
    const { page, cdp, authenticatorId } = await prepararPagina(browser, estado, { coletar: false });
    // o contador da chave só pode subir: a credencial guardada é de logo depois do cadastro, e a chave já foi usada depois disso
    await cdp.send("WebAuthn.addCredential", { authenticatorId, credential: { ...credencial, signCount: (credencial.signCount || 0) + 1000 } });
    const e = await entrar(page, base, senha);
    if (!e.entrou) return { ok: false, motivo: "não entrou pela chave: " + JSON.stringify(e) };
    return removerChaves(page);
  } finally { await browser.close().catch(() => {}); }
}

async function principal() {
  const op = lerOpcoes(process.argv.slice(2));
  const alvo = conferirAlvo(op.base);
  if (alvo.erro) { console.error("RECUSADO: " + alvo.erro); process.exit(2); }
  const base = alvo.base;
  const gabarito = op.previa ? JSON.parse(fs.readFileSync(op.plantio, "utf8")).gabarito : null;
  if (op.previa && !fs.existsSync(op.previa)) throw new Error("a massa não existe: " + op.previa);
  const senha = senhaDasContasDeTeste();
  const puppeteer = carregarPuppeteer();
  const modo = op.confirmar ? "a prévia e a importação" : op.previa ? "a prévia (sem importar)" : "só a leitura";
  console.log(`${hora()}  roteiro do navegador: ${modo}, em ${base}, com a ${MATRICULA}`);

  const estado = { errosJs: [], dialogos: [], bloqueados: [], eventos: [], interrompido: false };
  process.on("SIGINT", () => { estado.interrompido = true; console.log("\nCtrl+C: o roteiro para no próximo passo (a chave é removida antes de sair)"); });
  let browser = await abrirNavegador(puppeteer);
  let page = null, cdp = null, autenticadorId = null, chaveTalvez = false, credencial = null, previaGuardada = null;
  try {
    const p = await prepararPagina(browser, estado, { coletar: true });
    page = p.page;
    cdp = p.cdp;
    autenticadorId = p.authenticatorId;

    // 1) entra com a senha: sem chave e sem e-mail, entra direto (fator NENHUM)
    const e1 = await entrar(page, base, senha);
    if (e1.segundaEtapa && !e1.entrou) parar("a conta pediu a segunda etapa (tem chave ou e-mail): nada foi clicado; veja a 3.4 do roteiro");
    if (!ok("1) entrou com a senha", e1.entrou, e1.msg)) parar("não entrou");
    const c1 = await lerJson(page, "/api/chaves-acesso");
    const conta = c1.corpo || {};
    const limpa = conta.sucesso && conta.fator && conta.fator.via === "NENHUM" && Array.isArray(conta.chaves) && conta.chaves.length === 0 && !conta.emailMascarado;
    ok("   a conta está sem chave e sem e-mail (fator NENHUM)", limpa, JSON.stringify({ via: conta.fator && conta.fator.via, chaves: conta.chaves && conta.chaves.length, email: !!conta.emailMascarado }));

    // 2) o estado da importação
    const est = await lerJson(page, "/api/importacao-membros");
    const e = est.corpo || {};
    console.log(`   o estado da importação: feita=${e.feita} emAndamento=${!!e.emAndamento} situacao=${e.importacao ? e.importacao.situacao : "nenhuma"}`);
    const vazio = estadoVazio(e);
    if (op.previa) {
      if (!limpa) parar("a conta não está limpa: a chave só se cadastra numa conta sem chave e sem e-mail");
      if (!ok("2) nenhuma importação nem prévia guardada", vazio, est.status)) parar("a homologação já tem importação ou prévia: desfaça antes (item 7 do roteiro)");
    }

    // 3) a chave no autenticador virtual, no caminho provado: cadastrar, sair, entrar pela chave
    if (op.previa) {
      await page.evaluate((apelido) => { window.pedirTexto = async () => apelido; }, APELIDO_DA_CHAVE);
      chaveTalvez = true;   // daqui em diante a limpeza do fim confere as chaves, mesmo que o cadastro pareça ter falhado
      await page.evaluate(async () => { await cadastrarChaveAcessoAcao(); await new Promise((r) => setTimeout(r, 1500)); });   // eslint-disable-line no-undef
      await page.evaluate(() => { window.pedirTexto = async () => null; });   // depois disso, nenhum pedido de texto responde (nem um código)
      const c2 = await lerJson(page, "/api/chaves-acesso");
      // a conta começou sem chave: a única chave que houver agora é a deste roteiro (o nome pode voltar encurtado pelo servidor)
      const unica = c2.corpo && Array.isArray(c2.corpo.chaves) && c2.corpo.chaves.length === 1;
      const cred = await p.cdp.send("WebAuthn.getCredentials", { authenticatorId: p.authenticatorId });
      credencial = cred.credentials[0] || null;
      if (!ok("3) a chave cadastrada no autenticador virtual", unica && !!credencial, c2.status)) parar("a chave não foi cadastrada");
      await page.evaluate(() => sessionStorage.clear());
      const e2 = await entrar(page, base, senha);
      const c3 = await lerJson(page, "/api/chaves-acesso");
      const via = c3.corpo && c3.corpo.fator ? c3.corpo.fator.via : null;
      if (!ok("   saiu e entrou de novo pela chave (fator CHAVE)", e2.entrou && via === "CHAVE", JSON.stringify({ entrou: e2.entrou, via }))) parar("não entrou pela chave");
    }

    // 4) a tela "Importar do sistema pago"
    await page.evaluate(() => abrirMembrosCasca({ tela: "importar" }));   // eslint-disable-line no-undef
    const t0 = await esperarTela(page, (t) => t.arquivo || t.caixa || t.resultado || !!t.andamento, 120000, "a tela da importação", estado);
    ok("4) a tela da importação abriu", t0.arquivo || t0.caixa || t0.resultado || !!t0.andamento, t0.erro || (t0.arquivo ? "no passo do arquivo" : t0.resultado ? "no resultado" : "no meio"));
    if (!op.previa) {
      ok("   a tela pede o arquivo quando nada foi feito", !vazio || t0.arquivo, vazio ? "nada feito" : "já há importação ou prévia");
      // o coletor dos tempos visto num navegador de verdade: o GET do estado está no HAR, com o código e a espera
      const lidos = lerHar(JSON.stringify(montarHar(estado.eventos))).filter((x) => x.metodo === "GET" && x.acao === "estado");
      ok("   o HAR do navegador tem o GET do estado, com 200 e a espera", lidos.some((x) => x.status === 200 && x.esperaMs > 0), JSON.stringify(lidos.map((x) => [x.status, x.esperaMs])));
      return;
    }

    // 5) a prévia: escolher o arquivo já manda a planilha (o POST /previa)
    const inicioPrevia = Date.now();
    const input = await page.$('#membrosRaiz input[type="file"][accept*=".csv"]');
    if (!input) parar("o campo do arquivo não está na tela");
    await input.uploadFile(path.resolve(op.previa));
    const t1 = await esperarTela(page, (t) => t.lido, 10 * 60000, "a prévia lida", estado);
    if (!ok("5) a prévia foi lida", t1.lido, t1.erro || `${Math.round((Date.now() - inicioPrevia) / 1000)} s`)) parar("a prévia não saiu");
    const est2 = await lerJson(page, "/api/importacao-membros");
    const imp = est2.corpo && est2.corpo.importacao;
    if (!imp || imp.situacao !== "PREVIA" || !imp.resumo) parar("a prévia não ficou guardada");
    previaGuardada = imp.importacaoId;
    const conferencia = conferirPrevia(imp.resumo, gabarito);
    for (const c of conferencia) ok("   " + c.nome, c.ok, String(c.valor));
    const bate = conferencia.every((c) => c.ok);
    await clicarBotao(page, /^Conferir os números/);
    const t2 = await esperarTela(page, (t) => t.caixa, 60000, "os números e o confirmar", estado);
    ok("   o passo dos números, com o confirmar", t2.caixa && !!t2.confirmar, t2.confirmar || t2.erro);
    // marca "Conferi os números" (a caixa pode estar escondida pelo estilo: o clique vai pelo DOM) e o confirmar tem de ligar
    await page.evaluate(() => { const c = document.querySelector("#membrosRaiz label.marcar input[type=checkbox]"); if (c && !c.checked) c.click(); });
    const t2b = await esperarTela(page, (t) => t.confirmarLigado, 15000, "o confirmar ligado", estado);
    ok("   marcada a caixa, o confirmar liga", t2b.confirmarLigado, t2b.confirmar || t2b.erro);

    if (!op.confirmar) {
      // sem --confirmar: a prévia sai (a planilha sai do sistema) e o estado volta a vazio
      const d = await postarJson(page, "/api/importacao-membros/descartar", { importacaoId: previaGuardada });
      const est3 = await lerJson(page, "/api/importacao-membros");
      if (ok("6) a prévia descartada; nada ficou guardado", d.status === 200 && estadoVazio(est3.corpo), d.status)) previaGuardada = null;
      return;
    }
    if (!bate) parar("a prévia não bate com o gabarito: a importação NÃO foi confirmada; a prévia ficou guardada para conferir na tela (a lista diz o motivo)");

    // 6) confirmar (o 428 é confirmado pela chave) e os lotes até o fim, pela própria tela
    console.log(`${hora()}  confirmando: ${t2.confirmar}`);
    await clicarBotao(page, /^Confirmar e trazer/);
    const inicioLotes = Date.now();
    const t3 = await esperarTela(page, (t) => t.resultado, op.prazoMin * 60000, "o resultado", estado, (t) => console.log(`${hora()}  ${t.andamento || "esperando…"}`));
    previaGuardada = null;
    if (!ok("6) a importação chegou ao fim pela tela", t3.resultado, t3.erro || `${Math.round((Date.now() - inicioLotes) / 60000 * 10) / 10} min`)) parar("a importação parou: " + (t3.erro || "sem resultado"));
    const est4 = await lerJson(page, "/api/importacao-membros");
    const fim = est4.corpo || {};
    const res = fim.importacao && fim.importacao.resumo && fim.importacao.resumo.resultado;
    ok("   a importação consta como feita", fim.feita === true, JSON.stringify({ feita: fim.feita, situacao: fim.importacao && fim.importacao.situacao }));
    ok(`   as importadas (${gabarito.entram})`, !!res && res.importadas === gabarito.entram, res ? res.importadas : "sem resultado");
    ok(`   as de fora (${gabarito.problemas})`, !!res && res.fora === gabarito.problemas, res ? res.fora : "sem resultado");
  } catch (err) {
    if (err instanceof Parada) ok("o roteiro parou: " + err.message, false);
    else { ok("erro do roteiro: " + String(err && err.message || err).split("\n")[0], false); }
  } finally {
    // a chave sai sempre: a conta começou sem chave, então toda chave dela agora é deste roteiro (mesmo que a lista tenha falhado logo depois
    // do cadastro); com o navegador caído, um navegador novo recebe a credencial (só na memória) e a remove
    if (chaveTalvez) {
      const motivo = (err) => ({ ok: false, motivo: String((err && err.message) || err).split("\n")[0] });
      if (!credencial) {
        try { credencial = (await cdp.send("WebAuthn.getCredentials", { authenticatorId: autenticadorId })).credentials[0] || null; } catch { /* o navegador caiu */ }
      }
      let r = null;
      try { r = await removerChaves(page); } catch (err) { r = motivo(err); }
      if (!r.ok && credencial) {
        await browser.close().catch(() => {});
        browser = null;
        try { r = await recuperarERemover(puppeteer, base, senha, credencial); } catch (err) { r = motivo(err); }
      }
      if (!ok("a chave do ensaio removida (a conta volta a não ter chave)", r && r.ok, JSON.stringify(r))) {
        console.log(`\n!!! A CHAVE DA ${MATRICULA} FICOU ATIVA e a conta não tem e-mail: ninguém entra com ela até remover. Recuperação (só na homologação):`);
        console.log("!!! no portal do Azure, editor de consultas do ieadespa-homolog (NUNCA na produção):");
        console.log(`!!!   UPDATE dbo.ChavesAcesso SET Ativa = 0, RemovidaEm = SYSUTCDATETIME() WHERE MembroId = ${MATRICULA} AND Ativa = 1;`);
        console.log("!!! ou um deploy da homologação (a semeadura zera as chaves das contas de teste).");
      }
    }
    if (previaGuardada) console.log(`(a prévia ${previaGuardada} ficou guardada: confira na tela e descarte lá, ou confirme)`);
    ok("nenhum pedido de código por e-mail saiu do navegador", estado.bloqueados.length === 0, estado.bloqueados.join(", "));
    ok("nenhum aviso do navegador (alert/confirm)", estado.dialogos.length === 0, estado.dialogos.join(" | "));
    ok("zero erro de JavaScript na página", estado.errosJs.length === 0, estado.errosJs.slice(0, 3).join(" | "));
    if (browser) await browser.close().catch(() => {});
    // os tempos ficam aqui, no finally: os passos acima terminam com return (e uma parada também tem de deixar o HAR)
    const har = montarHar(estado.eventos);
    if (op.har) { fs.writeFileSync(op.har, JSON.stringify(har, null, 1)); console.log(`HAR (sem corpo nem cabeçalho): ${op.har}`); }
    if (op.previa) console.log(JSON.stringify(resumir(lerHar(JSON.stringify(har))), null, 2));
  }
}

if (require.main === module) {
  principal()
    .then(() => {
      const falhas = checks.filter((c) => !c).length;
      console.log(`\n${checks.length - falhas}/${checks.length} verificações OK`);
      process.exit(falhas ? 1 : 0);
    })
    .catch((e) => { console.error("erro do roteiro:", e && e.message ? e.message : e); process.exit(2); });
}

module.exports = { conferirAlvo, estadoVazio, conferirPrevia, enxugarEvento, montarHar, lerOpcoes, HOMOLOGACAO, MATRICULA };
