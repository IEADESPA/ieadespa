// prova-caixa.js — a prova do caixa único (parte 6: r21-caixa op. 1, só da Tesouraria Geral) no Edge sem tela, com a CSP final. Chamada pelo
// navegador.js (SO=caixa), que passa as ferramentas. Os dados são de mentira (dados-caixa.js, a regra de verdade do servidor): sexta, 20/11/2026,
// a Tesouraria Geral recebe 8 repasses; a espécie da manhã virou Pix às 12h05 e a de Vila Nova vira às 16h20.
// Prova o que a tela mostra E o que ela manda ao servidor (o corpo do POST, com a foto), as recusas na tela e quem não vê o caixa.
"use strict";
const { semCortes } = require("./cortes.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

module.exports = async function provarCaixa(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/caixa";
  const AGORA = { p1: "2026-11-20T18:40:00Z", p2: "2026-11-20T18:42:00Z", p3: "2026-11-20T19:19:00Z", p4: "2026-11-20T21:00:00Z", vazio: "2026-11-20T11:00:00Z" };
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "prova-caixa-"));
  const FOTO = path.join(pasta, "comprovante-20-11-1620.png");
  const TEXTO = path.join(pasta, "anotacao.txt");
  fs.writeFileSync(FOTO, Buffer.from(PNG, "base64"));
  fs.writeFileSync(TEXTO, "não é foto");

  async function irMenu(s, rotulo) {
    const antes = pedidos(s.api, P).length;
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Pessoas e repasses"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    await s.page.evaluate((r) => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r); if (b) b.click(); }, rotulo);
    await calmo(s.page);
    await esperarPedido(s.api, P, "GET", antes);
    await calmo(s.page);
  }
  const temItem = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("button, a")].some((x) => x.textContent.replace(/\s+/g, " ").trim() === r), rotulo);
  const passoAtual = (page) => page.evaluate(() => { const l = document.querySelector('#financeiroRaiz [aria-current="step"]'); return l ? l.textContent.replace(/\s+/g, "") : null; });
  // a linha destacada do livro (a que acabou de acontecer) e a caixa do livro: 7 linhas à vista, aberta no fim
  const destacadas = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .fila.agora")].map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  const caixaDoLivro = (page) => page.evaluate(() => {
    const c = document.querySelector("#financeiroRaiz .livro .corpo");
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const filas = [...c.querySelectorAll(".fila")].map((f) => f.getBoundingClientRect());
    const vistas = [...c.querySelectorAll(".fila")].filter((f) => { const b = f.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; });
    // uma linha cortada: parte dela aparece na caixa (o desenho mostra as 7 inteiras)
    const cortadas = filas.filter((b) => b.bottom > r.top + 1 && b.top < r.bottom - 1 && !(b.top >= r.top - 1 && b.bottom <= r.bottom + 1)).length;
    return { linhas: c.querySelectorAll(".fila").length, vistas: vistas.length, cortadas, primeira: vistas[0] ? vistas[0].innerText.trim().slice(0, 5) : "",
      noFim: Math.abs(c.scrollHeight - c.clientHeight - c.scrollTop) <= 1, rola: c.scrollHeight > c.clientHeight, foco: c.tabIndex };
  });
  const marcado = (page) => page.evaluate(() => [...document.querySelectorAll('#financeiroRaiz [role="radio"]')].map((b) => `${b.textContent.trim()}=${b.getAttribute("aria-checked")}`).join("|"));
  async function clicarTexto(page, texto) {
    await page.evaluate((x) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x); if (b) b.click(); }, texto);
    await calmo(page);
  }
  async function anexar(page, arquivo) {
    const input = await page.$('#financeiroRaiz input[type="file"]');
    await input.uploadFile(arquivo);
    await page.waitForFunction(() => !/lendo…/.test(document.querySelector("#financeiroRaiz label.arquivo")?.textContent || ""), { timeout: 5000 }).catch(() => {});
    await calmo(page);
  }

  // ---- 16h19: a espécie de Vila Nova esperando virar Pix (o p3 do desenho), no notebook ----
  let s = await abrir("geral", "notebook", { caixa: "p3", agora: AGORA.p3 });
  await irMenu(s, "Caixa único");
  let t = await textoTela(s.page);
  ok(/Caixa único sexta, 20\/11\/2026, 16h19 · R\$ 1\.100,00 em espécie para virar Pix/.test(t) && /Caixa único · Tesouraria Geral/.test(t), "geral p3: o título, a linha de baixo e o selo do caixa", t.slice(0, 400));
  ok((await passoAtual(s.page)) === "3AespécieviraPix", "geral p3: o passo de agora é o 3", await passoAtual(s.page));
  ok(/Espécie no caixa R\$ 1\.100,00 \+ R\$ 1\.100,00 de Vila Nova/.test(t) && /Pix na conta geral hoje R\$ 26\.540,00 \+ R\$ 980,00 de Canaã/.test(t),
    "geral p3: as duas contas (a espécie e o Pix de hoje, com o Pix de Canaã que entrou há 9 minutos)", t.slice(0, 700));
  let cx = await caixaDoLivro(s.page);
  ok(cx && cx.linhas === 9 && cx.vistas === 7 && cx.rola && cx.noFim && cx.cortadas === 0 && cx.primeira === "10h30" && cx.foco === 0,
    "geral p3: o livro numa caixa de 7 linhas, aberta no fim (as 9 do dia; a de cima, 10h30), com o foco do teclado", cx);
  ok(JSON.stringify(await destacadas(s.page)) === JSON.stringify(["16h10 Canaã · repassou por Pix recibo nº 2026-1192 — + 980,00"]),
    "geral p3: destacada só a linha que acabou de acontecer (Canaã, 16h10)", await destacadas(s.page));
  ok(await s.page.evaluate(() => (document.querySelector("#financeiroRaiz label.arquivo svg path")?.getAttribute("d") || "").startsWith("M3 8h4l2-3h6l2 3h4v11H3z")),
    "geral p3: o campo da foto com o ícone da câmera (o desenho)");
  ok(/O livro do caixa hoje · a espécie e o Pix em colunas separadas Hora O que aconteceu Espécie Pix 09h10 Cidade Jardim · Marcos Lima recibo nº 2026-1185 \+ 3\.440,00 \+ 1\.260,00/.test(t)
    && /11h20 Bela Vista · Sandra Melo recibo nº 2026-1188 · retido R\$ 1\.000,00 \+ 1\.800,00 \+ 1\.150,00/.test(t)
    && /12h05 A espécie virou Pix virou Pix na conta geral · comprovante − 11\.860,00 \+ 11\.860,00/.test(t)
    && /14h05 Betel · repassou por Pix recibo nº 2026-1189 — \+ 2\.400,00/.test(t) && /16h10 Canaã · repassou por Pix recibo nº 2026-1192 — \+ 980,00/.test(t),
    "geral p3: o livro (o repasse com o retido, a espécie que virou Pix, o só por Pix)", t.slice(0, 1600));
  ok(/A espécie vira Pix R\$ 1\.100,00 de Vila Nova Como Levou ao banco Fez um Pix com ela Foto do comprovante\* Tirar ou escolher a foto \(ou o PDF\) Espécie − 1\.100,00 Pix \+ 1\.100,00 Anotar: virou Pix/.test(t),
    "geral p3: o cartão de virar Pix do desenho", t.slice(-500));
  ok((await marcado(s.page)) === "Levou ao banco=true|Fez um Pix com ela=false", "geral p3: \"Levou ao banco\" vem marcado", await marcado(s.page));
  // sem a foto: a tela pede e não manda nada
  let antes = pedidos(s.api, `${P}/virar`, "POST").length;
  await clicarTexto(s.page, "Anotar: virou Pix");
  t = await textoTela(s.page);
  ok(/Anexe a foto do comprovante do depósito ou do Pix\./.test(t) && pedidos(s.api, `${P}/virar`, "POST").length === antes, "geral p3: sem a foto, a tela pede e não manda", t.slice(-300));
  // um arquivo que não é foto: a tela recusa
  await anexar(s.page, TEXTO);
  t = await textoTela(s.page);
  ok(/O comprovante precisa ser uma foto \(JPEG, PNG ou WebP\) ou um PDF\./.test(t) && /Tirar ou escolher a foto/.test(t), "geral p3: um .txt não vale", t.slice(-300));
  // a foto e "Fez um Pix com ela": o POST leva o como, o valor que a tela mostrou e a foto
  await anexar(s.page, FOTO);
  t = await textoTela(s.page);
  ok(/comprovante-20-11-1620\.png/.test(t) && !/O comprovante precisa ser/.test(t), "geral p3: a foto escolhida aparece pelo nome", t.slice(-300));
  await clicarTexto(s.page, "Fez um Pix com ela");
  ok((await marcado(s.page)) === "Levou ao banco=false|Fez um Pix com ela=true", "geral p3: trocar para \"Fez um Pix com ela\"");
  antes = pedidos(s.api, P, "GET").length;
  await clicarTexto(s.page, "Anotar: virou Pix");
  const post = await esperarPedido(s.api, `${P}/virar`, "POST", 0);
  ok(post && post.corpo.como === "PIX" && post.corpo.valor === 110000 && post.corpo.comprovante.tipo === "image/png" && post.corpo.comprovante.base64 === PNG
    && Object.keys(post.corpo.comprovante).sort().join(",") === "base64,tipo", "geral p3: o POST leva o como, o valor da tela e a foto (sem o nome do arquivo)", post && { ...post.corpo, comprovante: { tipo: post.corpo.comprovante.tipo } });
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok((await passoAtual(s.page)) === "4Ofimdodia" && /Espécie no fim do dia R\$ 0,00 o ideal: zero/.test(t) && /16h19 A espécie virou Pix virou Pix na conta geral · comprovante − 1\.100,00 \+ 1\.100,00/.test(t)
    && /O fim do dia sexta, 20\/11 Espécie no caixa: R\$ 0,00 o ideal: toda a espécie virou Pix/.test(t), "geral p3: anotado, a tela lê de novo: o passo 4 e a linha nova no livro", t.slice(-900));
  cx = await caixaDoLivro(s.page);
  ok(cx && cx.linhas === 10 && cx.vistas === 7 && cx.cortadas === 0 && cx.noFim && cx.primeira === "11h20" && /^16h19 A espécie virou Pix/.test((await destacadas(s.page))[0] || "") && (await destacadas(s.page)).length === 1,
    "geral p3: a linha nova destacada, à vista no fim do livro", { cx, d: await destacadas(s.page) });
  // o comprovante: a tela pede o endereço assinado da foto
  antes = pedidos(s.api, `${P}/comprovante`, "GET").length;
  await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.link")].find((x) => x.textContent.trim() === "comprovante"); if (b) b.click(); });
  const pc = await esperarPedido(s.api, `${P}/comprovante`, "GET", antes);
  ok(pc && pc.busca.id === "1", "geral: \"comprovante\" no livro pede a foto daquela virada", pc);
  await fechar(s, "caixa geral p3 (notebook)");

  // ---- a tela velha: outro repasse entrou antes de anotar (409, a tela lê de novo) ----
  s = await abrir("geral", "notebook", { caixa: "p3", agora: AGORA.p3, caixaMudou: true });
  await irMenu(s, "Caixa único");
  await anexar(s.page, FOTO);
  antes = pedidos(s.api, P, "GET").length;
  await clicarTexto(s.page, "Anotar: virou Pix");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(/A espécie do caixa mudou: agora são R\$ 1\.600,00\. Confira e anote de novo\./.test(t) && /Espécie no caixa R\$ 1\.600,00/.test(t) && /Espécie − 1\.600,00/.test(t),
    "geral: a tela velha leva o 409 com o valor de agora e lê de novo", t.slice(-700));
  await fechar(s, "caixa geral tela velha (notebook)");

  // ---- 18h00: o fim do dia (o p4 do desenho) ----
  s = await abrir("geral", "notebook", { caixa: "p4", agora: AGORA.p4 });
  await irMenu(s, "Caixa único");
  t = await textoTela(s.page);
  ok((await passoAtual(s.page)) === "4Ofimdodia" && /sexta, 20\/11\/2026, 18h00 · o fim do dia/.test(t), "geral p4: o passo 4 e a linha de baixo", t.slice(0, 300));
  ok(/Espécie no fim do dia R\$ 0,00 o ideal: zero/.test(t) && /No banco: Pix na conta geral R\$ 27\.640,00 os 8 repasses de hoje/.test(t), "geral p4: as duas contas do fim do dia", t.slice(0, 700));
  ok(/O fim do dia sexta, 20\/11 Espécie no caixa: R\$ 0,00 o ideal: toda a espécie virou Pix No banco: Pix na conta geral R\$ 27\.640,00 Pix direto das congregações R\$ 14\.680,00 Espécie que virou Pix \(12h05 e 16h20\) R\$ 12\.960,00 Recibos dados hoje 8/.test(t)
    && /O rateio sai do que está no banco\. A espécie não fica guardada: vira Pix no mesmo dia\./.test(t), "geral p4: o cartão do fim do dia com os números do desenho", t.slice(-700));
  ok(!/Anotar: virou Pix/.test(t), "geral p4: sem espécie, nada a anotar");
  ok((await destacadas(s.page)).length === 0, "geral p4: nada destacado (o último movimento foi às 16h20)", await destacadas(s.page));
  await fechar(s, "caixa geral p4 (notebook)");

  // ---- 15h42: Vila Nova acabou de repassar (o p2 do desenho) e 15h40, antes dela (o p1) ----
  s = await abrir("geral", "notebook", { caixa: "p2", agora: AGORA.p2 });
  await irMenu(s, "Caixa único");
  t = await textoTela(s.page);
  ok(/Espécie no caixa R\$ 1\.100,00 \+ R\$ 1\.100,00 de Vila Nova/.test(t) && /Pix na conta geral hoje R\$ 25\.560,00 \+ R\$ 1\.900,00 de Vila Nova/.test(t),
    "geral p2: as duas contas dizem o que Vila Nova acabou de trazer (o desenho)", t.slice(0, 700));
  cx = await caixaDoLivro(s.page);
  ok(JSON.stringify(await destacadas(s.page)) === JSON.stringify(["15h42 Vila Nova · Rute Santos recibo nº 2026-1191 · retido R$ 2.000,00 + 1.100,00 + 1.900,00"])
    && cx && cx.vistas === 7 && cx.cortadas === 0 && cx.primeira === "09h45" && cx.noFim, "geral p2: as 7 linhas mais novas (09h45 a 15h42), Vila Nova destacada", { d: await destacadas(s.page), cx });
  await fechar(s, "caixa geral p2 (notebook)");
  s = await abrir("geral", "notebook", { caixa: "p1", agora: AGORA.p1 });
  await irMenu(s, "Caixa único");
  cx = await caixaDoLivro(s.page);
  ok((await destacadas(s.page)).length === 0 && cx && cx.linhas === 7 && cx.vistas === 7 && !cx.rola && cx.foco === -1,
    "geral p1: 7 linhas, sem rolar nem foco, nada destacado (o último às 14h30)", { d: await destacadas(s.page), cx });
  await fechar(s, "caixa geral p1 (notebook)");

  // ---- o dia sem nada ----
  s = await abrir("geral", "notebook", { caixa: "vazio", agora: AGORA.vazio });
  await irMenu(s, "Caixa único");
  t = await textoTela(s.page);
  ok((await passoAtual(s.page)) === "1Traz" && /nenhum movimento hoje/.test(t) && /Nenhum movimento hoje\. O repasse que a Tesouraria Geral recebe em Repasses entra aqui\./.test(t)
    && /Pix na conta geral hoje R\$ 0,00 nada hoje ainda/.test(t), "geral vazio: o passo 1, o livro vazio e as contas em zero", t.slice(0, 900));
  await fechar(s, "caixa geral vazio (notebook)");

  // ---- o nome com HTML (a tela escapa) ----
  s = await abrir("geral", "notebook", { caixa: "p4", agora: AGORA.p4, ataque: true });
  await irMenu(s, "Caixa único");
  t = await textoTela(s.page);
  ok(/Bela Vista · Sandra <img src=x onerror="__xss\(1\)">/.test(t), "geral: o nome com HTML aparece como texto", t.slice(0, 900));
  await fechar(s, "caixa geral com HTML no nome (notebook)");

  // ---- o celular (#163; a regra dele de 11/12/2026: toda função do notebook vai ao celular), a 360, 390 e 412 px: os passos só com as bolinhas
  // (o desenho), o cartão com "de onde" veio a espécie, e o livro do caixa embaixo, cada linha com a espécie e o Pix escritos; nada cortado ----
  for (const w of [360, 390, 412]) {
    s = await abrir("geral", "celular", { caixa: "p3", agora: AGORA.p3 });
    await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true });
    await irMenu(s, "Caixa único");
    t = await textoTela(s.page);
    ok(/^sexta, 20\/11\/2026, 16h19 /.test(t) && /A espécie vira Pix R\$ 1\.100,00 de Vila Nova Como Levou ao banco Fez um Pix com ela/.test(t),
      `celular ${w} p3: a data, as contas e o cartão com de onde veio a espécie`, t.slice(0, 900));
    // (o cabeçalho das colunas fica só para o leitor de tela; o rótulo e o valor ficam juntos no texto: o espaço é a margem do rótulo)
    ok(/O livro do caixa hoje Hora O que aconteceu Espécie Pix 09h10 Cidade Jardim · Marcos Lima recibo nº 2026-1185 Espécie ?\+ 3\.440,00 Pix ?\+ 1\.260,00/.test(t)
      && /12h05 A espécie virou Pix virou Pix na conta geral · comprovante Espécie ?− 11\.860,00 Pix ?\+ 11\.860,00/.test(t)
      && /14h05 Betel · repassou por Pix recibo nº 2026-1189 Pix ?\+ 2\.400,00/.test(t), `celular ${w} p3: o livro do caixa embaixo do cartão`, t.slice(t.indexOf("O livro do caixa"), t.indexOf("O livro do caixa") + 700));
    await semCortes(ok, s.page, `celular ${w} p3: o caixa`);
    // o portão da #163 (M-3, 15/12/2026): o "comprovante" do livro com área de toque de 44 px (era 15), e o toque 3 px para dentro da beirada
    // de cima e da de baixo cai nele (nada o recorta)
    const toque = await s.page.evaluate(() => {
      const b = [...document.querySelectorAll("#financeiroRaiz button.link")].find((x) => x.textContent.trim() === "comprovante");
      if (!b) return null;
      b.scrollIntoView({ block: "center" });
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2;
      return { alt: Math.round(r.height), larg: Math.round(r.width), cima: document.elementFromPoint(x, r.top + 3) === b, baixo: document.elementFromPoint(x, r.bottom - 3) === b };
    });
    ok(toque && toque.alt >= 44 && toque.cima && toque.baixo, `celular ${w} p3: o "comprovante" do livro com 44 px de toque`, toque);
    if (w === 360 && process.env.FOTOS) {
      await s.page.evaluate(() => document.querySelector("#financeiroRaiz .livro")?.scrollIntoView({ block: "start" }));
      await s.page.screenshot({ path: path.join(process.env.FOTOS, "construido-163-caixa-livro-360.png") });
    }
    await fechar(s, `caixa geral p3 (celular ${w})`);
  }
  s = await abrir("geral", "celular", { caixa: "p4", agora: AGORA.p4 });
  await irMenu(s, "Caixa único");
  t = await textoTela(s.page);
  ok(/Caixa único/.test(await s.page.evaluate(() => document.body.innerText)), "celular: \"Caixa único\" na barra do alto");
  ok(/O fim do dia sexta, 20\/11 Espécie no caixa: R\$ 0,00/.test(t) && /O rateio sai do que está no banco\. A espécie não fica guardada: vira Pix no mesmo dia\./.test(t),
    "celular p4: o cartão do fim do dia, com o dia e a nota", t.slice(-900));
  await fechar(s, "caixa geral p4 (celular)");

  // ---- a congregação e a área não veem o caixa ----
  for (const nivel of ["local", "area"]) {
    s = await abrir(nivel, "notebook", { caixa: "p3", agora: AGORA.p3 });
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Pessoas e repasses"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    ok(!(await temItem(s.page, "Caixa único")) && (await temItem(s.page, "Repasses")), `${nivel}: o menu sem o "Caixa único" (só da Tesouraria Geral)`);
    await fechar(s, `caixa ${nivel} (notebook)`);
  }
  fs.rmSync(pasta, { recursive: true, force: true });
};
