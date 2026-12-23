// cortes.js — o medidor de corte do celular (#163; a regra dele de 11/12/2026: toda função do notebook vai ao celular, e nada sai cortado na tela
// pequena). Mede, dentro do #financeiroRaiz, o que passa da borda da tela e o texto que some em reticências, fora das fileiras que rolam de lado
// (as pílulas e as tabelas largas rolam de propósito). Usado pelas provas do Financeiro a 360, 390 e 412 px.
"use strict";

const cortes = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth, achados = [];
  const rola = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; } return false; };
  for (const el of document.querySelectorAll("#financeiroRaiz *")) {
    if (!el.getClientRects().length || el.closest(".sv-escondido")) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) continue;   // o que está escondido de propósito (o campo do arquivo, o texto só para o leitor de tela)
    if (r.width && (r.right > w + 1 || r.left < -1) && !rola(el)) achados.push(`fora da tela: ${el.tagName} ${el.textContent.trim().slice(0, 30)}`);
    if (getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) achados.push(`reticências: ${el.textContent.trim().slice(0, 40) || `${el.tagName} ${el.type || ""} ${el.value || el.className}`}`);
  }
  return achados.slice(0, 6);
});

/** a prova: nada cortado na tela que está aberta */
async function semCortes(ok, page, rotulo) {
  const c = await cortes(page);
  ok(!c.length, `${rotulo}: nada cortado`, c);
}

module.exports = { cortes, semCortes };
