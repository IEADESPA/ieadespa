// prova-dizimos.js — a prova do dízimo digital nas telas do Financeiro (incremento 4: r22-dizimo-digital op. 1, com o r24 na planilha) no Edge
// sem tela, com a CSP final. Chamada pelo navegador.js (SO=dizimos), que passa as ferramentas. Os dados são de mentira (dados-lancamentos.js,
// os casos `pix`): a trava com 2 Pix esperando, a folha 70.171 reservada para o Pix da Helena Prado e a 70.162 lançada do Pix da Lídia.
"use strict";

module.exports = async function provarDizimos(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/lancamentos";
  const D = "/api/financeiro/dizimo-digital";
  const esperarSel = (page, sel) => page.waitForSelector(sel, { timeout: 5000 }).catch(() => null);
  const digitarFolha = async (page, n) => {
    await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz .caixa-folha input'); if (e) { e.focus(); e.select(); } });
    await page.keyboard.press("Backspace");
    await page.keyboard.type(n, { delay: 8 });
    await espera(500);
    await calmo(page);
  };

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

  // ================= "Ligar agora": os Dízimos por Pix dos membros (r22), a Geral por Vila Nova =================
  s = await abrir("geral", "notebook", { pix: "trava" });
  ({ page, api } = s);
  await irLancamentos(s);
  await escolherVilaNova(s);
  let antesD = pedidos(api, D).length;
  await clicar(page, "Ligar agora");
  await esperarPedido(api, D, "GET", antesD);
  await esperarSel(page, "#financeiroRaiz .caixa-folha input");
  t = await textoTela(page);
  ok(t.includes("Dízimos por Pix dos membros") && t.includes("Vila Nova trouxe o bloco · a Geral liga por ela"), "pix: o título e o subtítulo da Geral (r22)", t.slice(0, 300));
  ok(t.includes("Há 2 dízimos digitais para ligar. Para cada um, escreva o recibo na próxima folha em branco do bloco de papel e digite o número dela. Vila Nova não ligou e trouxe o bloco. Sem ligar, não se lança nem se fecha o mês."),
    "pix: o aviso amarelo do r22", t.slice(0, 500));
  ok(t.includes("raro: 2 em dezembro, na Igreja toda"), "pix: o \"raro\" da Igreja toda (os 2 Pix de dezembro)", t.slice(0, 300));
  ok(t.includes("José Carvalho · R$ 220,00") && t.includes("Marcos Antônio Reis · R$ 150,00") && t.includes("Helena Prado · R$ 350,00"), "pix: a lista com os Pix (os que esperam primeiro)");
  ok(t.includes("Informado") && t.includes("Recibo de papel") && t.includes("Conferido no extrato"), "pix: os 3 passos");
  ok(t.includes("No sistema, o último lançamento parou na 70.170 (quarta 02/12). Confira no papel a próxima folha em branco."), "pix: a dica do último lançamento", t);
  ok((await page.evaluate(() => { const b = document.querySelector("#financeiroRaiz .dica strong"); return b ? b.textContent : null; })) === "70.170",
    "pix: o número do último lançamento em negrito, como no r22");
  ok(t.includes("A planilha do bloco 70.151 a 70.200 fica aberta para ver. Lançar e fechar o mês: só depois de ligar os 2.") && t.includes("Ao lançar, a 70.171 já vem preenchida (Helena Prado · dízimo · Pix · R$ 350,00)."),
    "pix: a trava (a planilha aberta, a folha reservada)", t.slice(-400));
  bs = await botoes(page);
  ok(bs.some((b) => b.texto === "Ver a planilha" && !b.desligado) && bs.some((b) => b.texto === "Lançar" && b.desligado), "pix: \"Ver a planilha\" e o \"Lançar\" desligado", bs.map((b) => b.texto));
  // a folha que já tem Pix: recusada na hora, sem gravar nada
  await digitarFolha(page, "70171");
  t = await textoTela(page);
  ok(t.includes("A folha 70.171 já está ligada a outro dízimo por Pix."), "pix: a folha que já tem Pix é recusada na hora", t.slice(0, 900));
  // a folha livre: "livre · bloco 1.403", a dica conta os recibos já escritos, e o Ligar grava só o id e a folha
  await digitarFolha(page, "70.173");
  t = await textoTela(page);
  ok(t.includes("livre · bloco 70.151 a 70.200") && t.includes("aqui é a 70.173, porque 2 recibos já foram escritos depois do último lançamento."), "pix: a folha livre e a dica com os recibos escritos", t.slice(0, 900));
  ok(t.includes("Ao lançar, a 70.173 já vem preenchida (José Carvalho · dízimo · Pix · R$ 220,00).") && !t.includes("Ao lançar, a 70.171"),
    "pix: a trava fala da folha digitada e livre para o Pix escolhido (r22), não da reservada antes", t.slice(-400));
  let antesL = pedidos(api, `${D}/ligar`, "POST").length;
  ok(await clicar(page, "Ligar à folha 70.173"), "pix: o botão diz a folha digitada");
  let pl = await esperarPedido(api, `${D}/ligar`, "POST", antesL);
  ok(pl && JSON.stringify(pl.corpo) === JSON.stringify({ id: 41, folha: 70173 }), "pix: Ligar manda só o Pix e a folha", pl && pl.corpo);
  await calmo(page); await espera(300);
  t = await textoTela(page);
  ok(t.includes("Há 1 dízimo digital para ligar.") && t.includes("só depois de ligar o Pix."), "pix: depois de ligar, falta 1", t.slice(0, 400));
  ok(t.includes("Marcos Antônio Reis · R$ 150,00") && (await page.evaluate(() => (document.querySelector("#financeiroRaiz .item.ativo") || {}).innerText || "")).includes("Marcos"),
    "pix: o próximo que espera fica escolhido");
  // excluir com o motivo: vazio é recusado sem gravar; com o motivo, grava e o membro é avisado
  await clicar(page, "O membro entregou também em espécie? Excluir com o motivo");
  let antesE = pedidos(api, `${D}/excluir`, "POST").length;
  await clicar(page, "Excluir o Pix");
  t = await textoTela(page);
  ok(pedidos(api, `${D}/excluir`, "POST").length === antesE && t.includes("Escreva o motivo da exclusão: o membro é avisado do porquê."), "pix: excluir sem motivo não grava");
  await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz textarea'); if (e) e.focus(); });
  await page.keyboard.type("no mesmo dia entregou em espécie", { delay: 4 });
  await clicar(page, "Excluir o Pix");
  let pe = await esperarPedido(api, `${D}/excluir`, "POST", antesE);
  ok(pe && JSON.stringify(pe.corpo) === JSON.stringify({ id: 42, motivo: "no mesmo dia entregou em espécie" }), "pix: excluir manda o Pix e o motivo", pe && pe.corpo);
  await calmo(page); await espera(300);
  t = await textoTela(page);
  ok(!t.includes("dízimos digitais para ligar") && !t.includes("dízimo digital para ligar") && t.includes("Todos os dízimos por Pix estão ligados: a planilha se lança."), "pix: nada esperando, a trava sai", t.slice(-400));
  ok(t.includes("excluído · no mesmo dia entregou em espécie"), "pix: o excluído fica na lista com o motivo");
  // I7 (a decisão dele de 03/12): o Pix ligado se desliga com o motivo (a folha ligada não se corrige); vazio é recusado sem gravar
  await page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.item")].find((x) => x.innerText.includes("José Carvalho")); if (b) b.click(); });
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("Recibo de papel nº 70.173") && t.includes("Ligou na folha errada? Desligar com o motivo"), "pix: o ligado mostra a folha e o Desligar com o motivo", t.slice(-700));
  await clicar(page, "Ligou na folha errada? Desligar com o motivo");
  let antesDs = pedidos(api, `${D}/desligar`, "POST").length;
  await clicar(page, "Desligar o Pix");
  t = await textoTela(page);
  ok(pedidos(api, `${D}/desligar`, "POST").length === antesDs && t.includes("Escreva o motivo para desligar: o membro é avisado do porquê."), "pix: desligar sem motivo não grava");
  await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz textarea'); if (e) e.focus(); });
  await page.keyboard.type("liguei na folha errada", { delay: 4 });
  await clicar(page, "Desligar o Pix");
  let pd = await esperarPedido(api, `${D}/desligar`, "POST", antesDs);
  ok(pd && JSON.stringify(pd.corpo) === JSON.stringify({ id: 41, motivo: "liguei na folha errada" }), "pix: desligar manda o Pix e o motivo", pd && pd.corpo);
  await calmo(page); await espera(300);
  t = await textoTela(page);
  ok(t.includes("Há 1 dízimo digital para ligar."), "pix: desligado, o Pix volta a esperar (a trava volta)", t.slice(0, 400));
  // liga de novo à folha certa
  await page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.item")].find((x) => x.innerText.includes("José Carvalho")); if (b) b.click(); });
  await calmo(page);
  await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz input[aria-label="O número da folha do recibo de papel"]'); if (e) e.focus(); });
  await page.keyboard.type("70174", { delay: 4 });
  await espera(500); await calmo(page);
  let antesL2 = pedidos(api, `${D}/ligar`, "POST").length;
  await clicar(page, "Ligar à folha 70.174");
  pl = await esperarPedido(api, `${D}/ligar`, "POST", antesL2);
  ok(pl && JSON.stringify(pl.corpo) === JSON.stringify({ id: 41, folha: 70174 }), "pix: ligado de novo, à folha certa", pl && pl.corpo);
  await calmo(page); await espera(300);
  t = await textoTela(page);
  // de volta à planilha: lê de novo, sem o aviso e com o Salvar
  let antesP2 = pedidos(api, P).length;
  await clicar(page, "Ver a planilha");
  await esperarPedido(api, P, "GET", antesP2);
  await calmo(page);
  t = await textoTela(page);
  bs = await botoes(page);
  ok(!t.includes("dízimos digitais para ligar") && bs.some((b) => b.texto === "Salvar (Ctrl + S)" && !b.desligado), "pix: de volta à planilha, sem a trava", bs.map((b) => b.texto));
  await fechar(s, "geral nos Dízimos por Pix");

  // ================= a congregação, com o Pix já ligado à 70.171 (sem trava) =================
  s = await abrir("local", "notebook", { pix: "ligada" });
  ({ page, api } = s);
  await irLancamentos(s);
  await esperarSel(page, '#financeiroRaiz [data-folha="70171"]');
  t = await textoTela(page);
  ok(!t.includes("dízimos digitais para ligar") && !t.includes("dízimo digital para ligar"), "local: sem Pix esperando, sem o aviso");
  bs = await botoes(page);
  ok(bs.some((b) => b.texto === "Salvar (Ctrl + S)" && !b.desligado), "local: o Salvar de sempre", [bs.map((b) => b.texto), t.slice(0, 400)]);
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
  // o "Ligar" do celular abre os Dízimos por Pix (o r22 do celular)
  let antesDC = pedidos(api, D).length;
  await clicar(page, "Ligar");
  await esperarPedido(api, D, "GET", antesDC);
  await esperarSel(page, "#financeiroRaiz .caixa-folha input");
  t = await textoTela(page);
  ok(t.includes("Há 2 dízimos digitais para ligar. Escolha a folha em branco do bloco e digite o número.") && t.includes("Folha do recibo de papel de José")
    && t.includes("Informado") && t.includes("Extrato"), "celular pix: o aviso curto, a lista e a folha do José", t.slice(0, 500));
  const barraC = await page.evaluate(() => { const vis = (e) => !!e && getComputedStyle(e).display !== "none" && e.getClientRects().length > 0;
    return { voltar: vis(document.getElementById("btnVoltarCelular")), menu: vis(document.getElementById("btnMenuCelular")) }; });
  ok(!barraC.voltar && barraC.menu, "celular pix: no alto, o menu (≡) e não a seta de voltar, como no r22 (a volta é o \"Ver a planilha\")", barraC);
  ok(t.includes("Lançar e fechar: depois de ligar os 2.") && t.includes("O último lançado foi a 70.170."), "celular pix: a trava e a dica curta", t.slice(-300));
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(largura <= 390, "celular pix: sem rolagem para o lado", largura);

  await fechar(s, "celular da Geral com Pix esperando");

  // ================= a área acompanha (o r20 da área): a tabela das congregações, sem ligar =================
  s = await abrir("area", "notebook", { pix: "trava" });
  ({ page, api } = s);
  await irLancamentos(s);
  let antesA = pedidos(api, `${D}/area`).length;
  ok(await clicar(page, "Dízimos por Pix"), "área: o botão \"Dízimos por Pix\" na tela da área");
  await esperarPedido(api, `${D}/area`, "GET", antesA);
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("Dízimos por Pix dos membros") && t.includes("a área acompanha") && t.includes("Vila Nova 2 2 esperando o recibo de papel") && t.includes("Cidade Jardim 0 nenhum"),
    "área: a tabela (congregação, no mês, situação)", t.slice(0, 600));
  ok(t.includes("Dízimos por Pix dos membros Área 2 · dezembro de 2026 · a área acompanha"), "área: o subtítulo com o nome da área (r22)", t.slice(0, 200));
  ok(t.indexOf("Vila Nova 2") > 0 && t.indexOf("Vila Nova 2") < t.indexOf("Bela Vista"), "área: a congregação com Pix no alto da tabela (r22)", t.slice(0, 600));
  ok(t.includes("raro: 2 em dezembro, na Igreja toda") && !t.includes("em dezembro, na área"),"área: o \"raro\" conta os Pix do mês na Igreja toda (r22), não só os da área", t.slice(0, 600));
  ok(t.includes("Quem escreve o recibo de papel e liga ao Pix é a tesouraria da congregação."), "área: a nota de quem liga");
  ok(!(await page.evaluate(() => !!document.querySelector("#financeiroRaiz .caixa-folha"))), "área: nada de ligar");
  await fechar(s, "área nos Dízimos por Pix");
  // o membro (os "Meus dízimos" da r22) virou "Minhas contribuições" (parte 11a, r37): a prova dele está em prova-contribuicoes.js

};
