// alcance.js — roda DENTRO da página (page.evaluate): diz, de cada tabela à vista, as células e os botões que o dedo não alcança (#305). O alvo que
// passa da caixa é alcançável quando alguma caixa em volta rola de lado; é inalcançável quando a caixa corta (overflow: hidden) ou quando ele passa da
// tela sem nada que role. Rolar a tela inteira (a .conteudo) também é defeito: a página não pode andar para o lado (`pagina`, em px).
"use strict";
module.exports = function medirAlcance() {
  const largura = window.innerWidth;
  const visivel = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const nome = (el) => el.id ? `#${el.id}` : el.tagName.toLowerCase() + [...el.classList].filter((c) => !c.startsWith("svelte-")).map((c) => `.${c}`).join("");
  const limpo = (t) => (t || "").replace(/\s+/g, " ").trim();
  /** null = alcança; senão, o motivo */
  function motivo(alvo) {
    let { left, right } = alvo.getBoundingClientRect();
    for (let p = alvo.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const rola = getComputedStyle(p).overflowX;
      if (rola === "visible") continue;
      const caixa = p.getBoundingClientRect();
      if (right <= caixa.right + 1 && left >= caixa.left - 1) continue;
      // de 1 px: o texto é só para o leitor de tela (o cabeçalho das cartas, que no celular vira o rótulo de cada célula)
      if (rola === "hidden" || rola === "clip") return caixa.width <= 2 ? null : `cortado por ${nome(p)}`;
      left = caixa.left; right = caixa.right;   // rola até aparecer dentro da caixa: daqui para fora vale a caixa
    }
    return right > largura + 1 || left < -1 ? "passa da tela" : null;
  }
  const tabelas = [...document.querySelectorAll("table, [role=table], [role=grid]")].filter(visivel).map((t) => {
    const ruins = [];
    for (const alvo of t.querySelectorAll("th, td, button, a, input, select, [role=cell], [role=columnheader]")) {
      const r = alvo.getBoundingClientRect();
      if (!visivel(alvo) || r.width <= 2 || r.height <= 2) continue;   // o texto só para o leitor de tela
      const porque = motivo(alvo);
      if (porque) ruins.push(`"${limpo(alvo.textContent || alvo.value).slice(0, 30)}" ${porque}`);
    }
    const dono = t.closest("[id]");
    return { tabela: nome(t), dono: dono ? `#${dono.id}` : "", cabecalho: limpo([...t.querySelectorAll("th")].map((x) => limpo(x.textContent)).join(" | ")).slice(0, 120), ruins };
  });
  const conteudo = document.querySelector(".conteudo");
  const pagina = Math.max(document.documentElement.scrollWidth - largura, conteudo ? conteudo.scrollWidth - conteudo.clientWidth : 0);
  return { tabelas, pagina };
};
