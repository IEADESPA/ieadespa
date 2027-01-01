// prova-fila.js — a fila de cadastros do Membros (Svelte) depois do 409, no Edge sem tela (sempre com --disable-gpu): a casca de app/ e o build de
// verdade de app/svelte, com a CSP final; /api/pre-cadastros responde com dados de mentira nos formatos reais (api/shared/preCadastroDb.js) e grava
// cada pedido; o resto da casca usa a API simulada do equipamento da CSP (tools/csp-e2e). No notebook (1280 px) e no celular (390 px). Prova:
//  1. o 409 "já foi resolvido" (outra pessoa aceitou ou descartou no meio): o cartão sai da fila e o recado fica à vista no lugar dele, fora do
//     cartão, até abrir outro (o portão de 11/12/2026, M-4: antes, o recado sumia junto com o cartão);
//  2. o 409 "os dados foram guardados" (#156): o cartão continua aberto com o recado; o "Completar e aceitar" de novo manda a versão NOVA da lista
//     e entra no rol.
//  3. o Cadastro rápido (#278) com tudo preenchido, também em 360 px: a tela não promete a entrada sozinha, o botão e o resultado dizem que vai para a
//     fila e o que falta (a resposta sai da regra de verdade do servidor, api/shared/preCadastro.js).
//  4. quem entrou sozinho (#281), também em 360 px: os 7 dias à vista, com o total e o "hoje" que o servidor conta; a faixa não promete e-mail; se a
//     leitura falha, a tela não diz zero e oferece tentar de novo.
//  5. a fila com 60 e com 210 pendentes (o I-2 do portão da #281), na Geral, na área e na local, em 1280 e 360 px: o menu e a tela com o mesmo número, o
//     "Ver mais" de 50 em 50 pelo teclado, com o foco no primeiro que chegou, sem repetir nem pular quando alguém é atendido no meio.
//  6. quem vem pelo site (#100) espera o aceite, na Geral, na área e na local, em 1280 e 360 px: o cartão abre à vista com os dados para conferir (o CPF
//     mascarado), o "Aceitar" sem campo para completar, o cadastro falso recusado em três toques e o foco no próximo da lista.
//  7. descartar vários do site de uma vez (#338): escolher tocando ou pelos botões, escolher o motivo e confirmar, quem ficou, o 409, e a área sem o botão; e
//     a marca "conferir com atenção" no cartão e no cadastro aberto.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-membros/prova-fila.js        (PUPPETEER_CORE = a pasta do puppeteer-core; sem ela, tools/csp-e2e/node_modules; LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos; APP=<pasta app/ de outra versão>)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const { instrumento } = require(path.join(EQUIP, "instrumento.js"));
const modelo = require(path.join(EQUIP, "modelo-respostas.json"));
const regras = require(path.join(__dirname, "..", "..", "api", "shared", "preCadastro.js"));
const { MSG } = regras;
const RAIZ = process.env.APP || path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 400)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};

// a Secretaria Geral de mentira (a mesma sessão simulada da casca)
const PERFIL = { authToken: "tok-geral-simulado", authNome: "João da Silva", authPermissoes: JSON.stringify(modelo.permissoes), authMatricula: "700002", authNivel: "GLOBAL", authGeral: "1" };
const PERFIS = { geral: PERFIL, area: { ...PERFIL, authNome: "Marta Teste Área", authNivel: "AREA", authGeral: "0" }, local: { ...PERFIL, authNome: "Paulo Teste Local", authNivel: "CONGREGACAO", authGeral: "0" } };
const TETO = Number(process.env.TETO) || 1000;   // o da api/shared/preCadastroDb.js; antes do I-2, 50
const cartao = (id, nome, versao) => ({
  preCadastroId: id, origem: "SECRETARIA", congregacaoId: 7, congregacao: "Vila Nova", nome, cpfMascarado: "***.456.789-**", email: null, telefone: null,
  dataNascimento: null, sexo: "F", situacao: "PENDENTE", pendencias: [{ codigo: "FALTA_NASCIMENTO", rotulo: "Falta a data de nascimento", quem: "a secretaria" }],
  matricula: null, repetido: null, criadoEm: "2026-12-10T13:00:00Z", decididoEm: null, versao, podeResolver: true, pedidoPessoa: null
});

// a API da fila: `fila` é a lista de agora; `completar(corpo)` diz a resposta do servidor e pode mudar a fila (o que outra pessoa ou o servidor fez)
function apiFila(estado) {
  return (metodo, u, corpo) => {
    estado.pedidos.push({ metodo, caminho: u.pathname, corpo, caixa: u.searchParams.get("caixa") });
    if (metodo === "GET" && u.pathname === "/api/pre-cadastros") {
      // a versão de antes da #281 pedia "aceitos": recebe a mesma gente, sem a conta de hoje
      const caixa = u.searchParams.get("caixa"), dentro = estado.sozinhos || { itens: [], total: 0, hoje: 0 };
      if (estado.falha === caixa && Number(u.searchParams.get("porPagina")) > 1) return { status: 500, corpo: { sucesso: false, mensagem: "Erro interno." } };
      const n = Math.min(Number(u.searchParams.get("porPagina")) || 30, TETO);
      if (caixa === "descartados") return { corpo: { itens: (estado.descartados || []).slice(0, n), total: (estado.descartados || []).length } };
      if (caixa === "fila") return { corpo: { itens: estado.fila.slice(0, n), total: estado.fila.length } };
      return { corpo: caixa === "sozinhos" ? { ...dentro, itens: dentro.itens.slice(0, n) } : { itens: dentro.itens, total: dentro.total } };
    }
    if (u.pathname === "/api/transferencias") return { corpo: { congregacoes: [{ congregacaoId: 8, nome: "Monte Sião Teste", areaNome: "Área 1" }, { congregacaoId: 9, nome: "Peniel Teste", areaNome: "Área 2" }] } };   // as abertas
    if (metodo === "GET" && u.pathname === "/api/pessoas") return { corpo: { sucesso: true, congregacoes: [{ congregacaoId: 7, nome: "Vila Nova" }], matriculasLiberadas: true } };
    if (metodo === "POST" && u.pathname === "/api/pre-cadastros") {
      const pendencias = regras.pendenciasComRotulo(regras.pendenciasSemBanco(regras.lerEntrada(corpo).dados, { hojeISO: "2026-12-28" }));
      // o líder recebe outra forma (resultadoParaQuemLancou, em api/PreCadastros): as pendências na raiz, sem o preCadastro
      if (estado.lider) return { corpo: { sucesso: true, preCadastroId: 903, situacao: "NA_FILA", pendencias, mensagem: "O pré-cadastro foi para a fila da secretaria da congregação." } };
      return { corpo: { sucesso: true, preCadastroId: 903, situacao: pendencias.length ? "PENDENTE" : "ACEITO", matricula: pendencias.length ? null : 4321, preCadastro: { pendencias } } };
    }
    if (metodo === "POST" && u.pathname === "/api/pre-cadastros/varios/descartar") return estado.varios(corpo);
    const m = /^\/api\/pre-cadastros\/(\d+)\/(completar|aceitar|descartar)$/.exec(u.pathname);
    if (metodo === "POST" && m) return estado.completar(Number(m[1]), corpo, m[2]);
    return { status: 404, corpo: { sucesso: false, mensagem: "Ação inválida." } };
  };
}

