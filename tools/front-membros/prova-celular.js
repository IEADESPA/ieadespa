// prova-celular.js — issue #163 (regra dele de 11/12/2026: toda função do notebook chega ao celular). Abre a casca de app/ e o build de verdade
// de app/svelte no Edge sem tela (sempre com --disable-gpu), com a CSP final, no celular de 360, de 390 e de 412 px, e prova cada CAMINHO NOVO do Membros:
// a Geral, a área, a congregação, quem só vê (pessoas_ver) e o membro comum. As rotas de Membros respondem com dados de mentira nos formatos reais
// (dados-celular.js) e cada pedido fica gravado: o roteiro confere o que a tela mostra E o que ela manda ao servidor. O resto da casca usa a API
// simulada do equipamento da CSP (tools/csp-e2e). Em cada página: nenhum erro de script, nenhuma rolagem para o lado e nenhum corte
// dentro da tela (o medidor `cortes`, do portão de 15/12/2026: o que sai da tela, o botão cujo texto não cabe, a palavra quebrada no meio e as
// reticências no nome da etapa).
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
const { novoEstado, responder, pessoa } = require("./dados-celular.js");
const regrasAcesso = require("../../api/shared/acessoEmail.js");
const { desenhoPadrao } = require("../../api/shared/carteirinha.js");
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

// as sessões de mentira (as permissões do modelo da CSP; o nível muda o que cada tela mostra)
const semPessoas = modelo.permissoes.filter((p) => p !== "pessoas");
const PERFIS = {
  geral: { authNome: "João da Silva", authPermissoes: modelo.permissoes, authMatricula: "700002", authNivel: "GLOBAL", authGeral: "1" },
  area: { authNome: "Marta Teste Área", authPermissoes: modelo.permissoes, authMatricula: "700003", authNivel: "AREA", authGeral: "0" },
  local: { authNome: "Paulo Teste Local", authPermissoes: modelo.permissoes, authMatricula: "700004", authNivel: "CONGREGACAO", authGeral: "0" },
  sover: { authNome: "Silas Teste Só Vê", authPermissoes: [...semPessoas, "pessoas_ver"], authMatricula: "700005", authNivel: "GLOBAL", authGeral: "1" },
  ninguem: { authPermissoes: [] },
  membro: { authNome: "Rute Teste Membro", authPermissoes: [], authMatricula: "4501", authNivel: "", authGeral: "0" }
};

