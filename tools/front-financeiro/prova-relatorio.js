// prova-relatorio.js — a prova do relatório do mês fechado, a aba "Relatório do sistema" do Relatório do mês (parte 11b, issue #135; rodada 37,
// "r37-relatorio") no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=relatorio), que passa as ferramentas. Os dados são de mentira
// (dados-relatorio.js, nos formatos da rota). Prova o que cada nível vê (a congregação, a área, a Geral e o Conselho Fiscal), no notebook e no celular:
// o relatório (os passos, o dinheiro, os repasses e como fechou), a lista das congregações (os números, a tabela, o aviso, a ordem por área e o
// resto), a linha que abre o relatório e o voltar, o seletor, o "Baixar para a prestação de contas" (a folha só no body, só enquanto imprime), o
// caminho para reabrir, a falha e que o nome com HTML fica texto.
"use strict";

module.exports = async function provarRelatorio(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/relatorio-mes";
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const limpo = (x) => (x || "").replace(/\s+/g, " ").trim();
  async function irMenu(s) {
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Relatórios"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    const antes = pedidos(s.api, P).length;
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Relatório do mês"); if (b) b.click(); });
    await calmo(s.page);
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page); await espera(150); await calmo(s.page);
    return r;
  }
  const clicarComeco = (page, comeco, sel = "button") => page.evaluate((x, sel) => {
    const b = [...document.querySelectorAll(`#financeiroRaiz ${sel}`)].find((e) => limpar(e.textContent).startsWith(x) && e.offsetParent !== null);
    function limpar(t) { return t.replace(/\s+/g, " ").trim(); }
    if (b) b.click();
    return !!b;
  }, comeco, sel).then(async (r) => { await calmo(page); await espera(150); await calmo(page); return r; });
  const cab = (page) => page.evaluate(() => (document.querySelector("#financeiroRaiz .cab-pag") || {}).innerText || "").then(limpo);
  const abas = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(`#financeiroRaiz ${s} button`)].map((b) => (b.classList.contains("ativa") ? "*" : "") + b.textContent.trim()), sel);
  const contas = (page) => page.$$eval("#financeiroRaiz .conta", (L) => L.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  const linhas = (page, sel) => page.$$eval(`#financeiroRaiz ${sel}`, (L) => L.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  const tituloCelular = (page) => page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "").then(limpo);
  const prepararImpressora = (page) => page.evaluate(() => {
    window.__impressoes = [];
    window.print = () => {
      const p = document.querySelector(".sv-impressao.relatorio .pagina");
      window.__impressoes.push({ texto: p ? p.innerText.replace(/\s+/g, " ").trim() : "", classe: document.body.classList.contains("sv-imprimindo"),
        noBody: p ? p.closest(".sv-impressao").parentElement.parentElement === document.body : false });
      setTimeout(() => window.dispatchEvent(new Event("afterprint")), 20);
    };
  });
  const depoisDaImpressao = (page) => page.evaluate(() => ({ impressoes: window.__impressoes, sobrou: document.querySelectorAll(".sv-impressao").length, classe: document.body.classList.contains("sv-imprimindo") }));

  const DINHEIRO = ["Dízimos 158 folhas lançadas no mês R$ 15.380,00", "Oferta de culto 9 lançamentos R$ 1.260,00", "Oferta voluntária junto do dízimo, 14 folhas R$ 280,00",
    "Arrecadado em janeiro nos 3 repasses R$ 16.920,00", "Despesas congregacionais descontadas antes da parte da Geral – R$ 1.250,00", "Líquido R$ 15.670,00",
    "A parte da Geral (60% do líquido) saiu do saldo de Vila Nova na Geral a cada repasse conferido R$ 9.402,00", "O resto, de Vila Nova 40% do líquido e o dinheiro das despesas congregacionais R$ 7.518,00"];

  // ===== a congregação (notebook): o relatório dela =====
  let s = await abrir("local", "notebook");
  let ped = await irMenu(s);
  ok(ped && Object.keys(ped.busca).length === 0, "local: o relatório do mês abre no relatório do sistema, sem pedir mês nem congregação", ped && ped.busca);
  ok(await cab(s.page) === "Relatório de janeiro de 2027 · Vila Nova Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria · 22/02/2027 Baixar para a prestação de contas",
    "local: o título, a linha de baixo e o botão de baixar (o desenho)", await cab(s.page));
  ok(JSON.stringify(await abas(s.page, "nav.abas")) === JSON.stringify(["*Relatório do sistema", "Folha do mural", "Parâmetros da congregação"]), "local: as 3 abas, a do sistema escolhida",
    await abas(s.page, "nav.abas"));
  let t = await textoTela(s.page);
  ok(t.includes("1 Aberto 01/01 2 Repasses 3 mandados e aceitos 3 O relatório fechou 01/02, o 3º repasse 4 Notas travadas 2 de 3 em cada 5 O mês fechado Conselho, 17/02"), "local: os 5 passos", t.slice(0, 500));
  ok(JSON.stringify(await contas(s.page)) === JSON.stringify(DINHEIRO), "local: o dinheiro de janeiro, linha por linha (o desenho)", await contas(s.page));
  ok(t.includes("O dinheiro de janeiro de 2027 fechado"), "local: o cartão do dinheiro com o cadeado \"fechado\"");
  ok(JSON.stringify(await linhas(s.page, ".rep")) === JSON.stringify(["1º repasse · 01 a 10/01 aceito em 11/01 · recibo 0512 R$ 5.840,00", "2º repasse · 11 a 20/01 aceito em 21/01 · recibo 0538 R$ 6.110,00",
    "3º repasse · 21 a 31/01 aceito em 01/02 · recibo 0571 R$ 4.970,00"]) && t.includes("Os repasses de janeiro 3"), "local: os 3 repasses", await linhas(s.page, ".rep"));
  ok(JSON.stringify(await linhas(s.page, ".fatos div")) === JSON.stringify(["As folhas da 70.051 a 70.212 · 3 marcadas “mês posterior” somam em fevereiro",
    "O relatório fechou 01/02, quando a Geral aceitou o 3º repasse (recibo 0571)",
    "O Conselho Fiscal 41 notas de Vila Nova, todas travadas · o mês fechado em 17/02, com os votos de Ana Lúcia Ramos e Paulo Mendes", "A prestação de contas 18/02/2027"]),
  "local: como fechou", await linhas(s.page, ".fatos div"));
  ok(t.endsWith("Fechado, nada mais muda em janeiro: o que chegar depois cai em fevereiro. Reabrir, só a maioria do Conselho Fiscal com a autorização do Ministério."), "local: o rodapé", t.slice(-200));
  ok(!t.includes("Reabrir janeiro?"), "local: sem o cartão de reabrir (só o Conselho Fiscal)");
  // baixar para a prestação de contas: a folha montada no body só enquanto imprime
  await prepararImpressora(s.page);
  await clicarComeco(s.page, "Baixar para a prestação de contas");
  await s.page.waitForFunction(() => (window.__impressoes || []).length > 0 && !document.querySelector(".sv-impressao"), { timeout: 5000 }).catch(() => {});
  let imp = await depoisDaImpressao(s.page);
  ok(imp.impressoes.length === 1 && imp.impressoes[0].classe && imp.impressoes[0].noBody && imp.impressoes[0].texto.includes("Relatório de janeiro de 2027 · Vila Nova")
    && imp.impressoes[0].texto.includes("A parte da Geral (60% do líquido)saiu do saldo de Vila Nova na Geral a cada repasse conferidoR$ 9.402,00")
    && imp.impressoes[0].texto.includes("da 70.051 a 70.212"), "local: \"Baixar\" manda o relatório inteiro para a impressora (direto no body)", imp.impressoes);
  ok(imp.sobrou === 0 && !imp.classe, "local: depois da impressão, nada sobra na página", imp);
  // a folha do mural é a 2ª aba
  await clicarComeco(s.page, "Folha do mural");
  ok(pedidos(s.api, "/api/financeiro/mural", "GET").length === 1, "local: a aba do mural pede a folha só quando abre");
  await clicarComeco(s.page, "Relatório do sistema");
  ok((await cab(s.page)).startsWith("Relatório de janeiro de 2027 · Vila Nova"), "local: de volta à aba do sistema");
  await fechar(s, "local notebook");

  // ===== a congregação (celular) =====
  s = await abrir("local", "celular");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.startsWith("Sistema Mural Parâmetros Vila Nova · janeiro de 2027 fechado em 17/02 O dinheiro de janeiro fechado"), "local celular: as abas, a cabeça e o cartão do dinheiro", t.slice(0, 200));
  ok(JSON.stringify(await contas(s.page)) === JSON.stringify(["Dízimos R$ 15.380,00", "Oferta de culto R$ 1.260,00", "Oferta voluntária R$ 280,00", "Arrecadado em janeiro R$ 16.920,00",
    "Despesas congregacionais – R$ 1.250,00", "Líquido R$ 15.670,00", "A parte da Geral (60% do líquido) R$ 9.402,00", "O resto, de Vila Nova R$ 7.518,00"]), "local celular: o dinheiro sem as linhas de baixo",
  await contas(s.page));
  ok(t.endsWith("Baixar para a prestação de contas Fechado: nada mais muda em janeiro.") && !t.includes("Como fechou"), "local celular: o botão grande e a nota (sem os repasses nem como fechou)", t.slice(-120));
  ok(await tituloCelular(s.page) === "Relatório do mês", "local celular: o título da barra", await tituloCelular(s.page));
  await fechar(s, "local celular");

  // ===== a área (notebook): a lista, a linha que abre o relatório e o voltar =====
  s = await abrir("area", "notebook", { ataque: true });
  await irMenu(s);
  ok((await cab(s.page)).startsWith("Relatórios de janeiro de 2027 · Área 2 a área acompanha · o mês fechado em 17/02/2027 pelo Conselho Fiscal, por maioria · 22/02/2027 Vendo As 12 da Área 2"),
    "área: o título, a linha de baixo e o seletor (o desenho)", await cab(s.page));
  t = await textoTela(s.page);
  ok(t.includes("Relatórios de janeiro fechados 11 de 12 na Área 2 O Conselho fechou janeiro 17/02 por maioria Vai com fevereiro 1 Nova Esperança"), "área: os 3 números", t.slice(0, 500));
  let L = await linhas(s.page, "button.fila");
  ok(L.length === 6 && L[0] === "Vila Nova R$ 16.920,00 R$ 15.670,00 R$ 9.402,00 fechou em 01/02" && L[5] === "Nova Esperança — — — vai com fevereiro"
    && L[1].startsWith("Cidade Jardim <img"), "área: as 6 linhas (o nome com HTML fica texto)", L);
  ok(t.includes("+ 6 congregações da Área 2 · toque numa linha para abrir o relatório")
    && t.includes("Nova Esperança não fechou o relatório de janeiro. Ele vai junto com o de fevereiro, “referente aos meses de janeiro e fevereiro”."), "área: o resto e o aviso");
  await clicarComeco(s.page, "+ 6 congregações da Área 2");
  ok((await linhas(s.page, "button.fila")).length === 12 && !(await textoTela(s.page)).includes("+ 6 congregações"), "área: o resto abre as 12");
  let antes = pedidos(s.api, P).length;
  await clicarComeco(s.page, "Nova Esperança", "button.fila");
  ped = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(ped && ped.busca.congregacao === "7" && t.includes("Relatório de janeiro de 2027 · Nova Esperança")
    && t.includes("Nova Esperança não fechou o relatório de janeiro: ele vai junto com o de fevereiro, “referente aos meses de janeiro e fevereiro”.")
    && t.includes("O relatório fechou não fechou: vai junto com o de fevereiro") && !t.includes("Baixar para a prestação de contas"), "área: a linha abre o relatório (o que vai com fevereiro, sem baixar)", ped && ped.busca);
  const trilha = await s.page.evaluate(() => [...document.querySelectorAll(".trilha-link, .trilha-atual")].map((x) => x.textContent.trim()));
  ok(JSON.stringify(trilha) === JSON.stringify(["Finanças", "Relatório do mês", "Nova Esperança"]), "área: o caminho do alto com a congregação aberta", trilha);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("button.trilha-link")].find((x) => x.textContent.trim() === "Relatório do mês"); if (b) b.click(); });
  await calmo(s.page);
  ok((await cab(s.page)).startsWith("Relatórios de janeiro de 2027 · Área 2") && (await linhas(s.page, "button.fila")).length === 12, "área: o voltar do alto volta para a lista (aberta como estava)");
  await fechar(s, "área notebook (o nome com HTML fica texto)");

  // ===== a área (celular): a lista curta =====
  s = await abrir("area", "celular");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("fechados 11 de 12 vai com fevereiro 1") && t.includes("Vila Nova parte da Geral R$ 9.402,00 01/02") && t.includes("Nova Esperança não fechou janeiro fevereiro"), "área celular: os 2 números e a lista", t.slice(0, 300));
  antes = pedidos(s.api, P).length;
  await clicarComeco(s.page, "Vila Nova", "button.lin-cel");
  ped = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok(ped && ped.busca.congregacao === "2" && (await textoTela(s.page)).includes("Vila Nova · janeiro de 2027 fechado em 17/02"), "área celular: a linha abre o relatório", ped && ped.busca);
  await fechar(s, "área celular");

  // ===== a Geral (notebook): as 45, a ordem por área =====
  s = await abrir("geral", "notebook");
  await irMenu(s);
  ok((await cab(s.page)) === "Relatórios de janeiro de 2027 · as 45 congregações Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria · 22/02/2027 Todas Por área", "geral: o título e as 2 ordens",
    await cab(s.page));
  t = await textoTela(s.page);
  ok(t.includes("Relatórios de janeiro fechados 44 de 45 o último aceito em 02/02 O mês fechado 17/02 pelo Conselho Fiscal A prestação de contas 18/02 de janeiro Vai com fevereiro 1 Nova Esperança, Área 2"),
    "geral: os 4 números", t.slice(0, 600));
  L = await linhas(s.page, "button.fila");
  ok(L.length === 6 && L[0] === "Cristo Rei Área 1 R$ 14.650,00 R$ 13.850,00 R$ 8.310,00 fechou em 31/01" && L[4] === "Nova Esperança Área 2 — — — vai com fevereiro", "geral: as 6 linhas com a área", L);
  ok(t.includes("+ 39 congregações · a ordem é pelo número de abertura")
    && t.includes("A parte da Geral de cada repasse sai do saldo da congregação quando a Geral o confere. O rateio divide só a parte da Geral."), "geral: o resto e o aviso");
  await clicarComeco(s.page, "Por área");
  L = await linhas(s.page, "button.fila");
  const nAreas = L.map((x) => Number((/ Área (\d+) /.exec(x) || [])[1]));
  ok(L[0].startsWith("Cristo Rei Área 1") && nAreas.every((n, i) => !i || n >= nAreas[i - 1]), "geral: \"Por área\" põe a Área 1 primeiro, depois a 2...", L.slice(0, 6));
  await fechar(s, "geral notebook");
  s = await abrir("geral", "celular");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("fechados 44 de 45 o mês fechado 17/02") && t.includes("Cristo Rei · Área 1 parte da Geral R$ 8.310,00 31/01") && t.includes("Nova Esperança · Área 2 não fechou janeiro fevereiro"),
    "geral celular: os 2 números e a lista com a área", t.slice(0, 300));
  await fechar(s, "geral celular");

  // ===== o Conselho Fiscal: o relatório de cada congregação e o caminho para reabrir =====
  s = await abrir("conselho", "notebook");
  await irMenu(s);
  await esperarPedido(s.api, P, "GET", 1);
  await calmo(s.page);
  const [p1, p2] = pedidos(s.api, P, "GET");
  ok(p1 && p1.busca.nivel === "conselho" && !p1.busca.congregacao, "conselho: pede a lista como Conselho Fiscal", p1 && p1.busca);
  ped = p2;
  ok(ped && ped.busca.congregacao === "1" && ped.busca.nivel === "conselho", "conselho: abre o relatório da 1ª congregação", ped && ped.busca);
  ok((await cab(s.page)).startsWith("Relatório de janeiro de 2027 · Cristo Rei Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria Vendo Cristo Rei"), "conselho: o título sem o dia de hoje e o seletor",
    await cab(s.page));
  // o seletor troca a congregação
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  antes = pedidos(s.api, P).length;
  await s.page.keyboard.type("Vila Nova");
  await calmo(s.page);
  await s.page.keyboard.press("Enter");
  ped = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(ped && ped.busca.congregacao === "2" && (await cab(s.page)).startsWith("Relatório de janeiro de 2027 · Vila Nova"), "conselho: o seletor troca para Vila Nova", ped && ped.busca);
  ok(t.includes("Reabrir janeiro? Só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data da reunião. Enquanto faltar uma das duas, janeiro continua fechado. Pedir a reabertura de janeiro")
    && !t.includes("Fechado, nada mais muda"), "conselho: o cartão de reabrir no lugar do rodapé", t.slice(-500));
  antes = pedidos(s.api, "/api/financeiro/fechamento", "GET").length;
  await clicarComeco(s.page, "Pedir a reabertura de janeiro");
  ok(!!(await esperarPedido(s.api, "/api/financeiro/fechamento", "GET", antes)), "conselho: \"Pedir a reabertura\" leva ao Fechamento do mês");
  await calmo(s.page); await espera(200); await calmo(s.page);
  ok((await textoTela(s.page)).includes("Reabrir"), "conselho: o Fechamento abre em reabrir o último mês fechado", (await textoTela(s.page)).slice(0, 200));
  await fechar(s, "conselho notebook");
  s = await abrir("conselho", "celular");
  await irMenu(s);
  await esperarPedido(s.api, P, "GET", 1);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.includes("Cristo Rei · janeiro de 2027 fechado em 31/01") === false && t.includes("Cristo Rei · janeiro de 2027 fechado em 17/02")
    && t.endsWith("Pedir a reabertura de janeiro Reabrir: a maioria do Conselho e a autorização do Ministério."), "conselho celular: o relatório e o caminho para reabrir", t.slice(-300));
  await fechar(s, "conselho celular");

  // ===== #159: janeiro reaberto e fechado de novo em 12/03 (a folha 70.054 corrigida em R$ 60,00): o relatório refeito, com a marca =====
  const REFEITO = "Refeito em 12/03/2027, depois da reabertura";
  s = await abrir("local", "notebook", { refeito: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes(`O dinheiro de janeiro de 2027 fechado ${REFEITO} Dízimos`), "refeito local: a marca \"Refeito em 12/03/2027\" no cartão do dinheiro", t.slice(0, 700));
  ok(JSON.stringify(await contas(s.page)) === JSON.stringify(["Dízimos 158 folhas lançadas no mês R$ 15.320,00", DINHEIRO[1], DINHEIRO[2],
    "Arrecadado em janeiro refeito pelas folhas na reabertura R$ 16.860,00", DINHEIRO[4], "Líquido R$ 15.610,00",
    "A parte da Geral (60% do líquido) saiu do saldo de Vila Nova na Geral nos repasses; a diferença, no acerto da reabertura R$ 9.366,00",
    "O resto, de Vila Nova 40% do líquido e o dinheiro das despesas congregacionais R$ 7.494,00"]), "refeito local: o dinheiro refeito pelas folhas e a parte com o acerto", await contas(s.page));
  ok(JSON.stringify(await linhas(s.page, ".rep")) === JSON.stringify(["1º repasse · 01 a 10/01 aceito em 11/01 · recibo 0512 R$ 5.840,00", "2º repasse · 11 a 20/01 aceito em 21/01 · recibo 0538 R$ 6.110,00",
    "3º repasse · 21 a 31/01 aceito em 01/02 · recibo 0571 R$ 4.970,00"]), "refeito local: os recibos dos repasses não mudam", await linhas(s.page, ".rep"));
  const corRefeito = await s.page.$eval("#financeiroRaiz .dinheiro .refeito", (e) => getComputedStyle(e).color).catch(() => "");
  ok(corRefeito === "rgb(138, 90, 0)", "refeito local: a marca na cor de atenção", corRefeito);
  await prepararImpressora(s.page);
  await clicarComeco(s.page, "Baixar para a prestação de contas");
  await s.page.waitForFunction(() => (window.__impressoes || []).length > 0 && !document.querySelector(".sv-impressao"), { timeout: 5000 }).catch(() => {});
  imp = await depoisDaImpressao(s.page);
  ok(imp.impressoes.length === 1 && imp.impressoes[0].texto.includes(`Relatório de janeiro de 2027 · Vila Nova`) && imp.impressoes[0].texto.includes(REFEITO)
    && imp.impressoes[0].texto.includes("R$ 16.860,00"), "refeito local: a folha impressa leva a marca e o dinheiro refeito", imp.impressoes.map((x) => x.texto.slice(0, 300)));
  await fechar(s, "refeito local notebook");
  s = await abrir("local", "celular", { refeito: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes(`O dinheiro de janeiro fechado ${REFEITO} Dízimos R$ 15.320,00`) && t.includes("Arrecadado em janeiro R$ 16.860,00"), "refeito local celular: a marca e o dinheiro refeito", t.slice(0, 400));
  await fechar(s, "refeito local celular");
  s = await abrir("area", "notebook", { refeito: true });
  await irMenu(s);
  L = await linhas(s.page, "button.fila");
  ok(L[0] === "Vila Nova R$ 16.860,00 R$ 15.610,00 R$ 9.366,00 fechou em 01/02 · refeito em 12/03" && L[2] === "Bela Vista R$ 10.950,00 R$ 10.950,00 R$ 6.570,00 fechou em 01/02",
    "refeito área: a linha de Vila Nova diz \"refeito em 12/03\" (as outras, não)", L.slice(0, 3));
  await fechar(s, "refeito área notebook");
  s = await abrir("area", "celular", { refeito: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Vila Nova parte da Geral R$ 9.366,00 01/02 · refeito") && t.includes("Cidade Jardim parte da Geral R$ 7.128,00 31/01 Bela Vista"), "refeito área celular: \"01/02 · refeito\" só em Vila Nova", t.slice(0, 300));
  await fechar(s, "refeito área celular");

  // ===== a falha: a tela diz e deixa tentar de novo =====
  s = await abrir("geral", "notebook", { relatorioFalha: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada.") && t.includes("Tentar de novo"), "a falha: a mensagem e o \"Tentar de novo\"", t.slice(0, 300));
  await fechar(s, "falha");
};
