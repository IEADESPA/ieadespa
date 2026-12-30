// prova-aberturas.js — a prova dos saldos de abertura (parte 7: r27-saldos-abertura op. 1) no Edge sem tela, com a CSP final. Chamada pelo
// navegador.js (SO=aberturas), que passa as ferramentas. Os dados são de mentira (dados-aberturas.js, a regra de verdade do servidor).
// Prova o que cada nível vê (a Tesouraria Geral lança, o Conselho Fiscal confere, a área acompanha), no notebook e no celular, o que a tela manda
// ao servidor (o corpo do lançamento com o comprovante; o voto), as recusas na tela, o menu do Conselho Fiscal e que o nome com HTML fica texto.
// Issue #86: o grupo dos departamentos e das secretarias (a 3ª lista, o formulário dos 8 com um comprovante, o cartão único do Conselho Fiscal).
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
  const cartao = (page) => page.evaluate(() => { const s = document.querySelector("#financeiroRaiz section.conferir"); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; });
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
  ok(t.includes("Saldos de abertura o que cada centro de custo tinha em 31/12/2026 · só vale depois que o Conselho Fiscal confirma · terça, 05/01/2027, 10h00"),
    "geral: o título e a linha de baixo", t.slice(0, 220));
  ok(t.includes("A Tesouraria Geral lança com o comprovante anexado 2 O Conselho Fiscal confere e confirma, pela maioria 3 Vale entra no tesouro ou no extrato")
    && (await s.page.evaluate(() => document.querySelector('#financeiroRaiz [aria-current="step"]')?.innerText.replace(/\s+/g, " ").trim())) === "1 A Tesouraria Geral lança com o comprovante anexado",
    "geral: os 3 passos, no 1º", t.slice(0, 500));
  let l = await lista(s.page, "Primeiro, os gerais");
  ok(l === "Primeiro, os gerais o Tesouro Geral e a Convenção Tesouro Geral extrato-cora-31-12-2026.pdf R$ 48.320,00 Vale confirmado em 04/01 (2 de 3) Convenção planilha-fechamento-2026-convencao.pdf − R$ 2.150,00 Conselho Fiscal: 1 de 3 lançado em 04/01",
    "geral: os gerais (o comprovante, o valor, a situação)", l);
  l = await lista(s.page, "As congregações");
  const NAO = (nome) => `${nome} ainda sem data — Ainda não começou`;
  ok(l === `As congregações cada uma quando começar no sistema ${NAO("Bela Vista")} ${NAO("Boa Esperança")} ${NAO("Cidade Jardim")} + 42 congregações que ainda não começaram no sistema`,
    "geral: nenhuma começou: 3 das que ainda não começaram (pelo nome) e o resto numa linha", l);
  t = await textoTela(s.page);
  ok(t.includes("Lançar um saldo de abertura Centro de custo* Escolha o centro de custo") && t.includes("O negativo aparece em vermelho, como o da Convenção.")
    && t.includes("Anexar o extrato ou a planilha (foto ou PDF)") && t.includes("Até o Conselho Fiscal confirmar, o saldo não vale"), "geral: o formulário vazio", t.slice(400, 1300));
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
  await clicarTexto(s.page, "Lançar e mandar ao Conselho Fiscal");
  t = await textoTela(s.page);
  ok(t.includes("Anexe o comprovante (o extrato ou a planilha do fechamento de 2026).") && !posts(s, "lancar").length, "geral: sem o comprovante, a recusa na tela e nada ao servidor");
  await anexar(s.page);
  ok((await textoTela(s.page)).includes("planilha-2026-vila-nova.png · anexado"), "geral: o comprovante anexado");
  const antes = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Lançar e mandar ao Conselho Fiscal");
  const post = await esperarPedido(s.api, `${P}/lancar`, "POST", 0);
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  ok(post && post.corpo.centro === 12 && post.corpo.valor === "2.450,00" && post.corpo.sinal === "POSITIVO" && post.corpo.comprovante.tipo === "image/png"
    && post.corpo.comprovante.nome === "planilha-2026-vila-nova.png" && post.corpo.comprovante.base64 === PNG, "geral: lançar manda {centro, valor, sinal, comprovante: {tipo, base64, nome}}",
    post && { ...post.corpo, comprovante: { ...post.corpo.comprovante, base64: "…" } });
  l = await lista(s.page, "As congregações");
  t = await textoTela(s.page);
  ok(l.startsWith("As congregações cada uma quando começar no sistema Vila Nova planilha-2026-vila-nova.png R$ 2.450,00 Conselho Fiscal: 0 de 3 lançado em 05/01")
    && t.includes("Lançar um saldo de abertura Centro de custo* Escolha o centro de custo") && !t.includes("· anexado"), "geral: depois de lançar, Vila Nova espera o Conselho Fiscal e o formulário fica limpo", l);
  await fechar(s, "aberturas geral (notebook)");

  // ================= a Tesouraria Geral (celular) =================
  s = await abrir("geral", "celular", { agora: AGORA_ABERTURAS.geral });
  await irMenu(s);
  t = await textoTela(s.page);
  // as bolinhas levam o nome de cada passo só para o leitor de tela (no texto, antes do passo escrito)
  ok(t.startsWith("1 A Tesouraria Geral lança 2 O Conselho Fiscal confere 3 Vale Passo 1 de 3: A Tesouraria Geral lança · com o comprovante anexado Primeiro, os gerais Tesouro Geral Vale · com comprovante R$ 48.320,00 Convenção Conselho Fiscal: 1 de 3 · com comprovante − R$ 2.150,00 As congregações"),
    "celular: o passo escrito e os gerais", t.slice(0, 300));
  await okSemCorte(s.page, "geral celular");
  ok(t.endsWith("Só vale depois que o Conselho Fiscal confirma. O negativo fica em vermelho. Lançar um saldo de abertura") && !t.includes("Centro de custo"), "celular: a ajuda e o botão, sem o formulário", t.slice(-200));
  await clicarTexto(s.page, "Lançar um saldo de abertura");
  t = await textoTela(s.page);
  const voltar = await s.page.evaluate(() => { const b = document.getElementById("btnVoltarCelular"); return b && !b.hidden; });
  ok(t.startsWith("Lançar um saldo de abertura Centro de custo*") && !t.includes("Primeiro, os gerais") && voltar, "celular: o botão abre o formulário, com o voltar na barra", t.slice(0, 200));
  await escolherCentro(s.page, "Congregação Vila Nova");
  await digitarValor(s.page, "2.450,00");
  await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.includes("Passo 1 de 3") && !t.includes("Centro de custo"), "celular: voltar mostra as listas de novo", t.slice(0, 200));
  l = await lista(s.page, "As congregações");
  ok(l === "As congregações Vila Nova Lançando agora R$ 2.450,00 Bela Vista Ainda não começou — Boa Esperança Ainda não começou — + 42 congregações que ainda não começaram no sistema",
    "celular: a lista como o desenho (Vila Nova \"Lançando agora\" e mais 2 que não começaram)", l);
  await fechar(s, "aberturas geral (celular)");

  // ================= o Conselho Fiscal confere (notebook) =================
  s = await abrir("conselho", "notebook", { agora: AGORA_ABERTURAS.conselho });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  const grupos = await gruposDoMenu(s.page);
  ok(grupos.length === 4 && /^Painel/.test(grupos[0]) && /^Tesouraria do dia a dia/.test(grupos[1]) && /^Contas e bancos/.test(grupos[2]) && /^Relatórios/.test(grupos[3]), "conselho: o menu com o Painel (#323), a tesouraria, Contas e bancos e os relatórios", grupos);
  // os itens do menu de Finanças (a peça Svelte), com todos os grupos abertos um a um
  const itensDoMenu = [];
  for (const g of ["Tesouraria do dia a dia", "Contas e bancos", "Relatórios"]) {
    await abrirGrupo(s.page, g);
    itensDoMenu.push(...await s.page.evaluate(() => [...document.querySelectorAll('nav.menu-mod[aria-label="Menu de Finanças"] li button')].map((x) => x.textContent.replace(/\s+/g, " ").trim())));
  }
  const unicos = [...new Set(itensDoMenu)];
  ok(JSON.stringify(unicos) === JSON.stringify(["Painel de Finanças", "Resumo da tesouraria", "Fechamento do mês", "Saldos de abertura", "Deptos. e secretarias", "Resumo dos relatórios", "Visão geral", "Situação do tesouro", "Demonstrações", "Relatório do mês"]),
    "conselho: o menu do desenho (o Painel, #323; a tesouraria 2, Contas e bancos os saldos de abertura e os departamentos e secretarias — #86, 03/12 —, os relatórios 5)", unicos);
  ok((await s.page.evaluate(() => document.body.innerText)).includes("Conselho Fiscal · a Igreja toda"), "conselho: o módulo diz \"Conselho Fiscal · a Igreja toda\"");
  t = await textoTela(s.page);
  ok(t.includes("Saldos de abertura conferir com o comprovante e confirmar · terça, 05/01/2027, 19h00 2 para conferir"), "conselho: os saldos de abertura, com \"2 para conferir\"", t.slice(0, 200));
  ok((await s.page.evaluate(() => document.querySelector('#financeiroRaiz [aria-current="step"]')?.innerText.replace(/\s+/g, " ").trim())) === "2 O Conselho Fiscal confere e confirma, pela maioria",
    "conselho: os passos no 2º");
  l = await lista(s.page, "Para conferir");
  ok(l === "Para conferir 2 saldos Convenção fundo convencional · lançado em 04/01 Ana confirmou · falta você − R$ 2.150,00 Vila Nova congregação · lançado hoje, 10h05 ninguém conferiu ainda R$ 2.450,00",
    "conselho: o que espera (o tipo, quando foi lançado, quem conferiu)", l);
  l = await lista(s.page, "Já valem");
  ok(l === "Já valem confirmados Tesouro Geral extrato-cora-31-12-2026.pdf confirmado em 04/01 (2 de 3) R$ 48.320,00", "conselho: o que já vale", l);
  let ca = await cartao(s.page);
  ok(ca.startsWith("Convenção 1 de 3 · vale com 2 Saldo em 31/12/2026 − R$ 2.150,00 negativo: em 2026, a Convenção pagou mais do que recebeu planilha-fechamento-2026-convencao.pdf PDF Abrir o comprovante")
    && ca.includes("Ana Lúcia Ramos conselheiro confirmou · 05/01 PM Paulo Mendes (você) conselheiro falta o seu voto SL Sérgio Lopes conselheiro ainda não conferiu")
    && ca.endsWith("Confere: confirmo Não confere: devolver"), "conselho: o cartão da Convenção (o valor, o sinal, o comprovante, os votos e os botões)", ca);
  ok((await textoTela(s.page)).includes("Vale quando a maioria do Conselho Fiscal confirmar (2 de 3), como no fechamento do mês."), "conselho: a ajuda da maioria");
  await okSemCorte(s.page, "conselho");
  let n0 = pedidos(s.api, `${P}/comprovante`).length;
  await clicarTexto(s.page, "Abrir o comprovante");
  const cp = await esperarPedido(s.api, `${P}/comprovante`, "GET", n0);
  ok(cp && cp.busca.id === "2", "conselho: abrir o comprovante pede o endereço do da Convenção", cp && cp.busca);
  // Vila Nova no cartão
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .lin-conf")].find((x) => x.textContent.includes("Vila Nova")); if (b) b.click(); });
  await calmo(s.page);
  ca = await cartao(s.page);
  ok(ca.startsWith("Vila Nova 0 de 3 · vale com 2 Saldo em 31/12/2026 R$ 2.450,00 positivo: o Vila Nova tinha este valor em 31/12/2026") || ca.startsWith("Vila Nova 0 de 3 · vale com 2 Saldo em 31/12/2026 R$ 2.450,00 positivo:"),
    "conselho: clicar em Vila Nova troca o cartão", ca.slice(0, 200));
  // devolver: sem o motivo, a recusa na tela; com o motivo, o voto
  await clicarTexto(s.page, "Não confere: devolver");
  await clicarTexto(s.page, "Devolver à Tesouraria Geral");
  ok((await cartao(s.page)).includes("Diga o motivo para devolver à Tesouraria Geral.") && !posts(s, "votar").length, "conselho: devolver sem o motivo: a recusa na tela e nada ao servidor");
  await s.page.type("#financeiroRaiz textarea", "A planilha é de 2025, não de 2026.");
  n0 = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Devolver à Tesouraria Geral");
  let voto = await esperarPedido(s.api, `${P}/votar`, "POST", 0);
  await esperarPedido(s.api, P, "GET", n0);
  await calmo(s.page);
  ok(voto && voto.corpo.id === 3 && voto.corpo.voto === "DEVOLVE" && voto.corpo.motivo === "A planilha é de 2025, não de 2026.", "conselho: devolver manda {id, voto: DEVOLVE, motivo}", voto && voto.corpo);
  ok((await lista(s.page, "Para conferir")).startsWith("Para conferir 1 saldo Convenção") && (await cartao(s.page)).startsWith("Convenção"), "conselho: o devolvido sai da lista; o cartão volta à Convenção");
  // confirmar a Convenção: vale (2 de 3) e vai para "Já valem"
  n0 = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Confere: confirmo");
  voto = await esperarPedido(s.api, `${P}/votar`, "POST", 1);
  await esperarPedido(s.api, P, "GET", n0);
  await calmo(s.page);
  ok(voto && voto.corpo.id === 2 && voto.corpo.voto === "CONFIRMA" && !("motivo" in voto.corpo), "conselho: confirmar manda {id, voto: CONFIRMA}, sem motivo", voto && voto.corpo);
  t = await textoTela(s.page);
  ok((await lista(s.page, "Já valem")).includes("Convenção") && t.includes("Nada para conferir agora.") && t.includes("Nenhum saldo espera o Conselho Fiscal agora.") && !t.includes("para conferir Para"),
    "conselho: a Convenção vale; nada mais para conferir", t.slice(0, 700));
  await fechar(s, "aberturas conselho (notebook)");

  // ================= o Conselho Fiscal (celular): o cartão do próximo voto =================
  s = await abrir("conselho", "celular", { agora: AGORA_ABERTURAS.conselho });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Convenção 1 de 3 · vale com 2 Saldo em 31/12/2026 − R$ 2.150,00") && !t.includes("Para conferir") && t.endsWith("Confere: confirmo Não confere: devolver"),
    "conselho celular: o cartão do próximo voto, sem as listas (o desenho)", t.slice(0, 200));
  await okSemCorte(s.page, "conselho celular");
  n0 = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Confere: confirmo");
  await esperarPedido(s.api, P, "GET", n0);
  await calmo(s.page);
  ok((await textoTela(s.page)).startsWith("Vila Nova 0 de 3"), "conselho celular: depois do voto, o próximo (Vila Nova)");
  n0 = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Confere: confirmo");
  await esperarPedido(s.api, P, "GET", n0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Para conferir 1 saldo Vila Nova") && t.includes("Já valem"), "conselho celular: sem voto a dar, as listas", t.slice(0, 200));
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .lin-conf")].find((x) => x.textContent.includes("Vila Nova")); if (b) b.click(); });
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.startsWith("Vila Nova 1 de 3") && t.includes("Você já conferiu este saldo.") && (await s.page.evaluate(() => !document.getElementById("btnVoltarCelular").hidden)),
    "conselho celular: tocar abre o cartão (já conferido), com o voltar", t.slice(0, 300));
  await fechar(s, "aberturas conselho (celular)");

  // ================= a área acompanha =================
  s = await abrir("area", "notebook", { agora: AGORA_ABERTURAS.area });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Saldos de abertura: Área 2 as congregações começam no sistema aos poucos · a área acompanha · terça, 12/01/2027") && /Vendo As 12 da Área 2 Trocar/.test(t),
    "área: o título com a área, a linha de baixo e o seletor", t.slice(0, 260));
  ok(t.includes("Já começaram no sistema 3 de 12 com o saldo de abertura lançado No Conselho Fiscal 1 Jardim das Oliveiras: falta 1 voto Ainda não começaram 9 sem o saldo de abertura"),
    "área: os 3 números", t.slice(150, 600));
  ok(t.includes("Congregação No sistema Saldo de abertura Situação Monte Sião começou em 05/01 − R$ 380,00 Vale Vila Nova começou em 05/01 R$ 2.450,00 Vale Jardim das Oliveiras começou em 11/01 R$ 1.720,00 Conselho Fiscal: 1 de 3 Bela Vista ainda sem data — Ainda não começou Boa Esperança ainda sem data — Ainda não começou Cidade Jardim ainda sem data — Ainda não começou + 6 congregações da Área 2 que ainda não começaram"),
    "área: a tabela (as que começaram e 3 que não) e o resto numa linha", t.slice(400, 1300));
  await okSemCorte(s.page, "área");
  ok(t.endsWith("A área acompanha. Quem lança o saldo de abertura é a Tesouraria Geral, com o comprovante; o Conselho Fiscal confere e confirma. O negativo, como o de Monte Sião, fica em vermelho."),
    "área: a ajuda", t.slice(-250));
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  await s.page.keyboard.type("Jardim das");
  await calmo(s.page);
  await s.page.keyboard.press("Enter");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Vendo Jardim das Oliveiras Trocar/.test(t) && t.includes("Situação Jardim das Oliveiras começou em 11/01 R$ 1.720,00 Conselho Fiscal: 1 de 3 A área acompanha."), "área: o seletor mostra só a escolhida", t.slice(0, 900));
  await fechar(s, "aberturas área (notebook)");

  s = await abrir("area", "celular", { agora: AGORA_ABERTURAS.area });
  await irMenu(s);
  t = await textoTela(s.page);
  // a regra de 11/12/2026 (#163): o que o notebook tem, o celular também tem: o "Vendo" e os 3 números
  ok(t.startsWith("Vendo As 12 da Área 2 Trocar começaram 3 de 12 no Conselho Fiscal 1 não começaram 9 Monte Sião começou em 05/01 · Vale − R$ 380,00 Vila Nova começou em 05/01 · Vale R$ 2.450,00 Jardim das Oliveiras começou em 11/01 · Conselho Fiscal: 1 de 3 R$ 1.720,00 Bela Vista ainda sem data · Ainda não começou"),
    "área celular: o \"Vendo\", os 3 números e a lista", t.slice(0, 400));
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
  ok(t.startsWith("Vendo Jardim das Oliveiras Trocar começaram 3 de 12 no Conselho Fiscal 1 não começaram 9 Jardim das Oliveiras começou em 11/01 · Conselho Fiscal: 1 de 3 R$ 1.720,00")
    && !t.includes("Monte Sião"), "área celular: o \"Vendo\" mostra só a escolhida", t.slice(0, 400));
  await fechar(s, "aberturas área (celular)");

  // ================= issue #86: o grupo dos departamentos e das secretarias, a Geral (notebook) =================
  s = await abrir("geral", "notebook", { agora: AGORA_ABERTURAS.geral });
  await irMenu(s);
  const NAO_DEP = (nome, sigla, tipo) => `${nome} ainda sem o comprovante — Ainda não começou`;
  const DEPS = [["União de Crianças", "UCADESPA", "departamento"], ["União de Mocidade", "UMADESPA", "departamento"], ["União de Senhoras", "USADESPA", "departamento"],
    ["União de Homens", "UHADESPA", "departamento"], ["Missões", "SEMIADESPA", "secretaria"], ["Ação Social", "Ação da Fé", "secretaria"], ["Escola Bíblica Dominical", "EBD", "secretaria"],
    ["Ministério de Família", "FAMILIA", "secretaria"]];
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(l === `Os departamentos e as secretarias os 8 num lançamento só ${DEPS.map((d) => NAO_DEP(...d)).join(" ")}`, "grupo: a 3ª lista, os 8 do catálogo, ainda sem o saldo", l);
  const opcoesDoSelect = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz select option")].map((o) => o.textContent.trim()));
  ok(opcoesDoSelect[opcoesDoSelect.length - 1] === "Os departamentos e as secretarias (os 8, juntos)", "grupo: a escolha do grupo no fim da lista dos centros", opcoesDoSelect.slice(-2));
  await escolherCentro(s.page, "Os departamentos e as secretarias (os 8, juntos)");
  // o texto do formulário sem as opções do select (o innerText de um select traz todas)
  const formSemSelect = (page) => page.evaluate(() => {
    const f = document.querySelector("#financeiroRaiz section.form"), sel = f.querySelector("select");
    sel.style.display = "none";
    const tx = f.innerText.replace(/\s+/g, " ").trim();
    sel.style.display = "";
    return tx;
  });
  t = await formSemSelect(s.page);
  ok((await s.page.evaluate(() => { const x = document.querySelector("#financeiroRaiz select"); return x.options[x.selectedIndex].textContent.trim(); })) === "Os departamentos e as secretarias (os 8, juntos)"
    && t.startsWith(`Lançar: os departamentos e as secretarias Centro de custo* Quanto cada um tinha em 31/12/2026* ${DEPS.map(([n, sg, tp]) => `${n} ${sg} · ${tp} R$ tinha devia`).join(" ")} Faltam 8 dos 8 O comprovante* Anexar a planilha do fechamento (foto ou PDF)`)
    && t.includes("Mandar os 8 ao Conselho Fiscal Os 8 vão ao Conselho Fiscal numa conferência só: valem juntos ou voltam juntos."), "grupo: o formulário dos 8 (o valor e tinha/devia de cada um, a soma, um comprovante)", t);
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(l.startsWith("Os departamentos e as secretarias os 8 num lançamento só União de Crianças UCADESPA · departamento — Lançando agora"), "grupo: na lista, os 8 \"Lançando agora\"", l.slice(0, 200));
  const VALORES = ["850,00", "3.400,50", "2.100,00", "150,00", "12.800,00", "1.950,00", "600,00", "0"];
  for (let i = 0; i < DEPS.length - 1; i++) {
    const el = await s.page.$(`#financeiroRaiz input[aria-label="Quanto ${DEPS[i][0]} tinha"]`);
    await el.type(VALORES[i]);
  }
  await calmo(s.page);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll('#financeiroRaiz [aria-label="O saldo de União de Homens é"] button')].find((x) => x.textContent.trim() === "devia"); if (b) b.click(); });
  await calmo(s.page);
  t = await textoTela(s.page);
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(t.includes("Faltam 1 dos 8") && l.includes("União de Homens UHADESPA · departamento − R$ 150,00 Lançando agora") && l.includes("Missões SEMIADESPA · secretaria R$ 12.800,00 Lançando agora"),
    "grupo: o que se digita aparece na lista, com o sinal; a soma diz quantos faltam", l);
  // faltou um: a recusa na tela, nada ao servidor
  await clicarTexto(s.page, "Mandar os 8 ao Conselho Fiscal");
  t = await textoTela(s.page);
  ok(t.includes("Ministério de Família: digite quanto tinha em 31/12/2026 (0,00 se não tinha nada).") && !posts(s, "lancar-grupo").length, "grupo: faltou o valor de um: a recusa na tela e nada ao servidor");
  await (await s.page.$('#financeiroRaiz input[aria-label="Quanto Ministério de Família tinha"]')).type("0");
  await calmo(s.page);
  ok((await textoTela(s.page)).includes("A soma dos 8: R$ 21.550,50"), "grupo: a soma dos 8, com o negativo descontado");
  const cortados = await s.page.evaluate(() => [...document.querySelectorAll('#financeiroRaiz .g-lin input[inputmode="decimal"]')].filter((i) => i.scrollWidth > i.clientWidth + 1).map((i) => i.value));
  ok(!cortados.length, "grupo: cada valor aparece inteiro no campo (\"12.800,00\")", cortados);
  await clicarTexto(s.page, "Mandar os 8 ao Conselho Fiscal");
  ok((await textoTela(s.page)).includes("Anexe o comprovante (a planilha do fechamento de 2026 dos departamentos e das secretarias).") && !posts(s, "lancar-grupo").length,
    "grupo: sem o comprovante, a recusa na tela e nada ao servidor");
  await anexar(s.page);
  const antesG = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Mandar os 8 ao Conselho Fiscal");
  const pg = await esperarPedido(s.api, `${P}/lancar-grupo`, "POST", 0);
  await esperarPedido(s.api, P, "GET", antesG);
  await calmo(s.page);
  const esperado = DEPS.map((d, i) => ({ centro: 31 + i, valor: VALORES[i], sinal: i === 3 ? "NEGATIVO" : "POSITIVO" }));
  ok(pg && JSON.stringify(pg.corpo.valores) === JSON.stringify(esperado) && pg.corpo.comprovante.tipo === "image/png" && pg.corpo.comprovante.nome === "planilha-2026-vila-nova.png"
    && pg.corpo.comprovante.base64 === PNG && Object.keys(pg.corpo).length === 2, "grupo: lançar manda {valores: [{centro, valor, sinal}] dos 8, comprovante: {tipo, base64, nome}}",
    pg && { ...pg.corpo, comprovante: { ...pg.corpo.comprovante, base64: "…" } });
  l = await lista(s.page, "Os departamentos e as secretarias");
  t = await textoTela(s.page);
  ok(l.includes("União de Homens planilha-2026-vila-nova.png − R$ 150,00 Conselho Fiscal: 0 de 3 lançado em 05/01") && l.includes("Ministério de Família planilha-2026-vila-nova.png R$ 0,00 Conselho Fiscal: 0 de 3")
    && !t.includes("(os 8, juntos)") && !t.includes("Lançando agora") && t.includes("Lançar um saldo de abertura Centro de custo* Escolha o centro de custo"),
    "grupo: depois de lançar, os 8 esperam o Conselho Fiscal, a escolha do grupo sai e o formulário fica limpo", l);
  await okSemCorte(s.page, "grupo geral");
  await fechar(s, "aberturas grupo geral (notebook)");

  // o formulário do grupo no celular: cada um em duas linhas (o nome; o valor e tinha/devia), sem rolar para o lado
  s = await abrir("geral", "celular", { agora: AGORA_ABERTURAS.geral });
  await irMenu(s);
  l = await lista(s.page, "Os departamentos e as secretarias");
  ok(l.startsWith("Os departamentos e as secretarias União de Crianças Ainda não começou — União de Mocidade Ainda não começou —"), "grupo celular: a 3ª lista", l.slice(0, 160));
  await clicarTexto(s.page, "Lançar um saldo de abertura");
  await escolherCentro(s.page, "Os departamentos e as secretarias (os 8, juntos)");
  const linhasG = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .g-lin")].map((li) => {
    const n = li.querySelector(".oq").getBoundingClientRect(), v = li.querySelector(".valor").getBoundingClientRect(), p = li.querySelector(".mini").getBoundingClientRect();
    return { nomeEmCima: n.bottom <= v.top + 1, juntos: Math.abs(v.top - p.top) < 6, dentro: p.right <= li.getBoundingClientRect().right + 0.5 };
  }));
  ok(linhasG.length === 8 && linhasG.every((x) => x.nomeEmCima && x.juntos && x.dentro), "grupo celular: cada um com o nome em cima e o valor ao lado de tinha/devia, dentro do cartão", linhasG.slice(0, 2));
  await fechar(s, "aberturas grupo geral (celular)");

  // ================= issue #86: o Conselho Fiscal confere o grupo numa conferência só =================
  s = await abrir("conselho", "notebook", { agora: AGORA_ABERTURAS.conselho, grupo: true });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  t = await textoTela(s.page);
  l = await lista(s.page, "Para conferir");
  ok(t.includes("3 para conferir") && l === "Para conferir 3 saldos Convenção fundo convencional · lançado em 04/01 Ana confirmou · falta você − R$ 2.150,00 Vila Nova congregação · lançado hoje, 10h05 ninguém conferiu ainda R$ 2.450,00 Os departamentos e as secretarias 8 centros gerais · uma conferência só · lançado hoje, 10h20 ninguém conferiu ainda R$ 21.550,50",
    "grupo conselho: o grupo é UMA linha (os 8 centros, uma conferência só, a soma)", l);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .lin-conf")].find((x) => x.textContent.includes("Os departamentos e as secretarias")); if (b) b.click(); });
  await calmo(s.page);
  ca = await cartao(s.page);
  ok(ca.startsWith("Os departamentos e as secretarias 0 de 3 · vale com 2 A soma dos 8 em 31/12/2026 R$ 21.550,50 6 tinham saldo, 1 devia e 1 não tinha nada em 31/12/2026 União de Crianças R$ 850,00 União de Mocidade R$ 3.400,50 União de Senhoras R$ 2.100,00 União de Homens − R$ 150,00 Missões R$ 12.800,00 Ação Social R$ 1.950,00 Escola Bíblica Dominical R$ 600,00 Ministério de Família R$ 0,00 planilha-departamentos-2026.pdf PDF Abrir o comprovante")
    && ca.endsWith("Confere: confirmo Não confere: devolver"), "grupo conselho: o cartão único (a soma, o sinal do grupo, o que cada um tinha, o comprovante, os votos e os botões)", ca);
  ok(await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .itens .val.verm")].length === 1), "grupo conselho: o negativo da União de Homens em vermelho");
  await okSemCorte(s.page, "grupo conselho");
  n0 = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Confere: confirmo");
  voto = await esperarPedido(s.api, `${P}/votar`, "POST", 0);
  await esperarPedido(s.api, P, "GET", n0);
  await calmo(s.page);
  ok(voto && voto.corpo.id === 20 && voto.corpo.voto === "CONFIRMA", "grupo conselho: confirmar o grupo manda {id do grupo, voto}", voto && voto.corpo);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .lin-conf")].find((x) => x.textContent.includes("Os departamentos e as secretarias")); if (b) b.click(); });
  await calmo(s.page);
  ca = await cartao(s.page);
  ok(ca.startsWith("Os departamentos e as secretarias 1 de 3 · vale com 2") && ca.includes("Você já conferiu este grupo.") && (await lista(s.page, "Para conferir")).includes("Os departamentos e as secretarias 8 centros gerais · uma conferência só · lançado hoje, 10h20 você confirmou · falta 1 voto R$ 21.550,50"),
    "grupo conselho: depois do voto, 1 de 3 no grupo inteiro e \"Você já conferiu este grupo.\"", ca.slice(-200));
  await fechar(s, "aberturas grupo conselho (notebook)");

  // o Conselho Fiscal no celular: o cartão do próximo que espera o voto; confirmados os 2 de antes, o grupo vem como UM cartão, sem rolar para o lado
  s = await abrir("conselho", "celular", { agora: AGORA_ABERTURAS.conselho, grupo: true });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  for (const nome of ["Convenção", "Vila Nova"]) {
    ca = await cartao(s.page);
    ok(ca.startsWith(nome), `grupo conselho celular: o cartão de ${nome} vem antes do grupo`, ca.slice(0, 60));
    n0 = pedidos(s.api, P).length;
    const v0 = pedidos(s.api, `${P}/votar`, "POST").length;
    await clicarTexto(s.page, "Confere: confirmo");
    await esperarPedido(s.api, `${P}/votar`, "POST", v0);
    await esperarPedido(s.api, P, "GET", n0);
    await calmo(s.page);
  }
  ca = await cartao(s.page);
  ok(ca.startsWith("Os departamentos e as secretarias 0 de 3 · vale com 2 A soma dos 8 em 31/12/2026 R$ 21.550,50") && ca.includes("Ministério de Família R$ 0,00")
    && ca.endsWith("Confere: confirmo Não confere: devolver"), "grupo conselho celular: depois dos 2 de antes, o grupo num cartão só, com os 8", ca.slice(0, 160));
  await okSemCorte(s.page, "grupo conselho celular");
  await fechar(s, "aberturas grupo conselho (celular)");

  // ---- o nome e o arquivo com HTML (a tela escapa) ----
  s = await abrir("area", "notebook", { agora: AGORA_ABERTURAS.area, ataque: true });
  await irMenu(s);
  ok((await textoTela(s.page)).includes('Bela <img src=x onerror="__xss(1)">'), "área: o nome com HTML aparece como texto");
  await fechar(s, "aberturas área com HTML (notebook)");
  s = await abrir("conselho", "notebook", { agora: AGORA_ABERTURAS.conselho, ataque: true });
  await esperarPedido(s.api, P, "GET", 0);
  await calmo(s.page);
  ok((await cartao(s.page)).includes('planilha <img src=x onerror="__xss(1)">.pdf'), "conselho: o arquivo com HTML aparece como texto");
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
  ok((await textoTela(s.page)).includes("2 para conferir"), "a tesoureira do Conselho Fiscal: confere (o servidor manda a tela do Conselho)");
  await fechar(s, "aberturas local do Conselho Fiscal (notebook)");
  fs.rmSync(pasta, { recursive: true, force: true });
};