let nav, srv;
async function abrir(disp, estado) {
  const [largura, altura] = { notebook: [1280, 800], celular: [390, 796], "celular de 360": [360, 740] }[disp];
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: largura, height: altura, isMobile: largura < 700, hasTouch: largura < 700 });
  const erros = [];
  page.on("pageerror", (e) => erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text()); });
  const responder = apiFila(estado);
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    const daTela = u.pathname.startsWith("/api/pre-cadastros") || (u.pathname === "/api/pessoas" && u.searchParams.get("lista") === "congregacoes") || (u.pathname === "/api/transferencias" && u.searchParams.has("destinos"));
    if (!daTela) { req.continue(); return; }
    let corpo = null;
    try { corpo = req.postData() ? JSON.parse(req.postData()) : null; } catch (_) { corpo = req.postData(); }
    const r = responder(req.method(), u, corpo);
    req.respond({ status: r.status || 200, contentType: "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: JSON.stringify(r.corpo) });
  });
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((s) => {
    try { localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1"); } catch (e) { }
    if (!sessionStorage.getItem("__p")) { for (const k in s) sessionStorage.setItem(k, s[k]); sessionStorage.setItem("__p", "1"); }
  }, PERFIS[estado.perfil || "geral"]);
  await page.goto(srv.url + "/index.html", { waitUntil: "load" });
  await calmo(page);
  await page.evaluate(() => entrarModulo("membresia"));
  await calmo(page);
  // a fila: no notebook, o item "Fila de cadastros" do menu do Membros na barra da esquerda; no celular, a pílula "Fila" do alto
  const foi = await page.evaluate((cel) => {
    const alvo = cel ? [...document.querySelectorAll("button")].find((b) => b.offsetParent !== null && (b.innerText || "").trim().startsWith("Fila") && !(b.innerText || "").includes("cadastros"))
      : [...document.querySelectorAll("#membrosMenuRaiz button.item")].find((b) => (b.innerText || "").trim().startsWith("Fila de cadastros"));
    if (alvo) alvo.click();
    return !!alvo;
  }, disp !== "notebook");
  // o módulo chega pela rede, e a página pode ficar calma antes dele: espera a tela da Fila montada, e não um tempo
  await page.waitForSelector(".fila .regra", { timeout: 15000 }).catch(() => null);
  await calmo(page);
  // os erros contam da fila em diante (o painel, a tela de entrada do Membros, lê o resumo da API simulada da CSP, que não tem esse formato)
  erros.length = 0;
  return { page, ctx, erros, foi };
}
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);
const texto = (page) => page.evaluate(() => document.body.innerText);
async function clicarTexto(page, comeco, dentro = "body") {
  const achou = await page.evaluate((c, d) => {
    const raiz = document.querySelector(d) || document.body;
    const b = [...raiz.querySelectorAll("button")].find((x) => x.offsetParent !== null && (x.innerText || "").trim().startsWith(c));
    if (b) b.click();
    return !!b;
  }, comeco, dentro);
  await calmo(page);
  return achou;
}
const painelAberto = (page) => page.evaluate(() => !!document.querySelector("section.resolver"));
// o recado está à vista e fora do cartão (do painel de resolver)?
const recadoForaDoCartao = (page, recado) => page.evaluate((r) => {
  const el = [...document.querySelectorAll(".fila *")].find((x) => x.children.length === 0 && (x.innerText || "").includes(r));
  if (!el) return { visivel: false, dentroDoCartao: false };
  const caixa = el.getBoundingClientRect();
  return { visivel: el.offsetParent !== null && caixa.width > 0 && caixa.height > 0, dentroDoCartao: !!el.closest("section.resolver") };
}, recado);

