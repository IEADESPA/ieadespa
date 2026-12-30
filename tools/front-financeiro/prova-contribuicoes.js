// prova-contribuicoes.js — a prova de "MINHAS CONTRIBUIÇÕES" (parte 11a, issue #134; rodada 37, "r37-contribuicoes", opção 1) no Edge sem tela, com a
// casca e o build de verdade e a API de mentira de dados-contribuicoes.js (a regra do servidor). Chamada pelo navegador.js (SO=contribuicoes).
// A Márcia Alves de mentira, de Vila Nova, na segunda 22/02/2027, 10h15 (o dia do desenho): janeiro fechado pelo Conselho Fiscal, fevereiro aberto,
// um Pix esperando e um não confirmado.
"use strict";

module.exports = async function provarContribuicoes(f) {
  const { abrir, fechar, ok, calmo, espera } = f;
  const R = "/api/minhas-contribuicoes/700501", P = "/api/meu-dizimo-digital/700501";
  const AGORA = "2027-02-22T13:15:00Z";
  const pedidosM = (api, caminho, metodo) => api.membro.estado.pedidos.filter((x) => x.caminho === caminho && x.metodo === metodo);
  async function esperarM(api, caminho, metodo, antes, ms = 4000) {
    const fim = Date.now() + ms;
    while (Date.now() < fim) { if (pedidosM(api, caminho, metodo).length > antes) return pedidosM(api, caminho, metodo).slice(-1)[0]; await espera(50); }
    return null;
  }
  const esperarSel = (page, sel) => page.waitForSelector(sel, { timeout: 6000 }).catch(() => null);
  const textoMembro = (page) => page.evaluate(() => (document.querySelector(".sv.minha") || document.body).innerText.replace(/\s+/g, " "));
  const textoDe = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length > 0).map((e) => e.innerText.replace(/\s+/g, " ").trim()), sel);
  async function clicarM(page, texto, raiz = ".sv.minha") {
    const feito = await page.evaluate((texto, raiz) => {
      const el = [...(document.querySelector(raiz) || document.body).querySelectorAll("button")].find((b) => b.textContent.replace(/\s+/g, " ").trim() === texto && b.offsetParent !== null);
      if (el) el.click();
      return !!el;
    }, texto, raiz);
    await calmo(page);
    return feito;
  }
  // o mês na lista "2027, mês a mês" (o botão tem o nome, a situação e o total em linhas separadas)
  async function clicarMes(page, mes) {
    const feito = await page.evaluate((mes) => {
      const el = [...document.querySelectorAll(".sv.minha button[aria-pressed]")].find((b) => b.innerText.startsWith(`${mes} · `) && b.offsetParent !== null);
      if (el) el.click();
      return !!el;
    }, mes);
    await calmo(page);
    return feito;
  }
  async function escrever(page, sel, txt) {
    await page.evaluate((sel) => { const e = document.querySelector(sel); if (e) { e.focus(); e.select(); } }, sel);
    await page.keyboard.press("Backspace");
    if (txt) await page.keyboard.type(txt, { delay: 6 });
  }
  async function abrirPagina(disp, opcoes = {}) {
    const s = await abrir("membro", disp, { agora: AGORA, ...opcoes });
    const antes = pedidosM(s.api, R, "GET").length;
    const foi = disp === "celular" ? await clicarM(s.page, "Contribuições") : await clicarM(s.page, "Minhas contribuições", ".sv.minha nav.sub");
    await esperarM(s.api, R, "GET", antes);
    await calmo(s.page); await espera(200); await calmo(s.page);
    return { ...s, foi };
  }

  // ================= o notebook: fevereiro aberto (o mês que abre), janeiro fechado =================
  let s = await abrirPagina("notebook");
  let { page, api } = s;
  ok(s.foi, "membro: \"Minhas contribuições\" no menu \"Minha ficha\" (o antigo \"Meus dízimos\")");
  let t = await textoMembro(page);
  ok(t.includes("Minhas contribuições o que a tesouraria lançou no seu nome · só você vê · 22/02/2027"), "o título e o subtítulo da r37", t.slice(0, 200));
  ok(t.includes("Em 2027 R$ 1.020,00 janeiro e fevereiro Recibos 5 no seu nome Pix esperando 1 o recibo da tesouraria"), "os 3 números do alto", t.slice(0, 400));
  ok(t.includes("2027, mês a mês Fevereiro · 2 recibos aberto · a tesouraria ainda lança R$ 340,00 Janeiro · 3 recibos fechado pelo Conselho Fiscal em 17/02 R$ 680,00 "
    + "Até 31/12/2026, as contribuições ficaram no sistema antigo."), "\"2027, mês a mês\": fevereiro aberto, janeiro fechado pelo Conselho Fiscal, a nota do sistema antigo", t);
  ok(t.includes("Informar um dízimo dado por Pix A oferta de culto não tem nome: não aparece aqui. Aparecem o dízimo e a oferta voluntária lançados no seu nome."),
    "o botão do Pix e a nota da oferta de culto", t);
  ok(t.includes("Os recibos de fevereiro aberto Dízimo de fevereiro, entregue em janeiro 30/01 · recibo nº 70.205 · bloco 1.404 · mês posterior: soma em fevereiro R$ 300,00 "
    + "Oferta voluntária 10/02 · recibo nº 70.251 · bloco 1.405 R$ 40,00 Dízimo por Pix · R$ 200,00 14/02 · você informou · esperando o recibo da tesouraria esperando "
    + "Fevereiro ainda está aberto: se faltar um recibo, fale com a tesouraria de Vila Nova."), "os recibos de fevereiro (o mês posterior, a oferta, o Pix esperando) e o pé", t);
  let forma = await page.evaluate(() => {
    const pos = (txt) => { const h = [...document.querySelectorAll(".sv.minha h2")].find((x) => x.textContent.trim().startsWith(txt)); return h ? Math.round(h.getBoundingClientRect().left) : null; };
    const sel = [...document.querySelectorAll(".sv.minha button[aria-pressed=true]")].map((b) => b.innerText.split("\n")[0]);
    return { meses: pos("2027, mês a mês"), recibos: pos("Os recibos de"), sel, cab: !!document.querySelector(".sv.minha .cab .foto"), menu: !!document.querySelector(".sv.minha nav.sub"),
      recolhido: (document.getElementById("sidebar") || { classList: { contains: () => null } }).classList.contains("recolhido"),
      cartoes: [...document.querySelectorAll("#subMeupainelMinhavida > .vida-grade, #subMeupainelMinhavida > .vida-mais-secao")].filter((e) => e.getClientRects().length > 0).length };
  });
  ok(forma.meses !== null && forma.recibos !== null && forma.meses < forma.recibos, "os meses à esquerda, os recibos à direita", forma);
  ok(JSON.stringify(forma.sel) === JSON.stringify(["Fevereiro · 2 recibos"]), "o mês que abre é o mais novo (fevereiro), marcado", forma.sel);
  ok(!forma.cab && !forma.menu && forma.recolhido === false && forma.cartoes === 0, "a página cheia: sem o cabeçalho da ficha, sem o menu da direita, o menu da esquerda aberto, sem os cartões da casca", forma);
  ok(await clicarMes(page, "Janeiro"), "tocar em janeiro");
  t = await textoMembro(page);
  ok(t.includes("Os recibos de janeiro fechado Dízimo e oferta voluntária 05/01 · recibo nº 70.064 · bloco 1.401 R$ 320,00 Dízimo por Pix 15/01 · recibo nº 70.131 · bloco 1.402 · "
    + "o Pix que você informou, ligado a este recibo R$ 200,00 Dízimo 28/01 · recibo nº 70.198 · bloco 1.403 R$ 160,00 Janeiro está fechado: estes recibos não mudam mais."),
    "os recibos de janeiro (com a voluntária junto, o Pix ligado) e o pé do mês fechado", t);
  ok(JSON.stringify((await textoDe(page, ".sv.minha button[aria-pressed=true]")).map((x) => x.split(" · ")[0])) === JSON.stringify(["Janeiro"]), "janeiro marcado");
  // a página do Pix
  ok(await clicarM(page, "Informar um dízimo dado por Pix"), "o botão do Pix abre a página do Pix");
  await esperarSel(page, "#fpValor");
  t = await textoMembro(page);
  ok(t.includes("Minhas contribuições · o dízimo por Pix a tesouraria escreve o recibo de papel no bloco · 22/02/2027 Voltar"), "o título da página do Pix e o Voltar", t.slice(0, 200));
  ok(t.includes("Informar um dízimo dado por Pix O normal é entregar à tesouraria. Mesmo pelo Pix, ela escreve o recibo de papel no bloco, e você vê o número aqui. Valor* R$ Dia e hora do Pix* "
    + "Para a conta Conta geral da Igreja (Pix pelo CNPJ) Informar à tesouraria"), "o formulário do r22 (o aviso da r37 dentro, a conta do servidor)", t);
  ok(t.includes("Um Pix não confirmado não confirmado O Pix 14/02, R$ 200,00 A tesouraria não confirmou em 16/02 O motivo o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262 "
    + "Você também foi avisada no sininho. Não concorda? Fale com a tesouraria de Vila Nova."), "o Pix não confirmado: os fatos, o motivo e o aviso no sininho", t);
  forma = await page.evaluate(() => {
    const pos = (txt) => { const h = [...document.querySelectorAll(".sv.minha h2")].find((x) => x.textContent.trim().startsWith(txt)); return h ? Math.round(h.getBoundingClientRect().left) : null; };
    const trilha = [...document.querySelectorAll("#trilhaCasca, .trilha-casca, [data-trilha]")].map((e) => e.innerText.replace(/\s+/g, " ").trim()).filter(Boolean);
    return { form: pos("Informar um dízimo"), nao: pos("Um Pix não confirmado"), quando: (document.querySelector("#fpQuando") || {}).value, trilha };
  });
  ok(forma.form !== null && forma.nao !== null && forma.form < forma.nao && forma.quando === "22/02, 10h15", "o formulário à esquerda, o não confirmado à direita; a hora de agora já vem", forma);
  // sem valor, não manda; o dia que não existe, não manda; o dia depois de hoje, o servidor recusa
  let antesP = pedidosM(api, P, "POST").length;
  await clicarM(page, "Informar à tesouraria");
  t = await textoMembro(page);
  ok(pedidosM(api, P, "POST").length === antesP && t.includes("Informe o valor do Pix."), "sem o valor: não manda");
  await escrever(page, "#fpValor", "150,00");
  await escrever(page, "#fpQuando", "31/02, 10h00");
  await clicarM(page, "Informar à tesouraria");
  t = await textoMembro(page);
  ok(pedidosM(api, P, "POST").length === antesP && t.includes("Escreva o dia e a hora como 18/11, 21h12."), "31/02 não existe: não manda");
  await escrever(page, "#fpQuando", "23/02 10:00");
  await clicarM(page, "Informar à tesouraria");
  let pm = await esperarM(api, P, "POST", antesP);
  await calmo(page);
  t = await textoMembro(page);
  ok(pm && JSON.stringify(pm.corpo) === JSON.stringify({ valor: "150,00", pixEm: "2027-02-23T10:00" }) && t.includes("O dia do Pix é depois de hoje: confira a data."),
    "o dia depois de hoje volta com a mensagem do servidor", pm && pm.corpo);
  antesP = pedidosM(api, P, "POST").length;
  const antesR = pedidosM(api, R, "GET").length;
  await escrever(page, "#fpQuando", "22/02, 10h15");
  await clicarM(page, "Informar à tesouraria");
  pm = await esperarM(api, P, "POST", antesP);
  await esperarM(api, R, "GET", antesR);
  await calmo(page); await espera(300);
  const depois = await page.evaluate(() => ({ valor: (document.querySelector("#fpValor") || {}).value, corpo: document.body.innerText.replace(/\s+/g, " ") }));
  ok(pm && JSON.stringify(pm.corpo) === JSON.stringify({ valor: "150,00", pixEm: "2027-02-22T10:15" }) && depois.valor === "", "informa o Pix (só o valor e o dia e a hora) e o valor limpa", pm && pm.corpo);
  ok(depois.corpo.includes("Informado à tesouraria de Vila Nova.") && pedidosM(api, R, "GET").length > antesR, "o aviso de informado e a página lida de novo");
  ok(await clicarM(page, "Voltar"), "Voltar");
  t = await textoMembro(page);
  ok(t.includes("Os recibos de janeiro"), "de volta à lista, no mês que estava escolhido (janeiro)", t.slice(0, 300));
  await clicarMes(page, "Fevereiro");
  t = await textoMembro(page);
  ok(t.includes("Pix esperando 2 o recibo da tesouraria") && t.includes("Dízimo por Pix · R$ 150,00 22/02 · você informou · esperando o recibo da tesouraria esperando"),
    "de volta à lista: 2 Pix esperando e o novo em fevereiro", t);
  await fechar(s, "Minhas contribuições no notebook");

  // ================= o atalho da casca: "Minhas contribuições" em "O que é meu" abre a página nova =================
  s = await abrir("membro", "notebook", { agora: AGORA });
  ({ page, api } = s);
  await calmo(page); await espera(300);
  let antes = pedidosM(api, R, "GET").length;
  const atalho = await page.evaluate(() => {
    const b = [...document.querySelectorAll("#minhaVidaAtalhos button")].find((x) => x.innerText.includes("Minhas contribuições"));
    if (b) b.click();
    return b ? b.getAttribute("data-on-click") : null;
  });
  await esperarM(api, R, "GET", antes);
  await calmo(page); await espera(300); await calmo(page);
  t = await textoMembro(page);
  ok(atalho === "abrirMinhasContribuicoesCasca" && t.includes("Minhas contribuições o que a tesouraria lançou no seu nome"), "o atalho \"Minhas contribuições\" de \"O que é meu\" abre a página nova (não a antiga da v7)",
    [atalho, t.slice(0, 120)]);
  await fechar(s, "o atalho da casca");

  // ================= o celular: os 2 números, os recibos do mês, o botão; os meses embaixo; a página do Pix com o ← =================
  s = await abrirPagina("celular");
  ({ page, api } = s);
  ok(s.foi, "celular: a pílula \"Contribuições\"");
  t = await textoMembro(page);
  ok(t.startsWith("Em 2027 R$ 1.020,00 janeiro e fevereiro Recibos 5 no seu nome Os recibos de fevereiro aberto") && !t.includes("Pix esperando 1") && !t.includes("Linha do tempo"),
    "celular: os 2 primeiros números, os recibos de fevereiro logo embaixo, sem as pílulas da ficha", t.slice(0, 200));
  ok(t.indexOf("Informar um dízimo dado por Pix") > t.indexOf("Os recibos de fevereiro") && t.indexOf("2027, mês a mês") > t.indexOf("Informar um dízimo dado por Pix"),
    "celular: o botão depois dos recibos; os meses embaixo do botão", t);
  ok(t.includes("30/01 · recibo nº 70.205 · bloco 1.404 R$ 300,00") && !t.includes("mês posterior: soma"), "celular: a linha do recibo sem a nota", t);
  let cel = await page.evaluate(() => { const vis = (e) => !!e && getComputedStyle(e).display !== "none" && e.getClientRects().length > 0;
    const p = document.getElementById("pilulasCelular");
    return { pilulas: vis(p) ? p.innerText.replace(/\s+/g, " ").trim() : "", voltar: vis(document.getElementById("btnVoltarCelular")), menu: vis(document.getElementById("btnMenuCelular")),
      lado: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }; });
  ok(cel.pilulas.includes("Início") && cel.pilulas.includes("Minha vida") && !cel.voltar && cel.menu && !cel.lado, "celular: as pílulas da casca e o menu (≡), sem a seta, sem rolar de lado", cel);
  ok(await clicarMes(page, "Janeiro"), "celular: tocar em janeiro na lista de baixo");
  await espera(400);
  t = await textoMembro(page);
  ok(t.includes("Os recibos de janeiro fechado") && t.includes("15/01 · recibo nº 70.131 · bloco 1.402 R$ 200,00") && !t.includes("o Pix que você informou"),
    "celular: os recibos de janeiro, sem a nota", t.slice(0, 500));
  ok(await clicarM(page, "Informar um dízimo dado por Pix"), "celular: o botão do Pix");
  await esperarSel(page, "#fpValor");
  t = await textoMembro(page);
  ok(t.indexOf("Um Pix não confirmado") >= 0 && t.indexOf("Um Pix não confirmado") < t.indexOf("Informar um dízimo dado por Pix")
    && t.includes("O normal é entregar à tesouraria. Pelo Pix, ela escreve o recibo no bloco, e o número aparece aqui."), "celular: o não confirmado em cima, o formulário embaixo, o aviso curto", t);
  cel = await page.evaluate(() => { const vis = (e) => !!e && getComputedStyle(e).display !== "none" && e.getClientRects().length > 0; return { voltar: vis(document.getElementById("btnVoltarCelular")) }; });
  ok(cel.voltar, "celular: na página do Pix, a seta ← no alto (volta à lista)", cel);
  await page.evaluate(() => { const b = document.getElementById("btnVoltarCelular"); if (b) b.click(); });
  await calmo(page); await espera(300);
  t = await textoMembro(page);
  ok(t.includes("Os recibos de janeiro") && !t.includes("Um Pix não confirmado"), "celular: a seta volta à lista (no mês escolhido)", t.slice(0, 200));
  await fechar(s, "Minhas contribuições no celular");

  // ================= o tablet com o menu aberto (#319): a página do Pix com a seta ← do alto, e o que se digitou fica ao mexer no ☰ =================
  s = await abrir("membro", "celular-800", { agora: AGORA });
  ({ page, api } = s);
  await clicarM(page, "Contribuições");
  await calmo(page); await espera(400); await calmo(page);
  const alto = () => page.evaluate(() => { const vis = (e) => !!e && e.offsetParent !== null; return { seta: vis(document.getElementById("btnVoltarCelular")), link: [...document.querySelectorAll(".trilha-link")].some(vis) }; });
  let cima = await alto();
  ok(cima.seta && !cima.link, "tablet 800: em Minhas contribuições, a seta ← no lugar do caminho", cima);
  ok(await clicarM(page, "Informar um dízimo dado por Pix"), "tablet 800: o botão do Pix");
  await esperarSel(page, "#fpValor");
  await escrever(page, "#fpValor", "123,45");
  await page.evaluate(() => { window.__campo = document.querySelector("#fpValor"); });
  const campo = () => page.evaluate(() => ({ mesmo: window.__campo.isConnected, valor: (document.querySelector("#fpValor") || {}).value, celular: document.querySelector(".sv.minha").classList.contains("celular") }));
  const doPix = [await campo()];
  for (let i = 0; i < 2; i++) { await page.click("#btnRecolherMenu"); await espera(400); doPix.push(await campo()); }
  ok(doPix[0].celular !== doPix[1].celular && doPix.every((x) => x.mesmo && x.valor === "123,45"), "tablet 800: o ☰ troca o desenho e o valor digitado fica", doPix);
  cima = await alto();
  ok(cima.seta && !cima.link, "tablet 800: na página do Pix, a seta ←", cima);
  await page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(page); await espera(300);
  t = await textoMembro(page);
  ok(t.includes("Os recibos de fevereiro") && !t.includes("Um Pix não confirmado"), "tablet 800: a seta volta à lista", t.slice(0, 200));
  await page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(page); await espera(300);
  ok(await page.evaluate(() => !!document.querySelector(".sv.minha .cab h1") && !document.querySelector(".sv.minha.cheia")), "tablet 800: da lista, a seta volta à Minha vida");
  await fechar(s, "Minhas contribuições no tablet");

  // ================= antes de 01/01/2027; o ataque no texto; a falha do servidor =================
  s = await abrirPagina("notebook", { contribuicoes: "antes", agora: "2026-12-08T15:00:00Z" });
  ({ page } = s);
  t = await textoMembro(page);
  ok(t.includes("Em 2027 R$ 0,00 começa em 01/01/2027 Recibos 0 no seu nome Pix esperando 0") && t.includes("2027, mês a mês A lista começa em 01/01/2027: o que a tesouraria lançar no seu nome a partir daí aparece aqui. "
    + "Até 31/12/2026, as contribuições ficaram no sistema antigo.") && !t.includes("Os recibos de"), "antes de 01/01/2027: a lista diz quando começa, sem recibos", t);
  await fechar(s, "antes de começar");
  s = await abrirPagina("notebook", { ataque: true });
  ({ page } = s);
  await clicarM(page, "Informar um dízimo dado por Pix");
  await esperarSel(page, "#fpValor");
  const xss = await page.evaluate(() => ({ n: window.__xssChamado, img: !!document.querySelector(".sv.minha img[src=x]"), txt: document.body.innerText.includes('onerror="__xss(1)"') }));
  ok(xss.n === 0 && !xss.img && xss.txt, "o motivo e a congregação com HTML aparecem como texto (nada roda)", xss);
  await fechar(s, "o ataque no texto");
  s = await abrirPagina("notebook", { contribuicoesFalha: true });
  ({ page } = s);
  t = await textoMembro(page);
  ok(t.includes("Falha simulada."), "a falha do servidor: o aviso de erro no lugar da página", t.slice(0, 200));
  await fechar(s, "a falha");
};