let nav, srv;
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** abre a casca como `perfil`, no celular de `largura` px; `ir` = a rota de Membros (ou "minhavida") */
async function abrir(perfil, largura, ir, mexer, endereco = "/index.html") {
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
  const sessao = perfil === "ninguem" ? {} : { authToken: `tok-${perfil}-simulado`, authNome: s.authNome, authPermissoes: JSON.stringify(s.authPermissoes), authMatricula: s.authMatricula, authNivel: s.authNivel, authGeral: s.authGeral };
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((x) => {
    try { localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1"); } catch (e) { }
    if (!sessionStorage.getItem("__p")) { for (const k in x) if (x[k]) sessionStorage.setItem(k, x[k]); sessionStorage.setItem("__p", "1"); }
  }, sessao);
  await page.goto(srv.url + endereco, { waitUntil: "load" });
  await calmo(page);
  if (perfil === "ninguem") { await pausa(400); return { page, ctx, erros, estado }; }   // a tela de entrar, sem sessão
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
// o medidor de corte DENTRO da tela (o portão de 15/12/2026, M-4: a "rolagem para o lado" não pega o que vaza de uma caixa). Mede tudo o que está
// à vista no Membros e na Minha vida, fora o que mora numa fileira que rola de lado (as pílulas) e o texto só para leitor de tela:
//   FORA DA TELA       a caixa passa da borda da tela (a lista de um chip aberta perto da borda);
//   ESTOURA O BOTÃO    o texto do botão não cabe nele (o botão não quebra a linha);
//   PALAVRA QUEBRADA   a caixa do texto é mais estreita que a palavra mais larga (o nome quebrado letra a letra, o CPF partido no meio);
//   RETICÊNCIAS        o nome da etapa de agora cortado com "…" (o "Mud…" do Minha vida).
const cortes = (page) => page.evaluate(() => {
  const W = window.innerWidth;
  const out = [];
  const ctx = document.createElement("canvas").getContext("2d");
  const nome = (el) => el.tagName.toLowerCase() + (typeof el.className === "string" ? el.className.trim().split(/\s+/).filter((c) => c && !c.startsWith("svelte-")).slice(0, 2).map((c) => "." + c).join("") : "");
  const txt = (el) => (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 48);
  const rolaDeLado = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const c = getComputedStyle(p);
      if ((c.overflowX === "auto" || c.overflowX === "scroll") && p.scrollWidth > p.clientWidth + 1) return true;
    }
    return false;
  };
  for (const el of document.querySelectorAll("#membrosRaiz *, #mvFicha *")) {
    if (el.offsetParent === null || el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || rolaDeLado(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.position === "absolute" && cs.clip !== "auto") continue;
    if (r.right > W + 1 || r.left < -1) { out.push(`FORA DA TELA ${nome(el)} [${Math.round(r.left)}..${Math.round(r.right)} de ${W}] "${txt(el)}"`); continue; }
    if ((el.tagName === "BUTTON" || el.tagName === "A") && el.scrollWidth > el.clientWidth + 1) { out.push(`ESTOURA O BOTÃO ${nome(el)} [cabe ${el.clientWidth}, precisa ${el.scrollWidth}] "${txt(el)}"`); continue; }
    if (cs.textOverflow === "ellipsis" && el.matches(".etapas .nome") && el.scrollWidth > el.clientWidth + 1) { out.push(`RETICÊNCIAS ${nome(el)} "${txt(el)}"`); continue; }
    if (cs.display === "inline" || cs.display === "contents" || /^(nowrap|pre)$/.test(cs.whiteSpace) || /^(INPUT|SELECT|TEXTAREA|OPTION)$/.test(el.tagName)) continue;
    // o <wbr> (o e-mail, depois do "@") é lugar de quebrar a linha, se estiver valendo; o comentário que o Svelte deixa, não
    const pedaco = (n) => n.nodeType === 3 ? n.textContent : n.nodeType === 1 && !(n.tagName === "WBR" && getComputedStyle(n).display === "none") ? " " : "";
    const palavras = [...el.childNodes].map(pedaco).join("").split(/\s+/).filter(Boolean);
    if (!palavras.length) continue;
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    const maior = palavras.reduce((m, w) => { const l = ctx.measureText(cs.textTransform === "uppercase" ? w.toUpperCase() : w).width; return l > m.l ? { w, l } : m; }, { w: "", l: 0 });
    const caixa = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (maior.l > caixa + 2) out.push(`PALAVRA QUEBRADA ${nome(el)} ["${maior.w}" precisa ${Math.round(maior.l)}, cabe ${Math.round(caixa)}] "${txt(el)}"`);
  }
  return [...new Set(out)];
});
async function semCortes(s, rotulo, jaEra = null) { const c = (await cortes(s.page)).filter((x) => !jaEra || !jaEra.test(x)); ok(!c.length, `${rotulo}: nada cortado dentro da tela`, c); }
async function fim(s, rotulo, jaEra) {
  await semCortes(s, rotulo, jaEra);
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
  await semCortes(s, `${rot}, a lista da ordem aberta`);
  await foto(s, "pessoas-ordem-aberta", largura);
  ok(await clicar(s.page, ".pessoas .esc li button", "Matrícula"), `${rot}: escolhe Matrícula`);
  ok(pediu(s.estado, "/pessoas", "ordem=matricula&direcao=asc"), `${rot}: a lista é pedida pela matrícula, crescente`);
  ok(await clicar(s.page, ".pessoas .esc button.botao", "Ordem: Matrícula"), `${rot}: abre a ordem de novo`);
  ok(await clicar(s.page, ".pessoas .esc li button", "Matrícula"), `${rot}: escolhe Matrícula de novo`);
  ok(pediu(s.estado, "/pessoas", "ordem=matricula&direcao=desc"), `${rot}: a mesma coluna de novo inverte (decrescente), como o cabeçalho do notebook`);
  // a ordem por uma coluna que o cartão não mostrava (M-1 do portão): o cartão passa a mostrar a congregação, a área ou o cargo da ordem
  const cartao = () => s.page.evaluate(() => [...document.querySelectorAll(".pessoas .cartoes li")].map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  for (const [coluna, espera] of [["Congregação", "Vila Nova"], ["Área", "Área 3"], ["Cargo", "sem cargo"]]) {
    ok(await clicar(s.page, ".pessoas .esc button.botao", "Ordem:"), `${rot}: abre a ordem (${coluna})`);
    ok(await clicar(s.page, ".pessoas .esc li button", coluna), `${rot}: escolhe ${coluna}`);
    const c = await cartao();
    ok(c.length > 0 && c.every((t) => t.includes(espera)), `${rot}: na ordem por ${coluna}, cada cartão mostra "${espera}"`, c);
  }
  // a lista do chip "Situação" (já na produção, F-2 do portão) também cabe
  ok(await clicar(s.page, ".pessoas .esc button.botao", "Situação"), `${rot}: abre a Situação`);
  await semCortes(s, `${rot}, a lista da Situação aberta`);
  await s.page.keyboard.press("Escape");
  await fim(s, rot);
}
async function ficha(largura) {
  const rot = `ficha ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "ficha", id: 4101, secao: "resumo" });
  // os botões do alto (Editar, Transferência, Senha para entrar e, até 31/01/2027, Excluir a ficha, #341) cabem na tela: nenhum cortado na borda
  const botoes = await s.page.evaluate(() => [...document.querySelectorAll(".botoes-cel button")].map((b) => ({ t: b.innerText.trim(), dir: Math.round(b.getBoundingClientRect().right) })));
  ok(botoes.length === 4 && botoes.every((b) => b.dir <= largura), `${rot}: Editar, Transferência, Senha para entrar e Excluir a ficha cabem na tela`, botoes);
  ok(await visivel(s.page, ".sv h3, .sv h2, .sv strong, .sv span", "Dados pessoais"), `${rot}: o cartão "Dados pessoais" aparece no resumo`);
  ok(await visivel(s.page, ".sv h3, .sv h2, .sv strong, .sv span", "Vida espiritual"), `${rot}: o cartão "Vida espiritual" aparece no resumo`);
  // antes do "Mostrar" (M-2 do portão): o CPF mascarado não quebra no meio, e o "Mostrar" se toca numa faixa de 44 px de altura
  await rolarPara(s.page, "Dados pessoais");
  await semCortes(s, `${rot}, o CPF mascarado`);
  await foto(s, "ficha-cpf-antes-do-mostrar", largura);
  const alvo = await s.page.evaluate(() => {
    const b = [...document.querySelectorAll(".sv button")].find((x) => x.offsetParent !== null && x.innerText.trim() === "Mostrar");
    if (!b) return null;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const toca = (dy) => { const e = document.elementFromPoint(x, y + dy); return !!e && (e === b || b.contains(e)); };
    const quem = (dy) => { const e = document.elementFromPoint(x, y + dy); return e ? e.tagName.toLowerCase() + "." + [...e.classList].join(".") : null; };
    return { altura: Math.round(r.height), em21acima: toca(-21), em21abaixo: toca(21), acima: quem(-21), abaixo: quem(21) };
  });
  ok(!!alvo && alvo.em21acima && alvo.em21abaixo, `${rot}: o "Mostrar" pega o toque a 21 px acima e abaixo do meio (44 px de alvo)`, alvo);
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
  ok(await visivel(s.page, ".fila h2, .fila h3, .fila strong", "Entraram sozinhos ou pelo site em 7 dias"), `${rot}: "Entraram sozinhos ou pelo site em 7 dias" aparece`);
  await rolarPara(s.page, "Entraram sozinhos ou pelo site em 7 dias");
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
// #201: o cartão "Desfazer a junção" diz o que acontece em cada caso (o CPF que não fica guardado, o que mudou depois e o que já estava vazio)
async function desfazerJuncao(largura) {
  const rot = `desfazer a junção ${largura} (Geral)`;
  const juncao = (n, nome, extra) => ({ juncaoId: n, fica: 4100 + n, sai: 4200 + n, nome, congregacao: "Vila Nova", juntadaDia: "2026-12-10", juntadaPor: "Secretaria Teste", situacao: "FEITA", desfeitaDia: null,
    registrosMovidos: 2, motivoDesfazer: null, estado: "MEXEU", prazoAte: "2027-01-09", faltamDias: 18, mexeuEm: "2026-12-12", editadosDepois: [], voltamParaASai: [], ficaSemAoDesfazer: [], semComoAntes: [],
    podeDesfazer: true, ...extra });
  const juncoes = [
    juncao(1, "Caso Um Teste", { voltamParaASai: ["CPF"], ficaSemAoDesfazer: ["CPF"] }),
    juncao(2, "Caso Dois Teste", { editadosDepois: ["Igreja anterior"], voltamParaASai: ["CPF"], ficaSemAoDesfazer: ["CPF"] }),
    juncao(3, "Caso Três Teste", { voltamParaASai: ["CPF", "E-mail"], semComoAntes: ["CPF"] }),
    juncao(4, "Caso Quatro Teste", { editadosDepois: ["Igreja anterior", "Profissão"] }),
    juncao(5, "Caso Cinco Teste", { estado: "PODE", mexeuEm: null })
  ];
  const espera = {
    1: ["As duas fichas voltam como eram (a 4101 e a 4201), menos o CPF da 4101.", "A 4101 fica sem CPF (o de antes não fica guardado): cadastre de novo."],
    2: ["As duas fichas voltam como eram (a 4102 e a 4202), menos o CPF da 4102 e o que mudou depois nela: Igreja anterior fica como está. Confira as duas fichas depois."],
    3: ["As duas fichas voltam como eram: a 4103 e a 4203.", "Na 4103, E-mail volta ao de antes da junção.", "A 4103 fica sem CPF, como era antes da junção."],
    4: ["As duas fichas voltam como eram (a 4104 e a 4204), menos o que mudou depois na 4104: Igreja anterior e Profissão ficam como estão. Confira as duas fichas depois."],
    5: ["As duas fichas voltam como eram: a 4105 e a 4205."]
  };
  const s = await abrir("geral", largura, { tela: "repetidas", aba: "juncoes" }, (e) => { e.juncoes = juncoes; e.escopoRep = { nivel: "GERAL", area: null, congregacao: null, congregacoes: 0 }; });
  for (const j of juncoes) {
    const tocou = await s.page.evaluate((nome) => { const li = [...document.querySelectorAll(".r-lista li")].find((l) => l.textContent.includes(nome)); const b = li && li.querySelector(".acao button"); if (b) b.click(); return !!b; }, j.nome);
    await pausa(200);
    const t = await s.page.evaluate(() => (document.querySelector("section[aria-labelledby='tit-desfazer']")?.textContent ?? "").replace(/\s+/g, " "));
    for (const frase of espera[j.juncaoId]) ok(tocou && t.includes(frase), `${rot}: caso ${j.juncaoId}: "${frase}"`, t);
    if (j.juncaoId === 3) ok(!/CPF e E-mail voltam ao de antes/.test(t), `${rot}: caso 3: não diz que o CPF volta ao de antes`, t);
    if (j.juncaoId <= 3) { await rolarPara(s.page, "Desfazer"); await foto(s, `desfazer-caso-${j.juncaoId}`, largura); }
  }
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
// #119: a conferência antes de imprimir avisa quem está sem foto (cada carteirinha e a contagem das marcadas), e imprimir continua possível
async function semFoto(largura) {
  const rot = `carteirinhas sem foto ${largura}`;
  const naLinha = (page) => page.evaluate(() => [...document.querySelectorAll(".fila li")].filter((l) => /sem foto/.test(l.textContent)).map((l) => l.querySelector(".nome").textContent.trim()));
  const aviso = (page) => page.evaluate(() => { const a = document.querySelector(".painel-imp .aviso.alerta"); return a ? a.textContent.replace(/\s+/g, " ").trim() : null; });
  const s = await abrir(largura < 700 ? "geral" : "local", largura, { tela: "carteirinhas", congregacaoId: 7 });
  await s.page.evaluate(() => { window.print = () => { window.__imprimiu = document.querySelectorAll(".sv-impressao .semfoto").length; window.dispatchEvent(new Event("afterprint")); }; });
  if (largura < 700) ok(await clicar(s.page, ".pilha button", "Imprimir"), `${rot}: a pílula Imprimir`);
  const linhas = await naLinha(s.page);
  ok(linhas.join() === "Bruno Teste Lima,Davi Teste Conceição dos Santos", `${rot}: "sem foto" só em quem está sem foto (a bloqueada não sai, não avisa)`, linhas);
  const antes = await aviso(s.page);
  ok(/^2 das 4 marcadas estão sem foto\./.test(antes || "") && /iniciais/.test(antes || ""), `${rot}: a contagem do lote`, antes);
  await rolarPara(s.page, "Material");
  await foto(s, "sem-foto-painel", largura);
  await rolarPara(s.page, "Bruno Teste Lima");
  await foto(s, "sem-foto-lista", largura);
  const alternar = (nome) => s.page.evaluate((n) => { [...document.querySelectorAll(".fila li")].find((l) => l.textContent.includes(n)).querySelector("input").click(); }, nome);
  await alternar("Bruno Teste Lima");
  ok(/^1 das 3 marcadas está sem foto\./.test((await aviso(s.page)) || ""), `${rot}: desmarcou uma: a contagem acompanha`, await aviso(s.page));
  await alternar("Davi Teste");
  ok((await aviso(s.page)) === null, `${rot}: todas as marcadas com foto: sem aviso`, await aviso(s.page));
  await alternar("Ana Paula Teste"); await alternar("Carla Teste Souza"); await alternar("Bruno Teste Lima");
  ok(/^A carteirinha marcada está sem foto\./.test((await aviso(s.page)) || ""), `${rot}: uma só marcada`, await aviso(s.page));
  await alternar("Ana Paula Teste");
  ok(await clicar(s.page, ".painel-imp button", "Imprimir 2"), `${rot}: imprimir continua possível com gente sem foto`);
  await s.page.waitForSelector(".painel-imp .conf", { timeout: 20000 }).catch(() => null);
  ok((await s.page.evaluate(() => window.__imprimiu)) === 1, `${rot}: a folha foi para a impressora, com a pessoa sem foto`, await s.page.evaluate(() => window.__imprimiu));
  const conf = await s.page.evaluate(() => [...document.querySelectorAll(".painel-imp .conf li")].map((l) => l.textContent.replace(/\s+/g, " ").trim()));
  ok(conf.length === 2 && conf.some((t) => /^Bruno Teste Lima ?sem foto$/.test(t)) && conf.some((t) => t === "Ana Paula Teste"), `${rot}: no "Saíram todas certas?", quem está sem foto`, conf);
  await rolarPara(s.page, "Saíram todas certas?");
  await foto(s, "sem-foto-conferir", largura);
  // o nome comprido com reticências ao lado do chip do modelo já era assim nesta lista antes da #119 (apontado no relatório): não conta aqui
  await fim(s, rot, /button\.nome /);
  for (const [id, sem] of [[4102, true], [4101, false]]) {
    const f = await abrir("geral", largura, { tela: "ficha", id, secao: "documentos" });
    ok(await clicar(f.page, ".naficha button", "Imprimir agora"), `${rot}: a ficha ${id}, "Imprimir agora"`);
    const t = await f.page.evaluate(() => document.querySelector(".naficha .form")?.textContent.replace(/\s+/g, " ") || "");
    ok(/Esta pessoa está sem foto\./.test(t) === sem && await visivel(f.page, ".naficha button", "Imprimir a desta pessoa"), `${rot}: na ficha ${id}, ${sem ? "o aviso" : "sem aviso"}, e dá para imprimir`, t);
    if (sem) { await rolarPara(f.page, "Esta pessoa está sem foto"); await foto(f, "sem-foto-ficha", largura); }
    await fim(f, `${rot}, ficha ${id}`);
  }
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
// a planilha que traz a situação (#340): o aviso diz quantos entram já completos e quantos a completar; no notebook, também a segunda frase
async function importarSituacao(largura) {
  const rot = `importar com a situação ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "importar" }, (e) => { e.situacoes = { emComunhao: 150, semComunhao: 20, congregados: 1, aCompletar: 34 }; });
  const t = await textoTela(s.page);
  ok(t.includes("171 fichas entram já completas: 150 em comunhão, 20 sem comunhão e 1 congregado. 34 entram com a pendência “completar o arrolamento” e sem voto até completar."),
    `${rot}: os quatro números`);
  ok(t.includes("os 18 anos e os 90 dias de entrada") === largura > 700 && !t.includes("não vêm do sistema pago"), `${rot}: a segunda frase, só no notebook`);
  await semCortes(s, rot);
  await rolarPara(s.page, "fichas entram já completas");
  await foto(s, "importar-situacao", largura);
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

// o passo 1 da importação (B-1 do portão de 15/12): o mapa de TODAS as colunas (as 3 primeiras à vista e o resto num toque) e, no passo 2, o
// "Voltar ao passo 1" sem descartar a prévia, como no notebook. A planilha de mentira tem 8 colunas, todas das de sempre.
const PLANILHA8 = path.join(os.tmpdir(), "prova-celular-163-planilha.csv");
fs.writeFileSync(PLANILHA8, "MATRICULA;NOME;CPF;NASCIMENTO;SEXO;ESTADO_CIVIL;IGREJA;TELEFONE\n1;Fulano Teste;;;;;;\n", "utf8");
const camposDoMapa = (page) => page.evaluate(() => [...document.querySelectorAll(".imp select")].filter((x) => x.offsetParent !== null)
  .map((x) => ({ coluna: x.getAttribute("aria-label").replace("Campo da ficha para a coluna ", ""), campo: x.value })));
async function importarMapa(largura) {
  const rot = `importar, o mapa ${largura} (Geral)`;
  const s = await abrir("geral", largura, { tela: "importar" }, (e) => { e.passo1 = true; });
  const arq = await s.page.$(".imp input[type=file]");
  ok(!!arq, `${rot}: o campo da planilha aparece`);
  if (!arq) { await fim(s, rot); return; }
  await arq.uploadFile(PLANILHA8);
  await calmo(s.page); await pausa(300); await calmo(s.page);
  let campos = await camposDoMapa(s.page);
  ok(largura > 700 || campos.length === 3, `${rot}: as 3 primeiras colunas à vista (o desenho)`, campos);
  if (largura < 700) {
    await rolarPara(s.page, "O mapa das colunas");
    await foto(s, "importar-mapa", largura);
    ok(await clicar(s.page, ".imp button", "+ 5 colunas já ligadas sozinhas"), `${rot}: toca em "+ 5 colunas já ligadas sozinhas"`);
    campos = await camposDoMapa(s.page);
  }
  ok(campos.length === 8, `${rot}: as 8 colunas com o campo para escolher`, campos);
  await semCortes(s, `${rot}, o mapa inteiro`);
  // a Geral muda a última coluna (TELEFONE) para "Não usar" e confere: a prévia vai ao servidor com o mapa novo
  const mudou = await s.page.evaluate(() => {
    const sel = [...document.querySelectorAll(".imp select")].find((x) => x.offsetParent !== null && /TELEFONE$/.test(x.getAttribute("aria-label")));
    if (!sel) return false;
    sel.value = ""; sel.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  });
  ok(mudou, `${rot}: muda a coluna TELEFONE para "Não usar"`);
  ok(await clicar(s.page, ".imp button", "Conferir os números"), `${rot}: toca em "Conferir os números"`);
  const previas = s.estado.pedidos.filter((p) => p.metodo === "POST" && p.caminho === "/importacao-membros/previa");
  const ultima = previas[previas.length - 1];
  ok(previas.length === 2 && !!ultima && Array.isArray(ultima.corpo.colunas) && ultima.corpo.colunas[7] === null && ultima.corpo.colunas[6] === "igreja",
    `${rot}: a prévia de novo vai com o mapa escolhido (TELEFONE de fora)`, ultima && ultima.corpo.colunas);
  // o passo 2: o "Voltar ao passo 1" (no celular, embaixo de "Passo 2 de 4") volta ao mapa sem descartar a prévia
  ok(await visivel(s.page, ".imp h2", "Matrícula a acertar"), `${rot}: abre o passo 2 (os números)`);
  if (largura < 700) await foto(s, "importar-voltar", largura);
  const voltou = await s.page.evaluate(() => {
    const b = [...document.querySelectorAll(".imp button")].find((x) => x.offsetParent !== null && /^Voltar ao passo 1/.test(x.getAttribute("aria-label") || x.innerText.trim()));
    if (b) b.click();
    return !!b;
  });
  await calmo(s.page); await pausa(150);
  ok(voltou, `${rot}: toca em "Voltar ao passo 1"`);
  ok(!s.estado.pedidos.some((p) => p.caminho === "/importacao-membros/descartar"), `${rot}: voltar não descarta a prévia`);
  if (largura < 700) await clicar(s.page, ".imp button", "+ 5 colunas");
  campos = await camposDoMapa(s.page);
  ok(campos.length === 8 && campos[7].campo === "", `${rot}: de volta ao passo 1, o mapa com a escolha feita (TELEFONE: Não usar)`, campos);
  await fim(s, rot);
}

// o que cada perfil NÃO pode tocar no celular (M-4 do portão): o "Mostrar" do CPF só a Geral que cuida do cadastro; quem só vê, sem os botões que
// gravam; "Usar este modelo" só a Geral
async function acesso(largura) {
  for (const perfil of ["area", "local", "sover"]) {
    const rot = `acesso ${largura} (${perfil}), a ficha`;
    const s = await abrir(perfil, largura, { tela: "ficha", id: 4101, secao: "resumo" });
    ok(await visivel(s.page, ".sv h3, .sv h2, .sv strong, .sv span", "Dados pessoais"), `${rot}: a ficha abre`);
    ok(!(await visivel(s.page, ".sv button", "Mostrar")), `${rot}: sem o "Mostrar" do CPF`);
    ok(!s.estado.pedidos.some((p) => /ver=cpf/.test(p.busca)), `${rot}: não pede o CPF inteiro`);
    if (perfil === "sover") {
      const grava = await s.page.evaluate(() => [...document.querySelectorAll("#membrosRaiz button")].filter((b) => b.offsetParent !== null)
        .map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter((t) => /^(Editar|Transferência|Senha para entrar|Completar)/.test(t)));
      ok(!grava.length, `${rot}: quem só vê não tem Editar, Transferência, Senha para entrar nem Completar`, grava);
    }
    await fim(s, rot);
  }
  const rot = `acesso ${largura} (area), as carteirinhas`;
  // o servidor diz quem é a Geral (o resumo das carteirinhas); para a área, geral: false
  const s = await abrir("area", largura, { tela: "carteirinhas", congregacaoId: null }, (e) => { e.carteirinhasGeral = false; });
  ok(!(await visivel(s.page, "#membrosRaiz button", "Usar este modelo")), `${rot}: sem o "Usar este modelo" (só a Geral)`);
  await fim(s, rot);
}

// a congregação presa numa só (o nível local de verdade): o cadeado no lugar do chip, sem lista para abrir
async function painelLocal(largura) {
  const rot = `painel ${largura} (local, uma congregação)`;
  const s = await abrir("local", largura, { tela: "painel" }, (e) => { e.congs = [e.congs[0]]; });
  const chip = await s.page.evaluate(() => { const b = document.querySelector(".painel .esc button.botao.trava"); return b ? { texto: b.innerText.trim(), desligado: b.disabled } : null; });
  ok(!!chip && chip.texto === "Vila Nova" && chip.desligado, `${rot}: o cadeado com "Vila Nova", sem escolher`, chip);
  ok(!(await s.page.evaluate(() => !!document.querySelector(".painel .esc ul.lista"))), `${rot}: nenhuma lista de congregações`);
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
  await importarMapa(1280);
  await semFoto(1280);
  await desfazerJuncao(1280);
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
  // as etapas (F-3 do portão): o nome da etapa de agora inteiro, sem "…" ("O que posso mudar" nos Dados, "Mudo sozinho" no Contato)
  for (const parte of ["Dados", "Contato"]) {
    ok(await clicar(s.page, "#mvFicha nav.pilulas button", parte), `${rot}: toca em "${parte}"`);
    await semCortes(s, `${rot}, ${parte}`);
  }
  await foto(s, "minhavida-contato", largura);
  // "Na igreja" (I-2 do portão): o nome da congregação ao lado do "Pedir transferência" não quebra letra a letra
  // como a pessoa faz: rola a fileira até a pílula e toca
  await s.page.evaluate(() => [...document.querySelectorAll("#mvFicha nav.pilulas button")].find((b) => b.innerText.trim() === "Na igreja")?.scrollIntoView({ inline: "center", block: "nearest" }));
  await pausa(150);
  ok(await clicar(s.page, "#mvFicha nav.pilulas button", "Na igreja"), `${rot}: toca em "Na igreja"`);
  await semCortes(s, `${rot}, Na igreja`);
  await foto(s, "minhavida-naigreja", largura);
  // o atalho de dentro leva a outra parte: a pílula marcada vem para a vista (M-3 do portão)
  ok(await clicar(s.page, "#mvFicha button", "Pedir transferência"), `${rot}: toca em "Pedir transferência" (o atalho de dentro)`);
  const marcada = await s.page.evaluate(() => {
    const b = document.querySelector("#mvFicha nav.pilulas button[aria-current='page']");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { texto: b.innerText.trim(), esq: Math.round(r.left), dir: Math.round(r.right), tela: window.innerWidth };
  });
  ok(!!marcada && marcada.texto.startsWith("Transferências") && marcada.esq >= 0 && marcada.dir <= marcada.tela, `${rot}: a pílula "Transferências" marcada e à vista`, marcada);
  await fim(s, rot);
}

// ---------------------------------------------------------------- o menu da esquerda no notebook (issue #312): fica como a pessoa deixou
const TELAS_MENU = [
  { tela: "painel" }, ...["resumo", "dados", "familia", "vida", "cargos", "ministerios", "assembleia", "documentos", "alteracoes"].map((secao) => ({ tela: "ficha", id: 4101, secao })),
  { tela: "fila" }, { tela: "sugestoes" },
  { tela: "carteirinhas", congregacaoId: null }, { tela: "carteirinhas", congregacaoId: 7 }, { tela: "editor", modeloId: 51 }, { tela: "pessoas" }
];
// as outras telas do Membros, que nunca encolheram o menu (issue #319)
const TELAS_OUTRAS = [
  { tela: "cadastrar" }, { tela: "rapido" }, { tela: "transferencias", aba: "chegando" }, { tela: "transferir", membroId: 4101 }, { tela: "desligamentos" }, ...["parecidas", "numeros", "juncoes", "marcar"].map((aba) => ({ tela: "repetidas", aba })),
  { tela: "juntar", a: 4301, b: 4302 }, { tela: "importar" }, { tela: "completar", matricula: 4401, congregacaoId: null }, { tela: "endereco", id: 4101 }, { tela: "senha", id: 4101 }
];
const SUGESTAO = { solicitacaoId: 901, membroId: 4101, nome: "Ana Paula Teste Conceição dos Santos", congregacao: "Jardim das Flores", dataSolicitacao: "2026-10-01T12:00:00Z", status: "PENDENTE",
  podeAplicar: true, temAnexo: true, campos: [
    { campoId: 1, nomeCampo: "email", rotulo: "E-mail", valorAnterior: "ana.paula.teste@exemplo.invalid", valorProposto: "ana.paula.conceicao.teste@exemplo.invalid", status: "PENDENTE", podeAplicar: true, podeRecusar: true },
    { campoId: 2, nomeCampo: "nome", rotulo: "Nome completo", valorAnterior: "Ana Paula Teste", valorProposto: "Ana Paula Teste Conceição dos Santos", status: "PENDENTE", podeAplicar: true, podeRecusar: true }
  ] };
const campo = (chave, rotulo, grupo, tipo, valor, extra = {}) => Object.assign({ chave, rotulo, grupo, tipo, opcoes: null, valor, pode: true, motivo: null }, extra);
const CAMPOS_FICHA = [
  campo("nome", "Nome completo", "Dados pessoais", "texto", "Ana Paula Teste Conceição dos Santos"), campo("cpf", "CPF", "Dados pessoais", "cpf", "***.456.789-**", { pode: false, motivo: "só a Secretaria Geral muda" }),
  campo("dataNascimento", "Nascimento", "Dados pessoais", "data", "1988-04-12"), campo("nomeMae", "Nome da mãe", "Filiação", "texto", "Maria Teste Conceição dos Santos"),
  campo("telefone", "Celular", "Contato", "telefone", "63900000000"), campo("email", "E-mail", "Contato", "email", "ana.paula.conceicao.teste@exemplo.invalid"),
  campo("endereco", "Endereço", "Contato", "endereco", "Rua das Acácias de Teste, 100"),
  campo("dataBatismoAguas", "Batismo nas águas", "Vida espiritual", "data", "2010-03-07"), campo("departamentoId", "Departamento", "Na igreja", "departamento", "1")
];
const menu = (page) => page.evaluate(() => {
  const sb = document.getElementById("sidebar");
  return { encolhido: sb.classList.contains("recolhido"), largura: Math.round(sb.getBoundingClientRect().width), guardado: localStorage.getItem("ieadespaMenuRecolhido") };
});
// o aperto que o `cortes` não pega no notebook: a caixa que rola de lado por dentro (o conteúdo da casca rola sozinho: a página inteira nunca acusa), o
// texto numa caixa sem largura (o nome escrito letra a letra), o botão que passa da borda do cartão e o nome ou o detalhe cortado com "…"
const apertos = (page) => page.evaluate(() => {
  const out = [], raiz = document.querySelector("#membrosRaiz .sv, #mvFicha .sv");
  const caixas = raiz ? [raiz, ...raiz.querySelectorAll("*")] : [];
  for (let p = raiz && raiz.parentElement; p; p = p.parentElement) caixas.push(p);
  for (const el of caixas) {
    if (innerWidth <= 640 && el.matches(".pilulas")) continue;   // no celular a fileira de pílulas anda com o dedo
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) out.push(`${el.tagName}.${el.className} [cabe ${el.clientWidth}, precisa ${el.scrollWidth}]`);
  }
  for (const el of raiz ? raiz.querySelectorAll("*") : []) {
    if (el.offsetParent === null || el.closest("svg, .escondido, input[type=file]")) continue;
    const r = el.getBoundingClientRect(), t = (el.textContent || "").trim().slice(0, 48), cs = getComputedStyle(el);
    if (r.width < 2 && r.height > 2 && t && cs.position !== "absolute") out.push(`SEM LARGURA ${el.tagName}.${el.className} "${t}"`);
    const cartao = el.tagName === "BUTTON" && el.closest(".cartao-base, .cartao, .caixa");
    if (cartao && r.right > cartao.getBoundingClientRect().right + 1) out.push(`PASSA DO CARTÃO "${t}"`);
    if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) out.push(`RETICÊNCIAS ${el.tagName}.${el.className} "${t}"`);
  }
  return raiz ? out : ["a tela não abriu"];
});
/** a barra do alto: os botões dentro da tela e o caminho por inteiro (o nome de uma pessoa, que não tem tamanho certo, pode terminar em reticências) */
const topoCabe = (page) => page.evaluate(() => {
  const fora = [...document.querySelectorAll(".cabecalho-secretaria button, .cabecalho-secretaria input")].filter((b) => b.offsetParent !== null && b.getBoundingClientRect().right > innerWidth + 1).map((b) => `FORA DA TELA ${b.id || b.className}`);
  const t = document.querySelector(".trilha-atual");
  if (t && t.offsetParent !== null && !/^(Ana Paula|Joana|Gabriel)/.test(t.textContent) && (t.scrollWidth > t.clientWidth + 1 || t.getBoundingClientRect().right > t.parentElement.getBoundingClientRect().right + 1)) fora.push(`CAMINHO CORTADO "${t.textContent}"`);
  return fora;
});
const NUMERO = { pendenciaId: 71, matricula: 4401, nome: "Joana Teste Conceição dos Santos", congregacao: "Jardim das Flores", area: "Área 3", abertaEm: "2026-12-10", detalhe: null, nota: "veio sem matrícula", podeConferir: true, fatos: [{ rotulo: "Número de agora", valor: "4401" }] };
const JUNCAO = { juncaoId: 1, fica: 4101, sai: 4201, nome: "Ana Paula Teste Conceição dos Santos", congregacao: "Jardim das Flores", juntadaDia: "2026-12-10", juntadaPor: "Secretaria Teste", situacao: "FEITA", desfeitaDia: null,
  registrosMovidos: 2, motivoDesfazer: null, estado: "PODE", prazoAte: "2027-01-09", faltamDias: 18, mexeuEm: null, editadosDepois: [], voltamParaASai: [], ficaSemAoDesfazer: [], semComoAntes: [], podeDesfazer: true };
