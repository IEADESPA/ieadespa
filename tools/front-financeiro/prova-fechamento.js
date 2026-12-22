// prova-fechamento.js — a prova do Fechamento do mês pelo Conselho Fiscal (parte 11b, issue #135: r28-fechamento, com o "reabrir" da r27) no Edge
// sem tela, com a CSP final. Chamada pelo navegador.js (SO=fechamento), que passa as ferramentas. Os dados são de mentira (dados-fechamento.js).
// Prova o que cada nível vê (o Conselho Fiscal confere, a Geral pede a correção, a congregação corrige o problema, a área acompanha), no notebook e
// no celular, o que a tela manda ao servidor (a conferência, o problema, o pedido de correção, os votos, a data do Ministério), as recusas na tela
// antes de mandar e que o título com HTML fica texto.
"use strict";
const { AGORA_FECHAMENTO } = require("./dados-fechamento.js");

module.exports = async function provarFechamento(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/fechamento";
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function irMenu(s) {
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Tesouraria do dia a dia"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    const antes = pedidos(s.api, P).length;
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Fechamento do mês"); if (b) b.click(); });
    await calmo(s.page);
    await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
  }
  const abrirCena = async (perfil, disp, cena, extra = {}) => {
    const s = await abrir(perfil, disp, { fechamento: cena, agora: AGORA_FECHAMENTO[cena], ...extra });
    await irMenu(s);
    return s;
  };
  /** clica no botão do conteúdo cujo texto começa com `comeco` */
  const clicarComeco = (page, comeco) => page.evaluate((x) => {
    const b = [...document.querySelectorAll("#financeiroRaiz button")].find((e) => e.textContent.replace(/\s+/g, " ").trim().startsWith(x) && e.offsetParent !== null);
    if (b) b.click();
    return !!b;
  }, comeco).then(async (r) => { await calmo(page); await espera(150); await calmo(page); return r; });
  async function escrever(page, seletor, texto) {
    const el = await page.$(`#financeiroRaiz ${seletor}`);
    if (!el) return false;
    await el.click({ clickCount: 3 });
    await page.keyboard.press("Backspace");
    if (texto) await el.type(texto, { delay: 4 });
    await calmo(page);
    return true;
  }
  const posts = (api, acao) => pedidos(api, `${P}/${acao}`, "POST");

  // ===== o Conselho Fiscal: a auditoria (notebook) =====
  let s = await abrirCena("conselho", "notebook", "auditoria");
  let t = await textoTela(s.page);
  ok(/Auditoria de novembro: nota por nota/.test(t) && /quinta, 19\/11\/2026, 20h10/.test(t) && /Novembro aberto/.test(t), "conselho: o título, o dia e a hora, o mês aberto", t.slice(0, 200));
  ok(/Notas de novembro 186/.test(t) && /Travadas 141/.test(t) && /Esperando você 23 das 45 em conferência/.test(t) && /Pedido de correção 1 a Tesouraria Geral pediu/.test(t),
    "conselho: os 4 números do desenho (186, 141, 23 das 45, 1 pedido)", t.slice(0, 600));
  ok(/Esperando você \(23\)/.test(t) && /\+ 17 notas · as mais novas primeiro/.test(t), "conselho: a fila com 6 à vista e o resto");
  ok(/Cada nota trava quando 2 dos 3 conselheiros conferem\./.test(t), "conselho: o aviso da regra");
  // D1-5 (ele, 10/12): sem os 2 atalhos a mais do rodapé, como o desenho (o número do alto abre o pedido; o Relatório do mês leva a reabrir)
  ok(!/Pedido de correção: Sede administrativa · conta de luz ›/.test(t) && !/Outubro fechado · reabrir ›/.test(t)
    && !(await s.page.$("#financeiroRaiz .atalhos")), "conselho: sem os atalhos do rodapé fora do desenho", t.slice(-300));
  const linhas = await s.page.$$eval("#financeiroRaiz .lin-fila", (L) => L.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  ok(linhas.length === 6 && /^19\/11 Cidade Jardim · 2º repasse/.test(linhas[0]) && /Bela Vista · conserto do portão despesa R\$ 680,00 1 de 3/.test(linhas[2]), "conselho: as 6 linhas da fila, como o desenho", linhas);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .lin-fila")][2]; if (b) b.click(); });
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Bela Vista · conserto do portão 1 de 3 R\$ 680,00 despesa/.test(t) && /Dia quarta, 18\/11\/2026/.test(t) && /Lançada por Márcia Lopes · tesouraria de Bela Vista/.test(t)
    && /recibo-portao-233\.pdf/.test(t), "conselho: a nota aberta (o valor, o dia, quem lançou, o comprovante)", t.slice(200, 900));
  ok(/Ana Lúcia Ramos conselheiro conferiu · 18\/11 21h40/.test(t) && /Paulo Mendes \(você\) conselheiro falta a sua/.test(t) && /Sérgio Lopes conselheiro ainda não/.test(t),
    "conselho: as 3 conferências (a Ana conferiu, falta a sua, o Sérgio ainda não)");
  ok(/Com a sua conferência, são 2 de 3: a nota trava, e ninguém mais muda\./.test(t), "conselho: o texto de baixo do cartão");
  // o comprovante abre pelo endereço curto
  await clicar(s.page, "Abrir ›");
  ok(!!(await esperarPedido(s.api, `${P}/comprovante`, "GET", 0)), "conselho: o \"Abrir\" pede o endereço do comprovante", pedidos(s.api, `${P}/comprovante`).slice(-1)[0]);
  // o filtro das entradas
  await clicar(s.page, "Entradas");
  let vistas = await s.page.$$eval("#financeiroRaiz .lin-fila", (L) => L.map((x) => x.querySelector(".t").textContent));
  ok(vistas.length === 2 && vistas.every((x) => /repasse|Inscrições/.test(x)), "conselho: o filtro Entradas mostra só as entradas", vistas);
  await clicarComeco(s.page, "Entradas");
  await clicar(s.page, "Todas");
  // conferir: a Bela Vista trava (o servidor de mentira aplica a regra)
  let antes = posts(s.api, "conferir").length;
  await clicar(s.page, "Conferi: está certa");
  let ped = await esperarPedido(s.api, `${P}/conferir`, "POST", antes);
  ok(ped && ped.corpo.nota === "M233" && ped.corpo.voto === "CONFERE" && ped.corpo.motivo === undefined, "conselho: \"Conferi\" manda a nota e o voto, sem motivo", ped && ped.corpo);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Esperando você \(22\)/.test(t) && /Travadas 142/.test(t), "conselho: depois de conferir, a fila diminui e a nota trava", t.slice(0, 500));
  // o problema: sem escrever, a tela recusa e nada vai ao servidor
  antes = posts(s.api, "conferir").length;
  await clicar(s.page, "Tem um problema");
  await clicar(s.page, "Mandar o problema à tesouraria");
  t = await textoTela(s.page);
  ok(/Escreva qual é o problema: a tesouraria corrige antes de travar\./.test(t) && posts(s.api, "conferir").length === antes, "conselho: o problema sem o motivo não vai");
  await escrever(s.page, "textarea", "Falta a foto da conta.");
  await clicar(s.page, "Mandar o problema à tesouraria");
  ped = await esperarPedido(s.api, `${P}/conferir`, "POST", antes);
  ok(ped && ped.corpo.voto === "PROBLEMA" && ped.corpo.motivo === "Falta a foto da conta.", "conselho: o problema vai com o motivo", ped && ped.corpo);
  // o número do pedido de correção abre o pedido
  antes = pedidos(s.api, `${P}/nota`).length;
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.numero")].find((x) => /Pedido de correção/.test(x.textContent)); if (b) b.click(); });
  ped = await esperarPedido(s.api, `${P}/nota`, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(ped && ped.busca.id === "M9" && ped.busca.nivel === "conselho" && /Pedido de correção: Sede administrativa · conta de luz/.test(t), "conselho: o número do pedido abre o pedido de correção", ped && ped.busca);
  await fechar(s, "conselho, auditoria, notebook");

  // ===== o Conselho Fiscal: a auditoria (celular) =====
  s = await abrirCena("conselho", "celular", "auditoria");
  t = await textoTela(s.page);
  ok(/1 de 23 esperando você/.test(t) && /Cidade Jardim · 2º repasse: dízimos e ofertas/.test(t) && /Conferi: está certa/.test(t) && /Com a sua conferência, são 2 de 3: a nota trava\./.test(t),
    "conselho, celular: a nota da vez, com os botões", t.slice(0, 400));
  ok(!/Notas de novembro/.test(t), "conselho, celular: sem os 4 números (como o desenho)");
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.volta"); if (b) b.click(); });
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Esperando você \(23\)/.test(t) && (await s.page.$$("#financeiroRaiz .lin-fila")).length === 23, "conselho, celular: o voltar mostra a lista inteira");
  // os filtros da fila (o que o notebook tem; a regra dele de 11/12: toda função do notebook vai ao celular)
  await clicar(s.page, "Entradas");
  vistas = await s.page.$$eval("#financeiroRaiz .lin-fila", (L) => L.map((x) => x.querySelector(".t").textContent));
  ok(vistas.length === 2 && vistas.every((x) => /repasse|Inscrições/.test(x)), "conselho, celular: o filtro Entradas mostra só as entradas (como no notebook)", vistas);
  await clicar(s.page, "Todas");
  ok((await s.page.$$("#financeiroRaiz .lin-fila")).length === 23, "conselho, celular: Todas volta às 23");
  await fechar(s, "conselho, auditoria, celular");

  // ===== o Conselho Fiscal confere o pedido de correção =====
  s = await abrirCena("conselho", "notebook", "correcao");
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.numero")].find((x) => /Pedido de correção/.test(x.textContent)); if (b) b.click(); });
  await calmo(s.page); await espera(200); await calmo(s.page);
  t = await textoTela(s.page);
  ok(/pedido por João da Silva \(Tesouraria Geral\) em 20\/11, 10h32 · sexta, 20\/11\/2026, 19h00/.test(t) && /Antes R\$ 1\.248,60/.test(t) && /Depois R\$ 1\.284,60/.test(t) && /\+ R\$ 36,00/.test(t),
    "correção: o antes, o depois e a diferença", t.slice(0, 500));
  ok(/A justificativa de João da Silva: “Erro de digitação/.test(t) && /1 de 3 aceitou/.test(t) && /aceitou · 20\/11 18h12/.test(t) && /falta o seu/.test(t), "correção: a justificativa e os votos");
  ok(/16\/11 09h20 João da Silva lançou: R\$ 1\.248,60/.test(t) && /19\/11 21h15 Sérgio Lopes conferiu\. Travada \(2 de 3\)/.test(t) && /Com o 2º aceite, a nota fica com R\$ 1\.284,60\./.test(t),
    "correção: a trilha com a trava na conferência e o texto do 2º aceite");
  antes = posts(s.api, "votar-correcao").length;
  await clicar(s.page, "Não aceito: escrever o motivo");
  await clicar(s.page, "Mandar: não aceito");
  ok(/Escreva por que não aceita/.test(await textoTela(s.page)) && posts(s.api, "votar-correcao").length === antes, "correção: o \"não aceito\" sem motivo não vai");
  await clicar(s.page, "Cancelar");
  await clicar(s.page, "Aceito a correção");
  ped = await esperarPedido(s.api, `${P}/votar-correcao`, "POST", antes);
  await calmo(s.page);
  ok(ped && ped.corpo.id === 51 && ped.corpo.voto === "ACEITA", "correção: o aceite vai com o id do pedido", ped && ped.corpo);
  ok(/Este pedido de correção já foi decidido\./.test(await textoTela(s.page)), "correção: com o 2º aceite, o pedido está decidido");
  await fechar(s, "conselho, correção, notebook");
  s = await abrirCena("conselho", "celular", "correcao");
  await clicarComeco(s.page, "Pedido de correção: Sede administrativa");
  t = await textoTela(s.page);
  ok(/O que muda/.test(t) && /Conferir de novo/.test(t) && /Aceito a correção/.test(t), "correção, celular: o que muda e os votos", t.slice(0, 300));
  // a trilha, como no notebook (a regra dele de 11/12: o celular tem o que o notebook tem)
  ok(/A trilha desta nota/.test(t) && /16\/11 09h20 João da Silva lançou: R\$ 1\.248,60/.test(t) && /Com o 2º aceite, a nota fica com R\$ 1\.284,60\./.test(t),
    "correção, celular: a trilha e o texto do 2º aceite (como no notebook)", t.slice(-600));
  await fechar(s, "conselho, correção, celular");

  // ===== a Tesouraria Geral pede a correção =====
  s = await abrirCena("geral", "notebook", "pedido");
  t = await textoTela(s.page);
  ok(/Auditoria de novembro: nota por nota/.test(t) && /Sede administrativa · conta de luz/.test(t) && /E a nota travada\?/.test(t), "geral: a tabela das notas e o cartão da nota travada", t.slice(0, 300));
  antes = pedidos(s.api, `${P}/nota`).length;
  await s.page.evaluate(() => { const L = [...document.querySelectorAll("#financeiroRaiz .fila-t")].find((x) => /Sede administrativa · conta de luz/.test(x.textContent)); const b = L && L.querySelector("button.link"); if (b) b.click(); });
  ped = await esperarPedido(s.api, `${P}/nota`, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(ped && ped.busca.id === "M9" && !ped.busca.nivel && /Pedir a correção de uma nota travada/.test(t) && /Fechamento do mês · novembro continua aberto · sexta, 20\/11\/2026, 10h30/.test(t),
    "geral: \"Pedir correção\" abre o pedido", ped && ped.busca);
  ok(/A nota, como está: conta de luz/.test(t) && /travada em 19\/11/.test(t) && /Conferida por Ana Lúcia \(18\/11\) e Sérgio \(19\/11\)/.test(t) && /19\/11 21h15 Sérgio Lopes conferiu\. Travada/.test(t),
    "geral: a nota como está e a trilha", t.slice(0, 700));
  antes = posts(s.api, "pedir-correcao").length;
  await escrever(s.page, 'input[inputmode="decimal"]', "1.284,60");
  ok(/diferença \+ R\$ 36,00/.test(await textoTela(s.page)), "geral: a diferença aparece ao escrever o valor certo");
  await clicar(s.page, "Mandar o pedido ao Conselho Fiscal");
  ok(/Escreva a justificativa/.test(await textoTela(s.page)) && posts(s.api, "pedir-correcao").length === antes, "geral: sem a justificativa, o pedido não vai");
  await escrever(s.page, "textarea", "Erro de digitação: trocamos o 4 e o 8.");
  await clicar(s.page, "Mandar o pedido ao Conselho Fiscal");
  ped = await esperarPedido(s.api, `${P}/pedir-correcao`, "POST", antes);
  await calmo(s.page);
  ok(ped && ped.corpo.nota === "M9" && ped.corpo.campo === "VALOR" && ped.corpo.valor === "1.284,60" && ped.corpo.justificativa === "Erro de digitação: trocamos o 4 e o 8.",
    "geral: o pedido vai com a nota, o valor e a justificativa", ped && ped.corpo);
  ok(/esperando o Conselho Fiscal/.test(await textoTela(s.page)), "geral: depois de mandar, o pedido espera o Conselho Fiscal");
  await fechar(s, "geral, pedido, notebook");
  // no celular: a nota como está mostra o comprovante, como no notebook (a regra dele de 11/12)
  s = await abrirCena("geral", "celular", "pedido");
  antes = pedidos(s.api, `${P}/nota`).length;
  await s.page.evaluate(() => { const L = [...document.querySelectorAll("#financeiroRaiz .lin-cel")].find((x) => /Sede administrativa · conta de luz/.test(x.textContent)); const b = L && L.querySelector("button.link"); if (b) b.click(); });
  ped = await esperarPedido(s.api, `${P}/nota`, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(ped && ped.busca.id === "M9" && /A nota, como está/.test(t) && /conta-luz-novembro\.pdf/.test(t) && /O pedido de correção/.test(t), "geral, celular: a nota como está, com o comprovante", t.slice(0, 600));
  ok(/A trilha desta nota/.test(t) && /19\/11 21h15 Sérgio Lopes conferiu\. Travada/.test(t), "geral, celular: a trilha da nota (como no notebook)", t.slice(-500));
  antes = pedidos(s.api, `${P}/comprovante`).length;
  await clicar(s.page, "Abrir ›");
  ok(!!(await esperarPedido(s.api, `${P}/comprovante`, "GET", antes)), "geral, celular: o \"Abrir\" pede o endereço do comprovante");
  await fechar(s, "geral, pedido, celular");

  // ===== o fechamento final =====
  s = await abrirCena("conselho", "notebook", "final");
  t = await textoTela(s.page);
  ok(/Fechamento final: novembro de 2026/.test(t) && /quinta, 17\/12\/2026, 19h30/.test(t) && /Notas travadas: 186 de 186/.test(t), "final: abre direto no fechamento final (depois do fim do mês)", t.slice(0, 300));
  ok(/Notas entram conferidas ao vivo/.test(t) && /Fechamento final o voto da maioria/.test(t) && (await s.page.$$("#financeiroRaiz .passo.agora")).length === 1, "final: os 5 passos, o 4º é agora");
  ok(/As 186 notas de novembro todas conferidas e travadas/.test(t) && /44 de 45 · Boa Esperança atrasado: vai com dezembro/.test(t) && /Os 2 pedidos de correção decididos: 1 aceito, 1 não aceito/.test(t),
    "final: a lista (as notas, os relatórios, os pedidos), pela regra de verdade");
  ok(/A prestação de contas de novembro: sexta, 18\/12/.test(t) && /votou: fechar · 17\/12 18h40/.test(t) && /Votando · 1 de 3/.test(t) && /Fechado, nada mais entra em novembro:/.test(t),
    "final: a prestação de contas, os votos e o aviso");
  antes = posts(s.api, "votar").length;
  await clicar(s.page, "Voto pelo fechamento");
  ped = await esperarPedido(s.api, `${P}/votar`, "POST", antes);
  await calmo(s.page);
  ok(ped && ped.corpo.mes === "2026-11" && ped.corpo.voto === "FECHAR", "final: o voto vai com o mês", ped && ped.corpo);
  t = await textoTela(s.page);
  ok(/Fechado/.test(t) && /Novembro está fechado: nada mais entra\./.test(t) && !/Voto pelo fechamento/.test(t), "final: com 2 votos, novembro fecha e os botões somem");
  await fechar(s, "conselho, final, notebook");
  s = await abrirCena("conselho", "celular", "final");
  t = await textoTela(s.page);
  ok(/Passo 4 de 5: Fechamento final · o voto da maioria/.test(t) && /O voto final/.test(t) && /Tudo conferido\?/.test(t), "final, celular: as bolinhas, o voto e a lista", t.slice(0, 300));
  ok(/A prestação de contas de novembro: sexta, 18\/12/.test(t), "final, celular: a data da prestação de contas (como no notebook)", t.slice(0, 600));
  await fechar(s, "conselho, final, celular");
  // sem a data ainda: o conselheiro informa no celular, como no notebook
  s = await abrirCena("conselho", "celular", "final", { semPrestacao: true });
  antes = posts(s.api, "prestacao").length;
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .prest button")].find((x) => x.textContent.trim() === "Guardar"); if (b) b.click(); });
  await calmo(s.page);
  ok(/Escolha o dia da prestação de contas\./.test(await textoTela(s.page)) && posts(s.api, "prestacao").length === antes, "final, celular: sem o dia, a prestação não vai");  await s.page.evaluate(() => { const e = document.querySelector("#financeiroRaiz #prest"); if (e) { e.value = "2026-12-18"; e.dispatchEvent(new Event("input", { bubbles: true })); } });
  await calmo(s.page);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz .prest button")].find((x) => x.textContent.trim() === "Guardar"); if (b) b.click(); });
  ped = await esperarPedido(s.api, `${P}/prestacao`, "POST", antes);
  await calmo(s.page); await espera(150); await calmo(s.page);
  ok(ped && ped.corpo.mes === "2026-11" && ped.corpo.prestacao === "2026-12-18" && /A prestação de contas de novembro: sexta, 18\/12/.test(await textoTela(s.page)),
    "final, celular: a data da prestação vai com o mês e aparece", ped && ped.corpo);
  await fechar(s, "conselho, final sem prestação, celular");
  // o mês reaberto (o I1 do portão da #159): quem vota vê as folhas corrigidas; quem corrigiu não vota
  for (const tela of ["notebook", "celular"]) {
    s = await abrirCena("conselho", tela, "final", { corrigidas: true });
    t = await textoTela(s.page);
    ok(/Corrigido na reabertura/.test(t) && /2 folhas/.test(t) && /Folha 70\.054 · Vila Nova/.test(t) && /valor 200,00 → 100,00/.test(t)
      && /João da Silva · 12\/12 10h05: “o valor não confere com a folha”/.test(t) && /Folha 70\.052 · Bela Vista/.test(t) && /tipo Oferta de culto → Dízimo/.test(t)
      && /Voto pelo fechamento/.test(t), `final reaberto, ${tela}: as folhas corrigidas (a congregação, antes e depois, quem, quando e o motivo) a quem vota`, t.slice(0, 900));
    // o N1 da reconferência (LGPD): de quem deu o dízimo, o painel diz só que o nome mudou, sem o nome
    ok(/valor 200,00 → 100,00; o nome de quem deu/.test(t) && !/Maria Oliveira|Marta Souza/.test(t),
      `final reaberto, ${tela}: de quem deu, só "o nome de quem deu" (sem o nome; o N1)`, t.slice(0, 900));
    if (process.env.FOTOS) await s.page.screenshot({ path: require("path").join(process.env.FOTOS, `construido-159-corrigidas-${tela}.png`), fullPage: true });
    await fechar(s, `conselho, final reaberto, ${tela}`);
    s = await abrirCena("conselho", tela, "final", { corrigidas: true, corrigi: true });
    t = await textoTela(s.page);
    ok(/Corrigido na reabertura/.test(t) && /Você corrigiu folha de novembro na reabertura: o novo fechamento é votado pelos outros conselheiros\./.test(t) && !/Voto pelo fechamento/.test(t),
      `final reaberto, ${tela}: quem corrigiu vê a frase e não tem o botão do voto`, t.slice(0, 900));
    await fechar(s, `conselho, final reaberto por quem corrigiu, ${tela}`);
  }

  // ===== reabrir outubro =====
  s = await abrirCena("conselho", "notebook", "reabrir");
  t = await textoTela(s.page);
  ok(/Reabrir outubro de 2026/.test(t) && /Outubro continua fechado/.test(t) && /A maioria do Conselho Fiscal votou pela reabertura \(2 de 3\)/.test(t), "reabrir: abre direto no pedido, com a maioria", t.slice(0, 300));
  ok(/Aberto por Ana Lúcia Ramos em 12\/12, 18h40\. Motivo: o relatório de outubro de Monte Sião/.test(t) && /2 de 3 · maioria/.test(t) && /reabrir · 12\/12/.test(t), "reabrir: o pedido e os votos");
  ok(/10\/11 21h30 Outubro fechado pelo Conselho Fiscal/.test(t) && /12\/12 20h55 Sérgio Lopes votou: reabrir\. Maioria \(2 de 3\)/.test(t), "reabrir: a trilha de outubro");
  antes = posts(s.api, "ministerio").length;
  await clicar(s.page, "Registrar a autorização");
  ok(/Escolha a data da reunião do Ministério\./.test(await textoTela(s.page)) && posts(s.api, "ministerio").length === antes, "reabrir: sem a data, nada vai");
  await s.page.evaluate(() => { const e = document.querySelector('#financeiroRaiz input[type="date"].data'); if (e) { e.value = "2026-12-15"; e.dispatchEvent(new Event("input", { bubbles: true })); } });
  await calmo(s.page);
  await clicar(s.page, "Registrar a autorização");
  ped = await esperarPedido(s.api, `${P}/ministerio`, "POST", antes);
  await calmo(s.page);
  ok(ped && ped.corpo.id === 4 && ped.corpo.data === "2026-12-15" && ped.corpo.ata === undefined, "reabrir: a data do Ministério vai (sem ata)", ped && ped.corpo);
  antes = posts(s.api, "votar-reabertura").length;
  await clicar(s.page, "Voto pela reabertura");
  ped = await esperarPedido(s.api, `${P}/votar-reabertura`, "POST", antes);
  ok(ped && ped.corpo.id === 4 && ped.corpo.voto === "REABRIR", "reabrir: o voto vai com o id do pedido", ped && ped.corpo);
  await fechar(s, "conselho, reabrir, notebook");

  // ===== a congregação =====
  s = await abrirCena("local", "notebook", "local", { ataque: true });
  t = await textoTela(s.page);
  ok(/Auditoria de novembro: as notas de Vila Nova/.test(t) && /sexta, 20\/11\/2026/.test(t) && /A sua congregação Vila Nova/.test(t), "local: o título com a congregação", t.slice(0, 300));
  ok(/Novembro continua aberto: lance normalmente\./.test(t) && /1º repasse: dízimos e ofertas R\$ 5\.700,00 travada/.test(t) && /com problema Corrigir ›/.test(t), "local: o aviso e a tabela das notas dela");
  ok(/Com problema: 2º repasse/.test(t) && /Sérgio Lopes, 19\/11 22h10: “Falta a foto do comprovante do Pix\.”/.test(t) && /Ninguém muda\. Se o repasse travado tiver erro/.test(t),
    "local: o problema e a nota travada");
  antes = posts(s.api, "responder").length;
  await clicarComeco(s.page, "Corrigido: volta para a conferência");
  ok(/Conte o que foi corrigido/.test(await textoTela(s.page)) && posts(s.api, "responder").length === antes, "local: sem contar o que fez, nada vai");
  await escrever(s.page, "textarea", "Anexei a foto do comprovante.");
  await clicarComeco(s.page, "Corrigido: volta para a conferência");
  ped = await esperarPedido(s.api, `${P}/responder`, "POST", antes);
  ok(ped && ped.corpo.nota === "R602" && ped.corpo.texto === "Anexei a foto do comprovante.", "local: a resposta vai com a nota", ped && ped.corpo);
  await calmo(s.page);
  ok(!/Com problema: 2º repasse/.test(await textoTela(s.page)), "local: corrigida, a nota volta para a conferência");
  await fechar(s, "local, notebook (o título com HTML fica texto)");
  s = await abrirCena("local", "celular", "local");
  t = await textoTela(s.page);
  ok(/notas travadas 1 de 3/.test(t) && /com problema 1/.test(t) && /Novembro continua aberto: lance normalmente\./.test(t), "local, celular: os 2 números, a lista e o aviso", t.slice(0, 300));
  await fechar(s, "local, celular");

  // ===== a área =====
  s = await abrirCena("area", "notebook", "area");
  t = await textoTela(s.page);
  ok(/Auditoria de novembro: Área 2/.test(t) && /a área acompanha · sexta, 20\/11\/2026/.test(t) && /As 12 da Área 2/.test(t), "área: o título e o seletor", t.slice(0, 300));
  ok(/Notas da área em novembro 51/.test(t) && /Travadas 41/.test(t) && /Em conferência 8/.test(t) && /Com problema 2/.test(t), "área: os 4 números (as 12 congregações)");
  ok((await s.page.$$("#financeiroRaiz .fila-a:not(.cab)")).length === 6 && /\+ 6 congregações da Área 2/.test(t) && /A área acompanha\./.test(t), "área: 6 linhas, o resto e o aviso");
  await fechar(s, "área, notebook");
  s = await abrirCena("area", "celular", "area");
  t = await textoTela(s.page);
  ok(/notas travadas 41 de 51/.test(t) && /Vila Nova 11 de 14 travadas · 1 com problema/.test(t), "área, celular: os 2 números e a lista", t.slice(0, 300));
  await fechar(s, "área, celular");

  // ===== a despesa da congregação (#218, a r38 "depois") =====
  const foto = async (s2, nome) => { if (process.env.FOTOS) await s2.page.screenshot({ path: require("path").join(process.env.FOTOS, `construido-218-${nome}.png`) }); };
  /** o texto cortado (reticências) dentro do cartão da nota, dos avisos e das pílulas, e a página mais larga que a tela */
  const cortados = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .conferir *, #financeiroRaiz .aviso-info *, #financeiroRaiz .pils *")]
    .filter((e) => e.offsetParent && e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.textContent.trim())
    .concat(document.documentElement.scrollWidth > innerWidth + 1 ? ["a página passa da tela"] : []));
  const tocar = async (page, seletor, i) => { await page.evaluate((q, n) => { const e = [...document.querySelectorAll(q)][n]; if (e) e.click(); }, `#financeiroRaiz ${seletor}`, i); await calmo(page); };
  s = await abrirCena("conselho", "notebook", "despesas");
  t = await textoTela(s.page);
  ok(/Esperando você \(23\)/.test(t) && /Notas de fevereiro 23/.test(t), "despesas: a fila conta a que espera a nota", t.slice(0, 400));
  await clicar(s.page, "Despesas");
  const desp = await s.page.$$eval("#financeiroRaiz .lin-fila", (L) => L.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  ok(desp.length === 4 && /^Vila Nova · Luz, conta de janeiro 12\/02 · com a nota R\$ 180,00 1 de 3$/.test(desp[0]) && /^Monte Sião · Aluguel, aluguel do salão 12\/02 · com a nota R\$ 900,00/.test(desp[1])
    && /^Vila Nova · Limpeza, produtos de limpeza 10\/02 · falta a nota: espera para conferir R\$ 50,00/.test(desp[2]) && /^Cidade Jardim · Água/.test(desp[3]), "despesas: as 4 linhas do desenho", desp);
  ok((await s.page.$$("#financeiroRaiz .lin-fila .quadro")).length === 4 && (await s.page.$$("#financeiroRaiz .lin-fila .quadro.falta")).length === 1,
    "despesas: o recibo no verde e a câmera na que falta a nota");
  t = await textoTela(s.page);
  ok(/A despesa Luz · conta de janeiro · comum Quem pagou a Tesouraria Geral, em 12\/02 \(Conta geral, Cora\)/.test(t)
    && /O dinheiro R\$ 180,00 do caixa de Vila Nova \(tinha R\$ 150,00\) o caixa ficou em −R\$ 30,00, a recompor/.test(t) && /Aceita 09\/02, por João da Silva \(Tesouraria Geral\)/.test(t),
  "despesas: o cartão da luz como o desenho", t.slice(300, 1500));
  ok(/boleto-luz-janeiro\.jpg a nota, mandada por Vila Nova/.test(t) && /comprovante-pagamento-luz\.jpg o comprovante, anexado pela Geral/.test(t) && /Conferi: está certa Achei um problema/.test(t),
    "despesas: os dois anexos e os dois botões", t.slice(300, 1500));
  ok(/A despesa sem a nota espera\. A de produtos de limpeza de Vila Nova fica na fila/.test(t), "despesas: o aviso da que espera a nota");
  let cort = await cortados(s.page);
  ok(cort.length === 0, "despesas: nada cortado no cartão", cort);
  await foto(s, "conselho-1280");
  for (const [i, qual] of ["nota", "comprovante"].entries()) {
    antes = pedidos(s.api, `${P}/comprovante`).length;
    await tocar(s.page, ".conferir .anexo button", i);
    ped = await esperarPedido(s.api, `${P}/comprovante`, "GET", antes);
    ok(ped && /D5/.test(JSON.stringify(ped)) && JSON.stringify(ped).includes(qual), `despesas: o "Abrir" pede ${qual}`, ped);
  }
  await tocar(s.page, ".lin-fila", 2);
  t = await textoTela(s.page);
  ok(/Falta a nota: a despesa só é conferida quando a nota chegar\./.test(t) && !/Conferi: está certa/.test(t) && /Vila Nova, reposta pela Tesouraria Geral em 10\/02 \(Pix\)/.test(t),
    "despesas: a sem a nota abre, sem o botão de conferir", t.slice(300, 1400));
  await tocar(s.page, ".lin-fila", 1);
  t = await textoTela(s.page);
  ok(/R\$ 900,00 pela Tesouraria Geral sai antes de dividir os 60% e 40%/.test(t) && !/descont/i.test(t), "despesas: a fixa sai antes de dividir", t.slice(300, 1400));
  antes = posts(s.api, "conferir").length;
  await clicar(s.page, "Conferi: está certa");
  ped = await esperarPedido(s.api, `${P}/conferir`, "POST", antes);
  ok(ped && ped.corpo.nota === "D4" && ped.corpo.voto === "CONFERE", "despesas: a conferência vai com a nota D4", ped && ped.corpo);
  await fechar(s, "despesas, conselho, notebook");
  for (const largura of [360, 390, 412]) {
    s = await abrirCena("conselho", "celular", "despesas");
    await s.page.setViewport({ width: largura, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await calmo(s.page);
    const pils = await s.page.$$eval("#financeiroRaiz .pil", (L) => L.map((x) => x.textContent.trim()));
    ok(pils.join() === "Todas23,Despesas4", `despesas, ${largura}: as pílulas com os números`, pils);
    await tocar(s.page, ".pil", 1);
    t = await textoTela(s.page);
    ok(/Quem pagou a Geral, 12\/02/.test(t) && /o caixa ficou em −R\$ 30,00 Aceita 09\/02, João da Silva/.test(t) && /boleto-luz-janeiro\.jpg/.test(t) && /Conferi: está certa Problema/.test(t)
      && /Sem a nota, espera\. No fechamento, o mês fecha com advertência\./.test(t), `despesas, ${largura}: o cartão, os anexos, os botões e o aviso`, t);
    cort = await cortados(s.page);
    ok(cort.length === 0, `despesas, ${largura}: nada cortado`, cort);
    if (largura === 390) await foto(s, "conselho-390");
    await fechar(s, `despesas, conselho, celular ${largura}`);
  }
  s = await abrirCena("conselho", "notebook", "despesas", { ataque: true });
  await clicar(s.page, "Despesas");
  await fechar(s, "despesas: o detalhe e o nome do arquivo com HTML ficam texto");
  for (const tela of ["notebook", "celular"]) {
    s = await abrirCena("geral", tela, "despesas");
    t = await textoTela(s.page);
    ok(/Vila Nova · Limpeza, produtos de limpeza/.test(t) && /falta a nota/.test(t), `despesas, geral, ${tela}: a tabela mostra a que falta a nota`, t.slice(0, 900));
    await fechar(s, `despesas, geral, ${tela}`);
  }

  // ===== o menu =====
  s = await abrir("conselho", "notebook", { fechamento: "auditoria", agora: AGORA_FECHAMENTO.auditoria });
  await s.page.evaluate(() => {
    const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Tesouraria do dia a dia"));
    if (g && g.getAttribute("aria-expanded") === "false") g.click();
  });
  await calmo(s.page);
  const itens = await s.page.evaluate(() => [...document.querySelectorAll("button, a")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  ok(itens.includes("Fechamento do mês"), "o Conselho Fiscal tem o \"Fechamento do mês\" no menu");
  await fechar(s, "menu do Conselho Fiscal");
};
