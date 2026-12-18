// prova-despesas.js — a prova das despesas da congregação (#137; desenho aprovado: rodada 38, versão única) no Edge sem tela, com a CSP final.
// Chamada pelo navegador.js (SO=despesas), que passa as ferramentas. Os dados são de mentira (dados-despesas.js): Vila Nova em fevereiro de 2027.
// Prova o que cada nível vê (a tesoureira, o dirigente só com as despesas, a área, a Tesouraria Geral e o Presidente), o que a tela manda ao servidor
// e quem não vê "Saídas". Com FOTOS=<pasta>, as fotos do construído (construido-137-*), para o par aprovado × construído.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
// uma imagem de 1 pixel (a foto da nota, de mentira)
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

module.exports = async function provarDespesas(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/despesas";
  const DIA16 = "2027-02-16T13:00:00Z", DIA09 = "2027-02-09T13:00:00Z";
  const NOTA = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "prova-despesas-")), "nota-mercado-0802.png");
  fs.writeFileSync(NOTA, Buffer.from(PNG, "base64"));
  const BOLETO = path.join(path.dirname(NOTA), "boleto-internet-fevereiro.png");
  fs.writeFileSync(BOLETO, Buffer.from(PNG, "base64"));

  async function foto(s, nome) {
    if (!process.env.FOTOS) return;
    fs.mkdirSync(process.env.FOTOS, { recursive: true });
    // sem o aviso do ato anterior (some sozinho em segundos), para a foto ficar como o desenho
    await s.page.evaluate(() => { const c = document.querySelector(".conteudo"); if (c) c.scrollTop = 0; window.scrollTo(0, 0); document.querySelectorAll("#toastContainer .toast").forEach((x) => x.remove()); });
    // a tela inteira: a janela cresce até a altura do conteúdo (o fullPage do puppeteer pega o menu no meio da transição, estreito)
    const vp = s.page.viewport();
    const alto = await s.page.evaluate(() => Math.max(...[...document.querySelectorAll(".conteudo, #financeiroRaiz")].map((e) => e.scrollHeight + e.getBoundingClientRect().top)));
    if (alto > vp.height) { await s.page.setViewport({ ...vp, height: Math.ceil(alto) }); await calmo(s.page); await new Promise((r) => setTimeout(r, 400)); }
    await s.page.screenshot({ path: path.join(process.env.FOTOS, `construido-137-${nome}.png`) });
    if (alto > vp.height) { await s.page.setViewport(vp); await calmo(s.page); }
  }
  async function itensDoMenu(page) {
    // abre os grupos fechados para ler todos os itens e fecha de novo (a foto fica como o desenho: só o grupo da tela aberto)
    await page.evaluate(() => { for (const g of document.querySelectorAll("button.cab[aria-expanded=\"false\"]")) { g.dataset.provaAbriu = "1"; g.click(); } });
    await calmo(page);
    const itens = await page.evaluate(() => [...document.querySelectorAll("nav.menu-mod button, nav.menu-mod a")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
    await page.evaluate(() => { for (const g of document.querySelectorAll("button.cab[data-prova-abriu]")) { delete g.dataset.provaAbriu; g.click(); } });
    await calmo(page);
    return itens;
  }
  async function irSaidas(s) {
    const antes = pedidos(s.api, P).length + pedidos(s.api, `${P}/fila`).length + pedidos(s.api, `${P}/area`).length;
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Tesouraria do dia a dia"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Saídas"); if (b) b.click(); });
    await calmo(s.page);
    const depois = () => pedidos(s.api, P).length + pedidos(s.api, `${P}/fila`).length + pedidos(s.api, `${P}/area`).length;
    for (let i = 0; i < 30 && depois() === antes; i++) await new Promise((r) => setTimeout(r, 100));
    await calmo(s.page);
  }
  async function clicar(page, texto, seletor = "#financeiroRaiz button") {
    const achou = await page.evaluate((x, sel) => { const b = [...document.querySelectorAll(sel)].find((e) => e.textContent.replace(/\s+/g, " ").trim().startsWith(x)); if (b) b.click(); return !!b; }, texto, seletor);
    await calmo(page);
    return achou;
  }
  async function digitar(page, rotulo, valor) {
    await page.evaluate((r, v) => {
      const l = [...document.querySelectorAll("#financeiroRaiz label.campo")].find((x) => x.querySelector(".rot")?.textContent.replace(/\*/g, "").trim().startsWith(r));
      const i = l && l.querySelector("input");
      if (!i) return;
      i.value = v;
      i.dispatchEvent(new Event("input", { bubbles: true }));
    }, rotulo, valor);
    await calmo(page);
  }

  // ---- a tesoureira de Vila Nova (o Financeiro e as despesas), no notebook, em 16/02/2027 ----
  let s = await abrir("localDesp", "notebook", { agora: DIA16 });
  let menu = await itensDoMenu(s.page);
  ok(menu.includes("Saídas") && menu.includes("Lançamentos") && menu.includes("Caixa da congregação") && !menu.includes("Saldo na Geral"),
    "tesoureira: \"Saídas\", \"Lançamentos\" e o nome novo \"Caixa da congregação\" no menu", menu.slice(0, 40));
  await irSaidas(s);
  let t = await textoTela(s.page);
  ok(/As despesas de Vila Nova o que a congregação cadastrou e o que a Geral fez · terça, 16\/02\/2027/.test(t), "tesoureira: o título e a linha de baixo", t.slice(0, 200));
  ok(/Caixa de Vila Nova −R\$ 30,00 a recompor Falta a nota 1 até o fechamento Confira o valor 1 internet e telefone, que repete Esperando a Geral 1 água, de 15\/02/.test(t),
    "tesoureira: os 4 números (a linha de baixo diz qual)", t.slice(0, 500));
  ok(/As despesas de fevereiro 6 Água · conta de janeiro 15\/02 · caixa negativo: espera dinheiro R\$ 64,20 esperando a Geral Luz · conta de janeiro 09\/02 · comum · repete · paga inteira em 12\/02 R\$ 180,00 paga pela Geral/.test(t),
    "tesoureira: pela data; a água espera o dinheiro (o caixa negativo); a luz paga inteira", t.slice(0, 700));
  ok(/Manutenção · reforma do banheiro 01\/02 · comum · o Presidente autorizou em 02\/02 R\$ 6\.940,00 paga pela Geral Internet e telefone · plano de fevereiro 01\/02 · repete · nasceu com o último valor R\$ 99,90 confira e mande O caixa/.test(t),
    "tesoureira: a que nasceu entra no dia 1º, depois das outras do dia, com \"confira e mande\"", t.slice(0, 900));
  ok(/Limpeza · produtos de limpeza 08\/02 · comum · reposta em 10\/02 falta a nota R\$ 50,00 reposta/.test(t) && /Aluguel · salão de fevereiro 05\/02 · fixa · repete · paga em 05\/02 R\$ 900,00 paga pela Geral/.test(t)
    , "tesoureira: as linhas (a marca da Geral, o que aconteceu, falta a nota)");
  ok(/O caixa de Vila Nova a recompor Tinha em 12\/02 R\$ 150,00 Luz, paga inteira pela Geral − R\$ 180,00 O caixa hoje −R\$ 30,00 Recompõe sozinho/.test(t)
    && /Repetem todo mês 3 Aluguel fixa · último valor R\$ 900,00 Tirar Luz último valor R\$ 180,00 Tirar Internet e telefone último valor · nasceu em 01\/02 R\$ 99,90 Tirar/.test(t), "tesoureira: o caixa a recompor e as que repetem", t.slice(t.indexOf("O caixa de"), t.indexOf("O caixa de") + 400));
  await foto(s, "acompanhar-local-1280");
  // a nota que faltava
  await clicar(s.page, "Limpeza · produtos de limpeza");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Anexar a nota a nota de uma despesa que já foi reposta/.test(t) && /Cadastrada 08\/02, 19h20, por Pr\. Abel Nogueira/.test(t) && /A Geral aceitou como comum em 09\/02 e repôs R\$ 50,00 em 10\/02/.test(t)
    && /Guardar a nota/.test(t) && !/o comprovante, anexado pela Geral/.test(t), "tesoureira: \"Anexar a nota\" com os fatos e a foto (sem o comprovante da Geral, como o desenho)", t.slice(0, 900));
  // a foto escolhida: "A nota · chegou hoje", o arquivo e "Trocar" (o desenho)
  await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(NOTA);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/A nota\s*· chegou hoje nota-mercado-0802\.png/.test(t) && /Trocar/.test(t), "tesoureira: a nota escolhida, \"chegou hoje\", com \"Trocar\"", t.slice(t.indexOf("A nota"), t.indexOf("A nota") + 200));
  await foto(s, "nota-local-1280");
  // a que nasceu (na lista ao lado, a linha curta: "Internet · plano de fevereiro", como o desenho)
  await clicar(s.page, "Internet · plano de fevereiro");
  t = await textoTela(s.page);
  ok(/Conferir e mandar a despesa que repete nasceu com o último valor/.test(t) && /Nasceu em 01\/02, sozinha, da de janeiro O último valor R\$ 99,90, o de janeiro Repete desde 03\/11\/2026, marcado por Rute Santos/.test(t)
    && /Não houve este mês/.test(t) && /Para parar de repetir/.test(t),
    "tesoureira: \"Conferir e mandar\" a internet que nasceu", t.slice(0, 900));
  await digitar(s.page, "Valor deste mês", "104,90");
  await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(BOLETO);
  await calmo(s.page);
  await foto(s, "nasceu-local-1280");
  await clicar(s.page, "Mandar à Tesouraria Geral");
  let atos = s.api.estado.despesas.atos;
  ok(atos.length === 1 && atos[0].acao === "conferir" && atos[0].corpo.serieId === 7 && atos[0].corpo.valor === "104,90" && atos[0].corpo.dia === "2027-02-20" && atos[0].corpo.repete === true,
    "tesoureira: manda a série, o valor corrigido, a data e a repetição", atos[0]);
  // a despesa nova
  await clicar(s.page, "Despesa nova");
  t = await textoTela(s.page);
  ok(/Despesa nova Congregação Vila Nova · terça, 16\/02\/2027/.test(t) && /Despesa nova de Vila Nova cadastra: Rute Santos/.test(t) && /O caminho 1 Cadastrada hoje/.test(t),
    "tesoureira: o cadastro, com \"cadastra\" e o caminho", t.slice(0, 600));
  await s.page.evaluate(() => document.querySelector("#financeiroRaiz button.escolher")?.click());
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Luz conta de janeiro Água conta de janeiro Aluguel salão de fevereiro/.test(t) && /Não achou o tipo\? Use “Outras”/.test(t), "tesoureira: a lista dos tipos da Geral, com o exemplo");
  await clicar(s.page, "Luz", "#financeiroRaiz [role='option']");
  await digitar(s.page, "O detalhe", "conta de janeiro");
  await digitar(s.page, "Valor", "180,00");
  await digitar(s.page, "Vence em", "2027-02-15");
  t = await textoTela(s.page);
  ok(/Como fica O caixa de Vila Nova hoje −R\$ 30,00 Esta despesa − R\$ 180,00 O caixa fica em \(a recompor\) −R\$ 210,00 O caixa de Vila Nova está negativo\./.test(t),
    "tesoureira: \"Como fica\" com o caixa negativo (a despesa espera entrar dinheiro)", t.slice(t.indexOf("Como fica"), t.indexOf("Como fica") + 300));
  ok(/acima de R\$ 5\.000,00, decide o Presidente/.test(t), "tesoureira: o valor do Presidente de R$ 5.000,00 (a decisão de 18/12)");
  // como o desenho: "Repete todo mês" ligado (o 5º passo do caminho) e o boleto escolhido
  await clicar(s.page, "Repete todo mês", "#financeiroRaiz [role='switch']");
  await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(BOLETO);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/em 01\/03 nasce de novo com este valor/.test(t) && /5 Em 01\/03, de novo com R\$ 180,00: conferir/.test(t) && /4 A nota já mandada/.test(t),
    "tesoureira: repete ligado (nasce em 01/03) e o boleto escolhido: o caminho com a nota mandada e o 5º passo", t.slice(t.indexOf("O caminho"), t.indexOf("O caminho") + 300));
  await foto(s, "cadastro-local-1280");
  await clicar(s.page, "Mandar à Tesouraria Geral");
  atos = s.api.estado.despesas.atos;
  const cad = atos.find((x) => x.acao === "cadastrar");
  ok(cad && cad.corpo.tipoId === 1 && cad.corpo.detalhe === "conta de janeiro" && cad.corpo.valor === "180,00" && cad.corpo.dia === "2027-02-15" && cad.corpo.quemPaga === "GERAL"
    && cad.corpo.repete === true && cad.corpo.nota && cad.corpo.nota.nome === "boleto-internet-fevereiro.png" && cad.corpo.nota.tipo === "image/png" && cad.corpo.congregacaoId === undefined,
    "tesoureira: o cadastro manda o tipo, o detalhe, o valor, a data, quem paga, a repetição e o boleto", cad && { ...cad.corpo, nota: cad.corpo.nota && cad.corpo.nota.nome });
  await fechar(s, "tesoureira notebook");

  // ---- o dirigente (só as despesas): o menu só com "Saídas", e a tela abre nelas ----
  s = await abrir("dirigente", "notebook", { agora: DIA16 });
  t = await textoTela(s.page);
  menu = await itensDoMenu(s.page);
  ok(menu.includes("Saídas") && !menu.includes("Lançamentos") && !menu.includes("Blocos de recibo") && !menu.includes("Caixa da congregação"),
    "dirigente: só \"Saídas\" no menu (as despesas não abrem o lançar de dízimos)", menu.slice(0, 40));
  ok(/As despesas de Vila Nova/.test(t) && !pedidos(s.api, "/api/financeiro/blocos/folhas").length, "dirigente: o módulo abre nas despesas, sem pedir os blocos", t.slice(0, 200));
  await fechar(s, "dirigente notebook");
  // a tesoureira sem a permissão das despesas: sem "Saídas"
  s = await abrir("local", "notebook", { agora: DIA16 });
  menu = await itensDoMenu(s.page);
  ok(!menu.includes("Saídas") && menu.includes("Lançamentos"), "tesoureira só com o Financeiro: sem \"Saídas\" (o servidor também recusa)", menu.slice(0, 40));
  await fechar(s, "tesoureira sem as despesas");

  // ---- a área ----
  s = await abrir("areaDesp", "notebook", { agora: DIA16 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/As despesas da Área 2 a área acompanha e cadastra em nome de uma congregação · terça, 16\/02\/2027/.test(t) && /Despesas em fevereiro 18 nas 12 congregações/.test(t)
    && /Esperando a Geral 3 1 delas no Presidente/.test(t) && /Falta a nota 4 em 3 congregações/.test(t) && /A recompor −R\$ 30,00 o caixa de Vila Nova/.test(t), "área: o título e os 4 números", t.slice(0, 600));
  ok(/Vila Nova 6 despesas 1 esperando 1 −R\$ 30,00/.test(t) && /Bela Vista 2 despesas no Presidente/.test(t) && /\+ 6 congregações sem despesa em fevereiro/.test(t), "área: a tabela e a linha das sem despesa");
  await foto(s, "acompanhar-area-1280");
  await clicar(s.page, "Vila Nova", "#financeiroRaiz button.fila");
  t = await textoTela(s.page);
  ok(/As despesas de Vila Nova/.test(t), "área: tocar numa linha abre as despesas da congregação");
  await fechar(s, "área notebook");

  // ---- a Tesouraria Geral, em 09/02/2027 ----
  s = await abrir("geral", "notebook", { agora: DIA09 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Despesas das congregações a Tesouraria Geral aceita, marca fixa ou comum e paga ou repõe · terça, 09\/02\/2027/.test(t) && /Para aceitar 7 Para pagar ou repor 5 No Presidente 1 Feitas/.test(t),
    "geral: o título e as abas", t.slice(0, 300));
  ok(/Sede administrativa/.test(t) && /Para aceitar 7 2 há mais de 1 dia Para pagar ou repor 5/.test(t), "geral: a Sede administrativa no alto e as 2 que esperam há mais de 1 dia", t.slice(0, 500));
  ok(/Vila Nova · Luz conta de janeiro · Área 2 · a Geral paga · 09\/02 R\$ 180,00/.test(t) && /Bela Vista · Manutenção troca do telhado do salão · Área 2 · a Geral paga · 08\/02 Presidente R\$ 6\.400,00/.test(t)
    && /Liberdade · Limpeza produtos de limpeza · Área 4 · já pagou, pede a reposição · 08\/02 falta a nota R\$ 62,90/.test(t), "geral: a fila para aceitar");
  ok(/O caixa de Vila Nova tem R\$ 150,00: não cobre tudo, mas tem saldo\. A Geral paga os R\$ 180,00 inteiros e o caixa fica em −R\$ 30,00/.test(t) && /Não aceitar pede o motivo/.test(t),
    "geral: a luz aberta, com o caixa que fica negativo");
  ok(/a recompor com o que entrar\. Com o caixa zerado, a despesa esperaria entrar dinheiro\./.test(t), "geral: no aceitar, o que seria com o caixa zerado (o desenho)");
  // "Por área": as da mesma área juntas (Área 1 primeiro: Cristo Rei); "Todas" volta à ordem de chegada
  await clicar(s.page, "Por área", "#financeiroRaiz [role='radio']");
  t = await textoTela(s.page);
  ok(/Esperando a Tesouraria Geral Todas Por área Cristo Rei · Gás/.test(t) && t.indexOf("Liberdade · Limpeza") > t.indexOf("Primavera ·") === false, "geral: \"Por área\" junta as da mesma área (Área 1 primeiro)", t.slice(t.indexOf("Esperando a Tesouraria"), t.indexOf("Esperando a Tesouraria") + 300));
  await clicar(s.page, "Todas", "#financeiroRaiz [role='radio']");
  t = await textoTela(s.page);
  ok(/Esperando a Tesouraria Geral Todas Por área Vila Nova · Luz/.test(t), "geral: \"Todas\" volta à ordem de chegada");
  await foto(s, "fila-geral-1280");
  await clicar(s.page, "Fixa", "#financeiroRaiz [role='radio']");
  await clicar(s.page, "Aceitar", "#financeiroRaiz button.bt-ouro");
  let ac = s.api.estado.despesas.atos.find((x) => x.acao === "aceitar");
  ok(ac && ac.corpo.id === 201 && ac.corpo.jeito === "FIXA", "geral: aceitar manda a despesa e a marca (fixa)", ac && ac.corpo);
  await clicar(s.page, "Para pagar ou repor", "#financeiroRaiz [role='tab']");
  t = await textoTela(s.page);
  ok(/Pagar: Vila Nova · Luz comum vence 15\/02 A conta de luz R\$ 180,00/.test(t) && /Sai do caixa de Vila Nova \(tinha R\$ 150,00\) − R\$ 180,00 O caixa fica em \(a recompor\) −R\$ 30,00/.test(t) && /Anotar o pagamento/.test(t)
    && /Jardim Ipê · Luz conta de janeiro · caixa zerado: espera entrar caixa zerado R\$ 132,50/.test(t), "geral: pagar a luz inteira e o caixa zerado de Jardim Ipê", t.slice(0, 1200));
  await foto(s, "pagar-geral-1280");
  await clicar(s.page, "Anotar o pagamento", "#financeiroRaiz button.bt-ouro");
  const pg = s.api.estado.despesas.atos.find((x) => x.acao === "pagar");
  ok(pg && pg.corpo.id === 301 && pg.corpo.dia === "2027-02-09" && pg.corpo.de === "CONTA_GERAL", "geral: o pagamento manda o dia e de onde", pg && pg.corpo);
  await clicar(s.page, "Cidade Jardim · Água", "#financeiroRaiz button.pes");
  t = await textoTela(s.page);
  ok(/Repor: Cidade Jardim · Água/.test(t) && /Como repõe\*? Pix a Geral manda o Pix Em espécie entregue na Tesouraria Geral/.test(t) && /Anotar a reposição de R\$ 96,40/.test(t) && !/Ao anotar/.test(t),
    "geral: repor, com Pix ou em espécie (entregue na Tesouraria Geral), sem a nota do pagar");
  await foto(s, "repor-geral-1280");
  await fechar(s, "geral notebook");

  // ---- o Presidente ----
  s = await abrir("pres", "notebook", { agora: DIA09 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Despesas para você autorizar acima de R\$ 5\.000,00 · a Tesouraria Geral já aceitou/.test(t) && /Autorizar com a minha senha/.test(t) && /Você autorizou em 2027 2/.test(t)
    && /Esperando você 1 Bela Vista · Manutenção troca do telhado do salão · Área 2 · 08\/02 R\$ 6\.400,00/.test(t),
    "Presidente: a tela dele, com o valor de R$ 5.000,00", t.slice(0, 700));
  await foto(s, "presidente-1280");
  await fechar(s, "Presidente notebook");

  // ---- o celular (390 px) ----
  s = await abrir("localDesp", "celular", { agora: DIA16 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Caixa de Vila Nova −R\$ 30,00 a recompor Falta a nota 1/.test(t) && /Despesa nova Fevereiro 6/.test(t) && !/Confira o valor/.test(t), "celular: 2 números, o botão e a lista", t.slice(0, 400));
  ok(/Repetem todo mês 3 Aluguel fixa · último valor R\$ 900,00 Tirar/.test(t), "celular: as que repetem, com o \"Tirar\" (toda função do notebook vai ao celular)");
  await foto(s, "acompanhar-local-390");
  await clicar(s.page, "Despesa nova");
  // como o desenho: a luz de janeiro, R$ 180,00, vence em 15/02, repete
  await s.page.evaluate(() => document.querySelector("#financeiroRaiz button.escolher")?.click());
  await calmo(s.page);
  await clicar(s.page, "Luz", "#financeiroRaiz [role='option']");
  await digitar(s.page, "O detalhe", "conta de janeiro");
  await digitar(s.page, "Valor", "180,00");
  await digitar(s.page, "Vence em", "2027-02-15");
  await clicar(s.page, "Repete todo mês", "#financeiroRaiz [role='switch']");
  t = await textoTela(s.page);
  ok(/Repete todo mês · nasce em 01\/03/.test(t) && /O caixa: −R\$ 30,00 → −R\$ 210,00/.test(t), "celular: repete (nasce em 01/03) e o caixa com o sinal certo (−R$ 30,00 → −R$ 210,00)",
    t.slice(t.indexOf("Como fica"), t.indexOf("Como fica") + 200));
  await foto(s, "cadastro-local-390");
  await fechar(s, "tesoureira celular");
  s = await abrir("geral", "celular", { agora: DIA09 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Aceitar 7 Pagar 5 Presidente 1/.test(t), "geral celular: as pílulas", t.slice(0, 300));
  await clicar(s.page, "Vila Nova · Luz", "#financeiroRaiz button.pes");
  t = await textoTela(s.page);
  ok(/Aceitar 7 Pagar 5 Presidente 1 ‹ 7 para aceitar Vila Nova · Luz a Geral paga R\$ 180,00/.test(t), "geral celular: a aberta abaixo das pílulas, com \"‹ 7 para aceitar\" (o desenho)", t.slice(0, 300));
  await foto(s, "fila-geral-390");
  await clicar(s.page, "‹ 7 para aceitar");
  t = await textoTela(s.page);
  ok(/7 para aceitar/.test(t) && /Cidade Jardim · Água/.test(t) && !/Como entra/.test(t), "geral celular: \"‹ 7 para aceitar\" volta à lista", t.slice(0, 300));
  await fechar(s, "geral celular");
};