const dadosDoMenu = (e) => { e.numeros = [NUMERO]; e.juncoes = [JUNCAO]; e.sugestoes = [SUGESTAO]; e.camposFicha = CAMPOS_FICHA; e.modelos = e.modelos.map((m) => Object.assign({}, m, { desenho: desenhoPadrao(m.publico) })); };
const irTela = async (s, r) => { await s.page.evaluate((x) => abrirMembrosCasca(x), r); await calmo(s.page); await pausa(300); await calmo(s.page); };
/** cada tela do Membros, como a Geral, com o menu aberto (quem nunca escolheu): o menu fica e tudo cabe */
async function telasCabem(rot, largura, telas) {
  const s = await abrir("geral", largura, null, dadosDoMenu);
  for (const r of telas) {
    const nome = r.tela + (r.secao ? ` (${r.secao})` : r.congregacaoId ? " (imprimir)" : r.aba ? ` (${r.aba})` : "");
    await irTela(s, r);
    const m = await menu(s.page);
    ok(!m.encolhido && m.largura === 280 && m.guardado === null, `${rot}, ${nome}: o menu continua aberto`, m);
    await semCortes(s, `${rot}, ${nome}`);
    const aperto = await apertos(s.page);
    ok(!aperto.length, `${rot}, ${nome}: nada apertado nem rolando para o lado`, aperto);
    const topo = await topoCabe(s.page);
    ok(!topo.length, `${rot}, ${nome}: a barra do alto cabe`, topo);
    if (r.secao === "resumo" && largura >= 1280) {
      const linhas = await s.page.evaluate(() => [...document.querySelectorAll(".botoes > button")].map((b) => Math.round(b.getBoundingClientRect().top)));
      ok(linhas.length === 4 && new Set(linhas).size === (largura >= 1366 ? 1 : 2), `${rot}, ${nome}: os quatro botões da ficha à vista${largura >= 1366 ? ", numa linha só" : ""}`, linhas);
    }
    await foto(s, `menu-${r.tela}${r.secao || r.aba || ""}${r.congregacaoId || ""}`, largura);
  }
  ok(!s.erros.length, `${rot}: nenhum erro de script nas telas do Membros`, s.erros);
  return s;
}
async function menuFixo(largura) {
  const rot = `menu ${largura}`;
  const s = await telasCabem(rot, largura, TELAS_MENU);
  // o ☰ encolhe, a escolha fica guardada, vale nas outras telas, fora do módulo e depois de recarregar; de novo, abre
  for (const [encolhido, guardado] of [[true, "1"], [false, "0"]]) {
    const certo = (m) => m.encolhido === encolhido && m.guardado === guardado;
    const como = encolhido ? "encolhido" : "aberto";
    await s.page.click("#btnRecolherMenu");
    let m = await menu(s.page);
    ok(certo(m), `${rot}: o ☰ deixa o menu ${como} e guarda a escolha`, m);
    for (const r of [{ tela: "pessoas" }, { tela: "painel" }, { tela: "fila" }, { tela: "pessoas" }]) {
      await irTela(s, r);
      m = await menu(s.page);
      ok(certo(m), `${rot}, ${r.tela}: continua ${como}`, m);
    }
    for (const modulo of ["financeiro", "territorio"]) {
      await s.page.evaluate((x) => { sairDoModulo(); entrarModulo(x); }, modulo);
      await calmo(s.page); await pausa(200);
      m = await menu(s.page);
      ok(certo(m), `${rot}, módulo ${modulo}: continua ${como}`, m);
    }
    await s.page.reload({ waitUntil: "load" });
    await calmo(s.page);
    await s.page.evaluate(() => entrarModulo("membresia"));
    await irTela(s, { tela: "painel" });
    m = await menu(s.page);
    ok(certo(m), `${rot}: depois de recarregar, continua ${como}`, m);
  }
  await s.ctx.close();
  await vidaCabe(rot, largura);
}
/** a Minha vida, em cada parte do menu "Minha ficha" (à direita ou, com pouco espaço, nas pílulas do alto) */
async function vidaCabe(rot, largura) {
  const s = await abrir("membro", largura, "minhavida", (e) => { e.contatoMembro = true; });
  const BOTOES = "#mvFicha nav.sub button, #mvFicha nav.pilulas button";
  const partes = await s.page.evaluate((b) => [...document.querySelectorAll(b)].map((x) => x.textContent.replace(/\s+/g, " ").trim()), BOTOES);
  ok(partes.length >= 6, `${rot}, Minha vida: as partes no menu da direita`, partes);
  for (const parte of partes) {
    // estas duas saem da ficha: a página cheia (a prova dela é tools/front-financeiro/prova-contribuicoes.js) e a tela antiga da Escola Bíblica
    if (/^(Minhas contribuições|Contribuições|Escola Bíblica)/.test(parte)) continue;
    await clicar(s.page, BOTOES, parte);
    const m = await menu(s.page);
    ok(!m.encolhido && m.largura === 276 && m.guardado === null, `${rot}, Minha vida, ${parte}: o menu continua aberto`, m);
    await semCortes(s, `${rot}, Minha vida, ${parte}`);
    const aperto = await apertos(s.page);
    ok(!aperto.length, `${rot}, Minha vida, ${parte}: nada apertado nem rolando para o lado`, aperto);
    const topo = await topoCabe(s.page);
    ok(!topo.length, `${rot}, Minha vida, ${parte}: a barra do alto cabe`, topo);
    await foto(s, `menu-vida-${partes.indexOf(parte)}`, largura);
  }
  ok(!s.erros.length, `${rot}, Minha vida: nenhum erro de script`, s.erros);
  await s.ctx.close();
}
// issue #319: do tablet ao notebook com zoom, com o menu aberto, nada quebra no meio da palavra, corta nem rola para o lado
async function tablet(largura) {
  const rot = `tablet ${largura}`;
  const s = await telasCabem(rot, largura, [...TELAS_MENU, ...TELAS_OUTRAS]);
  await irTela(s, { tela: "carteirinhas", congregacaoId: null });
  // no espaço apertado vale o desenho do celular, mas nenhuma função do notebook some
  ok(await visivel(s.page, ".modelos button", "Editar o modelo") && await clicar(s.page, "#membrosRaiz button", "Novo modelo") && await s.page.evaluate(() => [...document.querySelectorAll("#membrosRaiz input")].some((i) => i.offsetParent !== null)), `${rot}: o modelo da carteirinha continua se criando e se editando`);
  for (const [r, botao] of [[{ tela: "painel" }, "Ajustar os gráficos"], [{ tela: "pessoas" }, "Cadastrar pessoa"], [{ tela: "fila" }, "Cadastro rápido"], [{ tela: "ficha", id: 4101, secao: "resumo" }, "Carteirinha"]]) {
    await irTela(s, r);
    ok(await visivel(s.page, "#membrosRaiz button", botao), `${rot}, ${r.tela}: o botão "${botao}" continua à vista`);
  }
  if (largura <= 900) await seta(s, rot);
  await s.ctx.close();
  await vidaCabe(rot, largura);
}
/** de 641 a 900 px com o menu aberto, os links do caminho do alto não cabem: a seta ← volta no lugar deles, em todo módulo */
async function seta(s, rot) {
  const topo = () => s.page.evaluate(() => { const vis = (e) => !!e && e.offsetParent !== null; return { seta: vis(document.getElementById("btnVoltarCelular")), link: [...document.querySelectorAll(".trilha-link")].some(vis),
    atual: document.querySelector(".trilha-atual")?.textContent }; });
  const voltar = async () => { await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click()); await calmo(s.page); await pausa(300); await calmo(s.page); return topo(); };
  await irTela(s, { tela: "painel" });
  let t = await topo();
  ok(!t.seta && !t.link, `${rot}: no Painel, o começo do módulo, sem seta`, t);
  await irTela(s, { tela: "ficha", id: 4101, secao: "resumo" });
  await clicar(s.page, "#membrosRaiz button", "Senha para entrar");
  t = await topo();
  ok(t.seta && !t.link, `${rot}: na "Senha para entrar", a seta ← no lugar do caminho`, t);
  await foto(s, "seta-senha", await s.page.evaluate(() => innerWidth));
  t = await voltar();
  ok(await visivel(s.page, "#membrosRaiz button", "Senha para entrar"), `${rot}: a seta volta à ficha`, t);
  await s.page.click("#btnRecolherMenu"); await pausa(400);
  t = await topo();
  ok(!t.seta && t.link, `${rot}: com o menu encolhido, o caminho e nenhuma seta`, t);
  await s.page.click("#btnRecolherMenu"); await pausa(400);
  await irTela(s, { tela: "pessoas" });
  t = await topo();
  ok(t.seta, `${rot}: em Pessoas, a seta leva ao Painel, como o link do caminho`, t);
  t = await voltar();
  ok(t.atual === "Painel executivo" && !t.seta, `${rot}: a seta abriu o Painel`, t);
  // a busca do alto (a lupa): o Esc devolve o foco a ela
  await s.page.focus("#btnBuscaCelular"); await s.page.keyboard.press("Enter"); await pausa(200);
  const abriu = await s.page.evaluate(() => document.activeElement.id);
  await s.page.keyboard.press("Escape"); await pausa(100);
  const foco = await s.page.evaluate(() => document.activeElement.id);
  ok(abriu === "campoBuscaLado" && foco === "btnBuscaCelular", `${rot}: o Esc fecha a busca e o foco volta à lupa`, [abriu, foco]);
  // um módulo antigo de duas abas: na primeira, sem seta; na segunda, a seta volta à primeira
  await s.page.evaluate(() => { sairDoModulo(); entrarModulo("disciplina"); }); await calmo(s.page); await pausa(200);
  t = await topo();
  ok(!t.seta, `${rot}: num módulo antigo, na primeira aba, sem seta`, t);
  await s.page.evaluate(() => mostrarAbaSecretaria("ouvidoria")); await calmo(s.page); await pausa(200);
  t = await topo();
  ok(t.seta && !t.link, `${rot}: na segunda aba do módulo antigo, a seta`, t);
  await voltar();
  ok(await s.page.evaluate(() => document.getElementById("abaDisciplina").style.display !== "none" && document.getElementById("abaOuvidoria").style.display === "none"), `${rot}: a seta volta à primeira aba`);
}
/** #341: excluir a ficha que não devia ter entrado, uma (da ficha) e várias (da lista), no notebook e no celular; só a Geral, até a data do servidor */
async function excluirFichas(largura) {
  const rot = `excluir ${largura}`;
  const seguram = { 4103: ["dízimo ou oferta lançado", "termo aceito no sistema"] };
  const botao = "#membrosRaiz button";
  const posts = (s) => s.estado.pedidos.filter((p) => p.caminho === "/excluir-fichas" && p.metodo === "POST");
  // quem não é da Geral, quem só vê e a Geral depois do prazo: nem o botão da ficha nem o da lista
  for (const [quem, perfil, mexer] of [["a área", "area"], ["a congregação", "local"], ["quem só vê", "sover"], ["a Geral depois do prazo", "geral", (e) => { e.semExclusao = true; }]]) {
    const s = await abrir(perfil, largura, { tela: "pessoas" }, mexer);
    const naLista = await visivel(s.page, botao, "Excluir");
    await s.page.evaluate((r) => abrirMembrosCasca(r), { tela: "ficha", id: 4102, secao: "resumo" }); await calmo(s.page); await pausa(300);
    ok(!naLista && await visivel(s.page, "#membrosRaiz h1", "Bruno Teste") && !await visivel(s.page, botao, "Excluir"), `${rot}: ${quem} não vê "Excluir" na lista nem na ficha`);
    ok(perfil === "geral" || !pediu(s.estado, "/excluir-fichas"), `${rot}: ${quem} não pergunta ao servidor à toa`);
    await s.ctx.close();
  }
  // uma, da ficha
  let s = await abrir("geral", largura, { tela: "ficha", id: 4102, secao: "resumo" });
  ok(await visivel(s.page, botao, "Excluir a ficha"), `${rot}: a ficha tem o "Excluir a ficha"`);
  await semCortes(s, `${rot}, a ficha`);
  await foto(s, "excluir-1-ficha", largura);
  await clicar(s.page, botao, "Excluir a ficha");
  let t = await textoTela(s.page);
  ok(/Bruno Teste Lima/.test(t) && /matrícula 4102 · Vila Nova/.test(t) && /Não dá para desfazer/.test(t) && /A matrícula 4102 fica livre/.test(t), `${rot}: a confirmação diz quem, o que apaga e o que fica livre`, t.slice(0, 500));
  ok(/Fica guardado o número, com quem excluiu, quando e o motivo/.test(t.replace(/\s+/g, " ")) && !/Auditoria/.test(t) && !/não fica/.test(t), `${rot}: diz o que fica guardado, sem falar da Auditoria à toa`, t.slice(0, 700));
  const parado = () => s.page.evaluate(() => [...document.querySelectorAll("#membrosRaiz button.perigo")].pop().disabled);
  ok(await parado(), `${rot}: sem o motivo e a senha, o botão não funciona`);
  await clicar(s.page, "#membrosRaiz [role=radio]", "Já tinha saído do ministério");
  ok(await parado(), `${rot}: só com o motivo, também não`);
  await s.page.type("#ex-ficha-senha", "errada");
  await foto(s, "excluir-2-confirma-uma", largura);
  await clicar(s.page, botao, "Excluir a ficha com a minha senha");
  ok(/Senha errada/.test(await textoTela(s.page)) && posts(s).length === 1, `${rot}: a senha errada: o recado fica no campo`);
  await rolarPara(s.page, "Sua senha"); await foto(s, "excluir-3-senha-errada", largura);
  await s.page.evaluate(() => { const c = document.querySelector("#ex-ficha-senha"); c.value = ""; c.dispatchEvent(new Event("input", { bubbles: true })); });
  await s.page.type("#ex-ficha-senha", "senha-de-mentira");
  await clicar(s.page, botao, "Excluir a ficha com a minha senha");
  ok(JSON.stringify(posts(s)[1].corpo) === JSON.stringify({ matriculas: [4102], motivo: "SAIU_ANTES", senha: "senha-de-mentira" }), `${rot}: manda a matrícula, o motivo e a senha`, posts(s)[1]);
  t = await textoTela(s.page);
  ok(!/Bruno Teste/.test(t) && /Ana Paula Teste/.test(t), `${rot}: volta para a lista, já sem a pessoa`);
  await fim(s, `${rot}, uma`);
  // várias, da lista: escolher, ir, voltar com a escolha guardada, e quem não pode sair fica com o porquê
  s = await abrir("geral", largura, { tela: "pessoas" }, (e) => { e.seguram = seguram; e.maximoExcluir = 2; e.mexidas = [4102]; e.sumiram = [4999]; });
  const linha = "#membrosRaiz .cartoes button, #membrosRaiz button.nome";
  ok(await clicar(s.page, botao, "Excluir várias"), `${rot}: a lista tem o "Excluir várias"`);
  ok(/Toque em quem já tinha saído do ministério/.test((await textoTela(s.page)).replace(/\s+/g, " ")), `${rot}: a faixa diz o que fazer`);
  await clicar(s.page, linha, "~Bruno Teste"); await clicar(s.page, linha, "~Carla Teste");
  ok(/2 escolhidas/.test(await textoTela(s.page)) && await visivel(s.page, botao, "Excluir 2 fichas"), `${rot}: o toque marca, com a quantidade no botão`);
  await clicar(s.page, linha, "~Ana Paula");
  ok(/2 escolhidas/.test(await textoTela(s.page)), `${rot}: acima do limite, não marca`);
  await semCortes(s, `${rot}, a lista`);
  await pausa(4500);   // o recado do limite sai da frente da foto
  await foto(s, "excluir-4-lista", largura);
  await clicar(s.page, botao, "Excluir 2 fichas");
  t = await textoTela(s.page);
  ok(/Esta não pode ser excluída/.test(t) && /Por quê: dízimo ou oferta lançado; termo aceito no sistema/.test(t), `${rot}: quem não pode sair, com o porquê`, t.slice(0, 500));
  ok(/Alguém já tinha mexido nesta ficha\. A mudança antiga, que pode ter o nome, continua guardada na Auditoria/.test(t.replace(/\s+/g, " ")), `${rot}: a ficha em que alguém já mexeu: a mudança antiga continua na Auditoria`, t.slice(0, 900));
  ok(/A matrícula 4999 não existe mais no sistema/.test(t), `${rot}: a matrícula que não existe mais é dita`, t.slice(0, 500));
  await foto(s, "excluir-5-confirma-varias", largura);
  await rolarPara(s.page, "O que vai acontecer"); await foto(s, "excluir-6-o-que-fica", largura);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent !== null && (/^Cancelar$/.test(x.textContent.trim()) || /voltar/i.test(x.getAttribute("aria-label") || ""))); b.click(); });
  await calmo(s.page); await pausa(200);
  ok(/2 escolhidas/.test(await textoTela(s.page)), `${rot}: ao voltar, a escolha continua`);
  await clicar(s.page, botao, "Excluir 2 fichas");
  await clicar(s.page, "#membrosRaiz [role=radio]", "Já tinha falecido");
  await s.page.type("#ex-ficha-senha", "senha-de-mentira");
  await clicar(s.page, botao, "Excluir a ficha com a minha senha");
  ok(posts(s).length === 1 && JSON.stringify(posts(s)[0].corpo.matriculas) === "[4102]" && posts(s)[0].corpo.motivo === "FALECEU_ANTES", `${rot}: vai só quem pode sair`, posts(s));
  t = await textoTela(s.page);
  ok(!/Bruno Teste/.test(t) && /Carla Teste/.test(t) && !/escolhida/.test(t) && await visivel(s.page, botao, "Excluir várias"), `${rot}: a lista volta ao normal, sem quem saiu`);
  await clicar(s.page, linha, "~Carla Teste");
  ok(await visivel(s.page, "#membrosRaiz h1", "Carla Teste"), `${rot}: fora da escolha, o toque abre a ficha`);
  // a aba Auditoria: a mudança de quem teve a matrícula antes não passa por ser da pessoa nova
  const registros = await s.page.evaluate(async () => { await carregarAuditoria(); return [...document.querySelectorAll("#resultadoListaAuditoria tbody tr")].map((l) => l.children[2].textContent.trim()); });
  ok(JSON.stringify(registros) === JSON.stringify(["4102", "4102 (ficha excluída)"]), `${rot}: na Auditoria, a linha antiga diz "ficha excluída"`, registros);
  await fim(s, `${rot}, várias`);
}

