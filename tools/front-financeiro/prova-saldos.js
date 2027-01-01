// prova-saldos.js — a prova do saldo de cada congregação na Geral (parte 7: r26-saldo-congregacoes op. 1; a tela da congregação é a do
// r27-saldos-abertura, com o saldo anterior como a 1ª linha e o cartão dele) no Edge sem tela, com a CSP final. Chamada pelo navegador.js
// (SO=saldos), que passa as ferramentas. Os dados são de mentira (dados-saldos.js, a regra de verdade do servidor): quinta, 03/12/2026, 10h40,
// a Área 2 com 12 congregações; e terça, 12/01/2027, 11h00, Vila Nova com o saldo anterior que vale.
// Prova o que a tela mostra em cada nível, no notebook e no celular, o que ela pede ao servidor, e que o nome com HTML fica texto.
"use strict";
const fs = require("fs");
const path = require("path");
const { semCortes } = require("./cortes.js");
const { AGORA_SALDOS } = require("./dados-saldos.js");

module.exports = async function provarSaldos(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/saldo-congregacoes";
  const R26 = { saldos: "r26", agora: AGORA_SALDOS.r26 };
  const R27 = { saldos: "r27", agora: AGORA_SALDOS.r27 };

  async function abrirGrupo(page) {
    await page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Contas e bancos"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(page);
  }
  async function irMenu(s, rotulo) {
    const antes = pedidos(s.api, P).length;
    await abrirGrupo(s.page);
    await s.page.evaluate((r) => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r); if (b) b.click(); }, rotulo);
    await calmo(s.page);
    await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
  }
  const temItem = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("button, a")].some((x) => x.textContent.replace(/\s+/g, " ").trim() === r), rotulo);
  const buscas = (s) => pedidos(s.api, P).map((p) => p.busca);
  // as linhas da lista (a Geral no notebook): o nome, se está escolhida
  const linhasLista = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .lista .linha")].map((b) => ({
    nome: b.querySelector(".t").textContent.trim(), sel: b.getAttribute("aria-current") === "true" })));
  const destaques = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .fila.rel, #financeiroRaiz .fila.abr, #financeiroRaiz .lc-ex.rel, #financeiroRaiz .lc-ex.abr")]
    .map((x) => `${x.classList.contains("rel") ? "rel" : "abr"}: ${x.innerText.replace(/\s+/g, " ").trim()}`));
  // os títulos das linhas em destaque (a parte da Geral) que o leiaute cortou com reticências
  const cortados = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .rel .t")]
    .filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim()));
  const extratoDireita = (page) => page.evaluate(() => { const e = document.querySelector("#financeiroRaiz .extrato"); return e ? e.innerText.replace(/\s+/g, " ").trim() : ""; });
  const trilha = (page) => page.evaluate(() => (document.getElementById("trilhaCasca") || {}).textContent || "");
  async function clicarLinha(s, nome, seletor) {
    const antes = pedidos(s.api, P).length;
    await s.page.evaluate((n, sel) => { const b = [...document.querySelectorAll(`#financeiroRaiz ${sel}`)].find((x) => x.querySelector(".t")?.textContent.trim() === n); if (b) b.click(); }, nome, seletor);
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
    return r;
  }
  async function procurarNoSeletor(s, termo) {
    await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
    await calmo(s.page);
    await s.page.keyboard.type(termo);
    await calmo(s.page);
    await s.page.keyboard.press("Enter");
    await calmo(s.page);
  }
  const esperarBuscas = async (s, n) => { const fim = Date.now() + 3000; while (Date.now() < fim && pedidos(s.api, P).length < n) await new Promise((r) => setTimeout(r, 50)); await calmo(s.page); };

  // ================= a Tesouraria Geral, notebook =================
  let s = await abrir("geral", "notebook", R26);
  await abrirGrupo(s.page);
  ok((await temItem(s.page, "Saldo das congregações")) && !(await temItem(s.page, "Caixa da congregação")), "geral: \"Saldo das congregações\" em Contas e bancos (o \"Caixa da congregação\" é da congregação)");
  await irMenu(s, "Saldo das congregações");
  await esperarBuscas(s, 2);
  ok(JSON.stringify(buscas(s)) === JSON.stringify([{}, { congregacao: "12" }]), "geral: lê a área de partida e o extrato da 1ª da lista (Vila Nova)", buscas(s));
  let t = await textoTela(s.page);
  ok(t.includes("Quanto cada congregação tem na Geral como um extrato de banco, sem mês · quinta, 03/12/2026, 10h40"), "geral: o título e a linha de baixo (o dia e a hora)", t.slice(0, 200));
  ok(/Vendo Área 2 Trocar/.test(t), "geral: o seletor \"Vendo · Área 2 · Trocar\"", t.slice(0, 260));
  ok(t.includes("Conta geral e caixa R$ 186.540,00 a conta na Cora e o caixa da Geral É das congregações R$ 112.870,00 as 48 · a Geral não pode gastar É da Geral R$ 73.670,00 o que a Geral pode usar"),
    "geral: os 3 números da Igreja toda", t.slice(0, 500));
  let ls = await linhasLista(s.page);
  ok(ls.map((x) => x.nome).join("|") === "Vila Nova|Bela Vista|Jardim das Oliveiras|Boa Esperança|Cidade Jardim|Monte Sião" && ls[0].sel,
    "geral: 6 à vista, o movimento mais novo primeiro, Vila Nova escolhida", ls);
  ok(t.includes("Bela Vista faltou: cobre com a espécie − R$ 320,00 R$ 380,00") && t.includes("Cidade Jardim parte da Geral em 30/11 R$ 5.340,00 R$ 0,00"),
    "geral: a linha de cada uma (o que falta em vermelho; a entregar)", t.slice(300, 1100));
  ok(t.includes("+ 6 congregações da Área 2, com R$ 14.302,00 na Geral e nenhuma espécie a entregar"), "geral: o resto numa linha (o desenho)");
  ok(t.includes("Como um extrato de banco, sem mês. Entra o Pix na conta geral e a espécie entregue."), "geral: a ajuda embaixo da lista");
  // M2 (o portão de 03/12): a despesa paga pela Geral é da parte 8; a tela não promete o que ainda não faz
  ok(!t.includes("A despesa dela paga pela Geral sai daqui") && t.includes("o resto já é da congregação. Se faltar, a congregação cobre com a espécie. O que ficou com ela em cada repasse é só informação: não entra neste saldo. A despesa comum (paga pela Geral ou reposta) também sai daqui"),
    "geral: a ajuda sem a promessa da despesa paga pela Geral (parte 8)", t.slice(-500));
  let ex = await extratoDireita(s.page);
  ok(ex.startsWith("Vila Nova o extrato, sem mês É dela, na Geral R$ 7.228,00 a Geral não pode gastar A entregar à Geral R$ 410,00 espécie lançada, ainda sem recibo Lançar uma entrada O que aconteceu Entrou/saiu Saldo"),
    "geral: à direita, o extrato de Vila Nova com as duas caixas e o lançar (#339)", ex.slice(0, 300));
  ok(ex.includes("Pix na conta geral 01 a 09/11 · 11 Pix lançados + 2.300,00 R$ 2.300,00") && ex.includes("Espécie entregue 10/11 · recibo 2026-0412 + 3.400,00 R$ 5.700,00"),
    "geral: as linhas do extrato (o dia e o que foi embaixo; entrou e o saldo)", ex.slice(250, 700));
  let d = await destaques(s.page);
  // a decisão de 11/12/2026: no lugar da linha mensal "Relatório de novembro" do desenho, uma linha por repasse conferido, em destaque
  ok(JSON.stringify(d) === JSON.stringify(["rel: Parte da Geral · repasse 01 a 09/11 10/11 · recibo nº 2026-0412 − 3.420,00 R$ 2.280,00",
    "rel: Parte da Geral · repasse 10 a 19/11 20/11 · recibo nº 2026-0438 − 3.552,00 R$ 4.648,00", "rel: Parte da Geral · repasse 20 a 30/11 30/11 · recibo nº 2026-0461 − 2.190,00 R$ 6.228,00"]),
  "geral: a parte da Geral de cada repasse em destaque, saindo só ela (no lugar do relatório que fechou)", d);
  // tocar noutra linha troca o lado direito
  let r = await clicarLinha(s, "Bela Vista", ".lista .linha");
  ok(r && r.busca.congregacao === "14", "geral: clicar em Bela Vista pede o extrato dela", r && r.busca);
  ex = await extratoDireita(s.page);
  ls = await linhasLista(s.page);
  ok(ex.startsWith("Bela Vista o extrato, sem mês É dela, na Geral − R$ 320,00") && ls.find((x) => x.sel)?.nome === "Bela Vista", "geral: Bela Vista à direita e marcada na lista", ex.slice(0, 120));
  // o resto: tocar mostra as 12
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.resto"); if (b) b.click(); });
  await calmo(s.page);
  ls = await linhasLista(s.page);
  ok(ls.length === 12 && !(await textoTela(s.page)).includes("+ 6 congregações"), "geral: tocar no resto mostra as 12", ls.length);
  // o seletor troca a área (a da congregação escolhida)
  const n0 = pedidos(s.api, P).length;
  await procurarNoSeletor(s, "Betel");
  await esperarBuscas(s, n0 + 2);
  ok(JSON.stringify(buscas(s).slice(n0)) === JSON.stringify([{ area: "1" }, { congregacao: "2" }]), "geral: escolher Betel no seletor lê a Área 1 e o extrato de Betel", buscas(s).slice(n0));
  t = await textoTela(s.page);
  ls = await linhasLista(s.page);
  ok(/Vendo Área 1 Trocar/.test(t) && ls.length === 3 && ls.find((x) => x.sel)?.nome === "Betel" && (await extratoDireita(s.page)).startsWith("Betel o extrato, sem mês"),
    "geral: a Área 1, Betel marcada e à direita", { ls, t: t.slice(0, 200) });
  ok((await extratoDireita(s.page)).includes("Nenhum movimento ainda."), "geral: a congregação sem movimento: o extrato vazio");
  // ↓ desce UMA (a peça comum tinha a tecla duas vezes: o campo e o painel) e o Enter escolhe uma vez: "Monte" acha Monte Moriá e Monte Sião
  const n2 = pedidos(s.api, P).length;
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  await s.page.keyboard.type("Monte");
  await calmo(s.page);
  await s.page.keyboard.press("ArrowDown");
  await calmo(s.page);
  const marcada = await s.page.evaluate(() => { const k = document.querySelector("#financeiroRaiz .painel button.cong kbd"); return k ? k.closest("button").querySelector(".nome").textContent.trim() : null; });
  ok(marcada && marcada.startsWith("Monte Sião"), "geral: no seletor, ↓ desce uma (de Monte Moriá para Monte Sião)", marcada);
  await s.page.keyboard.press("Enter");
  await esperarBuscas(s, n2 + 2);
  ok(JSON.stringify(buscas(s).slice(n2)) === JSON.stringify([{ area: "2" }, { congregacao: "16" }]), "geral: o Enter escolhe uma vez (a Área 2 e Monte Sião)", buscas(s).slice(n2));
  await fechar(s, "saldo geral (notebook)");

  // ---- o nome com HTML (a tela escapa) ----
  s = await abrir("geral", "notebook", { ...R26, ataque: true });
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  ok(t.includes('Bela <img src=x onerror="__xss(1)">'), "geral: o nome com HTML aparece como texto", t.slice(300, 900));
  await fechar(s, "saldo geral com HTML no nome (notebook)");

  // ---- a falha do servidor: o aviso e tentar de novo ----
  s = await abrir("geral", "notebook", { ...R26, saldosFalha: true });
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada."), "geral: a falha do servidor aparece na tela", t.slice(0, 300));
  await fechar(s, "saldo geral com falha (notebook)");

  // ================= a Tesouraria Geral, celular =================
  s = await abrir("geral", "celular", R26);
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  // #163 (a regra dele de 11/12/2026: toda função do notebook vai ao celular): os 3 números, com a conta geral e o caixa no alto
  ok(t.startsWith("Conta geral e caixa R$ 186.540,00 a conta na Cora e o caixa da Geral Das congregações R$ 112.870,00 a Geral não gasta Da Geral R$ 73.670,00 pode usar Vendo Área 2 Trocar Vila Nova a entregar 410,00 R$ 7.228,00"),
    "celular: os 3 números (a conta geral e o caixa, e as 2 caixas), o seletor e a lista", t.slice(0, 300));
  ok(t.includes("Bela Vista faltou: cobre com a espécie − R$ 320,00") && t.includes("Cidade Jardim nada a entregar R$ 5.340,00") && !(await extratoDireita(s.page)),
    "celular: o que falta entregar e o que falta na Geral; sem o extrato ao lado", t.slice(0, 700));
  ok(JSON.stringify(buscas(s)) === JSON.stringify([{}]), "celular: lê só a lista (o extrato, ao tocar)", buscas(s));
  ok((await s.page.evaluate(() => document.body.innerText)).includes("Saldo das congregações"), "celular: \"Saldo das congregações\" na barra do alto");
  r = await clicarLinha(s, "Vila Nova", ".lista-cel .lc");
  ok(r && r.busca.congregacao === "12", "celular: tocar em Vila Nova abre o extrato dela", r && r.busca);
  t = await textoTela(s.page);
  ok(t.startsWith("É dela, na Geral R$ 7.228,00 a Geral não gasta A entregar à Geral R$ 410,00 espécie, sem recibo Vila Nova · o extrato Pix na conta geral 01 a 09/11 · 11 Pix lançados + 2.300,00"),
    "celular: o extrato de Vila Nova (as caixas curtas e a lista)", t.slice(0, 300));
  ok(!(await cortados(s.page)).length, "celular: o título da parte da Geral inteiro, sem reticências", await cortados(s.page));
  ok(t.includes("Como um extrato de banco, sem mês. Entra o Pix"), "celular: o extrato aberto pela Geral com a ajuda do lado direito embaixo (#163)", t.slice(-400));
  await semCortes(ok, s.page, "celular: o extrato aberto pela Geral");
  const voltar = await s.page.evaluate(() => { const b = document.getElementById("btnVoltarCelular"); return b && !b.hidden; });
  ok(voltar, "celular: a seta de voltar aparece na barra");
  await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Conta geral e caixa R$ 186.540,00"), "celular: voltar mostra a lista de novo", t.slice(0, 120));
  for (const w of [360, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `celular ${w}: os 3 números e a lista`); }
  await fechar(s, "saldo geral (celular)");
  // o portão da #163 (M-1, 15/12/2026): com a conta geral negativa, o 1º número escreve o sinal como o notebook ("− R$ 50,00"), em vermelho
  s = await abrir("geral", "celular", { ...R26, departamentos: -186590 });
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  ok(t.startsWith("Conta geral e caixa − R$ 50,00 os departamentos e secretarias devem R$ 186.590,00 à conta geral")
    && await s.page.evaluate(() => document.querySelector(".geral-cx.toda strong")?.classList.contains("verm")),
  "celular: a conta geral negativa escreve \"− R$ 50,00\", em vermelho, como o notebook", t.slice(0, 160));
  await fechar(s, "saldo geral negativo (celular)");

  // ================= a Tesouraria Geral com o dinheiro dos departamentos e das secretarias (issue #86; o portão, M4) =================
  // a conta geral guarda também o livro deles: entra no 1º número, à parte (o texto do plano); "É das congregações" e "É da Geral" não mudam
  s = await abrir("geral", "notebook", { ...R26, departamentos: 22751.5 });
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  ok(t.includes("Conta geral e caixa R$ 209.291,50 R$ 22.751,50 é dos departamentos e secretarias: a Geral não pode gastar É das congregações R$ 112.870,00 as 48 · a Geral não pode gastar É da Geral R$ 73.670,00 o que a Geral pode usar"),
    "geral com os departamentos: o 1º número soma o deles e diz que a Geral não pode gastar", t.slice(0, 500));
  await fechar(s, "saldo geral com os departamentos (notebook)");
  s = await abrir("geral", "notebook", { ...R26, departamentos: -50 });
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  ok(t.includes("Conta geral e caixa R$ 186.490,00 os departamentos e secretarias devem R$ 50,00 à conta geral É das congregações R$ 112.870,00"),
    "geral com os departamentos devendo: o 1º número desconta e diz quanto eles devem à conta geral", t.slice(0, 400));
  await fechar(s, "saldo geral com os departamentos devendo (notebook)");

  // ================= a área, notebook =================
  s = await abrir("area", "notebook", R26);
  await abrirGrupo(s.page);
  ok((await temItem(s.page, "Saldo das congregações")) && !(await temItem(s.page, "Caixa da congregação")), "área: \"Saldo das congregações\" no menu");
  await irMenu(s, "Saldo das congregações");
  ok(JSON.stringify(buscas(s)) === JSON.stringify([{}]), "área: lê sem dizer a área (o servidor sabe)", buscas(s));
  t = await textoTela(s.page);
  ok(t.includes("Quanto cada congregação tem na Geral Área 2 · como um extrato, sem mês · quinta, 03/12/2026") && /Vendo As 12 da Área 2 Trocar/.test(t),
    "área: o título, a área na linha de baixo e \"As 12 da Área 2\"", t.slice(0, 260));
  ok(t.includes("É das 12, na Geral R$ 39.590,00 o que cada uma tem lá A entregar à Geral R$ 2.700,00 espécie lançada, ainda sem recibo Falta cobrir − R$ 320,00 Bela Vista · cobre com a espécie"),
    "área: os 3 números", t.slice(0, 600));
  ok(t.includes("Congregação Na Geral A entregar Último movimento Observação Vila Nova R$ 7.228,00 R$ 410,00 03/12 · Pix: + R$ 500,00 —"),
    "área: a tabela com o último movimento", t.slice(300, 900));
  ok(t.includes("Boa Esperança R$ 7.980,00 R$ 640,00 01/12 · Pix: + R$ 850,00 relatório atrasado em aberto")
    && t.includes("Bela Vista − R$ 320,00 R$ 380,00 02/12 · parte da Geral: − R$ 4.860,00 faltou: cobre com a espécie"), "área: a observação (atrasado; faltou)", t.slice(300, 1300));
  ok(t.includes("+ 6 congregações da Área 2, com R$ 14.302,00 na Geral e nenhuma espécie a entregar"), "área: o resto numa linha");
  const n1 = pedidos(s.api, P).length;
  await procurarNoSeletor(s, "Bela");
  await esperarBuscas(s, n1 + 1);
  ok(JSON.stringify(buscas(s).slice(n1)) === JSON.stringify([{ congregacao: "14" }]), "área: escolher Bela Vista no seletor lê o extrato dela", buscas(s).slice(n1));
  t = await textoTela(s.page);
  ok(t.includes("Quanto Bela Vista tem na Geral como um extrato de banco, sem mês · quinta, 03/12/2026, 10h40") && t.includes("O extrato de Bela Vista na Geral sem mês")
    && t.includes("Como um extrato de banco, sem mês. Entra o Pix") && !t.includes("O saldo anterior de Bela Vista"),
    "área: a tela de Bela Vista antes do saldo anterior (o r26: sem mês e a ajuda; sem o cartão)", t.slice(0, 500));
  ok((await trilha(s.page)).includes("Bela Vista"), "área: o caminho no alto com Bela Vista", await trilha(s.page));
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#trilhaCasca button")].find((x) => x.textContent.trim() === "Saldo das congregações"); if (b) b.click(); });
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.includes("Congregação Na Geral A entregar Último movimento Observação"), "área: o caminho volta para a tabela", t.slice(0, 300));
  await fechar(s, "saldo área (notebook)");

  // ================= a área, celular =================
  s = await abrir("area", "celular", R26);
  await irMenu(s, "Saldo das congregações");
  t = await textoTela(s.page);
  ok(t.startsWith("Vendo As 12 da Área 2 Trocar É das 12, na Geral R$ 39.590,00 o que cada uma tem lá A entregar à Geral R$ 2.700,00 espécie lançada, ainda sem recibo Falta cobrir − R$ 320,00 Bela Vista · cobre com a espécie Como um extrato, sem mês. Repasse conferido: sai só a parte da Geral; o resto é da congregação. Vila Nova a entregar 410,00 03/12 · Pix: + R$ 500,00 R$ 7.228,00"),
    "área celular: o seletor, os 3 números (#163), a ajuda curta e a lista com o último movimento", t.slice(0, 500));
  ok(t.includes("Boa Esperança a entregar 640,00 01/12 · Pix: + R$ 850,00 · relatório atrasado em aberto R$ 7.980,00"), "área celular: a observação na lista (#163)", t.slice(0, 900));
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `área celular ${w}: os números e a lista`); if (w === 360 && process.env.FOTOS) await s.page.screenshot({ path: require("path").join(process.env.FOTOS, "construido-163-saldos-area-360.png") }); }
  r = await clicarLinha(s, "Boa Esperança", ".lista-cel .lc");
  t = await textoTela(s.page);
  ok(r && r.busca.congregacao === "17" && t.includes("Boa Esperança · o extrato"), "área celular: tocar abre o extrato", t.slice(0, 300));
  await fechar(s, "saldo área (celular)");

  // ================= a congregação (o r27: janeiro de 2027, com o saldo anterior) =================
  s = await abrir("local", "notebook", R27);
  await abrirGrupo(s.page);
  ok((await temItem(s.page, "Caixa da congregação")) && !(await temItem(s.page, "Saldo das congregações")), "local: \"Caixa da congregação\" no menu (o r27)");
  await irMenu(s, "Caixa da congregação");
  ok(JSON.stringify(buscas(s)) === JSON.stringify([{}]), "local: lê sem dizer qual congregação (o servidor sabe)", buscas(s));
  t = await textoTela(s.page);
  ok(t.includes("O caixa de Vila Nova o saldo dos comprovantes na Geral, antes do repasse, como um extrato de banco · terça, 12/01/2027") && /A sua congregação Vila Nova/.test(t),
    "local: o título, a linha de baixo e o cadeado \"A sua congregação\"", t.slice(0, 260));
  ok(t.includes("O extrato de Vila Nova na Geral começa no saldo anterior É nosso, na Geral R$ 8.180,00 a Geral não pode gastar A entregar à Geral R$ 260,00"),
    "local: as duas caixas (\"É nosso\")", t.slice(0, 500));
  ok(t.includes("Dia O que aconteceu Entrou / saiu Saldo 01/01 Saldo anterior lançado pela Tesouraria Geral 2.450,00 R$ 2.450,00 02 a 08/01 Pix na conta geral 9 Pix lançados + 2.140,00 R$ 4.590,00")
    && t.includes("10/01 Espécie entregue Rute Santos · recibo 2027-0007 + 2.980,00 R$ 7.570,00") && t.includes("11 e 12/01 Pix na conta geral 3 Pix lançados + 610,00 R$ 8.180,00"),
    "local: o extrato com a coluna do dia, o saldo anterior na 1ª linha", t.slice(300, 1100));
  d = await destaques(s.page);
  ok(d.length === 1 && d[0].startsWith("abr: 01/01 Saldo anterior"), "local: o saldo anterior em destaque", d);
  ok(t.includes("O saldo anterior de Vila Nova Vale R$ 2.450,00 Quanto tinha em 31/12/2026 R$ 2.450,00 Lançado pela Tesouraria Geral 05/01 O comprovante planilha-2026-vila-nova.pdf É a 1ª linha do extrato."),
    "local: o cartão do saldo anterior", t.slice(-500));
  await fechar(s, "saldo local (notebook)");

  // a congregação antes do saldo anterior (o r26: dezembro de 2026)
  s = await abrir("local", "notebook", R26);
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.includes("como um extrato de banco · quinta, 03/12/2026") && t.includes("Nenhuma despesa paga em dezembro.")
    && t.includes("O extrato de Vila Nova na Geral sem mês É nosso, na Geral R$ 7.228,00 a Geral não pode gastar A entregar à Geral R$ 410,00")
    && t.includes("10/11 Parte da Geral · repasse 01 a 09/11 recibo nº 2026-0412 − 3.420,00 R$ 2.280,00")
    && t.includes("30/11 Parte da Geral · repasse 20 a 30/11 recibo nº 2026-0461 − 2.190,00 R$ 6.228,00") && !t.includes("Relatório de novembro")
    && t.includes("Quando a Geral confere um repasse, sai só a parte da Geral dele: o resto já é da congregação.") && t.endsWith("Se faltar, a congregação cobre com a espécie. O que ficou com ela em cada repasse é só informação: não entra neste saldo. A despesa comum (paga pela Geral ou reposta) também sai daqui; a fixa sai do repasse, antes de dividir.")
    && !t.includes("O saldo anterior de"), "local r26: o extrato sem mês e a ajuda ao lado (sem o cartão)", t.slice(0, 400));
  ok(!(await cortados(s.page)).length, "local r26: o título da parte da Geral inteiro, sem reticências", await cortados(s.page));
  await fechar(s, "saldo local r26 (notebook)");

  // ================= #217: a despesa fixa que saiu do repasse antes de dividir (a linha própria, no dia do repasse) =================
  for (const [nivel, aparelho] of [["local", "notebook"], ["local", "celular"], ["geral", "notebook"]]) {
    s = await abrir(nivel, aparelho, { ...R26, fixa: true });
    await irMenu(s, nivel === "local" ? "Caixa da congregação" : "Saldo das congregações");
    if (nivel === "geral") await clicarLinha(s, "Vila Nova", ".lista .linha");
    t = await textoTela(s.page);
    ok(t.includes(aparelho === "celular" || nivel === "geral" ? "Despesas congregacionais · repasse 20 a 30/11 30/11 · saem antes de dividir − 900,00"
      : "30/11 Despesas congregacionais · repasse 20 a 30/11 saem antes de dividir − 900,00") && t.includes("Parte da Geral · repasse 20 a 30/11") && t.includes("− 1.650,00") && t.includes("R$ 6.868,00"),
      `${nivel} ${aparelho}: a fixa numa linha própria e a parte da Geral do que sobrou (o saldo 360,00 menor: os 40% do aluguel)`, t.slice(-1300));
    ok(!(await cortados(s.page)).length, `${nivel} ${aparelho}: o título da fixa inteiro, sem reticências`, await cortados(s.page));
    if (aparelho === "celular") for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `local celular ${w}: o extrato com a fixa`); }
    if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, `construido-217-caixa-${nivel}-${aparelho}.png`), fullPage: aparelho === "celular" });
    await fechar(s, `saldo com a fixa (${nivel}, ${aparelho})`);
  }

  s = await abrir("local", "celular", R26);
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.includes("Parte da Geral · repasse 20 a 30/11 30/11 · recibo nº 2026-0461 − 2.190,00"), "local celular r26: a parte da Geral de cada repasse", t.slice(0, 900));
  ok(!(await cortados(s.page)).length, "local celular r26: o título da parte da Geral inteiro, sem reticências", await cortados(s.page));
  await fechar(s, "saldo local r26 (celular)");

  s = await abrir("local", "celular", R27);
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.startsWith("O caixa hoje R$ 8.180,00 a despesa comum sai daqui Esperando 0 nenhuma despesa As despesas no caixa O caixa de Vila Nova em 01/01 R$ 2.450,00 O que entrou, menos o que saiu no repasse + R$ 5.730,00 Nenhuma despesa paga em janeiro. A fixa sai do repasse, antes de dividir os 60% e os 40%. É nosso, na Geral R$ 8.180,00 a Geral não gasta A entregar à Geral R$ 260,00 espécie, sem recibo Vila Nova · o extrato Saldo anterior 01/01 · lançado pela Tesouraria Geral 2.450,00"),
    "local celular: as caixas curtas e o extrato, o saldo anterior primeiro", t.slice(0, 300));
  ok(t.includes("Espécie entregue 10/01 · Rute Santos · recibo 2027-0007 + 2.980,00") && !t.includes("Quem lança é a Tesouraria Geral"),
    "local celular: quem trouxe a espécie, sem mandar lançar o saldo anterior", t.slice(-300));
  ok(t.includes("O saldo anterior de Vila Nova Vale R$ 2.450,00 Quanto tinha em 31/12/2026 R$ 2.450,00 Lançado pela Tesouraria Geral 05/01 O comprovante planilha-2026-vila-nova.pdf É a 1ª linha do extrato."),
    "local celular: o cartão do saldo anterior (#163)", t.slice(-900));
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `local celular ${w}: o extrato e o cartão`); }
  ok((await s.page.evaluate(() => document.body.innerText)).includes("Caixa da congregação"), "local celular: \"Caixa da congregação\" na barra do alto");
  await fechar(s, "saldo local (celular)");

  // ================= #137: as despesas do mês no caixa (a rodada 38, r38-depois, a tesoureira de Vila Nova; terça, 16/02/2027) =================
  const R38 = { saldos: "r38", agora: AGORA_SALDOS.r38 };
  async function foto(s, nome) {
    if (!process.env.FOTOS) return;
    fs.mkdirSync(process.env.FOTOS, { recursive: true });
    await s.page.screenshot({ path: path.join(process.env.FOTOS, `construido-137-${nome}.png`) });
  }
  s = await abrir("local", "notebook", R38);
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.includes("O caixa em fevereiro: as despesas sai · fica O caixa de Vila Nova em 01/02 R$ 7.140,00 03/02 Manutenção · reforma do banheiro · comum · a Geral pagou − R$ 6.940,00 R$ 200,00"),
    "r38 local: quanto tinha no dia 1º e a despesa que saiu do caixa, com o que ficou", t.slice(0, 700));
  ok(t.includes("05/02 Aluguel · salão de fevereiro · fixa · a Geral pagou sai do repasse, antes de dividir os 60% e os 40% no repasse R$ 200,00"), "r38 local: a fixa sai do repasse, antes de dividir", t.slice(200, 900));
  ok(t.includes("10/02 Limpeza · produtos · comum · reposta a Vila Nova − R$ 50,00 R$ 150,00")
    && t.includes("12/02 Luz · conta de janeiro · comum · a Geral pagou inteira o caixa ficou negativo: recompõe com o que entrar − R$ 180,00 −R$ 30,00"), "r38 local: a reposta e a paga inteira, com o caixa negativo", t.slice(300, 1100));
  ok(t.includes("A comum sai deste caixa no dia em que é paga; a fixa sai do repasse, antes de dividir. A fixa (o aluguel) é tirada do que a congregação arrecadou, e só o resto se divide: 60% da Geral e 40% da congregação.") && t.includes("O caixa de Vila Nova a recompor Tinha em 12/02 R$ 150,00 A luz, paga inteira pela Geral − R$ 180,00 O caixa hoje −R$ 30,00 Recompõe sozinho"),
    "r38 local: o aviso e o cartão do caixa ao lado", t.slice(-1500));
  ok(t.includes("O extrato de Vila Nova na Geral") && t.includes("O saldo anterior de Vila Nova"), "r38 local: o extrato inteiro e o saldo anterior continuam embaixo");
  await foto(s, "saldo-local-1280");
  await fechar(s, "r38 local (notebook)");
  s = await abrir("local", "celular", R38);
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.startsWith("O caixa hoje −R$ 30,00 a recompor Esperando 1 Água, R$ 64,20 As despesas no caixa O caixa de Vila Nova em 01/02 R$ 7.140,00 03/02 reforma do banheiro · comum − R$ 6.940,00 05/02 salão de fevereiro · fixa sai do repasse, antes de dividir os 60% e os 40% no repasse"),
    "r38 local celular: os dois números e a lista curta", t.slice(0, 600));
  await foto(s, "saldo-local-390");
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `r38 local celular ${w}: o caixa com as despesas`); }
  await fechar(s, "r38 local (celular)");

  // ================= #159: novembro reaberto e fechado de novo em 02/12 (a folha corrigida para menos): o acerto da reabertura no extrato =================
  s = await abrir("geral", "notebook", { ...R26, acerto: true });
  await irMenu(s, "Saldo das congregações");
  await esperarBuscas(s, 2);
  ex = await extratoDireita(s.page);
  d = await destaques(s.page);
  ok(ex.startsWith("Vila Nova o extrato, sem mês É dela, na Geral R$ 7.288,00") && d.length === 4 && d[3] === "rel: Acerto da reabertura de novembro 02/12 · o relatório refeito + 60,00 R$ 6.788,00",
    "acerto geral: a linha do acerto em destaque, no dia do novo fechamento, e o saldo com ela", { ex: ex.slice(0, 120), d });
  ok(!(await cortados(s.page)).length, "acerto geral: o título do acerto inteiro, sem reticências", await cortados(s.page));
  await fechar(s, "saldo com o acerto da reabertura (a Geral)");
  s = await abrir("local", "notebook", { ...R26, acerto: true });
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.includes("É nosso, na Geral R$ 7.288,00") && t.includes("02/12 Acerto da reabertura de novembro o relatório refeito + 60,00 R$ 6.788,00"), "acerto local: a congregação vê o acerto no extrato dela", t.slice(0, 900));
  ok(t.includes("A entregar à Geral falta acertar R$ 100,00") && !t.includes("R$ -100,00") && !t.includes("−R$ 100,00"),
    "acerto local: a espécie negativa é o que falta acertar (o M1 do portão)", t.slice(0, 900));
  await fechar(s, "saldo com o acerto da reabertura (a congregação)");
  s = await abrir("local", "celular", { ...R26, acerto: true });
  await irMenu(s, "Caixa da congregação");
  t = await textoTela(s.page);
  ok(t.includes("Acerto da reabertura de novembro 02/12 · o relatório refeito + 60,00") && !(await cortados(s.page)).length, "acerto local celular: a linha do acerto inteira", t.slice(0, 900));
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `acerto local celular ${w}: o extrato`); }
  await fechar(s, "saldo com o acerto da reabertura (celular)");

  // ---- o membro comum não vê o Financeiro ----
  s = await abrir("membro", "notebook");
  ok(!(await temItem(s.page, "Saldo das congregações")) && !(await temItem(s.page, "Caixa da congregação")) && !pedidos(s.api, P).length, "membro: nem o menu nem o pedido do saldo");
  await fechar(s, "saldo membro (notebook)");
};
