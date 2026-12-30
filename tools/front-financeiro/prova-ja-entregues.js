// prova-ja-entregues.js — os blocos que já estavam com a congregação (#316) no Edge sem tela, com a CSP final. Chamada pelo navegador.js
// (SO=jaentregues). A tela que os registrava foi reprovada (30/12/2026): nenhuma porta para ela. O bloco registrado antes continua certo nas folhas, no
// livro e no lote novo que o cerca. No notebook e no celular (360, 390 e 412). Com FOTOS=<pasta>, as fotos do construído.
"use strict";
const fs = require("fs");
const path = require("path");
const { semCortes: semCortesDe } = require("./cortes.js");

module.exports = async function provarJaEntregues(f) {
  const { abrir, fechar, ok, calmo, espera, textoTela, clicar, infoFolha } = f;
  const FOTOS = process.env.FOTOS || "";
  async function foto(page, nome) {
    if (!FOTOS) return;
    fs.mkdirSync(FOTOS, { recursive: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await espera(900);   // o menu do lado termina de abrir
    await page.screenshot({ path: path.join(FOTOS, `${nome}.png`) });
  }
  const semCortes = (page, rotulo) => semCortesDe(ok, page, rotulo);

  // a tela que registrava esses blocos foi reprovada (30/12/2026): nenhuma porta para ela, e o lote da gráfica continua
  for (const disp of ["notebook", "celular-360", "celular", "celular-412"]) {
    const s = await abrir("geral", disp);
    const botoes = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button, #financeiroRaiz a")].map((b) => b.textContent.replace(/\s+/g, " ").trim()));
    ok(!botoes.some((b) => b.includes("já estão na congregação")), `${disp}: o registro dos blocos que já estão na congregação não aparece`, botoes);
    ok(botoes.some((b) => b.includes("Cadastrar lote da gráfica")), `${disp}: o "Cadastrar lote da gráfica" continua`, botoes);
    await semCortes(s.page, `${disp}: a lista dos blocos`);
    await foto(s.page, `lista-${disp}`);
    await fechar(s, `${disp}: a lista dos blocos`);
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

};