/** #356: o acesso por e-mail: a ficha (com e-mail, sem e-mail, já com senha, o envio que falha), várias pela lista, o e-mail que chega e a "Crie a sua
 *  senha" aberta pelo botão dele */
async function acessoEmail(largura) {
  const rot = `acesso por e-mail ${largura}`;
  const botao = "#membrosRaiz button";
  const posts = (s, c = "/acesso-email") => s.estado.pedidos.filter((p) => p.caminho === c && p.metodo === "POST");
  const plano = async (s) => (await textoTela(s.page)).replace(/\s+/g, " ");
  const GENTE = () => [pessoa(4104, "Sueli Teste Rocha", { email: "sueli.teste@exemplo.com", funcao: "Diaconisa" }), pessoa(4101, "Ana Paula Teste", { email: "ana.teste@exemplo.com" }),
    pessoa(4102, "Bruno Teste Lima", { sexo: "M", email: "bruno.teste@exemplo.com" }), pessoa(4103, "Carla Teste Souza"), pessoa(4105, "Davi Teste Moura", { sexo: "M", email: "davi.teste@exemplo.com", funcao: "Presbítero" }),
    pessoa(4106, "Elisa Teste Nunes", { email: "elisa.teste@exemplo.com" }), pessoa(4107, "Fábio Teste Reis", { sexo: "M", email: "fabio.teste@exemplo.com" }), pessoa(4108, "Gilda Teste Prado", { email: "gilda.teste@exemplo.com" })];
  const comGente = (e) => { e.gente = GENTE(); e.acessos = { 4106: { estado: "CRIOU", em: null }, 4107: { estado: "ENVIADO", em: "2026-10-02" }, 4108: { estado: "NAO_SAIU", em: null }, 4105: { estado: "VENCEU", em: "2026-09-20" } }; };
  // a ficha: com e-mail
  let s = await abrir("geral", largura, { tela: "senha", id: 4104 }, comGente);
  let t = await plano(s);
  ok(/sue•••@exemplo\.com/.test(t) && !/sueli\.teste@/.test(t) && /sem acesso/.test(t), `${rot}: a ficha diz o e-mail encurtado e que ainda não tem acesso`, t.slice(0, 400));
  await semCortes(s, `${rot}, a ficha`); await foto(s, "1-ficha-com-email", largura);
  await clicar(s.page, botao, "Enviar o acesso por e-mail");
  t = await plano(s);
  ok(JSON.stringify(posts(s).map((p) => p.corpo)) === '[{"matriculas":[4104]}]' && /Enviado para sue•••@exemplo\.com/.test(t) && /Vale até 11\/10\/2026/.test(t) && /acesso enviado em 04\/10/.test(t), `${rot}: um toque envia, e a tela diz para onde e até quando`, t.slice(0, 500));
  await foto(s, "2-ficha-enviado", largura); await fim(s, `${rot}, a ficha enviada`);
  // sem e-mail: cadastra ali e envia; o repetido fica com o recado
  s = await abrir("geral", largura, { tela: "senha", id: 4103 }, comGente);
  await clicar(s.page, botao, "Cadastrar o e-mail e enviar o acesso");
  ok(/Escreva o e-mail da Carla/.test(await plano(s)) && !posts(s).length, `${rot}: sem e-mail escrito, não manda nada`);
  const campo = "#membrosRaiz input[type=email]";
  await s.page.type(campo, "repetido@exemplo.com"); await clicar(s.page, botao, "Cadastrar o e-mail e enviar o acesso");
  ok(/já está na ficha de Bruno/.test(await plano(s)) && !posts(s).length, `${rot}: o e-mail repetido não grava nem envia`);
  await s.page.evaluate((c) => { const x = document.querySelector(c); x.value = ""; x.dispatchEvent(new Event("input", { bubbles: true })); }, campo);
  await s.page.type(campo, "carla.teste@exemplo.com"); await foto(s, "3-ficha-sem-email", largura);
  await clicar(s.page, botao, "Cadastrar o e-mail e enviar o acesso");
  t = await plano(s);
  const grava = posts(s, "/pessoas/4103/ficha/campo").pop();
  ok(grava && JSON.stringify(grava.corpo) === '{"campo":"email","valor":"carla.teste@exemplo.com","valorLido":null}' && posts(s).length === 1 && /Enviado para car•••@exemplo\.com/.test(t), `${rot}: cadastra o e-mail na ficha e envia`, [grava, t.slice(0, 300)]);
  await fim(s, `${rot}, sem e-mail`);
  // já tem senha; o que não saiu, e tentar de novo; na fila; quem tem cargo de cima
  s = await abrir("geral", largura, { tela: "senha", id: 4106 }, comGente);
  ok(/A Elisa já tem senha\. Se esqueceu, usa o "Esqueci a senha"/.test(await plano(s)) && !(await visivel(s.page, botao, "Enviar")), `${rot}: quem já tem senha não recebe`);
  await foto(s, "4-ficha-ja-tem-senha", largura); await fim(s, `${rot}, já tem senha`);
  s = await abrir("geral", largura, { tela: "senha", id: 4102 }, (e) => { comGente(e); e.falham = [4102]; });
  await clicar(s.page, botao, "Enviar o acesso por e-mail");
  ok(/O e-mail não saiu agora/.test(await plano(s)), `${rot}: a falha aparece`); await foto(s, "5-ficha-nao-saiu", largura);
  await clicar(s.page, botao, "Enviar o acesso por e-mail");
  ok(/Enviado para bru•••/.test(await plano(s)) && posts(s).length === 2, `${rot}: e dá para tentar de novo`); await fim(s, `${rot}, a falha`);
  s = await abrir("local", largura, { tela: "senha", id: 4105 }, (e) => { comGente(e); e.impedem = { 4105: "tem cargo: quem envia é a secretaria do nível de cima" }; });
  ok(/Não dá para enviar: tem cargo/.test(await plano(s)) && !(await visivel(s.page, botao, "Enviar")), `${rot}: quem tem cargo de cima: a tela diz quem envia`); await fim(s, `${rot}, o cargo`);
  // sem e-mail E com outro impedimento: nem o campo aparece; se o impedimento chega com a tela aberta, o e-mail não é gravado
  const NIVEL = { 4103: "tem cargo: quem envia é a secretaria do nível de cima" };
  s = await abrir("local", largura, { tela: "senha", id: 4103 }, (e) => { comGente(e); e.impedem = NIVEL; });
  ok(/Não dá para enviar: tem cargo/.test(await plano(s)) && !(await s.page.$(campo)) && !(await visivel(s.page, botao, "Cadastrar")), `${rot}: sem e-mail e com cargo de cima: diz quem envia e não pede o e-mail`); await fim(s, `${rot}, o cargo sem e-mail`);
  s = await abrir("local", largura, { tela: "senha", id: 4103 }, comGente);
  await s.page.type(campo, "carla.teste@exemplo.com"); s.estado.impedem = NIVEL;
  await clicar(s.page, botao, "Cadastrar o e-mail e enviar o acesso");
  ok(/Não dá para enviar: tem cargo/.test(await plano(s)) && !posts(s, "/pessoas/4103/ficha/campo").length && !posts(s).length, `${rot}: o cargo veio com a tela aberta: o e-mail não é gravado nem o acesso enviado`); await fim(s, `${rot}, o cargo que chegou`);
  // várias, pela lista
  s = await abrir("sover", largura, { tela: "pessoas" }, comGente);
  ok(!(await visivel(s.page, botao, "Enviar o acesso")) && !(await visivel(s.page, ".pessoas .esc button.botao", "Acesso")), `${rot}: quem só vê não tem o envio nem o filtro`); await fim(s, `${rot}, só ver`);
  s = await abrir("geral", largura, { tela: "pessoas" }, (e) => { comGente(e); e.vagas = 2; e.falham = [4105]; });
  await clicar(s.page, ".pessoas .esc button.botao", "Acesso"); await semCortes(s, `${rot}, o filtro aberto`);
  await clicar(s.page, ".pessoas .esc li button, .pessoas .esc [role=option]", "Já criou a senha");
  t = await plano(s);
  ok(/Elisa Teste/.test(t) && !/Sueli Teste/.test(t) && /já criou a senha/.test(t), `${rot}: o filtro "Já criou a senha"`, t.slice(0, 400));
  await clicar(s.page, botao, "Enviar o acesso");
  t = await plano(s);
  ok(/Toque em quem vai receber o acesso/.test(t) && !/Elisa Teste/.test(t) && /o acesso venceu/.test(t) && s.estado.pedidos.some((p) => /acesso=sem/.test(p.busca)), `${rot}: a escolha começa por quem não tem acesso`, t.slice(0, 500));
  await clicar(s.page, botao, "Marcar as"); await semCortes(s, `${rot}, a escolha`); await foto(s, "6-lista-escolher", largura);
  ok(/5 escolhidas/.test(await plano(s)) || /4 escolhidas/.test(await plano(s)), `${rot}: marca a página de uma vez`, (await plano(s)).slice(0, 300));
  await clicar(s.page, botao, "Continuar");
  t = await plano(s);
  ok(/Quem recebe/.test(t) && /Quem fica de fora/.test(t) && /Carla Teste Souza.*Por quê: não tem e-mail na ficha/.test(t), `${rot}: quem recebe, quem fica de fora e por quê`, t.slice(0, 700));
  await semCortes(s, `${rot}, a confirmação`); await foto(s, "7-varias-confirma", largura);
  await rolarPara(s.page, "O que vai acontecer"); await foto(s, "7b-varias-o-que-acontece", largura);
  await clicar(s.page, botao, "Enviar o acesso a");
  t = await plano(s);
  ok(/Enviado para 2 pessoas/.test(t) && /1 pessoa na fila/.test(t) && /Não saiu 1 pessoa Davi/.test(t) && await visivel(s.page, botao, "Tentar de novo") && await s.page.evaluate(() => document.querySelector(".conteudo").scrollTop) === 0 && posts(s).length === 1 && !posts(s)[0].corpo.matriculas.includes(4103), `${rot}: diz quantos saíram e quantos esperam na fila`, t.slice(0, 500));
  await foto(s, "8-varias-resultado", largura);
  // o filtro do acesso fica guardado com a lista (#106), mas o do envio sai com ele: a volta mostra todos
  ok(await clicar(s.page, "#membrosRaiz button", "Voltar para Pessoas"), `${rot}: volta para Pessoas`); await calmo(s.page); await pausa(300);
  ok(!/acesso=/.test(s.estado.pedidos.filter((p) => p.caminho === "/pessoas" && p.busca.includes("porPagina")).pop().busca) && !(await visivel(s.page, ".pessoas .esc button.botao", "Acesso: ")), `${rot}: depois do envio, a lista volta a mostrar todos`, (await plano(s)).slice(0, 400));
  await fim(s, `${rot}, várias`);
  s = await abrir("geral", largura, { tela: "pessoas" }, comGente);
  await clicar(s.page, botao, "Enviar o acesso"); await clicar(s.page, ".pessoas .esc button[aria-label]", ""); await pausa(200);
  s.estado.gente = GENTE(); await clicar(s.page, botao, "Cancelar");
  await clicar(s.page, ".pessoas .esc button.botao", "Acesso"); await clicar(s.page, ".pessoas .esc li button, .pessoas .esc [role=option]", "Enviado");
  ok(/enviado em 02\/10/.test(await plano(s)), `${rot}: o filtro "Enviado" diz o dia`); await foto(s, "9-lista-enviado", largura);
  ok(await clicar(s.page, largura < 700 ? ".pessoas .cartoes button" : ".pessoas td button.nome", "~Teste"), `${rot}: abre uma ficha com o filtro posto`);
  if (largura < 700) await s.page.click("#btnVoltarCelular"); else await clicar(s.page, "#trilhaCasca button, #trilhaCasca a", "Pessoas");
  await calmo(s.page); await pausa(300);
  ok(/enviado em 02\/10/.test(await plano(s)) && await visivel(s.page, ".pessoas .esc button.botao", "Acesso: "), `${rot}: o filtro do acesso continua ao voltar da ficha (#106)`, (await plano(s)).slice(0, 400));
  await fim(s, `${rot}, o filtro`);
  // o e-mail que chega (o texto de verdade: api/shared/acessoEmail.js) e o botão dele
  const token = regrasAcesso.gerarToken();
  const email = regrasAcesso.montarEmail({ nome: "Sueli Teste Rocha", matricula: 4104, token, ate: "2026-10-11T15:00:00Z" });
  const ctx = await nav.createBrowserContext(); const page = await ctx.newPage();
  await page.setViewport({ width: largura, height: 800, isMobile: largura < 700, hasTouch: largura < 700 }); await page.setContent(email.html); await pausa(150);
  const lido = await page.evaluate(() => ({ texto: document.body.innerText.replace(/\s+/g, " "), href: document.querySelector("a").href, cabe: document.documentElement.scrollWidth <= window.innerWidth + 1, imagens: document.images.length }));
  ok(/Graça e paz, Sueli!/.test(lido.texto) && /4104/.test(lido.texto) && /Vale até 11\/10\/2026 e uma vez só/.test(lido.texto) && lido.href.endsWith("/#acesso=" + token) && lido.cabe && !lido.imagens, `${rot}: o e-mail tem a matrícula, o botão e a validade`, lido);
  if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `10-email-${largura}.png`), fullPage: true });
  await ctx.close();
  // o botão abre "Crie a sua senha"; abrir não gasta; o endereço fica limpo
  const visto = (p, id) => p.evaluate((x) => { const e = document.getElementById(x); return !!e && e.offsetParent !== null; }, id);
  s = await abrir("ninguem", largura, null, (e) => { e.acessoBom = token; }, "/index.html#acesso=" + token);
  let tela = await s.page.evaluate(() => ({ url: location.href, texto: document.body.innerText.replace(/\s+/g, " ") }));
  ok(await visto(s.page, "cxCriarSenha") && !(await visto(s.page, "cxLoginPainel")) && /4104 · Sueli Teste Rocha/.test(tela.texto) && !tela.url.includes(token) && !posts(s, "/auth/criar-senha").length, `${rot}: o botão abre "Crie a sua senha", sem gastar e sem deixar o endereço`, tela.url);
  await foto(s, "11-crie-a-sua-senha", largura);
  await s.page.type("#novaSenhaInput", "uma frase de teste"); await s.page.type("#novaSenhaRepetir", "uma frase de teste");
  await s.page.evaluate(() => document.querySelector("#formCriarSenha button[type=submit]").click()); await calmo(s.page); await pausa(400);
  const criou = posts(s, "/auth/criar-senha");
  ok(criou.length === 1 && criou[0].corpo.acesso === token && !("bilhete" in criou[0].corpo) && await visto(s.page, "cxPainelConteudo"), `${rot}: salvar cria a senha e já entra`);
  ok(await semRolagemLado(s.page) && !s.erros.length, `${rot}: a entrada sem rolagem nem erro`, s.erros); await s.ctx.close();
  // o botão que já foi usado: a tela de entrar, com o recado
  s = await abrir("ninguem", largura, null, null, "/index.html#acesso=" + token);
  ok(await visto(s.page, "cxLoginPainel") && !(await visto(s.page, "cxCriarSenha")) && /já foi usado ou venceu/.test(await s.page.evaluate(() => document.getElementById("resultadoLogin").innerText)), `${rot}: o botão usado ou vencido leva à entrada, com o recado`);
  await rolarPara(s.page, "Entrar"); await foto(s, "12-botao-usado", largura); await s.ctx.close();
  // com uma conta aberta na aba, o botão não troca de pessoa
  s = await abrir("geral", largura, { tela: "pessoas" }, (e) => { e.acessoBom = token; });
  await s.page.evaluate((x) => { location.hash = "#acesso=" + x; }, token); await pausa(400);
  ok(!(await visto(s.page, "cxCriarSenha")) && !posts(s, "/auth/acesso").length && !(await s.page.evaluate(() => location.hash)), `${rot}: com uma conta aberta, pede para sair antes`);
  await s.ctx.close();
}

