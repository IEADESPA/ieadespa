// prova-dois-cargos.js — issue #265: quem é da área e também é o tesoureiro de uma congregação dela (o perfil de área com `tesoureiroDe: 2`, Vila Nova)
// lança, liga o Pix e manda o repasse por essa congregação, e só por ela: nas outras da área, continua só acompanhando. Quem diz é o servidor
// (podeLancar, podeLigar e podeMandar de cada congregação); a regra dele está provada no jest (finDoisCargos.test.js). No notebook e no celular.
// Rodar: SO=doiscargos node tools/front-financeiro/navegador.js
"use strict";
const { semCortes } = require("./cortes.js");

module.exports = async function provarDoisCargos(f) {
  const { abrir, fechar, ok, calmo, pedidos, esperarPedido, textoTela, clicar } = f;
  const L = "/api/financeiro/lancamentos", D = "/api/financeiro/dizimo-digital", R = "/api/financeiro/repasses";
  const AGORA = "2026-12-03T11:30:00Z";

  // o item do menu (o grupo fechado abre antes) e a espera do pedido dele
  async function irMenu(s, rotulo, caminho) {
    const antes = pedidos(s.api, caminho).length;
    await s.page.evaluate(() => {
      const g = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes("Pessoas e repasses"));
      if (g && g.getAttribute("aria-expanded") === "false") g.click();
    });
    await calmo(s.page);
    await s.page.evaluate((r) => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r); if (b) b.click(); }, rotulo);
    const p = await esperarPedido(s.api, caminho, "GET", antes);
    await calmo(s.page);
    return !!p;
  }
  // a congregação pelo seletor do alto (o mesmo gesto da Geral e da área)
  async function escolher(s, nome, caminho) {
    await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
    await calmo(s.page);
    const antes = pedidos(s.api, caminho).length;
    await s.page.evaluate((n) => { const b = [...document.querySelectorAll("button.cong")].find((x) => x.textContent.includes(n)); if (b) b.click(); }, nome);
    const p = await esperarPedido(s.api, caminho, "GET", antes);
    await calmo(s.page);
    return p;
  }
  // a linha da lista da área (o jeito do celular nos Repasses)
  async function abrirDaLista(s, nome, caminho) {
    const antes = pedidos(s.api, caminho).length;
    await s.page.evaluate((n) => { const b = [...document.querySelectorAll("#financeiroRaiz button.lc, #financeiroRaiz button.fila")].find((x) => x.offsetParent !== null && x.textContent.includes(n)); if (b) b.click(); }, nome);
    const p = await esperarPedido(s.api, caminho, "GET", antes);
    await calmo(s.page);
    return p;
  }
  const campos = (page) => page.evaluate(() => document.querySelectorAll("#financeiroRaiz [data-quem]").length);
  const botao = (page, rotulo) => page.evaluate((r) => [...document.querySelectorAll("#financeiroRaiz button")].some((b) => b.offsetParent !== null && b.textContent.replace(/\s+/g, " ").trim().startsWith(r)), rotulo);

  for (const disp of ["notebook", "celular"]) {
    // ---- os lançamentos: Vila Nova (a dele) e Cidade Jardim (só da área) ----
    let s = await abrir("area", disp, { tesoureiroDe: 2 });
    ok(await irMenu(s, "Lançamentos", `${L}/area`), `dois cargos ${disp}: "Lançamentos" abre a lista da área`);
    let p = await escolher(s, "Vila Nova", L);
    let t = await textoTela(s.page);
    ok(p && p.busca.congregacaoId === "2" && await campos(s.page) > 0 && !t.includes("a área acompanha"), `dois cargos ${disp}: em Vila Nova, a planilha dele, com os campos de lançar`, t.slice(0, 300));
    ok(t.includes("Lançando por Vila Nova"), `dois cargos ${disp}: o seletor diz "Lançando por Vila Nova"`, t.slice(0, 300));
    if (disp === "celular") await semCortes(ok, s.page, "dois cargos celular: a planilha de Vila Nova");
    p = await escolher(s, "Cidade Jardim", L);
    t = await textoTela(s.page);
    ok(p && p.busca.congregacaoId === "3" && await campos(s.page) === 0 && t.includes("Vendo Cidade Jardim") && !t.includes("Lançar a 70"),
      `dois cargos ${disp}: em Cidade Jardim, só acompanha (sem campo para digitar)`, t.slice(0, 300));
    await fechar(s, `dois cargos, os lançamentos (${disp})`);

    // ---- o dízimo por Pix: liga o da congregação dele ----
    s = await abrir("area", disp, { tesoureiroDe: 2, pix: "trava" });
    await irMenu(s, "Lançamentos", `${L}/area`);
    await escolher(s, "Vila Nova", L);
    const d0 = pedidos(s.api, D).length;
    await clicar(s.page, disp === "celular" ? "Ligar" : "Ligar agora");
    const pd = await esperarPedido(s.api, D, "GET", d0);
    await calmo(s.page);
    t = await textoTela(s.page);
    ok(pd && pd.busca.congregacaoId === "2" && t.includes("José Carvalho") && !t.includes("a área acompanha") && await botao(s.page, "Ligar"),
      `dois cargos ${disp}: nos Dízimos por Pix de Vila Nova, dá para ligar`, t.slice(0, 500));
    await fechar(s, `dois cargos, os Dízimos por Pix (${disp})`);

    // ---- o repasse: manda o de Vila Nova; o de Cidade Jardim, só acompanha ----
    s = await abrir("area", disp, { tesoureiroDe: 2, repasse: "local", agora: AGORA });
    ok(await irMenu(s, "Repasses da área", `${R}/area`), `dois cargos ${disp}: "Repasses da área" abre a lista da área`);
    p = await (disp === "celular" ? abrirDaLista : escolher)(s, "Vila Nova", R);
    t = await textoTela(s.page);
    ok(p && p.busca.congregacaoId === "2" && await botao(s.page, "Mandar para a Geral conferir"), `dois cargos ${disp}: em Vila Nova, o botão de mandar o repasse`, t.slice(0, 500));
    if (disp === "celular") await semCortes(ok, s.page, "dois cargos celular: o repasse de Vila Nova");
    const m0 = pedidos(s.api, `${R}/mandar`, "POST").length;
    await clicar(s.page, "Mandar para a Geral conferir");
    const m = await esperarPedido(s.api, `${R}/mandar`, "POST", m0);
    await calmo(s.page);
    ok(m && m.corpo.congregacaoId === 2, `dois cargos ${disp}: o repasse mandado é o de Vila Nova`, m && m.corpo);
    // no celular, a seta do alto volta à lista da área
    if (disp === "celular") { await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click()); await calmo(s.page); p = await abrirDaLista(s, "Cidade Jardim", R); }
    else p = await escolher(s, "Cidade Jardim", R);
    t = await textoTela(s.page);
    ok(p && p.busca.congregacaoId === "3" && !(await botao(s.page, "Mandar para a Geral conferir")) && !t.includes("Quanto vai levar"), `dois cargos ${disp}: em Cidade Jardim, sem mandar`, t.slice(0, 500));
    await fechar(s, `dois cargos, o repasse (${disp})`);
  }
};
