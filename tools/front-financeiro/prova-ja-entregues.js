// prova-ja-entregues.js — "Blocos que já estão na congregação" (#316) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=jaentregues).
// Registra blocos fora de sequência, um pela metade, com o erro na linha certa; corrige um registro; e mostra o bloco nas folhas, no livro e no
// lote novo que o cerca. No notebook e no celular (360, 390 e 412). Quem não lança não vê. Com FOTOS=<pasta>, as fotos do construído.
"use strict";
const fs = require("fs");
const path = require("path");
const { semCortes: semCortesDe } = require("./cortes.js");

module.exports = async function provarJaEntregues(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, esperarPedido, textoTela, clicar, escolher, infoFolha } = f;
  const JA = "/api/financeiro/blocos/ja-entregues", CORRIGIR = "/api/financeiro/blocos/corrigir-ja-entregue";
  const BOTAO = "Blocos que já estão na congregação";
  const FOTOS = process.env.FOTOS || "";
  async function foto(page, nome) {
    if (!FOTOS) return;
    fs.mkdirSync(FOTOS, { recursive: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await espera(900);   // o menu do lado termina de abrir
    await page.screenshot({ path: path.join(FOTOS, `${nome}.png`) });
  }
  const semCortes = (page, rotulo) => semCortesDe(ok, page, rotulo);
  // o campo da linha i ("Bloco 1", "Bloco 2"...): 0 = o recibo, 1 = o próximo em branco
  async function escrever(page, i, campo, texto) {
    const el = (await page.$$(`#financeiroRaiz [aria-label="Bloco ${i + 1}"] input`))[campo];
    if (!el) return false;
    await el.click();
    await el.evaluate((e) => e.select());
    await page.keyboard.press("Backspace");
    if (texto) await el.type(texto, { delay: 5 });
    await calmo(page);
    return true;
  }
  const linha = (page, i) => page.evaluate((i) => {
    const l = document.querySelector(`#financeiroRaiz [aria-label="Bloco ${i + 1}"]`);
    if (!l) return null;
    const c = l.querySelector(".caixa-bloco");
    return { valores: [...l.querySelectorAll("input")].map((x) => x.value), caixa: c ? c.textContent.replace(/\s+/g, " ").trim() : "", erro: !!c && c.classList.contains("erro") };
  }, i);

  for (const disp of ["notebook", "celular-360", "celular", "celular-412"]) {
    const cel = disp !== "notebook";
    const s = await abrir("geral", disp);
    const { page, api } = s;
    if (cel) await semCortes(page, `${disp}: a lista dos blocos, com os dois botões`);
    await foto(page, `lista-${disp}`);
    ok(await clicar(page, BOTAO), `${disp}: o botão está na tela dos blocos`);
    let t = await textoTela(page);
    if (!cel) ok(t.includes("Blocos que já estão na congregação Blocos de recibo · só a Tesouraria Geral") && t.includes("Voltar aos blocos"), `${disp}: o título e o voltar`, t.slice(0, 200));
    ok(t.includes("O número da capa não entra.") && t.includes("Escolha a congregação para ver os blocos"), `${disp}: a explicação e o lado vazio`, t.slice(0, 700));
    await semCortes(page, `${disp}: vazia`);
    // sem nada: diz o que falta e não manda
    await clicar(page, "Registrar o bloco");
    t = await textoTela(page);
    ok(["Escolha a congregação.", "Escolha quem está com os blocos.", "Informe um recibo de cada bloco."].every((x) => t.includes(x)) && !pedidos(api, JA, "POST").length, `${disp}: sem os campos, diz o que falta e não manda`, t);
    // a congregação: o lado mostra o que ela já tem
    await escolher(page, "Congregação", "Vila Nova");
    await calmo(page);
    t = await textoTela(page);
    ok(t.includes("No sistema, com Vila Nova") && t.includes("70.051 a 70.100 entregue em 20/09/2026 · com Rute Santos")
      && t.includes("60.501 a 60.550 começa no 60.511: 40 em branco, 10 usados antes do sistema · com Paulo Reis já tem recibo no sistema: não se corrige mais") && !t.includes("Corrigir"),
    `${disp}: os blocos que ela já tem, sem "Corrigir" no entregue e no lançado`, t.slice(-600));
    await escolher(page, "Quem está com os blocos", "Rute Santos · tesoureira de Vila Nova");
    // três blocos fora de sequência: o do meio de um bloco começado, um inteiro e um repetido
    await escrever(page, 0, 0, "60.180");
    ok((await linha(page, 0)).caixa === "60.151 a 60.200 · inteiro: os 50 em branco", `${disp}: qualquer recibo acha a faixa do bloco`, await linha(page, 0));
    await escrever(page, 0, 1, "601");
    ok(!(await linha(page, 0)).erro, `${disp}: no meio da digitação, sem erro`, await linha(page, 0));
    await escrever(page, 0, 1, "60.180");
    ok((await linha(page, 0)).caixa === "60.151 a 60.200 · começa no 60.180: 21 em branco, 29 usados antes do sistema", `${disp}: o bloco pela metade`, await linha(page, 0));
    await clicar(page, "+ outro bloco");
    await escrever(page, 1, 0, "3.001");
    await clicar(page, "+ outro bloco");
    await escrever(page, 2, 0, "60.200");
    ok((await linha(page, 2)).erro && (await linha(page, 2)).caixa === "O bloco 60.151 a 60.200 está repetido: é o mesmo da linha 1.", `${disp}: o repetido, na linha dele`, await linha(page, 2));
    await clicar(page, "Registrar os 2 blocos");
    ok(!pedidos(api, JA, "POST").length, `${disp}: com uma linha errada, nada vai`);
    // o de outra congregação: a recusa do servidor cai na linha certa
    await escrever(page, 2, 0, "60.210");
    await semCortes(page, `${disp}: com três blocos`);
    await foto(page, `blocos-ja-na-congregacao-${disp}`);
    await clicar(page, "Registrar os 3 blocos");
    const p1 = await esperarPedido(api, JA, "POST", 0);
    ok(p1 && JSON.stringify(p1.corpo) === JSON.stringify({ congregacaoId: 2, pessoa: { membroId: 101 }, linhas: [{ recibo: 60180, proximo: 60180 }, { recibo: 3001 }, { recibo: 60210 }] }),
      `${disp}: vai a congregação, a pessoa e as linhas`, p1 && p1.corpo);
    await calmo(page);
    ok((await linha(page, 2)).erro && (await linha(page, 2)).caixa === "O bloco 60.201 a 60.250 já está registrado com Bela Vista, desde 04/10/2026." && !(await linha(page, 0)).erro,
      `${disp}: o de outra congregação, na linha dele, com o motivo`, await linha(page, 2));
    // tira a linha errada e registra
    await page.evaluate(() => document.querySelector('#financeiroRaiz [aria-label="Tirar o bloco 3"]').click());
    await calmo(page);
    await clicar(page, "Registrar os 2 blocos");
    await esperarPedido(api, JA, "POST", 1);
    await calmo(page);
    t = await textoTela(page);
    ok(t.includes("2 blocos registrados com Vila Nova. Está no livro.") && t.includes("3.001 a 3.050 Corrigir inteiro: os 50 em branco · com Rute Santos") && t.includes("60.151 a 60.200 Corrigir começa no 60.180"),
      `${disp}: registrou, e o lado mostra os dois`, t);
    ok(JSON.stringify((await linha(page, 0)).valores) === '["",""]' && !(await linha(page, 1)), `${disp}: as linhas voltam vazias`, await linha(page, 0));
    // corrigir: pede o motivo, e os números voltam para a linha
    await page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .tem li")].find((l) => l.textContent.includes("60.151 a 60.200")).querySelector("button").click());
    await calmo(page);
    await clicar(page, "Tirar e corrigir");
    ok((await textoTela(page)).includes("Escreva o motivo da correção.") && !pedidos(api, CORRIGIR, "POST").length, `${disp}: corrigir pede o motivo`);
    await semCortes(page, `${disp}: o cartão da correção`);
    await foto(page, `corrigir-${disp}`);
    await (await page.$("#financeiroRaiz .cartao-motivo input")).type("o próximo em branco é o 60.185");
    await clicar(page, "Tirar e corrigir");
    const pc = await esperarPedido(api, CORRIGIR, "POST", 0);
    ok(pc && pc.corpo.motivo === "o próximo em branco é o 60.185" && Number.isInteger(pc.corpo.blocoId), `${disp}: o motivo vai junto`, pc && pc.corpo);
    await calmo(page);
    ok(JSON.stringify((await linha(page, 0)).valores) === '["60.151","60.180"]', `${disp}: os números voltam para a linha`, await linha(page, 0));
    ok((await textoTela(page)).includes("O registro do bloco 60.151 a 60.200 saiu. Registre de novo com os números certos."), `${disp}: o aviso da correção`);
    // outra pessoa, escrita, e outra congregação: as linhas ficam
    await escolher(page, "Congregação", "Monte Sião");
    ok((await linha(page, 0)).valores[0] === "60.151", `${disp}: trocar a congregação não apaga as linhas`);
    await escolher(page, "Quem está com os blocos", "Outra pessoa (escrever o nome)");
    await clicar(page, "Registrar o bloco");
    ok((await textoTela(page)).includes("Escreva o nome de quem está com os blocos.") && pedidos(api, JA, "POST").length === 2, `${disp}: outra pessoa pede o nome`);
    await fechar(s, `os blocos na congregação (${disp})`);
  }

  // ---- o bloco nas folhas, no livro e no lote novo ----
  for (const disp of ["notebook", "celular"]) {
    const s = await abrir("geral", disp, { jaEntregues: true });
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
    await foto(s.page, `folhas-${disp}`);
    await clicar(s.page, "Livro de entrada e saída");
    t = await textoTela(s.page);
    ok(t.includes("Já estava na congregação: bloco 60.151 a 60.200, com Rute Santos (Vila Nova)") && t.includes("começa no 60.180, 29 usados antes do sistema · registrou João da Silva"), `${disp}: a linha do livro`, t.slice(0, 700));
    await clicar(s.page, "Blocos");
    await clicar(s.page, "Cadastrar lote da gráfica");
    t = await textoTela(s.page);
    ok(t.includes("0 chegaram · 0 entregues · 1 já estava numa congregação"), `${disp}: o lote diz o que já estava`, t.slice(-500));
    await clicar(s.page, "Marcar a chegada ›");
    const campos = await s.page.$$("#financeiroRaiz .faixa input");
    await campos[0].type("60.001");
    await campos[1].type("60.500");
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(/Já estavam nas congregações 1 bloco =\s*Blocos criados 9/.test(t) && !t.includes("Pulados"), `${disp}: a chegada cria os 9 e não chama o outro de pulado`, t.slice(-700));
    await semCortes(s.page, `${disp}: a chegada`);
    await fechar(s, `o bloco nas outras telas (${disp})`);
  }

  // ---- quem não registra ----
  for (const quem of ["area", "local", "soVer"]) {
    const s = await abrir(quem, "notebook");
    ok(!(await textoTela(s.page)).includes(BOTAO) && !pedidos(s.api, JA).length, `${quem}: sem o botão`);
    await fechar(s, `sem os blocos (${quem})`);
  }
};