async function provarJaResolvido(disp) {
  const nome = "Débora Teste Fila";
  const estado = { pedidos: [], fila: [cartao(901, nome, "1001")], completar: () => { estado.fila = []; return { status: 409, corpo: { sucesso: false, mensagem: MSG.JA_RESOLVIDO } }; } };
  const s = await abrir(disp, estado);
  ok(s.foi, `${disp}: a fila de cadastros abre pelo menu`);
  ok(await clicarTexto(s.page, nome), `${disp}: o cartão de ${nome} abre`);
  ok(await painelAberto(s.page), `${disp}: o painel de resolver aparece`);
  ok(await clicarTexto(s.page, "Completar e aceitar", "section.resolver"), `${disp}: "Completar e aceitar"`);
  await new Promise((r) => setTimeout(r, 400)); await calmo(s.page);
  const r = await recadoForaDoCartao(s.page, MSG.JA_RESOLVIDO);
  ok(!(await painelAberto(s.page)), `${disp}: outra pessoa já resolveu (409): o cartão sai da fila e o painel fecha`);
  ok(r.visivel && !r.dentroDoCartao, `${disp}: o recado "${MSG.JA_RESOLVIDO}" continua à vista, fora do cartão (M-4)`, r);
  ok((await texto(s.page)).includes(nome), `${disp}: o recado diz de quem era o cadastro`);
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, `fila-ja-resolvido-${disp}.png`) });
  ok(!s.erros.length, `${disp}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

async function provarGuardado(disp) {
  const nome = "Raquel Teste Fila";
  const estado = { pedidos: [], fila: [cartao(902, nome, "2001")], tentativa: 0 };
  estado.completar = (_id, corpo) => {
    estado.tentativa++;
    if (estado.tentativa === 1) { estado.fila = [cartao(902, nome, "2002")]; return { status: 409, corpo: { sucesso: false, mensagem: MSG.GUARDADO_OCUPADA } }; }
    estado.fila = [];
    return corpo && corpo.versao === "2002" ? { corpo: { sucesso: true, situacao: "ACEITO", matricula: 4321 } } : { status: 409, corpo: { sucesso: false, mensagem: MSG.MUDOU } };
  };
  const s = await abrir(disp, estado);
  ok(await clicarTexto(s.page, nome), `${disp}: o cartão de ${nome} abre`);
  ok(await clicarTexto(s.page, "Completar e aceitar", "section.resolver"), `${disp}: "Completar e aceitar"`);
  await new Promise((r) => setTimeout(r, 400)); await calmo(s.page);
  const r = await recadoForaDoCartao(s.page, MSG.GUARDADO_OCUPADA);
  ok(await painelAberto(s.page), `${disp}: os dados foram guardados (409): o cartão continua aberto (#156)`);
  ok(r.visivel && r.dentroDoCartao, `${disp}: o recado "os dados foram guardados" aparece no cartão`, r);
  ok(await clicarTexto(s.page, "Completar e aceitar", "section.resolver"), `${disp}: "Completar e aceitar" de novo`);
  await new Promise((r2) => setTimeout(r2, 400)); await calmo(s.page);
  const posts = estado.pedidos.filter((p) => p.metodo === "POST");
  ok(posts.length === 2 && posts[0].corpo.versao === "2001" && posts[1].corpo.versao === "2002", `${disp}: a 2ª tentativa manda a versão nova da lista`, posts.map((p) => p.corpo && p.corpo.versao));
  ok(!(await painelAberto(s.page)) && (await texto(s.page)).includes("matrícula 4321"), `${disp}: entrou no rol (o aviso da matrícula) e o painel fecha`);
  ok(!s.erros.length, `${disp}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

async function provarRapido(disp, lider = false) {
  const foto = async (page, nome) => { if (process.env.FOTOS) await page.screenshot({ path: path.join(process.env.FOTOS, `rapido-${nome}-${disp.replace(/ /g, "-")}.png`), fullPage: true }); };
  const estado = { pedidos: [], fila: [], lider };
  const s = await abrir(disp, estado);
  ok(await clicarTexto(s.page, "Cadastro rápido", ".fila"), `${disp}: o Cadastro rápido abre pela fila`);
  const campos = ["Ana Teste Rápido", "1990-05-10", "529.982.247-25", "ana@exemplo.invalid", "(00) 98888-0000"];
  const n = await s.page.evaluate((v) => {
    const c = [...document.querySelectorAll(".rapido input:not([type=checkbox])")];
    c.forEach((x, i) => { x.value = v[i] ?? ""; x.dispatchEvent(new Event("input", { bubbles: true })); });
    document.querySelector(".rapido input[type=checkbox]").click();
    return c.length;
  }, campos);
  await calmo(s.page);
  ok(n === campos.length, `${disp}: os 5 campos de escrever`, n);
  const antes = await s.page.evaluate(() => document.querySelector(".rapido").innerText.replace(/\s+/g, " "));
  ok(!/entra sozinh/i.test(antes), `${disp}: não promete que a pessoa entra sozinha`);
  ok(antes.includes("A secretaria de Vila Nova confere e aceita. A matrícula sai no aceite."), `${disp}: diz quem aceita e quando sai a matrícula (o aprovado)`, antes);
  await foto(s.page, "form");
  await s.page.evaluate(() => document.querySelector(".rapido form").scrollIntoView({ block: "end" }));
  await foto(s.page, "botao");
  ok(await s.page.evaluate(() => {
    const b = [...document.querySelectorAll(".rapido form button")].find((x) => (x.innerText || "").trim().startsWith("Enviar"));
    return !!b && b.scrollWidth <= b.clientWidth && document.documentElement.scrollWidth <= window.innerWidth;
  }), `${disp}: o botão cabe e a página não rola para o lado`);
  ok(await clicarTexto(s.page, "Enviar para a fila", ".rapido"), `${disp}: o botão "Enviar para a fila"`);
  const depois = await s.page.evaluate(() => document.querySelector(".rapido").innerText.replace(/\s+/g, " "));
  ok(depois.includes("Está na fila de cadastros. Falta o sexo; falta o estado civil."), `${disp}: o resultado diz que está na fila e o que falta`, depois);
  ok(estado.pedidos.filter((p) => p.metodo === "POST").length === 1, `${disp}: um envio só`);
  await foto(s.page, "resultado");
  ok(!s.erros.length, `${disp}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

// o relógio da página é fixo: 04/10/2026, 12h em Belém (tools/csp-e2e/instrumento.js)
async function provarSozinhos(disp) {
  const dentro = (id, nome, decididoEm) => ({ ...cartao(id, nome, "1"), origem: "SITE", situacao: "ACEITO", pendencias: [], matricula: 4000 + id, criadoEm: decididoEm, decididoEm });
  const itens = [dentro(311, "Elias Teste Sozinho", "2026-10-04T14:00:00Z"), dentro(312, "Fabiana Teste da Noite", "2026-10-04T01:30:00Z"),   // 22h30 do dia 3 em Belém
    dentro(313, "Gustavo Teste Dois Dias", "2026-10-02T15:00:00Z"), dentro(314, "Helena Teste Três Dias", "2026-10-01T15:00:00Z"), dentro(315, "Igor Teste da Semana", "2026-09-28T12:00:00Z"),
    ...Array.from({ length: 55 }, (_, i) => dentro(400 + i, `Pessoa Teste ${i + 6}`, "2026-09-28T11:00:00Z"))];
  const estado = { pedidos: [], fila: [cartao(903, "Joana Teste Pendente", "1")], sozinhos: { itens, total: 60, hoje: 1 } };
  const s = await abrir(disp, estado);
  const foto = async (nome) => { if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, `sozinhos-${nome}-${disp.replace(/ /g, "-")}.png`), fullPage: true }); };
  const ler = (sel) => s.page.evaluate((x) => { const e = document.querySelector(x); return e ? e.innerText.replace(/\s+/g, " ").trim() : ""; }, sel);
  const linhas = () => s.page.evaluate(() => [...document.querySelectorAll(".fila .entraram .ent")].map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  await foto("fechado");
  const faixa = await ler(".fila .regra");
  ok(!/recebe[^.]*e-mail/i.test(faixa) && faixa.includes("a secretaria passa a matrícula"), `${disp}: a faixa diz que a secretaria passa a matrícula, sem prometer e-mail`, faixa);
  ok(faixa.includes("(nome, CPF, e-mail, nascimento, sexo, estado civil e congregação)") && faixa.includes("O Cadastro rápido sempre vai para a fila."), `${disp}: a faixa traz o mínimo do servidor e o caminho do Cadastro rápido`);
  const coluna = await s.page.evaluate(() => { const c = document.querySelector(".fila .entraram"); return c ? c.closest("section").querySelector("h2").innerText.replace(/\s+/g, " ").trim() : ""; });
  ok(coluna === "Entraram sozinhos ou pelo site em 7 dias 60", `${disp}: a coluna diz o período e o total`, coluna);
  const antes = await linhas();
  ok(antes.length === 3 && /matrícula 4311 · hoje$/.test(antes[0]) && /matrícula 4312 · ontem$/.test(antes[1]) && / · há 2 dias$/.test(antes[2]), `${disp}: os 3 mais novos, com a matrícula e o dia (às 22h30 de Belém ainda é o dia 3)`, antes);
  ok(await clicarTexto(s.page, "+ 57 mais em 7 dias", ".fila"), `${disp}: "+ 57 mais em 7 dias" abre a lista`);
  const abertos = await linhas();
  ok(abertos.length === 50 && /Igor Teste da Semana/.test(abertos[4] || ""), `${disp}: quem entrou há 6 dias continua à vista`, abertos.length);
  await foto("aberto");
  ok(await clicarTexto(s.page, "Ver mais 10", ".fila .entraram"), `${disp}: "Ver mais 10" traz os que faltavam`);
  const todos = await linhas();
  ok(todos.length === 60 && new Set(todos).size === 60 && /matrícula 4445 /.test(await s.page.evaluate(() => (document.activeElement.innerText || "").replace(/\s+/g, " "))), `${disp}: os 60, sem repetir, com o foco no primeiro que chegou`, todos.length);
  if (disp === "notebook") {
    const topo = await texto(s.page);
    ok(topo.includes("1 entrou sozinho ou pelo site hoje, 60 em 7 dias · 1 com pendência"), `${disp}: o subtítulo combina com a coluna`);
  } else {
    const caminho = await ler(".fila .esteira");
    ok(/^61 ao todo 60 sozinhos ou site em 7 dias 1 com pendência$/i.test(caminho), `${disp}: a esteira combina com a coluna`, caminho);
  }
  ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${disp}: a página não rola para o lado`);
  ok(!s.erros.length, `${disp}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

async function provarFalhaDosSozinhos(disp) {
  const estado = { pedidos: [], fila: [cartao(903, "Joana Teste Pendente", "1")], falha: "sozinhos" };
  const s = await abrir(disp, estado);
  const t = await s.page.evaluate(() => document.querySelector(".fila").innerText.replace(/\s+/g, " "));
  ok(t.includes("Não deu para ler quem entrou.") && !/0 (entraram )?sozinhos|0 em 7 dias|Ninguém nos últimos/i.test(t), `${disp}: sem a leitura, a tela diz que não leu, sem zero`, t);
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, `sozinhos-falha-${disp.replace(/ /g, "-")}.png`), fullPage: true });
  estado.falha = "";
  ok(await clicarTexto(s.page, "Tentar de novo", ".fila .entraram"), `${disp}: "Tentar de novo"`);
  ok((await s.page.evaluate(() => document.querySelector(".fila .entraram").innerText)).includes("Ninguém nos últimos 7 dias."), `${disp}: e lê`);
  await s.ctx.close();
}

