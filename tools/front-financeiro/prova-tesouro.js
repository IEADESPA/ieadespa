// prova-tesouro.js — a prova da tela "Situação do tesouro" (parte 9, issue #126; rodada 21, "r21-tesouro", opção 1, versão única) e do livro dos 3
// centros da Geral no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=tesouro), que passa as ferramentas. Os dados são de mentira
// (dados-tesouro.js e dados-rateio.js, a regra de verdade do servidor). Prova o que cada nível vê (a Tesouraria Geral e o Conselho Fiscal, o painel;
// só a Geral lança e tem o botão do rateio; a congregação e a área, o que os 60% delas levaram a cada centro), no notebook e no celular; o que a
// tela manda ao servidor (a saída com a foto e sem o tipo, o estorno com o motivo, a congregação escolhida); as recusas na tela e do servidor; a
// falha; o vazio (nenhum rateio hoje) e que o texto com HTML fica texto.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { AGORA_TESOURO } = require("./dados-tesouro.js");

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

module.exports = async function provarTesouro(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/tesouro", LIVRO = `${P}/livro`, RATEIO = "/api/financeiro/rateio";
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "prova-tesouro-"));
  const FOTO = path.join(pasta, "conta-de-agua.png");
  fs.writeFileSync(FOTO, Buffer.from(PNG, "base64"));
  const comHora = (extra = {}) => ({ agora: AGORA_TESOURO, ...extra });

  async function abrirGrupo(page, grupo = "Relatórios") {
    await page.evaluate((g) => {
      const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g));
      if (b && b.getAttribute("aria-expanded") === "false") b.click();
    }, grupo);
    await calmo(page);
  }
  const temItem = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("button, a")].some((x) => x.textContent.replace(/\s+/g, " ").trim() === r), rotulo);
  async function irMenu(s, caminho = P) {
    const antes = pedidos(s.api, caminho).length;
    await abrirGrupo(s.page);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Situação do tesouro"); if (b) b.click(); });
    await calmo(s.page);
    const r = await esperarPedido(s.api, caminho, "GET", antes);
    await calmo(s.page);
    return r;
  }
  async function clicarTexto(page, texto) {
    const feito = await page.evaluate((x) => { const b = [...document.querySelectorAll("#financeiroRaiz button")].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x && e.offsetParent !== null); if (b) b.click(); return !!b; }, texto);
    await calmo(page);
    return feito;
  }
  async function abrirCentro(s, nome) {
    const antes = pedidos(s.api, LIVRO).length;
    await s.page.evaluate((n) => { const b = document.querySelector(`#financeiroRaiz button[aria-label="Abrir o livro de ${n}"]`); if (b) b.click(); }, nome);
    await calmo(s.page);
    const r = await esperarPedido(s.api, LIVRO, "GET", antes);
    await calmo(s.page);
    return r;
  }
  async function linkDaLinha(page, trecho, link) {
    const feito = await page.evaluate((t, l) => {
      const f = [...document.querySelectorAll("#financeiroRaiz .fila")].find((x) => x.textContent.includes(t));
      const b = f && [...f.querySelectorAll("button.link")].find((x) => x.textContent.trim() === l);
      if (b) b.click();
      return !!b;
    }, trecho, link);
    await calmo(page);
    return feito;
  }
  const linksDaLinha = (page, trecho) => page.evaluate((t) => {
    const f = [...document.querySelectorAll("#financeiroRaiz .fila")].find((x) => x.textContent.includes(t));
    return f ? [...f.querySelectorAll("button.link")].map((x) => x.textContent.trim()) : null;
  }, trecho);
  async function digitarNo(page, seletor, texto) {
    const el = await page.$(seletor);
    if (!el) return false;
    await el.click({ clickCount: 3 });
    await page.keyboard.press("Backspace");
    await el.type(texto);
    await calmo(page);
    return true;
  }
  async function mudarDia(page, dia) {
    await page.evaluate((d) => { const i = document.querySelector('#financeiroRaiz input[type="date"]'); i.value = d; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }, dia);
    await calmo(page);
  }
  async function anexar(page) {
    const input = await page.$('#financeiroRaiz input[type="file"]');
    await input.uploadFile(FOTO);
    await page.waitForFunction(() => !/lendo…/.test(document.querySelector("#financeiroRaiz label.arquivo")?.textContent || ""), { timeout: 5000 }).catch(() => {});
    await calmo(page);
  }
  const quadro = (page, rotulo) => page.evaluate((r) => { const s = document.querySelector(`#financeiroRaiz section[aria-label="${r}"]`); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; }, rotulo);
  const cartao = (page) => page.evaluate(() => { const s = document.querySelector("#financeiroRaiz section.acao"); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; });
  const posts = (s, acao) => pedidos(s.api, `${P}/${acao}`, "POST");
  const erroNaTela = (page) => page.evaluate(() => document.querySelector("#financeiroRaiz .erro")?.textContent.trim() || "");
  const ultimoAviso = (page) => page.evaluate(() => { const t = [...document.querySelectorAll("#toastContainer .toast")]; return t.length ? t[t.length - 1].textContent : ""; });
  const tituloCelular = (page) => page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "");
  const lugar = (page, rotulo) => page.evaluate((r) => { const s = document.querySelector(`#financeiroRaiz section[aria-label="${r}"]`); if (!s) return null; const b = s.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top) }; }, rotulo);

  // ================= a Tesouraria Geral: o painel (notebook) =================
  let s = await abrir("geral", "notebook", comHora({ rateioFeito: true }));
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Situação do tesouro"), "geral: o item \"Situação do tesouro\" em Relatórios");
  let pe = await irMenu(s);
  ok(!!pe && Object.keys(pe.busca).length === 0, "geral: abre o painel (sem nada na busca)", pe && pe.busca);
  let t = await textoTela(s.page);
  ok(t.startsWith("Situação do tesouro sexta, 20/11/2026, às 16h40 · os centros de custo da Geral Ver o rateio de hoje"), "geral: o título, a linha de baixo e o botão do rateio", t.slice(0, 160));
  ok(t.includes("Nos centros de custo da Geral R$ 295.616,74 agora Entrou hoje pelo rateio R$ 17.454,00 os 60% de 8 repasses Saiu hoje R$ 1.280,00 2 saídas do Tesouro Geral"),
    "geral: os 3 números do desenho", t.slice(0, 400));
  const tons = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .numero")].map((x) => x.className.replace(/svelte-\S+/g, "").replace(/\s+/g, " ").trim()));
  ok(JSON.stringify(tons) === JSON.stringify(["numero verde", "numero azul", "numero ouro"]), "geral: os 3 quadros nos tons do desenho (verde, azul, ouro)", tons);
  let q = await quadro(s.page, "O rateio de hoje");
  ok(q === "O rateio de hoje nº R-2026-0412 Entrou: os 60% da Geral R$ 17.454,00 Presidente R$ 4.712,58 30%, menos o dízimo do pastor Tesouro Geral R$ 10.472,40 60% Convenção R$ 2.269,02 10% + dízimo do pastor",
    "geral: o rateio de hoje (o número, os 60% e a divisão)", q);
  q = await quadro(s.page, "As saídas de hoje");
  ok(q === "As saídas de hoje de cada centro de custo Energia da Sede administrativa Tesouro Geral − 780,00 Material de escritório Tesouro Geral − 500,00", "geral: as saídas de hoje, a mais nova em cima", q);
  q = await quadro(s.page, "Cada centro de custo");
  ok(q === "Cada centro de custo o saldo e o que entrou hoje Presidente (prebenda) 30%, menos o dízimo do pastor + R$ 4.712,58 hoje R$ 58.430,12 Tesouro Geral (Sede administrativa) 60% + R$ 10.472,40 hoje R$ 216.112,40 Convenção fundo convencional R$ 1.745,40 + dízimo do pastor R$ 523,62 hoje + R$ 2.269,02 hoje R$ 21.074,22",
    "geral: cada centro, com o que entrou hoje e o saldo", q);
  const barras = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .centro")].map((b) => ({ w: parseFloat(b.querySelector(".cheio").style.width), icone: !!b.querySelector(".tile svg") })));
  ok(barras.length === 3 && barras.every((x) => x.icone) && barras[1].w > barras[0].w && barras[0].w > barras[2].w, "geral: cada centro com o ícone e a barra (o Tesouro Geral a maior)", barras);
  q = await quadro(s.page, "Convenção: as duas entradas");
  ok(q === "Convenção: as duas entradas hoje e em novembro Fundo convencional 10% dos 60% da Geral, pelo rateio + R$ 1.745,40 hoje R$ 4.312,40 Dízimo do pastor 10% dos 30% do Presidente + R$ 523,62 hoje R$ 1.293,72",
    "geral: a Convenção, as duas entradas hoje e no mês", q);
  const [lr, ls2, lc, lv] = [await lugar(s.page, "O rateio de hoje"), await lugar(s.page, "As saídas de hoje"), await lugar(s.page, "Cada centro de custo"), await lugar(s.page, "Convenção: as duas entradas")];
  ok(lr && ls2 && lc && lv && lr.x === ls2.x && lc.x === lv.x && lr.x < lc.x && lr.y === lc.y && ls2.y > lr.y && lv.y > lc.y,
    "geral: as duas colunas do desenho (o rateio e as saídas à esquerda; os centros e a Convenção à direita)", { lr, ls2, lc, lv });

  // o botão do rateio: a página 2 do rateio de hoje; de lá, "Ver no tesouro" volta
  let antes = pedidos(s.api, `${RATEIO}/ver`).length;
  await clicarTexto(s.page, "Ver o rateio de hoje");
  const ver = await esperarPedido(s.api, `${RATEIO}/ver`, "GET", antes);
  await calmo(s.page);
  ok(ver && ver.busca.id === "412" && (await textoTela(s.page)).includes("nº R-2026-0412"), "geral: \"Ver o rateio de hoje\" abre a página 2 do R-2026-0412", ver && ver.busca);
  antes = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Ver no tesouro");
  ok(!!(await esperarPedido(s.api, P, "GET", antes)), "geral: o \"Ver no tesouro\" do rateio volta ao painel");
  await calmo(s.page);

  // ================= o livro de um centro (notebook) =================
  let lr2 = await abrirCentro(s, "Tesouro Geral (Sede administrativa)");
  ok(lr2 && lr2.busca.centro === "902" && !("pagina" in lr2.busca), "geral: tocar no centro pede o livro dele ao tesouro (financeiro/tesouro/livro)", lr2 && lr2.busca);
  ok(pedidos(s.api, "/api/financeiro/centros-custo/livro").length === 0, "geral: nunca pede o livro dos departamentos");
  t = await textoTela(s.page);
  ok(t.startsWith("Tesouro Geral (Sede administrativa) 60% · o livro do centro de custo · na conta geral Situação do tesouro"), "geral: o título do livro e o voltar \"Situação do tesouro\"", t.slice(0, 160));
  ok(t.includes("O saldo do centro de custo R$ 216.112,40 na conta geral"), "geral: a caixa do saldo (o centro é da Geral)", t.slice(0, 400));
  ok(JSON.stringify(await linksDaLinha(s.page, "Rateio R-2026-0412 · Vila Nova, 11 a 20/11")) === "[]",
    "geral: a linha do rateio (com o período do repasse) não se estorna aqui (nem tem comprovante)");
  ok(JSON.stringify(await linksDaLinha(s.page, "Energia da Sede administrativa")) === JSON.stringify(["comprovante", "estornar"]), "geral: a saída tem o comprovante e o estornar");
  let ct = await cartao(s.page);
  ok(ct.startsWith("Lançar uma entrada: Tesouro Geral (Sede administrativa) É Uma entrada Uma saída O tipo da entrada* Outra entrada Saldo anterior Valor"), "geral: o cartão dos departamentos, só com a outra entrada e o saldo anterior (#339, a prova-saldo-anterior.js)", ct.slice(0, 200));
  await clicarTexto(s.page, "Uma saída");
  ct = await cartao(s.page);
  ok(ct.startsWith("Lançar uma saída: Tesouro Geral (Sede administrativa) É Uma entrada Uma saída Valor") && !ct.includes("O tipo da entrada"), "geral: a saída, sem o tipo da entrada", ct.slice(0, 200));
  ok(await s.page.evaluate(() => document.querySelector('#financeiroRaiz section.acao input.texto')?.placeholder === "a energia da Sede administrativa"), "geral: o exemplo do que foi pago");
  // sem a foto: a tela recusa e nada vai ao servidor
  await digitarNo(s.page, "#financeiroRaiz section.acao .valor input", "150,00");
  await digitarNo(s.page, "#financeiroRaiz section.acao input.texto", "Água da Sede administrativa");
  await clicarTexto(s.page, "Lançar a saída");
  ok((await erroNaTela(s.page)) === "Anexe a foto da nota ou do recibo." && posts(s, "saida").length === 0, "geral: sem a foto, a tela recusa (nada vai ao servidor)");
  // o dia depois de hoje: o servidor recusa e a tela mostra
  await anexar(s.page);
  await mudarDia(s.page, "2026-11-21");
  await clicarTexto(s.page, "Lançar a saída");
  await esperarPedido(s.api, `${P}/saida`, "POST", 0);
  await calmo(s.page);
  ok((await erroNaTela(s.page)) === "Depois de hoje: confira a data.", "geral: o dia depois de hoje, o servidor recusa e a tela mostra", await erroNaTela(s.page));
  await mudarDia(s.page, "2026-11-20");
  antes = posts(s, "saida").length;
  await clicarTexto(s.page, "Lançar a saída");
  const ps = await esperarPedido(s.api, `${P}/saida`, "POST", antes);
  await calmo(s.page);
  ok(ps && ps.corpo.centro === 902 && ps.corpo.valor === "150,00" && ps.corpo.dia === "2026-11-20" && ps.corpo.descricao === "Água da Sede administrativa" && !("categoria" in ps.corpo)
    && ps.corpo.comprovante && ps.corpo.comprovante.nome === "conta-de-agua.png", "geral: a saída vai ao tesouro com o centro, o valor, o dia, o que foi pago e a foto (sem o tipo)", ps && { ...ps.corpo, comprovante: !!ps.corpo.comprovante });
  ok((await ultimoAviso(s.page)).includes("Saída lançada no livro do Tesouro Geral.") && (await textoTela(s.page)).includes("Água da Sede administrativa"), "geral: o aviso e a linha nova no livro");
  // o estorno da energia: o motivo é obrigatório
  ok(await linkDaLinha(s.page, "Energia da Sede administrativa", "estornar"), "geral: o estornar da saída abre o cartão do motivo");
  ct = await cartao(s.page);
  ok(ct.startsWith("Estornar Tesouro Geral (Sede administrativa) Energia da Sede administrativa 20/11") && ct.includes("Volta ao livro: + 780,00"), "geral: o cartão do motivo mostra a linha e o que volta", ct.slice(0, 200));
  ok(await s.page.evaluate(() => document.querySelector("#financeiroRaiz section.acao textarea")?.placeholder === "lançada em dobro; a nota era de outro centro de custo"), "geral: o exemplo do motivo do tesouro");
  await clicarTexto(s.page, "Estornar com o motivo");
  ok((await erroNaTela(s.page)) === "Diga o motivo do estorno." && posts(s, "estornar").length === 0, "geral: sem o motivo, a tela recusa");
  await digitarNo(s.page, "#financeiroRaiz section.acao textarea", "lançada em dobro");
  antes = posts(s, "estornar").length;
  await clicarTexto(s.page, "Estornar com o motivo");
  const pes = await esperarPedido(s.api, `${P}/estornar`, "POST", antes);
  await calmo(s.page);
  ok(pes && Number.isInteger(pes.corpo.movimento) && pes.corpo.motivo === "lançada em dobro", "geral: o estorno vai ao tesouro com o movimento e o motivo", pes && pes.corpo);
  ok((await ultimoAviso(s.page)).includes("Estornado no livro do Tesouro Geral, com o motivo."), "geral: o aviso do estorno");
  // de volta ao painel: a energia riscada e o "Saiu hoje" sem ela (R$ 500,00 + R$ 150,00)
  antes = pedidos(s.api, P).length;
  await clicarTexto(s.page, "Situação do tesouro");
  await esperarPedido(s.api, P, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(t.includes("Saiu hoje R$ 650,00 2 saídas do Tesouro Geral") && t.includes("Energia da Sede administrativa Tesouro Geral · estornada − 780,00"), "geral: no painel, a estornada riscada e o que saiu hoje sem ela",
    t.slice(0, 900));
  ok(await s.page.evaluate(() => { const l = [...document.querySelectorAll("#financeiroRaiz .mov.estornado")]; return l.length === 1 && getComputedStyle(l[0].querySelector(".t")).textDecorationLine === "line-through"; }),
    "geral: a saída estornada riscada");
  ok(pedidos(s.api, `${P}/entrada`, "POST").length === 0 && pedidos(s.api, "/api/financeiro/centros-custo/saida", "POST").length === 0, "geral: a saída vai ao tesouro, nunca ao livro dos departamentos");
  await fechar(s, "geral, notebook");

  // ================= nenhum rateio hoje, a falha e o texto com HTML =================
  s = await abrir("geral", "notebook", comHora({ tesouroSemRateio: true, ataque: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Situação do tesouro sexta, 20/11/2026, às 16h40 · os centros de custo da Geral Fazer o rateio") && t.includes("Entrou hoje pelo rateio R$ 0,00 nenhum rateio hoje"),
    "geral: sem rateio hoje, o botão \"Fazer o rateio\" e o número zero", t.slice(0, 400));
  q = await quadro(s.page, "O rateio de hoje");
  ok(q === "O rateio de hoje Nenhum rateio hoje: o que entra nos centros de custo vem do rateio dos 60%.", "geral: o cartão do rateio vazio", q);
  ok(!(await quadro(s.page, "Cada centro de custo")).includes("hoje R$") && (await quadro(s.page, "Cada centro de custo")).includes("Convenção 10% + dízimo do pastor R$"), "geral: sem o \"+ hoje\"; a Convenção com os percentuais");
  ok(t.includes('Energia <img src=x onerror="__xss(1)">'), "geral: a descrição com HTML aparece como texto");
  antes = pedidos(s.api, RATEIO).length;
  await clicarTexto(s.page, "Fazer o rateio");
  ok(!!(await esperarPedido(s.api, RATEIO, "GET", antes)), "geral: \"Fazer o rateio\" abre a página 1 do rateio");
  await fechar(s, "geral, sem rateio hoje");
  s = await abrir("geral", "notebook", comHora({ tesouroFalha: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes("Falha simulada.") && t.includes("Tentar de novo"), "geral: a falha do servidor, com o tentar de novo", t.slice(0, 200));
  await fechar(s, "geral, falha");
  s = await abrir("geral", "notebook", comHora({ rateioFeito: true, tesouroMuitas: true }));
  await irMenu(s);
  const nSaidas = await s.page.evaluate(() => document.querySelectorAll('#financeiroRaiz section[aria-label="As saídas de hoje"] .mov').length);
  q = await quadro(s.page, "As saídas de hoje");
  ok(nSaidas === 50 && q.endsWith("As 50 mais novas de 52."), "geral: muitas saídas hoje, as 50 mais novas e quantas houve", { nSaidas, fim: q.slice(-40) });
  await fechar(s, "geral, muitas saídas");

  // ================= a Tesouraria Geral, celular =================
  s = await abrir("geral", "celular", comHora({ rateioFeito: true }));
  await irMenu(s);
  t = await textoTela(s.page);
  ok((await tituloCelular(s.page)) === "Situação do tesouro" && !t.includes("Ver o rateio de hoje") && !t.includes("sexta, 20/11/2026"), "geral celular: o título na barra, sem o subtítulo e sem o botão", t.slice(0, 200));
  ok(t.startsWith("Nos centros de custo da Geral R$ 295.616,74 Entrou hoje pelo rateio R$ 17.454,00 Saiu hoje R$ 1.280,00"), "geral celular: os 3 números, sem a linha de baixo", t.slice(0, 200));
  ok(!(await quadro(s.page, "O rateio de hoje")) && !(await quadro(s.page, "As saídas de hoje")), "geral celular: sem o rateio de hoje e sem as saídas (como o desenho)");
  q = await quadro(s.page, "Cada centro de custo");
  ok(q === "Cada centro de custo Presidente (prebenda) 30%, menos o dízimo do pastor R$ 58.430,12 Tesouro Geral (Sede administrativa) 60% R$ 216.112,40 Convenção fundo convencional R$ 1.745,40 + dízimo do pastor R$ 523,62 hoje R$ 21.074,22",
    "geral celular: os centros, sem a nota e sem o \"+ hoje\"", q);
  q = await quadro(s.page, "Convenção: as duas entradas");
  ok(q === "Convenção: as duas entradas Fundo convencional 10% dos 60% da Geral, pelo rateio + R$ 1.745,40 hoje R$ 4.312,40 Dízimo do pastor 10% dos 30% do Presidente + R$ 523,62 hoje R$ 1.293,72",
    "geral celular: a Convenção com o \"+ hoje\"", q);
  await abrirCentro(s, "Convenção");
  t = await textoTela(s.page);
  ok(t.includes("O saldo do centro de custo R$ 21.074,22") && t.includes("Lançar uma entrada ou uma saída") && (await tituloCelular(s.page)) !== "", "geral celular: o livro da Convenção e o botão \"Lançar uma entrada ou uma saída\"", t.slice(0, 300));
  await clicarTexto(s.page, "Lançar uma entrada ou uma saída");
  await clicarTexto(s.page, "Uma saída");
  ct = await cartao(s.page);
  ok(ct.startsWith("Lançar uma saída: Convenção"), "geral celular: o cartão da saída", ct.slice(0, 120));
  await fechar(s, "geral, celular");

  // ================= o Conselho Fiscal: vê, não lança nem rateia =================
  s = await abrir("conselho", "notebook", comHora({ rateioFeito: true }));
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Situação do tesouro"), "conselho: o item \"Situação do tesouro\"");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.startsWith("Situação do tesouro sexta, 20/11/2026, às 16h40 · os centros de custo da Geral Nos centros") && !t.includes("Ver o rateio de hoje"), "conselho: o painel, sem o botão do rateio", t.slice(0, 200));
  await abrirCentro(s, "Presidente (prebenda)");
  t = await textoTela(s.page);
  ok(t.includes("Quem lança no tesouro é a Tesouraria Geral. O Conselho Fiscal confere.") && !(await cartao(s.page)) && JSON.stringify(await linksDaLinha(s.page, "Rateio R-2026-0412")) === "[]",
    "conselho: o livro sem o cartão e sem o estornar, com o aviso de quem lança", t.slice(0, 600));
  ok(pedidos(s.api, RATEIO).length === 0 && pedidos(s.api, `${P}/saida`, "POST").length === 0, "conselho: nenhum pedido ao rateio nem à saída");
  await fechar(s, "conselho");

  // ================= a congregação (Vila Nova) =================
  s = await abrir("local", "notebook", comHora({ rateioFeito: true }));
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Situação do tesouro"), "local: o item \"Situação do tesouro\"");
  pe = await irMenu(s, RATEIO);
  ok(pe && !pe.busca.mes && !pe.busca.congregacao && pedidos(s.api, P).length === 0, "local: pede ao rateio os 60% dela (o último mês), nunca o painel do tesouro", pe && pe.busca);
  t = await textoTela(s.page);
  ok(t.startsWith("Situação do tesouro Vila Nova · os centros de custo da Geral A sua congregação Vila Nova"), "local: o título e a congregação com o cadeado", t.slice(0, 160));
  ok(t.includes("O tesouro mostra os centros de custo da Tesouraria Geral. Aqui você vê o que os 60% de Vila Nova levaram a cada um em novembro. Os 40% de Vila Nova são o repasse à congregação: estão em Repasses."),
    "local: o aviso", t.slice(0, 500));
  ok(t.includes("Os 60% de Vila Nova em novembro R$ 5.994,00 Presidente · 30% R$ 1.618,38 R$ 1.798,20 − dízimo do pastor R$ 179,82 Tesouro Geral · 60% R$ 3.596,40 Sede administrativa Convenção · 10% R$ 779,22 R$ 599,40 + dízimo do pastor R$ 179,82"),
    "local: os 60% dos 2 repasses de Vila Nova em novembro divididos (os números do desenho)", t.slice(0, 800));
  await fechar(s, "local, notebook");
  s = await abrir("local", "celular", comHora({ rateioFeito: true }));
  await irMenu(s, RATEIO);
  t = await textoTela(s.page);
  ok((await tituloCelular(s.page)) === "Situação do tesouro" && t.startsWith("O tesouro mostra os centros de custo da Tesouraria Geral.") && t.includes("Os 60% de Vila Nova em novembro R$ 5.994,00 Presidente R$ 1.618,38"),
    "local celular: o aviso e os 60% (os blocos curtos)", t.slice(0, 400));
  await fechar(s, "local, celular");

  // ================= a área (Área 2) =================
  s = await abrir("area", "notebook", comHora({ rateioFeito: true }));
  await irMenu(s, RATEIO);
  t = await textoTela(s.page);
  ok(t.startsWith("Situação do tesouro Área 2 · os centros de custo da Geral") && /Vendo As 12 da área Trocar/.test(t), "área: o título e o \"Vendo · As 12 da área · Trocar\"", t.slice(0, 200));
  // a área vê o rateio de HOJE, como o desenho (a resposta dele de 11/12/2026)
  ok(t.includes("Aqui a área vê o que os 60% das suas congregações levaram a cada centro de custo em novembro.") && t.includes("Os 60% da Área 2 hoje R$ 8.520,00")
    && t.includes("Presidente · 30% R$ 2.300,40") && t.includes("Tesouro Geral · 60% R$ 5.112,00") && t.includes("Convenção · 10% R$ 1.107,60"),
  "área: o aviso e os 60% do rateio de hoje das congregações (o desenho: R$ 8.520,00)", t.slice(0, 700));
  await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
  await calmo(s.page);
  antes = pedidos(s.api, RATEIO).length;
  await s.page.keyboard.type("Cidade Jardim");
  await calmo(s.page);
  await s.page.keyboard.press("Enter");
  pe = await esperarPedido(s.api, RATEIO, "GET", antes);
  await calmo(s.page);
  t = await textoTela(s.page);
  ok(pe && pe.busca.congregacao === "3" && t.includes("Os 60% de Cidade Jardim hoje R$ 2.160,00"), "área: escolher Cidade Jardim pede só ela", { busca: pe && pe.busca, t: t.slice(0, 400) });
  await fechar(s, "área, notebook");
  s = await abrir("area", "celular", comHora({ rateioFeito: true }));
  await irMenu(s, RATEIO);
  t = await textoTela(s.page);
  ok(/^Vendo As 12 da Área 2 Trocar O tesouro mostra/.test(t) && t.includes("Os 60% da Área 2 hoje R$ 8.520,00"), "área celular: o seletor em cima, o aviso e os 60%", t.slice(0, 300));
  await fechar(s, "área, celular");
};
