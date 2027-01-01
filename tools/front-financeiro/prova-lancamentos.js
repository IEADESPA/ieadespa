// prova-lancamentos.js — a prova da tela "Lançar dízimos e ofertas" (incremento 3, r24-lancamento op. 1 sem "marcada em novembro"; a área é o
// r20LancArea; o seletor comum da r20) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=lancamentos), que passa as ferramentas.
// A API simulada é a de dados-lancamentos.js (a planilha e as recusas saem da regra de verdade do servidor).
"use strict";
const fs = require("fs");
const path = require("path");
const { semCortes } = require("./cortes.js");

/** a foto do construído (com FOTOS=<pasta>), para os pares do celular (#163) */
async function foto(page, nome) {
  if (!process.env.FOTOS) return;
  fs.mkdirSync(process.env.FOTOS, { recursive: true });
  await page.screenshot({ path: path.join(process.env.FOTOS, `${nome}.png`) });
}

module.exports = async function provarLancamentos(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar } = f;
  const P = "/api/financeiro/lancamentos";

  // ---- as ferramentas desta tela ----
  async function irLancamentos(s, caminho = P) {
    const antes = pedidos(s.api, caminho).length;
    const feito = await s.page.evaluate(() => {
      const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Lançamentos");
      if (!b) return false;
      b.click();
      return true;
    });
    await calmo(s.page);
    const pedido = await esperarPedido(s.api, caminho, "GET", antes);
    await calmo(s.page);
    return feito && !!pedido;
  }
  const focar = (page, folha) => page.evaluate((n) => { const e = document.querySelector(`#financeiroRaiz [data-quem="${n}"]`); if (!e) return false; e.focus(); return true; }, folha);
  const foco = (page) => page.evaluate(() => { const e = document.activeElement; return e ? { tag: e.tagName, quem: e.getAttribute("data-quem"), rotulo: e.getAttribute("aria-label"), valor: e.value ?? null } : null; });
  const linha = (page, folha) => page.evaluate((n) => {
    const l = document.querySelector(`#financeiroRaiz [data-folha="${n}"]`);
    if (!l) return null;
    const q = l.querySelector("input[data-quem]"), sel = l.querySelectorAll("select"), v = l.querySelector("input.valor");
    return { classe: l.className, quem: q ? q.value : null, tipo: sel[0] ? sel[0].value : null, forma: sel[1] ? sel[1].value : null, valor: v ? v.value : null, texto: l.innerText.replace(/\s+/g, " ").trim() };
  }, folha);
  const clicarLida = async (page, folha) => {
    await page.evaluate((n) => { const b = document.querySelector(`#financeiroRaiz button[data-folha="${n}"]`); if (b) b.click(); }, folha);
    await calmo(page);
    await espera(150);
  };
  const tecla = async (page, k, vezes = 1) => { for (let i = 0; i < vezes; i++) await page.keyboard.press(k); };
  const escrever = (page, t) => page.keyboard.type(t, { delay: 8 });
  const listaAberta = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz [role=listbox][aria-label='Achados no cadastro'] [role=option]")].map((o) => o.innerText.replace(/\s+/g, " ").trim()));
  const esperarLista = async (page, ms = 2000) => { const fim = Date.now() + ms; while (Date.now() < fim) { const l = await listaAberta(page); if (l.length) return l; await espera(40); } return []; };
  const totais = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .totais .tot")].map((t) => t.innerText.replace(/\s+/g, " ").trim()));
  /** digita uma folha inteira pelo teclado, a partir do "Quem deu" com o foco: quem (com a escolha na lista), Tab, tipo, Tab, forma, Tab, valor */
  async function folhaPeloTeclado(page, { quem, escolhe, tipo, forma, valor }) {
    await escrever(page, quem);
    if (escolhe) { await esperarLista(page); await tecla(page, "Enter"); }
    await tecla(page, "Tab"); await escrever(page, tipo);
    await tecla(page, "Tab"); await escrever(page, forma);
    await tecla(page, "Tab"); await escrever(page, valor);
  }

  // ================= a congregação, notebook: a planilha =================
  let s = await abrir("local", "notebook");
  let { page, api } = s;
  ok(await irLancamentos(s), "local: o item \"Lançamentos\" do menu abre a tela");
  let t = await textoTela(page);
  ok(t.includes("Lançar dízimos e ofertas") && t.includes("quarta, 02/12/2026 · Vila Nova · a hora entra sozinha ao salvar"), "local: o título e o subtítulo do desenho", t.slice(0, 160));
  ok(t.includes("A sua congregação Vila Nova"), "local: o cadeado \"A sua congregação\"");
  ok(t.includes("Bloco 70.151 a 70.200") && t.includes("novembro: 1ª a 10ª, 13ª e 14ª") && t.includes("mês posterior: 11ª e 12ª") && t.includes("dezembro: da 15ª") && t.includes("a próxima: 70.171"),
    "local: a tira do bloco com a legenda do servidor");
  ok(t.includes("Dezembro começa na 70.161, a 1ª folha marcada “mês posterior” em novembro. A 70.161 e a 70.162: nome e valor obrigatórios*"), "local: a faixa do começo do mês");
  ok(!/marcada em novembro/i.test(t), "local: sem \"marcada em novembro\" (a resposta 5)");
  ok(t.includes("referente ao mês anterior") && t.includes("veio sozinha · nada a digitar · somou em novembro") && t.includes("relatório de novembro"), "local: a 70.163 e a 70.164 com a tarja");
  ok(t.includes("Arrancada") && t.includes("motivo: rasgou ao preencher"), "local: a 70.168 arrancada, com o motivo");
  ok(t.includes("Paulo Henrique Dias") && t.includes("nome digitado") && t.includes("Oferta de culto (sem nome)") && t.includes("+ 30,00"), "local: o nome digitado, a oferta sem nome e a voluntária junto");
  const vazia = await page.evaluate(() => { const e = document.querySelector('#financeiroRaiz [data-quem="70171"]'); return e ? e.placeholder : null; });
  ok(vazia === "a próxima folha (Enter)", "local: a última linha é \"a próxima folha (Enter)\"", vazia);
  let tot = await totais(page);
  ok(tot[0] === "Dízimos R$ 1.204,00 com a 70.161 e a 70.162" && tot[4] === "Pré-repasse de dezembro R$ 1.770,50 com R$ 280,00 adiantados", "local: os totais do servidor antes de digitar", tot);

  // a 70.161 (veio marcada): quem, Tab, D, Tab, E, Tab, 250,00 — e os totais contam o que está digitado (o desenho)
  ok(await focar(page, 70161), "local: o \"Quem deu\" da 70.161 recebe o foco");
  await folhaPeloTeclado(page, { quem: "Carl", escolhe: true, tipo: "d", forma: "e", valor: "250,00" });
  let l161 = await linha(page, 70161);
  ok(l161 && l161.quem === "Carlos Eduardo Souza" && l161.tipo === "DIZIMO" && l161.forma === "ESPECIE" && l161.valor === "250,00",
    "local: a 70.161 pelo teclado (Carlos do cadastro, Dízimo, Espécie, 250,00)", l161);
  // o desenho (r24, as medidas): a linha lançada com 28 px (27 + o fio), a ativa com 41, a próxima com 30; na ativa, "Quem deu" é a caixa com o
  // ícone e sem o número; a próxima sem o traço na voluntária; o subtítulo inteiro em 13,5; a planilha cabe na tela com os totais
  const med = await page.evaluate(() => {
    const alt = (s) => { const e = document.querySelector(`#financeiroRaiz ${s}`); return e ? Math.round(e.getBoundingClientRect().height) : null; };
    const ativa = document.querySelector('#financeiroRaiz [data-folha="70161"]');
    const caixa = ativa && ativa.querySelector(".caixa");
    const svg = caixa && caixa.querySelector("svg");
    const num = ativa && ativa.querySelector(".num");
    const vol = document.querySelector('#financeiroRaiz [data-folha="70171"] input.vol');
    const tot = document.querySelector("#financeiroRaiz .totais");
    const sub = document.querySelector("#financeiroRaiz .cab-pag .textos p");
    return { lancada: alt('[data-folha="70165"]'), ativa: alt('[data-folha="70161"]'), proxima: alt('[data-folha="70171"]'),
      borda: caixa ? getComputedStyle(caixa).borderTopColor : null, icone: !!svg && getComputedStyle(svg).display !== "none", numero: !!num && num.offsetParent !== null,
      traco: vol ? vol.placeholder : null, fim: tot ? Math.round(tot.getBoundingClientRect().bottom) : null, altura: innerHeight,
      subInteiro: sub ? sub.scrollWidth <= sub.clientWidth : null, subLetra: sub ? getComputedStyle(sub).fontSize : null };
  });
  ok(med.lancada === 28 && med.ativa === 41 && med.proxima === 30, "local: as alturas do desenho (a lançada 28, a ativa 41, a próxima 30)", med);
  ok(med.borda && med.borda !== "rgba(0, 0, 0, 0)" && med.icone && !med.numero, "local: na linha ativa, \"Quem deu\" é a caixa com o ícone, sem o número (o desenho)", med);
  ok(med.traco === "", "local: a próxima folha sem o traço na voluntária", med.traco);
  ok(med.fim !== null && med.fim <= med.altura, "local: a planilha cabe na tela com os totais (sem rolagem, o desenho)", med);
  ok(med.subInteiro === true && med.subLetra === "13.5px", "local: o subtítulo inteiro, na letra do desenho (13,5)", med);
  tot = await totais(page);
  ok(JSON.stringify(tot) === JSON.stringify(["Dízimos R$ 1.454,00 com a 70.161 e a 70.162", "Oferta de culto R$ 486,50 só quando há", "Oferta voluntária R$ 80,00 1 junto do dízimo, 1 sozinha",
    "Dezembro até aqui R$ 2.020,50 Pix 1.040,00 · espécie 980,50", "Pré-repasse de dezembro R$ 2.020,50 com R$ 530,00 adiantados"]), "local: os totais do desenho com a 70.161 digitada", tot);

  // a lista velha não escolhe: "Mar" abre a lista; "Marta" + Enter na hora espera a procura nova e abre a lista dela
  await tecla(page, "Enter");
  let fo = await foco(page);
  ok(fo && fo.quem === "70171", "local: Enter vai para a 70.171 (a próxima folha)", fo);
  ok(((await linha(page, 70161)) || { texto: "" }).texto.includes("nº 700.087"), "local: fora da linha ativa, o número do membro volta ao lado do nome");
  await escrever(page, "Mar");
  let achados = await esperarLista(page);
  ok(achados.length === 4 && achados[0].startsWith("Maria Oliveira") && achados[3].startsWith("Lídia Martins"), "local: \"Mar\" acha 4 no cadastro (a Igreja inteira; primeiro quem começa por \"Mar\")", achados);
  ok(achados.some((a) => a.includes("Marta Oliveira Lima") && a.includes("Bela Vista")), "local: a procura mostra a congregação de cada um", achados);
  await escrever(page, "ta");
  await tecla(page, "Enter");
  let l171 = await linha(page, 70171);
  ok(l171 && l171.quem === "Marta" && !l171.texto.includes("Maria Oliveira"), "local: o Enter antes da procura nova não escolhe da lista velha", l171);
  achados = await esperarLista(page);
  ok(achados.length === 1 && achados[0].startsWith("Marta Oliveira Lima"), "local: a procura nova volta e abre a lista dela", achados);
  await tecla(page, "Enter");
  l171 = await linha(page, 70171);
  ok(l171 && l171.quem === "Marta Oliveira Lima", "local: Enter escolhe a Marta", l171);
  await tecla(page, "Tab"); await escrever(page, "d"); await tecla(page, "Tab"); await escrever(page, "p"); await tecla(page, "Tab"); await escrever(page, "100,00");

  // 20 lançamentos seguidos só com o teclado (a prova do plano da fase 10): da 70.172 à 70.190, mais a 70.171 acima
  const NOMES = [["Maria", true], ["Fulano de Teste", false], ["Débora", true], ["Ciclano de Teste", false], ["Lídia", true]];
  for (let i = 0; i < 19; i++) {
    await tecla(page, "Enter");
    const [quem, escolhe] = NOMES[i % NOMES.length];
    const tipo = i % 4 === 3 ? "v" : "d", forma = i % 2 ? "p" : "e";
    await folhaPeloTeclado(page, { quem, escolhe, tipo, forma, valor: `${10 + i},50` });
  }
  const l190 = await linha(page, 70190);
  ok(l190 && l190.valor === "28,50" && l190.tipo === "DIZIMO", "local: a 70.190 (a 20ª nova) digitada pelo teclado", l190);
  const s0 = pedidos(api, `${P}/salvar`, "POST").length;
  await page.keyboard.down("Control"); await tecla(page, "s"); await page.keyboard.up("Control");
  const sv = await esperarPedido(api, `${P}/salvar`, "POST", s0);
  const lin = sv ? sv.corpo.linhas : [];
  ok(sv && sv.corpo.congregacaoId === 2 && sv.corpo.dia === "2026-12-02" && lin.length === 21, "local: Ctrl + S manda as 21 folhas de uma vez, com o dia", sv && { n: lin.length, dia: sv.corpo.dia });
  ok(lin[0] && JSON.stringify(lin[0]) === JSON.stringify({ folha: 70161, tipo: "DIZIMO", forma: "ESPECIE", valor: "250,00", pessoa: { membroId: 700087 } }),
    "local: a 70.161 (veio marcada) vai sem o \"Referente a\"", lin[0]);
  ok(lin[3] && lin[3].folha === 70173 && lin[3].referente === "ESTE_MES" && lin[3].pessoa && lin[3].pessoa.nome === "Fulano de Teste", "local: o nome digitado vai como nome", lin[3]);
  ok(lin.every((x) => x.tipo !== "DIZIMO" || !("voluntaria" in x)) && lin.filter((x) => x.tipo === "OFERTA_VOLUNTARIA").length === 4, "local: as ofertas voluntárias sozinhas", lin.map((x) => x.tipo));
  await calmo(page);
  t = await textoTela(page);
  const salva161 = await linha(page, 70161);
  ok(t.includes("a próxima: 70.191") && salva161 && salva161.quem === null && salva161.texto.includes("Carlos Eduardo Souza"), "local: depois de salvar, a planilha volta do servidor (a próxima é a 70.191)", t.slice(0, 120));

  // a recusa do servidor marca a linha: um dízimo sem quem deu
  ok(await focar(page, 70191), "local: o foco na 70.191");
  await tecla(page, "Tab"); await escrever(page, "d"); await tecla(page, "Tab"); await escrever(page, "e"); await tecla(page, "Tab"); await escrever(page, "40,00");
  const s1 = pedidos(api, `${P}/salvar`, "POST").length;
  await clicar(page, "Salvar (Ctrl + S)");
  await esperarPedido(api, `${P}/salvar`, "POST", s1);
  await calmo(page);
  const l191 = await linha(page, 70191);
  t = await textoTela(page);
  ok(l191 && /\berro\b/.test(l191.classe) && t.includes("Folha 70.191: o dízimo precisa de quem deu (do cadastro ou o nome digitado)."), "local: a recusa aparece e a linha recusada fica marcada", { l191, t: t.slice(0, 300) });

  // a folha que não foi usada se marca na própria planilha (a decisão 4 corrigida): Tipo "Arrancada" pede o motivo
  await page.evaluate(() => { const s = document.querySelector('#financeiroRaiz [data-folha="70191"] select'); s.value = "arrancada"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await calmo(page);
  ok(await focar(page, 70191), "local: o motivo da marcada recebe o foco");
  await escrever(page, "rasgou");
  const s2 = pedidos(api, `${P}/salvar`, "POST").length;
  await clicar(page, "Salvar (Ctrl + S)");
  const sm = await esperarPedido(api, `${P}/salvar`, "POST", s2);
  ok(sm && JSON.stringify(sm.corpo.linhas) === JSON.stringify([{ folha: 70191, excecao: { oQueAconteceu: "arrancada", observacao: "rasgou" } }]), "local: a marca vai só com o motivo", sm && sm.corpo.linhas);
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("a próxima: 70.192") && t.includes("motivo: rasgou"), "local: a 70.191 volta marcada, com o motivo", t.slice(0, 200));

  // a folha lançada clicada: o histórico e o Corrigir com o motivo
  await clicarLida(page, 70165);
  t = await textoTela(page);
  ok(t.includes("A folha que você clicou") && t.includes("O histórico da linha") && t.includes("Rute Santos lançou no dia 01/12/2026"), "local: a lançada clicada mostra o histórico", t.slice(-600));
  await clicar(page, "Corrigir");
  await page.evaluate(() => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith("Valor")).querySelector("input"); i.value = "350,00"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await clicar(page, "Salvar a correção");
  t = await textoTela(page);
  ok(t.includes("Escreva o motivo da correção."), "local: sem o motivo, a correção não sai");
  await page.evaluate(() => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith("Motivo da correção")).querySelector("input"); i.value = "digitei errado"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  const c0 = pedidos(api, `${P}/corrigir`, "POST").length;
  await clicar(page, "Salvar a correção");
  const cr = await esperarPedido(api, `${P}/corrigir`, "POST", c0);
  ok(cr && cr.corpo.folha === 70165 && cr.corpo.valor === "350,00" && cr.corpo.motivo === "digitei errado" && cr.corpo.voluntaria === "30,00" && cr.corpo.pessoa.membroId === 700128,
    "local: o Corrigir manda os campos e o motivo", cr && cr.corpo);
  await calmo(page);
  await espera(200);
  t = await textoTela(page);
  ok(t.includes("corrigiu valor 320,00 → 350,00: “digitei errado”"), "local: o histórico guarda o antes, o depois e o motivo", t.slice(-400));

  // a marcada clicada: o cadeado (só a Tesouraria Geral desfaz)
  await clicarLida(page, 70168);
  t = await textoTela(page);
  ok(t.includes("Marcou errado? Só a Tesouraria Geral desfaz, com o motivo. Fale com ela."), "local: a marcada clicada mostra o cadeado", t.slice(-300));

  // trocar de mês com folha digitada pede para salvar ou descartar
  ok(await focar(page, 70192), "local: o foco na 70.192");
  await escrever(page, "Fulano");
  await page.evaluate(() => { const i = document.querySelector("#financeiroRaiz .tira input[type=date]"); i.value = "2026-11-30"; i.dispatchEvent(new Event("change", { bubbles: true })); });
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("Há 1 folha digitada e não salva.") && t.includes("Descartar e trocar"), "local: trocar de mês com folha digitada pergunta antes");
  const g0 = pedidos(api, P).length;
  await clicar(page, "Continuar aqui");
  ok(pedidos(api, P).length === g0 && (await linha(page, 70192)).quem === "Fulano", "local: \"Continuar aqui\" não troca e não perde nada");
  await fechar(s, "lançamentos, a congregação (notebook)");

  // ================= a linha de lançar (notebook) =================
  s = await abrir("local", "notebook");
  ({ page, api } = s);
  await irLancamentos(s);
  await clicar(page, "Linha de lançar");
  t = await textoTela(page);
  ok(t.includes("Folha (sozinha) 70.161") && t.includes("1. Valor*") && t.includes("2. Tipo") && t.includes("3. Forma") && t.includes("4. Quem deu* · procura no cadastro")
    && t.includes("5. + Voluntária · se houver") && t.includes("6. Referente a dezembro") && t.includes("Lançar (Enter)"), "linha: os 6 passos do desenho, o 6º travado em dezembro", t.slice(0, 500));
  ok(!/marcada em novembro/i.test(t) && t.includes("Dezembro, a partir da 70.161") && t.includes("a sequência contínua do bloco 70.151 a 70.200"), "linha: sem \"marcada em novembro\"; a sequência do mês");
  fo = await foco(page);
  ok(fo && fo.rotulo === "Valor", "linha: o valor recebe o foco", fo);
  await escrever(page, "250,00"); await escrever(page, "d"); await escrever(page, "e");
  await page.evaluate(() => document.querySelector('#financeiroRaiz [data-quem="70161"]').focus());
  await escrever(page, "Carlos");
  await esperarLista(page);
  await tecla(page, "Enter");
  // o desenho (as medidas): Tipo e Forma numa linha só; "R$ 250,00" junto; o número logo depois do nome; a sequência com 26 px por folha (25 + o
  // fio) e sem folga entre elas; "320,00 + 30,00"; a página cabe na tela
  const ml = await page.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(`#financeiroRaiz ${s}`)];
    const tops = q(".comp .op").map((b) => Math.round(b.getBoundingClientRect().top));
    const rs = q(".comp .caixa-valor .rs")[0], v = q(".comp input.valor:not(.vol)")[0];
    const caixa = q(".comp .quem .caixa")[0], num = q(".comp .quem .num")[0];
    const itens = q(".seq .grade.item").slice(0, 2).map((e) => e.getBoundingClientRect().top);
    const notas = q(".nota-tot, .avisos-nota, [data-aviso=nota]");
    const ult = [...document.querySelectorAll("#financeiroRaiz .lancamentos > *")].pop();
    return { tops: [...new Set(tops)], junto: rs && v ? Math.round(v.getBoundingClientRect().left - rs.getBoundingClientRect().right + parseFloat(getComputedStyle(v).paddingLeft)) : null,
      numDepois: caixa && num ? Math.round(num.getBoundingClientRect().left - caixa.getBoundingClientRect().left) : null,
      passo: itens.length === 2 ? Math.round(itens[1] - itens[0]) : null, fim: ult ? Math.round(ult.getBoundingClientRect().bottom) : null, altura: innerHeight, n: notas.length };
  });
  ok(ml.tops.length === 1, "linha: Tipo e Forma numa linha só (o desenho)", ml.tops);
  ok(ml.junto !== null && ml.junto <= 8, "linha: \"R$ 250,00\" junto, como o desenho", ml.junto);
  ok(ml.numDepois !== null && ml.numDepois <= 260, "linha: o número do membro logo depois do nome", ml.numDepois);
  ok(ml.passo === 26, "linha: a sequência com 26 px por folha, sem folga entre elas", ml.passo);
  ok(ml.fim !== null && ml.fim <= ml.altura, "linha: a página cabe na tela (sem rolagem, o desenho)", ml);
  ok((await textoTela(page)).includes("320,00 + 30,00"), "linha: a voluntária junto com o espaço (\"320,00 + 30,00\")");
  const s3 = pedidos(api, `${P}/salvar`, "POST").length;
  await tecla(page, "Enter");
  const sl = await esperarPedido(api, `${P}/salvar`, "POST", s3);
  ok(sl && JSON.stringify(sl.corpo.linhas) === JSON.stringify([{ folha: 70161, tipo: "DIZIMO", forma: "ESPECIE", valor: "250,00", pessoa: { membroId: 700087 } }]),
    "linha: valor, D, E, quem (Enter escolhe) e Enter lança a folha", sl && sl.corpo.linhas);
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("Folha (sozinha) 70.171") && t.includes("Este mês") && t.includes("Mês posterior"), "linha: depois, a 70.171 com \"Este mês\" e \"Mês posterior\"", t.slice(0, 300));
  await fechar(s, "lançamentos, a linha de lançar");

  // ================= a Tesouraria Geral: escolhe a congregação =================
  s = await abrir("geral", "notebook");
  ({ page, api } = s);
  await irLancamentos(s);
  t = await textoTela(page);
  ok(t.includes("Escolha a congregação") && t.includes("Lançando por"), "geral: sem congregação, pede para escolher", t.slice(0, 200));
  await page.evaluate(() => document.querySelector("#financeiroRaiz button.troca").click());
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("procura nas áreas e nas 9 congregações") && t.includes("Área 2"), "geral: o seletor da r20 abre", t.slice(0, 400));
  // o painel do desenho: por cima da tela inteira, à direita (28 px) e a 118 px do alto, mesmo com o botão longe da borda; nada cortado
  const pn = await page.evaluate(() => {
    const p = document.querySelector("#financeiroRaiz .painel");
    if (!p) return null;
    const r = p.getBoundingClientRect();
    const dentro = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && p.contains(e); };
    return { esq: Math.round(r.left), dir: Math.round(innerWidth - r.right), topo: Math.round(r.top), cantoEsq: dentro(r.left + 12, r.top + 12), cantoDir: dentro(r.right - 12, r.bottom - 12) };
  });
  ok(pn && pn.dir === 28 && pn.topo === 118 && pn.esq >= 280 && pn.cantoEsq && pn.cantoDir, "geral: o painel do seletor à direita e a 118 px do alto, inteiro na tela (o desenho)", pn);
  const g1 = pedidos(api, P).length;
  await page.keyboard.type("Vila");
  await calmo(page);
  ok((await textoTela(page)).includes("Vila Nova · Área 2"), "geral: a procura mostra a área de cada uma, com o espaço (\"Vila Nova · Área 2\")");
  await tecla(page, "Enter");
  const gp = await esperarPedido(api, P, "GET", g1);
  ok(gp && gp.busca.congregacaoId === "2", "geral: procurar \"Vila\" e Enter abre a planilha de Vila Nova", gp && gp.busca);
  await calmo(page);
  t = await textoTela(page);
  ok(t.includes("quarta, 02/12/2026 · Vila Nova · fica registrado que a Geral lançou") && t.includes("Lançando por Vila Nova"), "geral: lançando por Vila Nova", t.slice(0, 200));
  await page.evaluate(() => document.querySelector("#financeiroRaiz button.troca").click());
  await calmo(page);
  const primeira = await page.evaluate(() => { const c = document.querySelector("#financeiroRaiz .painel button.cong"); return c ? c.innerText.replace(/\s+/g, " ").trim() : null; });
  ok(primeira && primeira.startsWith("Vila Nova") && primeira.includes("agora"), "geral: no seletor, a congregação de agora vem primeiro (o desenho)", primeira);
  await tecla(page, "Escape");
  await calmo(page);
  await fechar(s, "lançamentos, a Tesouraria Geral");

  // ================= a área acompanha =================
  s = await abrir("area", "notebook");
  ({ page, api } = s);
  ok(await irLancamentos(s, `${P}/area`), "área: o item \"Lançamentos\" abre a área (sem pedir a planilha)");
  ok(!pedidos(api, P).length, "área: sem congregação escolhida, nenhuma planilha é pedida", pedidos(api, P).length);
  t = await textoTela(page);
  ok(t.includes("Lançamentos da área") && t.includes("Área 2 · 7 congregações · novembro de 2026") && t.includes("Quem lança é cada congregação"), "área: o título, o subtítulo e a nota", t.slice(0, 300));
  ok(t.includes("Só o que eu preciso resolver (2)") && t.includes("Monte Sião") && !t.includes("Cidade Jardim"), "área: só o que precisa (2)", t.slice(0, 600));
  await clicar(page, "Tudo da área (7)");
  t = await textoTela(page);
  ok(t.includes("Cidade Jardim") && t.includes("qui 19/11, 16h40") && t.includes("R$ 8.120,00") && t.includes("69.401 a 69.450 · na 69.446") && t.includes("tudo certo"), "área: tudo da área, com o último lançamento e a folha agora", t.slice(0, 900));
  ok(t.includes("7 de 7") && t.includes("R$ 26.440,50") && t.includes("precisam de você"), "área: os números da área");
  // M1 (o portão de 03/12): a coluna "Entrega", o jeito do repasse (o r24); a "obra liberada" ainda não existe no sistema: "—"
  const entregas = await page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button.fila")].map((b) => {
    const x = b.querySelector(".entrega, .sem-entrega"); return `${b.querySelector(".nome").textContent}=${x ? x.textContent.trim() : "?"}${x && x.classList.contains("mensal") ? " (azul)" : ""}`; }));
  ok(entregas.join(" | ") === "Vila Nova=Parcial | Cidade Jardim=Parcial | Monte Sião=— | Bela Vista=Parcial | Jardim das Oliveiras=Parcial | Nova Esperança=Mensal · 30/11 (azul) | Betel=Parcial",
    "área: a coluna Entrega como no desenho (Parcial; Mensal · 30/11 em azul)", entregas);
  const a0 = pedidos(api, P).length;
  await page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button.fila")].find((b) => b.textContent.includes("Vila Nova")).click());
  const ap = await esperarPedido(api, P, "GET", a0);
  await calmo(page);
  t = await textoTela(page);
  ok(ap && ap.busca.congregacaoId === "2" && t.includes("Lançamentos de Vila Nova") && t.includes("a área acompanha") && !t.includes("Salvar (Ctrl + S)"), "área: Ver abre a planilha só para consultar", t.slice(0, 200));
  const inputs = await page.evaluate(() => document.querySelectorAll("#financeiroRaiz .planilha input, #financeiroRaiz .planilha select").length);
  ok(inputs === 0, "área: a planilha da congregação sem campo para digitar", inputs);
  await fechar(s, "lançamentos, a área");

  // ================= o celular =================
  s = await abrir("local", "celular");
  ({ page, api } = s);
  await irLancamentos(s);
  t = await textoTela(page);
  ok(t.includes("Folha 70.161") && t.includes("Valor*") && t.includes("Quem deu*") && t.includes("Lançar a 70.161") && !/marcada em novembro/i.test(t), "celular: o cartão da 70.161", t.slice(0, 300));
  ok(t.includes("70.162 · Lídia Martins") && t.includes("veio sozinha · nada a digitar · somou em novembro") && t.includes("Depois, as de dezembro. Na próxima folha nova, Referente a:"), "celular: a lista e o recado do fim", t.slice(0, 700));
  const titulo = await page.evaluate(() => (document.getElementById("tituloModulo") || {}).textContent || "");
  ok(titulo === "Lançar", "celular: \"Lançar\" na barra do alto (o desenho)", titulo);
  // o desenho: com a folha que veio marcada no cartão, a lista mostra só as que vieram de novembro (a 70.162, a 70.163 e a 70.164) e depois o
  // recado "Depois, as de dezembro"; o "Quem deu" escolhido em duas linhas, com o número, o tipo e a forma
  // (a 1ª lista: as de dezembro vêm numa 2ª, depois do recado, desde a #163)
  const itensCel = await page.evaluate(() => { const l = document.querySelector("#financeiroRaiz .lista-cel"); return l ? [...l.querySelectorAll(".item-cel")].map((e) => e.innerText.replace(/\s+/g, " ").trim()) : []; });
  ok(itensCel.length === 3 && itensCel[0].startsWith("70.162") && itensCel[2].startsWith("70.164"), "celular: a lista só com as que vieram de novembro (o desenho)", itensCel);
  await clicar(page, "Dízimo");
  await clicar(page, "Espécie");
  await page.evaluate(() => document.querySelector('#financeiroRaiz [data-quem="70161"]').focus());
  await escrever(page, "Carl");
  await esperarLista(page);
  await tecla(page, "Enter");
  await page.evaluate(() => { const v = document.querySelector("#financeiroRaiz .cartao input.valor"); if (v) v.focus(); });
  await calmo(page);
  const quemCel = await page.evaluate(() => { const c = document.querySelector("#financeiroRaiz .cartao .quem"); return c ? c.innerText.replace(/\s+/g, " ").trim() : null; });
  ok(quemCel === "Carlos Eduardo Souza nº 700.087 · Dízimo · Espécie" || (quemCel || "").endsWith("nº 700.087 · Dízimo · Espécie"), "celular: quem deu em duas linhas, com o número, o tipo e a forma (o desenho)", quemCel);
  await fechar(s, "lançamentos, o celular");

  // ================= #163 (a regra dele de 11/12/2026: toda função do notebook vai ao celular), a 360, 390 e 412 px =================
  // a tira do bloco com o "Dia do lançamento", as de dezembro depois do recado (a folha clicada: o histórico e o Corrigir; a marcada com o
  // cadeado), a nota inteira e os totais; nada cortado
  for (const w of [360, 390, 412]) {
    s = await abrir("local", "celular");
    ({ page, api } = s);
    await page.setViewport({ width: w, height: 796, isMobile: true, hasTouch: true });
    await irLancamentos(s);
    t = await textoTela(page);
    ok(t.includes("Bloco 70.151 a 70.200") && t.includes("a próxima: 70.171") && t.includes("Dia do lançamento quarta, 02/12/2026 hoje"),
      `celular ${w}: a tira do bloco com o dia do lançamento`, t.slice(0, 500));
    ok(t.includes("A 70.161 e a 70.162 entraram em novembro e somam aqui, em dezembro, para todos os fins: no total, no pré-repasse, no 60/40 e no relatório de dezembro."),
      `celular ${w}: a nota inteira`, t.slice(-900));
    tot = await totais(page);
    ok(tot[0] === "Dízimos R$ 1.204,00 com a 70.161 e a 70.162" && tot[4] === "Pré-repasse de dezembro R$ 1.770,50 com R$ 280,00 adiantados", `celular ${w}: os totais do mês`, tot);
    const depois = await page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .lista-cel")].map((l) => l.querySelectorAll(".item-cel").length));
    ok(depois.length === 2 && depois[0] === 3 && depois[1] > 3, `celular ${w}: as de novembro no alto e as de dezembro depois do recado`, depois);
    await semCortes(ok, page, `celular ${w}: os lançamentos`);
    if (w === 360) await foto(page, "construido-163-lancamentos-360");
    if (w === 390) {
      await clicarLida(page, 70165);
      t = await textoTela(page);
      ok(t.includes("Folha 70.165") && t.includes("O histórico da linha") && t.includes("Rute Santos lançou no dia 01/12/2026"), "celular: a lançada clicada mostra o histórico", t.slice(-900));
      await semCortes(ok, page, "celular: a folha clicada");
      await page.evaluate(() => document.querySelector("#financeiroRaiz .aberta")?.scrollIntoView({ block: "start" }));
      await foto(page, "construido-163-lancamentos-folha-390");
      await clicar(page, "Corrigir");
      await page.evaluate(() => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith("Valor")).querySelector("input"); i.value = "350,00"; i.dispatchEvent(new Event("input", { bubbles: true })); });
      await page.evaluate(() => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith("Motivo da correção")).querySelector("input"); i.value = "digitei errado"; i.dispatchEvent(new Event("input", { bubbles: true })); });
      const c1 = pedidos(api, `${P}/corrigir`, "POST").length;
      await clicar(page, "Salvar a correção");
      const cr1 = await esperarPedido(api, `${P}/corrigir`, "POST", c1);
      ok(cr1 && cr1.corpo.folha === 70165 && cr1.corpo.valor === "350,00" && cr1.corpo.motivo === "digitei errado", "celular: o Corrigir manda os campos e o motivo", cr1 && cr1.corpo);
      await calmo(page);
      await clicarLida(page, 70168);
      t = await textoTela(page);
      ok(t.includes("Marcou errado? Só a Tesouraria Geral desfaz, com o motivo. Fale com ela."), "celular: a marcada clicada mostra o cadeado", t.slice(-600));
      // o dia do lançamento no mês anterior abre a planilha dele
      const g1 = pedidos(api, P).length;
      await page.evaluate(() => { const i = document.querySelector("#financeiroRaiz .tira input[type=date]"); i.value = "2026-11-30"; i.dispatchEvent(new Event("change", { bubbles: true })); });
      const nov = await esperarPedido(api, P, "GET", g1);
      ok(nov && nov.busca.mes === "2026-11", "celular: o dia em novembro pede a planilha de novembro", nov && nov.busca);
    }
    await fechar(s, `lançamentos, o celular completo (${w})`);
  }

  // ================= #159: dezembro reaberto pelo Conselho Fiscal (o relatório já mandado): só a Geral corrige a folha dele =================
  const temCorrigir = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button")].some((b) => b.textContent.trim() === "Corrigir" && b.offsetParent !== null));
  async function geralEmVilaNova(s) {
    await irLancamentos(s);
    await s.page.evaluate(() => document.querySelector("#financeiroRaiz button.troca").click());
    await calmo(s.page);
    const g = pedidos(s.api, P).length;
    await s.page.keyboard.type("Vila");
    await calmo(s.page);
    await tecla(s.page, "Enter");
    const gp = await esperarPedido(s.api, P, "GET", g);
    await calmo(s.page);
    return gp;
  }
  s = await abrir("geral", "notebook", { reaberto: true });
  ({ page, api } = s);
  let gpr = await geralEmVilaNova(s);
  t = await textoTela(page);
  ok(gpr && gpr.busca.congregacaoId === "2" && t.includes("dezembro de 2026 · Vila Nova · só consulta"), "reaberto geral: dezembro de Vila Nova não se lança mais (só consulta)", t.slice(0, 200));
  await clicarLida(page, 70165);
  t = await textoTela(page);
  ok(t.includes("O histórico da linha") && await temCorrigir(page), "reaberto geral: a folha do mês reaberto tem o Corrigir (só a Geral)", t.slice(-400));
  await clicar(page, "Corrigir");
  await page.evaluate(() => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith("Valor")).querySelector("input"); i.value = "260,00"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.evaluate(() => { const i = [...document.querySelectorAll("#financeiroRaiz label")].find((l) => l.textContent.trim().startsWith("Motivo da correção")).querySelector("input"); i.value = "o recibo diz 260,00"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  const c2 = pedidos(api, `${P}/corrigir`, "POST").length;
  await clicar(page, "Salvar a correção");
  const cr2 = await esperarPedido(api, `${P}/corrigir`, "POST", c2);
  ok(cr2 && cr2.corpo.folha === 70165 && cr2.corpo.valor === "260,00" && cr2.corpo.motivo === "o recibo diz 260,00", "reaberto geral: o Corrigir manda os campos e o motivo", cr2 && cr2.corpo);
  await calmo(page); await espera(200);
  ok((await textoTela(page)).includes("corrigiu valor 320,00 → 260,00: “o recibo diz 260,00”"), "reaberto geral: o histórico guarda a correção", (await textoTela(page)).slice(-400));
  await fechar(s, "lançamentos, o mês reaberto (a Geral)");

  s = await abrir("local", "notebook", { reaberto: true });
  ({ page, api } = s);
  await irLancamentos(s);
  await clicarLida(page, 70165);
  t = await textoTela(page);
  ok(t.includes("O histórico da linha") && !(await temCorrigir(page)), "reaberto local: a congregação vê a folha, sem o Corrigir (só a Geral corrige o mês reaberto)", t.slice(-400));
  await fechar(s, "lançamentos, o mês reaberto (a congregação)");

  s = await abrir("geral", "celular", { reaberto: true });
  ({ page, api } = s);
  gpr = await geralEmVilaNova(s);
  await clicarLida(page, 70165);
  t = await textoTela(page);
  ok(gpr && gpr.busca.congregacaoId === "2" && t.includes("Folha 70.165") && await temCorrigir(page), "reaberto geral celular: a folha do mês reaberto tem o Corrigir", t.slice(-500));
  await semCortes(ok, page, "reaberto geral celular: a folha clicada");
  await fechar(s, "lançamentos, o mês reaberto (a Geral no celular)");

  // ================= a área no celular =================
  s = await abrir("area", "celular");
  ({ page, api } = s);
  await irLancamentos(s, `${P}/area`);
  t = await textoTela(page);
  ok(t.includes("Vendo As 7 da Área 2") && t.includes("Em dia: 5 de 7"), "área, celular: \"As 7 da Área 2\" no botão (o desenho do celular) e as em dia", t.slice(0, 300));
  await fechar(s, "lançamentos, a área no celular");

  // ================= #187 (17/12/2026): por que não se lança, antes da digitação =================
  // 1) a congregação sem bloco entregue: a planilha vem vazia (sem a próxima folha); a tela diz o porquê e o caminho de cada nível (os textos de
  //    vazios.ts), no notebook e no celular, e não oferece nada para digitar nem salvar;
  // 2) a produção antes da virada: o servidor manda o dia em que se começa (lancaAPartirDe) e a tela avisa antes da digitação; a homologação (o
  //    padrão destes dados, 02/12/2026) continua lançando.
  const SEM_BLOCO = "Vila Nova está sem bloco de recibo agora.";
  const CAMINHO = {
    local: "Para receber um bloco, fale com a Tesouraria Geral. Quando ele chegar, as folhas aparecem aqui.",
    geral: "Para entregar um bloco, use “Registrar saída”, no livro de entrada e saída (Blocos de recibo). Se ainda não há bloco no sistema, comece em “Cadastrar lote da gráfica”, na aba Blocos, e marque a chegada. Depois da entrega, as folhas aparecem aqui.",
    area: "Os blocos saem da Tesouraria Geral. Quando um chegar a esta congregação, as folhas dele aparecem aqui."
  };
  const VIRADA = "Os lançamentos começam em 01/01/2027.";
  const campos = (page) => page.evaluate(() => document.querySelectorAll("#financeiroRaiz .planilha input, #financeiroRaiz .planilha select, #financeiroRaiz .cartao input, #financeiroRaiz .comp input").length);
  async function areaEmVilaNova(s2) {
    await irLancamentos(s2, `${P}/area`);
    const achar = () => s2.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.fila, #financeiroRaiz button.celula, #financeiroRaiz button.etq")]
      .find((x) => x.textContent.includes("Vila Nova")); if (b) b.click(); return !!b; });
    const g = pedidos(s2.api, P).length;
    if (!(await achar())) { await clicar(s2.page, "Tudo da área (7)"); await achar(); }
    const gp = await esperarPedido(s2.api, P, "GET", g);
    await calmo(s2.page);
    return gp;
  }
  /** abre Lançamentos de Vila Nova em cada nível (a Geral escolhe em "Lançando por"; a área abre pela lista) */
  async function vilaNova(nivel, disp, opcoes) {
    const s2 = await abrir(nivel, disp, opcoes);
    const gp = nivel === "geral" ? await geralEmVilaNova(s2) : nivel === "area" ? await areaEmVilaNova(s2) : (await irLancamentos(s2), true);
    return { s2, aberta: !!gp };
  }
  for (const disp of ["notebook", "celular"]) {
    for (const nivel of ["local", "geral", "area"]) {
      const { s2, aberta } = await vilaNova(nivel, disp, { semBloco: true });
      t = await textoTela(s2.page);
      ok(aberta && t.includes(SEM_BLOCO) && t.includes(CAMINHO[nivel]), `#187 sem bloco, ${nivel} no ${disp}: o porquê e o caminho`, t.slice(0, 600));
      ok(!t.includes("Salvar (Ctrl + S)") && !/Lançar a \d/.test(t) && !t.includes("Nada lançado em") && (await campos(s2.page)) === 0,
        `#187 sem bloco, ${nivel} no ${disp}: nada para digitar nem salvar`, t.slice(0, 400));
      ok(!t.includes(VIRADA), `#187 sem bloco, ${nivel} no ${disp}: na homologação, sem o aviso da virada`);
      if (disp === "celular") await semCortes(ok, s2.page, `#187 sem bloco, ${nivel} no celular`);
      await foto(s2.page, `187-sem-bloco-${nivel}-${disp}`);
      await fechar(s2, `#187, sem bloco (${nivel}, ${disp})`);
    }
    for (const nivel of ["local", "geral"]) {
      const { s2, aberta } = await vilaNova(nivel, disp, { producao: true });
      t = await textoTela(s2.page);
      ok(aberta && t.includes(VIRADA) && t.includes("O que é de 2026 não se lança aqui."), `#187 produção antes da virada, ${nivel} no ${disp}: o aviso antes da digitação`, t.slice(0, 500));
      ok(!t.includes("Salvar (Ctrl + S)") && !/Lançar a \d/.test(t) && (await campos(s2.page)) === 0, `#187 produção antes da virada, ${nivel} no ${disp}: nada para digitar nem salvar`, t.slice(0, 400));
      ok(!pedidos(s2.api, `${P}/salvar`, "POST").length, `#187 produção antes da virada, ${nivel} no ${disp}: nada vai ao servidor`);
      if (disp === "celular") await semCortes(ok, s2.page, `#187 produção antes da virada, ${nivel} no celular`);
      await foto(s2.page, `187-virada-${nivel}-${disp}`);
      await fechar(s2, `#187, a virada (${nivel}, ${disp})`);
    }
    // na produção, sem bloco: os dois recados (começa em 01/01/2027 e a congregação sem bloco), para a Geral entregar antes da virada
    const { s2 } = await vilaNova("local", disp, { producao: true, semBloco: true });
    t = await textoTela(s2.page);
    ok(t.includes(VIRADA) && t.includes(SEM_BLOCO) && t.includes(CAMINHO.local), `#187 produção sem bloco, local no ${disp}: os dois recados`, t.slice(0, 600));
    await foto(s2.page, `187-virada-sem-bloco-local-${disp}`);
    await fechar(s2, `#187, a virada sem bloco (local, ${disp})`);
    // a homologação continua lançando em dezembro (o padrão destes dados)
    const h = await vilaNova("local", disp, {});
    t = await textoTela(h.s2.page);
    ok(!t.includes(VIRADA) && !t.includes(SEM_BLOCO) && (disp === "notebook" ? t.includes("Salvar (Ctrl + S)") : /Lançar a \d/.test(t)), `#187 homologação, local no ${disp}: lança em dezembro, sem os recados`, t.slice(0, 400));
    await fechar(h.s2, `#187, a homologação (local, ${disp})`);
  }

  // ================= o portão do #193 (17/12/2026): o que o recado não pode tirar, e quem acompanha =================
  const LIGAR = /^Ligar( agora)?$/;
  const visiveis = (page, sel) => page.evaluate((x) => [...document.querySelectorAll(`#financeiroRaiz ${x}`)].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()), sel);
  const subtitulo = (page) => page.evaluate(() => (document.querySelector("#financeiroRaiz .cab-pag .textos p") || {}).textContent || null);
  // I1: a congregação sem bloco e sem linha no mês, com Pix de membro esperando: o aviso dos dízimos digitais e o "Ligar agora" continuam (a
  //     única entrada do notebook para os Dízimos por Pix), no notebook e no celular, pela congregação e pela Geral
  for (const disp of ["notebook", "celular"]) {
    for (const nivel of ["local", "geral"]) {
      const { s2, aberta } = await vilaNova(nivel, disp, { semBloco: true, pix: "trava" });
      t = await textoTela(s2.page);
      const ligar = (await visiveis(s2.page, "button")).filter((b) => LIGAR.test(b));
      ok(aberta && t.includes(SEM_BLOCO) && t.includes("Há 2 dízimos digitais para ligar") && ligar.length === 1,
        `#193 I1 sem bloco com Pix, ${nivel} no ${disp}: o recado e o aviso dos dízimos digitais com o "Ligar"`, { ligar, t: t.slice(0, 500) });
      if (disp === "notebook") {
        const d = pedidos(s2.api, "/api/financeiro/dizimo-digital").length;
        await clicar(s2.page, "Ligar agora");
        const foi = await esperarPedido(s2.api, "/api/financeiro/dizimo-digital", "GET", d);
        await calmo(s2.page);
        ok(foi && (await textoTela(s2.page)).includes("Dízimos por Pix dos membros"), `#193 I1 sem bloco com Pix, ${nivel} no notebook: "Ligar agora" abre os Dízimos por Pix`);
      }
      await fechar(s2, `#193 I1, sem bloco com Pix (${nivel}, ${disp})`);
    }
  }
  // I2: o bloco acabado com linhas no mês (a entrega acaba na 70.171). Quem lança a última folha pela "Linha de lançar" continua com "Planilha |
  //     Linha de lançar" e volta à Planilha: as linhas, os totais e o Corrigir, com o recado depois delas
  {
    const { s2 } = await vilaNova("local", "notebook", { acabaNa: 70171 });
    const pg = s2.page;
    await clicar(pg, "Linha de lançar");
    t = await textoTela(pg);
    ok(t.includes("Folha (sozinha) 70.161"), "#193 I2: a linha de lançar começa na 70.161", t.slice(0, 300));
    await escrever(pg, "250,00"); await escrever(pg, "d"); await escrever(pg, "e");
    await pg.evaluate(() => document.querySelector('#financeiroRaiz [data-quem="70161"]').focus());
    await escrever(pg, "Carlos");
    await esperarLista(pg);
    await tecla(pg, "Enter");
    let n = pedidos(s2.api, `${P}/salvar`, "POST").length, g = pedidos(s2.api, P, "GET").length;
    await tecla(pg, "Enter");
    await esperarPedido(s2.api, `${P}/salvar`, "POST", n);
    await esperarPedido(s2.api, P, "GET", g);
    await calmo(pg);
    t = await textoTela(pg);
    ok(t.includes("Folha (sozinha) 70.171") && !t.includes(SEM_BLOCO), "#193 I2: a 70.171, a última folha da entrega, sem o recado ainda", t.slice(0, 300));
    await pg.evaluate(() => { const e = document.querySelector("#financeiroRaiz .comp input.valor:not(.vol)"); if (e) e.focus(); });
    await escrever(pg, "50,00"); await escrever(pg, "c"); await escrever(pg, "e");
    n = pedidos(s2.api, `${P}/salvar`, "POST").length; g = pedidos(s2.api, P, "GET").length;
    await tecla(pg, "Enter");
    const sl = await esperarPedido(s2.api, `${P}/salvar`, "POST", n);
    await esperarPedido(s2.api, P, "GET", g);
    await calmo(pg);
    t = await textoTela(pg);
    const modos = await visiveis(pg, ".seg button");
    ok(sl && sl.corpo.linhas.length === 1 && sl.corpo.linhas[0].folha === 70171 && JSON.stringify(modos) === JSON.stringify(["Planilha", "Linha de lançar"]) && t.includes(SEM_BLOCO),
      "#193 I2: lançada a última folha pela linha de lançar, \"Planilha | Linha de lançar\" continua, com o recado", { folhas: sl && sl.corpo.linhas.map((l) => l.folha), modos, t: t.slice(0, 400) });
    await foto(pg, "193-fim-do-bloco-linha-notebook");
    await clicar(pg, "Planilha");
    await calmo(pg);
    t = await textoTela(pg);
    ok((await visiveis(pg, ".planilha")).length === 1 && (await visiveis(pg, ".totais")).length === 1 && t.includes(SEM_BLOCO) && t.indexOf(SEM_BLOCO) > t.indexOf("70.171"),
      "#193 I2: de volta à Planilha, as linhas e os totais, e o recado depois das linhas", t.slice(-600));
    await clicarLida(pg, 70171);
    ok(await temCorrigir(pg), "#193 I2: a folha lançada se corrige (o Corrigir)");
    await fechar(s2, "#193 I2, o fim do bloco na linha de lançar");
    // o controle: o mesmo bloco acabado, aberto na Planilha (o padrão)
    const c = await vilaNova("local", "notebook", { acabaNa: 70170 });
    t = await textoTela(c.s2.page);
    ok((await visiveis(c.s2.page, ".planilha")).length === 1 && (await visiveis(c.s2.page, ".totais")).length === 1 && t.includes(SEM_BLOCO) && t.includes(CAMINHO.local),
      "#193 bloco acabado com linhas, aberto: a planilha, os totais e o recado com o caminho", t.slice(-500));
    await foto(c.s2.page, "193-bloco-acabado-notebook");
    await fechar(c.s2, "#193, o bloco acabado com linhas");
  }
  // a área na produção antes da virada: o aviso, e o subtítulo continua "a área acompanha" (notebook e celular)
  for (const disp of ["notebook", "celular"]) {
    const { s2, aberta } = await vilaNova("area", disp, { producao: true });
    t = await textoTela(s2.page);
    const sub = disp === "notebook" ? await subtitulo(s2.page) : null;
    ok(aberta && t.includes(VIRADA) && !t.includes("lança a partir de") && (disp === "celular" || /· a área acompanha$/.test(sub || "")),
      `#193 a área na produção antes da virada, no ${disp}: o aviso, e a área acompanha`, { sub, t: t.slice(0, 400) });
    if (disp === "celular") await semCortes(ok, s2.page, "#193 a área na virada, no celular");
    await fechar(s2, `#193, a área na virada (${disp})`);
  }
  // M1: quem só vê o Financeiro (o Secretário Geral, #142): "só consulta" também antes da virada, e sem bloco, o recado de quem acompanha (nada de
  //     "Registrar saída", que ele não tem)
  for (const disp of ["notebook", "celular"]) {
    let s2 = await abrir("soVer", disp, { producao: true });
    await geralEmVilaNova(s2);
    t = await textoTela(s2.page);
    const sub = disp === "notebook" ? await subtitulo(s2.page) : null;
    ok(t.includes(VIRADA) && !t.includes("lança a partir de") && (disp === "celular" || /· Vila Nova · só consulta$/.test(sub || "")),
      `#193 M1 quem só vê, na produção antes da virada, no ${disp}: o aviso e "só consulta"`, { sub, t: t.slice(0, 400) });
    await fechar(s2, `#193 M1, quem só vê na virada (${disp})`);
    s2 = await abrir("soVer", disp, { semBloco: true });
    await geralEmVilaNova(s2);
    t = await textoTela(s2.page);
    ok(t.includes(SEM_BLOCO) && t.includes(CAMINHO.area) && !t.includes("Registrar saída") && !t.includes("lote da gráfica"),
      `#193 M1 quem só vê, sem bloco, no ${disp}: o recado de quem acompanha`, t.slice(0, 500));
    await fechar(s2, `#193 M1, quem só vê sem bloco (${disp})`);
  }

  // ================= #202 (o M4 do portão do #193): o recado "sem bloco" só quando não há folha em branco a digitar =================
  // A aba Folhas marca qualquer folha livre da entrega, sem ordem: com a última do bloco marcada (a 70.200, o bloco veio sem ela), a planilha vem sem
  // a próxima folha, com a 70.171 a 70.199 em branco; e com a exceção desfeita pela Geral no bloco cheio, a 70.166 fica para trás. Nos dois, a
  // congregação tem bloco: nenhum recado, e as folhas em branco se digitam
  const ULTIMA_MARCADA = { excecoesExtra: [{ folha: 70200, destino: "INEXISTENTE", observacao: "O bloco veio sem a última folha", dia: "2026-12-02" }] };
  const temCampo = (page, folha) => page.evaluate((f) => { const e = document.querySelector(`#financeiroRaiz [data-quem="${f}"]`); return !!e && !e.disabled; }, folha);
  /** lança a folha do cartão (o celular ou a linha de lançar): 250,00, Dízimo, Espécie, o Carlos do cadastro */
  async function lancarNoCartao(s2, folha) {
    const pg = s2.page;
    await pg.evaluate(() => { const e = document.querySelector("#financeiroRaiz input.valor"); if (e) e.focus(); });
    await escrever(pg, "250,00"); await escrever(pg, "d"); await escrever(pg, "e");
    await focar(pg, folha);
    await escrever(pg, "Carlos");
    await esperarLista(pg);
    await tecla(pg, "Enter");
    const n = pedidos(s2.api, `${P}/salvar`, "POST").length, g = pedidos(s2.api, P, "GET").length;
    await tecla(pg, "Enter");
    await esperarPedido(s2.api, `${P}/salvar`, "POST", n);
    await esperarPedido(s2.api, P, "GET", g);
    await calmo(pg);
  }
  const NIVEIS_E_TELAS = [["local", "notebook"], ["local", "celular"], ["geral", "notebook"], ["geral", "celular"], ["area", "notebook"], ["area", "celular"]];
  for (const [nivel, disp] of NIVEIS_E_TELAS) {
    const { s2, aberta } = await vilaNova(nivel, disp, ULTIMA_MARCADA);
    t = await textoTela(s2.page);
    ok(aberta && !t.includes(SEM_BLOCO) && !t.includes("sem bloco de recibo"), `#202 a última folha marcada, ${nivel} no ${disp}: sem o recado "sem bloco"`, t.slice(0, 500));
    if (nivel !== "area") {
      // no celular, a linha de lançar começa na 70.161 (a marcada "mês posterior" em novembro, que espera o nome e o valor): só depois de lançada ela
      // o cartão chega à 70.171, uma folha em branco de fato (#211: a prova olhava a 70.161 e passava com o recado errado na tela)
      if (disp === "celular") { await lancarNoCartao(s2, 70161); t = await textoTela(s2.page); }
      const digita = disp === "notebook" ? (await temCampo(s2.page, 70171)) && t.includes("Salvar (Ctrl + S)")
        : t.includes("Lançar a 70.171") && (await temCampo(s2.page, 70171)) && !t.includes(SEM_BLOCO);
      ok(digita, `#202 a última folha marcada, ${nivel} no ${disp}: as folhas em branco se digitam`, t.slice(0, 500));
    }
    if (disp === "celular") await semCortes(ok, s2.page, `#202 a última folha marcada, ${nivel} no celular`);
    if (nivel === "local") await foto(s2.page, `202-ultima-marcada-local-${disp}`);
    await fechar(s2, `#202, a última folha marcada (${nivel}, ${disp})`);
  }
  {
    const { s2 } = await vilaNova("local", "notebook", { acabaNa: 70170, tirar: [70166] });
    t = await textoTela(s2.page);
    ok(!t.includes(SEM_BLOCO) && (await temCampo(s2.page, 70166)), "#202 uma folha para trás (o bloco cheio, a exceção desfeita): sem o recado, e a 70.166 se digita", t.slice(0, 500));
    await fechar(s2, "#202, uma folha para trás");
  }

  // ================= #316 (o I1 do portão): mais de um bloco com recibo em branco: a tesouraria escolhe em qual lança =================
  // Vila Nova tem o 70.151 em uso (a próxima, 70.171), o 60.151 começado no 60.180 e o 71.001 inteiro; a 70.161 e a 70.162 ficaram para trás
  const fx = (de, ini) => ({ saidaId: de, blocoId: (de - 1) / 50, bloco: (de - 1) / 50, de: ini, ate: de + 49, aberta: true, blocoDe: de, blocoAte: de + 49 });
  const TRES = { maisBlocos: [fx(60151, 60180), fx(71001, 71001)], tirar: [70161, 70162] };
  const opcoesDoBloco = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .trocar [role=option]")].map((o) => (o.getAttribute("aria-selected") === "true" ? "* " : "") + o.innerText.replace(/\s+/g, " ").trim()));
  const escolherBloco = async (page, faixa) => {
    await clicar(page, "Trocar de bloco");
    await page.evaluate((x) => { const o = [...document.querySelectorAll("#financeiroRaiz .trocar [role=option]")].find((e) => e.textContent.includes(x)); if (o) o.click(); }, faixa);
    await calmo(page); await espera(200);
  };
  const doBloco = (page) => page.evaluate(() => ({ tira: (document.querySelector("#financeiroRaiz .tira .bloco strong") || {}).textContent || null,
    folha: ((document.querySelector("#financeiroRaiz .cab-cartao strong, #financeiroRaiz .sozinha strong") || {}).textContent) || null }));
  {
    const { s2 } = await vilaNova("local", "notebook", TRES);
    const pg = s2.page;
    ok((await doBloco(pg)).tira === "70.151 a 70.200" && (await temCampo(pg, 70171)), "#316 o bloco usado por último vem aberto", await doBloco(pg));
    const vao = await pg.evaluate(() => document.querySelector("#financeiroRaiz .tira .dia").getBoundingClientRect().left - [...document.querySelectorAll("#financeiroRaiz .tira .quadros .q")].pop().getBoundingClientRect().right);
    ok(vao >= 0, "#316 os quadradinhos não entram embaixo do dia do lançamento", vao);
    await clicar(pg, "Trocar de bloco");
    const op = await opcoesDoBloco(pg);
    ok(JSON.stringify(op) === JSON.stringify(["60.151 a 60.200 · próximo 60.180", "* 70.151 a 70.200 · próximo 70.171", "71.001 a 71.050 · próximo 71.001"]), "#316 a lista: a faixa e o próximo de cada bloco, o de agora marcado", op);
    await foto(pg, "316-trocar-de-bloco-notebook");
    await tecla(pg, "Escape");
    ok(!(await opcoesDoBloco(pg)).length && (await foco(pg)).tag === "BUTTON", "#316 Esc fecha a lista e devolve o foco");
    // com uma folha digitada, avisa antes; "Continuar aqui" não perde nada
    await focar(pg, 70171); await escrever(pg, "Paulo Teste");
    await escolherBloco(pg, "60.151");
    t = await textoTela(pg);
    ok(t.includes("Há 1 folha digitada e não salva.") && (await doBloco(pg)).tira === "70.151 a 70.200", "#316 com folha digitada, a troca avisa antes", t.slice(0, 400));
    await foto(pg, "316-trocar-com-digitada-notebook");
    await clicar(pg, "Continuar aqui");
    ok((await linha(pg, 70171)).quem === "Paulo Teste", "#316 \"Continuar aqui\": o que se digitou fica", await linha(pg, 70171));
    await escolherBloco(pg, "60.151");
    await clicar(pg, "Descartar e trocar");
    await calmo(pg); await espera(200);
    t = await textoTela(pg);
    ok((await doBloco(pg)).tira === "60.151 a 60.200" && (await temCampo(pg, 60180)) && !(await temCampo(pg, 70171)) && t.includes("usados antes do sistema: 1ª a 29ª"), "#316 trocado: a tira e a próxima folha são do 60.151", t.slice(0, 500));
    await focar(pg, 60180);
    await folhaPeloTeclado(pg, { quem: "Carlos", escolhe: true, tipo: "d", forma: "e", valor: "80,00" });
    const n = pedidos(s2.api, `${P}/salvar`, "POST").length;
    await clicar(pg, "Salvar (Ctrl + S)");
    const sl = await esperarPedido(s2.api, `${P}/salvar`, "POST", n);
    await calmo(pg); await espera(200);
    ok(sl && sl.corpo.linhas.map((l) => l.folha).join() === "60180" && (await temCampo(pg, 60181)) && (await doBloco(pg)).tira === "60.151 a 60.200", "#316 salvo o 60.180, continua no mesmo bloco, na 60.181", sl && sl.corpo);
    await clicar(pg, "Linha de lançar"); await calmo(pg);
    ok((await doBloco(pg)).folha === "60.181" && (await textoTela(pg)).includes("Trocar de bloco"), "#316 na linha de lançar: a folha do bloco escolhido, e a troca também ali", await doBloco(pg));
    await escolherBloco(pg, "71.001");
    ok((await doBloco(pg)).folha === "71.001", "#316 na linha de lançar, trocado para o 71.001", await doBloco(pg));
    await foto(pg, "316-linha-de-lancar-notebook");
    await escolherBloco(pg, "70.151");
    ok((await doBloco(pg)).folha === "70.161", "#316 de volta ao 70.151: a folha que ficou para trás nele vem primeiro", await doBloco(pg));
    await fechar(s2, "#316, trocar de bloco no notebook");
  }
  {
    const { s2 } = await vilaNova("local", "celular", TRES);
    const pg = s2.page;
    await clicar(pg, "Trocar de bloco");
    ok((await opcoesDoBloco(pg)).length === 3, "#316 celular: a lista dos três blocos", await opcoesDoBloco(pg));
    await semCortes(ok, pg, "#316 a lista dos blocos, no celular");
    await foto(pg, "316-trocar-de-bloco-celular");
    await tecla(pg, "Escape");
    await escolherBloco(pg, "60.151");
    const d = await doBloco(pg);
    ok(d.tira === "60.151 a 60.200" && d.folha === "60.180", "#316 celular: trocado, o cartão já é o 60.180", d);
    await semCortes(ok, pg, "#316 trocado de bloco, no celular");
    await foto(pg, "316-bloco-trocado-celular");
    await fechar(s2, "#316, trocar de bloco no celular");
  }
  for (const [nivel, op, porque] of [["local", {}, "um bloco só"], ["area", TRES, "a área, que só acompanha"]]) {
    const { s2 } = await vilaNova(nivel, "notebook", op);
    ok(!(await textoTela(s2.page)).includes("Trocar de bloco"), `#316 sem "Trocar de bloco": ${porque}`);
    await fechar(s2, `#316, ${porque}`);
  }

  // ================= #211 (o N1 do portão do #209): o bloco devolvido com uma folha em branco para trás =================
  // A entrega voltou à Geral na 70.171, com a 70.166 em branco: a congregação está sem bloco, e o recado diz isso em todos os níveis; a 70.166 continua
  // na planilha e ainda se lança (o servidor aceita a folha que ficou sem destino). O celular, no mais estreito (360 px)
  for (const [nivel, disp] of [...NIVEIS_E_TELAS, ["soVer", "notebook"], ["soVer", "celular"]]) {
    const opcoes = { acabaNa: 70170, tirar: [70166], voltou: true };
    const largura = disp === "celular" ? "celular-360" : disp;
    let s2, aberta;
    if (nivel === "soVer") { s2 = await abrir("soVer", largura, opcoes); aberta = await geralEmVilaNova(s2); } else ({ s2, aberta } = await vilaNova(nivel, largura, opcoes));
    t = await textoTela(s2.page);
    ok(aberta && t.includes(SEM_BLOCO) && t.includes(CAMINHO[nivel === "soVer" ? "area" : nivel]) && t.includes("70.165"), `#211 o bloco devolvido, ${nivel} no ${disp}: o recado com o caminho, junto da planilha`, t.slice(-700));
    if (nivel === "local" || nivel === "geral") {
      ok(disp === "notebook" ? await temCampo(s2.page, 70166) : /70\.166 ?sem destino ainda/.test(t), `#211 o bloco devolvido, ${nivel} no ${disp}: a 70.166 em branco continua a lançar`, t.slice(0, 900));
    }
    if (disp === "celular") await semCortes(ok, s2.page, `#211 o bloco devolvido, ${nivel} no celular`);
    await s2.page.evaluate((x) => { const e = [...document.querySelectorAll("#financeiroRaiz *")].filter((n) => n.textContent.includes(x)).pop(); if (e) e.scrollIntoView({ block: "center" }); }, SEM_BLOCO);
    await foto(s2.page, `211-bloco-devolvido-${nivel}-${disp}`);
    await fechar(s2, `#211, o bloco devolvido (${nivel}, ${disp})`);
  }
};