async function provarDescartados(disp) {
  const doSite = (id, nome, extra) => ({ ...cartao(id, nome, "1"), origem: "SITE", email: "pessoa.teste@example.org", telefone: "91988881234", dataNascimento: "1988-04-12", ...extra });
  const fora = (id, nome, motivoDescarte, descartadoPor, decididoEm = "2026-10-04T13:00:00Z") => doSite(id, nome, { situacao: "DESCARTADO", pendencias: [], podeResolver: false, motivoDescarte, descartadoPor, decididoEm });
  const estado = { pedidos: [], perfil: "local", falha: "descartados", fila: [doSite(701, "Alice Teste do Site", { pendencias: regras.pendenciasComRotulo(["VEIO_DO_SITE"]) })],
    descartados: [fora(720, "Nair Teste Engano", "Cadastro falso", "Rute Teste Secretária"), { ...fora(721, "Caio Teste Menor", "Sem a autorização", "Rute Teste Secretária"), dataNascimento: "2013-03-03", email: null, telefone: null },
      ...Array.from({ length: 53 }, (_, i) => fora(730 + i, `Pessoa Teste ${i + 1}`, "Em dobro", null, "2026-10-02T13:00:00Z"))] };
  estado.completar = (id, corpo) => {
    estado.fila = [];
    estado.descartados = [fora(id, "Alice Teste do Site", corpo.motivo, "Paulo Teste Local"), ...estado.descartados];
    return { corpo: { sucesso: true, situacao: "DESCARTADO" } };
  };
  const s = await abrir(disp, estado);
  const ler = () => s.page.evaluate(() => { const e = document.querySelector(".fila .descartados"); return e ? { texto: e.innerText.replace(/\s+/g, " ").trim(), itens: [...e.querySelectorAll("li")].map((x) => x.innerText.replace(/\s+/g, " ").trim()), botoes: [...e.querySelectorAll("button")].map((x) => x.innerText.trim()) } : { texto: "", itens: [], botoes: [] }; });
  ok((await ler()).texto === "Descartados em 7 dias" && !estado.pedidos.some((p) => p.caixa === "descartados"), `${disp}: a lista vem fechada, e só se lê quando se abre`, await ler());
  await clicarTexto(s.page, "Descartados em 7 dias", ".fila");
  ok((await ler()).texto.includes("Não deu para ler os descartados."), `${disp}: se falha, a tela diz`);
  estado.falha = "";
  await clicarTexto(s.page, "Tentar de novo", ".fila .descartados");
  const v = await ler();
  ok(v.itens.length === 50 && /^Nair Teste Engano.*Cadastro falso · hoje, por Rute Teste Secretária.*nascimento 12\/04\/1988 · \(91\) 98888-1234 · pessoa\.teste@example\.org/.test(v.itens[0] || ""), `${disp}: o motivo, o dia, quem descartou e o contato`, v.itens[0]);
  ok(/^Caio Teste Menor \(13 anos\).*nascimento 03\/03\/2013 · Vila Nova$/.test(v.itens[1] || ""), `${disp}: o menor de idade, sem o celular e sem o e-mail`, v.itens[1]);
  ok(/Em dobro · há 2 dias pelo site/.test(v.itens[2] || ""), `${disp}: sem o nome de quem descartou, a linha não inventa`, v.itens[2]);
  ok(v.texto.includes("Mostrando os 50 mais novos de 55.") && v.texto.includes('Faça de novo pelo "Cadastro rápido".'), `${disp}: diz quantos são e como refazer`);
  ok(v.botoes.join("|") === "Esconder os descartados|Ver mais 5", `${disp}: só leitura: nenhum botão além do de esconder e do "Ver mais"`, v.botoes);
  ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${disp}: a página não rola para o lado`);
  if (process.env.FOTOS) await new Promise((r) => setTimeout(r, 5000));   // o aviso da falha sai da foto
  await s.page.evaluate(() => { document.querySelector(".fila .descartados")?.scrollIntoView({ block: "start" }); document.querySelectorAll("*").forEach((e) => { if (e.scrollTop > 0) e.scrollTop -= 110; }); });
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, `descartados-${disp.replace(/ /g, "-")}.png`) });
  estado.falha = "descartados"; await clicarTexto(s.page, "Ver mais 5", ".fila .descartados"); await calmo(s.page);
  ok((await ler()).itens.length === 50 && (await ler()).botoes.includes("Ver mais 5"), `${disp}: se o "Ver mais" falha, a lista fica e o botão continua`);
  estado.falha = ""; await clicarTexto(s.page, "Ver mais 5", ".fila .descartados"); await calmo(s.page);
  const t2 = await ler(), foco = await s.page.evaluate(() => [...document.querySelectorAll(".fila .descartados li")].indexOf(document.activeElement));
  ok(t2.itens.length === 55 && new Set(t2.itens).size === 55 && t2.botoes.length === 1 && !/Mostrando os/.test(t2.texto) && foco === 50, `${disp}: "Ver mais 5" traz o resto, com o foco no primeiro que chegou, e o botão sai`, [t2.itens.length, t2.botoes, foco]);
  for (const t of ["Alice Teste do Site"]) await clicarTexto(s.page, t, ".fila .card, .fila");
  for (const t of ["É cadastro falso", "Descartar"]) { await clicarTexto(s.page, t, "section.resolver"); await new Promise((r) => setTimeout(r, 400)); await calmo(s.page); }
  ok(/^Alice Teste do Site.*Cadastro falso · hoje, por Paulo Teste Local/.test((await ler()).itens[0] || ""), `${disp}: quem acaba de ser descartado aparece na lista aberta`, (await ler()).itens[0]);
  ok(!s.erros.length, `${disp}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

async function provarMuitos(disp, perfil, n) {
  const rot = `${n} pendentes, ${perfil}, ${disp}`;
  const gente = Array.from({ length: n }, (_, i) => ({ ...cartao(5000 + i, `Pessoa Teste ${String(i + 1).padStart(3, "0")}`, "1"), congregacao: "Vila Nova",
    ...(i < 5 ? { situacao: "CORRECAO", pendencias: [{ codigo: "EMAIL_REPETIDO", rotulo: "Este e-mail já está numa ficha", quem: "a secretaria local" }] } : {}) }));
  const estado = { pedidos: [], fila: gente, perfil };
  const s = await abrir(disp, estado);
  const ver = () => s.page.evaluate((cel) => {
    const limpo = (e) => (e ? e.innerText.replace(/\s+/g, " ").trim() : "");
    const menu = cel ? [...document.querySelectorAll("button")].find((b) => b.offsetParent !== null && /^Fila \d/.test(limpo(b))) : [...document.querySelectorAll("#membrosMenuRaiz button.item")].find((b) => limpo(b).startsWith("Fila de cadastros") || (b.textContent || "").trim().startsWith("Fila de cadastros"));
    const alto = cel ? limpo(document.querySelector(".fila .esteira .ouro")) : limpo(document.querySelector(".fila")).match(/([\d.]+) com pendência/)?.[1];
    const mais = document.querySelector('.fila [data-mais="fila"] button');
    return { menu: Number((menu ? menu.textContent : "").replace(/\D/g, "")), tela: Number(String(alto || "").replace(/\D/g, "")), ids: [...document.querySelectorAll(".fila .card")].map((e) => Number(e.dataset.id)),
      quantos: limpo(document.querySelector(".fila .quantos")), mais: limpo(mais), foco: document.activeElement.matches(".card") ? Number(document.activeElement.dataset.id) : document.activeElement === mais ? "ver mais" : document.activeElement.tagName,
      largura: document.documentElement.scrollWidth <= window.innerWidth, colunas: [...document.querySelectorAll(".fila .quadro h2")].map(limpo) };
  }, disp !== "notebook");
  const foto = async (nome) => { if (process.env.FOTOS && (perfil === "geral" || n === 60)) await s.page.screenshot({ path: path.join(process.env.FOTOS, `muitos-${n}-${perfil}-${nome}-${disp.replace(/ /g, "-")}.png`) }); };
  const enter = async () => { const b = await s.page.$('.fila [data-mais="fila"] button'); if (!b) return false; await b.focus(); await s.page.keyboard.press("Enter"); await calmo(s.page); await new Promise((r) => setTimeout(r, 150)); return true; };
  const v = await ver();
  await foto("topo");
  ok(v.menu === n && v.tela === n, `${rot}: o menu e a tela dizem ${n}`, [v.menu, v.tela]);
  ok(v.ids.length === 50 && v.quantos === `Mostrando 50 de ${n}: primeiro os que repetem outro cadastro, depois os mais antigos.` && v.mais === `Ver mais ${Math.min(50, n - 50)}`, `${rot}: diz que mostra 50 e oferece o resto`, [v.ids.length, v.quantos, v.mais]);
  if (disp === "notebook") ok(v.colunas[0] === "Você confere e aceita 45+" && v.colunas[2] === "Parecida com outra ficha 5+", `${rot}: a conta da coluna diz que há mais`, v.colunas);
  if (n === 60) {
    estado.falha = "fila";
    await enter();
    const f = await ver();
    ok(f.ids.length === 50 && f.foco === "ver mais" && f.mais === "Ver mais 10", `${rot}: se o "Ver mais" falha, a lista fica e o botão continua, com o foco`, [f.ids.length, f.foco, f.mais]);
    estado.falha = "";
  }
  await s.page.evaluate(() => document.querySelector('.fila [data-mais="fila"]')?.scrollIntoView({ block: "center" }));
  await foto("botao");
  let antes = v.ids, passos = 0, certo = true, foco = true, cabe = v.largura;
  while (passos < 8) {
    if (n === 210 && passos === 1) estado.fila = estado.fila.filter((p) => ![5000, 5007, 5060].includes(p.preCadastroId));   // três atendidos por outra pessoa, no meio
    if (!(await enter())) break;
    passos++;
    const d = await ver();
    const devia = estado.fila.slice(0, 50 * (passos + 1)).map((p) => p.preCadastroId).sort((a, b) => a - b);
    certo = certo && [...d.ids].sort((a, b) => a - b).join() === devia.join() && d.menu === estado.fila.length && d.tela === estado.fila.length;
    foco = foco && typeof d.foco === "number" && !antes.includes(d.foco);
    cabe = cabe && d.largura;
    if (passos === 1) await foto("depois-do-ver-mais");
    antes = d.ids;
  }
  const fim = await ver();
  ok(passos === (n === 60 ? 1 : 4) && certo, `${rot}: "Ver mais" pelo teclado até o fim, sem repetir nem pular${n === 210 ? ", com três atendidos no meio" : ""}; o menu e a tela juntos`, [passos, certo, fim.ids.length]);
  ok(foco, `${rot}: o foco vai para o primeiro que chegou`, fim.foco);
  ok(fim.mais === "" && fim.quantos === `Mostrando todos os ${estado.fila.length}.`, `${rot}: no fim, diz que mostra todos e o botão sai`, [fim.mais, fim.quantos]);
  ok(cabe, `${rot}: a página não rola para o lado`);
  ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

// #370: a congregação do cadastro fechou; a Geral escolhe outra antes de aceitar
async function provarFechada(disp) {
  const rot = `congregação fechada, ${disp}`;
  const estado = { pedidos: [], fila: [{ ...cartao(801, "Alice Teste da Fechada", "1"), origem: "SITE", congregacao: "Vila Nova Teste", email: "pessoa.teste@example.org", telefone: "91988881234", dataNascimento: "1988-04-12", estadoCivil: "SOLTEIRO",
    pendencias: regras.pendenciasComRotulo(["CONGREGACAO_FECHADA"]) }] };
  estado.completar = () => { estado.fila = []; return { corpo: { sucesso: true, situacao: "ACEITO", matricula: 5301 } }; };
  const s = await abrir(disp, estado);
  const foto = async (nome) => { if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, `fila-fechada-${nome}-${disp.replace(/ /g, "-")}.png`) }); };
  const painel = () => s.page.evaluate(() => { const p = document.querySelector("section.resolver"); return p ? p.innerText.replace(/\s+/g, " ").trim() : ""; });
  const enviados = () => estado.pedidos.filter((p) => p.metodo === "POST");
  await clicarTexto(s.page, "Alice Teste da Fechada", ".fila");
  ok((await painel()).includes("A congregação fechou: escolha outra") && (await painel()).includes("Escolha a congregação"), `${rot}: o cartão diz o que houve e mostra o campo`, await painel());
  await foto("aberto");
  await clicarTexto(s.page, "Completar e aceitar", "section.resolver");
  ok(!enviados().length && (await painel()).includes(MSG.CONGREGACAO_FECHADA.split(". ")[1]), `${rot}: sem escolher, nada se envia, e o recado aparece`, await painel());
  await foto("recado");
  await clicarTexto(s.page, "Escolha a congregação", "section.resolver");
  await foto("lista");
  ok(await s.page.evaluate(() => { const o = [...document.querySelectorAll("section.resolver [role=option], section.resolver li button")].find((x) => x.innerText.includes("Peniel Teste")); if (o) (o.querySelector("button") || o).click(); return !!o; }), `${rot}: a lista tem as congregações abertas`);
  await calmo(s.page);
  ok(!(await painel()).includes(MSG.CONGREGACAO_FECHADA), `${rot}: escolhida a congregação, o recado some`, await painel());
  await foto("escolhida");
  ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${rot}: a página não rola para o lado`);
  await clicarTexto(s.page, "Completar e aceitar", "section.resolver");
  ok(JSON.stringify(enviados().map((p) => [p.caminho, p.corpo])) === JSON.stringify([["/api/pre-cadastros/801/completar", { campos: { congregacaoId: 9 }, versao: "1" }]]), `${rot}: vai com a congregação escolhida`, enviados());
  ok((await texto(s.page)).includes("matrícula 5301"), `${rot}: entra, com a matrícula`);
  ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

function conta() {
  console.log(`\nprova-fila (a fila de cadastros depois do 409, o Cadastro rápido, quem entrou sozinho, os descartados, a fila com mais de 50, quem vem pelo site e o descarte de vários): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
}

