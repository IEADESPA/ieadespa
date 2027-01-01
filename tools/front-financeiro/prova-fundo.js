// prova-fundo.js — o fundo escurecido da busca do alto e dos avisos (issue #379, 01/01/2027) no Edge sem tela, com a CSP final. Chamada pelo navegador.js
// (SO=fundo). Aqui todo clique é de VERDADE (o mouse a 1280, o toque a 768 e a 360): o clique por código acerta o botão mesmo com outra camada por cima, e
// foi assim que as outras provas não viram o fundo cobrir o painel. Confere também os outros painéis com fundo: o menu do celular, a ajuda, a janela e o
// trocar de congregação. Na versão de antes (APP=<a pasta app dela>), o resultado, o aviso e o X caem no fundo.
"use strict";
const fs = require("fs");
const path = require("path");

const BUSCA = [
  { tipo: "Lançamento", titulo: "Termo nº 123", subtitulo: "Vila Teste — R$ 50,00", aba: "financeiro", tela: "lancamentos" },
  { tipo: "Fornecedor", titulo: "Papelaria de Teste", subtitulo: "00.000.000/0000-00", aba: "financeiro" }
];
const TELAS = [["notebook", "mouse"], ["tablet-768", "toque"], ["celular-360", "toque"]];

module.exports = async function provarFundo(f) {
  const { abrir, fechar, ok, calmo, espera, textoTela } = f;
  const FOTOS = process.env.FOTOS || "";

  for (const [disp, modo] of TELAS) {
    const s = await abrir("geral", disp, { busca: BUSCA }), { page } = s;
    if (disp === "tablet-768") await page.setViewport({ width: 768, height: 1024, hasTouch: true });
    const gravou = [];
    page.on("request", (r) => { if (r.method() === "PUT") gravou.push(new URL(r.url()).pathname); });
    const foto = async (nome) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, `379-${nome}-${disp}.png`) }); } };
    const apertar = async (x, y) => { if (modo === "mouse") await page.mouse.click(x, y); else await page.touchscreen.tap(x, y); await espera(450); await calmo(page); };
    // o 1º à vista do seletor (com o texto, se vier): diz quem está no meio dele e aperta ali
    const tocar = async (seletor, texto) => {
      const p = await page.evaluate((seletor, texto) => {
        const el = [...document.querySelectorAll(seletor)].find((e) => e.getClientRects().length && (!texto || e.textContent.includes(texto)));
        if (!el) return null;
        el.scrollIntoView({ block: "nearest" });
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 20), a = document.elementFromPoint(x, y);
        return { x, y, recebe: el.contains(a), por: a && (a.id || a.className || a.tagName) };
      }, seletor, texto || "");
      if (!p) return { recebe: false, por: "não está na tela" };
      await apertar(p.x, p.y);
      return p;
    };
    const estado = () => page.evaluate(() => {
      const v = (id) => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0; };
      return { busca: v("painelBuscaGlobal"), avisos: v("painelNotificacoes"), fundo: v("fundoPainelLado"), menu: v("fundoMenuCelular"), ajuda: v("painelAjuda"), nova: v("abaFinancas"),
        tarefas: v("subAbaMeuTarefas") || /Minhas tarefas/i.test((document.querySelector(".conteudo") || {}).innerText || "") };
    });
    const inicio = async () => { await page.evaluate(() => { fecharPaineisLado(); sairDoModulo(); }); await calmo(page); };
    const abrirBusca = async () => {
      await inicio();
      await tocar("#campoBuscaGlobal, #btnBuscaCelular");
      await page.evaluate(() => { document.getElementById("campoBuscaLado").value = ""; });
      await page.keyboard.type("teste");
      await espera(700); await calmo(page);
    };
    const abrirAvisos = async () => { await inicio(); await tocar("#btnSino"); };

    // ---- a busca ----
    await abrirBusca();
    let e = await estado();
    ok(e.busca && e.fundo, `${disp}: a busca do alto abre o painel e o fundo`, e);
    await foto("busca");
    let p = await tocar("#resultadosBuscaGlobal .item-notificacao", "Termo nº 123");
    e = await estado();
    ok(p.recebe, `${disp}: o resultado da busca recebe o ${modo}`, p);
    ok(e.nova && !e.busca && !e.fundo && /lança por uma congregação/.test(await textoTela(page)), `${disp}: e abre a tela dele`, e);
    await abrirBusca();
    await page.keyboard.press("Enter"); await espera(450); await calmo(page);
    e = await estado();
    ok(e.nova && !e.busca && !e.fundo, `${disp}: o Enter abre o primeiro resultado`, e);
    await abrirBusca();
    p = await tocar("#painelBuscaGlobal [aria-label=Fechar]");
    e = await estado();
    ok(p.recebe && !e.busca && !e.fundo, `${disp}: o X fecha a busca`, { ...p, ...e });

    // ---- os avisos ----
    await abrirAvisos();
    e = await estado();
    ok(e.avisos && e.fundo, `${disp}: o sino abre os avisos e o fundo`, e);
    await foto("avisos");
    gravou.length = 0;
    p = await tocar("#listaNotificacoes .item-notificacao:not(.item-resolver) .titulo-notificacao");
    e = await estado();
    ok(p.recebe && e.avisos && gravou.some((c) => /^\/api\/notificacoes\/\d+$/.test(c)), `${disp}: o aviso recebe o ${modo} e é marcado como lido, com o painel aberto`, { ...p, ...e, gravou });
    await abrirAvisos();
    p = await tocar("#btnFiltrosAvisos");
    ok(p.recebe && await page.evaluate(() => document.getElementById("btnFiltrosAvisos").getAttribute("aria-expanded") === "true"), `${disp}: o filtro dos avisos abre`, p);
    await abrirAvisos();
    p = await tocar("#listaNotificacoes .item-resolver");
    e = await estado();
    ok(p.recebe && !e.avisos && !e.fundo && e.tarefas, `${disp}: a tarefa do sino abre as Minhas tarefas`, { ...p, ...e });
    await abrirAvisos();
    p = await tocar("#painelNotificacoes [aria-label=Fechar]");
    e = await estado();
    ok(p.recebe && !e.avisos && !e.fundo, `${disp}: o X fecha os avisos`, { ...p, ...e });

    // ---- o fundo: cobre o menu e a barra do alto, e tocar nele fecha (a 360 o painel ocupa a tela toda) ----
    if (disp !== "celular-360") {
      for (const [nome, abrirEle] of [["a busca", abrirBusca], ["os avisos", abrirAvisos]]) {
        for (const [onde, x, y] of [["no menu", 20, 300], ["na barra do alto", 250, 30], ["na página", 290, 500]]) {
          await abrirEle();
          const por = await page.evaluate((x, y) => (document.elementFromPoint(x, y) || {}).id, x, y);
          await apertar(x, y);
          e = await estado();
          ok(por === "fundoPainelLado" && !e.busca && !e.avisos && !e.fundo, `${disp}: com ${nome}, tocar fora (${onde}) fecha`, { por, ...e });
        }
      }
    }
    await inicio();
    ok(await page.evaluate(() => { const c = document.querySelector(".cabecalho-secretaria"); return getComputedStyle(c).zIndex === "30" && !document.getElementById("fundoPainelLado").getClientRects().length; }),
      `${disp}: fechado o painel, a barra do alto volta à camada dela e o fundo some`);

    // ---- os outros painéis com fundo ----
    if (await page.evaluate(() => document.getElementById("btnMenuCelular").getClientRects().length > 0)) {
      p = await tocar("#btnMenuCelular");
      e = await estado();
      ok(e.menu, `${disp}: o menu do celular abre com o fundo dele`, { ...p, ...e });
      const lado = await page.evaluate(() => { const r = document.querySelector(".sidebar").getBoundingClientRect(); return r.right; });
      const livre = await page.evaluate((x) => (document.elementFromPoint(x, 400) || {}).id, lado + 20);
      const dentro = await page.evaluate(() => !!(document.elementFromPoint(40, 200) || document.body).closest(".sidebar"));
      await apertar(lado + 20, 400);
      e = await estado();
      ok(dentro && livre === "fundoMenuCelular" && !e.menu, `${disp}: o menu recebe o ${modo}, e tocar fora fecha`, { dentro, livre, ...e });
    }
    await page.evaluate(() => { confirmarAcao("Janela de teste"); }); await espera(300);
    const jan = await page.evaluate(() => { const b = [...document.querySelectorAll("#modalOverlay button")].filter((x) => x.getClientRects().length); return b.map((x) => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }); });
    ok(jan.length > 0 && jan.every(Boolean), `${disp}: os botões da janela recebem o ${modo}`, jan);
    p = await tocar("#modalOverlay button");
    ok(await page.evaluate(() => document.getElementById("modalOverlay").classList.contains("escondido")), `${disp}: e fecham a janela`, p);
    await page.evaluate(() => { entrarModulo("financeiro"); abrirFinanceiroSvelte({ tela: "lancamentos" }); }); await calmo(page);
    if (await page.evaluate(() => document.getElementById("btnAjuda").getClientRects().length > 0)) {
      await tocar("#btnAjuda");
      const aj = await page.evaluate(() => { const a = document.getElementById("painelAjuda"), r = a.getBoundingClientRect(); return { aberta: r.height > 0, recebe: a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
      ok(aj.aberta && aj.recebe, `${disp}: a ajuda abre por cima da página`, aj);
      await tocar("#btnAjuda");
    }
    p = await tocar("#financeiroRaiz button", "Trocar");
    // no celular ele é a tela inteira, sem fundo
    const troca = await page.evaluate(() => { const d = document.querySelector("#financeiroRaiz [role=dialog], #financeiroRaiz .folha-cel"); if (!d) return null;
      const r = d.getBoundingClientRect(); return { recebe: d.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 30)), veu: !!document.querySelector("#financeiroRaiz .veu") }; });
    ok(p.recebe && troca && troca.recebe, `${disp}: o trocar de congregação recebe o ${modo}`, { ...p, troca });
    if (troca && troca.veu) {
      await apertar(5, 400);
      ok(await page.evaluate(() => !document.querySelector("#financeiroRaiz [role=dialog]")), `${disp}: e tocar fora dele fecha`);
    }
    await fechar(s, `o fundo, ${disp}`);
  }
};