/** o portão da #319: ao tocar no ☰ ou mudar a largura, a tela troca de desenho, e o campo em que a pessoa escrevia continua o MESMO, com o texto e o
 *  cursor. O campo é marcado na página: montado de novo, deixa de ser ele (vale também para a data escrita pela metade, que não se lê de fora) */
async function digitado() {
  const CASOS = [
    ["a ficha, o lápis do Nome da mãe", 1100, { tela: "ficha", id: 4101, secao: "dados" }, ["Nome da mãe"], '#membrosRaiz .edita input'],
    ["a ficha, o casamento", 1024, { tela: "ficha", id: 4101, secao: "familia" }, ["Registrar casamento"], '#membrosRaiz .campo input[type="text"]'],
    ["completar o arrolamento", 1100, { tela: "completar", matricula: 4401, congregacaoId: null }, null, "#quando"],
    ["o endereço", 900, { tela: "endereco", id: 4101 }, null, "#membrosRaiz .endereco input"],
    ["a fila, o cadastro aberto", 900, { tela: "fila" }, ["~Teste"], "#membrosRaiz .fila input:not([type=checkbox])"],
    ["o modelo novo da carteirinha", 900, { tela: "carteirinhas", congregacaoId: null }, ["Novo modelo"], "#membrosRaiz .novo-form input"]
  ];
  for (const [nome, largura, rota, abre, campo] of CASOS) {
    const rot = `digitado ${largura}, ${nome}`;
    const s = await abrir("geral", largura, rota, dadosDoMenu);
    if (abre) {
      const [texto] = abre;
      if (nome.startsWith("a ficha, o lápis")) await s.page.click(`[aria-label="Mudar ${texto}"]`);
      else await clicar(s.page, nome.startsWith("a fila") ? "#membrosRaiz .fila button.card" : "#membrosRaiz button", texto);
    }
    await pausa(300);
    const ha = await s.page.evaluate((c) => { const el = [...document.querySelectorAll(c)].find((x) => x.offsetParent !== null); if (el) { window.__campo = el; el.focus(); } return !!el; }, campo);
    ok(ha, `${rot}: o campo está na tela`);
    if (!ha) { await s.ctx.close(); continue; }
    await s.page.keyboard.press("End"); await s.page.keyboard.type("12");
    const ver = () => s.page.evaluate(() => ({ mesmo: window.__campo.isConnected && window.__campo.offsetParent !== null, valor: window.__campo.value, foco: document.activeElement === window.__campo,
      celular: document.querySelector("#membrosRaiz .sv").classList.contains("celular") }));
    const antes = await ver();
    const igual = (x) => x.mesmo && x.valor === antes.valor;
    await foto(s, `digitado-antes-${CASOS.findIndex((c) => c[0] === nome)}`, largura);
    await s.page.click("#btnRecolherMenu"); await pausa(400);
    let agora = await ver();
    ok(agora.celular !== antes.celular, `${rot}: o ☰ troca o desenho da tela`, [antes, agora]);
    ok(igual(agora), `${rot}: o ☰ encolhe o menu e o texto fica`, [antes, agora]);
    await s.page.click("#btnRecolherMenu"); await pausa(400);
    agora = await ver();
    ok(igual(agora), `${rot}: o ☰ abre o menu e o texto fica`, [antes, agora]);
    await foto(s, `digitado-${CASOS.findIndex((c) => c[0] === nome)}`, largura);
    await s.page.evaluate(() => window.__campo.focus());
    for (const w of [1400, largura]) {
      await s.page.setViewport({ width: w, height: 800 }); await pausa(400);
      agora = await ver();
      ok(igual(agora) && agora.foco, `${rot}: a janela em ${w} px, o texto e o cursor ficam`, [antes, agora]);
    }
    await s.ctx.close();
  }
}

