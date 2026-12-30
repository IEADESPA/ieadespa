// prova-ordem.js — o seletor das congregações do Financeiro na ordem do número (issue #332) no Edge sem tela, com a CSP final. Chamada pelo
// navegador.js (SO=ordem). A lista chega embaralhada: a tela mostra a atual no alto e o resto em 1, 2, 3 ... 11, com a marca de atenção no lugar de cada
// uma, e a sem número no fim; o "e mais" diz quantas das escondidas precisam de atenção; a Área 2 vem antes da Área 10. Na versão de antes (APP=<a pasta app dela>), as que precisam sobem e o resto sai 1, 10, 11, 2.
"use strict";
const fs = require("fs");
const path = require("path");

const c = (id, nome, area, tom = "ok", numero = undefined) => ({ id, nome, ...(numero ? { numero } : {}), area, situacao: { texto: tom === "ok" ? "em dia" : "1 folha sem destino", tom } });
const LISTA = [c(11, "11 - Nova Jerusalém", "Área 2", "pend"), c(50, "Sem Número", "Área 2", "pend"), c(10, "10 - Filadélfia", "Área 2"), c(1, "1 - Sede", "Área 2"), c(2, "2 - Cristo Rei", "Área 2"),
  c(5, "Monte Sião", "Área 2", "pend", 5), c(3, "3 - Betel", "Área 2"), c(20, "20 - Maranata", "Área 10"), c(21, "21 - Peniel", "Área 1")];

module.exports = async function provarOrdem(f) {
  const { abrir, fechar, ok, calmo, espera } = f;
  const FOTOS = process.env.FOTOS || "";
  const nomes = (page) => page.evaluate(() => [...document.querySelectorAll("button.cong .nome")].map((x) => x.childNodes[0] && x.textContent.split(" · ")[0].trim()));
  for (const [nivel, disp] of [["geral", "notebook"], ["geral", "celular"], ["area", "notebook"], ["area", "celular"]]) {
    const s = await abrir(nivel, disp, { congregacoes: nivel === "geral" ? LISTA : LISTA.filter((x) => x.area === "Área 2") });
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === "Lançamentos"); if (b) b.click(); });
    await calmo(s.page);
    await espera(400);
    const abriu = await s.page.evaluate(() => { const b = document.querySelector("button.troca"); if (b) b.click(); return !!b; });
    await espera(300);
    ok(abriu, `${nivel}, ${disp}: o seletor abre`);
    // a lista curta mostra as primeiras; "ver todas" abre o resto
    const areas = await s.page.evaluate(() => (document.body.innerText.match(/Área \d+/g) || []));
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /^(\+|Ver tod|mais )/i.test(x.textContent.trim())); if (b) b.click(); });
    await espera(200);
    const lista = await nomes(s.page);
    const mais = await s.page.evaluate(() => { const b = document.querySelector("button.mais"); return b ? b.textContent.trim() : null; });
    ok(mais === `e mais ${nivel === "geral" ? 3 : 1} · 1 precisa de atenção ›`, `${nivel}, ${disp}: o "e mais" diz quantas das escondidas precisam`, mais);
    const agora = await s.page.evaluate(() => { const e = document.querySelector("button.cong.ativa .nome"); return e ? e.textContent.split(" · ")[0].trim() : null; });
    const NA_ORDEM = ["1 - Sede", "2 - Cristo Rei", "3 - Betel", "Monte Sião", "10 - Filadélfia", "11 - Nova Jerusalém", "Sem Número"];
    const esperada = agora ? [agora, ...NA_ORDEM.filter((n) => n !== agora)] : NA_ORDEM;
    ok(lista.length > 1 && JSON.stringify(lista) === JSON.stringify(esperada.slice(0, lista.length)), `${nivel}, ${disp}: a lista na ordem do número (${lista.length} de 7)`, lista);
    const marcas = await s.page.evaluate(() => [...document.querySelectorAll("button.cong")].filter((x) => x.querySelector(".ponto.pend")).map((x) => x.querySelector(".nome").textContent.split(" · ")[0].trim()));
    ok(marcas.includes("Monte Sião"), `${nivel}, ${disp}: a que precisa de atenção continua com a marca`, marcas);
    if (nivel === "geral" && areas.includes("Área 10")) ok(areas.lastIndexOf("Área 2") < areas.lastIndexOf("Área 10"), `${nivel}, ${disp}: a Área 2 antes da Área 10`, areas);
    if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await s.page.screenshot({ path: path.join(FOTOS, `ordem-${nivel}-${disp}.png`) }); }
    await fechar(s, `a ordem, ${nivel}, ${disp}`);
  }
};
