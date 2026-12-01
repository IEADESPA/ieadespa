// prova-dizimos.js — a prova do dízimo digital nas telas do Financeiro (incremento 4: r22-dizimo-digital op. 1, com o r24 na planilha) no Edge
// sem tela, com a CSP final. Chamada pelo navegador.js (SO=dizimos), que passa as ferramentas. Os dados são de mentira (dados-lancamentos.js,
// os casos `pix`): a trava com 2 Pix esperando, a folha 70.171 reservada para o Pix da Helena Prado e a 70.162 lançada do Pix da Lídia.
"use strict";

module.exports = async function provarDizimos(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/lancamentos";

  async function irLancamentos(s) {
    const antes = pedidos(s.api, P).length;
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Lançamentos"); if (b) b.click(); });
    await calmo(s.page);
    await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
  }
  async function escolherVilaNova(s) {
    await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
    await calmo(s.page);
    const antes = pedidos(s.api, P).length;
    await s.page.keyboard.type("Vila");
    await calmo(s.page);
    await s.page.keyboard.press("Enter");
    await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
  }
  const linha = (page, folha) => page.evaluate((n) => {
    const l = document.querySelector(`#financeiroRaiz [data-folha="${n}"]`);
    return l ? { classe: l.className, texto: l.innerText.replace(/\s+/g, " ").trim(), campos: l.querySelectorAll("input, select").length } : null;
  }, folha);
  const botoes = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button")].filter((b) => b.offsetParent !== null)
    .map((b) => ({ texto: b.textContent.replace(/\s+/g, " ").trim(), desligado: b.disabled })));
  const totais = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .totais .tot")].map((t) => t.innerText.replace(/\s+/g, " ").trim()));

  // ================= a Geral lançando por Vila Nova, com 2 Pix esperando (r24 geral) =================
  let s = await abrir("geral", "notebook", { pix: "trava" });
  let { page, api } = s;
  await irLancamentos(s);
  await escolherVilaNova(s);
  let t = await textoTela(page);
  ok(t.includes("Há 2 dízimos digitais para ligar. A planilha fica aberta; só não se salva antes de ligar. Vila Nova não ligou e trouxe o bloco."),
    "geral: o aviso amarelo do r24 (a planilha aberta, só não se salva)", t.slice(0, 300));
  let bs = await botoes(page);
  ok(bs.some((b) => b.texto === "Ligar agora" && !b.desligado), "geral: o botão \"Ligar agora\" no aviso", bs.map((b) => b.texto));
  ok(bs.some((b) => b.texto === "Salvar: ligue antes" && b.desligado) && !bs.some((b) => b.texto === "Salvar (Ctrl + S)"), "geral: \"Salvar: ligue antes\" desligado, no lugar do Salvar");
  let l162 = await linha(page, 70162);
  ok(l162 && l162.texto.includes("Lídia Martins") && l162.texto.includes("Pix ligado"), "geral: a 70.162 que veio do Pix leva o chip \"Pix ligado\"", l162);
  let l171 = await linha(page, 70171);
  ok(l171 && l171.texto.includes("Helena Prado") && l171.texto.includes("Pix ligado") && l171.texto.includes("Dízimo") && l171.texto.includes("Pix") && l171.texto.includes("350,00")
    && l171.campos === 0, "geral: a 70.171 reservada vem preenchida com o Pix (nada a digitar no nome e no valor)", l171);
  let tot = await totais(page);
  ok(tot[0] === "Dízimos R$ 1.554,00 com a 70.161 e a 70.162", "geral: os totais já contam a folha do Pix (R$ 350,00)", tot);
  // a planilha fica aberta para preencher (a 70.161 pelo teclado), mas Ctrl + S não salva
  await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz [data-quem="70161"]'); if (e) e.focus(); });
  await page.keyboard.type("Carl", { delay: 8 });
  await espera(400);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab"); await page.keyboard.type("d");
  await page.keyboard.press("Tab"); await page.keyboard.type("e");
  await page.keyboard.press("Tab"); await page.keyboard.type("250,00", { delay: 8 });
  const antesS = pedidos(api, `${P}/salvar`, "POST").length;
  await page.keyboard.down("Control"); await page.keyboard.press("s"); await page.keyboard.up("Control");
  await espera(400);
  ok(pedidos(api, `${P}/salvar`, "POST").length === antesS, "geral: com a 70.161 digitada, Ctrl + S não salva com Pix esperando");
  await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz [data-quem="70161"]'); if (e) e.focus(); });
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  await fechar(s, "geral com Pix esperando");
  // trocar de congregação com a folha do Pix na tela: nada foi digitado, nada se perde (sem o aviso de troca)
  s = await abrir("geral", "notebook", { pix: "trava" });
  ({ page, api } = s);
  await irLancamentos(s);
  await escolherVilaNova(s);
  await page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(page);
  await page.keyboard.type("Cidade");
  await calmo(page);
  await page.keyboard.press("Enter");
  await calmo(page);
  t = await textoTela(page);
  ok(!t.includes("digitada e não salva") && !t.includes("digitadas e não salvas"), "geral: a folha do Pix não conta como digitada (trocar não pergunta)");
  await fechar(s, "geral trocando de congregação");

  // ================= a congregação, com o Pix já ligado à 70.171 (sem trava) =================
  s = await abrir("local", "notebook", { pix: "ligada" });
  ({ page, api } = s);
  await irLancamentos(s);
  t = await textoTela(page);
  ok(!t.includes("dízimos digitais para ligar") && !t.includes("dízimo digital para ligar"), "local: sem Pix esperando, sem o aviso");
  bs = await botoes(page);
  ok(bs.some((b) => b.texto === "Salvar (Ctrl + S)" && !b.desligado), "local: o Salvar de sempre");
  l171 = await linha(page, 70171);
  ok(l171 && l171.texto.includes("Helena Prado") && l171.texto.includes("Pix ligado") && l171.texto.includes("Este mês") && l171.texto.includes("Mês posterior"),
    "local: a 70.171 preenchida, com o \"Referente a\" para escolher", l171);
  // a 70.161 pelo teclado e Salvar: vão a 70.161 e a 70.171 (esta só com a folha e o "Referente a")
  await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz [data-quem="70161"]'); if (e) e.focus(); });
  await page.keyboard.type("Carl", { delay: 8 });
  await espera(400);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab"); await page.keyboard.type("d");
  await page.keyboard.press("Tab"); await page.keyboard.type("e");
  await page.keyboard.press("Tab"); await page.keyboard.type("250,00", { delay: 8 });
  const antesP = pedidos(api, `${P}/salvar`, "POST").length;
  await clicar(page, "Salvar (Ctrl + S)");
  const ped = await esperarPedido(api, `${P}/salvar`, "POST", antesP);
  const l71 = ped && ped.corpo && ped.corpo.linhas.find((x) => x.folha === 70171);
  ok(ped && ped.corpo.linhas.map((x) => x.folha).join(",") === "70161,70171" && JSON.stringify(l71) === JSON.stringify({ folha: 70171, referente: "ESTE_MES" }),
    "local: Salvar manda a 70.171 só com a folha e o \"Referente a\" (o servidor preenche com o Pix)", ped && ped.corpo.linhas);
  await calmo(page);
  await espera(300);
  l171 = await linha(page, 70171);
  ok(l171 && l171.texto.includes("Helena Prado") && l171.texto.includes("Pix ligado") && l171.texto.includes("350,00") && !l171.texto.includes("Este mês"),
    "local: depois de salvar, a 70.171 lançada com o chip", l171);
  await fechar(s, "local com o Pix ligado");

  // ================= o celular da Geral, com 2 Pix esperando =================
  s = await abrir("geral", "celular", { pix: "trava" });
  ({ page, api } = s);
  await irLancamentos(s);
  await escolherVilaNova(s);
  t = await textoTela(page);
  ok(t.includes("Há 2 dízimos digitais para ligar."), "celular: o aviso", t.slice(0, 200));
  bs = await botoes(page);
  ok(bs.some((b) => b.texto === "Ligar" && !b.desligado) && bs.some((b) => /^Lançar: ligue antes$/.test(b.texto) && b.desligado), "celular: \"Ligar\" e o \"Lançar: ligue antes\" desligado",
    bs.map((b) => b.texto));
  await fechar(s, "celular da Geral com Pix esperando");
};
