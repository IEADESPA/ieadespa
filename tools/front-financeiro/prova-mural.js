// prova-mural.js — a prova da tela "Relatório do mês", aba "Folha do mural" (parte 10, issue #127; rodada 26, "r26-folha-mural", opção 1, versão
// única) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=mural), que passa as ferramentas. Os dados são de mentira (dados-mural.js,
// com a regra de verdade do servidor, api/shared/finMural.js, e o QR de verdade). Prova o que cada nível vê (a congregação, a sua, com o cadeado; a
// área e a Geral trocam pelo seletor; o Conselho Fiscal confere), no notebook (3 folhas lado a lado e o quadro de baixo; 1 ou 2 e o cartão "Antes de
// imprimir") e no celular (uma folha por vez); o papel (o alto, a lista, as tarjas, as contas, as assinaturas, o QR e o código de cada folha); a
// impressão (as folhas montadas no body só enquanto imprime); as outras abas (em construção); o vazio, a falha e que o texto com HTML fica texto.
"use strict";
const { ATAQUE } = require("./dados-mural.js");

module.exports = async function provarMural(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/mural";
  const ENDERECO = "app.ieadespa.org.br/conferir-financeiro.html";

  async function abrirGrupo(page, grupo = "Relatórios") {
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
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Relatório do mês"); if (b) b.click(); });
    await calmo(s.page);
    // o Relatório do mês abre no relatório do sistema (parte 11b): a folha do mural é a 2ª aba
    await s.page.waitForFunction(() => [...document.querySelectorAll("#financeiroRaiz nav.abas button, #financeiroRaiz nav.abas-cel button")].length > 0, { timeout: 5000 }).catch(() => {});
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz nav.abas button, #financeiroRaiz nav.abas-cel button")].find((x) => /^(Folha do mural|Mural)$/.test(x.textContent.trim())); if (b) b.click(); });
    await calmo(s.page);
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
    return r;
  }
  async function clicarTexto(page, texto) {
    const feito = await page.evaluate((x) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x && e.offsetParent !== null); if (b) b.click(); return !!b; }, texto);
    await calmo(page);
    return feito;
  }
  // as fotos do construído, com FOTOS=<pasta>
  const foto = async (page, nome) => { if (process.env.FOTOS) await page.screenshot({ path: require("path").join(process.env.FOTOS, `${nome}.png`), fullPage: true }); };
  const limpo = (x) => (x || "").replace(/\s+/g, " ").trim();
  const cabecalho = (page) => page.evaluate(() => (document.querySelector("#financeiroRaiz .cab-pag") || {}).innerText || "").then(limpo);
  const abas = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(`#financeiroRaiz ${s} button`)].map((b) => (b.classList.contains("ativa") ? "*" : "") + b.textContent.trim()), sel);
  const papeis = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz [role=document]")].map((d) => d.getAttribute("aria-label")));
  const papel = (page, n) => page.evaluate((n) => { const d = document.querySelectorAll("#financeiroRaiz [role=document]")[n]; return d ? d.innerText : ""; }, n).then(limpo);
  // as linhas da lista de um papel: "recibo texto [tarja]"
  const linhas = (page, n) => page.evaluate((n) => {
    const d = document.querySelectorAll("#financeiroRaiz [role=document]")[n];
    if (!d) return [];
    const c = [...d.querySelectorAll(".lista > span:not(.h)")];
    const r = [];
    for (let i = 0; i + 1 < c.length; i += 2) r.push(`${c[i].textContent} ${c[i + 1].textContent}${c[i + 1].classList.contains("tarja") ? " [tarja]" : ""}${c[i + 1].classList.contains("apagado") ? " [cinza]" : ""}`);
    return r;
  }, n);
  const qrs = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz [role=document] .qr svg")].map((s) => ({ rotulo: s.getAttribute("aria-label"), tam: s.getAttribute("width"), traco: (s.querySelector("path")?.getAttribute("d") || "").length })));
  const quadro = (page, sel) => page.evaluate((s) => (document.querySelector(`#financeiroRaiz ${s}`) || {}).innerText || "", sel).then(limpo);
  const botaoOuro = (page) => page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.ouro")].find((x) => x.offsetParent !== null); return b ? { texto: b.textContent.trim(), grande: b.classList.contains("grande") } : null; });
  const tituloCelular = (page) => page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "");
  // a impressora de mentira: guarda o que estava montado na hora de imprimir e avisa que a janela fechou
  const prepararImpressora = (page) => page.evaluate(() => {
    window.__impressoes = [];
    window.print = () => {
      const pags = [...document.querySelectorAll(".sv-impressao.mural .pagina")];
      window.__impressoes.push({ paginas: pags.length, classe: document.body.classList.contains("sv-imprimindo"), rotulos: pags.map((p) => p.querySelector("[role=document]")?.getAttribute("aria-label")),
        noBody: pags.length ? pags[0].closest(".sv-impressao").parentElement.parentElement === document.body : false, escala: pags.length ? getComputedStyle(pags[0].querySelector(".papel")).transform : "" });
      setTimeout(() => window.dispatchEvent(new Event("afterprint")), 20);
    };
  });
  const depoisDaImpressao = (page) => page.evaluate(() => ({ impressoes: window.__impressoes, sobrou: document.querySelectorAll(".sv-impressao").length, classe: document.body.classList.contains("sv-imprimindo") }));
  async function trocarPara(s, nome) {
    await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
    await calmo(s.page);
    const antes = pedidos(s.api, P).length;
    await s.page.keyboard.type(nome);
    await calmo(s.page);
    await s.page.keyboard.press("Enter");
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
    return r;
  }

  const NOTAS_NOV = "Contínua: 70.063 a 70.164, 50 nomes por folha, sem cortar A 70.161 e a 70.162 (dezembro): só a linha “referente ao mês posterior”, sem nome e sem valor " +
    "A 70.063 e a 70.064 têm o nome, como as outras linhas; a 70.065 tem a tarja As contas: 60% para a Geral e 40% para o centro de custo de Vila Nova; o retido não entra no relatório " +
    "Cada folha com o seu QR e o “folha 1 de 3”; assinam o Tesoureiro Geral, a tesouraria local e o dirigente referente ao mês posterior referente ao mês anterior";
  const CONTAS_NOV = "As contas de novembro Total arrecadado (dízimos e ofertas) R$ 16.520,00 (−) Despesas congregacionais R$ 1.250,00 (=) Líquido, para dividir R$ 15.270,00 " +
    "Geral (60%) R$ 9.162,00 Congregação (40%): vai para o centro de custo de Vila Nova R$ 6.108,00";
  const ASSIN_NOV = "João da Silva Tesoureiro Geral Rute Santos tesoureira · Vila Nova Pr. Daniel Matos dirigente · Vila Nova";

  // ================= a Geral (notebook): a 1ª congregação da lista ainda não fechou; troca para Vila Nova =================
  let s = await abrir("geral", "notebook");
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Relatório do mês"), "geral: o item \"Relatório do mês\" em Relatórios");
  let pe = await irMenu(s);
  ok(!!pe && Object.keys(pe.busca).length === 0, "geral: abre o mural (sem nada na busca: o servidor dá a 1ª congregação e o último mês fechado)", pe && pe.busca);
  let c = await cabecalho(s.page);
  ok(c.startsWith("Relatório do mês a folha do mural · Congregação Sede Congregação da Área 1 Congregação Sede Trocar"), "geral: sem mês fechado, o título sem mês e o seletor da Geral", c);
  ok(!(await botaoOuro(s.page)), "geral: sem mês fechado, nenhum botão de imprimir");
  let t = await textoTela(s.page);
  ok(t.includes("Congregação Sede ainda não tem mês fechado. A folha do mural sai quando a Tesouraria Geral aceitar o último repasse do mês."), "geral: o aviso do vazio", t.slice(0, 400));
  ok((await papeis(s.page)).length === 0, "geral: sem mês fechado, nenhuma folha");
  ok(JSON.stringify(await abas(s.page, "nav.abas")) === JSON.stringify(["Relatório do sistema", "*Folha do mural", "Parâmetros da congregação"]), "geral: as 3 abas, a do mural escolhida", await abas(s.page, "nav.abas"));
  pe = await trocarPara(s, "Vila Nova");
  ok(pe && pe.busca.congregacaoId === "2" && !("mes" in pe.busca), "geral: o seletor pede o mural de Vila Nova (congregacaoId=2)", pe && pe.busca);
  c = await cabecalho(s.page);
  ok(c === "Relatório do mês a folha do mural de novembro · Vila Nova Congregação da Área 2 Vila Nova Trocar Imprimir as 3 folhas", "geral: o título do desenho, o seletor e o botão \"Imprimir as 3 folhas\"", c);
  let ps = await papeis(s.page);
  ok(JSON.stringify(ps) === JSON.stringify(["Folha do mural 1 de 3", "Folha do mural 2 de 3", "Folha do mural 3 de 3"]), "geral: as 3 folhas lado a lado", ps);
  let p1 = await papel(s.page, 0);
  ok(p1.startsWith("Congregação Vila Nova · relatório de novembro de 2026 recibos 70.063 a 70.164 folha 1 de 3 Recibo Nome do dizimista (sem valor)"),
    "geral: o alto da folha 1 (a congregação, o mês, os recibos, sem o número do bloco, e o \"folha 1 de 3\")", p1.slice(0, 220));
  await foto(s.page, "322-mural-notebook");
  let l1 = await linhas(s.page, 0);
  ok(l1.length === 50 && l1[0] === "70.063 Samuel Teixeira" && l1[1] === "70.064 Rebeca Lima" && l1[2] === "70.065 referente ao mês anterior [tarja]"
    && l1[5] === "70.068 Oferta de culto (sem nome) [cinza]" && l1[11] === "70.074 folha cancelada [cinza]" && l1[49] === "70.112 folha arrancada [cinza]",
    "geral: a lista da folha 1 (50 linhas; os nomes, a tarja do mês anterior, a oferta sem nome e as folhas cancelada e arrancada)", l1.slice(0, 12));
  const l2 = await linhas(s.page, 1), l3 = await linhas(s.page, 2);
  ok(l2.length === 50 && l2[48] === "70.161 referente ao mês posterior [tarja]" && l2[49] === "70.162 referente ao mês posterior [tarja]" && l3.length === 2
    && l3[0] === "70.163 Isaque Martins" && l3[1] === "70.164 Joana Pereira", "geral: a folha 2 termina nas 2 de dezembro (a tarja) e a 3 tem as 2 últimas", { l2: l2.slice(-2), l3 });
  ok(p1.endsWith(`Folha 1 de 3 · 50 linhas, de 70.063 a 70.112. Esta folha é verdadeira? Aponte a câmera ou abra ${ENDERECO} e digite V3NB-H2NV-1. As contas e as assinaturas estão na folha 3.`),
    "geral: o pé da folha 1 (o código V3NB-H2NV-1 e onde estão as contas)", p1.slice(-260));
  let p3 = await papel(s.page, 2);
  ok(p3.includes(CONTAS_NOV), "geral: as contas de novembro na folha 3 (o que o servidor fechou)", p3);
  ok(p3.includes(ASSIN_NOV), "geral: as 3 assinaturas (o Tesoureiro Geral, a tesoureira e o Pr. dirigente)", p3);
  ok(p3.endsWith(`Folha 3 de 3, a última. Este relatório é verdadeiro? Aponte a câmera do celular para o código. Ou abra ${ENDERECO} e digite V3NB-H2NV-3.`), "geral: o pé da última folha", p3.slice(-200));
  ok(!(await papel(s.page, 0)).includes("As contas de") && !(await papel(s.page, 1)).includes("Tesoureiro Geral"), "geral: as contas e as assinaturas só na última folha");
  let q = await qrs(s.page);
  ok(q.length === 3 && q.every((x, i) => x.rotulo === `QR para conferir a folha ${i + 1}` && x.traco > 200) && q[0].tam === "30" && q[2].tam === "42", "geral: cada folha com o seu QR (o da última, maior)", q);
  q = await quadro(s.page, ".quadro-baixo");
  ok(q === NOTAS_NOV, "geral: o quadro de baixo do desenho (o que vai em cada folha e as duas tarjas)", q);
  // a impressora: as 3 folhas montadas no body, aumentadas, só enquanto imprime
  await prepararImpressora(s.page);
  ok(await clicarTexto(s.page, "Imprimir as 3 folhas"), "geral: o botão dourado imprime");
  await s.page.waitForFunction(() => (window.__impressoes || []).length > 0 && !document.querySelector(".sv-impressao"), { timeout: 5000 }).catch(() => {});
  let imp = await depoisDaImpressao(s.page);
  ok(imp.impressoes.length === 1 && imp.impressoes[0].paginas === 3 && imp.impressoes[0].classe && imp.impressoes[0].noBody
    && JSON.stringify(imp.impressoes[0].rotulos) === JSON.stringify(["Folha do mural 1 de 3", "Folha do mural 2 de 3", "Folha do mural 3 de 3"]) && imp.impressoes[0].escala === "none",
    "geral: na impressão, as 3 folhas inteiras (sem a escala da miniatura) direto no body", imp.impressoes);
  ok(imp.sobrou === 0 && !imp.classe, "geral: depois da impressão, nada sobra na página", imp);
  // a aba do relatório do sistema (parte 11b): a lista das congregações, sem as folhas nem o botão de imprimir
  ok(await clicarTexto(s.page, "Relatório do sistema"), "geral: a aba \"Relatório do sistema\"");
  t = await textoTela(s.page);
  ok(t.includes("Relatórios de janeiro de 2027 · as 45 congregações") && (await papeis(s.page)).length === 0 && !(await botaoOuro(s.page)), "geral: a aba do sistema (sem folhas nem botão)", t.slice(0, 300));
  await clicarTexto(s.page, "Folha do mural");
  ok((await papeis(s.page)).length === 3 && pedidos(s.api, P).length === 2, "geral: de volta ao mural, as folhas sem pedir de novo", pedidos(s.api, P).length);
  await fechar(s, "geral notebook");

  // ================= a congregação (notebook): a sua, com o cadeado =================
  s = await abrir("local", "notebook");
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Relatório do mês"), "local: o item \"Relatório do mês\" em Relatórios");
  pe = await irMenu(s);
  ok(!!pe && Object.keys(pe.busca).length === 0, "local: pede o mural sem escolher", pe && pe.busca);
  c = await cabecalho(s.page);
  ok(c === "Relatório do mês a folha do mural de novembro · Vila Nova A sua congregação Vila Nova Imprimir as 3 folhas", "local: o cadeado \"A sua congregação\" (o desenho)", c);
  ok((await papeis(s.page)).length === 3 && (await quadro(s.page, ".quadro-baixo")) === NOTAS_NOV, "local: as 3 folhas e o quadro de baixo");
  await fechar(s, "local notebook");

  // ================= dezembro (notebook): 2 folhas e o cartão "Antes de imprimir" =================
  s = await abrir("local", "notebook", { muralMes: "dez" });
  await irMenu(s);
  c = await cabecalho(s.page);
  ok(c === "Relatório do mês a folha do mural de dezembro · Vila Nova A sua congregação Vila Nova Imprimir as 2 folhas", "dezembro: o título e \"Imprimir as 2 folhas\"", c);
  ps = await papeis(s.page);
  ok(JSON.stringify(ps) === JSON.stringify(["Folha do mural 1 de 2", "Folha do mural 2 de 2"]) && !(await quadro(s.page, ".quadro-baixo")), "dezembro: as 2 folhas, sem o quadro de baixo", ps);
  l1 = await linhas(s.page, 0);
  ok(l1[0] === "70.161 Carlos Eduardo Souza" && l1[1] === "70.162 Lídia Martins" && l1[2] === "70.163 referente ao mês anterior [tarja]" && l1[3] === "70.164 referente ao mês anterior [tarja]"
    && l1[5] === "70.166 Oferta de culto (sem nome) [cinza]" && l1[7] === "70.168 folha arrancada [cinza]" && (await linhas(s.page, 1)).length === 14,
    "dezembro: a 70.161 e a 70.162 com o nome, a 70.163 e a 70.164 com a tarja; a folha 2 com 14 linhas", l1.slice(0, 8));
  q = await quadro(s.page, "section[aria-label=\"Antes de imprimir\"]");
  ok(q === "Antes de imprimir dezembro · 2 folhas · retrato referente ao mês posterior referente ao mês anterior Começa na 70.161, a 1ª folha marcada “mês posterior” em novembro "
    + "A 70.161 e a 70.162 têm o nome, como as outras linhas, e somam aqui A 70.163 e a 70.164 somaram em novembro: só a tarja “referente ao mês anterior” "
    + "As contas: 60% para a Geral e 40% para o centro de custo de Vila Nova; o retido não entra no relatório Cada folha tem o seu QR, o seu código e o “folha 1 de 2” "
    + "Assinam o Tesoureiro Geral, a tesouraria local e o dirigente", "dezembro: o cartão \"Antes de imprimir\" do desenho", q);
  p3 = await papel(s.page, 1);
  ok(p3.includes("As contas de dezembro Total arrecadado (dízimos e ofertas) R$ 17.340,00 (−) Despesas congregacionais R$ 1.250,00 (=) Líquido, para dividir R$ 16.090,00 Geral (60%) R$ 9.654,00 Congregação (40%): vai para o centro de custo de Vila Nova R$ 6.436,00")
    && p3.includes("Folha 2 de 2, a última.") && p3.includes("V3NB-H2DZ-2"), "dezembro: as contas na folha 2, a última", p3.slice(-500));
  await fechar(s, "dezembro notebook");

  // ================= a área (notebook): Boa Esperança, 1 folha; troca para Vila Nova =================
  s = await abrir("area", "notebook");
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Relatório do mês"), "área: o item \"Relatório do mês\" em Relatórios");
  pe = await irMenu(s);
  c = await cabecalho(s.page);
  ok(c === "Relatório do mês a folha do mural de novembro · Boa Esperança Congregação da Área 2 Boa Esperança Trocar Imprimir a folha", "área: o seletor da área e \"Imprimir a folha\"", c);
  ps = await papeis(s.page);
  ok(JSON.stringify(ps) === JSON.stringify(["Folha do mural 1 de 1"]), "área: uma folha só", ps);
  p1 = await papel(s.page, 0);
  ok(p1.startsWith("Congregação Boa Esperança · relatório de novembro de 2026 recibos 69.913 a 69.924 folha 1 de 1") && (await linhas(s.page, 0)).length === 12
    && p1.includes("As contas de novembro Total arrecadado (dízimos e ofertas) R$ 2.460,00 (−) Despesas congregacionais: nenhuma neste mês R$ 0,00 (=) Líquido, para dividir R$ 2.460,00 Geral (60%) R$ 1.476,00 Congregação (40%): vai para o centro de custo de Boa Esperança R$ 984,00")
    && p1.includes("João da Silva Tesoureiro Geral Marta Silva tesoureira · Boa Esperança Pb. Natanael Costa dirigente · Boa Esperança")
    && p1.endsWith(`Folha 1 de 1. Este relatório é verdadeiro? Aponte a câmera do celular para o código. Ou abra ${ENDERECO} e digite B5ES-H2ON-1.`),
    "área: a folha única (12 linhas, as contas sem despesas, as assinaturas com o Pb. e o pé sem \"a última\")", p1);
  q = await quadro(s.page, "section[aria-label=\"Antes de imprimir\"]");
  ok(q === "Antes de imprimir novembro · 1 folha · retrato Contínua: 69.913 a 69.924, 50 nomes por folha, sem cortar "
    + "As contas: 60% para a Geral e 40% para o centro de custo de Boa Esperança; o retido não entra no relatório Uma folha: a lista, as contas, as 3 assinaturas e o QR", "área: o cartão de uma folha (sem folha de outro mês, sem a legenda das tarjas)", q);
  pe = await trocarPara(s, "Vila Nova");
  ok(pe && pe.busca.congregacaoId === "2" && (await papeis(s.page)).length === 3, "área: troca para Vila Nova (as 3 folhas)", pe && pe.busca);
  await fechar(s, "área notebook");

  // ================= o Conselho Fiscal: confere como a Geral =================
  s = await abrir("conselho", "notebook");
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Relatório do mês"), "conselho: o item \"Relatório do mês\"");
  await irMenu(s);
  pe = await trocarPara(s, "Vila Nova");
  ok(pe && pe.busca.congregacaoId === "2" && (await papeis(s.page)).length === 3 && (await cabecalho(s.page)).includes("Imprimir as 3 folhas"), "conselho: escolhe a congregação e vê as folhas para conferir", pe && pe.busca);
  await fechar(s, "conselho notebook");

  // ================= a congregação no celular: uma folha por vez =================
  s = await abrir("local", "celular-360");
  pe = await irMenu(s);
  ok(!!pe, "local celular: abre o relatório do mês pelo menu");
  ok((await tituloCelular(s.page)).trim() === "Folha do mural", "local celular: o título da barra do alto é \"Folha do mural\"", await tituloCelular(s.page));
  ok(JSON.stringify(await abas(s.page, "nav.abas-cel")) === JSON.stringify(["Sistema", "*Mural", "Parâmetros"]), "local celular: as abas em pílulas (Sistema, Mural, Parâmetros)", await abas(s.page, "nav.abas-cel"));
  ok(!(await s.page.$("#financeiroRaiz button.troca")), "local celular: sem o seletor (a congregação vê a sua)");
  ok(JSON.stringify(await abas(s.page, ".pilulas")) === JSON.stringify(["Folha 1", "Folha 2", "Folha 3 (contas)"]), "local celular: as pílulas das folhas", await abas(s.page, ".pilulas"));
  ps = await papeis(s.page);
  ok(JSON.stringify(ps) === JSON.stringify(["Folha do mural 1 de 3"]), "local celular: uma folha por vez (a 1)", ps);
  await foto(s.page, "322-mural-celular-360");
  let b = await botaoOuro(s.page);
  ok(b && b.texto === "Imprimir as 3 folhas" && b.grande, "local celular: o botão grande \"Imprimir as 3 folhas\"", b);
  await clicarTexto(s.page, "Folha 3 (contas)");
  ps = await papeis(s.page);
  p3 = await papel(s.page, 0);
  ok(JSON.stringify(ps) === JSON.stringify(["Folha do mural 3 de 3"]) && p3.includes(CONTAS_NOV) && p3.includes(ASSIN_NOV), "local celular: \"Folha 3 (contas)\" mostra as contas e as assinaturas", ps);
  const larg = await s.page.evaluate(() => { const m = document.querySelector("#financeiroRaiz .moldura"); return m ? Math.round(m.getBoundingClientRect().width) : 0; });
  ok(larg === 318, "local celular: a folha na largura do desenho (318)", larg);
  await prepararImpressora(s.page);
  await clicarTexto(s.page, "Imprimir as 3 folhas");
  await s.page.waitForFunction(() => (window.__impressoes || []).length > 0 && !document.querySelector(".sv-impressao"), { timeout: 5000 }).catch(() => {});
  imp = await depoisDaImpressao(s.page);
  ok(imp.impressoes.length === 1 && imp.impressoes[0].paginas === 3 && imp.sobrou === 0, "local celular: imprime as 3 folhas (não só a da tela)", imp);
  await clicarTexto(s.page, "Sistema");
  ok((await textoTela(s.page)).includes("Vila Nova · janeiro de 2027") && (await tituloCelular(s.page)).trim() !== "Folha do mural", "local celular: a aba Sistema (o relatório de Vila Nova)");
  await fechar(s, "local celular");

  // ================= a área no celular: o seletor e uma folha (tudo) =================
  s = await abrir("area", "celular");
  await irMenu(s);
  ok(!!(await s.page.$("#financeiroRaiz button.troca")), "área celular: o seletor da congregação");
  ok(JSON.stringify(await abas(s.page, ".pilulas")) === JSON.stringify(["Folha 1 (tudo)"]), "área celular: uma pílula, \"Folha 1 (tudo)\"", await abas(s.page, ".pilulas"));
  b = await botaoOuro(s.page);
  ok(b && b.texto === "Imprimir a folha", "área celular: \"Imprimir a folha\"", b);
  await fechar(s, "área celular");

  // ================= o fechamento provisório: as despesas ainda fora do sistema =================
  s = await abrir("local", "notebook", { muralProvisorio: true });
  await irMenu(s);
  p3 = await papel(s.page, 2);
  ok(p3.includes("(−) Despesas congregacionais: ainda não entram no sistema R$ 0,00") && p3.includes("Total arrecadado (dízimos e ofertas) R$ 16.520,00 ")
    && p3.includes("Geral (60%) R$ 9.912,00"), "provisório: a linha das despesas diz que ainda não entram no sistema", p3.slice(-700));
  await fechar(s, "provisório");

  // ================= o mês refeito na reabertura (o I2 do portão da #159): as contas refeitas, com a marca do relatório =================
  s = await abrir("local", "notebook", { muralRefeito: true });
  await irMenu(s);
  p3 = await papel(s.page, 2);
  ok(p3.includes("As contas de novembro Refeito em 12/12/2026, depois da reabertura Total arrecadado (dízimos e ofertas) R$ 16.420,00 ")
    && p3.includes("Geral (60%) R$ 9.102,00") && !(await papel(s.page, 0)).includes("Refeito em"), "refeito: a marca nas contas da última folha, com os números refeitos", p3.slice(-700));
  await foto(s.page, "construido-159-mural-refeito");
  await fechar(s, "refeito");

  // ================= o vazio, a falha e o texto com HTML =================
  s = await abrir("local", "notebook", { muralVazio: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Vila Nova ainda não tem mês fechado. A folha do mural sai quando a Tesouraria Geral aceitar o último repasse do mês.") && (await papeis(s.page)).length === 0 && !(await botaoOuro(s.page))
    && (await cabecalho(s.page)) === "Relatório do mês a folha do mural · Vila Nova A sua congregação Vila Nova", "vazio: o aviso, sem folhas nem botão", t.slice(0, 300));
  await fechar(s, "vazio");

  s = await abrir("local", "notebook", { muralFalha: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada.") && t.includes("Tentar de novo") && (await papeis(s.page)).length === 0 && !(await botaoOuro(s.page)), "falha: a mensagem do servidor e o \"Tentar de novo\"", t.slice(0, 300));
  const antes = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Tentar de novo");
  ok(!!(await esperarPedido(s.api, P, "GET", antes)), "falha: o \"Tentar de novo\" pede de novo");
  // a falha mostra um aviso no canto; ele não é erro de script
  s.erros.splice(0);
  await fechar(s, "falha");

  s = await abrir("local", "notebook", { ataque: true });
  await irMenu(s);
  l1 = await linhas(s.page, 0);
  ok(l1[3] === `70.066 ${ATAQUE}`, "ataque: o nome com HTML aparece como texto", l1[3]);
  await fechar(s, "ataque");
};
