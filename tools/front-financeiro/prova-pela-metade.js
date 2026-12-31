// prova-pela-metade.js — o bloco entregue pela metade (#316, decisão dele de 30/12/2026: sem tela à parte) no Edge sem tela, com a CSP final. Chamada
// pelo navegador.js (SO=pelametade). No "Registrar saída", o primeiro recibo em branco no meio do bloco: o aviso na hora, o que vai ao servidor, a linha
// do livro e o "Desfazer". E o bloco na lista e nas folhas. No notebook (1280) e no celular (360, 390 e 412). Com FOTOS=<pasta>, as fotos do construído.
"use strict";
const fs = require("fs");
const path = require("path");
const { semCortes: semCortesDe } = require("./cortes.js");

module.exports = async function provarPelaMetade(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar, escolher, infoFolha, folhaDaSaida, caixaSaida, digitar, ultimoAviso } = f;
  const ENTREGAR = "/api/financeiro/blocos/entregar", DESFAZER = "/api/financeiro/blocos/desfazer-entrega", LIVRO = "/api/financeiro/blocos/livro";
  const FOTOS = process.env.FOTOS || "";
  async function foto(page, nome) {
    if (!FOTOS) return;
    fs.mkdirSync(FOTOS, { recursive: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await espera(900);   // o menu do lado termina de abrir
    await page.screenshot({ path: path.join(FOTOS, `${nome}.png`) });
  }
  const semCortes = (page, rotulo) => semCortesDe(ok, page, rotulo);

  for (const disp of ["notebook", "celular-360", "celular", "celular-412"]) {
    const s = await abrir("geral", disp), { page, api } = s, cel = disp !== "notebook";
    const botoes = await page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button, #financeiroRaiz a")].map((b) => b.textContent.replace(/\s+/g, " ").trim()));
    ok(!botoes.some((b) => b.includes("já estão na congregação")) && botoes.some((b) => b.includes("Cadastrar lote da gráfica")), `${disp}: nada leva à tela reprovada, e o lote da gráfica continua`, botoes);
    await clicar(page, "Livro de entrada e saída");
    await calmo(page);
    await clicar(page, "Registrar saída");
    await calmo(page);
    // o bloco que ninguém cadastrou: o que cadastrar, com os números
    await folhaDaSaida(page, api, "60.180");
    let cx = await caixaSaida(page);
    ok(cx && cx.erro && cx.texto === "O bloco 60.151 a 60.200 não está em nenhum lote: cadastre o lote da gráfica com as folhas 60.151 a 60.200 e marque a chegada.", `${disp}: o bloco sem lote`, cx);
    // o primeiro do bloco: inteiro
    await folhaDaSaida(page, api, "70.151");
    cx = await caixaSaida(page);
    ok(cx && !cx.erro && cx.texto.startsWith("Bloco 70.151 a 70.200 (veio sozinho)"), `${disp}: o primeiro do bloco, o bloco inteiro`, cx);
    // no meio: pela metade
    await folhaDaSaida(page, api, "70.180");
    cx = await caixaSaida(page);
    ok(cx && !cx.erro && cx.texto === `Bloco 70.151 a 70.200, pela metade: começa no 70.180; 29 folhas já usadas antes do sistema · ${cel ? "na" : "está na"} Tesouraria Geral`, `${disp}: o aviso na hora`, cx);
    await escolher(page, "Congregação", "Vila Nova");
    await espera(300);
    await escolher(page, "Entregue a", "Rute Santos · tesoureira de Vila Nova");
    await semCortes(page, `${disp}: a entrega pela metade`);
    await foto(page, `entrega-pela-metade-${disp}`);
    const e0 = pedidos(api, ENTREGAR, "POST").length;
    await clicar(page, "Registrar a saída");
    const ent = await esperarPedido(api, ENTREGAR, "POST", e0);
    ok(ent && ent.corpo.primeiraFolha === 70151 && ent.corpo.folha === 70180 && ent.corpo.congregacaoId === 2, `${disp}: vai o recibo digitado`, ent && ent.corpo);
    await calmo(page);
    ok((await ultimoAviso(page)) === "Bloco 70.151 a 70.200, pela metade, entregue a Vila Nova: começa no 70.180. Está no livro.", `${disp}: a confirmação`, await ultimoAviso(page));
    const LINHA = "Saída: bloco 70.151 a 70.200, pela metade, entregue a Rute Santos (Vila Nova) começa no 70.180, 29 folhas já usadas antes do sistema · registrou João da Silva · Tesouraria Geral";
    let t = await textoTela(page);
    ok(t.includes(LINHA), `${disp}: a linha do livro`, t.slice(t.indexOf("O livro"), t.indexOf("O livro") + 400));
    await foto(page, `livro-com-desfazer-${disp}`);
    // desfazer a entrega errada
    const quantos = await page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button")].filter((b) => b.textContent.trim() === "Desfazer").length);
    ok(quantos === 1, `${disp}: só a entrega sem uso tem o "Desfazer"`, quantos);
    await clicar(page, "Desfazer");
    await clicar(page, "Desfazer a entrega");
    ok((await textoTela(page)).includes("Escreva o motivo para desfazer.") && !pedidos(api, DESFAZER, "POST").length, `${disp}: sem o motivo, nada grava`);
    await digitar(page, "Por que desfazer? O bloco volta para a Tesouraria Geral.", "número trocado");
    await semCortes(page, `${disp}: o motivo do desfazer`);
    await foto(page, `desfazer-${disp}`);
    const l0 = pedidos(api, LIVRO).length;
    await clicar(page, "Desfazer a entrega");
    const d = await esperarPedido(api, DESFAZER, "POST", 0);
    ok(d && d.corpo.registroId === 100 && d.corpo.motivo === "número trocado", `${disp}: vai o registro e o motivo`, d && d.corpo);
    await esperarPedido(api, LIVRO, "GET", l0);
    await calmo(page);
    t = await textoTela(page);
    ok(!t.includes("pela metade") && (await ultimoAviso(page)) === "Entrega desfeita: o bloco 70.151 a 70.200 voltou para a Tesouraria Geral.", `${disp}: a linha sai do livro`, await ultimoAviso(page));
    await fechar(s, `${disp}: a entrega pela metade`);
  }

  // ---- o bloco na lista e nas folhas ----
  for (const disp of ["notebook", "celular-360"]) {
    const s = await abrir("geral", disp, { pelaMetade: true });
    let t = await textoTela(s.page);
    ok(t.includes("entregue com 21 livres") && !t.includes("não aberto"), `${disp}: a lista diz quantas livres o bloco começado tem`, t.slice(0, 400));
    await clicar(s.page, "Folhas do bloco");
    t = await textoTela(s.page);
    if (disp === "notebook") {
      const a = await infoFolha(s.page, "60.179"), b = await infoFolha(s.page, "60.182");
      ok(a && a.desligado && a.rotulo === "Folha 60.179, 29ª: usada antes do sistema", `${disp}: a folha de antes não se clica`, a);
      ok(b && !b.desligado, `${disp}: a livre depois do começo se clica`, b);
      ok(t.includes("60.151 a 60.200 · 2 com destino · 19 livres · 29 usadas antes do sistema"), `${disp}: a conta das folhas`, t.slice(0, 900));
    } else ok(t.includes("1ª a 30ª: usadas antes do sistema ou com destino"), `${disp}: as primeiras recolhidas`, t.slice(0, 400));
    ok(t.includes("usada antes do sistema"), `${disp}: a legenda`);
    await fechar(s, `o bloco na lista e nas folhas (${disp})`);
  }
};
