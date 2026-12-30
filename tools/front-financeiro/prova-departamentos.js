// prova-departamentos.js — a prova da tela "Departamentos e secretarias" (issue #86, aprovado por ele em 03/12/2026: o painel como o r21-tesouro, o
// livro como o extrato do r27, o cartão de lançar como o do r21-caixa, passo 3) no Edge sem tela, com a CSP final. Chamada pelo navegador.js
// (SO=departamentos), que passa as ferramentas. Os dados são de mentira (dados-departamentos.js, a regra de verdade do servidor).
// Prova o que cada nível vê (só a Geral e o Conselho Fiscal; só a Geral lança), no notebook e no celular, o que a tela manda ao servidor (a entrada,
// a saída com a foto, o estorno com o motivo, o comprovante), as recusas na tela e do servidor, as páginas do livro e que o nome com HTML fica texto.
"use strict";
const { semCortes } = require("./cortes.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { AGORA_DEPARTAMENTOS } = require("./dados-departamentos.js");

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

module.exports = async function provarDepartamentos(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela } = f;
  const P = "/api/financeiro/centros-custo";
  const PAINEL = `${P}/departamentos`, LIVRO = `${P}/livro`;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "prova-departamentos-"));
  const FOTO = path.join(pasta, "nota-lanche.png");
  fs.writeFileSync(FOTO, Buffer.from(PNG, "base64"));
  const agora = { agora: AGORA_DEPARTAMENTOS };

  async function abrirGrupo(page, grupo = "Contas e bancos") {
    await page.evaluate((g) => {
      const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g));
      if (b && b.getAttribute("aria-expanded") === "false") b.click();
    }, grupo);
    await calmo(page);
  }
  const temItem = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("button, a")].some((x) => x.textContent.replace(/\s+/g, " ").trim() === r), rotulo);
  async function irMenu(s) {
    const antes = pedidos(s.api, PAINEL).length;
    await abrirGrupo(s.page);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Deptos. e secretarias"); if (b) b.click(); });
    await calmo(s.page);
    await esperarPedido(s.api, PAINEL, "GET", antes);
    await calmo(s.page);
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
  // o botão "estornar" ou "comprovante" da linha do livro que tem o texto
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
  const tabela = (page) => page.evaluate(() => { const s = document.querySelector("#financeiroRaiz section.livro [role=table]"); return s ? s.innerText.replace(/\s+/g, " ").trim() : ""; });
  const posts = (s, acao) => pedidos(s.api, `${P}/${acao}`, "POST");
  const erroNaTela = (page) => page.evaluate(() => document.querySelector("#financeiroRaiz .erro")?.textContent.trim() || "");

  // ================= a Tesouraria Geral: o painel (notebook) =================
  let s = await abrir("geral", "notebook", agora);
  await abrirGrupo(s.page);
  const itens = await s.page.evaluate(() => [...document.querySelectorAll('nav.menu-mod[aria-label="Menu de Finanças"] li button')].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  ok(itens.indexOf("Deptos. e secretarias") === itens.indexOf("Saldo das congregações") + 1 && !itens.includes("Saldos de abertura") && !itens.some((x) => x.includes("…")),
    "geral: \"Deptos. e secretarias\" (o nome abreviado que ele aprovou) no menu, logo depois de \"Saldo das congregações\" (sem \"Saldos de abertura\"), em Contas e bancos", itens);
  const cortado = await s.page.evaluate(() => { const b = [...document.querySelectorAll('nav.menu-mod[aria-label="Menu de Finanças"] li button')].find((x) => x.textContent.includes("Deptos.")); return !b || [b, ...b.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1); });
  ok(!cortado, "geral: o nome no menu cabe inteiro na barra (sem o \"…\")");
  await irMenu(s);
  let t = await textoTela(s.page);
  ok(t.startsWith("Departamentos e secretarias sexta, 15/01/2027, às 16h40 · os centros de custo dos departamentos e das secretarias"), "geral: o título e a linha de baixo", t.slice(0, 200));
  ok(t.includes("Nos departamentos e secretarias R$ 20.410,50 na conta geral, agora Entrou em janeiro R$ 4.680,00 4 entradas Saiu em janeiro R$ 5.820,00 3 saídas"),
    "geral: os 3 números do mês (o que está nos centros, o que entrou e o que saiu; o estornado não conta)", t.slice(0, 500));
  const tons = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .numero")].map((x) => x.className.replace(/svelte-\S+/g, "").replace(/\s+/g, " ").trim()));
  ok(JSON.stringify(tons) === JSON.stringify(["numero verde", "numero azul", "numero ouro"]), "geral: os 3 quadros nos tons do desenho (verde, azul, ouro)", tons);
  // os 3 quadros iguais: a mesma altura, o rótulo dentro e à esquerda (o estilo do botão dourado não pode pegar o quadro "ouro")
  const quadros = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .numero")].map((q) => {
    const r = q.getBoundingClientRect(), rot = q.querySelector(".rot").getBoundingClientRect();
    return { alto: Math.round(r.height), dentro: rot.top >= r.top - 0.5 && rot.bottom <= r.bottom + 0.5, esquerda: Math.round(rot.left - r.left) };
  }));
  ok(quadros.length === 3 && quadros.every((x) => x.dentro && x.alto === quadros[0].alto && x.esquerda === quadros[0].esquerda), "geral: os 3 quadros da mesma altura, com o rótulo dentro, à esquerda", quadros);
  let q = await quadro(s.page, "As entradas do mês");
  ok(q === "As entradas de janeiro na conta geral Mensalidades União de Mocidade · 14/01 + 1.240,00 Outra entrada Missões · 10/01 · oferta da campanha de missões + 2.500,00 Oferta de culto União de Mocidade · 09/01 · culto de sábado + 300,00 Mensalidades União de Senhoras · 08/01 · as mensalidades de janeiro + 640,00 Oferta de culto Ação Social · 05/01 · culto de quinta · estornada + 410,00",
    "geral: as entradas do mês, a mais nova em cima, com o centro, o dia e a descrição (a estornada marcada)", q);
  ok(await s.page.evaluate(() => { const l = [...document.querySelectorAll("#financeiroRaiz .mov.estornado")]; return l.length === 1 && getComputedStyle(l[0].querySelector(".t")).textDecorationLine === "line-through"; }),
    "geral: a entrada estornada riscada");
  q = await quadro(s.page, "As saídas do mês");
  ok(q === "As saídas de janeiro com a nota ou o recibo sustento do missionário Missões · 13/01 − 1.500,00 aluguel do ônibus do congresso União de Mocidade · 12/01 − 4.000,00 material da escola bíblica de férias União de Crianças · 11/01 − 320,00",
    "geral: as saídas do mês (o que foi pago, o centro e o dia)", q);
  q = await quadro(s.page, "Cada centro de custo");
  ok(q === "Cada centro de custo o saldo e o que entrou em janeiro União de Crianças UCADESPA · departamento R$ 530,00 União de Mocidade UMADESPA · departamento + R$ 1.540,00 em janeiro R$ 940,50 União de Senhoras USADESPA · departamento + R$ 640,00 em janeiro R$ 2.740,00 União de Homens UHADESPA · departamento − R$ 150,00 Missões SEMIADESPA · secretaria + R$ 2.500,00 em janeiro R$ 13.800,00 Ação Social Ação da Fé · secretaria R$ 1.950,00 Escola Bíblica Dominical EBD · secretaria R$ 600,00 Ministério de Família FAMILIA · secretaria R$ 0,00",
    "geral: cada centro, na ordem do catálogo, com a sigla, o \"+ entrou em janeiro\" e o saldo", q);
  const centros = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .centro")].map((b) => ({ verm: b.querySelector(".val").classList.contains("verm"), barra: b.querySelector(".cheio").style.width,
    icone: !!b.querySelector(".tile svg") })));
  ok(centros.length === 8 && centros[3].verm && centros.filter((x) => x.verm).length === 1 && centros.every((x) => x.icone) && centros[4].barra === "67.1%" && centros[3].barra === "3%",
    "geral: o negativo em vermelho; cada um com o ícone e a barra (a parte no que está nos centros; o negativo, o mínimo)", centros);
  ok(t.includes("O dinheiro está na conta geral. O livro de cada departamento e secretaria separa quanto é dele: a Geral não gasta o que é deles. Toque num centro para lançar."),
    "geral: a ajuda (o dinheiro está na conta geral)");

  // ================= o livro de um centro (notebook) =================
  let lv = await abrirCentro(s, "União de Mocidade");
  ok(lv && lv.busca.centro === "32" && !("pagina" in lv.busca), "geral: tocar no centro pede o livro dele, sem página (a última, a de agora)", lv && lv.busca);
  t = await textoTela(s.page);
  ok(t.startsWith("União de Mocidade UMADESPA · departamento · o livro do centro de custo · na conta geral Todos os departamentos O livro desde o primeiro lançamento É do departamento, na Geral R$ 940,50 a Geral não pode gastar"),
    "geral: o livro: o título, o voltar e o saldo de agora", t.slice(0, 300));
  let tb = await tabela(s.page);
  ok(tb === "Dia O que aconteceu Entrou / saiu Saldo 01/01 Saldo de abertura lançado pela Tesouraria Geral 3.400,50 R$ 3.400,50 09/01 Oferta de culto culto de sábado · estornar + 300,00 R$ 3.700,50 12/01 aluguel do ônibus do congresso saída · com o comprovante · comprovante · estornar − 4.000,00 − R$ 299,50 14/01 Mensalidades estornar + 1.240,00 R$ 940,50",
    "geral: o livro como o extrato do r27 (o saldo de abertura na 1ª linha, sem sinal; o saldo depois de cada linha; comprovante e estornar)", tb);
  ok(await s.page.evaluate(() => { const f = document.querySelectorAll("#financeiroRaiz .fila:not(.cab)"); return f[0].classList.contains("abr") && !f[1].classList.contains("abr"); }), "geral: a linha do saldo de abertura em destaque");
  ok(await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .fila")].find((x) => x.textContent.includes("aluguel do ônibus")).querySelectorAll(".val.verm, .val.sai").length === 2),
    "geral: o negativo do saldo e a saída em vermelho");
  let ca = await cartao(s.page);
  ok(ca === "Lançar uma entrada: União de Mocidade É Uma entrada Uma saída O tipo da entrada* Oferta de culto Mensalidades Outra entrada Valor* R$ Dia De onde veio O comprovante Anexar o comprovante, se tiver (foto ou PDF) Lançar a entrada Lança na conta geral, no livro de União de Mocidade. Um erro se corrige com estorno, com o motivo.",
    "geral: o cartão de lançar (o r21-caixa, passo 3): entrada ou saída, o tipo, o valor, o dia, de onde veio e o comprovante", ca);
  ok((await s.page.evaluate(() => document.querySelector('#financeiroRaiz input[type="date"]').value)) === "2027-01-15"
    && (await s.page.evaluate(() => document.querySelector('#financeiroRaiz input[type="date"]').max)) === "2027-01-15", "geral: o dia começa em hoje, e depois de hoje não dá");
  // as recusas na tela (nada vai ao servidor)
  await clicarTexto(s.page, "Lançar a entrada");
  ok((await erroNaTela(s.page)) === "Escolha o tipo da entrada: oferta de culto, mensalidades ou outra." && !posts(s, "entrada").length, "geral: sem o tipo da entrada, a recusa na tela e nada ao servidor");
  await clicarTexto(s.page, "Outra entrada");
  ok((await cartao(s.page)).includes("De onde veio*"), "geral: \"outra entrada\": de onde veio fica obrigatório");
  await digitarNo(s.page, '#financeiroRaiz input[inputmode="decimal"]', "150,00");
  await clicarTexto(s.page, "Lançar a entrada");
  ok((await erroNaTela(s.page)) === "Diga de onde veio a entrada." && !posts(s, "entrada").length, "geral: outra entrada sem de onde veio: a recusa na tela");
  await digitarNo(s.page, "#financeiroRaiz input.texto", "oferta do aniversário da mocidade");
  // o servidor recusa o dia de 2026 (o que é de 2026 está no saldo de abertura)
  await mudarDia(s.page, "2026-12-20");
  await clicarTexto(s.page, "Lançar a entrada");
  await esperarPedido(s.api, `${P}/entrada`, "POST", 0);
  await calmo(s.page);
  ok((await erroNaTela(s.page)) === "O que é de 2026 não se lança aqui: lance a partir de 01/01/2027.", "geral: o dia de 2026: a recusa do servidor aparece no cartão", await erroNaTela(s.page));
  await mudarDia(s.page, "2027-01-15");
  let n0 = pedidos(s.api, LIVRO).length;
  await clicarTexto(s.page, "Lançar a entrada");
  let post = await esperarPedido(s.api, `${P}/entrada`, "POST", 1);
  await esperarPedido(s.api, LIVRO, "GET", n0);
  await calmo(s.page);
  ok(post && JSON.stringify(post.corpo) === JSON.stringify({ centro: 32, dia: "2027-01-15", valor: "150,00", descricao: "oferta do aniversário da mocidade", categoria: "OUTRA" }),
    "geral: lançar a entrada manda {centro, dia, valor, descricao, categoria}, sem comprovante", post && post.corpo);
  tb = await tabela(s.page);
  ca = await cartao(s.page);
  ok(tb.endsWith("15/01 Outra entrada oferta do aniversário da mocidade · estornar + 150,00 R$ 1.090,50") && ca.includes("Valor* R$ Dia De onde veio O comprovante") && !(await erroNaTela(s.page))
    && (await s.page.evaluate(() => document.querySelector('#financeiroRaiz input[inputmode="decimal"]').value)) === "",
    "geral: depois de lançar, a linha nova no livro e o cartão limpo", tb.slice(-200));
  ok((await s.page.evaluate(() => document.querySelector("#financeiroRaiz .cx strong").textContent)) === "R$ 1.090,50", "geral: o saldo de agora sobe");
  // a saída: a foto é obrigatória
  await clicarTexto(s.page, "Uma saída");
  ca = await cartao(s.page);
  ok(ca.startsWith("Lançar uma saída: União de Mocidade É Uma entrada Uma saída Valor* R$ Dia O que foi pago* Foto da nota ou do recibo* Tirar ou escolher a foto da nota ou do recibo Lançar a saída"),
    "geral: a saída: o que foi pago e a foto obrigatórios, sem o tipo da entrada", ca);
  await digitarNo(s.page, '#financeiroRaiz input[inputmode="decimal"]', "80,00");
  await digitarNo(s.page, "#financeiroRaiz input.texto", "lanche do ensaio");
  await clicarTexto(s.page, "Lançar a saída");
  ok((await erroNaTela(s.page)) === "Anexe a foto da nota ou do recibo." && !posts(s, "saida").length, "geral: a saída sem a foto: a recusa na tela e nada ao servidor");
  await anexar(s.page);
  ok((await cartao(s.page)).includes("nota-lanche.png · anexado"), "geral: a foto anexada");
  n0 = pedidos(s.api, LIVRO).length;
  await clicarTexto(s.page, "Lançar a saída");
  post = await esperarPedido(s.api, `${P}/saida`, "POST", 0);
  await esperarPedido(s.api, LIVRO, "GET", n0);
  await calmo(s.page);
  ok(post && post.corpo.centro === 32 && post.corpo.valor === "80,00" && post.corpo.descricao === "lanche do ensaio" && !("categoria" in post.corpo)
    && post.corpo.comprovante && post.corpo.comprovante.tipo === "image/png" && post.corpo.comprovante.nome === "nota-lanche.png" && post.corpo.comprovante.base64 === PNG,
    "geral: lançar a saída manda {centro, dia, valor, descricao, comprovante: {tipo, base64, nome}}, sem o tipo", post && { ...post.corpo, comprovante: post.corpo.comprovante && { ...post.corpo.comprovante, base64: "…" } });
  ok((await tabela(s.page)).endsWith("15/01 lanche do ensaio saída · com o comprovante · comprovante · estornar − 80,00 R$ 1.010,50"), "geral: a saída no livro, com o comprovante", (await tabela(s.page)).slice(-160));
  // o comprovante de uma linha
  n0 = pedidos(s.api, `${P}/comprovante-movimento`).length;
  await linkDaLinha(s.page, "aluguel do ônibus", "comprovante");
  const cp = await esperarPedido(s.api, `${P}/comprovante-movimento`, "GET", n0);
  ok(cp && /^\d+$/.test(cp.busca.id), "geral: \"comprovante\" pede o endereço do comprovante da linha", cp && cp.busca);
  // estornar: o cartão do motivo; sem o motivo, a recusa na tela; com o motivo, o estorno
  await linkDaLinha(s.page, "aluguel do ônibus", "estornar");
  ca = await cartao(s.page);
  ok(ca.startsWith("Estornar União de Mocidade aluguel do ônibus do congresso 12/01 · saída · com o comprovante − 4.000,00 Volta ao livro: + 4.000,00 O motivo*")
    && ca.includes("Estornar com o motivo Cancelar Nada se apaga: a linha fica, riscada, e o estorno entra hoje, com o motivo, na trilha."), "geral: estornar abre o cartão do motivo, com o que o estorno faz", ca);
  ok(await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .fila.sel")].length === 1), "geral: a linha que vai ser estornada fica marcada no livro");
  const quebrados = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .botoes button")]
    .filter((b) => { const r = document.createRange(); r.selectNodeContents(b); return r.getClientRects().length > 1 || r.getBoundingClientRect().height > 24; }).map((b) => b.textContent.trim()));
  ok(!quebrados.length, "geral: os botões do cartão do motivo cabem numa linha (\"Estornar com o motivo\" inteiro)", quebrados);
  await clicarTexto(s.page, "Estornar com o motivo");
  ok((await erroNaTela(s.page)) === "Diga o motivo do estorno." && !posts(s, "estornar").length, "geral: estornar sem o motivo: a recusa na tela e nada ao servidor");
  await s.page.type("#financeiroRaiz textarea", "O ônibus foi pago pela Missões.");
  n0 = pedidos(s.api, LIVRO).length;
  await clicarTexto(s.page, "Estornar com o motivo");
  const est = await esperarPedido(s.api, `${P}/estornar`, "POST", 0);
  await esperarPedido(s.api, LIVRO, "GET", n0);
  await calmo(s.page);
  ok(est && typeof est.corpo.movimento === "number" && est.corpo.motivo === "O ônibus foi pago pela Missões." && Object.keys(est.corpo).length === 2,
    "geral: estornar manda {movimento, motivo}", est && est.corpo);
  tb = await tabela(s.page);
  ok(tb.includes("12/01 aluguel do ônibus do congresso saída · com o comprovante · estornada · comprovante − 4.000,00") && tb.endsWith("15/01 Estorno O ônibus foi pago pela Missões. + 4.000,00 R$ 5.010,50")
    && (await cartao(s.page)).startsWith("Lançar uma"), "geral: depois do estorno, a linha riscada (sem estornar de novo), o estorno no fim e o cartão de lançar de volta", tb);
  // voltar ao painel
  n0 = pedidos(s.api, PAINEL).length;
  await clicarTexto(s.page, "Todos os departamentos");
  await esperarPedido(s.api, PAINEL, "GET", n0);
  await calmo(s.page);
  ok((await textoTela(s.page)).startsWith("Departamentos e secretarias sexta"), "geral: \"Todos os departamentos\" volta ao painel");
  await fechar(s, "departamentos geral (notebook)");

  // ================= as páginas do livro (46 linhas) =================
  s = await abrir("geral", "notebook", { ...agora, livroLongo: true });
  await irMenu(s);
  await abrirCentro(s, "União de Mocidade");
  t = await textoTela(s.page);
  ok(t.includes("41 a 43 de 43 linhas") && (await tabela(s.page)).split(" R$ ").length - 1 === 3, "livro longo: abre na última página (a de agora), com o rodapé", t.slice(-300));
  n0 = pedidos(s.api, LIVRO).length;
  await clicarTexto(s.page, "1");
  lv = await esperarPedido(s.api, LIVRO, "GET", n0);
  await calmo(s.page);
  ok(lv && lv.busca.pagina === "1" && (await textoTela(s.page)).includes("1 a 40 de 43 linhas") && (await tabela(s.page)).includes("01/01 Saldo de abertura"),
    "livro longo: a página 1 pede {centro, pagina: 1} e começa no saldo de abertura", lv && lv.busca);
  await fechar(s, "departamentos livro longo (notebook)");

  // ================= M5 e M3 do portão: mais de 20 entradas no mês ("Ver todas") e o centro fechado com saldo =================
  s = await abrir("geral", "notebook", { ...agora, muitas: true, fechado: true });
  await irMenu(s);
  const linhasDe = (rotulo) => s.page.evaluate((r) => document.querySelectorAll(`#financeiroRaiz section[aria-label="${r}"] li.mov`).length, rotulo);
  q = await quadro(s.page, "As entradas do mês");
  ok((await linhasDe("As entradas do mês")) === 20 && q.endsWith("As 20 mais novas de 30. Ver todas"), "M5: as 20 entradas mais novas e o aviso, com o \"Ver todas\"", q.slice(-120));
  ok(!(await quadro(s.page, "As saídas do mês")).includes("mais novas"), "M5: as saídas (3) sem o aviso");
  const n0p = pedidos(s.api, PAINEL).length;
  await clicarTexto(s.page, "Ver todas");
  const vt = await esperarPedido(s.api, PAINEL, "GET", n0p);
  await calmo(s.page);
  ok(vt && vt.busca.todas === "1" && (await linhasDe("As entradas do mês")) === 30 && !(await quadro(s.page, "As entradas do mês")).includes("mais novas"),
    "M5: \"Ver todas\" pede todas=1 e mostra as 30, sem o aviso", vt && vt.busca);
  q = await quadro(s.page, "Cada centro de custo");
  ok(q.includes("União de Homens UHADESPA · departamento · fechado − R$ 150,00") && (await textoTela(s.page)).includes("Nos departamentos e secretarias R$ 20.835,50"),
    "M3: o centro fechado com saldo fica na lista, marcado \"fechado\", e conta no total", q);
  await fechar(s, "departamentos muitas e fechado (notebook)");

  // ================= a Tesouraria Geral (celular) =================
  s = await abrir("geral", "celular", agora);
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.startsWith("Nos departamentos e secretarias R$ 20.410,50 Entrou em janeiro R$ 4.680,00 Saiu em janeiro R$ 5.820,00 Cada centro de custo União de Crianças UCADESPA · departamento R$ 530,00 União de Mocidade")
    && !t.includes("em janeiro R$ 940") && !t.includes("na conta geral, agora"), "celular: os números (sem a linha de baixo) e os centros (sem o \"+ entrou\"), como o desenho", t.slice(0, 300));
  // #163 (a regra dele de 11/12/2026: toda função do notebook vai ao celular): as entradas e as saídas do mês embaixo dos centros, e o aviso
  ok(t.includes("As entradas de janeiro Mensalidades União de Mocidade · 14/01 + 1.240,00") && t.includes("As saídas de janeiro sustento do missionário Missões · 13/01 − 1.500,00")
    && t.includes("O dinheiro está na conta geral.") && t.indexOf("Cada centro de custo") < t.indexOf("As entradas de janeiro"), "celular: as entradas e as saídas do mês, embaixo dos centros", t.slice(-1200));
  for (const w of [360, 390, 412]) { await s.page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true }); await calmo(s.page); await semCortes(ok, s.page, `celular ${w}: o painel dos departamentos`); }
  ok((await s.page.evaluate(() => getComputedStyle(document.querySelector("#financeiroRaiz .numeros")).gridTemplateColumns.split(" ").length)) === 2, "celular: os números em 2 colunas");
  ok((await s.page.evaluate(() => document.getElementById("tituloModulo")?.textContent)) === "Deptos. e secretarias", "celular: o título da barra do alto, abreviado como o menu");
  await abrirCentro(s, "União de Mocidade");
  t = await textoTela(s.page);
  const voltar = await s.page.evaluate(() => { const b = document.getElementById("btnVoltarCelular"); return b && !b.hidden; });
  ok(t.startsWith("O livro desde o primeiro lançamento É do departamento, na Geral R$ 940,50 a Geral não gasta Saldo de abertura 01/01 · lançado pela Tesouraria Geral 3.400,50 Oferta de culto 09/01 · culto de sábado · estornar + 300,00")
    && t.endsWith("Lançar uma entrada ou uma saída") && voltar, "celular: o livro (o dia na linha de baixo, sem a coluna do saldo) e o botão de lançar, com o voltar", t.slice(0, 300));
  await clicarTexto(s.page, "Lançar uma entrada ou uma saída");
  t = await textoTela(s.page);
  ok(t.startsWith("Lançar uma entrada: União de Mocidade É Uma entrada Uma saída") && !t.includes("O livro"), "celular: o botão abre o cartão de lançar, sozinho", t.slice(0, 200));
  await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(s.page);
  ok((await textoTela(s.page)).startsWith("O livro"), "celular: voltar mostra o livro de novo");
  await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click());
  await calmo(s.page);
  ok((await textoTela(s.page)).startsWith("Nos departamentos e secretarias"), "celular: voltar de novo mostra o painel");
  await fechar(s, "departamentos geral (celular)");

  // ================= o Conselho Fiscal só vê =================
  s = await abrir("conselho", "notebook", agora);
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Deptos. e secretarias"), "conselho: o item no menu");
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.startsWith("Departamentos e secretarias sexta, 15/01/2027") && t.includes("O dinheiro está na conta geral.") && !t.includes("Toque num centro para lançar"), "conselho: o painel, sem o convite de lançar", t.slice(0, 200));
  await abrirCentro(s, "Missões");
  t = await textoTela(s.page);
  ok(t.includes("Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral. O Conselho Fiscal confere.") && !(await cartao(s.page)) && !t.includes("estornar")
    && t.includes("comprovante"), "conselho: o livro sem o cartão de lançar e sem estornar (o comprovante, sim)", t.slice(0, 600));
  await fechar(s, "departamentos conselho (notebook)");
  // a tesoureira de uma congregação que também é do Conselho Fiscal: vê como o Conselho Fiscal
  s = await abrir("localConselho", "notebook", agora);
  await abrirGrupo(s.page);
  ok(await temItem(s.page, "Deptos. e secretarias"), "a tesoureira do Conselho Fiscal: o item no menu");
  await irMenu(s);
  await abrirCentro(s, "Missões");
  ok(!(await cartao(s.page)) && (await textoTela(s.page)).includes("O Conselho Fiscal confere."), "a tesoureira do Conselho Fiscal: só vê");
  await fechar(s, "departamentos local do Conselho Fiscal (notebook)");

  // ================= a área e a congregação não veem (a resposta 4 dele, 03/12) =================
  for (const nivel of ["area", "local"]) {
    s = await abrir(nivel, "notebook", agora);
    await abrirGrupo(s.page);
    ok(!(await temItem(s.page, "Deptos. e secretarias")) && !(await temItem(s.page, "Departamentos e secretarias")) && (await temItem(s.page, nivel === "area" ? "Saldo das congregações" : "Caixa da congregação")), `${nivel}: sem "Departamentos e secretarias" no menu`);
    // a tela pedida de fora (a casca abre o módulo numa rota): o servidor recusa (403) e a tela mostra a recusa, sem nenhum dado
    const n = pedidos(s.api, LIVRO).length;
    await s.page.evaluate(() => abrirFinanceiroSvelte({ tela: "departamentos", centro: 32 }));
    await calmo(s.page);
    await esperarPedido(s.api, LIVRO, "GET", n);
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(t.includes("O livro dos departamentos e das secretarias é da Tesouraria Geral e do Conselho Fiscal.") && !t.includes("R$") && !t.includes("União de Mocidade"),
      `${nivel}: pedida de fora, a tela mostra a recusa do servidor e nenhum dado`, t.slice(0, 300));
    await fechar(s, `departamentos ${nivel} (notebook)`);
  }

  // ---- o nome e a descrição com HTML (a tela escapa) ----
  s = await abrir("geral", "notebook", { ...agora, ataque: true });
  await irMenu(s);
  t = await textoTela(s.page);
  ok(t.includes('Ação <img src=x onerror="__xss(1)">') && t.includes('culto <img src=x onerror="__xss(1)">'), "geral: o nome e a descrição com HTML aparecem como texto");
  await fechar(s, "departamentos com HTML (notebook)");

  // ---- a falha do servidor ----
  s = await abrir("geral", "notebook", { ...agora, departamentosFalha: true });
  await irMenu(s);
  ok((await textoTela(s.page)).includes("Falha simulada."), "geral: a falha do servidor aparece na tela");
  await fechar(s, "departamentos com falha (notebook)");
  fs.rmSync(pasta, { recursive: true, force: true });
};
