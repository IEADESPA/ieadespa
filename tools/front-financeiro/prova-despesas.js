// prova-despesas.js — a prova das despesas da congregação (#137; desenho aprovado: rodada 38, versão única) no Edge sem tela, com a CSP final.
// Chamada pelo navegador.js (SO=despesas), que passa as ferramentas. Os dados são de mentira (dados-despesas.js): Vila Nova em fevereiro de 2027.
// Prova o que cada nível vê (a tesoureira, o dirigente só com as despesas, a área, a Tesouraria Geral e o Presidente), o que a tela manda ao servidor
// e quem não vê "Saídas". Com FOTOS=<pasta>, as fotos do construído (construido-137-*), para o par aprovado × construído.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finDespesas.js"));
const { semCortes } = require("./cortes.js");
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

  // o boleto do desenho: a foto da luz, com 1,2 MB
  const LUZ_JPG = path.join(path.dirname(NOTA), "boleto-luz-janeiro.jpg");
  fs.writeFileSync(LUZ_JPG, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(Math.round(1.2 * 1024 * 1024))]));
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
  /** abre um item do grupo "Regras e cadastros" (os tipos e o valor do Presidente) e espera a leitura dele */
  async function irRegras(s, item, rota) {
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Regras e cadastros"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    const antes = pedidos(s.api, rota).length;
    await s.page.evaluate((x) => { const b = [...document.querySelectorAll("button, a")].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x); if (b) b.click(); }, item);
    for (let i = 0; i < 30 && pedidos(s.api, rota).length === antes; i++) await new Promise((q) => setTimeout(q, 100));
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

  /** a luz do desenho no cadastro: conta de janeiro, R$ 180,00, vence em 15/02, repete */
  async function preencherLuz(page) {
    await page.evaluate(() => document.querySelector("#financeiroRaiz button.escolher")?.click());
    await calmo(page);
    await clicar(page, "Luz", "#financeiroRaiz [role='option']");
    await digitar(page, "O detalhe", "conta de janeiro");
    await digitar(page, "Valor", "180,00");
    await digitar(page, "Vence em", "2027-02-15");
    await clicar(page, "Repete todo mês", "#financeiroRaiz [role='switch']");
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
  ok(/O caixa de Vila Nova a recompor Tinha em 12\/02 R\$ 150,00 A luz, paga inteira pela Geral − R\$ 180,00 O caixa hoje −R\$ 30,00 Recompõe sozinho/.test(t)
    && /Repetem todo mês 3 Aluguel fixa · último valor R\$ 900,00 Tirar Luz último valor R\$ 180,00 Tirar Internet e telefone último valor · nasceu em 01\/02 R\$ 99,90 Tirar/.test(t), "tesoureira: o caixa a recompor e as que repetem", t.slice(t.indexOf("O caixa de"), t.indexOf("O caixa de") + 400));
  await foto(s, "acompanhar-local-1280");
  // a nota que faltava
  await clicar(s.page, "Limpeza · produtos de limpeza");
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Anexar a nota a nota de uma despesa que já foi reposta/.test(t) && /Cadastrada 08\/02, 19h20, por Pr\. Abel Nogueira \(dirigente\)/.test(t) && /A Geral aceitou como comum em 09\/02 e repôs R\$ 50,00 em 10\/02/.test(t)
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
  // acima do valor, ele autoriza e OUTRA pessoa paga (a regra dele de 22/12/2026): a tela dele não oferece o pagar, nem depois de autorizar
  const semPagar = (x) => !/Anotar o pagamento|Anotar a reposição|Para pagar ou repor/.test(x);
  ok(semPagar(t), "Presidente: a tela não oferece pagar nem repor");
  await clicar(s.page, "Autorizar com a minha senha", "#financeiroRaiz button.bt-ouro");
  t = await textoTela(s.page);
  ok(s.api.estado.despesas.atos.some((x) => x.acao === "autorizar" && x.corpo.id === 401) && semPagar(t), "Presidente: depois de autorizar, também não oferece", t.slice(0, 500));
  await fechar(s, "Presidente notebook");
  // quem autorizou e já não é o Presidente vê a fila da Geral: na que ele autorizou, o aviso no lugar do pagar; nas outras, o pagar
  s = await abrir("geral", "notebook", { agora: DIA09, autorizei: true });
  await irSaidas(s);
  await clicar(s.page, "Para pagar ou repor", "#financeiroRaiz [role='tab']");
  t = await textoTela(s.page);
  ok(/Você autorizou esta despesa: outra pessoa da Tesouraria Geral anota o pagamento\./.test(t) && !/Anotar o pagamento|O comprovante do pagamento/.test(t),
    "geral: a que a própria pessoa autorizou, sem o pagar e com o aviso", t.slice(0, 1200));
  await foto(s, "autorizei-geral-1280");
  await clicar(s.page, "Monte Sião · Aluguel", "#financeiroRaiz button.pes");
  t = await textoTela(s.page);
  ok(/Anotar o pagamento/.test(t) && !/Você autorizou/.test(t), "geral: nas outras, o pagar continua");
  await fechar(s, "geral que autorizou");

  // ---- o celular (390 px) ----
  s = await abrir("localDesp", "celular", { agora: DIA16 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Caixa de Vila Nova −R\$ 30,00 a recompor Falta a nota 1/.test(t) && /Despesa nova Fevereiro 6/.test(t) && !/Confira o valor/.test(t), "celular: 2 números, o botão e a lista", t.slice(0, 400));
  ok(/Repetem todo mês 3 Aluguel fixa · último valor R\$ 900,00 Tirar/.test(t), "celular: as que repetem, com o \"Tirar\" (toda função do notebook vai ao celular)");
  await foto(s, "acompanhar-local-390");
  await clicar(s.page, "Despesa nova");
  await preencherLuz(s.page);
  t = await textoTela(s.page);
  ok(/Repete todo mês · nasce em 01\/03/.test(t) && /O caixa: −R\$ 30,00 → −R\$ 210,00/.test(t), "celular: repete (nasce em 01/03) e o caixa com o sinal certo (−R$ 30,00 → −R$ 210,00)",
    t.slice(t.indexOf("Como fica"), t.indexOf("Como fica") + 200));
  await fechar(s, "tesoureira celular");
  // o par do cadastro, no mesmo estado do desenho: o caixa em R$ 150,00 e o boleto já escolhido (o clipe, antes de escolher)
  for (const [disp, w] of [["notebook", 1280], ["celular", 390]]) {
    s = await abrir("localDesp", disp, { agora: DIA16, caixa: 150 });
    await irSaidas(s);
    await clicar(s.page, "Despesa nova");
    const clipe = await s.page.evaluate(() => { const bs = [...document.querySelectorAll("#financeiroRaiz .bt-foto")]; return bs.map((b) => [b.textContent.trim(), b.querySelector("svg path")?.getAttribute("d").slice(0, 6)]); });
    ok(clipe.length === 2 && clipe[1][0] === "Escolher o arquivo" && clipe[1][1] === "M20 11", `cadastro ${w}: o clipe no "Escolher o arquivo"`, clipe);
    await preencherLuz(s.page);
    await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(LUZ_JPG);
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(/boleto-luz-janeiro\.jpg a foto · 1,2 MB Trocar/.test(t) && (w === 390 ? /O caixa: R\$ 150,00 → −R\$ 30,00 O caixa não cobre tudo, mas tem saldo/ : /O caixa de Vila Nova hoje R\$ 150,00 Esta despesa − R\$ 180,00 O caixa fica em \(a recompor\) −R\$ 30,00/).test(t),
      `cadastro ${w}: no estado do desenho (R$ 150,00 no caixa e o boleto escolhido)`, t.slice(0, 900));
    await foto(s, `cadastro-local-${w}`);
    await fechar(s, `cadastro do desenho ${w}`);
  }
  // as outras telas da r38 no celular: a nota que faltava, a que nasceu, a área, pagar, repor e o Presidente, sem nada cortado a 360, 390 e 412 px
  async function semCorteNas3(s, rotulo) {
    for (const w of [360, 412, 390]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `${rotulo} ${w}`); }
  }
  s = await abrir("localDesp", "celular", { agora: DIA16 });
  await irSaidas(s);
  await semCorteNas3(s, "celular: as despesas da congregação");
  await clicar(s.page, "Limpeza");
  await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(NOTA);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/A nota\s*· chegou hoje nota-mercado-0802\.png/.test(t) && /Guardar a nota/.test(t), "celular: a nota que faltava, escolhida", t.slice(0, 600));
  await foto(s, "nota-local-390");
  await semCorteNas3(s, "celular: anexar a nota");
  await fechar(s, "nota celular");
  s = await abrir("localDesp", "celular", { agora: DIA16 });
  await irSaidas(s);
  await clicar(s.page, "Internet");
  await digitar(s.page, "Valor deste mês", "104,90");
  await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(BOLETO);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/Mandar à Tesouraria Geral/.test(t) && /Não houve este mês/.test(t) && /Repete todo mês\s*· nasce em 01\/03/.test(t), "celular: conferir e mandar a que nasceu", t.slice(0, 600));
  await foto(s, "nasceu-local-390");
  await semCorteNas3(s, "celular: conferir a que nasceu");
  await fechar(s, "nasceu celular");
  s = await abrir("areaDesp", "celular", { agora: DIA16 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Despesas em fevereiro 18 nas 12 congregações Esperando a Geral 3 1 delas no Presidente/.test(t) && /Vila Nova 6 despesas · 1 esperando · caixa −R\$ 30,00/.test(t) && /Bela Vista 2 despesas · 1 esperando/.test(t), "área celular: os 2 números e a lista", t.slice(0, 600));
  await foto(s, "acompanhar-area-390");
  await semCorteNas3(s, "área celular");
  await clicar(s.page, "Despesa nova, por uma congregação");
  t = await textoTela(s.page);
  ok(/Congregação/.test(t) && /Mandar à Tesouraria Geral/.test(t), "área celular: cadastra em nome de uma congregação", t.slice(0, 500));
  await foto(s, "cadastro-area-390");
  await semCorteNas3(s, "área celular: a despesa nova");
  await fechar(s, "área celular");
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
  await semCorteNas3(s, "geral celular: a fila");
  await clicar(s.page, "Pagar");
  await clicar(s.page, "Vila Nova · Luz", "#financeiroRaiz button.pes");
  t = await textoTela(s.page);
  ok(/‹ 5 para pagar ou repor Pagar · Vila Nova · Luz comum vence 15\/02 A conta de luz R\$ 180,00 Sai do caixa \(tinha R\$ 150,00\) − R\$ 180,00/.test(t) && /Anotar o pagamento/.test(t), "geral celular: pagar", t.slice(0, 600));
  await foto(s, "pagar-geral-390");
  await semCorteNas3(s, "geral celular: pagar");
  await clicar(s.page, "‹ 5 para pagar");
  await clicar(s.page, "Cidade Jardim · Água", "#financeiroRaiz button.pes");
  t = await textoTela(s.page);
  ok(/Repor · Cidade Jardim/.test(t) && /Anotar a reposição de R\$ 96,40/.test(t), "geral celular: repor", t.slice(0, 600));
  await foto(s, "repor-geral-390");
  await semCorteNas3(s, "geral celular: repor");
  await fechar(s, "geral celular");
  s = await abrir("pres", "celular", { agora: DIA09 });
  await irSaidas(s);
  await clicar(s.page, "Bela Vista · Manutenção", "#financeiroRaiz button.pes");
  t = await textoTela(s.page);
  ok(/Autorizar/.test(t) && /Não autorizar/.test(t) && /R\$ 6\.400,00/.test(t) && /Autorizadas em 2027 2 Vila Nova · Manutenção/.test(t), "Presidente celular: autorizar ou não, e as autorizadas do ano embaixo", t.slice(0, 600));
  await foto(s, "presidente-390");
  await semCorteNas3(s, "Presidente celular");
  await fechar(s, "Presidente celular");

  // ---- a tela 4: os tipos de despesa (a Tesouraria Geral), em 09/02/2027 ----
  const chave = async (page, nome) => {
    await page.evaluate((n) => { const b = document.querySelector(`#financeiroRaiz button.chave[aria-label="${n}: para escolher"]`); if (b) b.click(); }, nome);
    await calmo(page);
  };
  const ligada = (page, nome) => page.evaluate((n) => document.querySelector(`#financeiroRaiz button.chave[aria-label="${n}: para escolher"]`)?.getAttribute("aria-checked"), nome);
  s = await abrir("geral", "notebook", { agora: DIA09 });
  await irRegras(s, "Tipos de entrada e saída", `${P}/tipos`);
  t = await textoTela(s.page);
  ok(/Tipos de entrada e saída a lista que as congregações usam · só a Tesouraria Geral muda · terça, 09\/02\/2027 Sede administrativa Entradas Despesas 11/.test(t), "tipos: o título, a Sede administrativa e as abas", t.slice(0, 300));
  ok(/Tipo Exemplo do detalhe Em 2027 Para escolher Luz conta de janeiro 41 Água conta de janeiro 33 Aluguel salão de fevereiro 11 Internet e telefone plano de fevereiro 12 Gás botijão da cozinha 8/.test(t)
    && /Combustível desativado em 20\/01 2 Outras escreva o que foi 6/.test(t), "tipos: a tabela na ordem do desenho, o desligado com o dia e \"Outras\" por último", t.slice(200, 900));
  ok(await ligada(s.page, "Gás") === "true" && await ligada(s.page, "Combustível") === "false", "tipos: a chave ligada e a desligada (role switch)");
  ok(/Tipo novo Nome do tipo\* Exemplo do detalhe aparece apagado no campo “O detalhe”, para ajudar quem cadastra Guardar o tipo A congregação escolhe um destes e escreve o detalhe\. Tipo já usado não se apaga: desliga, e deixa de aparecer para escolher; as despesas antigas ficam com ele\. Faltou um tipo\? A congregação usa “Outras”\./.test(t),
    "tipos: o cartão \"Tipo novo\" e o aviso", t.slice(t.indexOf("Tipo novo")));
  await clicar(s.page, "Guardar o tipo");
  ok(/Escreva o nome do tipo/.test(await textoTela(s.page)) && !s.api.estado.despesas.atos.length, "tipos: sem o nome, nada é mandado");
  await digitar(s.page, "Nome do tipo", "luz");
  await clicar(s.page, "Guardar o tipo");
  ok(new RegExp(regra.MSG.TIPO_REPETIDO.slice(0, 20)).test(await textoTela(s.page)), "tipos: o nome que já existe é recusado e o motivo aparece no cartão");
  await digitar(s.page, "Nome do tipo", "Dedetização");
  await digitar(s.page, "Exemplo do detalhe", "a visita do mês");
  await foto(s, "tipos-geral-1280");
  await clicar(s.page, "Guardar o tipo");
  t = await textoTela(s.page);
  let at = s.api.estado.despesas.atos.filter((x) => x.acao === "tipo-novo").pop();
  ok(at && at.corpo.nome === "Dedetização" && at.corpo.exemplo === "a visita do mês" && /Despesas 12/.test(t) && /Dedetização a visita do mês 0 Outras/.test(t), "tipos: o novo vai com o exemplo e entra na lista, antes de \"Outras\"", at && at.corpo);
  // desligar pede o motivo; a linha diz "desligando"; o Voltar não muda nada
  await chave(s.page, "Gás");
  t = await textoTela(s.page);
  ok(/Gás botijão da cozinha 8 desligando/.test(t) && /Desligar “Gás”\? 8 despesas em 2027 “Gás” deixa de aparecer na lista para as congregações\. As 8 despesas de 2027 continuam com ele, no relatório e no contador\. Dá para ligar de novo quando quiser\. Por quê\* Desligar Voltar/.test(t),
    "tipos: desligar abre \"Desligar “Gás”?\" com as despesas do ano e o motivo", t.slice(t.indexOf("Desligar “")));
  const nAtos = s.api.estado.despesas.atos.length;
  await clicar(s.page, "Desligar", "#financeiroRaiz button.bt-ouro");
  ok(/Escreva o motivo/.test(await textoTela(s.page)) && s.api.estado.despesas.atos.length === nAtos, "tipos: sem o motivo, não desliga");
  await clicar(s.page, "Voltar", "#financeiroRaiz .bts button");
  ok(/Tipo novo/.test(await textoTela(s.page)) && await ligada(s.page, "Gás") === "true", "tipos: o Voltar deixa como estava");
  await chave(s.page, "Gás");
  await digitar(s.page, "Por quê", "agora entra em “Manutenção da cozinha”");
  await foto(s, "tipos-desligar-1280");
  await clicar(s.page, "Desligar", "#financeiroRaiz button.bt-ouro");
  t = await textoTela(s.page);
  at = s.api.estado.despesas.atos[s.api.estado.despesas.atos.length - 1];
  ok(at.acao === "tipo-desligar" && at.corpo.id === 5 && at.corpo.motivo === "agora entra em “Manutenção da cozinha”" && await ligada(s.page, "Gás") === "false" && /Gás desativado em 09\/02 8/.test(t),
    "tipos: desliga com o motivo e a linha fica \"desativado em 09/02\"", at);
  await chave(s.page, "Combustível");
  at = s.api.estado.despesas.atos[s.api.estado.despesas.atos.length - 1];
  ok(at.acao === "tipo-ligar" && at.corpo.id === 11 && await ligada(s.page, "Combustível") === "true", "tipos: ligar de novo é direto", at);
  await clicar(s.page, "Entradas", "#financeiroRaiz [role='tab']");
  ok(/A lista dos tipos de entrada ainda vai ser construída/.test(await textoTela(s.page)), "tipos: a aba Entradas diz que ainda vai ser construída");
  // os Parâmetros para a Geral: só ver
  await irRegras(s, "Parâmetros", `${P}/limite`);
  t = await textoTela(s.page);
  ok(/Parâmetros · as despesas o valor que leva a despesa ao Presidente · terça, 09\/02\/2027 Sede administrativa/.test(t) && /A despesa que vai ao Presidente só ver Vai ao Presidente toda despesa acima de R\$ 5\.000,00 Só o Presidente muda este valor\. As mudanças 05\/01\/2027 de R\$ 1\.500,00 para R\$ 5\.000,00, por Pr\. Samuel Araújo 02\/01\/2027 R\$ 1\.500,00, o primeiro valor/.test(t)
    && !/Guardar com a minha senha/.test(t) && !(await s.page.$("#financeiroRaiz .corpo input")), "Parâmetros, a Geral: só vê o valor e as mudanças, sem campo nem botão", t.slice(0, 700));
  await foto(s, "parametros-geral-1280");
  await fechar(s, "tipos geral notebook");

  // ---- os Parâmetros do Presidente ----
  s = await abrir("pres", "notebook", { agora: DIA09 });
  await irRegras(s, "Parâmetros", `${P}/limite`);
  t = await textoTela(s.page);
  ok(/Parâmetros · as despesas o valor que leva a despesa ao Presidente · terça, 09\/02\/2027 Igreja toda/.test(t) && /A despesa que vai ao Presidente só o Presidente muda Toda despesa acima de\* R\$ vai ao Presidente depois que a Tesouraria Geral aceita Guardar com a minha senha As mudanças/.test(t)
    && /Como funciona A congregação cadastra a despesa\. A Tesouraria Geral aceita e marca fixa ou comum\. Acima de R\$ 5\.000,00, vai a você: autorizar ou não, com o motivo\. Autorizada, a Tesouraria Geral paga ou repõe\. A Tesouraria Geral vê este valor, mas não muda\./.test(t),
    "Parâmetros, o Presidente: o campo, o botão com a senha, as mudanças e \"Como funciona\"", t.slice(0, 900));
  await foto(s, "tipos-pres-1280");
  await digitar(s.page, "Toda despesa acima de", "");
  await clicar(s.page, "Guardar com a minha senha");
  ok(/Confira o valor/.test(await textoTela(s.page)) && !s.api.estado.despesas.atos.length, "Parâmetros: sem valor, nada é mandado");
  await digitar(s.page, "Toda despesa acima de", "3.000,00");
  await clicar(s.page, "Guardar com a minha senha");
  t = await textoTela(s.page);
  at = s.api.estado.despesas.atos.pop();
  ok(at && at.acao === "limite" && at.corpo.valor === "3.000,00" && /09\/02\/2027 de R\$ 5\.000,00 para R\$ 3\.000,00, por Pr\. Samuel Araújo/.test(t) && /Acima de R\$ 3\.000,00, vai a você/.test(t),
    "Parâmetros: o Presidente muda, e a mudança entra no alto da lista", at && at.corpo);
  await fechar(s, "Presidente parâmetros");

  // ---- quem só vê o Financeiro da Geral (o Secretário Geral): a lista, sem a chave e sem o cartão ----
  s = await abrir("soVer", "notebook", { agora: DIA09 });
  await irRegras(s, "Tipos de entrada e saída", `${P}/tipos`);
  t = await textoTela(s.page);
  ok(/Luz conta de janeiro 41/.test(t) && !/Tipo novo/.test(t) && !(await s.page.$("#financeiroRaiz button.chave")), "tipos, quem só vê: a lista, sem chave nem cartão", t.slice(0, 300));
  await fechar(s, "tipos só ver");

  // ---- quem só vê a Geral e cadastra numa congregação (o I-1 do portão): da fila, sem poder nenhum nela, para as despesas de Vila Nova, e a volta ----
  s = await abrir("soVer", "notebook", { agora: DIA09 });
  await irSaidas(s);
  t = await textoTela(s.page);
  ok(/Despesas das congregações/.test(t) && !/As despesas de Vila Nova/.test(t), "só ver, sem as despesas: a fila, sem o botão da congregação", t.slice(0, 200));
  await fechar(s, "só ver, a fila");
  const botoes = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .desp button")].map((b) => b.textContent.replace(/\s+/g, " ").trim()));
  // o alto da tela inteiro (o M-4 do portão): com os botões ao lado, a linha de baixo do título quebra em vez de sair com reticências
  const altoCortado = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .desp .cab-pag h1, #financeiroRaiz .desp .cab-pag p")]
    .filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim()));
  for (const [disp, w] of [["notebook", 1280], ["celular", 390]]) {
    s = await abrir("soVerDesp", disp, { agora: DIA16, minhas: "local" });
    await irSaidas(s);
    t = await textoTela(s.page);
    let bs = await botoes(s.page);
    ok(bs.includes("As despesas de Vila Nova") && !bs.some((b) => /^(Aceitar|Não aceitar|Despesa nova)$|^Anotar/.test(b)), `só ver e dirigente ${w}: a fila só para ler e o caminho para Vila Nova`, bs.slice(0, 12));
    let alto = await altoCortado(s.page);
    ok(!alto.length, `só ver e dirigente ${w}: o alto da fila inteiro`, alto);
    await foto(s, `sover-fila-${w}`);
    if (w === 390) await semCorteNas3(s, "só ver e dirigente, celular: a fila");
    await clicar(s.page, "As despesas de Vila Nova");
    const lida = pedidos(s.api, P).at(-1);
    t = await textoTela(s.page);
    bs = await botoes(s.page);
    ok(/Caixa de Vila Nova −R\$ 30,00 a recompor/.test(t) && bs.includes("Despesa nova") && lida.busca.minhas === "1", `só ver e dirigente ${w}: as despesas de Vila Nova, com "Despesa nova"`, [lida, t.slice(0, 300)]);
    alto = await altoCortado(s.page);
    ok(!alto.length, `só ver e dirigente ${w}: o alto da congregação inteiro`, alto);
    await foto(s, `sover-congregacao-${w}`);
    if (w === 390) await semCorteNas3(s, "só ver e dirigente, celular: a congregação");
    await clicar(s.page, "Despesa nova");
    await preencherLuz(s.page);
    await clicar(s.page, "Mandar à Tesouraria Geral");
    const feitos = s.api.estado.despesas.atos;
    ok(feitos.length === 1 && feitos[0].acao === "cadastrar" && feitos[0].corpo.congregacaoId === undefined, `só ver e dirigente ${w}: cadastra na congregação dele`, feitos);
    if (w === 390) await s.page.evaluate(() => document.getElementById("btnVoltarCelular")?.click());
    else await clicar(s.page, "A fila da Geral");
    await calmo(s.page);
    bs = await botoes(s.page);
    ok(bs.includes("As despesas de Vila Nova") && !bs.includes("Despesa nova"), `só ver e dirigente ${w}: a volta à fila da Geral`, bs.slice(0, 8));
    await fechar(s, `só ver e dirigente ${w}`);
  }
  s = await abrir("soVerDesp", "notebook", { agora: DIA16, minhas: "area" });
  await irSaidas(s);
  await clicar(s.page, "As despesas das suas congregações");
  t = await textoTela(s.page);
  ok(/As despesas da Área 2/.test(t) && /Despesa nova, por uma congregação/.test(t) && /A fila da Geral/.test(t), "só ver e tesouraria da área: a tabela da área dele, com o cadastrar e a volta", t.slice(0, 300));
  const altoArea = await altoCortado(s.page);
  ok(!altoArea.length, "só ver e tesouraria da área: o alto da tabela inteiro", altoArea);
  await foto(s, "sover-area-1280");
  await fechar(s, "só ver e área");

  // ---- a tela 4 no celular (390 px) ----
  s = await abrir("geral", "celular", { agora: DIA09 });
  await irRegras(s, "Tipos de entrada e saída", `${P}/tipos`);
  t = await textoTela(s.page);
  ok(/Entradas Despesas 11 Tipo novo/.test(t) && /Luz conta de janeiro · 41 em 2027 Água conta de janeiro · 33 em 2027/.test(t) && /Tipo já usado não se apaga: desliga, e as despesas antigas ficam com ele\./.test(t),
    "tipos celular: as pílulas, o cartão, a lista e o aviso curto", t.slice(0, 500));
  await digitar(s.page, "Nome do tipo", "Dedetização");
  await digitar(s.page, "Exemplo do detalhe", "a visita do mês");
  await foto(s, "tipos-geral-390");
  await chave(s.page, "Gás");
  await digitar(s.page, "Por quê", "agora entra em “Manutenção da cozinha”");
  t = await textoTela(s.page);
  ok(/Desligar “Gás”\? 8 despesas em 2027/.test(t), "tipos celular: desligar abre o cartão com o motivo", t.slice(0, 300));
  await foto(s, "tipos-desligar-390");
  await irRegras(s, "Parâmetros", `${P}/limite`);
  t = await textoTela(s.page);
  ok(/Vai ao Presidente só ver/.test(t) && !/Como funciona/.test(t), "Parâmetros celular, a Geral: só o cartão, só ver", t.slice(0, 300));
  await foto(s, "parametros-geral-390");
  await fechar(s, "tipos geral celular");
  s = await abrir("pres", "celular", { agora: DIA09 });
  await irRegras(s, "Parâmetros", `${P}/limite`);
  t = await textoTela(s.page);
  ok(/Vai ao Presidente só o Presidente muda Toda despesa acima de/.test(t) && /Guardar com a minha senha/.test(t), "Parâmetros celular, o Presidente: o campo e o botão", t.slice(0, 300));
  await foto(s, "tipos-pres-390");
  await fechar(s, "Presidente parâmetros celular");

  // ---- a área e a congregação: os tipos e os Parâmetros seguem "em construção" (o desenho só tem a Geral e o Presidente) ----
  s = await abrir("areaDesp", "notebook", { agora: DIA16 });
  await irRegras(s, "Parâmetros", `${P}/limite`);
  ok(!pedidos(s.api, `${P}/limite`).length && !pedidos(s.api, `${P}/tipos`).length && !/Toda despesa acima de/.test(await textoTela(s.page)), "área: os Parâmetros das despesas não abrem");
  await fechar(s, "área parâmetros");
};
