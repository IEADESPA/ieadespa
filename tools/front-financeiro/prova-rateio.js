// prova-rateio.js — a prova da tela do RATEIO (parte 8, issue #125; rodada 21, "r21-rateio", opção 1, versão única) no Edge sem tela, com a CSP
// final. Chamada pelo navegador.js (SO=rateio), que passa as ferramentas. Os dados são de mentira (dados-rateio.js, a regra de verdade do servidor).
// Prova o que cada nível vê (a Tesouraria Geral faz o rateio nas duas páginas, POR REPASSE, ele em 10/12/2026; a congregação e a área só veem para
// onde foram os 60% delas, uma linha por repasse: a congregação por mês, a área o de hoje, como o desenho, ele em 11/12/2026;
// o Conselho Fiscal não tem o item), no notebook e no celular; o que a tela manda ao servidor (o período, os repasses marcados, o estorno com as
// linhas e o motivo, o mês e a congregação); as recusas na tela e do servidor; a falha; a lista vazia e que o nome com HTML fica texto.
"use strict";
const { AGORA_RATEIO } = require("./dados-rateio.js");

module.exports = async function provarRateio(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/rateio", VER = `${P}/ver`, RATEAR = `${P}/ratear`, ESTORNAR = `${P}/estornar`;
  const comHora = (extra = {}) => ({ agora: AGORA_RATEIO, ...extra });

  async function abrirGrupo(page, grupo = "Pessoas e repasses") {
    await page.evaluate((g) => {
      const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g));
      if (b && b.getAttribute("aria-expanded") === "false") b.click();
    }, grupo);
    await calmo(page);
  }
  const temItem = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("button, a")].some((x) => x.textContent.replace(/\s+/g, " ").trim() === r), rotulo);
  async function irMenu(s) {
    const antes = pedidos(s.api, P).length;
    await abrirGrupo(s.page);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Rateio geral"); if (b) b.click(); });
    await calmo(s.page);
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
    return r;
  }
  // clica num botão do conteúdo pelo rótulo acessível
  async function clicarRotulo(page, rotulo) {
    const feito = await page.evaluate((r) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.getAttribute("aria-label") === r && x.offsetParent !== null); if (b) b.click(); return !!b; }, rotulo);
    await calmo(page);
    return feito;
  }
  const marcado = (page, rotulo) => page.evaluate((r) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.getAttribute("aria-label") === r); return b ? b.getAttribute("aria-checked") : null; }, rotulo);
  const desligado = (page, texto) => page.evaluate((t) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === t && x.offsetParent !== null); return b ? b.disabled : null; }, texto);
  const linhas = (page, seletor) => page.evaluate((sel) => [...document.querySelectorAll(`#financeiroRaiz ${sel}`)].map((x) => x.innerText.replace(/\s+/g, " ").trim()), seletor);
  const erroNaTela = (page) => page.evaluate(() => { const e = document.querySelector("#financeiroRaiz .erro[role=alert]"); return e ? e.textContent.trim() : ""; });
  const ultimoAviso = (page) => page.evaluate(() => { const t = [...document.querySelectorAll("#toastContainer .toast")]; return t.length ? t[t.length - 1].textContent : ""; });
  const tituloCelular = (page) => page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "");
  async function porData(page, rotulo, valor) {
    await page.evaluate((r, v) => {
      const l = [...document.querySelectorAll("#financeiroRaiz .outro label")].find((x) => x.textContent.trim().startsWith(r));
      const i = l && l.querySelector("input");
      if (!i) return;
      i.value = v;
      i.dispatchEvent(new Event("input", { bubbles: true }));
      i.dispatchEvent(new Event("change", { bubbles: true }));
    }, rotulo, valor);
    await calmo(page);
  }

  // ================= a Tesouraria Geral, notebook: a página 1 =================
  let s = await abrir("geral", "notebook", comHora());
  let pe = await irMenu(s);
  ok(pe && !pe.busca.de && !pe.busca.ate, "geral: abre sem período (o servidor usa hoje)", pe && pe.busca);
  ok(await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz [role=radio]")].find((x) => x.getAttribute("aria-checked") === "true"); return b ? b.textContent.trim() : ""; }) === "Hoje, 20/11",
    "geral: o \"Hoje, 20/11\" marcado");
  let t = await textoTela(s.page);
  ok(t.includes("Fazer o rateio") && t.includes("sexta, 20/11/2026, às 16h30 · escolha o que vai ratear"), "geral: o título e o dia", t.slice(0, 200));
  ok(/Período Hoje, 20\/11 Esta semana Novembro até hoje Outro período/.test(t), "geral: os 4 períodos do desenho", t.slice(0, 400));
  ok(t.includes("1 Escolher") && t.includes("2 Rateio feito") && t.includes("Percentuais nos Parâmetros"), "geral: as duas páginas e os Parâmetros");
  let ls = await linhas(s.page, ".t1 .fila:not(.cab):not(.total)");
  ok(ls.length === 8 && ls[0].startsWith("Cidade Jardim 16 a 19/11 sex 20/11, 09h10 nº 2026-1185 2.160,00") && ls[6].startsWith("Vila Nova 11 a 20/11")
    && ls[7].startsWith("Canaã 16 a 20/11"), "geral: os 8 repasses conferidos hoje, cada um com o período dele, na ordem em que foram conferidos (o desenho)", ls.slice(0, 2));
  ok(t.includes("8 de 8 marcados 17.454,00") && t.includes("Vai dividir R$ 17.454,00") && t.includes("Ratear os 8 repasses"), "geral: tudo marcado, o total e o botão");
  ok(t.includes("Não aparecem: Monte Hermon (repasse a conferir), as 22 que ainda não mandaram repasse de novembro e os departamentos e secretarias (caixas próprios)."),
    "geral: o \"Não aparecem\"");
  ok(t.includes("40% da congregação: separado no repasse. Só os 60% da Geral entram aqui.") && !/provis/i.test(t),
    "geral: os 40%, sem a caixa do provisório (o rateio é por repasse, como o desenho)");
  ok(t.includes("Presidente 30% · Tesouro Geral 60% · Convenção 10%. O dízimo do pastor sai dos 30% do Presidente e vai para a Convenção."), "geral: os percentuais");

  // os períodos: a semana (de domingo) traz o da terça; o "Hoje" volta aos 8
  let antes = pedidos(s.api, P).length;
  await clicar(s.page, "Esta semana");
  pe = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ls = await linhas(s.page, ".t1 .fila:not(.cab):not(.total)");
  ok(pe && pe.busca.de === "2026-11-15" && pe.busca.ate === "2026-11-20" && ls.length === 9 && ls[0].startsWith("Monte Sião"), "geral: \"Esta semana\" pede de domingo 15/11 e traz o da terça",
    { busca: pe && pe.busca, ls: ls.slice(0, 1) });
  antes = pedidos(s.api, P).length;
  await clicar(s.page, "Novembro até hoje");
  pe = await esperarPedido(s.api, P, "GET", antes);
  ok(pe && pe.busca.de === "2026-11-01" && pe.busca.ate === "2026-11-20", "geral: \"Novembro até hoje\" pede de 01/11", pe && pe.busca);
  await calmo(s.page);
  ls = await linhas(s.page, ".t1 .fila:not(.cab):not(.total)");
  ok(ls.length === 10 && ls[0].startsWith("Peniel 01 a 08/11 qua 11/11, 16h00") && ls.some((x) => x.startsWith("Peniel 09 a 20/11"))
    && (await marcado(s.page, "Ratear Peniel, 01 a 08/11")) === "true" && (await marcado(s.page, "Ratear Peniel, 09 a 20/11")) === "true",
  "geral: uma linha por repasse (os 2 de Peniel em novembro, o 1º estornado em 12/11, cada um com o período e a marca dele)", ls.slice(0, 2));
  await clicar(s.page, "Outro período");
  antes = pedidos(s.api, P).length;
  await porData(s.page, "de", "2026-11-17");
  await porData(s.page, "até", "2026-11-17");
  pe = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ls = await linhas(s.page, ".t1 .fila:not(.cab):not(.total)");
  ok(pe && pe.busca.de === "2026-11-17" && pe.busca.ate === "2026-11-17" && ls.length === 1, "geral: \"Outro período\" pede as datas escolhidas", { busca: pe && pe.busca, n: ls.length });
  // o período ao contrário: o servidor recusa e a tela mostra
  antes = pedidos(s.api, P).length;
  await porData(s.page, "de", "2026-11-19");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok((await erroNaTela(s.page)) === "O começo vem depois do fim: confira o período.", "geral: o período ao contrário volta com a recusa do servidor", await erroNaTela(s.page));
  antes = pedidos(s.api, P).length;
  await clicar(s.page, "Hoje, 20/11");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok((await linhas(s.page, ".t1 .fila:not(.cab):not(.total)")).length === 8 && !(await erroNaTela(s.page)), "geral: o \"Hoje\" volta aos 8, sem a recusa");

  // marcar e desmarcar
  await clicarRotulo(s.page, "Ratear Canaã, 16 a 20/11");
  t = await textoTela(s.page);
  ok((await marcado(s.page, "Ratear Canaã, 16 a 20/11")) === "false" && t.includes("7 de 8 marcados 16.866,00") && t.includes("Vai dividir R$ 16.866,00") && t.includes("Ratear os 7 repasses"),
    "geral: desmarcar Canaã tira os 588,00");
  await clicarRotulo(s.page, "Marcar todos");
  ok((await textoTela(s.page)).includes("8 de 8 marcados 17.454,00"), "geral: \"Marcar todos\" marca os 8");
  await clicarRotulo(s.page, "Marcar todos");
  t = await textoTela(s.page);
  ok(t.includes("0 de 8 marcados") && (await desligado(s.page, "Marque o que vai ratear")) === true, "geral: \"Marcar todos\" de novo desmarca e o botão fica desligado", t.slice(t.indexOf("de 8") - 10, t.indexOf("de 8") + 40));
  await clicarRotulo(s.page, "Marcar todos");

  // ratear: manda os 8 na ordem da lista e abre a página 2
  antes = pedidos(s.api, RATEAR, "POST").length;
  const antesVer = pedidos(s.api, VER).length;
  await clicar(s.page, "Ratear os 8 repasses");
  let pr = await esperarPedido(s.api, RATEAR, "POST", antes);
  let pv = await esperarPedido(s.api, VER, "GET", antesVer);
  await calmo(s.page);
  ok(pr && JSON.stringify(pr.corpo) === JSON.stringify({ repasses: [501, 502, 503, 504, 505, 506, 507, 508] }), "geral: o ratear manda só a lista dos repasses marcados", pr && pr.corpo);
  ok((await ultimoAviso(s.page)).includes("Rateio R-2026-0412 feito: os 60% de 8 repasses, R$ 17.454,00, foram para o Presidente, o Tesouro Geral e a Convenção."), "geral: o aviso do rateio feito",
    await ultimoAviso(s.page));
  ok(pv && pv.busca.id === "412", "geral: abre a página 2 do rateio feito", pv && pv.busca);

  // ================= a página 2 =================
  t = await textoTela(s.page);
  ok(t.includes("Rateio feito") && t.includes("nº R-2026-0412 · sexta, 20/11/2026, às 16h32 · os 8 repasses"), "página 2: o título, o número e a hora", t.slice(0, 200));
  ok(t.includes("Os 60% da Geral R$ 17.454,00") && t.includes("Presidente · 30% R$ 4.712,58 R$ 5.236,20 − dízimo do pastor R$ 523,62") && t.includes("Tesouro Geral · 60% R$ 10.472,40 Sede administrativa")
    && t.includes("Convenção · 10% R$ 2.269,02 R$ 1.745,40 + dízimo do pastor R$ 523,62"), "página 2: os 60% divididos, com o dízimo do pastor", t.slice(150, 600));
  ls = await linhas(s.page, ".t2 .fila:not(.cab):not(.total)");
  ok(ls.length === 8 && ls[0] === "Cidade Jardim · 16 a 19/11 2026-1185 2.160,00 583,20 1.296,00 280,80" && ls[2].includes("5.916,00 1.597,32 3.549,60 769,08"), "página 2: cada repasse com a parte de cada um", ls.slice(0, 3));
  ok(t.includes("8 repasses 17.454,00 4.712,58 10.472,40 2.269,02"), "página 2: o total");
  ok(t.includes("Último estorno: 12/11, Peniel · R$ 90,00 digitados a mais · João da Silva, com o motivo") && t.includes("Ver a trilha ›"), "página 2: o último estorno");
  // "Ver a trilha" abre o rateio do último estorno (o 398, de 12/11)
  antes = pedidos(s.api, VER).length;
  await clicar(s.page, "Ver a trilha ›");
  pv = await esperarPedido(s.api, VER, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ls = await linhas(s.page, ".t2 .fila.riscada");
  ok(pv && pv.busca.id === "398" && t.includes("nº R-2026-0398 · quinta, 12/11/2026, às 10h05 · os 2 repasses · 1 estornado") && ls.length === 1
    && ls[0].includes("Peniel") && ls[0].includes("estornado 12/11, João da Silva: R$ 90,00 digitados a mais"), "página 2: \"Ver a trilha\" abre o rateio do estorno, a linha riscada com o motivo",
    { busca: pv && pv.busca, t: t.slice(0, 160), ls });
  // as bolinhas: "Escolher" volta à página 1, "Rateio feito" abre o último
  antes = pedidos(s.api, P).length;
  await clicarRotulo(s.page, "Voltar a escolher o que vai ratear");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.includes("Fazer o rateio") && t.includes("Nenhum repasse conferido e ainda não rateado neste período.") && t.includes("0 de 0 marcados"), "página 1: depois do rateio, o \"Hoje\" fica vazio");
  ok((await desligado(s.page, "Marque o que vai ratear")) === true, "página 1: vazia, o botão fica desligado");
  antes = pedidos(s.api, VER).length;
  await clicarRotulo(s.page, "Abrir o último rateio feito");
  pv = await esperarPedido(s.api, VER, "GET", antes);
  await calmo(s.page);
  ok(pv && pv.busca.id === "412", "página 1: o passo \"2 Rateio feito\" abre o último rateio", pv && pv.busca);

  // corrigir com estorno: marcar Peniel, sem motivo a tela recusa sem chamar o servidor, com o motivo manda as linhas e o motivo
  await clicar(s.page, "Corrigir com estorno");
  t = await textoTela(s.page);
  ok(t.includes("Marque na tabela as linhas que vão sair deste rateio.") && t.includes("Nada se apaga"), "estorno: abre o cartão com a explicação");
  await clicarRotulo(s.page, "Estornar Peniel, 09 a 20/11");
  t = await textoTela(s.page);
  ok((await marcado(s.page, "Estornar Peniel, 09 a 20/11")) === "true" && t.includes("Estornar 1 linha com o motivo") && t.includes("O repasse sai deste rateio e volta para a lista do que ratear."), "estorno: marcar Peniel", t.slice(t.indexOf("Corrigir com estorno R-"), t.indexOf("Corrigir com estorno R-") + 220));
  antes = pedidos(s.api, ESTORNAR, "POST").length;
  await clicar(s.page, "Estornar 1 linha com o motivo");
  ok((await erroNaTela(s.page)) === "Diga o motivo do estorno." && pedidos(s.api, ESTORNAR, "POST").length === antes, "estorno: sem o motivo, a tela recusa e não chama o servidor");
  await s.page.type("#financeiroRaiz .acao textarea", "R$ 90,00 digitados a mais no relatório");
  antes = pedidos(s.api, ESTORNAR, "POST").length;
  const antesVer2 = pedidos(s.api, VER).length;
  await clicar(s.page, "Estornar 1 linha com o motivo");
  const pes = await esperarPedido(s.api, ESTORNAR, "POST", antes);
  await esperarPedido(s.api, VER, "GET", antesVer2);
  await calmo(s.page);
  ok(pes && pes.corpo.rateio === 412 && Array.isArray(pes.corpo.linhas) && pes.corpo.linhas.length === 1 && pes.corpo.motivo === "R$ 90,00 digitados a mais no relatório",
    "estorno: manda o rateio, a linha e o motivo", pes && pes.corpo);
  t = await textoTela(s.page);
  ok((await ultimoAviso(s.page)).includes("Estornada 1 linha do rateio R-2026-0412, com o motivo."), "estorno: o aviso", await ultimoAviso(s.page));
  ls = await linhas(s.page, ".t2 .fila.riscada");
  ok(t.includes("os 7 repasses · 1 estornado") && t.includes("7 repasses 16.464,00") && ls.length === 1 && ls[0].includes("estornado 20/11, João da Silva: R$ 90,00 digitados a mais no relatório"),
    "estorno: a linha fica riscada, com o motivo, e o total sai dela", { ls, t: t.slice(0, 120) });
  ok(t.includes("Último estorno: 20/11, Peniel · R$ 90,00 digitados a mais no relatório · João da Silva, com o motivo"), "estorno: o último estorno muda");
  // o repasse estornado volta para a página 1
  antes = pedidos(s.api, P).length;
  await clicarRotulo(s.page, "Voltar a escolher o que vai ratear");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ls = await linhas(s.page, ".t1 .fila:not(.cab):not(.total)");
  ok(ls.length === 1 && ls[0].startsWith("Peniel 09 a 20/11") && (await textoTela(s.page)).includes("1 de 1 marcado 990,00"), "estorno: o repasse de Peniel volta para a lista do que ratear", ls);
  await fechar(s, "geral, notebook");

  // a recusa do servidor no ratear (outro rateio levou um dos repasses): a mensagem fica na tela e a lista se lê de novo
  s = await abrir("geral", "notebook", comHora({ rateioConflito: true }));
  await irMenu(s);
  antes = pedidos(s.api, P).length;
  await clicar(s.page, "Ratear os 8 repasses");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok((await erroNaTela(s.page)) === "Um dos repasses marcados já foi rateado ou mudou. Confira a lista de novo." && pedidos(s.api, VER).length === 0,
    "geral: a recusa do servidor (409) fica na tela, lê a lista de novo e não abre a página 2", await erroNaTela(s.page));
  await fechar(s, "geral, recusa do servidor");

  // a falha do servidor: o aviso e o "Tentar de novo"
  s = await abrir("geral", "notebook", comHora({ rateioFalha: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada.") && !t.includes("Fazer o rateio"), "geral: a falha do servidor aparece no lugar da tela", t.slice(0, 200));
  await fechar(s, "geral, falha");

  // o nome com HTML fica texto (a página 1 e a 2)
  s = await abrir("geral", "notebook", comHora({ rateioAtaque: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes('Canaã <img src=x onerror="__xss(1)">'), "geral: o nome com HTML aparece como texto na página 1");
  await clicar(s.page, "Ratear os 8 repasses");
  await calmo(s.page);
  ok((await textoTela(s.page)).includes('Canaã <img src=x onerror="__xss(1)">'), "geral: e na página 2");
  await fechar(s, "geral, nome com HTML");

  // ================= a Tesouraria Geral, celular =================
  s = await abrir("geral", "celular", comHora());
  await irMenu(s);
  t = await textoTela(s.page);
  ok((await tituloCelular(s.page)) === "Rateio · 1 de 2", "geral celular: \"Rateio · 1 de 2\" na barra", await tituloCelular(s.page));
  ok(t.includes("Período Hoje Semana Mês Outro") && t.includes("Repasses conferidos") && !t.includes("Fazer o rateio"), "geral celular: os períodos curtos e a lista", t.slice(0, 200));
  ls = await linhas(s.page, ".lista-cel .linha-cel");
  ok(ls.length === 8 && ls[0].startsWith("Cidade Jardim") && ls[0].endsWith("R$ 2.160,00"), "geral celular: os 8, cada um com o valor", ls.slice(0, 2));
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .linha-cel")].find((x) => x.textContent.includes("Canaã")); if (b) b.click(); });
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.includes("R$ 16.866,00") && t.includes("Ratear os 7 repasses"), "geral celular: tocar desmarca", t.slice(t.length - 200));
  antes = pedidos(s.api, RATEAR, "POST").length;
  await clicar(s.page, "Ratear os 7 repasses");
  pr = await esperarPedido(s.api, RATEAR, "POST", antes);
  await calmo(s.page);
  ok(pr && pr.corpo.repasses.length === 7 && !pr.corpo.repasses.includes(508), "geral celular: manda os 7 marcados", pr && pr.corpo);
  t = await textoTela(s.page);
  ok((await tituloCelular(s.page)) === "Rateio · 2 de 2" && t.includes("nº R-2026-0412") && t.includes("R$ 16.866,00") && !t.includes("Corrigir com estorno"),
    "geral celular: a página 2, sem o estorno (como o desenho)", { titulo: await tituloCelular(s.page), t: t.slice(0, 200) });
  ls = await linhas(s.page, ".l2 .linha-cel");
  ok(ls.length === 7 && ls[0].includes("os 60%: R$ 2.160,00"), "geral celular: os repasses do rateio", ls.slice(0, 2));
  await fechar(s, "geral, celular");

  // ================= a congregação (Vila Nova), notebook =================
  s = await abrir("local", "notebook", comHora({ rateioFeito: true }));
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Rateio geral"), "local: o item \"Rateio geral\" no menu");
  pe = await irMenu(s);
  ok(pe && !pe.busca.de && !("mes" in pe.busca) && !pe.busca.congregacao, "local: pede sem período nem mês (o mês de agora, como o desenho)", pe && pe.busca);
  t = await textoTela(s.page);
  ok(t.includes("Rateio Vila Nova · para onde foram os seus 60%") && t.includes("A sua congregação Vila Nova") && !t.includes("Fazer o rateio") && !t.includes("Ratear"),
    "local: o título e a congregação com o cadeado, sem o ratear", t.slice(0, 220));
  ok(t.includes("O rateio é da Tesouraria Geral") && t.includes("Os 60% de Vila Nova em novembro R$ 5.994,00") && t.includes("Presidente · 30% R$ 1.618,38 R$ 1.798,20 − dízimo do pastor R$ 179,82")
    && t.includes("Tesouro Geral · 60% R$ 3.596,40") && t.includes("Convenção · 10% R$ 779,22 R$ 599,40 + dízimo do pastor R$ 179,82"), "local: o aviso e os 60% de novembro divididos (os números do desenho)",
    t.slice(0, 500));
  ls = await linhas(s.page, ".t3 .fila:not(.cab)");
  ok(ls.length === 2 && ls[0] === "11 a 20/11 conferido 20/11 R-2026-0412 · 20/11 R$ 3.000,00" && ls[1] === "01 a 10/11 conferido 11/11 R-2026-0398 · 12/11 R$ 2.994,00",
    "local: uma linha por repasse, o mais novo primeiro (o desenho)", ls);
  ok(t.includes("Os 40% de Vila Nova aparecem em Repasses, não aqui."), "local: os 40%");
  // sem o mês a mês, como o desenho (11/12/2026): nem as setas, nem o rateio de 31/10 (o de outubro, de outro mês)
  ok((await s.page.evaluate(() => document.querySelectorAll("#financeiroRaiz .seta-mes, #financeiroRaiz .setas").length)) === 0
    && !t.includes("outubro") && !t.includes("R-2026-0390"), "local: sem as setas do mês e sem o rateio de outubro");
  ok(pedidos(s.api, VER).length === 0 && pedidos(s.api, RATEAR, "POST").length === 0, "local: nunca chama a página 2 nem o ratear");
  await fechar(s, "local, notebook");

  // ================= a área (Área 2), notebook =================
  s = await abrir("area", "notebook", comHora({ rateioFeito: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Rateio Área 2 · para onde foram os 60% das congregações") && /Vendo As 12 da área Trocar/.test(t), "área: o título e o \"Vendo · As 12 da área · Trocar\"", t.slice(0, 220));
  // a área vê o rateio de HOJE, como o desenho (a resposta dele de 11/12/2026: sem o mês a mês com as setas)
  ok(t.includes("Os 60% da Área 2 hoje R$ 8.520,00") && t.includes("Presidente · 30% R$ 2.300,40 R$ 2.556,00 − dízimo do pastor R$ 255,60")
    && t.includes("Tesouro Geral · 60% R$ 5.112,00") && t.includes("Convenção · 10% R$ 1.107,60 R$ 852,00 + dízimo do pastor R$ 255,60"),
  "área: os 60% do rateio de hoje (os números do desenho)", t.slice(200, 600));
  ls = await linhas(s.page, ".t3 .fila:not(.cab)");
  ok(ls.length === 4 && ls[0] === "Cidade Jardim 16 a 19/11 R-2026-0412 · 20/11 R$ 2.160,00" && ls[1] === "Jardim das Oliveiras 01 a 19/11 R-2026-0412 · 20/11 R$ 990,00"
    && ls[2] === "Bela Vista 01 a 19/11 R-2026-0412 · 20/11 R$ 2.370,00" && ls[3] === "Vila Nova 11 a 20/11 R-2026-0412 · 20/11 R$ 3.000,00",
  "área: uma linha por repasse rateado hoje, na ordem em que a Geral conferiu (o desenho)", ls);
  ok((await s.page.evaluate(() => document.querySelectorAll("#financeiroRaiz .seta-mes").length)) === 0, "área: sem as setas do mês");
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  antes = pedidos(s.api, P).length;
  await s.page.keyboard.type("Vila Nova");
  await calmo(s.page);
  await s.page.keyboard.press("Enter");
  pe = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(pe && pe.busca.congregacao === "2" && t.includes("Os 60% de Vila Nova hoje R$ 3.000,00"), "área: escolher Vila Nova pede só ela (o de hoje)", { busca: pe && pe.busca, t: t.slice(0, 300) });
  await fechar(s, "área, notebook");
  // a área num dia sem rateio: zero e a lista vazia de hoje
  s = await abrir("area", "notebook", comHora());
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Os 60% da Área 2 hoje R$ 0,00") && t.includes("Nenhum rateio dos 60% hoje."), "área: o dia sem rateio", t.slice(200, 700));
  await fechar(s, "área, sem rateio hoje");

  // ================= a congregação e a área, celular =================
  s = await abrir("local", "celular", comHora({ rateioFeito: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ls = await linhas(s.page, ".l2 .linha-cel");
  ok((await tituloCelular(s.page)) === "Rateio" && t.includes("R$ 5.994,00") && ls.length === 2 && ls[0] === "11 a 20/11 rateio R-2026-0412 · 20/11 R$ 3.000,00" && t.includes("Veja em Repasses."),
    "local celular: os 60% e uma linha por repasse", { ls, t: t.slice(0, 300) });
  // o título numa linha só, como o desenho (com as setas ele quebrava em 2)
  const titCel = await s.page.evaluate(() => {
    const el = document.querySelector("#financeiroRaiz .d-tit");
    if (!el || !el.firstChild) return null;
    const r = document.createRange();
    r.selectNodeContents(el);
    return { texto: el.textContent, linhas: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, setas: document.querySelectorAll("#financeiroRaiz .seta-mes").length };
  });
  ok(titCel && titCel.texto === "Os 60% de Vila Nova em novembro" && titCel.linhas === 1 && titCel.setas === 0, "local celular: o título numa linha, sem as setas", titCel);
  await fechar(s, "local, celular");
  s = await abrir("area", "celular", comHora({ rateioFeito: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ls = await linhas(s.page, ".l2 .linha-cel");
  ok(t.includes("R$ 8.520,00") && ls.length === 4 && ls[0] === "Cidade Jardim 16 a 19/11 · rateio R-2026-0412 · 20/11 R$ 2.160,00" && /Vendo As 12 da Área 2 Trocar/.test(t),
    "área celular: o seletor (\"As 12 da Área 2\"), os 60% de hoje e os 4 repasses", { ls, t: t.slice(0, 300) });
  await fechar(s, "área, celular");

  // ================= o Conselho Fiscal: sem o item =================
  s = await abrir("conselho", "notebook", comHora());
  await abrirGrupo(s.page);
  ok(!(await temItem(s.page, "Rateio geral")) && pedidos(s.api, P).length === 0, "conselho: sem o item \"Rateio geral\" e sem pedido");
  await fechar(s, "conselho");
};