// ---------------------------------------------------------------- abrir uma ficha e voltar: a lista como estava (#106)
async function voltarLista(largura) {
  const rot = `voltar à lista ${largura} (Geral)`, cel = largura < 700;
  const s = await abrir("geral", largura, { tela: "pessoas" });
  const campo = "#membrosRaiz .pessoas input[type=search]";
  const agora = () => s.page.evaluate((c) => ({ busca: (document.querySelector(c) || {}).value, chips: [...document.querySelectorAll("#membrosRaiz .pessoas .esc button.botao")].map((b) => (b.textContent || "").replace(/\s+/g, " ").trim()) }), campo);
  const ultimo = () => s.estado.pedidos.filter((p) => p.caminho === "/pessoas" && p.busca.includes("porPagina")).pop()?.busca || "";
  await s.page.type(campo, "Teste"); await pausa(400); await calmo(s.page);
  await clicar(s.page, ".pessoas .esc button.botao", "Situação"); await clicar(s.page, ".pessoas .esc li button", "Em comunhão");
  await clicar(s.page, ".pessoas .esc button.botao", "Sede administrativa"); await clicar(s.page, ".pessoas .esc li button", "Vila Nova");
  const antes = await agora(), pedido = ultimo();
  ok(antes.busca === "Teste" && /busca=Teste/.test(pedido) && /congregacaoId=7/.test(pedido) && /situacao=EM_COMUNHAO/.test(pedido), `${rot}: a busca e os filtros valem`, [antes, pedido]);
  ok(await clicar(s.page, cel ? ".pessoas .cartoes button" : ".pessoas td button.nome", "~Bruno"), `${rot}: abre a ficha`);
  ok(!(await s.page.$(campo)), `${rot}: está na ficha`);
  if (cel) await s.page.click("#btnVoltarCelular"); else ok(await clicar(s.page, "#trilhaCasca button, #trilhaCasca a", "Pessoas"), `${rot}: toca em Pessoas no caminho do alto`);
  await calmo(s.page); await pausa(400); await calmo(s.page);
  const depois = await agora();
  ok(JSON.stringify(depois) === JSON.stringify(antes), `${rot}: a busca e os filtros continuam na tela`, [antes, depois]);
  ok(ultimo() === pedido, `${rot}: e a lista pedida é a mesma`, [pedido, ultimo()]);
  await foto(s, "voltar-lista", largura);
  // sair do módulo e entrar de novo: a lista inteira
  await s.page.evaluate(() => entrarModulo("eventos")); await calmo(s.page);
  await s.page.evaluate(() => entrarModulo("membresia")); await calmo(s.page);
  await s.page.evaluate(() => abrirMembrosCasca({ tela: "pessoas" })); await calmo(s.page); await pausa(300);
  ok((await agora()).busca === "" && !/busca=|situacao=/.test(ultimo()), `${rot}: quem entra de novo em Membros começa com a lista inteira`, [await agora(), ultimo()]);
  await fim(s, rot);
}

