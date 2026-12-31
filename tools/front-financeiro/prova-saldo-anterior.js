// prova-saldo-anterior.js — o SALDO ANTERIOR como entrada comum (issue #339, 31/12/2026) no Edge sem tela, com a CSP final. Chamada pelo navegador.js
// (SO=anterior), que passa as ferramentas; com FOTOS=<pasta>, as fotos. Dados de mentira (dados-departamentos.js, dados-tesouro.js, dados-saldos.js no
// caso "r339" e dados-contador.js, com a regra de verdade do servidor). Prova, no notebook e no celular:
// - a mesma entrada nos 3 lugares (o departamento, o centro do tesouro e o caixa da congregação): "Saldo anterior" pronto, sem perguntar de onde veio;
// - o que a tela manda, o aviso de que já há um (sem travar), a linha nova e o estorno com o motivo;
// - a "Outra entrada" escrita "Saldo anterior": a tela diz que vai entrar como saldo anterior; o estorno que deixa o caixa negativo avisa, sem travar;
// - "Entrou em janeiro" sem ele; no contador, a linha à parte do superávit; a área e a congregação veem a linha e não lançam nem estornam.
"use strict";
const fs = require("fs");
const path = require("path");
const { semCortes } = require("./cortes.js");
const { AGORA_DEPARTAMENTOS } = require("./dados-departamentos.js");
const { AGORA_TESOURO, AGORA_TESOURO_JANEIRO } = require("./dados-tesouro.js");
const { AGORA_SALDOS } = require("./dados-saldos.js");

