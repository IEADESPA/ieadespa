// prova-graficos.js — a prova da tela "Visão geral", aba "Meus gráficos" ("Monte o seu gráfico"; parte 12, issue #128; rodada 20, "r20-relatorios",
// opção 3) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=graficos), que passa as ferramentas. Os dados são de mentira
// (dados-graficos.js, com os números do desenho e a regra de verdade do servidor para guardar). Prova o que cada nível vê (a Igreja toda: a Geral e o
// Conselho Fiscal; a área, com o "Vendo"; a congregação, com o cadeado), o quadro de montar (os números, até 4; o jeito; o período; por quem), o
// desenho (as barras, as linhas, as faixas; a grade em mil; os meses), o agrupamento do alto, o mês, a tabela, guardar e apagar, os guardados, o
// celular (o quadro cobre a tela), as outras abas (em construção), o vazio, a falha, o limite de 8 e que o texto com HTML fica texto.
"use strict";

module.exports = async function provarGraficos(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/graficos";
  const limpo = (x) => (x || "").replace(/\s+/g, " ").trim();

  async function abrirGrupo(page, grupo = "Relatórios") {
    await page.evaluate((g) => {
      const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g));
      if (b && b.getAttribute("aria-expanded") === "false") b.click();
    }, grupo);
    await calmo(page);
  }
  async function irMenu(s) {
    const antes = pedidos(s.api, P).length;
    await abrirGrupo(s.page);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Visão geral"); if (b) b.click(); });
    await calmo(s.page);
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
    return r;
  }
  const cabecalho = (page) => page.evaluate(() => (document.querySelector("#financeiroRaiz .cab-pag") || {}).innerText || "").then(limpo);
  const abas = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(`#financeiroRaiz ${s} button`)].map((b) => (b.classList.contains("ativa") ? "*" : "") + b.textContent.trim()), sel);
  const marcas = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .montar label.marca")].map((l) => {
    const i = l.querySelector("input");
    return `${i.checked ? "[x]" : "[ ]"}${i.disabled ? "(-)" : ""}${i.type === "radio" ? "(o)" : ""} ${l.textContent.trim()}`;
  }));
  const pilulas = (page, grupo) => page.evaluate((g) => {
    const r = [...document.querySelectorAll("#financeiroRaiz [role=radiogroup]")].find((x) => x.getAttribute("aria-label") === g);
    return r ? [...r.querySelectorAll("button")].map((b) => (b.getAttribute("aria-checked") === "true" ? "*" : "") + b.textContent.trim()) : null;
  }, grupo);
  const escolher = async (page, grupo, rotulo) => {
    await page.evaluate((g, r) => {
      const grp = [...document.querySelectorAll("#financeiroRaiz [role=radiogroup]")].find((x) => x.getAttribute("aria-label") === g);
      const b = grp && [...grp.querySelectorAll("button")].find((x) => x.textContent.trim() === r);
      if (b) b.click();
    }, grupo, rotulo);
    await calmo(page);
  };
  const marcar = async (page, rotulo) => {
    await page.evaluate((r) => { const l = [...document.querySelectorAll("#financeiroRaiz .montar label.marca")].find((x) => x.textContent.trim() === r); if (l) l.querySelector("input").click(); }, rotulo);
    await calmo(page);
  };
  const grafico = (page) => page.evaluate(() => {
    const c = document.querySelector("#financeiroRaiz section.graf");
    if (!c) return null;
    const svg = c.querySelector("svg");
    return {
      titulo: (c.querySelector(".graf-cab h2") || {}).textContent || "", intervalo: (c.querySelector(".graf-cab span") || {}).textContent || "",
      rotulo: svg ? svg.getAttribute("aria-label") : null,
      barras: svg ? svg.querySelectorAll("path.barra").length : 0, linhas: svg ? svg.querySelectorAll("polyline.linha").length : 0, faixas: svg ? svg.querySelectorAll("path.faixa").length : 0,
      meses: svg ? [...svg.querySelectorAll("text.mes")].map((t) => t.textContent) : [], grade: svg ? [...svg.querySelectorAll("text.marca")].map((t) => t.textContent) : [],
      legenda: [...c.querySelectorAll(".legenda li")].map((l) => l.textContent.replace(/\s+/g, " ").trim()),
      botoes: [...c.querySelectorAll("button")].filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()),
      tabela: c.querySelector("table") ? [...c.querySelectorAll("tr")].map((tr) => [...tr.children].map((x) => x.textContent.trim()).join(" | ")) : null,
      vazio: (c.querySelector(".vazio") || {}).textContent || ""
    };
  });
  const chips = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .guardados .chip")].map((c) => (c.classList.contains("marcado") ? "*" : "") + c.querySelector(".chip-b").textContent
    + (c.querySelector(".chip-x") ? " ✕" : "")));
  const avisoTexto = (page) => page.evaluate(() => (document.querySelector("#financeiroRaiz .aviso") || {}).textContent || "");
  const tituloCelular = (page) => page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "");
  const MARCAS_GERAL = ["[x] Tesouro Geral", "[x] Presidente", "[x] Convenção", "[ ] Retido nas congregações", "[ ] Arrecadado", "[ ] Chegou à Geral"];

  // ================= a Geral (notebook): a tela como o desenho =================
  let s = await abrir("geral", "notebook");
  let pe = await irMenu(s);
  ok(!!pe && Object.keys(pe.busca).length === 0, "geral: abre a Visão geral pelo menu (sem mês na busca: o servidor dá o mês)", pe && pe.busca);
  let c = await cabecalho(s.page);
  ok(c === "Monte o seu gráfico Igreja toda · os últimos 13 meses, até outubro de 2026 · você escolhe os números Outubro de 2026 Mês Trimestre Ano",
    "geral: o título, o subtítulo, o mês e o Mês/Trimestre/Ano do alto; sem seletor", c);
  ok(JSON.stringify(await abas(s.page, "nav.abas")) === JSON.stringify(["Para onde vai o dinheiro", "Tendências", "*Meus gráficos"]), "geral: as 3 abas, Meus gráficos escolhida");
  ok(JSON.stringify(await pilulas(s.page, "Cada barra é")) === JSON.stringify(["*Mês", "Trimestre", "Ano"]), "geral: cada barra é um mês");
  ok(JSON.stringify(await marcas(s.page)) === JSON.stringify(MARCAS_GERAL), "geral: os 6 números do desenho, os 3 centros marcados", await marcas(s.page));
  ok(JSON.stringify(await pilulas(s.page, "2. O jeito")) === JSON.stringify(["*Barras", "Linhas", "Faixas"]) && JSON.stringify(await pilulas(s.page, "3. O período")) === JSON.stringify(["Mês", "*6 meses", "Ano"])
    && JSON.stringify(await pilulas(s.page, "4. Por")) === JSON.stringify(["*Igreja toda", "Área", "Congregação"]), "geral: barras, 6 meses, a Igreja toda");
  let g = await grafico(s.page);
  ok(g && g.titulo === "Tesouro Geral × Presidente × Convenção" && g.intervalo === "maio a outubro de 2026 · em reais" && g.rotulo === "Tesouro Geral × Presidente × Convenção, maio a outubro de 2026 · em reais",
    "geral: o título do gráfico e o intervalo (o rótulo acessível do desenho)", g);
  ok(g.barras === 18 && JSON.stringify(g.meses) === JSON.stringify(["mai", "jun", "jul", "ago", "set", "out/26"]) && JSON.stringify(g.grade) === JSON.stringify(["70 mil", "139 mil", "209 mil", "279 mil"]),
    "geral: 18 barras (3 em cada mês), os meses e a grade em mil do desenho", g);
  ok(JSON.stringify(g.legenda) === JSON.stringify(["Tesouro Geral R$ 278.568,00", "Presidente R$ 125.355,60", "Convenção R$ 60.356,40"]), "geral: a legenda com o valor de outubro", g.legenda);
  ok(JSON.stringify(g.botoes) === JSON.stringify(["Guardar este gráfico", "Ver como tabela"]), "geral: Guardar este gráfico e Ver como tabela", g.botoes);
  ok(JSON.stringify(await chips(s.page)) === JSON.stringify(["Os 60% da Geral", "Retido por área", "Arrecadado × chegou"]), "geral: Meus gráficos, os 3 guardados", await chips(s.page));

  // os números: até 4; o 5º fica desligado
  await marcar(s.page, "Retido nas congregações");
  ok(JSON.stringify(await marcas(s.page)) === JSON.stringify(["[x] Tesouro Geral", "[x] Presidente", "[x] Convenção", "[x] Retido nas congregações", "[ ](-) Arrecadado", "[ ](-) Chegou à Geral"]),
    "geral: com 4 marcados, os outros ficam desligados", await marcas(s.page));
  g = await grafico(s.page);
  ok(g.barras === 24 && g.titulo === "Tesouro Geral × Presidente × Convenção × Retido nas congregações" && g.legenda.length === 4, "geral: 4 números, 24 barras, 4 na legenda", g);
  await marcar(s.page, "Presidente");
  await marcar(s.page, "Retido nas congregações");
  await marcar(s.page, "Convenção");
  await marcar(s.page, "Tesouro Geral");
  ok(JSON.stringify(await marcas(s.page)) === JSON.stringify(["[x] Tesouro Geral", "[ ] Presidente", "[ ] Convenção", "[ ] Retido nas congregações", "[ ] Arrecadado", "[ ] Chegou à Geral"]),
    "geral: desmarca até sobrar um; o último não sai", await marcas(s.page));
  await marcar(s.page, "Presidente");
  await marcar(s.page, "Convenção");
  // o jeito
  await escolher(s.page, "2. O jeito", "Linhas");
  g = await grafico(s.page);
  ok(g.linhas === 3 && g.barras === 0 && g.faixas === 0, "geral: Linhas, uma linha por número", g);
  await escolher(s.page, "2. O jeito", "Faixas");
  g = await grafico(s.page);
  ok(g.faixas === 3 && g.linhas === 3 && g.barras === 0, "geral: Faixas, a área embaixo de cada linha", g);
  await escolher(s.page, "2. O jeito", "Barras");
  // o período e o agrupamento
  await escolher(s.page, "3. O período", "Ano");
  g = await grafico(s.page);
  ok(g.meses.length === 13 && g.meses[0] === "out/25" && g.meses[3] === "jan/26" && g.intervalo === "outubro de 2025 a outubro de 2026 · em reais", "geral: o ano, os 13 meses (o ano curto em out/25, jan/26 e out/26)", g);
  await escolher(s.page, "Cada barra é", "Trimestre");
  g = await grafico(s.page);
  ok(JSON.stringify(g.meses) === JSON.stringify(["4º tri/25", "1º tri/26", "2º tri", "3º tri", "4º tri/26"]) && g.barras === 15, "geral: por trimestre, 5 trimestres do calendário", g);
  await escolher(s.page, "Cada barra é", "Mês");
  await escolher(s.page, "3. O período", "6 meses");
  // por área e por congregação: um número de cada vez
  await escolher(s.page, "4. Por", "Área");
  ok(JSON.stringify(await marcas(s.page)) === JSON.stringify(["[x](o) Tesouro Geral", "[ ](o) Presidente", "[ ](o) Convenção", "[ ](o) Retido nas congregações", "[ ](o) Arrecadado", "[ ](o) Chegou à Geral"]),
    "geral: por área, fica o 1º número e a caixinha vira escolha única", await marcas(s.page));
  g = await grafico(s.page);
  ok(g.titulo === "Tesouro Geral por área" && JSON.stringify(g.legenda.map((x) => x.split(" R$")[0])) === JSON.stringify(["Área 1", "Área 2", "Área 5"]), "geral: Tesouro Geral por área (a maior primeiro)", g);
  await marcar(s.page, "Retido nas congregações");
  await escolher(s.page, "4. Por", "Congregação");
  g = await grafico(s.page);
  ok(g.titulo === "Retido nas congregações por congregação" && g.legenda.length === 4 && g.legenda[3].startsWith("As outras R$"), "geral: por congregação, as 3 maiores e \"As outras\"", g.legenda);
  await escolher(s.page, "4. Por", "Igreja toda");
  ok(JSON.stringify(await marcas(s.page)).includes("[x] Retido nas congregações"), "geral: de volta à Igreja toda, o número fica");
  // a tabela
  await clicar(s.page, "Ver como tabela");
  g = await grafico(s.page);
  ok(g.tabela && g.tabela[0] === "Mês | Retido nas congregações" && g.tabela.length === 7 && g.tabela[6] === "outubro de 2026 | R$ 41.200,00" && g.barras === 0
    && g.botoes.includes("Ver como gráfico"), "geral: Ver como tabela, o mês e o valor; o botão vira Ver como gráfico", g.tabela);
  await clicar(s.page, "Ver como gráfico");
  ok((await grafico(s.page)).barras === 6, "geral: de volta ao gráfico");
  // o mês
  let antes = pedidos(s.api, P).length;
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz .mes-botao button"); if (b) b.click(); });
  await calmo(s.page);
  const opcoesMes = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .mes-botao [role=option]")].map((o) => o.textContent.trim()));
  ok(opcoesMes.length === 24 && opcoesMes[0] === "Outubro de 2026" && opcoesMes[1] === "Setembro de 2026", "geral: o mês abre a lista, do mês de saída para trás", opcoesMes.slice(0, 3));
  await s.page.evaluate(() => { const o = [...document.querySelectorAll("#financeiroRaiz .mes-botao [role=option]")].find((x) => x.textContent.trim() === "Setembro de 2026"); if (o) o.click(); });
  pe = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok(pe && pe.busca.ate === "2026-09", "geral: escolher setembro pede ate=2026-09", pe && pe.busca);
  ok((await cabecalho(s.page)).includes("até setembro de 2026") && (await grafico(s.page)).intervalo === "abril a setembro de 2026 · em reais", "geral: o subtítulo e o intervalo andam com o mês");

  // guardar e apagar
  await clicar(s.page, "Guardar este gráfico");
  const sugestao = await s.page.evaluate(() => (document.querySelector("#financeiroRaiz #nome-grafico") || {}).value);
  ok(sugestao === "Retido nas congregações", "geral: o Guardar pede o nome e sugere o título", sugestao);
  await s.page.evaluate(() => { const i = document.querySelector("#financeiroRaiz #nome-grafico"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await s.page.type("#financeiroRaiz #nome-grafico", "Retido de setembro");
  antes = pedidos(s.api, `${P}/guardar`, "POST").length;
  await clicar(s.page, "Guardar");
  pe = await esperarPedido(s.api, `${P}/guardar`, "POST", antes);
  await calmo(s.page);
  ok(pe && pe.corpo.nome === "Retido de setembro" && JSON.stringify(pe.corpo.montagem) === JSON.stringify({ numeros: ["retido"], jeito: "barras", periodo: "6meses", por: "total" }),
    "geral: guarda o nome e a montagem (os números, o jeito, o período, por quem)", pe && pe.corpo);
  ok(JSON.stringify(await chips(s.page)) === JSON.stringify(["Os 60% da Geral", "Retido por área", "Arrecadado × chegou", "*Retido de setembro ✕"]) && (await avisoTexto(s.page)) === "\"Retido de setembro\" está em Meus gráficos.",
    "geral: o novo entra em Meus gráficos, marcado (o da tela), com o ✕; o aviso", await chips(s.page));
  await clicar(s.page, "Guardar este gráfico");
  await s.page.evaluate(() => { const i = document.querySelector("#financeiroRaiz #nome-grafico"); i.value = "Retido de setembro"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await clicar(s.page, "Guardar");
  const erro = limpo(await s.page.evaluate(() => (document.querySelector("#financeiroRaiz .nome .erro") || {}).textContent || ""));
  ok(erro === "Você já tem um gráfico chamado \"Retido de setembro\". Dê outro nome.", "geral: o nome repetido, a mensagem do servidor na linha do nome", erro);
  await clicar(s.page, "Cancelar");
  antes = pedidos(s.api, `${P}/apagar`, "POST").length;
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz .chip-x"); if (b) b.click(); });
  pe = await esperarPedido(s.api, `${P}/apagar`, "POST", antes);
  await calmo(s.page);
  ok(pe && pe.corpo.id === 4 && JSON.stringify(await chips(s.page)) === JSON.stringify(["Os 60% da Geral", "Retido por área", "Arrecadado × chegou"]) && (await avisoTexto(s.page)) === "O gráfico saiu de Meus gráficos.",
    "geral: o ✕ apaga o da tela", pe && pe.corpo);
  await clicar(s.page, "Retido por área");
  ok(JSON.stringify(await pilulas(s.page, "4. Por")) === JSON.stringify(["Igreja toda", "*Área", "Congregação"]) && JSON.stringify(await pilulas(s.page, "3. O período")) === JSON.stringify(["Mês", "6 meses", "*Ano"])
    && JSON.stringify(await chips(s.page)) === JSON.stringify(["Os 60% da Geral", "*Retido por área ✕", "Arrecadado × chegou"]) && (await grafico(s.page)).titulo === "Retido nas congregações por área",
    "geral: um toque no guardado monta de novo (por área, o ano)", await chips(s.page));
  // as outras abas
  await clicar(s.page, "Tendências");
  ok((await textoTela(s.page)).includes("Esta parte da visão geral ainda vai ser construída") && !(await grafico(s.page)), "geral: Tendências, em construção");
  await clicar(s.page, "Meus gráficos");
  ok(!!(await grafico(s.page)), "geral: de volta a Meus gráficos");
  await fechar(s, "geral");

  // ================= o Conselho Fiscal: a Igreja toda =================
  s = await abrir("conselho", "notebook");
  pe = await irMenu(s);
  c = await cabecalho(s.page);
  ok(!!pe && c.startsWith("Monte o seu gráfico Igreja toda ·") && JSON.stringify(await marcas(s.page)) === JSON.stringify(MARCAS_GERAL), "conselho: vê a Igreja toda, com os 3 centros", c);
  await fechar(s, "conselho");

  // ================= a área (notebook) =================
  s = await abrir("area", "notebook");
  pe = await irMenu(s);
  c = await cabecalho(s.page);
  ok(c.startsWith("Monte o seu gráfico Área 2 · os últimos 13 meses, até outubro de 2026 · você escolhe os números Outubro de 2026 Mês Trimestre Ano") && c.includes("Vendo") && c.includes("As 12 da área")
    && c.includes("Trocar"), "área: o subtítulo da Área 2 e o \"Vendo As 12 da área Trocar\"", c);
  ok(JSON.stringify(await marcas(s.page)) === JSON.stringify(["[x] Arrecadado", "[x] Chegou à Geral", "[ ] Retido nas congregações", "[x] Despesas congregacionais", "[ ] Dízimos", "[ ] Ofertas"])
    && JSON.stringify(await pilulas(s.page, "4. Por")) === JSON.stringify(["*Área 2", "Congregação"]), "área: os números da área (o desenho) e o \"Por\" com o nome dela", await marcas(s.page));
  g = await grafico(s.page);
  ok(g.titulo === "Arrecadado × Chegou à Geral × Despesas congregacionais" && JSON.stringify(g.legenda) === JSON.stringify(["Arrecadado R$ 168.900,00", "Chegou à Geral R$ 162.000,00", "Despesas congregacionais R$ 9.400,00"])
    && JSON.stringify(g.grade) === JSON.stringify(["42 mil", "84 mil", "127 mil", "169 mil"]), "área: o gráfico, a legenda e a grade do desenho", g);
  ok(JSON.stringify(await chips(s.page)) === JSON.stringify(["Retido por congregação", "Despesas da área"]), "área: os guardados dela", await chips(s.page));
  await fechar(s, "área");

  // ================= a congregação (notebook) =================
  s = await abrir("local", "notebook");
  pe = await irMenu(s);
  c = await cabecalho(s.page);
  ok(c.startsWith("Monte o seu gráfico Vila Nova · os últimos 13 meses, até outubro de 2026 · você escolhe os números") && c.includes("A sua congregação") && c.includes("Vila Nova") && !c.includes("Trocar"),
    "local: o subtítulo e o cadeado \"A sua congregação\"", c);
  ok(JSON.stringify(await marcas(s.page)) === JSON.stringify(["[x] Arrecadado", "[x] Entregue à Geral", "[ ] Retido na congregação", "[x] Despesas congregacionais", "[ ] Dízimos", "[ ] Ofertas"])
    && (await pilulas(s.page, "4. Por")) === null, "local: \"Entregue à Geral\", \"Retido na congregação\" e sem o \"4. Por\"", await marcas(s.page));
  g = await grafico(s.page);
  ok(JSON.stringify(g.legenda) === JSON.stringify(["Arrecadado R$ 17.780,00", "Entregue à Geral R$ 15.780,00", "Despesas congregacionais R$ 1.250,00"]) && JSON.stringify(g.grade) === JSON.stringify(["4 mil", "9 mil", "13 mil", "18 mil"]),
    "local: a legenda e a grade do desenho (18 mil)", g);
  await fechar(s, "local");

  // ================= a congregação no celular =================
  s = await abrir("local", "celular");
  pe = await irMenu(s);
  ok(!!pe && (await tituloCelular(s.page)).trim() === "Meus gráficos", "local celular: o título da barra do alto é \"Meus gráficos\"", await tituloCelular(s.page));
  ok(JSON.stringify(await abas(s.page, "nav.abas-cel")) === JSON.stringify(["Para onde vai o dinheiro", "Tendências", "*Meus gráficos"]), "local celular: as abas em pílulas");
  let t = await textoTela(s.page);
  ok(t.includes("Outubro você escolhe os números") && !(await s.page.$("#financeiroRaiz .cab-pag")), "local celular: o mês curto (Outubro) e \"você escolhe os números\"", t.slice(0, 200));
  g = await grafico(s.page);
  ok(g.titulo === "Arrecadado × Entregue à Geral × Despesas congregacionais" && g.intervalo === "" && g.botoes.length === 0 && g.barras === 18, "local celular: o gráfico sem o intervalo e sem os botões (o desenho)", g);
  ok(JSON.stringify(await chips(s.page)) === JSON.stringify(["O meu mês", "Retido × entregue"]), "local celular: os guardados");
  // o Mês/Trimestre/Ano do alto do notebook (a regra dele de 11/12: toda função do notebook vai ao celular)
  ok(JSON.stringify(await pilulas(s.page, "Cada barra é")) === JSON.stringify(["*Mês", "Trimestre", "Ano"]), "local celular: cada barra é um mês (o Mês/Trimestre/Ano do notebook)",
    await pilulas(s.page, "Cada barra é"));
  await escolher(s.page, "Cada barra é", "Trimestre");
  g = await grafico(s.page);
  ok(g.meses.length === 3 && g.barras === 9 && JSON.stringify(await pilulas(s.page, "Cada barra é")) === JSON.stringify(["Mês", "*Trimestre", "Ano"]),
    "local celular: por trimestre, os 3 trimestres dos 6 meses (maio a outubro)", g);
  await escolher(s.page, "Cada barra é", "Mês");
  ok((await grafico(s.page)).barras === 18, "local celular: de volta ao mês");
  ok(await clicar(s.page, "Mudar os números e o jeito"), "local celular: o botão \"Mudar os números e o jeito\"");
  ok((await tituloCelular(s.page)).trim() === "Mudar os números e o jeito" && (await marcas(s.page)).length === 6 && !(await grafico(s.page)), "local celular: o quadro de montar cobre a tela", await tituloCelular(s.page));
  await marcar(s.page, "Dízimos");
  await clicar(s.page, "Guardar este gráfico");
  await s.page.evaluate(() => { const i = document.querySelector("#financeiroRaiz #nome-grafico"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await s.page.type("#financeiroRaiz #nome-grafico", "Com os dízimos");
  await clicar(s.page, "Guardar");
  ok(!!(await grafico(s.page)) && (await tituloCelular(s.page)).trim() === "Meus gráficos" && JSON.stringify(await chips(s.page)) === JSON.stringify(["O meu mês", "Retido × entregue", "*Com os dízimos ✕"]),
    "local celular: guardar fecha o quadro e o novo entra marcado", await chips(s.page));
  await clicar(s.page, "Mudar os números e o jeito");
  await clicar(s.page, "Ver o gráfico");
  ok(!!(await grafico(s.page)), "local celular: \"Ver o gráfico\" fecha o quadro");
  await fechar(s, "local celular");

  // ================= a área no celular: o "Vendo" e o Mês/Trimestre/Ano (o que o notebook tem; a regra dele de 11/12) =================
  s = await abrir("area", "celular");
  pe = await irMenu(s);
  t = await textoTela(s.page);
  ok(!!pe && t.includes("Vendo As 12 da área Trocar") && JSON.stringify(await pilulas(s.page, "Cada barra é")) === JSON.stringify(["*Mês", "Trimestre", "Ano"]),
    "área celular: o \"Vendo\" e o Mês/Trimestre/Ano", t.slice(0, 300));
  g = await grafico(s.page);
  ok(g && g.legenda[0] === "Arrecadado R$ 168.900,00", "área celular: o gráfico da área toda", g && g.legenda);
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  ok(!(await grafico(s.page)) && !(await pilulas(s.page, "Cada barra é")), "área celular: o seletor cobre a tela (sem o gráfico nem as pílulas embaixo)");
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.cong")].find((x) => x.textContent.includes("Bela Vista")); if (b) b.click(); });
  await calmo(s.page);
  g = await grafico(s.page);
  t = await textoTela(s.page);
  ok(g && t.includes("Vendo Bela Vista") && g.legenda[0].startsWith("Arrecadado R$ ") && g.legenda[0] !== "Arrecadado R$ 168.900,00",
    "área celular: escolher Bela Vista mostra o gráfico dela", g && g.legenda);
  ok(await clicar(s.page, "Ver as 12 da área"), "área celular: o \"Ver as 12 da área\" volta à área toda");
  g = await grafico(s.page);
  ok(g && g.legenda[0] === "Arrecadado R$ 168.900,00" && (await textoTela(s.page)).includes("Vendo As 12 da área"), "área celular: de volta à área toda", g && g.legenda);
  await fechar(s, "área celular");

  // ================= o vazio, a falha, o limite e o texto com HTML =================
  s = await abrir("local", "notebook", { graficosVazio: true });
  await irMenu(s);
  g = await grafico(s.page);
  ok(g && g.vazio.startsWith("Nenhum valor nestes meses.") && g.barras === 0 && g.legenda.length === 0, "vazio: o aviso no lugar do gráfico, sem legenda", g);
  await fechar(s, "vazio");
  s = await abrir("geral", "notebook", { graficosFalha: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada.") && !(await grafico(s.page)), "falha: a mensagem do servidor e o tentar de novo", t.slice(0, 300));
  await fechar(s, "falha");
  s = await abrir("geral", "notebook", { graficosCheio: true });
  await irMenu(s);
  await clicar(s.page, "Guardar este gráfico");
  await clicar(s.page, "Guardar");
  const cheio = limpo(await s.page.evaluate(() => (document.querySelector("#financeiroRaiz .nome .erro") || {}).textContent || ""));
  ok(cheio === "Você já tem 8 gráficos guardados: apague um antes de guardar outro.", "cheio: o 9º, a mensagem do limite", cheio);
  await fechar(s, "cheio");
  s = await abrir("geral", "notebook", { ataque: true });
  await irMenu(s);
  await escolher(s.page, "4. Por", "Congregação");
  const ataque = await s.page.evaluate(() => ({ xss: window.__xssChamado, imgs: document.querySelectorAll("#financeiroRaiz img").length,
    chip: [...document.querySelectorAll("#financeiroRaiz .chip-b")].some((b) => b.textContent.includes("<img")) }));
  ok(ataque.xss === 0 && ataque.imgs === 0 && ataque.chip, "ataque: o nome com HTML fica texto (no guardado e na legenda)", ataque);
  await fechar(s, "ataque");
};