// ---------------------------------------------------------------- a busca guardada vale só ao voltar: pelo menu, pelas pílulas e pelos avisos, a lista começa limpa (#106)
async function listaLimpa(largura) {
  const rot = `lista limpa ${largura} (Geral)`, cel = largura < 700, campo = "#membrosRaiz .pessoas input[type=search]", ficha = cel ? ".pessoas .cartoes button" : ".pessoas td button.nome";
  let s = await abrir("geral", largura, { tela: "pessoas" });
  const pedidos = (n = 0) => s.estado.pedidos.slice(n).filter((p) => p.caminho === "/pessoas" && p.busca.includes("porPagina")).map((p) => p.busca);
  const valor = () => s.page.evaluate((c) => (document.querySelector(c) || {}).value, campo);
  const assenta = async () => { await calmo(s.page); await pausa(400); await calmo(s.page); };
  const procurar = async () => {
    await s.page.click(campo, { clickCount: 3 }); await s.page.type(campo, "Bruno"); await assenta();
    await clicar(s.page, ".pessoas .esc button.botao", "Situação"); await clicar(s.page, ".pessoas .esc li button", "Em comunhão"); await assenta();
    ok(/busca=Bruno/.test(pedidos().pop()) && /situacao=EM_COMUNHAO/.test(pedidos().pop()), `${rot}: a busca e a situação valem`, pedidos().pop());
  };
  const pilulaOuMenu = (nome) => clicar(s.page, cel ? ".pilulas-topo button" : "#membrosMenuRaiz button.item", nome);
  const limpa = async (n, como) => { await assenta(); const v = pedidos(n), c = await valor(); ok(v.length > 0 && v.every((b) => !/busca=|situacao=|congregacaoId=|acesso=/.test(b) && /pagina=1&/.test(b)) && c === "", `${rot}: ${como}: a lista começa limpa`, [v, c]); };
  for (const aviso of ["sem CPF no rol", "sem departamento", "no rol este mês"]) {
    await procurar();
    ok(await pilulaOuMenu("Painel"), `${rot}: vai ao Painel`); await assenta();
    if (await visivel(s.page, ".painel button", "Ver todos os avisos")) await clicar(s.page, ".painel button", "Ver todos os avisos");
    if (await visivel(s.page, ".painel button", "Tudo da Igreja")) await clicar(s.page, ".painel button", "Tudo da Igreja");
    const n = s.estado.pedidos.length;
    ok(await clicar(s.page, ".painel button", "~" + aviso), `${rot}: toca no aviso "${aviso}"`);
    await limpa(n, `pelo aviso "${aviso}"`);
  }
  await foto(s, "lista-limpa-aviso", largura);
  await procurar(); await pilulaOuMenu("Painel"); await assenta();
  let n = s.estado.pedidos.length;
  ok(await pilulaOuMenu("Pessoas"), `${rot}: toca em Pessoas`); await limpa(n, cel ? "pela pílula" : "pelo menu");
  // ir às Saídas (#78) e voltar a Pessoas: a tela delas abre, e a lista começa limpa
  await procurar();
  if (cel) await s.page.evaluate(() => abrirMembrosCasca({ tela: "saidas" })); else ok(await pilulaOuMenu("Saídas"), `${rot}: toca em Saídas no menu`);
  await assenta();
  ok(pediu(s.estado, "/saidas-do-rol") && !(await s.page.$(campo)) && /saídas (· out|em outubro)/.test(await textoTela(s.page)), `${rot}: as Saídas abrem`, (await textoTela(s.page)).slice(0, 300)); await foto(s, "lista-limpa-saidas", largura);
  if (cel) { await s.page.click("#btnVoltarCelular"); await assenta(); }
  n = s.estado.pedidos.length;
  ok(await pilulaOuMenu("Pessoas"), `${rot}: volta a Pessoas`); await limpa(n, "depois das Saídas");
  // da ficha: o caminho do alto (ou o ←) volta com a busca; o menu começa de novo; a ficha aberta pela busca do alto não traz a busca velha
  await procurar(); await clicar(s.page, ficha, "~Bruno"); await assenta();
  if (!cel) {
    n = s.estado.pedidos.length; await pilulaOuMenu("Pessoas"); await limpa(n, "da ficha, pelo menu");
    await procurar(); await clicar(s.page, ficha, "~Bruno"); await assenta();
  }
  n = s.estado.pedidos.length;
  if (cel) await s.page.click("#btnVoltarCelular"); else await clicar(s.page, "#trilhaCasca button, #trilhaCasca a", "Pessoas");
  await assenta();
  ok(/busca=Bruno/.test(pedidos(n).pop() || "") && await valor() === "Bruno", `${rot}: ao voltar da ficha, a busca continua`, [pedidos(n), await valor()]);
  if (!cel) {
    await pilulaOuMenu("Painel"); await assenta();
    await s.page.evaluate(() => abrirMembrosCasca({ tela: "ficha", id: 4102 })); await assenta();
    n = s.estado.pedidos.length; await clicar(s.page, "#trilhaCasca button, #trilhaCasca a", "Pessoas"); await limpa(n, "da ficha que não veio da lista");
  }
  await fim(s, rot);
  // outra pessoa no mesmo aparelho, sem recarregar a página
  s = await abrir("geral", largura, { tela: "pessoas" });
  await procurar(); await s.page.type(campo, "xyz");   // sai antes de a busca valer
  await s.page.evaluate(() => limparSessao()); await pausa(700);
  n = s.estado.pedidos.length;
  const outra = PERFIS.local;
  await s.page.evaluate((x) => { for (const k in x) sessionStorage.setItem(k, x[k]); }, { authToken: "tok-local-simulado", authNome: outra.authNome, authPermissoes: JSON.stringify(outra.authPermissoes), authMatricula: outra.authMatricula, authNivel: outra.authNivel || "", authGeral: outra.authGeral || "0" });
  await s.page.evaluate(() => entrarModulo("membresia")); await assenta(); await s.page.evaluate(() => abrirMembrosCasca({ tela: "pessoas" }));
  await limpa(n, "outra pessoa no mesmo aparelho"); await s.ctx.close();
  // o envio do acesso cancelado na página 2: a lista de todos volta à página 1
  s = await abrir("geral", largura, { tela: "pessoas" }, (e) => { e.gente = Array.from({ length: 45 }, (_, i) => pessoa(5001 + i, "Pessoa Teste " + (i + 1))); });
  await clicar(s.page, ".pessoas button.botao, .pessoas button", "Enviar o acesso"); await assenta();
  ok(await s.page.evaluate(() => { const b = [...document.querySelectorAll("#membrosRaiz .pessoas button")].find((x) => x.offsetParent && (x.getAttribute("aria-label") === "Próxima página" || x.textContent.trim() === "Próximas")); if (b) b.click(); return !!b; }), `${rot}: vai à página 2 do envio`); await assenta();
  ok(/pagina=2&/.test(pedidos().pop()) && /acesso=sem/.test(pedidos().pop()), `${rot}: está na página 2 de quem não tem acesso`, pedidos().pop());
  n = s.estado.pedidos.length; await clicar(s.page, ".pessoas button", "Cancelar"); await limpa(n, "o envio cancelado");
  await fim(s, `${rot}, o envio`);
}

