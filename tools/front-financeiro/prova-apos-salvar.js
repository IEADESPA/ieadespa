// prova-apos-salvar.js — "Lançar dízimos e ofertas" enquanto grava e lê a planilha de novo (#326) e o dia escolhido (#329). As respostas demoram
// (opcoes.demora), como na homologação. A regra: até a planilha nova chegar, a tela fica travada, com "Salvando…", e a folha fica como foi digitada;
// ninguém digita, nada se perde e nenhum valor sai cortado; só no fim o cursor vai para a próxima folha. Vale para salvar, corrigir e desfazer.
// Chamada pelo navegador.js (SO=apossalvar), que passa as ferramentas; a API simulada é a de dados-lancamentos.js.
"use strict";

module.exports = async function provarAposSalvar({ abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, clicar }) {
  const P = "/api/financeiro/lancamentos", SALVAR = `${P}/salvar`, DEMORA = 1500;

  // toca sem esperar a tela acalmar, senão a planilha nova chegaria antes da conferência
  const tocar = (page, quem) => page.evaluate((c) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.offsetParent !== null && x.textContent.replace(/\s+/g, " ").trim().startsWith(c)); if (b) b.click(); return !!b; }, quem);
  const focar = (page, folha) => page.evaluate((n) => { const e = document.querySelector(`#financeiroRaiz [data-quem="${n}"]`); if (e) e.focus(); return !!e; }, folha);
  const abrirFolha = (page, folha) => page.evaluate((n) => document.querySelector(`#financeiroRaiz button[data-folha="${n}"]`).click(), folha);
  const linha = (page, folha) => page.evaluate((n) => {
    const l = document.querySelector(`#financeiroRaiz [data-folha="${n}"]`);
    return l && { quem: l.querySelector("input[data-quem]")?.value ?? null, tipo: l.querySelector("select")?.value ?? null, valor: l.querySelector("input.valor")?.value ?? null, texto: l.innerText.replace(/\s+/g, " ").trim() };
  }, folha);
  // a linha de lançar e o cartão do celular: a folha e o valor que estão no compositor
  const compositor = (page) => page.evaluate(() => { const ve = (s) => [...document.querySelectorAll(`#financeiroRaiz ${s}`)].find((x) => x.offsetParent !== null); const q = ve("input[data-quem]"); return { folha: q?.getAttribute("data-quem") ?? null, valor: ve("input.valor:not(.vol)")?.value ?? null }; });
  /** os campos e botões da tela que ainda aceitam alguma coisa, e se o botão de gravar diz "Salvando…" */
  const trava = (page) => page.evaluate(() => {
    const ve = (s) => [...document.querySelectorAll("#financeiroRaiz .lancamentos " + s)].filter((x) => x.offsetParent !== null);
    const soltos = ["input", "select", "textarea", "button"].flatMap(ve).filter((x) => !x.matches(":disabled")).map((x) => (x.getAttribute("aria-label") || x.textContent || x.className).trim().slice(0, 30));
    return { soltos, salvando: ve("button").some((b) => b.textContent.trim() === "Salvando…") };
  });
  const travada = (t) => t.soltos.length === 0 && t.salvando;
  const solta = (t) => t.soltos.length > 0 && !t.salvando;
  const foco = (page) => page.evaluate(() => { const e = document.activeElement; return { quem: e?.getAttribute("data-quem") ?? null, valor: !!e?.classList.contains("valor"), id: e?.id || null }; });
  const escrever = (page, t) => page.keyboard.type(t, { delay: 8 });
  const ctrlS = async (page) => { await page.keyboard.down("Control"); await page.keyboard.press("s"); await page.keyboard.up("Control"); };
  const noServidor = (s, folha) => s.api.estado.lancamentos.lancamentos.filter((l) => l.folha === folha).map((l) => ({ valor: l.valor, nome: l.nome, dia: l.dia }));
  const campoDoRotulo = (page, rotulo, valor) => page.evaluate((r, v) => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith(r)).querySelector("input, textarea"); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }, rotulo, valor);

  /** abre Lançamentos; `lento.quando(metodo, caminho)` diz o que demora */
  async function abrirLento(nivel, disp, opcoes = {}) {
    const lento = { quando: null };
    const s = await abrir(nivel, disp, { ...opcoes, demora: (metodo, u) => (lento.quando && lento.quando(metodo, u.pathname) ? DEMORA : 0) });
    const g = pedidos(s.api, P).length;
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Lançamentos"); if (b) b.click(); });
    await esperarPedido(s.api, P, "GET", g);
    await calmo(s.page);
    return { s, lento, pg: s.page };
  }
  const aPlanilha = (metodo, caminho) => metodo === "GET" && caminho === P;
  async function folhaInteira(pg, folha, quem, valor) {
    await focar(pg, folha);
    await escrever(pg, quem);
    for (const x of ["d", "e", valor]) { await pg.keyboard.press("Tab"); await escrever(pg, x); }
  }
  /** a Geral escolhe uma congregação no seletor */
  async function escolher(pg, nome) {
    await pg.evaluate(() => document.querySelector("#financeiroRaiz button.troca").click());
    await calmo(pg);
    await escrever(pg, nome);
    await calmo(pg);
    await pg.keyboard.press("Enter");
    await espera(300);
    await calmo(pg);
  }
  /** toca em salvar com a volta lenta e para no meio: salvo, e a planilha nova ainda não chegou */
  async function salvarEParar(s, lento, quem) {
    const n = pedidos(s.api, SALVAR, "POST").length, g = pedidos(s.api, P).length;
    lento.quando = aPlanilha;
    const tocou = await tocar(s.page, quem);
    const salvo = await esperarPedido(s.api, SALVAR, "POST", n), volta = await esperarPedido(s.api, P, "GET", g);
    await espera(200);
    return tocou && !!salvo && !!volta;
  }
  async function salvar(s, quem = "Salvar") {
    const n = pedidos(s.api, SALVAR, "POST").length;
    await tocar(s.page, quem);
    const p = await esperarPedido(s.api, SALVAR, "POST", n);
    await espera(200);
    await calmo(s.page);
    return p;
  }
  const chegar = async (pg) => { await espera(DEMORA + 300); await calmo(pg); };

  // a planilha: a trava, e o R$ 150,00 que virava R$ 15,00 quando o cursor pulava no meio da digitação
  {
    const { s, lento, pg } = await abrirLento("local", "notebook");
    await folhaInteira(pg, 70171, "Paulo Teste", "50,00");
    ok(await salvarEParar(s, lento, "Salvar"), "planilha: salvou, e a planilha nova demora");
    const no = await linha(pg, 70171), t = await trava(pg);
    ok(no && no.quem === "Paulo Teste" && no.tipo === "DIZIMO" && no.valor === "50,00", "planilha: enquanto ela não chega, a folha salva continua com o que se digitou", no);
    ok(travada(t), "planilha: tudo travado, com “Salvando…”", t);
    const n = pedidos(s.api, SALVAR, "POST").length;
    await focar(pg, 70172);
    await escrever(pg, "Rute Teste");
    await ctrlS(pg);
    const meio = await linha(pg, 70172);
    ok(!meio || !meio.quem, "planilha: nada se digita na folha seguinte enquanto salva", meio);
    ok(pedidos(s.api, SALVAR, "POST").length === n, "planilha: nem o Ctrl + S manda de novo");
    await chegar(pg);
    const lancada = await linha(pg, 70171), t2 = await trava(pg), f = await foco(pg);
    ok(lancada && lancada.quem === null && lancada.texto.includes("Paulo Teste") && lancada.texto.includes("50,00"), "planilha: chegou, e a 70.171 aparece lançada", lancada);
    ok(f.quem === "70172" && solta(t2), "planilha: destravou, com o cursor na 70.172", { f, t2 });
    lento.quando = null;
    await folhaInteira(pg, 70172, "Rute Teste", "150,00");
    await salvar(s);
    const g = noServidor(s, 70172);
    ok(g.length === 1 && g[0].valor === 15000 && g[0].nome === "Rute Teste", "planilha: a 70.172 gravou R$ 150,00", g);
    await fechar(s, "#326, a planilha");
  }
  // quem digita depressa, sem olhar: o Tab e o Enter não levam ao menu, nada entra, e o cursor está na próxima quando destrava
  {
    const { s, lento, pg } = await abrirLento("local", "notebook");
    await folhaInteira(pg, 70171, "Paulo Teste", "50,00");
    await salvarEParar(s, lento, "Salvar");
    await escrever(pg, "Rute Teste");
    for (const x of ["d", "e", "15"]) { await pg.keyboard.press("Tab"); await escrever(pg, x); }
    await pg.keyboard.press("Enter");
    await chegar(pg);
    const f = await foco(pg), l = await linha(pg, 70172);
    ok(l && !l.quem && !l.valor && f.quem === "70172", "digitar depressa enquanto salva: continua em Lançamentos, nada entra pela metade, e o cursor vai para a 70.172", { f, l });
    await fechar(s, "#326, digitar depressa");
  }
  // quem foi para a busca do alto enquanto salvava continua nela
  {
    const { s, lento, pg } = await abrirLento("local", "notebook");
    await folhaInteira(pg, 70171, "Paulo Teste", "50,00");
    await salvarEParar(s, lento, "Salvar");
    await pg.focus("#campoBuscaGlobal");
    await escrever(pg, "Ma");
    await chegar(pg);
    const f = await foco(pg);
    ok(/^campoBusca/.test(f.id || ""), "o cursor não sai da busca do alto quando a planilha chega", f);
    await fechar(s, "#326, a busca do alto");
  }
  for (const disp of ["notebook", "celular"]) {
    const { s, lento, pg } = await abrirLento("local", disp);
    if (disp === "notebook") await clicar(pg, "Linha de lançar");
    await pg.evaluate(() => [...document.querySelectorAll("#financeiroRaiz input.valor:not(.vol)")].find((x) => x.offsetParent !== null).focus());
    await escrever(pg, "250,00");
    if (disp === "notebook") { await escrever(pg, "d"); await escrever(pg, "e"); } else { await clicar(pg, "Dízimo"); await clicar(pg, "Espécie"); }
    const antes = await compositor(pg);
    await focar(pg, Number(antes.folha));
    await escrever(pg, "Paulo Teste");
    await espera(500);
    ok(await salvarEParar(s, lento, "Lançar"), `linha de lançar, ${disp}: salvou, e a planilha nova demora`);
    const no = await compositor(pg), t = await trava(pg);
    ok(no.folha === antes.folha && no.valor === "250,00" && travada(t), `linha de lançar, ${disp}: até ela chegar, a folha fica como foi digitada, e tudo travado`, { antes, no, t });
    await chegar(pg);
    const depois = await compositor(pg), t2 = await trava(pg), f = await foco(pg);
    ok(depois.folha !== antes.folha && !depois.valor && solta(t2) && f.valor, `linha de lançar, ${disp}: chegou, a folha seguinte em branco com o cursor no valor`, { depois, t2, f });
    await fechar(s, `#326, a linha de lançar no ${disp}`);
  }
  // o servidor falhou: destrava, com o digitado e o cursor onde estavam
  {
    const { s, lento, pg } = await abrirLento("local", "notebook");
    await folhaInteira(pg, 70171, "Paulo Teste", "50,00");
    const real = s.api.responder;
    s.api.responder = (m, u, c) => (m === "POST" && u.pathname === SALVAR ? { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } } : real(m, u, c));
    lento.quando = (m) => m === "POST";
    await ctrlS(pg);
    await espera(300);
    const t = await trava(pg);
    ok(travada(t), "a gravação demorando: tudo travado, com “Salvando…”", t);
    await chegar(pg);
    const l = await linha(pg, 70171), f = await foco(pg), t2 = await trava(pg);
    ok(l && l.quem === "Paulo Teste" && l.valor === "50,00" && f.valor && solta(t2), "a gravação falhou: o digitado fica, a tela destrava e o cursor volta ao valor", { l, f, t2 });
    await fechar(s, "#326, a gravação que falha");
  }
  // corrigir (a congregação) e desfazer (a Geral): a mesma trava, do pedido até a planilha nova
  for (const disp of ["notebook", "celular"]) {
    const { s, lento, pg } = await abrirLento("local", disp);
    await abrirFolha(pg, 70165);
    await calmo(pg);
    await clicar(pg, "Corrigir");
    await campoDoRotulo(pg, "Valor", "350,00");
    await campoDoRotulo(pg, "Motivo da correção", "digitei errado");
    lento.quando = (m, c) => c === `${P}/corrigir` || aPlanilha(m, c);
    await tocar(pg, "Salvar a correção");
    await espera(400);
    const t1 = await trava(pg);
    await espera(DEMORA);
    const t2 = await trava(pg);
    ok(travada(t1) && travada(t2), `corrigir, ${disp}: tudo travado no pedido e até a planilha nova`, { t1, t2 });
    await chegar(pg);
    const l = await linha(pg, 70165), t3 = await trava(pg);
    ok(l && l.texto.includes("350,00") && solta(t3), `corrigir, ${disp}: chegou, com o valor novo, e destravou`, { l, t3 });
    await fechar(s, `#326, corrigir no ${disp}`);
  }
  {
    const { s, lento, pg } = await abrirLento("geral", "notebook");
    await escolher(pg, "Vila");
    await abrirFolha(pg, 70168);
    await calmo(pg);
    await campoDoRotulo(pg, "Motivo", "a folha não estava rasgada");
    lento.quando = (m, c) => c === "/api/financeiro/blocos/desfazer-folha" || aPlanilha(m, c);
    await tocar(pg, "Desfazer a marcação");
    await espera(400);
    const t1 = await trava(pg);
    await espera(DEMORA);
    const t2 = await trava(pg);
    ok(travada(t1) && travada(t2), "desfazer, na Geral: tudo travado no pedido e até a planilha nova", { t1, t2 });
    await chegar(pg);
    const t3 = await trava(pg);
    ok(solta(t3), "desfazer, na Geral: destravou", t3);
    await fechar(s, "#326, desfazer");
  }

  // #329: o dia escolhido continua até a pessoa mudar, trocar de congregação ou sair da tela
  const dia = (pg) => pg.evaluate(() => document.querySelector("#financeiroRaiz input[type=date]")?.value ?? null);
  const porDia = async (pg, d) => { await pg.evaluate((v) => { const i = document.querySelector("#financeiroRaiz input[type=date]"); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); }, d); await calmo(pg); };
  {
    const fx = (de, ini) => ({ saidaId: de, blocoId: (de - 1) / 50, bloco: (de - 1) / 50, de: ini, ate: de + 49, aberta: true, blocoDe: de, blocoAte: de + 49 });
    const { s, pg } = await abrirLento("local", "notebook", { maisBlocos: [fx(71001, 71001)] });
    ok((await dia(pg)) === "2026-12-02", "o dia: vem com hoje", await dia(pg));
    await folhaInteira(pg, 70171, "Paulo Teste", "50,00");
    await salvar(s);
    ok((await dia(pg)) === "2026-12-02", "o dia: quem não escolheu continua com hoje", await dia(pg));
    await porDia(pg, "2026-12-01");
    await folhaInteira(pg, 70172, "Rute Teste", "30,00");
    await salvar(s);
    ok((await dia(pg)) === "2026-12-01", "o dia: o escolhido continua depois de Salvar", await dia(pg));
    await folhaInteira(pg, 70173, "Ana Teste", "40,00");
    await salvar(s);
    ok(noServidor(s, 70172)[0]?.dia === "2026-12-01" && noServidor(s, 70173)[0]?.dia === "2026-12-01", "o dia: o 2º lote grava no dia escolhido", [noServidor(s, 70172), noServidor(s, 70173)]);
    await clicar(pg, "Trocar de bloco");
    await pg.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .trocar [role=option]")].find((e) => e.textContent.includes("71.001")).click());
    await espera(300);
    await calmo(pg);
    ok((await dia(pg)) === "2026-12-01", "o dia: continua ao trocar de bloco", await dia(pg));
    await porDia(pg, "2026-12-02");
    await folhaInteira(pg, 71001, "Rute Teste", "30,00");
    await salvar(s);
    ok((await dia(pg)) === "2026-12-02" && noServidor(s, 71001)[0]?.dia === "2026-12-02", "o dia: muda quando a pessoa muda", await dia(pg));
    await fechar(s, "#329, o dia na planilha");
  }
  {
    const { s, pg } = await abrirLento("local", "celular");
    await porDia(pg, "2026-12-01");
    await pg.evaluate(() => [...document.querySelectorAll("#financeiroRaiz input.valor:not(.vol)")].find((x) => x.offsetParent !== null).focus());
    // a 1ª do cartão veio marcada do mês anterior e guarda o dia dela: lança essa e depois a nova
    await escrever(pg, "250,00");
    await clicar(pg, "Dízimo");
    await clicar(pg, "Espécie");
    await focar(pg, Number((await compositor(pg)).folha));
    await escrever(pg, "Paulo Teste");
    await espera(500);
    await salvar(s, "Lançar");
    await escrever(pg, "80,00");
    await clicar(pg, "Oferta de culto");
    await clicar(pg, "Espécie");
    const { folha } = await compositor(pg);
    await salvar(s, "Lançar");
    ok(noServidor(s, Number(folha))[0]?.dia === "2026-12-01" && (await dia(pg)) === "2026-12-01", "o dia, celular: grava no escolhido e ele continua", { folha, no: noServidor(s, Number(folha)), dia: await dia(pg) });
    await fechar(s, "#329, o dia no celular");
  }
  {
    const { s, pg } = await abrirLento("geral", "notebook");
    await escolher(pg, "Vila");
    await porDia(pg, "2026-12-01");
    await escolher(pg, "Cidade");
    ok((await dia(pg)) === "2026-12-02", "o dia: outra congregação começa com hoje", await dia(pg));
    await fechar(s, "#329, o dia na Geral");
  }
};
