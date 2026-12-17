// prova-contador.js — a prova de "Para o contador" (parte 13, issue #129; rodada 21, "r21-contador", com as respostas dele de 08/12/2026) no Edge sem
// tela, com a CSP final. Chamada pelo navegador.js (SO=contador), que passa as ferramentas. Os dados são de mentira (dados-contador.js, nos formatos
// da rota). Prova o que cada nível vê, no notebook e no celular: a Geral (o ano numa linha, os marcos, o pacote, o escritório, o ano passado, baixar
// a planilha, o resumo com as abas e "Mandar ao contador", que baixa a planilha e anota o envio); a área (o que falta de cada congregação, a linha que
// abre uma e o voltar); a congregação (o que falta dela); o Conselho Fiscal (sem o item); a falha; e que o nome com HTML fica texto.
"use strict";
const { semCortes } = require("./cortes.js");

module.exports = async function provarContador(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/contador";
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const limpo = (x) => (x || "").replace(/\s+/g, " ").trim();
  const quieto = async (page) => { await calmo(page); await espera(150); await calmo(page); };
  async function abrirGrupo(s) {
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Relatórios"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
  }
  const itensDoGrupo = (s) => s.page.evaluate(() => {
    const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Relatórios"));
    const lista = g && g.parentElement ? g.parentElement.querySelectorAll("a, button:not(.cab)") : [];
    return [...lista].map((x) => x.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
  });
  async function irMenu(s) {
    await abrirGrupo(s);
    const antes = pedidos(s.api, P).length;
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Para o contador"); if (b) b.click(); });
    await calmo(s.page);
    const r = await esperarPedido(s.api, P, "GET", antes);
    await quieto(s.page);
    return r;
  }
  const clicarComeco = (page, comeco, sel = "button") => page.evaluate((x, sel) => {
    const b = [...document.querySelectorAll(`#financeiroRaiz ${sel}`)].find((e) => limpar(e.textContent).startsWith(x) && e.offsetParent !== null);
    function limpar(t) { return t.replace(/\s+/g, " ").trim(); }
    if (b) b.click();
    return !!b;
  }, comeco, sel).then(async (r) => { await quieto(page); return r; });
  const cab = (page) => page.evaluate(() => (document.querySelector("#financeiroRaiz .cab-pag") || {}).innerText || "").then(limpo);
  const linhas = (page, sel) => page.$$eval(`#financeiroRaiz ${sel}`, (L) => L.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  const tituloCelular = (page) => page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "").then(limpo);
  const desligado = (page, comeco) => page.evaluate((x) => {
    const b = [...document.querySelectorAll("#financeiroRaiz button")].find((e) => e.textContent.replace(/\s+/g, " ").trim().startsWith(x));
    return b ? b.disabled : null;
  }, comeco);
  // o SheetJS de verdade monta a planilha; só o "salvar" é trocado, para a prova ler as abas
  const prepararPlanilha = (page) => page.evaluate(() => {
    window.__planilhas = [];
    if (!window.XLSX) return;
    window.XLSX.writeFile = (wb, nome) => {
      const abas = wb.SheetNames.map((n) => ({ nome: n, linhas: window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" }), z: Object.values(wb.Sheets[n]).filter((c) => c && c.t === "n").map((c) => c.z) }));
      window.__planilhas.push({ nome, abas });
    };
  });
  const planilhas = (page) => page.evaluate(() => window.__planilhas || []);

  const PACOTE_NB = ["Livro diário pronto até outubro", "Livro razão pronto até outubro", "Balancetes pronto até outubro", "Base das demonstrações sai depois de dezembro",
    "Extratos conciliados ainda não no sistema", "Comprovantes ainda não no sistema", "Patrimônio ainda não no sistema"];

  // ===== a Tesouraria Geral (notebook): o ano numa linha =====
  let s = await abrir("geral", "notebook");
  await abrirGrupo(s);
  const grupo = await itensDoGrupo(s);
  ok(grupo[grupo.length - 1] === "Para o contador", "geral: \"Para o contador\" é o último item de Relatórios (o desenho)", grupo);
  let ped = await irMenu(s);
  ok(ped && Object.keys(ped.busca).length === 0, "geral: abre sem pedir ano nem congregação", ped && ped.busca);
  ok(await cab(s.page) === "O que o contador precisa o ano de 2027 · 10 de 12 meses fechados pelo Conselho Fiscal Ano de 2027 Baixar o que já está pronto",
    "geral: o título, a linha de baixo, o ano e o baixar (o desenho)", await cab(s.page));
  const meses = await s.page.$$eval("#financeiroRaiz .meses .mes", (L) => L.map((x) => `${[...x.querySelector(".barra").classList].filter((k) => k !== "barra" && !k.startsWith("svelte-")).join(" ")}:${x.getAttribute("aria-label")}`));
  ok(meses.length === 12 && meses.slice(0, 10).every((x) => x.startsWith("fechado:")) && meses[10] === "agora:novembro: o próximo a fechar" && meses[11] === "depois:dezembro: ainda não começou"
    && meses[0] === "fechado:janeiro: fechado pelo Conselho Fiscal", "geral: os 12 meses (10 fechados, novembro o próximo, dezembro depois), cada um com o que se lê", meses);
  let t = await textoTela(s.page);
  ok(t.includes("O ano de 2027 e a entrega o verde é o mês fechado pelo Conselho Fiscal jan fev mar abr mai jun jul ago set out nov dez"), "geral: o cartão do ano e os meses", t.slice(0, 400));
  ok(JSON.stringify(await linhas(s.page, ".marco")) === JSON.stringify(["janeiro de 2028 A Igreja manda o pacote depois que o Conselho Fiscal fechar dezembro",
    "até 30/06/2028 O contador envia a ECD obrigatória: receitas acima de R$ 4,8 milhões", "até 31/07/2028 O contador envia a ECF toda igreja entrega, mesmo imune"]),
  "geral: os 3 marcos com os prazos de 2028", await linhas(s.page, ".marco"));
  ok(JSON.stringify(await linhas(s.page, ".lista-pac .item")) === JSON.stringify(PACOTE_NB) && t.includes("O pacote de 2027 3 de 7 em dia até outubro"),
    "geral: o pacote do ano (os 3 livros prontos, a base depois de dezembro, o resto ainda não no sistema)", await linhas(s.page, ".lista-pac .item"));
  ok(limpo((await linhas(s.page, "button.escritorio"))[0]) === "Escritório Contábil Boa Fé · Ricardo Lemos contador anual · recebe o pacote quando a Igreja manda e envia à Receita Atualizado todo mês",
    "geral: o escritório (o desenho)", await linhas(s.page, "button.escritorio"));
  ok(JSON.stringify(await linhas(s.page, ".lin-passado")) === JSON.stringify(["Pacote mandado ao contador fora do sistema", "ECD enviada pelo contador 26/06/2027",
    "ECF enviada pelo contador 29/07/2027", "Demonstrações de 2026 Anotar ›"]), "geral: o ano passado (2026)", await linhas(s.page, ".lin-passado"));
  ok(t.includes("Mandar o pacote (até outubro) abre o resumo para conferir antes de mandar"), "geral: o botão de mandar e a nota");
  // baixar o que já está pronto: a planilha, sem anotar nada
  await prepararPlanilha(s.page);
  let antes = pedidos(s.api, `${P}/pacote`).length;
  await clicarComeco(s.page, "Baixar o que já está pronto");
  ped = await esperarPedido(s.api, `${P}/pacote`, "GET", antes);
  await quieto(s.page);
  let pl = await planilhas(s.page);
  ok(ped && ped.busca.ano === "2027" && pl.length === 1 && pl[0].nome === "pacote-do-contador-2027-ate-outubro.xlsx"
    && pl[0].abas.map((a) => a.nome).join("|") === "O pacote|Resultado do período|Livro diário|Livro razão|Balancetes", "geral: baixar monta a planilha com as 5 abas", pl.map((x) => x.nome));
  const diario = pl[0] && pl[0].abas[2].linhas;
  ok(diario && JSON.stringify(diario[1]) === JSON.stringify(["11/01/2027", "Repasse", "Repasse nº 1 de Vila Nova (01/01 a 10/01), recibo 0512", "Vila Nova", 5840, 0, 0])
    && pl[0].abas[2].z.every((z) => z === "#,##0.00"), "geral: o diário com o dinheiro em número (2 casas) e a data dd/mm/aaaa", diario && diario.slice(0, 2));
  ok(pedidos(s.api, `${P}/mandar`, "POST").length === 0 && (await textoTela(s.page)).includes("A planilha do que já está pronto foi baixada. Ela não conta como mandada ao contador."),
    "geral: baixar não anota o envio (e avisa)");
  // o escritório: trocar
  await clicarComeco(s.page, "Escritório Contábil Boa Fé", "button.escritorio");
  ok(await s.page.$("#financeiroRaiz form.form-esc") !== null, "geral: o escritório abre para trocar");
  await s.page.evaluate(() => {
    const [esc, cont] = document.querySelectorAll("#financeiroRaiz form.form-esc input");
    const pôr = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    pôr(esc, "Contabilidade Nova Aliança"); pôr(cont, "");
  });
  antes = pedidos(s.api, `${P}/escritorio`, "POST").length;
  await clicarComeco(s.page, "Guardar", "form.form-esc button");
  ped = await esperarPedido(s.api, `${P}/escritorio`, "POST", antes);
  await quieto(s.page);
  ok(ped && ped.corpo.escritorio === "Contabilidade Nova Aliança" && ped.corpo.contador === "" && limpo((await linhas(s.page, "button.escritorio"))[0]).startsWith("Contabilidade Nova Aliança contador anual"),
    "geral: trocar o escritório guarda e mostra o novo", ped && ped.corpo);
  // anotar as demonstrações do ano passado
  await clicarComeco(s.page, "Anotar ›", ".lin-passado button");
  await s.page.evaluate(() => { const i = document.querySelector("#financeiroRaiz form.anotar input"); i.value = "2027-04-10"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  antes = pedidos(s.api, `${P}/anotar`, "POST").length;
  await clicarComeco(s.page, "Anotar", "form.anotar button[type=submit]");
  ped = await esperarPedido(s.api, `${P}/anotar`, "POST", antes);
  await quieto(s.page);
  ok(ped && JSON.stringify(ped.corpo) === JSON.stringify({ ano: 2026, item: "DEMONSTRACOES", dia: "2027-04-10" })
    && (await linhas(s.page, ".lin-passado"))[3] === "Demonstrações de 2026 aprovadas em 10/04/2027", "geral: anotar as demonstrações de 2026", ped && ped.corpo);
  // mandar: abre o resumo
  antes = pedidos(s.api, `${P}/resumo`).length;
  await clicarComeco(s.page, "Mandar o pacote (até outubro)");
  ped = await esperarPedido(s.api, `${P}/resumo`, "GET", antes);
  await quieto(s.page);
  ok(ped && ped.busca.ano === "2027" && await cab(s.page) === "Mandar o pacote ao contador confira antes de mandar · 2027 até outubro (10 de 12 meses) · Contabilidade Nova Aliança",
    "geral: o resumo abre com o título do desenho", await cab(s.page));
  ok(JSON.stringify(await s.page.$$eval("#financeiroRaiz nav.abas button", (L) => L.map((b) => (b.classList.contains("ativa") ? "*" : "") + b.textContent.trim())))
    === JSON.stringify(["Balanço patrimonial", "*Resultado do período", "Mutações do patrimônio social", "Fluxos de caixa", "Notas"]), "geral: as 5 abas, o resultado escolhido");
  t = await textoTela(s.page);
  ok(t.includes("Demonstração do resultado do período prévia · janeiro a outubro de 2027 · superávit ou déficit RECEITAS Dízimos R$ 7.964.200,00 Oferta de culto e oferta voluntária R$ 159.800,00 Departamentos e secretarias R$ 941.300,00 DESPESAS Despesas das congregações R$ 2.981.400,00 Presidente R$ 1.228.900,00 Tesouro Geral R$ 1.862.300,00 Convenção R$ 591.700,00 Departamentos e secretarias R$ 902.600,00 Superávit do período R$ 1.498.400,00"),
    "geral: a demonstração do resultado (só o que o sistema tem)", t.slice(0, 900));
  ok(JSON.stringify(await linhas(s.page, ".vai-no .item")) === JSON.stringify(PACOTE_NB) && t.includes("Vai no pacote 10 de 12 meses"), "geral: vai no pacote");
  ok(t.includes("Fica fora do pacote o que ainda não está no sistema: os gastos das congregações com os 40% delas, os extratos, os comprovantes e o patrimônio. O contador recebe essa parte por fora.")
    && t.includes("Voltar Mandar ao contador"), "geral: o aviso do que fica fora e os 2 botões");
  const trilha = await s.page.evaluate(() => [...document.querySelectorAll(".trilha-link, .trilha-atual")].map((x) => x.textContent.trim()));
  ok(JSON.stringify(trilha) === JSON.stringify(["Finanças", "Para o contador"]), "geral: o caminho do alto não muda com o resumo (o desenho)", trilha);
  await clicarComeco(s.page, "Fluxos de caixa", "nav.abas button");
  ok((await textoTela(s.page)).includes("Fluxos de caixa: ainda não no sistema. O contador monta as demonstrações com o pacote, no formato da norma das entidades sem fins lucrativos (ITG 2002)."),
    "geral: as outras abas dizem que ainda não estão no sistema");
  await clicarComeco(s.page, "Resultado do período", "nav.abas button");
  // mandar ao contador: baixa a planilha e anota o envio
  await prepararPlanilha(s.page);
  antes = pedidos(s.api, `${P}/mandar`, "POST").length;
  await clicarComeco(s.page, "Mandar ao contador");
  ped = await esperarPedido(s.api, `${P}/mandar`, "POST", antes);
  await quieto(s.page);
  pl = await planilhas(s.page);
  t = await textoTela(s.page);
  ok(ped && JSON.stringify(ped.corpo) === JSON.stringify({ ano: 2027 }) && pl.length === 1, "geral: mandar baixa a planilha e anota o envio do ano", ped && ped.corpo);
  ok(t.includes("Pacote mandado em 24/11/2027 por João da Silva, até outubro. A planilha foi baixada: mande-a ao escritório.") && (await cab(s.page)).startsWith("O que o contador precisa")
    && (await linhas(s.page, ".marco"))[0] === "janeiro de 2028 A Igreja manda o pacote mandado em 24/11/2027 por João da Silva, até outubro", "geral: volta ao ano com \"mandado em dd/mm por fulano\"",
  await linhas(s.page, ".marco"));
  // o voltar do resumo
  await clicarComeco(s.page, "Mandar o pacote (até outubro)");
  await clicarComeco(s.page, "Voltar");
  ok((await cab(s.page)).startsWith("O que o contador precisa") && pedidos(s.api, `${P}/mandar`, "POST").length === 1, "geral: o Voltar do resumo volta ao ano sem mandar");
  await fechar(s, "geral notebook");

  // ===== a Geral: o escritório com HTML fica texto; sem escritório; a falha ao anotar o envio =====
  s = await abrir("geral", "notebook", { ataque: true, mandarFalha: true });
  await irMenu(s);
  ok(limpo((await linhas(s.page, "button.escritorio"))[0]).startsWith("Escritório <img src=x onerror=\"__xss(1)\"> · Ricardo Lemos"), "geral: o nome do escritório com HTML fica texto");
  await prepararPlanilha(s.page);
  await clicarComeco(s.page, "Mandar o pacote (até outubro)");
  await clicarComeco(s.page, "Mandar ao contador");
  t = await textoTela(s.page);
  ok(t.includes("A planilha foi baixada, mas não deu para anotar o envio: Falha simulada ao anotar.") && (await cab(s.page)).startsWith("Mandar o pacote ao contador"),
    "geral: a falha ao anotar o envio avisa e fica no resumo");
  await fechar(s, "geral (o nome com HTML fica texto; a falha ao anotar)");
  s = await abrir("geral", "notebook", { semEscritorio: true, contadorSemMes: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(limpo((await linhas(s.page, "button.escritorio"))[0]) === "Cadastre o escritório de contabilidade quem recebe o pacote e envia à Receita Cadastrar", "geral: sem escritório, o convite para cadastrar");
  ok(await desligado(s.page, "Mandar o pacote") === true && await desligado(s.page, "Baixar o que já está pronto") === true
    && t.includes("Mandar o pacote abre quando o Conselho Fiscal fechar janeiro") && t.includes("O pacote de 2027 nenhum mês fechado ainda"),
  "geral: sem mês fechado, mandar e baixar ficam desligados", t.slice(0, 600));
  await fechar(s, "geral sem escritório e sem mês fechado");

  // ===== a Geral (celular): o ano e o resumo; o que o notebook tem (a regra dele de 11/12: o ano, baixar, o escritório e o ano passado) =====
  s = await abrir("geral", "celular");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.trim().startsWith("Ano de 2027 O ano de 2027 e a entrega jan fev mar abr mai jun jul ago set out nov dez janeiro de 2028 A Igreja manda o pacote até 30/06/2028 O contador envia a ECD até 31/07/2028 O contador envia a ECF O pacote de 2027 Livro diário 10 de 12"),
    "geral celular: o ano e os marcos sem a linha de baixo, o pacote com \"10 de 12\"", t.slice(0, 300));
  ok(t.includes("Mandar o pacote (até outubro) abre o resumo para conferir antes de mandar Baixar o que já está pronto Escritório Contábil Boa Fé · Ricardo Lemos")
    && t.trim().endsWith("O ano passado (2026) Pacote mandado ao contador fora do sistema ECD enviada pelo contador 26/06/2027 ECF enviada pelo contador 29/07/2027 Demonstrações de 2026 Anotar ›"),
  "geral celular: o botão grande e a nota, o baixar, o escritório e o ano passado (o que o notebook tem)", t.slice(-400));
  ok(await tituloCelular(s.page) === "Para o contador", "geral celular: o título da barra", await tituloCelular(s.page));
  await clicarComeco(s.page, "Mandar o pacote (até outubro)");
  t = await textoTela(s.page);
  ok(t.trim().startsWith("Balanço patrimonial Resultado do período Mutações do patrimônio social Fluxos de caixa Notas Resultado: jan a out de 2027 RECEITAS Dízimos R$ 7.964.200,00")
    && t.includes("Superávit do período R$ 1.498.400,00") && t.trim().endsWith("Voltar Mandar ao contador"), "geral celular: o resumo (as abas em pílulas, o resultado, o aviso e os botões)", t.slice(0, 300));
  await clicarComeco(s.page, "Voltar");
  await prepararPlanilha(s.page);
  antes = pedidos(s.api, `${P}/pacote`).length;
  await clicarComeco(s.page, "Baixar o que já está pronto");
  ped = await esperarPedido(s.api, `${P}/pacote`, "GET", antes);
  await quieto(s.page);
  pl = await planilhas(s.page);
  ok(ped && ped.busca.ano === "2027" && pl.length === 1 && pl[0].nome === "pacote-do-contador-2027-ate-outubro.xlsx" && pedidos(s.api, `${P}/mandar`, "POST").length === 0,
    "geral celular: baixar o que já está pronto monta a planilha, sem anotar o envio", pl.map((x) => x.nome));
  await clicarComeco(s.page, "Escritório Contábil Boa Fé", "button.escritorio");
  ok(await s.page.$("#financeiroRaiz form.form-esc") !== null, "geral celular: o escritório abre para trocar");
  await clicarComeco(s.page, "Cancelar", "form.form-esc button");
  await clicarComeco(s.page, "Anotar ›", ".lin-passado button");
  ok(await s.page.$("#financeiroRaiz form.anotar input[type=date]") !== null, "geral celular: anotar as demonstrações do ano passado abre o dia");
  await fechar(s, "geral celular");

  // ===== #159: janeiro reaberto e fechado de novo em 12/03/2027: a nota do resumo, a capa, o balancete de janeiro e o acerto no diário =====
  const NOTA_REFEITO = "Janeiro refeito em 12/03/2027, depois da reabertura.";
  s = await abrir("geral", "notebook", { refeito: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Mandar o pacote (até outubro) Janeiro mudou depois do envio (refeito em 12/03/2027): mande o pacote de novo."),
    "refeito geral: o pacote mandado em 10/03 mudou; a nota do botão pede para mandar de novo (o M4 do portão)", t.slice(0, 1500));
  await clicarComeco(s.page, "Mandar o pacote (até outubro)");
  await quieto(s.page);
  t = await textoTela(s.page);
  ok(t.includes(`Superávit do período R$ 1.498.400,00 ${NOTA_REFEITO}`), "refeito geral: a nota do mês refeito debaixo do resultado", t.slice(0, 1000));
  await prepararPlanilha(s.page);
  antes = pedidos(s.api, `${P}/pacote`).length;
  await clicarComeco(s.page, "Mandar ao contador");
  await esperarPedido(s.api, `${P}/pacote`, "GET", antes);
  await quieto(s.page);
  pl = await planilhas(s.page);
  const abaDe = (nome) => ((pl[0] && pl[0].abas.find((a) => a.nome === nome)) || { linhas: [] }).linhas;
  const capaRefeito = abaDe("O pacote").find((l) => l[0] === "Refeitos na reabertura");
  ok(capaRefeito && capaRefeito[1] === "janeiro (refeito em 12/03/2027, depois da reabertura)", "refeito geral: a capa do pacote diz o mês refeito", capaRefeito);
  ok((abaDe("Balancetes")[0] || [])[0] === "Balancete de janeiro de 2027 · Refeito em 12/03/2027, depois da reabertura", "refeito geral: o balancete de janeiro com a marca", abaDe("Balancetes")[0]);
  const linhaAcerto = abaDe("Livro diário").find((l) => l[1] === "Acerto da reabertura");
  ok(linhaAcerto && linhaAcerto[0] === "12/03/2027" && linhaAcerto[2] === "Acerto da reabertura: o relatório de janeiro de 2027 de Vila Nova refeito pelas folhas" && linhaAcerto[4] === -60,
    "refeito geral: o acerto no livro diário, no dia do novo fechamento", linhaAcerto);
  await fechar(s, "refeito geral notebook");
  s = await abrir("geral", "celular", { refeito: true });
  await irMenu(s);
  ok((await textoTela(s.page)).includes("Janeiro mudou depois do envio (refeito em 12/03/2027): mande o pacote de novo."), "refeito geral celular: a nota de mandar de novo");
  await clicarComeco(s.page, "Mandar o pacote (até outubro)");
  t = await textoTela(s.page);
  ok(t.includes(`Superávit do período R$ 1.498.400,00 ${NOTA_REFEITO}`), "refeito geral celular: a nota debaixo do resultado", t.slice(0, 900));
  await semCortes(ok, s.page, "refeito geral celular: o resumo");
  await fechar(s, "refeito geral celular");

  // ===== a área (notebook): o que falta de cada congregação =====
  s = await abrir("area", "notebook");
  await abrirGrupo(s);
  ok((await itensDoGrupo(s)).includes("Para o contador"), "área: o item no menu");
  await irMenu(s);
  ok(await cab(s.page) === "O que o contador precisa Área 2 · o ano de 2027 · 10 de 12 meses fechados pelo Conselho Fiscal Ano de 2027 Vendo As 12 da Área 2 Trocar",
    "área: o título, a linha de baixo, o ano e o seletor (o desenho)", await cab(s.page));
  t = await textoTela(s.page);
  ok(t.includes("O contador é anual e quem manda o pacote é a Tesouraria Geral. A área vê o que falta de cada congregação para o ano ficar completo. 2027: o que falta na Área 2"),
    "área: o aviso e o título do cartão");
  ok(JSON.stringify(await linhas(s.page, ".faltas .falta")) === JSON.stringify(["Vila Nova o relatório de outubro sem fechar Ver ›", "Bela Vista 2 relatórios sem fechar: setembro e outubro Ver ›",
    "Monte Sião o relatório de agosto sem fechar Ver ›", "Cidade Jardim tudo pronto até outubro", "Jardim das Oliveiras tudo pronto até outubro", "Betel tudo pronto até outubro"]),
  "área: as 6 primeiras, as que faltam primeiro", await linhas(s.page, ".faltas .falta"));
  ok(t.includes("+ 6 congregações da Área 2") && t.includes("As notas das despesas, os extratos e os bens das congregações ainda não estão no sistema."), "área: o resto e a nota do que ainda não está no sistema");
  antes = pedidos(s.api, P).length;
  await clicarComeco(s.page, "Bela Vista", "button.falta");
  ped = await esperarPedido(s.api, P, "GET", antes);
  await quieto(s.page);
  t = await textoTela(s.page);
  ok(ped && ped.busca.congregacao === "5" && (await cab(s.page)).startsWith("O que o contador precisa Bela Vista · o ano de 2027")
    && JSON.stringify(await linhas(s.page, ".faltas .falta")) === JSON.stringify(["O relatório de setembro não fechou: vai junto com o de outubro", "O relatório de outubro o mês acabou sem o relatório fechado",
      "Os 27 repasses de 2027 aceitos pela Tesouraria Geral", "As notas das despesas, o extrato e os bens de Bela Vista ainda não no sistema"]), "área: a linha abre o que falta de Bela Vista",
  await linhas(s.page, ".faltas .falta"));
  let tr = await s.page.evaluate(() => [...document.querySelectorAll(".trilha-link, .trilha-atual")].map((x) => x.textContent.trim()));
  ok(JSON.stringify(tr) === JSON.stringify(["Finanças", "Para o contador", "Bela Vista"]), "área: o caminho do alto com a congregação aberta", tr);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("button.trilha-link")].find((x) => x.textContent.trim() === "Para o contador"); if (b) b.click(); });
  await quieto(s.page);
  ok((await linhas(s.page, ".faltas .falta")).length === 6, "área: o voltar do alto volta para a lista");
  ok(pedidos(s.api, `${P}/resumo`).length === 0 && !(await textoTela(s.page)).includes("Mandar o pacote"), "área: sem mandar nem resumo (só a Geral)");
  await fechar(s, "área notebook");

  // ===== a área (celular) =====
  s = await abrir("area", "celular");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.trim().startsWith("Ano de 2027 Vendo As 12 da Área 2") && t.includes("2027: o que falta na Área 2 Vila Nova o relatório de outubro sem fechar Ver ›"), "área celular: o ano, o seletor, o aviso e a lista", t.slice(0, 300));
  await fechar(s, "área celular");

  // ===== a congregação (notebook e celular) =====
  s = await abrir("local", "notebook");
  await irMenu(s);
  ok(await cab(s.page) === "O que o contador precisa Vila Nova · o ano de 2027 · 10 de 12 meses fechados pelo Conselho Fiscal Ano de 2027 A sua congregação Vila Nova",
    "local: o título, a linha de baixo, o ano e a congregação com o cadeado (o desenho)", await cab(s.page));
  t = await textoTela(s.page);
  ok(t.includes("O contador é anual e quem manda o pacote é a Tesouraria Geral. Aqui está só o que falta de Vila Nova no ano. Nada precisa ser redigitado."), "local: o aviso do desenho");
  ok(JSON.stringify(await linhas(s.page, ".faltas .falta")) === JSON.stringify(["O relatório de outubro o mês acabou sem o relatório fechado", "Os 31 repasses de 2027 aceitos pela Tesouraria Geral",
    "As notas das despesas, o extrato e os bens de Vila Nova ainda não no sistema"]), "local: o que falta de Vila Nova (só o que o sistema guarda)", await linhas(s.page, ".faltas .falta"));
  ok(!t.includes("Anexar") && !t.includes("Mandar o pacote"), "local: sem anexar nem mandar");
  await fechar(s, "local notebook");
  s = await abrir("local", "celular");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.trim().startsWith("Ano de 2027 O contador é anual e quem manda o pacote é a Tesouraria Geral. Aqui está só o que falta de Vila Nova no ano. Nada precisa ser redigitado. 2027: o que falta de Vila Nova"),
    "local celular: o ano, o aviso e a lista", t.slice(0, 300));
  await fechar(s, "local celular");

  // ===== o Conselho Fiscal: sem o item; a falha =====
  s = await abrir("conselho", "notebook");
  await abrirGrupo(s);
  ok(!(await itensDoGrupo(s)).includes("Para o contador"), "conselho: sem o item (o desenho tem a Geral, a área e a congregação)");
  await fechar(s, "conselho");
  s = await abrir("geral", "notebook", { contadorFalha: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada.") && t.includes("Tentar de novo"), "geral: a falha do servidor aparece com o tentar de novo", t.slice(0, 200));
  await fechar(s, "geral com falha");
};
