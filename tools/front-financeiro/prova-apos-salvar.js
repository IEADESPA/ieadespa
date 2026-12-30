// prova-apos-salvar.js — a #326 em "Lançar dízimos e ofertas": entre o "Salvar" e a chegada da planilha nova, a folha salva não reaparece aberta e sem o
// valor, o botão continua travado e o que se digita na folha seguinte não se perde. A volta da planilha demora 1,5 s (opcoes.demora), como na
// homologação. Chamada pelo navegador.js (SO=apossalvar), que passa as ferramentas; a API simulada é a de dados-lancamentos.js.
"use strict";

module.exports = async function provarAposSalvar({ abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, clicar }) {
  const P = "/api/financeiro/lancamentos", DEMORA = 1500;

  // `quem` diz o botão pelo começo do texto; toca sem esperar a tela acalmar, senão a planilha nova chegaria antes da conferência
  const botao = (page, quem) => page.evaluate((c) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.offsetParent !== null && x.textContent.replace(/\s+/g, " ").trim().startsWith(c)); return b ? { texto: b.textContent.replace(/\s+/g, " ").trim(), travado: b.disabled } : null; }, quem);
  const tocar = (page, quem) => page.evaluate((c) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.offsetParent !== null && x.textContent.replace(/\s+/g, " ").trim().startsWith(c)); if (b) b.click(); return !!b; }, quem);
  const focar = (page, folha) => page.evaluate((n) => { const e = document.querySelector(`#financeiroRaiz [data-quem="${n}"]`); if (e) e.focus(); return !!e; }, folha);
  const linha = (page, folha) => page.evaluate((n) => {
    const l = document.querySelector(`#financeiroRaiz [data-folha="${n}"]`);
    return l && { quem: l.querySelector("input[data-quem]")?.value ?? null, tipo: l.querySelector("select")?.value ?? null, valor: l.querySelector("input.valor")?.value ?? null, texto: l.innerText.replace(/\s+/g, " ").trim() };
  }, folha);
  // a linha de lançar e o cartão do celular: a folha, quem deu e o valor que estão no compositor
  const compositor = (page) => page.evaluate(() => { const ve = (s) => [...document.querySelectorAll(`#financeiroRaiz ${s}`)].find((x) => x.offsetParent !== null); const q = ve("input[data-quem]"); return { folha: q?.getAttribute("data-quem") ?? null, valor: ve("input.valor:not(.vol)")?.value ?? null }; });
  const escrever = (page, t) => page.keyboard.type(t, { delay: 8 });

  async function abrirLento(disp) {
    const lento = { ligado: false };
    const s = await abrir("local", disp, { demora: (metodo, u) => (lento.ligado && metodo === "GET" && u.pathname === P ? DEMORA : 0) });
    const g = pedidos(s.api, P).length;
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Lançamentos"); if (b) b.click(); });
    await esperarPedido(s.api, P, "GET", g);
    await calmo(s.page);
    return { s, lento };
  }
  /** toca em salvar com a volta lenta e para no meio: salvo, e a planilha nova ainda não chegou */
  async function salvarEParar(s, lento, quem) {
    const n = pedidos(s.api, `${P}/salvar`, "POST").length, g = pedidos(s.api, P).length;
    lento.ligado = true;
    const tocou = await tocar(s.page, quem);
    const salvo = await esperarPedido(s.api, `${P}/salvar`, "POST", n), volta = await esperarPedido(s.api, P, "GET", g);
    await espera(200);
    return tocou && !!salvo && !!volta;
  }

  {
    const { s, lento } = await abrirLento("notebook"), pg = s.page;
    await focar(pg, 70171);
    await escrever(pg, "Paulo Teste");
    for (const x of ["d", "e", "50,00"]) { await pg.keyboard.press("Tab"); await escrever(pg, x); }
    ok(await salvarEParar(s, lento, "Salvar"), "planilha: salvou, e a planilha nova demora");
    const no = await linha(pg, 70171), b = await botao(pg, "Salvar");
    ok(no && no.quem === "Paulo Teste" && no.tipo === "DIZIMO" && no.valor === "50,00", "planilha: enquanto ela não chega, a folha salva continua com o que se digitou", no);
    ok(b && b.travado, "planilha: e o Salvar continua travado", b);
    await focar(pg, 70172);
    await escrever(pg, "Rute Teste");
    await espera(DEMORA + 300);
    await calmo(pg);
    const lancada = await linha(pg, 70171), seguinte = await linha(pg, 70172), b2 = await botao(pg, "Salvar");
    ok(lancada && lancada.quem === null && lancada.texto.includes("Paulo Teste") && lancada.texto.includes("50,00"), "planilha: chegou, e a 70.171 aparece lançada", lancada);
    ok(seguinte && seguinte.quem === "Rute Teste" && b2 && !b2.travado, "planilha: o que se digitou na 70.172 enquanto salvava ficou, e o Salvar voltou", { seguinte, b2 });
    ok((await pg.evaluate(() => document.activeElement?.getAttribute("data-quem"))) === "70172", "planilha: o cursor está na 70.172");
    await fechar(s, "#326, a planilha");
  }
  for (const disp of ["notebook", "celular"]) {
    const { s, lento } = await abrirLento(disp), pg = s.page;
    if (disp === "notebook") await clicar(pg, "Linha de lançar");
    await pg.evaluate(() => [...document.querySelectorAll("#financeiroRaiz input.valor:not(.vol)")].find((x) => x.offsetParent !== null).focus());
    await escrever(pg, "250,00");
    if (disp === "notebook") { await escrever(pg, "d"); await escrever(pg, "e"); } else { await clicar(pg, "Dízimo"); await clicar(pg, "Espécie"); }
    const antes = await compositor(pg);
    await focar(pg, Number(antes.folha));
    await escrever(pg, "Paulo Teste");
    await espera(500);
    ok(await salvarEParar(s, lento, "Lançar"), `linha de lançar, ${disp}: salvou, e a planilha nova demora`, await botao(pg, "Lançar"));
    const no = await compositor(pg), b = await botao(pg, "Lançar");
    ok(no.folha === antes.folha && no.valor === "250,00" && b && b.travado, `linha de lançar, ${disp}: até ela chegar, a folha fica como foi digitada e o botão travado`, { antes, no, b });
    await espera(DEMORA + 300);
    await calmo(pg);
    const depois = await compositor(pg), b2 = await botao(pg, "Lançar");
    ok(depois.folha !== antes.folha && !depois.valor && b2 && !b2.travado, `linha de lançar, ${disp}: chegou, a folha seguinte em branco e o botão solto`, { depois, b2 });
    await fechar(s, `#326, a linha de lançar no ${disp}`);
  }
};
