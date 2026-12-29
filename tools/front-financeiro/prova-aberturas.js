// prova-aberturas.js — a prova dos saldos de abertura (parte 7: r27-saldos-abertura op. 1) no Edge sem tela, com a CSP final. Chamada pelo
// navegador.js (SO=aberturas), que passa as ferramentas. Os dados são de mentira (dados-aberturas.js, a regra de verdade do servidor).
// Prova o que cada nível vê (a Tesouraria Geral lança e estorna, o Conselho Fiscal só vê, a área acompanha), no notebook e no celular, o que a tela manda
// ao servidor (o corpo do lançamento com o comprovante; o estorno com o motivo), as recusas na tela, o menu do Conselho Fiscal e que o nome com HTML fica texto.
// Issue #86: os departamentos e as secretarias (a 3ª lista). Issue #313 (29/12/2026): um por vez, pelo mesmo formulário e com o comprovante de cada um;
// o saldo vale na hora, sem o voto do Conselho Fiscal, e o valor errado se estorna.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { AGORA_ABERTURAS } = require("./dados-aberturas.js");
const { semCortes } = require("./cortes.js");

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

module.exports = async function provarAberturas(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/centros-custo";
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "prova-aberturas-"));
  const FOTO = path.join(pasta, "planilha-2026-vila-nova.png");
  fs.writeFileSync(FOTO, Buffer.from(PNG, "base64"));

  async function abrirGrupo(page, grupo = "Contas e bancos") {
    await page.evaluate((g) => {
      const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g));
      if (b && b.getAttribute("aria-expanded") === "false") b.click();
    }, grupo);
    await calmo(page);
  }
  async function irMenu(s) {
    const antes = pedidos(s.api, P).length;
    await abrirGrupo(s.page);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Saldos de abertura"); if (b) b.click(); });
    await calmo(s.page);
    await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
  }
  const temItem = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("button, a")].some((x) => x.textContent.replace(/\s+/g, " ").trim() === r), rotulo);
  const gruposDoMenu = (page) => page.evaluate(() => [...document.querySelectorAll("button.cab[aria-expanded]")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  async function clicarTexto(page, texto) {
    const feito = await page.evaluate((x) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x && e.offsetParent !== null); if (b) b.click(); return !!b; }, texto);
    await calmo(page);
    return feito;
  }
  async function escolherCentro(page, rotulo) {
    const el = await page.$("#financeiroRaiz select");
    const v = await el.evaluate((s, t) => { const o = [...s.options].find((x) => x.textContent.trim() === t); return o ? o.value : null; }, rotulo);
    await el.select(v);
    await calmo(page);
  }
  async function digitarValor(page, texto) {
    const el = await page.$('#financeiroRaiz input[inputmode="decimal"]');
    await el.click({ clickCount: 3 });
    await page.keyboard.press("Backspace");
    await el.type(texto);
    await calmo(page);
  }
  async function anexar(page) {
    const input = await page.$('#financeiroRaiz input[type="file"]');
    await input.uploadFile(FOTO);
    await page.waitForFunction(() => !/lendo…/.test(document.querySelector("#financeiroRaiz label.arquivo")?.textContent || ""), { timeout: 5000 }).catch(() => {});
    await calmo(page);
  }
  const lista = (page, rotulo) => page.evaluate((r) => { const s = document.querySelector(`#financeiroRaiz section[aria-label="${r}"]`); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; }, rotulo);
  // o cartão do lado (o formulário ou o do saldo que se estorna); no celular, o do saldo tocado
  const cartao = (page) => page.evaluate(() => { const s = document.querySelector("#financeiroRaiz section.form"); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; });
  const posts = (s, acao) => pedidos(s.api, `${P}/${acao}`, "POST");
  // nada cortado nem inchado: cada etiqueta na altura dela (até 28px) e dentro do cartão; a linha de baixo do celular em até 2 linhas (ela quebra
  // em vez de cortar com reticências, #163; o estilo do botão dourado já pegou a etiqueta "ouro" e o texto dourado: 44px, a etiqueta cortada na
  // borda do cartão)
  const semCorte = (page) => page.evaluate(() => {
    const vis = (e) => e.offsetParent !== null && !e.closest(".so-leitor");
    const errado = [];
    for (const e of document.querySelectorAll("#financeiroRaiz .etiqueta")) {
      if (!vis(e)) continue;
      const r = e.getBoundingClientRect(), c = e.closest(".cartao")?.getBoundingClientRect();
      if (r.height > 28.5 || (c && r.right > c.right + 0.5)) errado.push(`${e.textContent.trim()}: ${Math.round(r.height)}px de alto, ${c ? Math.round(r.right - c.right) : 0}px fora`);
    }
    for (const e of document.querySelectorAll("#financeiroRaiz .lin-cel .s")) if (vis(e) && e.getBoundingClientRect().height > 31) errado.push(`${e.textContent.trim()}: ${Math.round(e.getBoundingClientRect().height)}px de alto`);
    return errado;
  });
  async function okSemCorte(page, onde) {
    const e = await semCorte(page);
    ok(!e.length, `${onde}: as etiquetas e as linhas sem corte nem inchaço`, e);
  }

  // ================= a Tesouraria Geral lança (notebook) =================
  let s = await abrir("geral", "notebook", { agora: AGORA_ABERTURAS.geral });
  await abrirGrupo(s.page);
  const itens = await s.page.evaluate(() => [...document.querySelectorAll("button, a")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  ok(itens.indexOf("Saldos de abertura") === itens.indexOf("Saldo das congregações") + 1, "geral: \"Saldos de abertura\" logo depois de \"Saldo das congregações\", em Contas e bancos");
  await irMenu(s);
  let t = await textoTela(s.page);
  ok(t.includes("Saldos de abertura o que cada centro de custo tinha em 31/12/2026 · vale assim que é lançado · terça, 05/01/2027, 10h00"),
    "geral: o título e a linha de baixo", t.slice(0, 220));
  ok(!/voto|confirm|confere|Conselho Fiscal/i.test(t), "geral: nada de voto nem de conferência na tela", t.slice(0, 500));
  let l = await lista(s.page, "Primeiro, os gerais");
  ok(l === "Primeiro, os gerais o Tesouro Geral e a Convenção Tesouro Geral extrato-cora-31-12-2026.pdf R$ 48.320,00 Vale Estornar lançado em 03/01 Convenção planilha-fechamento-2026-convencao.pdf − R$ 2.150,00 Vale Estornar lançado em 04/01",
    "geral: os gerais (o comprovante, o valor, a situação)", l);
  l = await lista(s.page, "As congregações");
  const NAO = (nome) => `${nome} ainda sem data — Ainda não começou`;
  ok(l === `As congregações cada uma quando começar no sistema ${NAO("Bela Vista")} ${NAO("Boa Esperança")} ${NAO("Cidade Jardim")} + 42 congregações que ainda não começaram no sistema`,
    "geral: nenhuma começou: 3 das que ainda não começaram (pelo nome) e o resto numa linha", l);
  t = await textoTela(s.page);
  ok(t.includes("Lançar um saldo de abertura Centro de custo* Escolha o centro de custo") && t.includes("O negativo aparece em vermelho, como o da Convenção.")
    && t.includes("Anexar o extrato ou a planilha (foto ou PDF)") && t.includes("Vale na hora: entra no tesouro, no extrato da congregação ou no livro do departamento ou da secretaria. Um erro se corrige com estorno, com o motivo."), "geral: o formulário vazio", t.slice(400, 1300));
  // escolher Vila Nova: o título do formulário e a linha "Lançando agora"
  await escolherCentro(s.page, "Congregação Vila Nova");
  await digitarValor(s.page, "2.450,00");
  t = await textoTela(s.page);
  l = await lista(s.page, "As congregações");
  ok(t.includes("Lançar: Vila Nova começa hoje") && l === `As congregações cada uma quando começar no sistema Vila Nova começa hoje no sistema R$ 2.450,00 Lançando agora ${NAO("Bela Vista")} ${NAO("Boa Esperança")} + 42 congregações que ainda não começaram no sistema`,
    "geral: Vila Nova escolhida: \"Lançando agora\" na lista, com o valor digitado, e mais 2 que não começaram (como o desenho)", l);
  await okSemCorte(s.page, "geral");
  await clicarTexto(s.page, "Negativo (devia)");
  ok((await lista(s.page, "As congregações")).includes("Vila Nova começa hoje no sistema − R$ 2.450,00"), "geral: o negativo aparece na linha, com o sinal");
  await clicarTexto(s.page, "Positivo (tinha)");
  // sem o comprovante: a recusa na tela, nada vai ao servidor
  await clicarTexto(s.page, "Lançar o saldo");
  t = await textoTela(s.page);
  ok(t.includes("Anexe o comprovante (o extrato ou a planilha do fechamento de 2026).") && !posts(s, "lancar").length, "geral: sem o comprovante, a recusa na tela e nada ao servidor");
  await anexar(s.page);
  ok((await textoTela(s.page)).includes("planilha-2026-vila-nova.png · anexado"), "geral: o comprovante anexado");
  const antes = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Lançar o saldo");
  const post = await esperarPedido(s.api, `${P}/lancar`, "POST", 0);
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok(post && post.corpo.centro === 12 && post.corpo.valor === "2.450,00" && post.corpo.sinal === "POSITIVO" && post.corpo.comprovante.tipo === "image/png"
    && post.corpo.comprovante.nome === "planilha-2026-vila-nova.png" && post.corpo.comprovante.base64 === PNG, "geral: lançar manda {centro, valor, sinal, comprovante: {tipo, base64, nome}}",
    post && { ...post.corpo, comprovante: { ...post.corpo.comprovante, base64: "…" } });
  l = await lista(s.page, "As congregações");
  t = await textoTela(s.page);
  ok(l.startsWith("As congregações cada uma quando começar no sistema Vila Nova planilha-2026-vila-nova.png R$ 2.450,00 Vale Estornar lançado em 05/01")
    && t.includes("Lançar um saldo de abertura Centro de custo* Escolha o centro de custo") && !t.includes("· anexado"), "geral: depois de lançar, Vila Nova já vale e o formulário fica limpo", l);
  // o comprovante abre pela linha; estornar: o cartão no lugar do formulário, com o motivo
  await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .abre")].find((x) => x.textContent.includes("convencao")).click());
  let cp = await esperarPedido(s.api, `${P}/comprovante`, "GET", 0);
  ok(cp && cp.busca.id === "2", "geral: o nome do arquivo abre o comprovante da Convenção", cp && cp.busca);
  const estornarDe = async (nome) => { await s.page.evaluate((n) => document.querySelector(`#financeiroRaiz button[aria-label="Estornar o saldo de ${n}"]`).click(), nome); await calmo(s.page); };
  await estornarDe("Convenção");
  let ca = await cartao(s.page);
  ok(ca === "Estornar: Convenção Vale Saldo em 31/12/2026 − R$ 2.150,00 lançado em 04/01 Abrir o comprovante O motivo do estorno* Estornar com o motivo Cancelar Nada se apaga: este saldo fica guardado, com o motivo, e deixa de valer. Depois, lance o saldo certo.",
    "geral: o cartão do estorno", ca);
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "313-estornar-notebook.png") });
  await clicarTexto(s.page, "Estornar com o motivo");
  ok((await cartao(s.page)).includes("Diga o motivo do estorno.") && !posts(s, "estornar-abertura").length, "geral: sem o motivo, a recusa na tela e nada ao servidor");
  await clicarTexto(s.page, "Cancelar");
  ok((await cartao(s.page)).startsWith("Lançar um saldo de abertura"), "geral: cancelar volta ao formulário");
  await estornarDe("Convenção");
  await s.page.type("#financeiroRaiz textarea", "Faltaram os centavos.");
  await okSemCorte(s.page, "geral, o estorno");
  const antesE = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Estornar com o motivo");
  const pe = await esperarPedido(s.api, `${P}/estornar-abertura`, "POST", 0);
  await esperarPedido(s.api, P, "GET", antesE);
  await calmo(s.page);
  ok(pe && JSON.stringify(pe.corpo) === JSON.stringify({ id: 2, motivo: "Faltaram os centavos." }), "geral: estornar manda {id, motivo}", pe && pe.corpo);
  l = await lista(s.page, "Primeiro, os gerais");
  ok(l.endsWith("Convenção planilha-fechamento-2026-convencao.pdf — Estornado estornado em 05/01: Faltaram os centavos.") && (await cartao(s.page)).startsWith("Lançar um saldo de abertura")
    && (await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz select option")].some((o) => o.textContent.trim() === "Convenção"))), "geral: a Convenção estornada, sem o valor, e de novo na escolha", l);
  await fechar(s, "aberturas geral (notebook)");

  // ================= a Tesouraria Geral (celular) =================
  s = await abrir("geral", "celular", { agora: AGORA_ABERTURAS.geral });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.startsWith("Primeiro, os gerais Tesouro Geral Vale · com comprovante R$ 48.320,00 Convenção Vale · com comprovante − R$ 2.150,00 As congregações"), "celular: os gerais", t.slice(0, 300));
  await okSemCorte(s.page, "geral celular");
  ok(t.endsWith("Vale assim que é lançado. Para abrir o comprovante ou estornar, toque no saldo. O negativo fica em vermelho. Lançar um saldo de abertura") && !t.includes("Centro de custo"), "celular: a ajuda e o botão, sem o formulário", t.slice(-200));
  await clicarTexto(s.page, "Lançar um saldo de abertura");
  t = await textoTela(s.page);
  const voltar = await s.page.evaluate(() => { const b = document.getElementById("btnVoltarCelular"); return b && !b.hidden; });
  ok(t.startsWith("Lançar um saldo de abertura Centro de custo*") && !t.includes("Primeiro, os gerais") && voltar, "celular: o botão abre o formulário, com o voltar na barra", t.slice(0, 200));
  await escolherCentro(s.page, "Congregação Vila Nova");
  await digitarValor(s.page, "2.450,00");
  await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Primeiro, os gerais") && !t.includes("Centro de custo"), "celular: voltar mostra as listas de novo", t.slice(0, 200));
  l = await lista(s.page, "As congregações");
  ok(l === "As congregações Vila Nova Lançando agora R$ 2.450,00 Bela Vista Ainda não começou — Boa Esperança Ainda não começou — + 42 congregações que ainda não começaram no sistema",
    "celular: a lista como o desenho (Vila Nova \"Lançando agora\" e mais 2 que não começaram)", l);
  // tocar num saldo: o cartão com o comprovante e o estorno, e o voltar na barra
  const tocar = async (nome) => { await s.page.evaluate((n) => [...document.querySelectorAll("#financeiroRaiz button.lin-cel")].find((x) => x.textContent.includes(n)).click(), nome); await calmo(s.page); };
  await tocar("Convenção");
  t = await textoTela(s.page);
  ok(t.startsWith("Convenção Vale Saldo em 31/12/2026 − R$ 2.150,00 lançado em 04/01 Abrir o comprovante O motivo do estorno*") && !t.includes("Primeiro, os gerais")
    && (await s.page.evaluate(() => !document.getElementById("btnVoltarCelular").hidden)), "celular: tocar no saldo abre o cartão, com o voltar na barra", t.slice(0, 260));
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "313-estornar-celular.png") });
  for (const w of [360, 390]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `celular ${w}: o cartão do saldo`); }
  await s.page.type("#financeiroRaiz textarea", "O valor era de outra conta.");
  const antesC = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Estornar com o motivo");
  await esperarPedido(s.api, `${P}/estornar-abertura`, "POST", 0);
  await esperarPedido(s.api, P, "GET", antesC);
  await calmo(s.page);
  ok((await textoTela(s.page)).startsWith("Primeiro, os gerais Tesouro Geral Vale · com comprovante R$ 48.320,00 Convenção Estornado · com comprovante —"), "celular: estornada, a lista de volta", (await textoTela(s.page)).slice(0, 200));
  await tocar("Convenção");
  t = await textoTela(s.page);
  ok(t.includes("estornado em 05/01: O valor era de outra conta.") && !t.includes("Estornar com o motivo"), "celular: o estornado mostra quando e por quê, sem o botão", t.slice(0, 300));
  await fechar(s, "aberturas geral (celular)");

  // ================= o Conselho Fiscal vê (notebook) =================
  s = await abrir("conselho", "notebook", { agora: AGORA_ABERTURAS.conselho });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  const grupos = await gruposDoMenu(s.page);
  ok(grupos.length === 3 && /^Tesouraria do dia a dia/.test(grupos[0]) && /^Contas e bancos/.test(grupos[1]) && /^Relatórios/.test(grupos[2]), "conselho: o menu com a tesouraria, Contas e bancos e os relatórios", grupos);
  // os itens do menu de Finanças (a peça Svelte), com todos os grupos abertos um a um
  const itensDoMenu = [];
  for (const g of ["Tesouraria do dia a dia", "Contas e bancos", "Relatórios"]) {
    await abrirGrupo(s.page, g);
    itensDoMenu.push(...await s.page.evaluate(() => [...document.querySelectorAll('nav.menu-mod[aria-label="Menu de Finanças"] li button')].map((x) => x.textContent.replace(/\s+/g, " ").trim())));
  }
  const unicos = [...new Set(itensDoMenu)];
  ok(JSON.stringify(unicos) === JSON.stringify(["Resumo da tesouraria", "Fechamento do mês", "Saldos de abertura", "Deptos. e secretarias", "Resumo dos relatórios", "Visão geral", "Situação do tesouro", "Demonstrações", "Relatório do mês"]),
    "conselho: o menu do desenho (a tesouraria 2, Contas e bancos os saldos de abertura e os departamentos e secretarias — #86, 03/12 —, os relatórios 5)", unicos);
  ok((await s.page.evaluate(() => document.body.innerText)).includes("Conselho Fiscal · a Igreja toda"), "conselho: o módulo diz \"Conselho Fiscal · a Igreja toda\"");
  t = await textoTela(s.page);
  ok(t.includes("Saldos de abertura o que cada centro de custo tinha em 31/12/2026 · com o comprovante · terça, 05/01/2027, 19h00"), "conselho: o módulo abre nos saldos de abertura", t.slice(0, 200));
  l = await lista(s.page, "Primeiro, os gerais");
  ok(l.endsWith("R$ 48.320,00 Vale lançado em 03/01 Convenção planilha-fechamento-2026-convencao.pdf − R$ 2.150,00 Vale lançado em 04/01")
    && (await lista(s.page, "As congregações")).includes("Vila Nova planilha-2026-vila-nova.pdf R$ 2.450,00 Vale lançado em 05/01") && (await lista(s.page, "Os departamentos e as secretarias")).includes("Missões ainda sem o comprovante"),
  "conselho: as mesmas listas da Geral, com o comprovante", l);
  ok(!(await cartao(s.page)) && !/Estornar|Lançar|voto|confirm/i.test(t), "conselho: só vê: sem voto, sem lançar e sem estornar", t);
  await okSemCorte(s.page, "conselho");
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "313-conselho-notebook.png") });
  await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .abre")].find((x) => x.textContent.includes("convencao")).click());
  cp = await esperarPedido(s.api, `${P}/comprovante`, "GET", 0);
  ok(cp && cp.busca.id === "2", "conselho: abrir o comprovante pede o endereço do da Convenção", cp && cp.busca);
  await fechar(s, "aberturas conselho (notebook)");

  // ================= o Conselho Fiscal (celular) =================
  s = await abrir("conselho", "celular", { agora: AGORA_ABERTURAS.conselho });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Primeiro, os gerais Tesouro Geral Vale · com comprovante R$ 48.320,00") && t.endsWith("Toque num saldo para abrir o comprovante. O negativo fica em vermelho."), "conselho celular: as listas, sem o botão de lançar", t.slice(-200));
  await okSemCorte(s.page, "conselho celular");
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "313-conselho-celular.png") });
  await tocar("Vila Nova");
  t = await textoTela(s.page);
  ok(t === "Vila Nova Vale Saldo em 31/12/2026 R$ 2.450,00 lançado em 05/01 Abrir o comprovante" && (await s.page.evaluate(() => !document.getElementById("btnVoltarCelular").hidden)), "conselho celular: tocar abre o cartão, só com o comprovante, e o voltar", t);
  await clicarTexto(s.page, "Abrir o comprovante");
  cp = await esperarPedido(s.api, `${P}/comprovante`, "GET", 0);
  ok(cp && cp.busca.id === "3", "conselho celular: o comprovante de Vila Nova", cp && cp.busca);
  await fechar(s, "aberturas conselho (celular)");

  // ================= a área acompanha =================
  s = await abrir("area", "notebook", { agora: AGORA_ABERTURAS.area });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Saldos de abertura: Área 2 as congregações começam no sistema aos poucos · a área acompanha · terça, 12/01/2027") && /Vendo As 12 da Área 2 Trocar/.test(t),
    "área: o título com a área, a linha de baixo e o seletor", t.slice(0, 260));
  ok(t.includes("Já começaram no sistema 3 de 12 com o saldo de abertura lançado Ainda não começaram 9 sem o saldo de abertura"),
    "área: os 2 números", t.slice(150, 600));
  ok(t.includes("Congregação No sistema Saldo de abertura Situação Monte Sião começou em 05/01 − R$ 380,00 Vale Vila Nova começou em 05/01 R$ 2.450,00 Vale Jardim das Oliveiras começou em 11/01 R$ 1.720,00 Vale Bela Vista ainda sem data — Ainda não começou Boa Esperança ainda sem data — Ainda não começou Cidade Jardim ainda sem data — Ainda não começou + 6 congregações da Área 2 que ainda não começaram"),
    "área: a tabela (as que começaram e 3 que não) e o resto numa linha", t.slice(400, 1300));
  await okSemCorte(s.page, "área");
  ok(t.endsWith("A área acompanha. Quem lança o saldo de abertura é a Tesouraria Geral, com o comprovante, e vale na hora. O negativo, como o de Monte Sião, fica em vermelho."),
    "área: a ajuda", t.slice(-250));
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  await s.page.keyboard.type("Jardim das");
  await calmo(s.page);
  await s.page.keyboard.press("Enter");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Vendo Jardim das Oliveiras Trocar/.test(t) && t.includes("Situação Jardim das Oliveiras começou em 11/01 R$ 1.720,00 Vale A área acompanha."), "área: o seletor mostra só a escolhida", t.slice(0, 900));
  await fechar(s, "aberturas área (notebook)");

  s = await abrir("area", "celular", { agora: AGORA_ABERTURAS.area });
  await irMenu(s);
  t = await textoTela(s.page);
  // a regra de 11/12/2026 (#163): o que o notebook tem, o celular também tem: o "Vendo" e os números
  ok(t.startsWith("Vendo As 12 da Área 2 Trocar começaram 3 de 12 não começaram 9 Monte Sião começou em 05/01 · Vale − R$ 380,00 Vila Nova começou em 05/01 · Vale R$ 2.450,00 Jardim das Oliveiras começou em 11/01 · Vale R$ 1.720,00 Bela Vista ainda sem data · Ainda não começou"),
    "área celular: o \"Vendo\", os 2 números e a lista", t.slice(0, 400));
  await okSemCorte(s.page, "área celular");
  for (const w of [360, 390, 412]) {
    await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page);
    await semCortes(ok, s.page, `área celular ${w}: o "Vendo", os números e a lista`);
    if (w === 360 && process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "construido-163-aberturas-area-360.png") });
  }
  await s.page.setViewport({ width: 390, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page);
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  await s.page.keyboard.type("Jardim das");
  await calmo(s.page);
  await s.page.keyboard.press("Enter");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Vendo Jardim das Oliveiras Trocar começaram 3 de 12 não começaram 9 Jardim das Oliveiras começou em 11/01 · Vale R$ 1.720,00")
    && !t.includes("Monte Sião"), "área celular: o \"Vendo\" mostra só a escolhida", t.slice(0, 400));
  await fechar(s, "aberturas área (celular)");

  // ================= issue #313: os departamentos e as secretarias, um por vez, a Geral (notebook) =================
  s = await abrir("geral", "notebook", { agora: AGORA_ABERTURAS.geral });
  await irMenu(s);
  const DEPS = ["União de Crianças", "União de Mocidade", "União de Senhoras", "União de Homens", "Missões", "Ação Social", "Escola Bíblica Dominical", "Ministério de Família"];
  const SEM = (nome) => `${nome} ainda sem o comprovante — Ainda não começou`;
  const NOTA = "um por vez, cada um com o seu comprovante";
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(l === `Os departamentos e as secretarias ${NOTA} ${DEPS.map(SEM).join(" ")}`, "departamentos: a 3ª lista, os 8 do catálogo, ainda sem o saldo", l);
  const escolhas = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz select option")].map((o) => o.textContent.trim()));
  const e0 = await escolhas(s.page);
  ok(DEPS.every((n, i) => e0[e0.length - 8 + i].startsWith(n)) && !e0.some((x) => x.includes("juntos")), "departamentos: cada um é uma escolha, no fim da lista dos centros", e0.slice(-9));
  const rotuloUH = e0.find((x) => x.startsWith("União de Homens"));
  await escolherCentro(s.page, rotuloUH);
  t = await textoTela(s.page);
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(t.includes("Lançar: União de Homens") && !t.includes("começa hoje") && t.includes("Lançar o saldo") && t.includes("no livro do departamento ou da secretaria")
    && l.includes("União de Homens UHADESPA · departamento — Lançando agora") && l.includes(SEM("Missões")), "departamentos: o mesmo formulário dos outros; só o escolhido fica \"Lançando agora\"", l);
  await (await s.page.$('#financeiroRaiz section.form input[inputmode="decimal"]')).type("150,00");
  await clicarTexto(s.page, "Negativo (devia)");
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(l.includes("União de Homens UHADESPA · departamento − R$ 150,00 Lançando agora"), "departamentos: o que se digita aparece na lista, com o sinal", l);
  await clicarTexto(s.page, "Lançar o saldo");
  ok((await textoTela(s.page)).includes("Anexe o comprovante (o extrato ou a planilha do fechamento de 2026).") && !posts(s, "lancar").length, "departamentos: sem o comprovante dele, a recusa na tela e nada ao servidor");
  await anexar(s.page);
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "313-geral-notebook.png") });
  const antesG = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Lançar o saldo");
  const pg = await esperarPedido(s.api, `${P}/lancar`, "POST", 0);
  await esperarPedido(s.api, P, "GET", antesG);
  await calmo(s.page);
  ok(pg && pg.corpo.centro === 34 && pg.corpo.valor === "150,00" && pg.corpo.sinal === "NEGATIVO" && pg.corpo.comprovante.nome === "planilha-2026-vila-nova.png" && pg.corpo.comprovante.base64 === PNG,
    "departamentos: lançar manda {centro, valor, sinal, comprovante} de um só", pg && { ...pg.corpo, comprovante: "…" });
  l = await lista(s.page, "Os departamentos e as secretarias");
  const e1 = await escolhas(s.page);
  ok(l.includes("União de Homens planilha-2026-vila-nova.png − R$ 150,00 Vale Estornar lançado em 05/01") && DEPS.filter((n) => n !== "União de Homens").every((n) => l.includes(SEM(n)))
    && e1.length === e0.length - 1 && !e1.includes(rotuloUH) && !l.includes("Lançando agora"), "departamentos: só ele tem o saldo; os outros 7 continuam a faltar e na escolha", l);
  await okSemCorte(s.page, "departamentos geral");
  await fechar(s, "aberturas departamentos geral (notebook)");

  // no celular: a mesma lista e o mesmo formulário
  s = await abrir("geral", "celular", { agora: AGORA_ABERTURAS.geral });
  await irMenu(s);
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(l.startsWith("Os departamentos e as secretarias União de Crianças Ainda não começou — União de Mocidade Ainda não começou —"), "departamentos celular: a 3ª lista", l.slice(0, 160));
  await clicarTexto(s.page, "Lançar um saldo de abertura");
  await escolherCentro(s.page, (await escolhas(s.page)).find((x) => x.startsWith("Missões")));
  t = await textoTela(s.page);
  ok(t.includes("Lançar: Missões") && t.includes("Lançar o saldo"), "departamentos celular: o mesmo formulário, para a secretaria escolhida", t.slice(0, 200));
  if (process.env.FOTOS) await s.page.screenshot({ path: path.join(process.env.FOTOS, "313-geral-celular.png") });
  await okSemCorte(s.page, "departamentos celular");
  await fechar(s, "aberturas departamentos geral (celular)");

  // ---- o nome e o arquivo com HTML (a tela escapa) ----
  s = await abrir("area", "notebook", { agora: AGORA_ABERTURAS.area, ataque: true });
  await irMenu(s);
  ok((await textoTela(s.page)).includes('Bela <img src=x onerror="__xss(1)">'), "área: o nome com HTML aparece como texto");
  await fechar(s, "aberturas área com HTML (notebook)");
  s = await abrir("conselho", "notebook", { agora: AGORA_ABERTURAS.conselho, ataque: true });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  ok((await textoTela(s.page)).includes('planilha <img src=x onerror="__xss(1)">.pdf'), "conselho: o arquivo com HTML aparece como texto");
  await fechar(s, "aberturas conselho com HTML (notebook)");

  // ---- a falha do servidor ----
  s = await abrir("geral", "notebook", { agora: AGORA_ABERTURAS.geral, aberturasFalha: true });
  await irMenu(s);
  ok((await textoTela(s.page)).includes("Falha simulada."), "geral: a falha do servidor aparece na tela");
  await fechar(s, "aberturas com falha (notebook)");

  // ---- quem vê o item: a congregação não; a tesoureira que também é do Conselho Fiscal, sim ----
  s = await abrir("local", "notebook", { agora: AGORA_ABERTURAS.geral });
  await abrirGrupo(s.page);
  ok(!(await temItem(s.page, "Saldos de abertura")) && (await temItem(s.page, "Caixa da congregação")), "local: sem os saldos de abertura (é da Geral, do Conselho Fiscal e da área)");
  await fechar(s, "aberturas local (notebook)");
  s = await abrir("localConselho", "notebook", { agora: AGORA_ABERTURAS.conselho });
  await abrirGrupo(s.page);
  ok((await temItem(s.page, "Saldos de abertura")) && (await temItem(s.page, "Caixa da congregação")) && (await temItem(s.page, "Lançamentos")), "a tesoureira do Conselho Fiscal: o menu da congregação e os saldos de abertura");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Vila Nova") && !/Estornar|Lançar/.test(t), "a tesoureira do Conselho Fiscal: só vê (o servidor manda a tela do Conselho)", t.slice(0, 300));
  await fechar(s, "aberturas local do Conselho Fiscal (notebook)");
  fs.rmSync(pasta, { recursive: true, force: true });
};
