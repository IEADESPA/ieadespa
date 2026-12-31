// prova-totais-area.js — "Totais da área" (#330): o pastor de área vê, no mês, só quanto entrou e quanto saiu em cada congregação da área dele e o total, no notebook
// (1280) e no celular (360, 390 e 412). Rodar: SO=totais node tools/front-financeiro/navegador.js; com FOTOS=<pasta>, as fotos do construído.
"use strict";
const path = require("path");
const fs = require("fs");
const { semCortes } = require("./cortes.js");
const { AGORA_TOTAIS, NOMES } = require("./dados-totais-area.js");

module.exports = async function provarTotaisArea({ abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela, clicar }) {
  const T = "/api/financeiro/totais-area";
  const foto = async (page, nome) => {
    if (!process.env.FOTOS) return;
    fs.mkdirSync(process.env.FOTOS, { recursive: true });
    await page.screenshot({ path: path.join(process.env.FOTOS, `${nome}.png`) });
  };
  const menu = (page) => page.evaluate(() => [...document.querySelectorAll(".menu-mod .item")].map((b) => b.textContent.trim()));
  const linhas = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz tbody tr, #financeiroRaiz .lin-cel")].map((l) => l.textContent.replace(/\s+/g, " ").trim()));
  const escolherMes = async (s, rotulo) => {
    await s.page.evaluate(() => document.querySelector("#financeiroRaiz .mes-botao button").click());
    await calmo(s.page);
    const antes = pedidos(s.api, T).length;
    const opcoes = await s.page.evaluate((r) => {
      const o = [...document.querySelectorAll("#financeiroRaiz .mes-botao [role=option]")];
      const alvo = o.find((x) => x.textContent.trim() === r);
      if (alvo) (alvo.querySelector("button") || alvo).click();
      return o.map((x) => x.textContent.trim());
    }, rotulo);
    const p = await esperarPedido(s.api, T, "GET", antes);
    await calmo(s.page);
    return { opcoes, p };
  };

  for (const disp of ["notebook", "celular-360", "celular-390", "celular-412"]) {
    const n = `totais, ${disp}`;
    const s = await abrir("areaTotais", disp, { painel: true, agora: AGORA_TOTAIS });
    let t = await textoTela(s.page);
    ok(t.includes("Entrou em fevereiro") && t.includes("Saiu em fevereiro"), `${n}: Finanças abre nos totais do mês de hoje`, t.slice(0, 400));
    ok(JSON.stringify(await menu(s.page)) === JSON.stringify(["Totais da área"]), `${n}: o menu só tem "Totais da área"`, await menu(s.page));
    const { opcoes, p } = await escolherMes(s, "Janeiro de 2027");
    ok(JSON.stringify(opcoes) === JSON.stringify(["Fevereiro de 2027", "Janeiro de 2027"]), `${n}: os meses, do de hoje ao primeiro com movimento`, opcoes);
    ok(p && JSON.stringify(p.busca) === JSON.stringify({ mes: "2027-01" }), `${n}: pede só o mês, sem congregação`, p && p.busca);
    t = await textoTela(s.page);
    ok(t.includes("Entrou em janeiro") && t.includes("R$ 151.413,68") && t.includes("Saiu em janeiro") && t.includes("R$ 103.695,33"), `${n}: o total da área`, t.slice(0, 500));
    const l = await linhas(s.page);
    ok(l.length === NOMES.length && l.every((x, i) => x.startsWith(NOMES[i][0])), `${n}: as congregações na ordem do número`, l);
    ok(/R\$ 123\.456,78.*R\$ 98\.765,43/.test(l[2]) && /R\$ 0,00.*R\$ 0,00/.test(l[6]), `${n}: Entrou e Saiu de cada uma`, l);
    ok(t.includes("também as que a Geral pagou"), `${n}: o texto diz o que é o "Saiu"`, t.slice(-300));
    ok(!/undefined|NaN|null|dizimista|recibo/i.test(t), `${n}: nenhum texto quebrado, nem recibo ou dizimista`, t);
    const botoes = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button, #financeiroRaiz input, #financeiroRaiz a")].map((b) => b.textContent.trim()));
    ok(botoes.length === 1, `${n}: o único botão é o do mês (nada para lançar, corrigir ou autorizar)`, botoes);
    ok(s.api.estado.pedidos.every((x) => x.caminho === T && x.metodo === "GET"), `${n}: nenhuma outra leitura do Financeiro, nenhuma gravação`, s.api.estado.pedidos);
    if (disp !== "notebook") await semCortes(ok, s.page, n);
    await foto(s.page, `totais-area-${disp}`);
    await s.page.evaluate(() => { const c = document.querySelector(".conteudo"); if (c) c.scrollTop = c.scrollHeight; window.scrollTo(0, document.body.scrollHeight); });
    if (disp !== "notebook") await foto(s.page, `totais-area-${disp}-fim`);
    await fechar(s, n);
  }

  // as fotos para o responsável aprovar, sem o texto de ataque no nome
  if (process.env.FOTOS) {
    for (const disp of ["notebook", "celular"]) {
      const s = await abrir("areaTotais", disp, { painel: true, agora: AGORA_TOTAIS, paraAprovar: true });
      await escolherMes(s, "Janeiro de 2027");
      await foto(s.page, `aprovar-totais-area-${disp}`);
      await fechar(s, `a foto para aprovar, ${disp}`);
    }
  }

  for (const disp of ["notebook", "celular"]) {
    let s = await abrir("areaTotais", disp, { painel: true, agora: AGORA_TOTAIS, totaisFalha: true });
    let t = await textoTela(s.page);
    ok(t.includes("O servidor teve um problema agora.") && t.includes("Tentar de novo"), `totais, ${disp}: a falha diz o que houve, com "Tentar de novo"`, t);
    const antes = pedidos(s.api, T).length;
    await clicar(s.page, "Tentar de novo");
    ok(!!await esperarPedido(s.api, T, "GET", antes), `totais, ${disp}: "Tentar de novo" pede outra vez`);
    await fechar(s, `totais com falha, ${disp}`);
    s = await abrir("areaTotais", disp, { painel: true, agora: AGORA_TOTAIS, semCongregacao: true });
    t = await textoTela(s.page);
    ok(t.includes("Nenhuma congregação no seu alcance."), `totais, ${disp}: sem congregação, o aviso`, t);
    await fechar(s, `totais sem congregação, ${disp}`);
  }

  // os outros não ganham o item
  for (const perfil of ["geral", "area", "localDesp", "dirigente", "conselho"]) {
    const s = await abrir(perfil, "notebook", {});
    const m = await s.page.evaluate(() => { document.querySelectorAll(".menu-mod button.cab[aria-expanded=false]").forEach((b) => b.click()); return document.querySelector(".menu-mod").textContent; });
    await calmo(s.page);
    ok(!m.includes("Totais da área") && !(await menu(s.page)).includes("Totais da área"), `totais: ${perfil} não tem o item no menu`, await menu(s.page));
    await fechar(s, `totais, ${perfil}`);
  }
};
