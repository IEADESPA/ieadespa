// prova-lotes.js — o lote da gráfica (#155: r27-lote-grafica e r28-lote-chegada, versão única, aprovadas sem mudança) e o "Imprimir" do recibo do
// repasse, no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=lotes), que passa as ferramentas; a API simulada está em dados-lotes.js
// (com a regra de verdade, api/shared/finBlocos.js). Prova o que a tela mostra, o que ela manda ao servidor (o corpo de cada POST), as recusas antes
// de salvar e quem não vê. Com FOTOS=<pasta>, tira as fotos do construído (os pares aprovado × construído).
"use strict";
const fs = require("fs");
const path = require("path");

module.exports = async function provarLotes(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar } = f;
  const LOTES = "/api/financeiro/blocos/lotes", LOTE = "/api/financeiro/blocos/lote", CHEGADA = "/api/financeiro/blocos/chegada";
  const DESFAZER = "/api/financeiro/blocos/desfazer-chegada";
  const AGORA = { cadastro: "2026-12-15T12:40:00Z", chegada: "2026-02-05T13:15:00Z" };
  const FOTOS = process.env.FOTOS || "";
  async function foto(page, nome, inteira = false) {
    if (!FOTOS) return;
    fs.mkdirSync(FOTOS, { recursive: true });
    await espera(150);
    await page.screenshot({ path: path.join(FOTOS, `${nome}.png`), fullPage: inteira });
  }
  // o texto de cada caixa de um grupo de campos (".campos input" no cadastro, ".faixa input" na chegada)
  const valores = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(`#financeiroRaiz ${sel}`)].map((i) => i.value), sel);
  async function escrever(page, sel, i, texto) {
    const el = (await page.$$(`#financeiroRaiz ${sel}`))[i];
    if (!el) return false;
    await el.click();
    await el.evaluate((e) => e.select());
    await page.keyboard.press("Backspace");
    await el.type(texto, { delay: 5 });
    await calmo(page);
    return true;
  }
  const botao = (page, texto) => page.evaluate((t) => {
    const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === t && x.offsetParent !== null);
    return b ? { desligado: b.disabled } : null;
  }, texto);
  // quantos botões visíveis com este texto
  const quantos = (page, texto) => page.evaluate((t) => [...document.querySelectorAll("#financeiroRaiz button")].filter((x) => x.textContent.replace(/\s+/g, " ").trim() === t && x.offsetParent !== null).length, texto);
  const dataDaChegada = (page, v) => page.evaluate((v) => {
    const i = document.querySelector('#financeiroRaiz input[type="date"]');
    i.value = v;
    i.dispatchEvent(new Event("input", { bubbles: true }));
  }, v);
  const tituloBarra = (page) => page.evaluate(() => { const h = document.querySelector("#tituloCelularFin, .barra-fin h1, header h1"); return h ? h.textContent.trim() : ""; });

  // ---- 1. Cadastrar lote da gráfica (r27), a Geral no notebook, terça 15/12/2026 09h40; o lote 2026 já chegou, com os pulados ----
  let s = await abrir("geral", "notebook", { lote: "chegou", agora: AGORA.cadastro });
  let t = await textoTela(s.page);
  ok(!/ainda vai ser construído/.test(t), "lista: o recado provisório saiu");
  let l0 = pedidos(s.api, LOTES).length;
  ok(await clicar(s.page, "Cadastrar lote da gráfica"), "lista: o botão dourado está no alto");
  ok(await esperarPedido(s.api, LOTES, "GET", l0), "cadastro: lê os lotes");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Cadastrar lote da gráfica Blocos de recibo · só a Tesouraria Geral · terça, 15\/12\/2026, 09h40 Voltar aos blocos/.test(t), "cadastro: o título, o subtítulo do desenho e o voltar", t.slice(0, 300));
  ok(/O lote que a gráfica mandou três campos; o resto sai sozinho/.test(t) && /Folhas por bloco: 50, sempre\. Não se escolhe\./.test(t)
    && /O número da primeira folha está impresso na 1ª folha do 1º bloco\. Uma folha nunca repete de um lote para outro: se repetir, o sistema avisa antes de salvar\./.test(t),
  "cadastro: o cartão dos três campos, com o aviso e o cadeado", t.slice(0, 900));
  ok(/Os lotes Lote 2026 · 200 blocos 100 pulados folhas 60\.001 a 70\.000 · blocos 1\.200 a 1\.399 200 chegaram · 0 entregues/.test(t)
    && /Lote 2025 · 200 blocos todos chegaram folhas 50\.001 a 60\.000 · blocos 1\.000 a 1\.199 200 chegaram · 186 entregues/.test(t), "cadastro: os lotes, como no desenho", t);
  // #163 (15/12/2026): o link "Os blocos ›" volta (o m4 o tinha tirado), nos lotes que já tiveram chegada: é o caminho dos blocos e da trilha
  // de um lote depois do dia da chegada, no notebook e no celular
  ok(await quantos(s.page, "Os blocos ›") === 2, "cadastro: \"Os blocos ›\" nos dois lotes que já chegaram", await quantos(s.page, "Os blocos ›"));
  // a trava do pedido: o lote 2026 já recebeu os 200 blocos do pedido (nada mais chega); o desfazer só no que não tem bloco entregue (o 2025 tem 186)
  ok(await quantos(s.page, "Marcar a chegada ›") === 0 && await quantos(s.page, "Desfazer a chegada") === 1, "cadastro: o lote 2026 sem \"Marcar a chegada\", com o desfazer; o 2025 sem nenhum");
  ok((await botao(s.page, "Cadastrar o lote"))?.desligado === true, "cadastro: sem os três campos, o botão fica parado");
  ok(await escrever(s.page, ".campos input", 0, "2027") && await escrever(s.page, ".campos input", 1, "200") && await escrever(s.page, ".campos input", 2, "80.001"), "cadastro: digita o lote do desenho");
  t = await textoTela(s.page);
  ok(/O sistema calcula confere/.test(t) && /Blocos que vieram 200 × Folhas em cada bloco 50 = Folhas do lote 10\.000/.test(t) && /Folhas 80\.001 a 90\.000 Blocos 1\.600 a 1\.799/.test(t)
    && /O número do bloco sai da primeira folha: 80\.001 → bloco 1\.600, 80\.051 → 1\.601\. Ninguém digita\./.test(t)
    && /Bloco 1\.600 folhas 80\.001 a 80\.050 Bloco 1\.601 folhas 80\.051 a 80\.100 Bloco 1\.602 folhas 80\.101 a 80\.150 \+ 196 blocos, um depois do outro Bloco 1\.799 folhas 89\.951 a 90\.000/.test(t)
    && /Cadastrar o lote Os 200 blocos entram “esperando a gráfica”\. Quando chegarem, marque a chegada; depois, entregue cada bloco a uma congregação\./.test(t),
  "cadastro: a conta do desenho (200 × 50 = 10.000, os blocos 1.600 a 1.799)", t);
  await foto(s.page, "construido-r27-cadastrar-notebook");
  // as recusas antes de salvar (o texto do servidor)
  await escrever(s.page, ".campos input", 2, "80.000");
  t = await textoTela(s.page);
  ok(/A folha 80\.000 não começa um bloco: é a 50ª folha do bloco 1\.599\. O bloco 1\.600 começa na 80\.001\./.test(t) && (await botao(s.page, "Cadastrar o lote"))?.desligado,
    "cadastro: a primeira folha fora do começo de um bloco é recusada antes de salvar");
  await escrever(s.page, ".campos input", 2, "70.001");
  t = await textoTela(s.page);
  ok(/As folhas 70\.001 a 80\.000 cruzam o lote da série 2026 \(60\.001 a 75\.000\)\./.test(t), "cadastro: a folha de outro lote é recusada antes de salvar (com a faixa fora do pedido; o texto do servidor)", t.slice(0, 1500));
  // m5 do portão: o bloco 0 e o zero à esquerda, recusados antes de salvar
  await escrever(s.page, ".campos input", 2, "1");
  ok(/As folhas 1 a 50 seriam o bloco 0, que não existe: o bloco 1 começa na folha 51\./.test(await textoTela(s.page)), "cadastro: a folha 1 (o bloco 0) é recusada antes de salvar");
  await escrever(s.page, ".campos input", 2, "080001");
  ok(/Confira o número da primeira folha\./.test(await textoTela(s.page)) && (await botao(s.page, "Cadastrar o lote"))?.desligado, "cadastro: o zero à esquerda é recusado antes de salvar");
  await escrever(s.page, ".campos input", 2, "80.001");
  const c0 = pedidos(s.api, LOTE, "POST").length;
  l0 = pedidos(s.api, LOTES).length;
  await clicar(s.page, "Cadastrar o lote");
  const cad = await esperarPedido(s.api, LOTE, "POST", c0);
  ok(cad && JSON.stringify(cad.corpo) === JSON.stringify({ serie: 2027, primeiraFolha: 80001, totalFolhas: 10000 }), "cadastro: manda {serie, primeiraFolha, totalFolhas}", cad && cad.corpo);
  await esperarPedido(s.api, LOTES, "GET", l0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Lote da série 2027 cadastrado: 200 blocos, folhas 80\.001 a 90\.000\./.test(t) && /Lote 2027 · 200 blocos esperando a gráfica folhas 80\.001 a 90\.000 · blocos 1\.600 a 1\.799 0 chegaram · 0 entregues Marcar a chegada ›/.test(t),
    "cadastro: depois de salvar, o aviso e o lote novo esperando a gráfica", t.slice(0, 1600));
  // ---- desfazer a chegada (fora do desenho; decisão dele de 11/12/2026): o link discreto, o cartão com Cancelar e o botão vermelho, como nas outras telas ----
  const d0 = pedidos(s.api, DESFAZER, "POST").length;
  ok(await clicar(s.page, "Desfazer a chegada"), "desfazer: o link discreto no lote 2026");
  t = await textoTela(s.page);
  ok(/Desfazer a chegada do lote 2026\? Os blocos que chegaram voltam a esperar a gráfica, como no cadastro: os que vieram fora do pedido saem e os pulados voltam a existir\. Depois, marque a chegada de novo, com todas as faixas\. Cancelar Desfazer a chegada/.test(t),
    "desfazer: o cartão pergunta antes, com o que acontece", t.slice(0, 1600));
  await foto(s.page, "construido-desfazer-chegada-notebook");
  ok(await clicar(s.page, "Cancelar") && await quantos(s.page, "Cancelar") === 0 && pedidos(s.api, DESFAZER, "POST").length === d0, "desfazer: \"Cancelar\" fecha o cartão sem mandar nada");
  l0 = pedidos(s.api, LOTES).length;
  await clicar(s.page, "Desfazer a chegada");
  await clicar(s.page, "Desfazer a chegada");
  const df = await esperarPedido(s.api, DESFAZER, "POST", d0);
  ok(df && JSON.stringify(df.corpo) === JSON.stringify({ loteId: 7 }), "desfazer: manda {loteId}", df && df.corpo);
  await esperarPedido(s.api, LOTES, "GET", l0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Chegada desfeita: os 200 blocos do lote 2026 voltaram a esperar a gráfica\. Marque a chegada de novo, com todas as faixas que vieram\./.test(t)
    && /Lote 2026 · 200 blocos esperando a gráfica folhas 60\.001 a 70\.000 · blocos 1\.200 a 1\.399 0 chegaram · 0 entregues Marcar a chegada ›/.test(t)
    && await quantos(s.page, "Desfazer a chegada") === 0, "desfazer: o aviso e o lote 2026 de volta, esperando a gráfica", t.slice(0, 1600));
  ok(await clicar(s.page, "Voltar aos blocos") && /Blocos de recibo/.test(await textoTela(s.page)), "cadastro: \"Voltar aos blocos\" volta para a lista");
  await fechar(s, "cadastrar lote e desfazer a chegada (notebook)");
  // a recusa do servidor (um bloco do lote já tem folha registrada): a frase aparece no cartão e o lote fica como estava
  s = await abrir("geral", "notebook", { lote: "chegou", recusarDesfazer: true, agora: AGORA.cadastro });
  await clicar(s.page, "Cadastrar lote da gráfica");
  await calmo(s.page);
  await clicar(s.page, "Desfazer a chegada");
  await clicar(s.page, "Desfazer a chegada");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/O bloco 1\.200 já tem folha registrada: a chegada só se desfaz enquanto nenhum bloco do lote saiu da Tesouraria Geral nem tem folha registrada\./.test(t)
    && /Lote 2026 · 200 blocos 100 pulados/.test(t) && await quantos(s.page, "Cancelar") === 1, "desfazer: a recusa do servidor no cartão; o lote fica como estava", t.slice(0, 1600));
  await fechar(s, "a recusa do desfazer (notebook)");

  // ---- 2. A chegada com os números pulados (r28), a Geral no notebook, quinta 05/02/2026 10h15; o lote 2026 esperando a gráfica ----
  s = await abrir("geral", "notebook", { agora: AGORA.chegada });
  await clicar(s.page, "Cadastrar lote da gráfica");
  await calmo(s.page);
  l0 = pedidos(s.api, LOTES).length;
  await clicar(s.page, "Marcar a chegada ›");
  await esperarPedido(s.api, LOTES, "GET", l0);
  await calmo(s.page);
  const lidos = pedidos(s.api, LOTES).slice(l0).map((p) => p.busca.id || "lista");
  ok(lidos.includes("7") && lidos.includes("lista"), "chegada: lê o lote 2026 (o id) e a lista dos lotes (as outras séries)", lidos);
  t = await textoTela(s.page);
  ok(/Lote 2026: a chegada Blocos de recibo · só a Tesouraria Geral · quinta, 05\/02\/2026, 10h15 Voltar aos blocos/.test(t), "chegada: o título do desenho", t.slice(0, 300));
  // I1 do portão: a r28 manda digitar o que veio de verdade; nada vem preenchido e o botão só liga depois de digitar
  ok(JSON.stringify(await valores(s.page, ".faixa input")) === JSON.stringify(["", ""]), "chegada: a faixa vem vazia (digitar o que veio)", await valores(s.page, ".faixa input"));
  ok((await botao(s.page, "Confirmar a chegada"))?.desligado === true, "chegada: sem digitar, o botão fica desligado");
  ok(/As folhas que vieram de verdade pedido: 60\.001 a 70\.000 Confira na 1ª folha do 1º bloco e na última folha do último bloco de cada pacote, e digite o que veio\. Uma faixa para cada sequência\./.test(t)
    && /Quem recebeu João da Silva/.test(t), "chegada: o cartão das faixas e quem recebeu", t.slice(0, 900));
  ok(/Se a faixa não começa no início de um bloco \(folha terminada em 001 ou 051\), o sistema avisa antes de salvar: a 70\.000 é a última folha do bloco 1\.399; o bloco 1\.400 começa na 70\.001\./.test(t),
    "chegada: o aviso amarelo, com os números do pedido");
  ok(await s.page.evaluate(() => document.querySelector('#financeiroRaiz input[type="date"]').value) === "2026-02-05", "chegada: \"Quando chegaram\" vem com hoje");
  await escrever(s.page, ".faixa input", 0, "60.001");
  await escrever(s.page, ".faixa input", 1, "65.000");
  await clicar(s.page, "+ outra faixa");
  await escrever(s.page, ".faixa input", 2, "70.001");
  await escrever(s.page, ".faixa input", 3, "75.000");
  t = await textoTela(s.page);
  ok(/100 blocos · 1\.200 a 1\.299/.test(t) && /100 blocos · 1\.400 a 1\.499 ?fora do pedido/.test(t), "chegada: cada faixa com os blocos que ela cria (a de fora com a etiqueta)", t.slice(0, 1200));
  ok(/O que o sistema vê confere/.test(t) && /o pedido: 60\.001 a 70\.000 fora do pedido veio blocos 1\.200 a 1\.299 pulados blocos 1\.300 a 1\.399 veio blocos 1\.400 a 1\.499 60\.001 65\.000 70\.000 75\.000/.test(t)
    && /Pulados: da 65\.001 à 70\.000\. 5\.000 folhas, os blocos 1\.300 a 1\.399: estavam no pedido e não vieram\. Esses blocos não são criados, e nenhuma folha deles é aceita num lançamento\./.test(t)
    && /Da 60\.001 à 65\.000 100 blocos \+ Da 70\.001 à 75\.000 100 blocos = Blocos criados 200/.test(t)
    && /A faixa fora do pedido não repete nenhuma folha de outro lote\. O próximo lote começa na 75\.001\./.test(t), "chegada: a régua, os pulados, a conta e o próximo lote, como no desenho", t);
  ok((await botao(s.page, "Confirmar a chegada e criar os 200 blocos"))?.desligado === false, "chegada: o botão do desenho, ligado");
  await foto(s.page, "construido-r28-chegada-notebook");
  // a faixa que não começa um bloco (o caso do desenho: 70.000) e as faixas que se cruzam
  await escrever(s.page, ".faixa input", 2, "70.000");
  t = await textoTela(s.page);
  ok(/A folha 70\.000 não começa um bloco: é a 50ª folha do bloco 1\.399\. O bloco 1\.400 começa na 70\.001\./.test(t) && (await botao(s.page, "Confirmar a chegada"))?.desligado === true,
    "chegada: a faixa da 70.000 é recusada antes de salvar", t.slice(-700));
  await escrever(s.page, ".faixa input", 2, "64.001");
  t = await textoTela(s.page);
  ok(/As faixas 60\.001 a 65\.000 e 64\.001 a 75\.000 se cruzam: cada folha entra numa faixa só\./.test(t), "chegada: as faixas que se cruzam são recusadas antes de salvar");
  await escrever(s.page, ".faixa input", 2, "50.001");
  await escrever(s.page, ".faixa input", 3, "50.050");
  t = await textoTela(s.page);
  ok(/As folhas 50\.001 a 50\.050 cruzam o lote da série 2025: uma folha nunca repete de um lote para outro\./.test(t), "chegada: a folha de outro lote é recusada antes de salvar", t.slice(-700));
  // a trava do pedido (decisão dele de 11/12/2026), com o texto do servidor: um zero a mais (longe do pedido) e mais blocos do que o pedido
  await escrever(s.page, ".faixa input", 2, "600.001");
  await escrever(s.page, ".faixa input", 3, "605.000");
  t = await textoTela(s.page);
  ok(/As folhas 600\.001 a 605\.000 ficam longe do pedido do lote \(60\.001 a 70\.000\): fora dele, só vale o que continua logo depois, até a folha 75\.000 \(o tanto que a gráfica pulou\)\./.test(t)
    && (await botao(s.page, "Confirmar a chegada"))?.desligado === true, "chegada: a faixa longe do pedido é recusada antes de salvar", t.slice(-700));
  await escrever(s.page, ".faixa input", 2, "70.001");
  await escrever(s.page, ".faixa input", 3, "75.050");
  t = await textoTela(s.page);
  ok(/O pedido do lote foi de 200 blocos; com estas faixas, chegariam 201: confira as faixas\./.test(t) && (await botao(s.page, "Confirmar a chegada"))?.desligado === true,
    "chegada: mais blocos do que o pedido é recusado antes de salvar", t.slice(-700));
  await escrever(s.page, ".faixa input", 3, "75.000");
  // a data antes do cadastro do lote (10/01/2026)
  await dataDaChegada(s.page, "2026-01-09");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/A chegada não pode ser antes do cadastro do lote \(10\/01\/2026\)\./.test(t) && (await botao(s.page, "Confirmar a chegada"))?.desligado === true, "chegada: a data antes do cadastro é recusada antes de salvar", t.slice(0, 1500));
  await dataDaChegada(s.page, "2026-02-05");
  await calmo(s.page);
  await escrever(s.page, ".faixa input", 2, "70.001");
  await escrever(s.page, ".faixa input", 3, "75.000");
  const h0 = pedidos(s.api, CHEGADA, "POST").length;
  l0 = pedidos(s.api, LOTES).length;
  await clicar(s.page, "Confirmar a chegada e criar os 200 blocos");
  const ch = await esperarPedido(s.api, CHEGADA, "POST", h0);
  ok(ch && JSON.stringify(ch.corpo) === JSON.stringify({ loteId: 7, faixas: [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }], data: "2026-02-05" }),
    "chegada: manda {loteId, faixas, data}", ch && ch.corpo);
  await esperarPedido(s.api, LOTES, "GET", l0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Lote 2026: os blocos que vieram/.test(t) && /Chegaram 200 blocos da gráfica\. 100 blocos do pedido foram pulados: não foram criados\./.test(t), "chegada: depois de confirmar, os blocos que vieram, com o aviso", t.slice(0, 500));
  ok(/Blocos pedidos 200 60\.001 a 70\.000 Blocos criados 200 os que vieram de verdade Números pulados 100 blocos 1\.300 a 1\.399 O próximo lote 75\.001 começa nesta folha/.test(t),
    "pronto: os quatro números do desenho", t.slice(0, 900));
  ok(/Os blocos do lote 2026 do 1\.200 ao 1\.499 \+ 98 blocos antes \(1\.200 a 1\.297\) Bloco 1\.298 folhas 64\.901 a 64\.950 na Tesouraria Geral Bloco 1\.299 folhas 64\.951 a 65\.000 na Tesouraria Geral/.test(t)
    && /Pulados pela gráfica: blocos 1\.300 a 1\.399 folhas 65\.001 a 70\.000 · não existem Bloco 1\.400 folhas 70\.001 a 70\.050 na Tesouraria Geral Bloco 1\.401 folhas 70\.051 a 70\.100 na Tesouraria Geral \+ 98 blocos depois \(1\.402 a 1\.499\)/.test(t),
  "pronto: a lista com o pulo em vermelho no meio", t);
  ok(/A trilha do lote 2026 10\/01 09h05 João da Silva cadastrou o lote: 200 blocos, folhas 60\.001 a 70\.000 05\/02 10h20 João da Silva confirmou a chegada: 60\.001 a 65\.000 e 70\.001 a 75\.000 05\/02 10h20 Pulados: 65\.001 a 70\.000 \(blocos 1\.300 a 1\.399\), não criados/.test(t)
    && /Se um dia alguém digitar a folha 66\.200 num lançamento, o sistema recusa: essa folha não existe\./.test(t), "pronto: a trilha e o exemplo da folha que não existe", t.slice(-700));
  await foto(s.page, "construido-r28-pronto-notebook");
  await fechar(s, "a chegada (notebook)");

  // ---- a 2ª remessa (o I3 da reconferência de 11/12/2026, a nota (2) da r28): o lote 2026 com a 1ª remessa (60.001 a 65.000) e um bloco já
  // entregue; a gráfica manda o resto (65.001 a 70.000) e a chegada é marcada de novo no mesmo lote. A trilha mostra a chegada desfeita antes (o m8) ----
  s = await abrir("geral", "notebook", { lote: "metade", agora: AGORA.chegada });
  await clicar(s.page, "Cadastrar lote da gráfica");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Lote 2026 · 200 blocos 100 pulados folhas 60\.001 a 70\.000 · blocos 1\.200 a 1\.399 100 chegaram · 1 entregues Os blocos › Marcar a chegada ›/.test(t) && await quantos(s.page, "Desfazer a chegada") === 0,
    "2ª remessa: o lote com a 1ª remessa e um bloco entregue oferece marcar a chegada (sem o desfazer)", t.slice(0, 1600));
  l0 = pedidos(s.api, LOTES).length;
  await clicar(s.page, "Marcar a chegada ›");
  await esperarPedido(s.api, LOTES, "GET", l0);
  await calmo(s.page);
  await escrever(s.page, ".faixa input", 0, "65.001");
  await escrever(s.page, ".faixa input", 1, "70.000");
  t = await textoTela(s.page);
  ok(!/foi pulado pela gráfica|desfaça a chegada|confira as faixas|Pulados: da/.test(t) && /Da 65\.001 à 70\.000 100 blocos = Blocos criados 100/.test(t),
    "2ª remessa: a faixa que faltava passa sem aviso, e a régua fica sem pulados", t);
  ok((await botao(s.page, "Confirmar a chegada e criar os 100 blocos"))?.desligado === false, "2ª remessa: o botão liga");
  const h2 = pedidos(s.api, CHEGADA, "POST").length;
  l0 = pedidos(s.api, LOTES).length;
  await clicar(s.page, "Confirmar a chegada e criar os 100 blocos");
  const ch2 = await esperarPedido(s.api, CHEGADA, "POST", h2);
  ok(ch2 && JSON.stringify(ch2.corpo) === JSON.stringify({ loteId: 7, faixas: [{ primeiraFolha: 65001, ultimaFolha: 70000 }], data: "2026-02-05" }), "2ª remessa: manda só a faixa nova", ch2 && ch2.corpo);
  await esperarPedido(s.api, LOTES, "GET", l0);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Chegaram 100 blocos da gráfica\./.test(t) && /Blocos criados 200 os que vieram de verdade Números pulados 0 nenhum/.test(t), "2ª remessa: o lote fica com os 200 blocos e nenhum pulado", t.slice(0, 900));
  ok(/04\/02 10h00 João da Silva desfez a chegada: 60\.001 a 70\.000 05\/02 10h20 João da Silva confirmou a chegada: 60\.001 a 65\.000 05\/02 10h20 João da Silva confirmou a chegada: 65\.001 a 70\.000/.test(t),
    "pronto: a trilha com a chegada desfeita (o m8) e as duas remessas", t.slice(-800));
  await fechar(s, "a 2ª remessa e a trilha do desfazer (notebook)");

  // ---- 3. No celular (#163; a regra dele de 11/12/2026: toda função do notebook vai ao celular, mesmo sem desenho), a 360, 390 e 412 px: o botão
  // dourado no fim da lista, o cadastro com a prévia dos blocos, a chegada inteira (a data, quem recebeu, a conta e o próximo lote), os blocos que
  // vieram com os quatro números e onde cada um está, a trilha do lote e o "Os blocos ›" dos lotes que já chegaram ----
  // nada cortado no telefone: nenhum elemento passa da borda e nenhum texto some em reticências (fora das fileiras que rolam de lado)
  const cortes = (page) => page.evaluate(() => {
    const w = document.documentElement.clientWidth, achados = [];
    const rola = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; } return false; };
    for (const el of document.querySelectorAll("#financeiroRaiz *")) {
      if (!el.getClientRects().length || el.closest(".sv-escondido")) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > w + 1 || r.left < -1) && !rola(el)) achados.push(`fora da tela: ${el.tagName} ${el.textContent.trim().slice(0, 30)}`);
      if (getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) achados.push(`reticências: ${el.textContent.trim().slice(0, 40)}`);
    }
    return achados.slice(0, 6);
  });
  async function semCortes(page, rotulo) { const c = await cortes(page); ok(!c.length, `${rotulo}: nada cortado`, c); }
  for (const w of [360, 390, 412]) {
    s = await abrir("geral", "celular", { agora: AGORA.chegada });
    await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true });
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(/Procurar pelo número do bloco ou de uma folha/.test(t) && /Bloco 1\.401/.test(t) && /Cadastrar lote da gráfica$/.test(t.trim()) && pedidos(s.api, LOTES).length === 0,
      `celular ${w}: a lista dos blocos com o botão dourado do lote no fim`, t.slice(-300));
    const alto = await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.trim() === "Cadastrar lote da gráfica"); return b ? Math.round(b.getBoundingClientRect().height) : 0; });
    ok(alto >= 44, `celular ${w}: o botão do lote tem 44 px de altura`, alto);
    l0 = pedidos(s.api, LOTES).length;
    ok(await clicar(s.page, "Cadastrar lote da gráfica"), `celular ${w}: o botão dourado abre o cadastro`);
    await esperarPedido(s.api, LOTES, "GET", l0);
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(/Cadastrar lote da gráfica Ano \(série\)\*/.test(t) && /O sistema calcula/.test(t) && /Os lotes/.test(t), `celular ${w}: o cartão do cadastro, a conta e os lotes`, t.slice(0, 600));
    ok(/Uma folha não repete de um lote para outro: o sistema avisa\./.test(t) && !/O lote que a gráfica mandou/.test(t), `celular ${w}: o aviso curto do desenho`);
    await escrever(s.page, ".campos input", 0, "2027");
    await escrever(s.page, ".campos input", 1, "200");
    await escrever(s.page, ".campos input", 2, "80.001");
    t = await textoTela(s.page);
    ok(/Bloco 1\.600 folhas 80\.001 a 80\.050 Bloco 1\.601 folhas 80\.051 a 80\.100 Bloco 1\.602 folhas 80\.101 a 80\.150 \+ 196 blocos, um depois do outro Bloco 1\.799 folhas 89\.951 a 90\.000/.test(t),
      `celular ${w}: a prévia dos blocos (o primeiro, + 196, o último)`, t.slice(0, 1200));
    await semCortes(s.page, `celular ${w}: o cadastro`);
    await foto(s.page, `construido-163-cadastrar-${w}`, true);
    await clicar(s.page, "Marcar a chegada ›");
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(JSON.stringify(await valores(s.page, ".faixa input")) === JSON.stringify(["", ""]) && (await botao(s.page, "Confirmar a chegada"))?.desligado === true,
      `celular ${w}: a faixa vazia e o botão desligado até digitar`);
    ok(/Quando chegaram\*/.test(t) && /Quem recebeu João da Silva/.test(t)
      && await s.page.evaluate(() => document.querySelector('#financeiroRaiz input[type="date"]')?.value) === "2026-02-05", `celular ${w}: a data (hoje) e quem recebeu`, t.slice(0, 900));
    await escrever(s.page, ".faixa input", 0, "60.001");
    await escrever(s.page, ".faixa input", 1, "65.000");
    await clicar(s.page, "+ outra faixa");
    await escrever(s.page, ".faixa input", 2, "70.001");
    await escrever(s.page, ".faixa input", 3, "75.000");
    t = await textoTela(s.page);
    ok(/As folhas que vieram pedido: 60\.001 a 70\.000 Confira na 1ª e na última folha de cada pacote\./.test(t) && /Pulados: da 65\.001 à 70\.000\. Os blocos 1\.300 a 1\.399 não são criados\./.test(t)
      && /Da 60\.001 à 65\.000 100 blocos \+ Da 70\.001 à 75\.000 100 blocos = Blocos criados 200/.test(t)
      && /A faixa fora do pedido não repete nenhuma folha de outro lote\. O próximo lote começa na 75\.001\./.test(t) && /Confirmar e criar os 200 blocos/.test(t),
    `celular ${w}: a chegada com a conta e o próximo lote`, t);
    await semCortes(s.page, `celular ${w}: a chegada`);
    await foto(s.page, `construido-163-chegada-${w}`, true);
    // a data mudada no celular vai no POST
    await dataDaChegada(s.page, "2026-02-04");
    const hc = pedidos(s.api, CHEGADA, "POST").length;
    await clicar(s.page, "Confirmar e criar os 200 blocos");
    const chc = await esperarPedido(s.api, CHEGADA, "POST", hc);
    ok(chc && chc.corpo.data === "2026-02-04", `celular ${w}: a chegada vai com a data escolhida`, chc && chc.corpo);
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(/Blocos pedidos 200 60\.001 a 70\.000 Blocos criados 200 os que vieram de verdade Números pulados 100 blocos 1\.300 a 1\.399 O próximo lote 75\.001 começa nesta folha/.test(t)
      && /Pulados pela gráfica: blocos 1\.300 a 1\.399/.test(t) && /Bloco 1\.298 64\.901 a 64\.950 na Tesouraria Geral/.test(t), `celular ${w}: os blocos que vieram (os quatro números, a lista e onde cada um está)`, t);
    ok(/A trilha do lote 2026 10\/01 09h05 João da Silva cadastrou o lote: 200 blocos, folhas 60\.001 a 70\.000/.test(t) && /João da Silva confirmou a chegada: 60\.001 a 65\.000 e 70\.001 a 75\.000/.test(t)
      && /Se um dia alguém digitar a folha 66\.200 num lançamento, o sistema recusa: essa folha não existe\./.test(t), `celular ${w}: a trilha do lote`, t.slice(-700));
    await semCortes(s.page, `celular ${w}: os blocos que vieram`);
    await foto(s.page, `construido-163-pronto-${w}`, true);
    if (FOTOS && w === 360) { await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz h2, #financeiroRaiz h3")].find((h) => /A trilha do lote/.test(h.textContent))?.scrollIntoView({ block: "start" })); await foto(s.page, "construido-163-pronto-trilha-360"); }
    // de volta ao cadastro: o lote que chegou tem "Os blocos ›", que abre de novo os blocos e a trilha
    await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
    await calmo(s.page);
    await clicar(s.page, "Cadastrar lote da gráfica");
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(await quantos(s.page, "Os blocos ›") === 2, `celular ${w}: "Os blocos ›" nos dois lotes que já chegaram`, t.slice(0, 900));
    await clicar(s.page, "Os blocos ›");
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(/A trilha do lote 2026/.test(t) && /Blocos criados 200/.test(t), `celular ${w}: "Os blocos ›" abre os blocos e a trilha do lote`, t.slice(0, 400));
    await fechar(s, `o lote (celular ${w})`);
  }

  // ---- 4. Quem não cadastra: a área, a congregação e quem só vê (#142) ----
  for (const quem of ["area", "local", "soVer"]) {
    s = await abrir(quem, "notebook", { agora: AGORA.chegada });
    t = await textoTela(s.page);
    ok(!/Cadastrar lote da gráfica/.test(t) && pedidos(s.api, LOTES).length === 0, `${quem}: sem o botão do lote e sem ler os lotes`, t.slice(0, 300));
    await fechar(s, `sem o lote (${quem})`);
  }

  // ---- 5. O "Imprimir" do recibo do repasse (o recibo aceito, numa folha A4, com o código; a prévia não imprime) ----
  s = await abrir("local", "notebook", { repasse: "local", agora: "2026-12-03T11:30:00Z" });
  await s.page.evaluate(() => {
    const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Pessoas e repasses"));
    if (g && g.getAttribute("aria-expanded") === "false") g.click();
  });
  await calmo(s.page);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Repasses"); if (b) b.click(); });
  await calmo(s.page);
  await espera(300);
  await calmo(s.page);
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.trim() === "Ver"); if (b) b.click(); });
  await calmo(s.page);
  const temImprimir = await s.page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].some((b) => b.textContent.trim() === "Imprimir"));
  ok(temImprimir, "recibo: o recibo aceito tem \"Imprimir\"");
  // a impressão do navegador fica parada até a prova terminar: a folha montada é a que vai para a impressora
  await s.page.evaluate(() => { window.__impressoes = 0; window.print = () => { window.__impressoes++; }; });
  await s.page.evaluate(() => { const b = [...document.querySelectorAll('[role="dialog"] button')].find((x) => x.textContent.trim() === "Imprimir"); if (b) b.click(); });
  const fim = Date.now() + 5000;
  while (Date.now() < fim && !(await s.page.evaluate(() => window.__impressoes))) await espera(50);
  await s.page.emulateMediaType("print");
  const folha = await s.page.evaluate(() => {
    const f = document.querySelector(".sv-impressao.recibo");
    const m = f && f.querySelector(".moldura");
    const visiveis = [...document.body.children].filter((x) => getComputedStyle(x).display !== "none").length;
    return f ? { classe: document.body.classList.contains("sv-imprimindo"), mostra: getComputedStyle(f).display, texto: f.innerText.replace(/\s+/g, " "), largura: m ? Math.round(m.getBoundingClientRect().width) : 0, visiveis,
      qr: !!f.querySelector('svg[aria-label="QR para conferir o recibo"]') } : null;
  });
  ok(folha && folha.classe && folha.mostra === "block" && folha.visiveis === 1, "recibo: na impressão, só a folha do recibo aparece", folha && { ...folha, texto: undefined });
  // com a 2ª leva (a página de conferência, #127), o recibo impresso volta a ter o QR e a frase "Este papel é verdadeiro?", com o código
  ok(folha && /Recibo do repasse nº 2026-0412/.test(folha.texto) && /R4VN-27HB/.test(folha.texto) && /Este papel é verdadeiro\?/.test(folha.texto) && folha.qr,
    "recibo: a folha impressa tem o número, o código e o QR (\"Este papel é verdadeiro?\")", folha && { qr: folha.qr, texto: folha.texto.slice(-400) });
  ok(folha && folha.largura > 690 && folha.largura < 720, "recibo: o papel aumentado para a largura do A4 (1,7 vez)", folha && folha.largura);
  if (FOTOS) {
    fs.mkdirSync(FOTOS, { recursive: true });
    // a foto antes do PDF: o PDF dispara o "afterprint", e a folha sai do body
    const el = await s.page.$(".sv-impressao.recibo .moldura");
    if (el) await el.screenshot({ path: path.join(FOTOS, "construido-recibo-impresso.png") });
    await s.page.pdf({ path: path.join(FOTOS, "construido-recibo-impresso.pdf"), preferCSSPageSize: true, printBackground: true });
  }
  await s.page.emulateMediaType(null);
  await s.page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await calmo(s.page);
  ok(await s.page.evaluate(() => !document.querySelector(".sv-impressao") && !document.body.classList.contains("sv-imprimindo")), "recibo: depois de imprimir, a folha sai do body");
  await fechar(s, "imprimir o recibo");
};