module.exports = async function provarSaldoAnterior(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela } = f;
  const SALDOS = "/api/financeiro/saldo-congregacoes", CENTROS = "/api/financeiro/centros-custo", TESOURO = "/api/financeiro/tesouro";
  const R339 = { saldos: "r339", agora: AGORA_SALDOS.r339 };
  const VALOR = '#financeiroRaiz section.acao input[inputmode="decimal"]', PILULAS = "#financeiroRaiz section.acao .pilulas button";

  async function assentar(page) { await calmo(page); await espera(250); await calmo(page); }
  async function irItem(s, grupo, rotulo) {
    await s.page.evaluate((g) => { const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g)); if (b && b.getAttribute("aria-expanded") === "false") b.click(); }, grupo);
    await calmo(s.page);
    await s.page.evaluate((r) => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r); if (b) b.click(); }, rotulo);
    await assentar(s.page);
  }
  async function clicar(page, texto, seletor = "#financeiroRaiz button") {
    const feito = await page.evaluate((x, q) => { const b = [...document.querySelectorAll(q)].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x && e.offsetParent !== null); if (b) b.click(); return !!b; }, texto, seletor);
    await calmo(page);
    return feito;
  }
  /** abre o primeiro item (um centro, uma linha da lista) que tem o texto */
  async function abrirItem(s, seletor, nome) {
    await s.page.evaluate((q, n) => { const b = [...document.querySelectorAll(`#financeiroRaiz ${q}`)].find((x) => x.textContent.includes(n)); if (b) b.click(); }, seletor, nome);
    await assentar(s.page);
  }
  const cartao = (page) => page.evaluate(() => { const s = document.querySelector("#financeiroRaiz section.acao"); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; });
  const erroNaTela = (page) => page.evaluate(() => document.querySelector("#financeiroRaiz .erro")?.textContent.trim() || "");
  const aviso = (page) => page.evaluate(() => document.querySelector("#financeiroRaiz section.acao .aviso")?.textContent.replace(/\s+/g, " ").trim() || "");
  const toast = (page) => page.evaluate(() => { const t = [...document.querySelectorAll("#toastContainer .toast")]; return t.length ? t[t.length - 1].textContent : ""; });
  async function digitar(page, texto) {
    const el = await page.$(VALOR);
    await el.evaluate((e) => { e.focus(); e.select(); });
    await page.keyboard.press("Backspace");
    await el.type(texto);
    await calmo(page);
  }
  async function foto(s, nome) {
    if (!process.env.FOTOS) return;
    fs.mkdirSync(process.env.FOTOS, { recursive: true });
    await s.page.evaluate(() => document.querySelectorAll("#toastContainer .toast").forEach((x) => x.remove()));
    await s.page.screenshot({ path: path.join(process.env.FOTOS, `construido-339-${nome}.png`) });
  }
  async function nasLarguras(s, nome) {
    for (const w of [360, 412, 390]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `${nome}, ${w}`); }
  }
  const DE_ONDE = "#financeiroRaiz section.acao input.texto", VAI_COMO = "Vai entrar como saldo anterior: não conta como receita.";
  async function deOnde(page, texto) {
    const el = await page.$(DE_ONDE);
    await el.evaluate((e) => { e.focus(); e.select(); });
    await page.keyboard.press("Backspace");
    if (texto) await el.type(texto);
    await calmo(page);
  }
  /** lança o saldo anterior no cartão aberto e devolve o que foi ao servidor */
  async function lancar(s, rota, valor) {
    const antes = pedidos(s.api, `${rota}/entrada`, "POST").length;
    await clicar(s.page, "Saldo anterior", PILULAS);
    await digitar(s.page, valor);
    await clicar(s.page, "Lançar a entrada");
    const p = await esperarPedido(s.api, `${rota}/entrada`, "POST", antes);
    await assentar(s.page);
    return p && p.corpo;
  }

  // ================= o caixa da congregação =================
  for (const aparelho of ["notebook", "celular"]) {
    const cel = aparelho === "celular", nome = `congregação, ${aparelho}`;
    const s = await abrir("geral", aparelho, R339);
    await irItem(s, "Contas e bancos", "Saldo das congregações");
    if (cel) await abrirItem(s, ".lista-cel .lc", "Vila Nova");
    ok(await clicar(s.page, "Lançar uma entrada"), `${nome}: o botão "Lançar uma entrada" no extrato de Vila Nova`);
    let c = await cartao(s.page);
    ok(c.startsWith("Lançar uma entrada: Vila Nova O tipo da entrada* Outra entrada Saldo anterior Valor*") && !c.includes("Uma saída")
      && c.includes("Não vai para a folha de recibo, para o relatório do mês nem para a divisão 60/40."), `${nome}: o cartão, só com a entrada, e o que ela não mexe`, c);
    if (cel) ok((await textoTela(s.page)).startsWith("Lançar uma entrada: Vila Nova"), `${nome}: o cartão ocupa a tela`, (await textoTela(s.page)).slice(0, 120));
    await clicar(s.page, "Lançar a entrada");
    ok((await erroNaTela(s.page)) === "Escolha o tipo da entrada.", `${nome}: sem o tipo, a tela recusa`);
    await clicar(s.page, "Outra entrada", PILULAS);
    ok((await cartao(s.page)).includes("De onde veio*"), `${nome}: a outra entrada pede de onde veio`);
    await deOnde(s.page, "Oferta do saldo da festa");
    ok(!(await aviso(s.page)), `${nome}: a oferta do saldo da festa é outra entrada, sem aviso`);
    await deOnde(s.page, "devolução de saldo");
    ok(!(await aviso(s.page)), `${nome}: a devolução de saldo é outra entrada, sem aviso`);
    await deOnde(s.page, "saldo  Anterior");
    ok((await aviso(s.page)) === VAI_COMO, `${nome}: escrito "saldo anterior", a tela diz como vai entrar`, await aviso(s.page));
    if (cel) await nasLarguras(s, `${nome}, a outra entrada escrita saldo anterior`);
    await digitar(s.page, "850,00");
    await deOnde(s.page, "Saldo anterior");
    await foto(s, `congregacao-outra-${aparelho}`);
    await digitar(s.page, "");
    await deOnde(s.page, "");
    await clicar(s.page, "Saldo anterior", PILULAS);
    ok(!(await cartao(s.page)).includes("De onde veio") && !(await aviso(s.page)), `${nome}: o saldo anterior não pede de onde veio; o primeiro, sem aviso`);
    await clicar(s.page, "Lançar a entrada");
    ok((await erroNaTela(s.page)) === "Digite o valor da entrada, como 300,00." && !pedidos(s.api, `${SALDOS}/entrada`, "POST").length, `${nome}: sem o valor, nada vai ao servidor`);
    if (cel) await nasLarguras(s, `${nome}, o cartão`);
    await clicar(s.page, "Saldo anterior", PILULAS);
    await digitar(s.page, "850,00");
    await foto(s, `congregacao-cartao-${aparelho}`);
    const corpo = await lancar(s, SALDOS, "850,00");
    ok(corpo && corpo.centro === 5012 && corpo.categoria === "ANTERIOR" && corpo.valor === "850,00" && corpo.dia === "2027-01-31", `${nome}: vai com o centro, o tipo, o valor e o dia de hoje`, corpo);
    let t = await textoTela(s.page);
    ok((await toast(s.page)).includes("Entrada lançada no caixa de Vila Nova.") && t.includes("Saldo anterior") && t.includes("+ 850,00") && t.includes("R$ 8.078,00") && !(await cartao(s.page)),
      `${nome}: o aviso, a linha nova e o caixa de R$ 7.228,00 para R$ 8.078,00`, t.slice(0, 1500));
    if (cel) await nasLarguras(s, `${nome}, o extrato`);
    await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .com-acao")].pop()?.scrollIntoView({ block: "center" }));
    await foto(s, `congregacao-extrato-${aparelho}`);
    // o segundo: só avisa
    await clicar(s.page, "Lançar uma entrada");
    await clicar(s.page, "Saldo anterior", PILULAS);
    ok((await aviso(s.page)) === "Já há um saldo anterior aqui: R$ 850,00, em 31/01. Confira antes de lançar outro.", `${nome}: o segundo só avisa`, await aviso(s.page));
    await clicar(s.page, "Outra entrada", PILULAS);
    await deOnde(s.page, "o saldo do ano anterior");
    ok((await aviso(s.page)) === `${VAI_COMO} Já há um saldo anterior aqui: R$ 850,00, em 31/01. Confira antes de lançar outro.`, `${nome}: escrito na outra entrada, os dois avisos`, await aviso(s.page));
    await deOnde(s.page, "");
    await clicar(s.page, "Cancelar");
    ok(!(await cartao(s.page)), `${nome}: cancelar fecha o cartão`);
    // o estorno
    ok(await clicar(s.page, "estornar"), `${nome}: a linha tem o "estornar"`);
    c = await cartao(s.page);
    ok(c.startsWith(cel ? "Estornar Saldo anterior 31/01" : "Estornar Vila Nova Saldo anterior 31/01") && c.includes("− 850,00") && !(await aviso(s.page)), `${nome}: o cartão do motivo mostra a linha e o que sai`, c);
    await clicar(s.page, "Estornar com o motivo");
    ok((await erroNaTela(s.page)) === "Diga o motivo do estorno.", `${nome}: sem o motivo, a tela recusa`);
    await (await s.page.$("#financeiroRaiz section.acao textarea")).type("era de outra congregação");
    await clicar(s.page, "Estornar com o motivo");
    const e = await esperarPedido(s.api, `${SALDOS}/estornar`, "POST", 0);
    await assentar(s.page);
    t = await textoTela(s.page);
    ok(e && Number.isInteger(e.corpo.movimento) && e.corpo.motivo === "era de outra congregação" && t.includes("era de outra congregação") && t.includes("R$ 7.228,00") && !t.includes("· estornar"),
      `${nome}: estornada, o caixa volta e a linha não se estorna de novo`, t.slice(0, 1500));
    ok(await s.page.evaluate(() => { const l = document.querySelector("#financeiroRaiz .riscada .t"); return !!l && getComputedStyle(l).textDecorationLine === "line-through"; }), `${nome}: a linha estornada riscada`);
    if (cel) {
      await clicar(s.page, "Lançar uma entrada");
      await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
      await calmo(s.page);
      ok((await textoTela(s.page)).includes("Vila Nova · o extrato") && !(await cartao(s.page)), `${nome}: o voltar fecha o cartão e mostra o extrato`);
    }
    await fechar(s, nome);
  }
  // o estorno que deixa o caixa negativo: a entrada maior do que o caixa tem hoje sem ela
  for (const aparelho of ["notebook", "celular"]) {
    const nome = `estorno que deixa negativo, ${aparelho}`;
    const s = await abrir("geral", aparelho, { ...R339, entradas: [{ id: 8002, congregacao: 12, tipo: "ESTORNO", categoria: null, dia: "2027-01-26", titulo: "Estorno", detalhe: "teste", valor: -800000 },
      { id: 8001, congregacao: 12, tipo: "ENTRADA", categoria: "ANTERIOR", dia: "2027-01-25", titulo: "Saldo anterior", valor: 85000 }] });
    await irItem(s, "Contas e bancos", "Saldo das congregações");
    if (aparelho === "celular") await abrirItem(s, ".lista-cel .lc", "Vila Nova");
    await clicar(s.page, "estornar");
    ok((await aviso(s.page)) === "Com o estorno, o saldo fica negativo: − R$ 772,00. Confira antes.", `${nome}: avisa antes`, [await aviso(s.page), (await textoTela(s.page)).slice(0, 900)]);
    if (aparelho === "celular") await nasLarguras(s, nome);
    await foto(s, `congregacao-estorno-negativo-${aparelho}`);
    await (await s.page.$("#financeiroRaiz section.acao textarea")).type("valor errado");
    await clicar(s.page, "Estornar com o motivo");
    ok(!!(await esperarPedido(s.api, `${SALDOS}/estornar`, "POST", 0)), `${nome}: e não trava`);
    await assentar(s.page);
    await fechar(s, nome);
  }
  // a área e a congregação: veem a linha, sem lançar nem estornar
  const ENTRADAS = [{ id: 8001, congregacao: 12, tipo: "ENTRADA", categoria: "ANTERIOR", dia: "2027-01-25", titulo: "Saldo anterior", valor: 85000, arquivo: "extrato.pdf" }];
  for (const [nivel, item, aparelho] of [["area", "Saldo das congregações", "notebook"], ["local", "Caixa da congregação", "notebook"], ["local", "Caixa da congregação", "celular"]]) {
    const s = await abrir(nivel, aparelho, { ...R339, entradas: ENTRADAS });
    await irItem(s, "Contas e bancos", item);
    if (nivel === "area") {
      await s.page.evaluate(() => document.querySelector("#financeiroRaiz button.troca")?.click());
      await calmo(s.page);
      await s.page.keyboard.type("Vila Nova");
      await calmo(s.page);
      await s.page.keyboard.press("Enter");
      await assentar(s.page);
    }
    const t = await textoTela(s.page);
    ok(t.includes("Saldo anterior") && t.includes("+ 850,00") && !t.includes("Lançar uma entrada") && !t.includes("estornar") && !t.includes("· comprovante"),
      `${nivel}, ${aparelho}: vê a linha; sem lançar, sem estornar e sem o comprovante`, t.slice(0, 1500));
    await fechar(s, `${nivel}, ${aparelho}`);
  }

  // ================= o tesouro =================
  for (const aparelho of ["notebook", "celular"]) {
    const nome = `tesouro, ${aparelho}`;
    const s = await abrir("geral", aparelho, { agora: AGORA_TESOURO, rateioFeito: true });
    await irItem(s, "Relatórios", "Situação do tesouro");
    await abrirItem(s, ".centro", "Convenção");
    if (aparelho === "celular") await clicar(s.page, "Lançar uma entrada ou uma saída");
    const c = await cartao(s.page);
    ok(c.startsWith("Lançar uma entrada: Convenção É Uma entrada Uma saída O tipo da entrada* Outra entrada Saldo anterior Valor*") && !c.includes("Oferta de culto"),
      `${nome}: o mesmo cartão, sem a oferta de culto e as mensalidades`, c);
    const corpo = await lancar(s, TESOURO, "1.000,00");
    const avisoDoLancar = await toast(s.page);
    let t = await textoTela(s.page);
    if (aparelho === "celular" && (await cartao(s.page))) { await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click()); await calmo(s.page); t = await textoTela(s.page); }
    ok(corpo && corpo.centro === 903 && corpo.categoria === "ANTERIOR" && avisoDoLancar.includes("Entrada lançada no livro da Convenção.") && t.includes("+ 1.000,00") && t.includes("R$ 22.074,22"),
      `${nome}: lançado, com a linha nova e o saldo de R$ 21.074,22 para R$ 22.074,22`, [corpo, avisoDoLancar, t.slice(-700)]);
    if (aparelho === "celular") await clicar(s.page, "Lançar uma entrada ou uma saída");
    await clicar(s.page, "Saldo anterior", PILULAS);
    ok((await aviso(s.page)).startsWith("Já há um saldo anterior aqui: R$ 1.000,00"), `${nome}: o segundo só avisa`);
    await foto(s, `tesouro-aviso-${aparelho}`);
    await clicar(s.page, "Uma saída", PILULAS);
    ok(!(await aviso(s.page)) && (await cartao(s.page)).includes("O que foi pago*"), `${nome}: a saída, sem o aviso`);
    await fechar(s, nome);
  }

  // o livro em janeiro de 2027: o saldo anterior já lançado e as primeiras entradas; ninguém lê "saldo de abertura"
  for (const aparelho of ["notebook", "celular"]) {
    const nome = `tesouro em janeiro, ${aparelho}`;
    const s = await abrir("geral", aparelho, { agora: AGORA_TESOURO_JANEIRO, tesouroJaneiro: true, tesouroSemRateio: true });
    await irItem(s, "Relatórios", "Situação do tesouro");
    await abrirItem(s, ".centro", "Tesouro Geral");
    const t = await textoTela(s.page), linhas = await s.page.evaluate(() => document.querySelectorAll("#financeiroRaiz .abr").length);
    const partes = ["Saldo anterior", "+ 12.000,00", "devolução da conta de energia", "+ 85,00", "Internet da Sede administrativa", "− 312,40"].map((x) => t.indexOf(x));
    ok(partes.every((x, i) => x >= 0 && (!i || x > partes[i - 1])) && !linhas, `${nome}: o saldo anterior primeiro, depois as entradas e a saída, por dia`, t.slice(0, 1200));
    ok(!/abertura/i.test(await s.page.evaluate(() => document.body.innerText)), `${nome}: nada fala em saldo de abertura`);
    // sem a prova das larguras: o nome comprido do rateio já saía com reticências no livro do tesouro, antes da #339
    await foto(s, `tesouro-${aparelho}`);
    await fechar(s, nome);
  }

  // ================= os departamentos =================
  {
    const s = await abrir("geral", "notebook", { agora: AGORA_DEPARTAMENTOS });
    await irItem(s, "Contas e bancos", "Deptos. e secretarias");
    await abrirItem(s, ".centro", "União de Mocidade");
    const corpo = await lancar(s, CENTROS, "850,00");
    ok(corpo && corpo.centro === 32 && corpo.categoria === "ANTERIOR" && (await textoTela(s.page)).includes("Saldo anterior"), "departamento: o saldo anterior sem de onde veio", corpo);
    await clicar(s.page, "Todos os departamentos");
    await assentar(s.page);
    const t = await textoTela(s.page);
    ok(t.includes("Nos departamentos e secretarias R$ 21.260,50") && t.includes("Entrou em janeiro R$ 4.680,00 4 entradas, fora o saldo anterior"), "departamento: no saldo de agora, e fora do \"Entrou em janeiro\"", t.slice(0, 400));
    await fechar(s, "departamento, notebook");
  }

  // ================= o contador =================
  for (const aparelho of ["notebook", "celular"]) {
    const s = await abrir("geral", aparelho, { saldoAnterior: 2600 });
    await irItem(s, "Relatórios", "Para o contador");
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => /^Mandar o pacote/.test(x.textContent.trim())); if (b) b.click(); });
    await assentar(s.page);
    const t = await textoTela(s.page);
    ok(/Superávit do período R\$ 1\.498\.400,00 Saldo anterior \(não é receita\) R\$ 2\.600,00/.test(t), `contador, ${aparelho}: o saldo anterior à parte, debaixo do superávit`, t.slice(0, 1200));
    await semCortes(ok, s.page, `contador, ${aparelho}`);
    await foto(s, `contador-${aparelho}`);
    await fechar(s, `contador, ${aparelho}`);
  }
};
