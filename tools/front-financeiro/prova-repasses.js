// prova-repasses.js — a prova do repasse e do recibo do repasse (parte 5: r27-repasse op. 1) no Edge sem tela, com a CSP final. Chamada pelo
// navegador.js (SO=repasses), que passa as ferramentas. Os dados são de mentira (dados-repasses.js, a regra de verdade do servidor): Vila Nova
// repassa a cada 10 dias em novembro; a Geral recebe o 2º (20/11) e o 3º, o último (03/12); Vila Nova manda o 3º; a área acompanha.
// Prova o que a tela mostra E o que ela manda ao servidor (o corpo de cada POST), as recusas do servidor na tela e o recibo com o QR.
"use strict";
const { semCortes } = require("./cortes.js");

module.exports = async function provarRepasses(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/repasses";
  const AGORA = { semana: "2026-11-20T18:40:00Z", fim: "2026-12-03T13:20:00Z", local: "2026-12-03T11:30:00Z", area: "2026-12-03T12:00:00Z" };
  const texto = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));

  async function irMenu(s, rotulo, caminho = P) {
    const antes = pedidos(s.api, caminho).length;
    // o grupo "Pessoas e repasses" vem fechado na primeira visita (só o grupo da função escolhida abre): abre antes
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Pessoas e repasses"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    await s.page.evaluate((r) => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r); if (b) b.click(); }, rotulo);
    await calmo(s.page);
    await esperarPedido(s.api, caminho, "GET", antes);
    await calmo(s.page);
  }
  async function escolherVilaNova(s) {
    await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
    await calmo(s.page);
    const antes = pedidos(s.api, P).length;
    await s.page.keyboard.type("Vila");
    await calmo(s.page);
    await s.page.keyboard.press("Enter");
    const r = await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
    return r;
  }
  async function digitarEspecie(page, rotulo, valor) {
    await page.evaluate((r) => { const e = document.querySelector(`#financeiroRaiz input[aria-label="${r}"]`); if (e) { e.focus(); e.select(); } }, rotulo);
    await page.keyboard.press("Backspace");
    await page.keyboard.type(valor, { delay: 8 });
    await calmo(page);
  }
  const dialogo = (page) => page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-label*="recibo"]');
    return d ? { texto: d.innerText.replace(/\s+/g, " "), qr: !!d.querySelector('svg[aria-label="QR para conferir o recibo"] path[d^="M"]') } : null;
  });
  const fecharDialogo = async (page) => { await page.evaluate(() => { const b = [...document.querySelectorAll('[role="dialog"][aria-label*="recibo"] button')].find((x) => x.textContent.includes("Fechar")); if (b) b.click(); }); await calmo(page); };

  // ---- a Geral recebe o último de novembro (03/12, 10h20), no notebook ----
  let s = await abrir("geral", "notebook", { repasse: "fim", agora: AGORA.fim });
  await irMenu(s, "Repasses");
  let t = await textoTela(s.page);
  ok(/Escolha a congregação/.test(t) && /Recebendo de/.test(t), "geral: sem congregação, o vazio e o seletor \"Recebendo de\"", t.slice(0, 300));
  const pv = await escolherVilaNova(s);
  ok(pv && pv.busca.congregacaoId === "2", "geral: escolher Vila Nova lê o repasse dela", pv);
  t = await textoTela(s.page);
  ok(/Receber o repasse: Vila Nova/.test(t) && /o 3º de novembro \(21 a 30\/11\), o último do mês · quinta, 03\/12\/2026, 10h20/.test(t), "geral fim: o título e a linha de baixo do desenho", t.slice(0, 400));
  ok(/Novembro de Vila Nova repassa a cada 10 dias/.test(t) && /1º repasse · 01 a 10\/11 recibo 0412 · R\$ 5\.700,00/.test(t) && /2º repasse · 11 a 20\/11 recibo 0438 · R\$ 5\.920,00/.test(t)
    && /3º repasse · 21 a 30\/11 agora · o último do mês/.test(t), "geral fim: os repasses do mês no alto (os aceitos com o recibo; o de agora)", t.slice(0, 600));
  ok(/O que Vila Nova lançou/.test(t) && /Dízimos R\$ 4\.420,00/.test(t) && /Lançado no período R\$ 4\.900,00/.test(t), "geral fim: 1. o que foi lançado, com a conta", t.slice(0, 900));
  ok(/O Pix: 12 lançados, para conferir no extrato/.test(t) && /Dalva Ribeiro 120,00 folha 70\.131/.test(t) && /\+ 8 Pix 2\.555,00/.test(t), "geral fim: 2. os Pix (4 e o resto em número)", t.slice(0, 1200));
  ok(/A espécie: contada na hora/.test(t) && /Lançado em espécie R\$ 1\.520,00/.test(t) && /Rute entregou \(contado agora\)/.test(t), "geral fim: 3. a espécie com o campo", t.slice(0, 1400));
  ok(/Aceitar e dar o recibo recibo 0461 · uma via, com as assinaturas e o QR/.test(t), "geral fim: 4. o número do recibo previsto");
  ok(/O último de novembro: o relatório fecha/.test(t) && /Arrecadado em novembro \(3 repasses\) R\$ 16\.520,00/.test(t) && /A parte da Geral do mês \(60% do líquido\) R\$ 9\.912,00/.test(t) && /ao aceitar, sai do saldo de Vila Nova só a parte da Geral deste repasse/.test(t),
    "geral fim: 5. o relatório que fecha (sem despesa fixa, nada sai antes de dividir)", t.slice(-900));
  ok(!/rovisório/.test(t), "geral fim: 5. nada de provisório (as despesas congregacionais já entram, #217)", t.slice(-900));
  // sem a espécie contada: a recusa do servidor na tela
  let antes = pedidos(s.api, `${P}/aceitar`, "POST").length;
  await clicar(s.page, "Aceitar, fechar novembro e dar o recibo");
  let post = await esperarPedido(s.api, `${P}/aceitar`, "POST", antes);
  await calmo(s.page);
  ok(post && post.corpo.id === 43 && post.corpo.entregue === "", "geral: aceitar sem a espécie manda o campo vazio (o servidor confere)", post && post.corpo);
  t = await textoTela(s.page);
  ok(/Digite quanto foi entregue em espécie, contado agora \(pode ser 0,00\)\./.test(t), "geral: a recusa \"digite quanto foi entregue\" aparece");
  await digitarEspecie(s.page, "Quanto foi entregue em espécie, contado agora", "2.000,00");
  antes = pedidos(s.api, `${P}/aceitar`, "POST").length;
  await clicar(s.page, "Aceitar, fechar novembro e dar o recibo");
  await esperarPedido(s.api, `${P}/aceitar`, "POST", antes);
  await calmo(s.page);
  ok(/Vila Nova tem R\$ 1\.520,00 em espécie para entregar: confira o valor contado\./.test(await textoTela(s.page)), "geral: mais do que ela tem: a recusa do servidor");
  await digitarEspecie(s.page, "Quanto foi entregue em espécie, contado agora", "1.110,00");
  t = await textoTela(s.page);
  ok(/Fica com Vila Nova, em espécie R\$ 410,00/.test(t) && /A espécie, que entra agora R\$ 1\.110,00/.test(t) && /Recebido neste repasse R\$ 4\.490,00/.test(t)
    && /Saldo de Vila Nova na Geral: R\$ 11\.208,00 − R\$ 2\.940,00 = R\$ 8\.268,00, que já são dela\./.test(t), "geral: com a espécie digitada, as contas do 3º, do 4º e do 5º passo", t.slice(-1200));
  // a prévia do recibo inteiro
  await clicar(s.page, "Ver o recibo inteiro ›");
  let d = await dialogo(s.page);
  ok(d && /Assim sai o recibo/.test(d.texto) && /nº 2026-0461/.test(d.texto) && /Recebemos da Congregação Vila Nova \(Área 2\), pelas mãos de Rute Santos, os dízimos e as ofertas de 21 a 30\/11\/2026\./.test(d.texto)
    && /recebido R\$ 4\.490,00/.test(d.texto) && /Ficou com a congregação, em espécie R\$ 410,00/.test(d.texto) && /da 70\.128 à 70\.164, 35 folhas/.test(d.texto) && !d.qr && /o QR sai ao aceitar/.test(d.texto),
    "geral: a prévia do recibo (o número previsto, a espécie digitada, o QR só ao aceitar)", d && d.texto.slice(0, 900));
  await fecharDialogo(s.page);
  ok(!(await dialogo(s.page)), "geral: \"Fechar\" fecha a prévia");
  antes = pedidos(s.api, `${P}/aceitar`, "POST").length;
  const recAntes = pedidos(s.api, `${P}/recibo`).length;
  await clicar(s.page, "Aceitar, fechar novembro e dar o recibo");
  post = await esperarPedido(s.api, `${P}/aceitar`, "POST", antes);
  const rec = await esperarPedido(s.api, `${P}/recibo`, "GET", recAntes);
  await calmo(s.page);
  ok(post && post.corpo.id === 43 && post.corpo.entregue === "1.110,00", "geral: aceitar manda {id, entregue} como digitado", post && post.corpo);
  ok(rec && rec.busca.id === "43", "geral: depois de aceitar, abre o recibo de verdade", rec);
  d = await dialogo(s.page);
  ok(d && /Recibo nº 2026-0461/.test(d.texto) && d.qr && /R4VN-27KD/.test(d.texto) && /app\.ieadespa\.exemplo\/conferir-financeiro\.html/.test(d.texto)
    && /Emitido pelo sistema em 03\/12\/2026, às 10h31, por João da Silva · uma via só/.test(d.texto) && /O último de novembro: o relatório fecha/.test(d.texto)
    && /A parte da Geral do mês \(60%\) R\$ 9\.912,00/.test(d.texto) && !/Sai do saldo de Vila Nova/.test(d.texto) && /21 a 30\/11 R\$ 4\.490,00 este recibo/.test(d.texto)
    && !/rovisório/.test(d.texto),
    "geral: o recibo aceito, com o QR, o código, o relatório e o rodapé", d && d.texto.slice(0, 1200));
  await fecharDialogo(s.page);
  t = await textoTela(s.page);
  ok(/O relatório de novembro fechou/.test(t), "geral: depois de aceitar o último, novembro fechou", t.slice(0, 400));
  const aviso = await s.page.evaluate(() => { const x = [...document.querySelectorAll("#toastContainer .toast")]; return x.length ? x[x.length - 1].textContent : ""; });
  ok(/O relatório de novembro fechou: a parte da Geral do mês é R\$ 9\.912,00\. Do saldo de Vila Nova saiu agora a parte da Geral deste repasse, R\$ 2\.940,00\./.test(aviso),
    "geral: o aviso do aceite diz a parte da Geral do mês e a deste repasse", aviso);
  await fechar(s, "repasses geral fim (notebook)");

  // ---- a Geral recebe o 2º (20/11, 15h40): ainda não é o último ----
  s = await abrir("geral", "notebook", { repasse: "semana", agora: AGORA.semana });
  await irMenu(s, "Repasses");
  await escolherVilaNova(s);
  t = await textoTela(s.page);
  ok(/o 2º de novembro \(11 a 20\/11\) · sexta, 20\/11\/2026, 15h40/.test(t) && /Ainda não é o último de novembro\./.test(t) && !/O último de novembro: o relatório fecha/.test(t)
    && /O Pix: 13 lançados/.test(t), "geral semana: o 2º, sem o 5º passo e com o aviso", t.slice(0, 800));
  ok(/3 3º repasse · 21 a 30\/11 o último do mês/.test(t) && /O relatório só fecha no 3º repasse \(21 a 30\/11\)\. Do saldo de Vila Nova na Geral sai só a parte da Geral deste repasse \(R\$ 3\.552,00\); a espécie de hoje soma\./.test(t),
    "geral semana: o 3º vem depois, no alto e no aviso (o r27)", t.slice(0, 1600));
  ok(await page$Botao(s.page, "Aceitar e dar o recibo"), "geral semana: o botão sem \"fechar novembro\"");
  await fechar(s, "repasses geral semana (notebook)");

  // ---- Vila Nova manda o 3º (03/12, 08h30), no notebook ----
  s = await abrir("local", "notebook", { repasse: "local", agora: AGORA.local });
  await irMenu(s, "Repasses");
  t = await textoTela(s.page);
  const lido = pedidos(s.api, P).slice(-1)[0];
  ok(lido && !lido.busca.congregacaoId, "local: a congregação lê o dela sem dizer qual (o servidor sabe)", lido);
  ok(/A sua congregação Vila Nova/.test(t) && /Quanto vai levar à Geral\? R\$/.test(t), "local: o cadeado com o nome dela e o R$ dentro da caixa (o r27)", t.slice(0, 1200));
  ok(/Mandar o repasse para a Geral/.test(t) && /Vila Nova · quinta, 03\/12\/2026, 08h30/.test(t) && /O 3º repasse de novembro: 21 a 30\/11/.test(t) && /o sistema continua de onde parou/.test(t)
    && /Lançado de 21 a 30\/11 R\$ 4\.900,00/.test(t) && /Em Pix: R\$ 3\.380,00 \(12 Pix\)/.test(t) && /Em espécie: R\$ 1\.520,00/.test(t), "local: o cartão de mandar do desenho", t.slice(0, 900));
  const marcado = await s.page.evaluate(() => [...document.querySelectorAll('#financeiroRaiz [role="radio"]')].map((b) => `${b.textContent.trim()}=${b.getAttribute("aria-checked")}`));
  ok(marcado.join("|") === "Sim: mandar o relatório de novembro junto=true|Não=false", "local: novembro já passou: \"Sim\" vem marcado", marcado);
  ok(/1º · 01 a 10\/11 recebido em 10\/11 · recibo 0412 R\$ 5\.700,00 Ver/.test(t) && /2º · 11 a 20\/11 recebido em 20\/11 · recibo 0438 R\$ 5\.920,00 Ver/.test(t),
    "local: os repasses de novembro à direita, com o recibo de cada um", t.slice(-900));
  ok(/o relatório fecha: a parte da Geral do mês é R\$ 9\.912,00; do saldo de Vila Nova na Geral sai só a parte da Geral deste repasse\./.test(t), "local: o aviso do último, com a parte da Geral do mês", t.slice(-900));
  await digitarEspecie(s.page, "Quanto vai levar à Geral, em espécie", "1.110,00");
  t = await textoTela(s.page);
  ok(/Ficam R\$ 410,00 com Vila Nova: o recibo diz quanto ficou, e o gasto desse dinheiro não se lança\./.test(t) && /3º · 21 a 30\/11 vai: Pix 3\.380,00 \+ espécie 1\.110,00 R\$ 4\.490,00/.test(t),
    "local: o que fica e o que vai, enquanto digita", t.slice(-900));
  // o recibo do 1º
  const r0 = pedidos(s.api, `${P}/recibo`).length;
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.trim() === "Ver"); if (b) b.click(); });
  const rr = await esperarPedido(s.api, `${P}/recibo`, "GET", r0);
  await calmo(s.page);
  d = await dialogo(s.page);
  ok(rr && rr.busca.id === "41" && d && /Recibo nº 2026-0412/.test(d.texto) && d.qr && /O relatório de novembro ainda não fecha/.test(d.texto) && /01 a 10\/11 R\$ 5\.700,00 este recibo/.test(d.texto),
    "local: \"Ver\" abre o recibo do 1º, com o QR", d && d.texto.slice(0, 600));
  await fecharDialogo(s.page);
  antes = pedidos(s.api, `${P}/mandar`, "POST").length;
  await clicar(s.page, "Mandar para a Geral conferir");
  post = await esperarPedido(s.api, `${P}/mandar`, "POST", antes);
  await calmo(s.page);
  ok(post && post.corpo.congregacaoId === 2 && post.corpo.vaiLevar === "1.110,00" && post.corpo.ultimo === true, "local: mandar leva {congregacaoId, vaiLevar, ultimo}", post && post.corpo);
  t = await textoTela(s.page);
  ok(/esperando a Geral conferir/.test(t) && /Vai à Geral: R\$ 1\.110,00 · ficam R\$ 410,00 aqui/.test(t) && /Mandado por Rute Santos\./.test(t) && /É o último de novembro: o relatório foi junto\./.test(t),
    "local: depois de mandar, o cartão espera a Geral", t.slice(0, 900));
  await fechar(s, "repasses local (notebook)");

  // ---- com Pix esperando a ligação, não se manda ----
  s = await abrir("local", "notebook", { repasse: "local", agora: AGORA.local, paraLigar: 1 });
  await irMenu(s, "Repasses");
  t = await textoTela(s.page);
  const desligado = await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.trim() === "Mandar para a Geral conferir"); return b ? b.disabled : null; });
  ok(/Há 1 dízimo por Pix para ligar\./.test(t) && desligado === true, "local: com 1 Pix para ligar, o aviso e o botão desligado (a trava do r22)", { desligado });
  await fechar(s, "repasses local com Pix para ligar");

  // ---- a área acompanha (03/12) ----
  s = await abrir("area", "notebook", { repasse: "fim", agora: AGORA.area });
  await irMenu(s, "Repasses da área", `${P}/area`);
  t = await textoTela(s.page);
  ok(/Os repasses da Área 2/.test(t) && /novembro de 2026 · a área acompanha · quinta, 03\/12\/2026/.test(t), "área: o título e a linha de baixo", t.slice(0, 300));
  ok(/Relatórios de novembro fechados 9 de 12 pela Tesouraria Geral/.test(t) && /Esperando 2 1 a conferir e 1 falta o último repasse/.test(t) && /Atrasado 1 Boa Esperança .*: vai junto com dezembro/.test(t),
    "área: os 3 números do desenho", t.slice(0, 700));
  ok(/Vila Nova a cada 10 dias 3 de 3 fechado em 03\/12 R\$ 16\.110,00 R\$ 0,00 R\$ 410,00/.test(t) && /Monte Sião a cada 15 dias 1 de 2 falta o último R\$ 2\.360,00 R\$ 900,00 R\$ 1\.150,00/.test(t)
    && /\+ 6 congregações da Área 2, todas com o relatório de novembro fechado/.test(t) && !/Betel/.test(t), "área: a tabela (6 linhas) e o resto das fechadas numa linha", t.slice(0, 1500));
  antes = pedidos(s.api, P).length;
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.fila")].find((x) => x.textContent.startsWith("Vila Nova")); if (b) b.click(); });
  const pa = await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(pa && pa.busca.congregacaoId === "2" && /Os repasses de Vila Nova/.test(t) && /esperando a Geral conferir/.test(t) && !/Mandar para a Geral conferir/.test(t)
    && !/Aceitar/.test(t), "área: abrir Vila Nova só para acompanhar (sem mandar nem aceitar)", t.slice(0, 600));
  await fechar(s, "repasses área (notebook)");

  // ---- o celular ----
  s = await abrir("geral", "celular", { repasse: "fim", agora: AGORA.fim });
  await irMenu(s, "Repasses");
  await escolherVilaNova(s);
  t = await textoTela(s.page);
  ok(/Vila Nova · 21 a 30\/11/.test(t) && /Lançado Pix 3\.380,00 · espécie 1\.520,00 R\$ 4\.900,00/.test(t) && /Recebido neste repasse recibo 0461 · uma via, com o QR/.test(t)
    && /5\. O relatório de novembro fecha/.test(t) && /Aceitar, fechar novembro e dar o recibo/.test(t), "geral celular: a lista dos 4 passos, o 5º e o botão", t.slice(0, 900));
  ok(!/rovisório/.test(t), "geral celular: nada de provisório", t.slice(0, 1400));
  ok(/Receber o repasse/.test(await texto(s.page)), "geral celular: \"Receber o repasse\" na barra do alto");
  await fechar(s, "repasses geral fim (celular)");
  s = await abrir("local", "celular", { repasse: "local", agora: AGORA.local });
  await irMenu(s, "Repasses");
  t = await textoTela(s.page);
  ok(/O 3º repasse de novembro: 21 a 30\/11/.test(t) && /Quanto vai levar à Geral\?/.test(t) && /Sim: o relatório vai junto/.test(t), "local celular: o cartão de mandar", t.slice(0, 700));
  // #163 (a regra dele de 11/12/2026: toda função do notebook vai ao celular): os repasses do mês com o "Ver" e o aviso do aceite, embaixo do cartão
  ok(/Os repasses de novembro 1º · 01 a 10\/11 recebido em 10\/11 · recibo 0412 R\$ 5\.700,00 Ver/.test(t) && /2º · 11 a 20\/11 recebido em 20\/11 · recibo 0438 R\$ 5\.920,00 Ver/.test(t)
    && /o relatório fecha: a parte da Geral do mês é R\$ 9\.912,00; do saldo de Vila Nova na Geral sai só a parte da Geral deste repasse\./.test(t), "local celular: os repasses do mês e o aviso do aceite", t.slice(-900));
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `local celular ${w}: o mandar e a lista do mês`); }
  const rc0 = pedidos(s.api, `${P}/recibo`).length;
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.trim() === "Ver"); if (b) b.click(); });
  const rc = await esperarPedido(s.api, `${P}/recibo`, "GET", rc0);
  await calmo(s.page);
  d = await dialogo(s.page);
  ok(rc && rc.busca.id === "41" && d && /Recibo nº 2026-0412/.test(d.texto) && d.qr, "local celular: \"Ver\" abre o recibo do 1º, com o QR", d && d.texto.slice(0, 300));
  await fecharDialogo(s.page);
  await fechar(s, "repasses local (celular)");
  s = await abrir("area", "celular", { repasse: "fim", agora: AGORA.area });
  await irMenu(s, "Repasses da área", `${P}/area`);
  t = await textoTela(s.page);
  ok(/Relatórios de novembro fechados 9 de 12 pela Tesouraria Geral/.test(t) && /Esperando 2 1 a conferir e 1 falta o último repasse/.test(t) && /Atrasado 1 Boa Esperança .*: vai junto com dezembro/.test(t)
    && /Monte Sião a cada 15 dias · 1 de 2 repasses recebido no mês R\$ 2\.360,00 ficou com ela R\$ 900,00 ainda a entregar R\$ 1\.150,00 falta o último/.test(t) && /A área acompanha\./.test(t),
    "área celular: os 3 números (#163), a lista com o recebido no mês, o que ficou com ela e o que falta entregar, e o aviso", t.slice(0, 900));
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `área celular ${w}: os repasses da área`); }
  await fechar(s, "repasses área (celular)");

  // ---- #217: a despesa fixa paga sai do repasse antes de dividir (R$ 1.250,00, a do desenho r27): 16.520,00 − 1.250,00 = 15.270,00; a Geral 9.162,00 ----
  const foto = async (x, nome) => { if (process.env.FOTOS) await x.page.screenshot({ path: require("path").join(process.env.FOTOS, `construido-217-${nome}.png`) }); };
  for (const aparelho of ["notebook", "celular"]) {
    s = await abrir("geral", aparelho, { repasse: "fim", agora: AGORA.fim, fixa: 1250 });
    await irMenu(s, "Repasses");
    await escolherVilaNova(s);
    await digitarEspecie(s.page, "Quanto foi entregue em espécie, contado agora", "1.110,00");
    t = await textoTela(s.page);
    ok(/R\$ 16\.520,00/.test(t) && /1\.250,00/.test(t) && /R\$ 15\.270,00/.test(t) && /R\$ 9\.162,00/.test(t) && /R\$ 7\.768,00/.test(t),
      `fixa, geral ${aparelho}: o relatório que fecha tira as despesas antes de dividir; o saldo fica 11.208,00 − 1.250,00 − 2.190,00 = 7.768,00`, t.slice(-1300));
    if (aparelho === "notebook") ok(/ao aceitar, saem do saldo as despesas e a parte da Geral/.test(t)
      && /Saldo de Vila Nova na Geral: R\$ 11\.208,00 − R\$ 1\.250,00 − R\$ 2\.190,00 = R\$ 7\.768,00, que já são dela\./.test(t), "fixa, geral notebook: a conta do saldo por extenso", t.slice(-900));
    else for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `fixa, geral celular ${w}: o receber`); }
    await foto(s, `receber-${aparelho}`);
    antes = pedidos(s.api, `${P}/recibo`).length;
    await clicar(s.page, "Aceitar, fechar novembro e dar o recibo");
    await esperarPedido(s.api, `${P}/recibo`, "GET", antes);
    await calmo(s.page);
    d = await dialogo(s.page);
    ok(d && /Despesas congregacionais[^R]*R\$ 1\.250,00/.test(d.texto) && /A parte da Geral do mês \(60%\) R\$ 9\.162,00/.test(d.texto), `fixa, geral ${aparelho}: o recibo com as despesas e a parte da Geral`, d && d.texto.slice(0, 1200));
    const avisou = await s.page.evaluate(() => { const x = [...document.querySelectorAll("#toastContainer .toast")]; return x.length ? x[x.length - 1].textContent : ""; });
    ok(/R\$ 2\.190,00\. Antes de dividir, saíram deste repasse R\$ 1\.250,00 de despesas congregacionais\./.test(avisou), `fixa, geral ${aparelho}: o aviso do aceite`, avisou);
    await foto(s, `recibo-${aparelho}`);
    await fechar(s, `repasses com a fixa, geral (${aparelho})`);
    s = await abrir("local", aparelho, { repasse: "local", agora: AGORA.local, fixa: 1250 });
    await irMenu(s, "Repasses");
    t = await textoTela(s.page);
    ok(/a parte da Geral do mês é R\$ 9\.162,00; R\$ 1\.250,00 de despesas congregacionais saem antes de dividir; do saldo de Vila Nova na Geral sai também a parte da Geral deste repasse\./.test(t), `fixa, local ${aparelho}: o que acontece quando a Geral aceitar`, t.slice(-700));
    await foto(s, `mandar-${aparelho}`);
    await fechar(s, `repasses com a fixa, local (${aparelho})`);
  }
  // o 2º repasse (não é o último): a fixa sai dele do mesmo jeito
  s = await abrir("geral", "notebook", { repasse: "semana", agora: AGORA.semana, fixa: 1250 });
  await irMenu(s, "Repasses");
  await escolherVilaNova(s);
  t = await textoTela(s.page);
  ok(/Ainda não é o último de novembro\./.test(t) && /Antes de dividir, saem deste repasse R\$ 1\.250,00 de despesas congregacionais\. Do saldo/.test(t) && /R\$ 2\.802,00/.test(t),
    "fixa, geral no 2º repasse: 5.920,00 − 1.250,00 = 4.670,00; a parte da Geral é 2.802,00", t.slice(-700));
  await fechar(s, "repasses com a fixa, o 2º");
  await espera(10);

  async function page$Botao(page, rotulo) {
    return page.evaluate((r) => [...document.querySelectorAll("#financeiroRaiz button")].some((b) => b.textContent.replace(/\s+/g, " ").trim() === r && b.offsetParent !== null), rotulo);
  }
};