// ---------------------------------------------------------------- o cadastro novo: o erro aparece na etapa em que se digita (#106)
async function cadastroErros(largura) {
  const rot = `cadastro novo ${largura} (local)`;
  const s = await abrir("local", largura, { tela: "cadastrar" }, (e) => { e.congs = e.congs.slice(0, 1); });
  const campo = async (rotulo, valor) => {
    const h = await s.page.evaluateHandle((t) => [...document.querySelectorAll("#membrosRaiz .cad label")].find((l) => l.textContent.trim().startsWith(t)).control, rotulo);
    if (/^\d{4}-/.test(valor)) await h.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, valor);
    else { await h.evaluate((e) => { e.focus(); e.select(); }); await s.page.keyboard.press("Backspace"); if (valor) await h.type(valor); await h.evaluate((e) => e.blur()); }
    await pausa(600); await calmo(s.page);
  };
  const proximo = () => clicar(s.page, "#membrosRaiz .cad button", "Próximo");
  const estado = () => s.page.evaluate(() => ({ erro: (document.querySelector("#membrosRaiz .cad .erro[role=alert]") || {}).textContent || "", rotulos: [...document.querySelectorAll("#membrosRaiz .cad label")].map((l) => l.textContent.trim()).join("|") }));
  const para = async (oQue, frase, etapa) => { await proximo(); const e = await estado(); ok(frase.test(e.erro) && e.rotulos.includes(etapa), `${rot}: ${oQue}: avisa na própria etapa`, e); if (!e.rotulos.includes(etapa)) await clicar(s.page, "#membrosRaiz .cad button", "Voltar"); };
  await campo("Nome completo", "Lucas Teste Modelo"); await clicar(s.page, "#membrosRaiz .cad button", "Masculino");
  await campo("Nascimento", "2030-01-01"); await para("nascimento no futuro", /nascimento não pode ser no futuro/, "Nascimento");
  await campo("Nascimento", "2001-04-09"); await campo("CPF", "111.111.111-11"); await para("CPF inválido", /CPF inválido/, "CPF");
  await foto(s, "cadastro-cpf", largura);
  await campo("CPF", ""); await proximo(); await proximo();
  await campo("Celular", "91 98877"); await para("celular incompleto", /Celular incompleto/, "Celular");
  await foto(s, "cadastro-celular", largura);
  await campo("Celular", "91 98877-6655"); await campo("E-mail", "lucas@"); await para("e-mail incompleto", /E-mail incompleto/, "E-mail");
  await campo("E-mail", "lucas@exemplo.test"); await proximo();
  await campo("Data de entrada", "2030-01-01"); await para("entrada no futuro", /entrada não pode ser depois de hoje/, "Data de entrada");
  await campo("Data de entrada", "2020-05-03"); await proximo();
  ok(await visivel(s.page, "#membrosRaiz .cad button", "Salvar o cadastro"), `${rot}: com tudo certo, chega em Conferir`, await estado());
  await fim(s, rot);
}

// ---------------------------------------------------------------- o cadeado da ficha diz o motivo ao tocar (#106): no celular não há o passar o mouse
async function cadeado(largura) {
  const rot = `cadeado ${largura} (local)`, MOTIVO = "só a Secretaria Geral muda";
  const s = await abrir("local", largura, { tela: "ficha", id: 4101, secao: "dados" }, dadosDoMenu);
  const aVista = () => s.page.evaluate((m) => [...document.querySelectorAll("#membrosRaiz *")].some((x) => !x.children.length && x.offsetParent !== null && x.textContent.trim() === m), MOTIVO);
  const tocar = () => s.page.evaluate(() => { const b = document.querySelector("#membrosRaiz .trava"); if (b) { b.scrollIntoView({ block: "center" }); b.click(); } return !!b; });
  ok(await tocar(), `${rot}: o cadeado está na linha do CPF`);
  await pausa(200);
  ok(await aVista(), `${rot}: tocar mostra o motivo escrito`);
  ok(await s.page.evaluate(() => { const r = document.querySelector("#membrosRaiz .trava").getBoundingClientRect(); return r.width >= 36 && r.height >= 36; }), `${rot}: o alvo tem o tamanho do lápis`);
  await foto(s, "cadeado", largura);
  await tocar(); await pausa(200);
  ok(!(await aVista()), `${rot}: tocar de novo esconde`);
  await fim(s, rot, /conceicao\.teste@exemplo/);   // o e-mail comprido de mentira quebra, e já quebrava
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({
    executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-membros-cel-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
  });
  const so = process.env.SO ? process.env.SO.split(",") : null;
  const provas = { painel, soVe, painelLocal, pessoas, ficha, fila, completar, repetidas, desfazerJuncao, carteirinhas, semFoto, importarPrevia, importarSituacao, importarMapa, importarFeita, minhaVida, acesso, excluirFichas, acessoEmail, voltarLista, listaLimpa, cadastroErros, cadeado };
  try {
    for (const [nome, f] of Object.entries({ semFoto, desfazerJuncao, importarSituacao, voltarLista, listaLimpa, cadastroErros, cadeado })) if (so && so.includes(nome)) { console.log(`${nome} (1280 px)`); await f(1280); }
    if (!so || so.includes("notebook")) { console.log("notebook (1280 px)"); try { await notebook(); } catch (e) { falhas++; total++; console.log(`  ✗ notebook: ERRO no roteiro: ${e && e.message}`); } }
    if (!so || so.includes("menu")) for (const largura of [1366, 1280]) { console.log(`menu (${largura} px)`); try { await menuFixo(largura); } catch (e) { falhas++; total++; console.log(`  ✗ menu ${largura}: ERRO no roteiro: ${e && e.message}`); } }
    if (!so || so.includes("tablet")) for (const largura of process.env.LARGURAS ? process.env.LARGURAS.split(",").map(Number) : [641, 768, 900, 1024, 1160, 1210, 1401, 1536]) { console.log(`tablet (${largura} px)`); try { await tablet(largura); } catch (e) { falhas++; total++; console.log(`  ✗ tablet ${largura}: ERRO no roteiro: ${e && e.message}`); } }
    if (!so || so.includes("excluirFichas")) for (const largura of [1366, 1280, 900]) { console.log(`excluirFichas (${largura} px)`); try { await excluirFichas(largura); } catch (e) { falhas++; total++; console.log(`  ✗ excluirFichas ${largura}: ERRO no roteiro: ${e && e.message}`); } }
    if (!so || so.includes("acessoEmail")) for (const largura of [1366, 1100]) { console.log(`acessoEmail (${largura} px)`); try { await acessoEmail(largura); } catch (e) { falhas++; total++; console.log(`  ✗ acessoEmail ${largura}: ERRO no roteiro: ${e && e.message}`); } }
    if (!so || so.includes("digitado")) { console.log("digitado (900 a 1400 px)"); try { await digitado(); } catch (e) { falhas++; total++; console.log(`  ✗ digitado: ERRO no roteiro: ${e && e.message}`); } }
    for (const largura of [360, 390, 412]) {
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