async function provarDoSite(disp, perfil) {
  const rot = `do site, ${perfil}, ${disp}`, daArea = perfil === "area";
  const doSite = (id, nome, codigos, extra = {}) => ({ ...cartao(id, nome, "1"), origem: "SITE", email: "pessoa.teste@example.org", telefone: "91988881234", dataNascimento: "1988-04-12", sexo: "F", estadoCivil: "SOLTEIRO",
    pendencias: regras.pendenciasComRotulo(codigos), podeResolver: !daArea, ...extra });
  const estado = { pedidos: [], perfil, fila: [doSite(701, "Alice Teste do Site", ["VEIO_DO_SITE"]), doSite(702, "Bruna Teste Falsa", ["VEIO_DO_SITE"]),
    doSite(703, "Caio Teste Menor", ["MENOR_DE_IDADE"], { dataNascimento: "2013-03-03", sexo: "M" }), doSite(704, "Dora Teste do Site", ["VEIO_DO_SITE"]), { ...cartao(705, "Eva Teste da Secretaria", "1"), podeResolver: !daArea },
    ...Array.from({ length: 45 }, (_, i) => doSite(710 + i, `Pessoa Teste ${String(i + 1).padStart(2, "0")}`, ["VEIO_DO_SITE"]))] };
  let recusar = false;
  estado.completar = (id, corpo, acao) => {
    if (recusar) {
      recusar = false;
      estado.fila = estado.fila.map((p) => (p.preCadastroId === id ? { ...p, versao: "2", pendencias: regras.pendenciasComRotulo(["EMAIL_REPETIDO"]) } : p));
      return { corpo: { sucesso: false, mensagem: MSG.SEM_PENDENCIA_PARA_ACEITAR } };
    }
    estado.fila = estado.fila.filter((p) => p.preCadastroId !== id);
    return { corpo: { sucesso: true, situacao: acao === "descartar" ? "DESCARTADO" : "ACEITO", matricula: acao === "descartar" ? null : 4500 + id } };
  };
  const s = await abrir(disp, estado);
  const foto = async (nome) => { if (process.env.FOTOS && perfil !== "geral") await s.page.screenshot({ path: path.join(process.env.FOTOS, `site-${nome}-${perfil}-${disp.replace(/ /g, "-")}.png`) }); };
  const ver = () => s.page.evaluate(() => {
    const limpo = (e) => (e ? e.innerText.replace(/\s+/g, " ").trim() : ""), painel = document.querySelector("section.resolver"), c = painel && painel.getBoundingClientRect(), f = document.activeElement, cf = f.getBoundingClientRect();
    return { painel: limpo(painel), aVista: !!c && c.top >= 50 && (c.top < innerHeight / 2 || c.bottom <= innerHeight), foco: painel && painel.contains(f) ? "painel" : f.matches(".card") ? Number(f.dataset.id) : f.tagName, focoAVista: cf.top >= 0 && cf.bottom <= innerHeight,
      botoes: painel ? [...painel.querySelectorAll("button")].map(limpo).filter(Boolean) : [], campos: painel ? painel.querySelectorAll(".r-campos input").length : 0, dados: !!(painel && painel.querySelector(".r-dados")), fila: limpo(document.querySelector(".fila")),
      cartao: limpo(document.querySelector('.card[data-id="701"]')), colunas: [...document.querySelectorAll(".fila .quadro h2")].map(limpo), largura: document.documentElement.scrollWidth <= innerWidth };
  });
  const passo = async (texto2, dentro = "section.resolver") => { const foi = await clicarTexto(s.page, texto2, dentro); await new Promise((r) => setTimeout(r, 400)); await calmo(s.page); return foi; };
  const enviados = () => estado.pedidos.filter((p) => p.metodo === "POST").map((p) => [p.caminho.replace("/api/pre-cadastros/", ""), p.corpo]);

  const v = await ver();
  await foto("fila");
  ok(v.fila.includes("Quem vem pelo site espera a secretaria aceitar."), `${rot}: a faixa diz que quem vem pelo site espera o aceite`);
  ok(v.cartao.includes("confira os dados e aceite") && !/falta/i.test(v.cartao), `${rot}: o cartão diz o que fazer`, v.cartao);
  if (disp === "notebook") ok(v.colunas[0] === "Você confere e aceita 50", `${rot}: o título da coluna`, v.colunas[0]);
  await passo("Alice Teste do Site", ".fila");
  const a = await ver();
  await foto("aberto");
  ok(a.aVista && a.foco === "painel", `${rot}: com 50 na lista, o cadastro abre à vista, com o foco nele`, [a.aVista, a.foco]);
  const dados = ["12/04/1988 · 38 anos", "***.456.789-**", "pessoa.teste@example.org", "(91) 98888-1234", "Feminino", "Solteira", "Vila Nova"];
  ok(dados.every((d) => a.painel.includes(d)), `${rot}: os dados para conferir`, dados.filter((d) => !a.painel.includes(d)));
  ok(a.largura, `${rot}: a página não rola para o lado`);
  if (daArea) {
    ok(!a.botoes.some((b) => /Aceitar|Descartar|falso/i.test(b)) && a.painel.includes("quem completa é a secretaria de lá"), `${rot}: a área confere, mas não aceita nem descarta`, a.botoes);
    ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
    await s.ctx.close(); return;
  }
  ok(a.botoes.includes("Aceitar") && !a.botoes.includes("Completar e aceitar") && a.campos === 0, `${rot}: o botão "Aceitar", sem campo para completar`, a.botoes);
  await s.page.evaluate(() => document.querySelector("section.resolver .fechar").click()); await calmo(s.page);
  const f = await ver();
  ok(f.foco === 701 && f.focoAVista, `${rot}: fechar volta ao cartão`, [f.foco, f.focoAVista]);
  await passo("Alice Teste do Site", ".fila"); await passo("Aceitar");
  ok(await s.page.evaluate(() => { const a = document.querySelector('[aria-live="polite"][role="status"]#toastContainer'); return !!a && a.innerText.includes("matrícula 5201"); }), `${rot}: o leitor de tela anuncia a matrícula`);
  const b = await ver();
  ok(JSON.stringify(enviados().pop()) === JSON.stringify(["701/aceitar", { versao: "1" }]) && (await texto(s.page)).includes("matrícula 5201"), `${rot}: aceita, e a matrícula aparece`, enviados().pop());
  ok(b.painel === "" && b.foco === 702 && b.focoAVista, `${rot}: depois de aceitar, o foco vai ao próximo da lista`, [b.foco, b.focoAVista]);
  await passo("Bruna Teste Falsa", ".fila"); await passo("É cadastro falso");
  await foto("falso");
  await passo("Descartar");
  ok(JSON.stringify(enviados().pop()) === JSON.stringify(["702/descartar", { motivo: "Cadastro falso", versao: "1" }]), `${rot}: o cadastro falso é recusado em três toques, sem abrir ficha`, enviados().pop());
  await passo("Caio Teste Menor", ".fila");
  const m = await ver();
  await foto("menor");
  ok(m.painel.includes("03/03/2013 · 13 anos") && m.painel.includes("O responsável pela criança consentiu."), `${rot}: o menor pede o consentimento do responsável`, m.painel.slice(0, 200));
  await s.page.evaluate(() => { const i = document.querySelector("section.resolver .conf input"); if (i) i.click(); }); await passo("Aceitar");
  ok(JSON.stringify(enviados().pop()) === JSON.stringify(["703/aceitar", { versao: "1", responsavelConfirmado: true }]), `${rot}: e a confirmação vai com o aceite`, enviados().pop());
  recusar = true;
  await passo("Dora Teste do Site", ".fila"); await passo("Aceitar");
  const d = await ver();
  ok(d.painel.includes(MSG.SEM_PENDENCIA_PARA_ACEITAR) && d.painel.includes("Este e-mail já está numa ficha"), `${rot}: se surge uma repetição na hora do aceite, o cartão continua aberto e diz qual`, d.painel.slice(0, 260));
  await passo("Eva Teste da Secretaria", ".fila");
  const e = await ver();
  ok(!e.dados && e.botoes.includes("Completar e aceitar") && e.campos === 1 && !e.botoes.includes("É cadastro falso"), `${rot}: o cadastro da secretaria continua como era`, e.botoes);
  ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

async function provarVarios(disp, perfil) {
  const rot = `vários do site, ${perfil}, ${disp}`, daArea = perfil === "area";
  const doSite = (i) => ({ ...cartao(800 + i, `Pessoa Teste ${String(i).padStart(3, "0")}`, String(i)), origem: "SITE", email: "pessoa.teste@example.org", telefone: "91988881234", dataNascimento: "1988-04-12", estadoCivil: "SOLTEIRO",
    pendencias: regras.pendenciasComRotulo(["VEIO_DO_SITE"]), podeResolver: !daArea, conferirAtencao: i % 7 === 0 });
  const estado = { pedidos: [], perfil, fila: [{ ...cartao(705, "Eva Teste da Secretaria", "1"), podeResolver: !daArea }, ...Array.from({ length: 260 }, (_, i) => doSite(i + 1))] };
  let resposta = null;
  estado.varios = (corpo) => {
    if (resposta) { const r = resposta; resposta = null; return r; }
    const ids = new Set(corpo.itens.map((i) => i.id));
    ids.delete(807);   // outra pessoa mexeu nele no meio
    estado.fila = estado.fila.filter((p) => !ids.has(p.preCadastroId));
    return { corpo: { sucesso: true, descartados: ids.size, ficaram: corpo.itens.length - ids.size } };
  };
  const s = await abrir(disp, estado);
  const foto = async (nome) => { if (process.env.FOTOS && !daArea) await s.page.screenshot({ path: path.join(process.env.FOTOS, `varios-${nome}-${perfil}-${disp.replace(/ /g, "-")}.png`) }); };
  const ver = () => s.page.evaluate(() => {
    const limpo = (e) => (e ? e.innerText.replace(/\s+/g, " ").trim() : ""), b = document.querySelector("section.varios"), c = b && b.getBoundingClientRect();
    const topo = c && document.elementFromPoint(c.left + 20, c.top + 20);
    return { barra: limpo(b), aVista: !!c && c.top >= 0 && c.bottom <= innerHeight && !!topo && b.contains(topo), foco: !!b && b.contains(document.activeElement), cartoes: document.querySelectorAll(".card").length,
      marcados: document.querySelectorAll('.card[role="checkbox"][aria-checked="true"]').length, travados: [...document.querySelectorAll(".card:disabled strong")].map(limpo), atencao: [...document.querySelectorAll(".card")].filter((e) => /conferir com atenção/.test(e.innerText)).length,
      abre: [...document.querySelectorAll("[data-varios] button")].map(limpo), largura: document.documentElement.scrollWidth <= innerWidth };
  });
  const enviado = () => estado.pedidos.filter((p) => p.metodo === "POST").pop();
  const v = await ver();
  ok(v.atencao === 7, `${rot}: a marca "conferir com atenção" está nos cartões certos`, v.atencao);
  await clicarTexto(s.page, "Pessoa Teste 007", ".fila");
  const aberto = await s.page.evaluate(() => (document.querySelector("section.resolver") || { innerText: "" }).innerText);
  ok(aberto.includes("Confira com atenção.") && aberto.includes("fale com a pessoa"), `${rot}: o cadastro aberto diz o que fazer`, aberto.slice(0, 200));
  await foto("atencao-aberto");
  await clicarTexto(s.page, "Pessoa Teste 001", ".fila");
  ok(!(await s.page.evaluate(() => document.querySelector("section.resolver").innerText)).includes("Confira com atenção"), `${rot}: sem a marca, sem o recado`);
  await s.page.evaluate(() => document.querySelector("section.resolver .fechar").click()); await calmo(s.page);
  await s.page.evaluate(() => window.scrollTo(0, 0));
  await foto("fila");
  if (daArea) { ok(!v.abre.length, `${rot}: a área não descarta`, v.abre); ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros); await s.ctx.close(); return; }
  ok(v.abre[0] === "Descartar vários do site", `${rot}: o botão`, v.abre);
  await clicarTexto(s.page, "Descartar vários do site");
  const a = await ver();
  ok(a.cartoes === 200 && a.marcados === 0 && a.barra.startsWith("Toque nos cadastros falsos") && a.aVista && a.foco, `${rot}: abre com os 200 primeiros na tela, nada escolhido, à vista e com o foco`, a);
  ok(a.travados.join() === "Eva Teste da Secretaria", `${rot}: o da secretaria não se escolhe`, a.travados);
  await foto("escolher");
  await clicarTexto(s.page, "Pessoa Teste 001", ".fila"); await clicarTexto(s.page, "Pessoa Teste 002", ".fila"); await clicarTexto(s.page, "Pessoa Teste 001", ".fila");
  const um = await ver();
  ok(um.marcados === 1 && um.barra.startsWith("1 escolhido"), `${rot}: tocar marca e desmarca`, um.barra);
  await clicarTexto(s.page, "Só", "section.varios");
  const so = await ver();
  ok(so.marcados === 28, `${rot}: só os de conferir com atenção`, so.marcados);
  await clicarTexto(s.page, "Todos do site", "section.varios");
  await clicarTexto(s.page, "Pessoa Teste 010", ".fila");
  const rolou = await s.page.evaluate(async () => { const c = document.querySelector('.card[data-id="850"]'); c.scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 300)); const b = c.getBoundingClientRect(); return b.top > 0 && b.bottom < innerHeight; });
  const t = await ver();
  ok(rolou && t.marcados === 198 && t.barra.startsWith("198 escolhidos") && t.aVista, `${rot}: todos do site menos o que a pessoa tirou, com a barra à vista no meio da lista`, t);
  ok(t.largura, `${rot}: a página não rola para o lado`);
  await foto("escolhidos");
  await clicarTexto(s.page, "Descartar 198", "section.varios");
  ok(!enviado(), `${rot}: ainda não descartou: pede para confirmar`, enviado());
  const c = await ver();
  ok(c.barra.includes("Descartar 198 cadastros do site?") && c.barra.includes("não voltam") && c.foco && c.aVista, `${rot}: a confirmação`, c);
  const motivo = () => s.page.evaluate(() => { const b = document.querySelector("section.varios"); return [b.querySelector("input").value, [...b.querySelectorAll("button")].find((x) => /Sim, descartar/.test(x.innerText)).disabled]; });
  ok(JSON.stringify(await motivo()) === '["",true]', `${rot}: o motivo vem em branco, e sem ele não descarta`, await motivo());
  await foto("confirmar");
  await clicarTexto(s.page, "São cadastros falsos", "section.varios");
  ok(JSON.stringify(await motivo()) === JSON.stringify([regras.MOTIVO_FALSO, false]), `${rot}: a pessoa escolhe o motivo num toque`, await motivo());
  await foto("motivo-escolhido");
  resposta = { status: 409, corpo: { sucesso: false, mensagem: MSG.MUDOU } };
  await clicarTexto(s.page, "Sim, descartar", "section.varios");
  const r = await ver();
  ok(r.barra.includes(MSG.MUDOU) && r.barra.includes("Descartar 198"), `${rot}: recusado, o recado fica à vista e dá para tentar de novo`, r.barra);
  await clicarTexto(s.page, "Sim, descartar", "section.varios");
  const e = enviado(), aviso = await s.page.evaluate(() => document.getElementById("toastContainer").innerText);
  ok(e.caminho.endsWith("/varios/descartar") && e.corpo.itens.length === 198 && e.corpo.motivo === "Cadastro falso" && JSON.stringify(e.corpo.itens[0]) === '{"id":801,"versao":"1"}' && !e.corpo.itens.some((i) => i.id === 705 || i.id === 810), `${rot}: vai cada um com a versão que a pessoa viu`, [e.caminho, e.corpo.itens.length, e.corpo.itens[0]]);
  ok(aviso.includes("197 cadastros descartados. 1 ficou na fila: mudou enquanto você olhava."), `${rot}: diz quantos saíram e quantos ficaram`, aviso);
  const d = await ver();
  ok(d.cartoes === 64 && d.marcados === 0 && d.foco, `${rot}: a lista nova, para continuar`, d);
  await s.page.evaluate(() => { const f = document.querySelector("section.varios .fechar"); if (f) f.click(); }); await calmo(s.page);
  await clicarTexto(s.page, "Eva Teste da Secretaria", ".fila");
  ok(await painelAberto(s.page), `${rot}: depois de fechar, tocar no cartão volta a abrir o cadastro`);
  ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-membros-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
  });
  try {
    for (const disp of ["notebook", "celular", "celular de 360"]) {
      console.log(`O cadastro de uma congregação que fechou (${disp})`);
      await provarFechada(disp);
    }
    if (process.env.SO === "fechada") return;
    for (const disp of ["notebook", "celular"]) {
      console.log(`A fila de cadastros depois do 409 (${disp})`);
      await provarJaResolvido(disp);
      await provarGuardado(disp);
    }
    for (const disp of ["notebook", "celular", "celular de 360"]) {
      console.log(`O Cadastro rápido vai para a fila (${disp})`);
      await provarRapido(disp);
    }
    console.log("O Cadastro rápido de quem lança como líder: também diz o que falta (notebook)");
    await provarRapido("notebook", true);
    for (const disp of ["notebook", "celular", "celular de 360"]) {
      console.log(`Quem entrou sozinho nos últimos 7 dias (${disp})`);
      await provarSozinhos(disp);
      await provarFalhaDosSozinhos(disp);
    }
    for (const disp of ["notebook", "celular", "celular de 360"]) {
      console.log(`Os descartados dos últimos 7 dias (${disp})`);
      await provarDescartados(disp);
    }
    for (const n of [60, 210]) for (const perfil of ["geral", "area", "local"]) for (const disp of ["notebook", "celular de 360"]) {
      console.log(`A fila com ${n} pendentes (${perfil}, ${disp})`);
      await provarMuitos(disp, perfil, n);
    }
    for (const perfil of ["local", "area", "geral"]) for (const disp of ["notebook", "celular de 360"]) {
      console.log(`Quem vem pelo site espera o aceite (${perfil}, ${disp})`);
      await provarDoSite(disp, perfil);
    }
    for (const perfil of ["geral", "local", "area"]) for (const disp of ["notebook", "celular", "celular de 360"]) {
      console.log(`Descartar vários do site (${perfil}, ${disp})`);
      await provarVarios(disp, perfil);
    }
  } catch (e) {
    falhas++; console.log("ERRO no roteiro:", e && e.stack ? e.stack : e);
  } finally {
    await nav.close();
    await srv.fechar();
    conta();
  }
})();
