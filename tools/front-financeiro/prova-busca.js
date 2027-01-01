// prova-busca.js — a busca do alto e o Financeiro (issue #317) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=busca). O lançamento
// achado abre Finanças › Lançamentos, a tela nova, saindo do Início, de dentro de Finanças ou da tela antiga; o fornecedor, que não tem tela nova, abre a
// antiga direto na lista de fornecedores. Na versão de antes (APP=<a pasta app dela>), o lançamento cai na tela antiga.
// Issue #321 (01/01/2027): o lançamento do Financeiro novo, achado pelo recibo, abre a folha certa, no mês e na congregação dela, em cada nível, com a tela
// já aberta ou não; a volta é para a planilha de agora, e o que se digitou e não se salvou não se perde sem aviso.
"use strict";
const fs = require("fs");
const path = require("path");

const BUSCA = [
  { tipo: "Fornecedor", titulo: "Papelaria de Teste", subtitulo: "00.000.000/0000-00", aba: "financeiro" },
  { tipo: "Lançamento", titulo: "Termo nº 123", subtitulo: "Vila Teste — R$ 50,00", aba: "financeiro", tela: "lancamentos" }
];
// os recibos de dados-lancamentos.js (Vila Nova, dezembro de 2026)
const RECIBO = (folha, valor, quem) => ({ tipo: "Lançamento", titulo: `Recibo nº ${folha.toLocaleString("pt-BR")}`, subtitulo: `${quem ? `${quem} · ` : ""}Vila Nova · dezembro de 2026 · ${valor}`,
  aba: "financeiro", tela: "lancamentos", congregacaoId: 2, mes: "2026-12", folha });
const RECIBOS = [RECIBO(70167, "R$ 410,00", "Ana Beatriz Moreira"), RECIBO(70165, "R$ 320,00 + R$ 30,00", "Maria Oliveira"), RECIBO(70161, "falta o nome e o valor")];

module.exports = async function provarBusca(f) {
  const { abrir, fechar, ok, calmo, espera, textoTela, pedidos } = f;
  const FOTOS = process.env.FOTOS || "";
  const buscar = async (s, titulo) => {
    await s.page.evaluate(() => { abrirPainelBusca(); if (buscaSoModulo) alternarBuscaSoModulo(); document.getElementById("campoBuscaLado").value = "teste"; return executarBuscaGlobal("teste"); });
    // com o mouse, no meio do resultado: o clique por código não vê o fundo escurecido, que cobria o painel
    const onde = await s.page.evaluate((t) => {
      const el = [...document.querySelectorAll("#resultadosBuscaGlobal .item-notificacao")].find((x) => x.textContent.includes(t));
      if (!el) return null;
      el.scrollIntoView({ block: "nearest" });
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return { x, y, livre: el.contains(document.elementFromPoint(x, y)) };
    }, titulo);
    const achou = !!onde && onde.livre;
    if (onde) await s.page.mouse.click(onde.x, onde.y);
    await espera(400);
    await calmo(s.page);
    return achou;
  };
  const visiveis = (s) => s.page.evaluate(() => {
    const v = (id) => { const e = document.getElementById(id); return !!e && e.offsetParent !== null; };
    return { nova: v("abaFinancas"), antiga: v("abaFinanceiro"), sub: subAbaFinanceiroAtual, painel: v("painelBuscaGlobal") };
  });

  for (const disp of ["notebook", "celular"]) {
    const s = await abrir("geral", disp, { busca: BUSCA });
    for (const [de, sair] of [
      ["do Início", () => sairDoModulo()],
      ["de dentro de Finanças", () => entrarModulo("financeiro")],
      ["da tela antiga", () => mostrarAbaSecretaria("financeiro")]
    ]) {
      await s.page.evaluate(sair);
      await calmo(s.page);
      ok(await buscar(s, "Termo nº 123"), `${disp}, ${de}: a busca mostra o lançamento`);
      const r = await visiveis(s);
      const texto = await textoTela(s.page);
      ok(r.nova && !r.antiga && !r.painel, `${disp}, ${de}: o lançamento abre o Financeiro novo, não a tela antiga`, r);
      ok(/lança por uma congregação/.test(texto), `${disp}, ${de}: a tela é a de Lançamentos`, texto.slice(0, 160));
    }
    if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await s.page.screenshot({ path: path.join(FOTOS, `busca-lancamento-${disp}.png`) }); }
    ok(await buscar(s, "Papelaria de Teste"), `${disp}: a busca mostra o fornecedor`);
    const r = await visiveis(s);
    ok(r.antiga && !r.nova && r.sub === "saidas", `${disp}: o fornecedor abre a lista de fornecedores da tela antiga (não há nova)`, r);
    if (FOTOS) await s.page.screenshot({ path: path.join(FOTOS, `busca-fornecedor-${disp}.png`) });
    // o painel dos avisos é irmão do da busca: fica por cima do fundo escurecido, e tocar no fundo fecha
    await s.page.evaluate(() => sairDoModulo()); await calmo(s.page);
    await s.page.evaluate(() => alternarPainelNotificacoes()); await espera(400);
    const avisos = await s.page.evaluate(() => {
      const p = document.getElementById("painelNotificacoes"), r = p.getBoundingClientRect(), x = p.querySelector("[aria-label=Fechar]").getBoundingClientRect();
      const em = (a, b) => document.elementFromPoint(a, b);
      return { meio: p.contains(em(r.left + r.width / 2, r.top + r.height / 2)), fechar: p.contains(em(x.left + x.width / 2, x.top + x.height / 2)), menu: r.left > 0 ? em(20, 300).id : "fundoPainelLado",
        alto: r.left > 0 ? em(r.left - 40, 20).id : "fundoPainelLado" };
    });
    ok(avisos.meio && avisos.fechar, `${disp}: o painel dos avisos recebe o toque`, avisos);
    ok(avisos.menu === "fundoPainelLado" && avisos.alto === "fundoPainelLado", `${disp}: o fundo escurecido cobre o menu e a barra do alto`, avisos);
    if (disp === "notebook") await s.page.mouse.click(20, 300); else await s.page.evaluate(() => fecharPaineisLado());
    ok(await s.page.evaluate(() => document.getElementById("painelNotificacoes").style.display === "none" && !document.getElementById("fundoPainelLado").classList.contains("visivel")), `${disp}: tocar no fundo fecha o painel`);
    await fechar(s, `a busca, ${disp}`);
  }

  // ================= #321: o lançamento novo abre a folha dele =================
  const P = "/api/financeiro/lancamentos";
  const estado = (s) => s.page.evaluate(() => {
    const clicada = document.querySelector("#financeiroRaiz .clicada[data-folha], #financeiroRaiz [data-folha][aria-expanded=true]");
    const a = document.activeElement, r = clicada && clicada.getBoundingClientRect();
    return { folha: clicada && clicada.getAttribute("data-folha"), naTela: !!r && r.top >= 0 && r.bottom <= window.innerHeight, foco: a && (a.getAttribute("data-folha") || a.getAttribute("data-quem")),
      topo: (document.getElementById("tituloModulo") || {}).textContent || "", trilha: (document.querySelector(".trilha, #trilhaTopo, #caminhoTopo") || {}).innerText || "" };
  });
  const ultimaPlanilha = (s) => { const l = pedidos(s.api, P, "GET"); return l.length ? l[l.length - 1].busca : null; };
  const foto = async (s, nome) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await s.page.screenshot({ path: path.join(FOTOS, `${nome}.png`) }); } };
  for (const nivel of ["local", "area", "geral", "soVer"]) {
    for (const disp of ["notebook", "celular-360"]) {
      const s = await abrir(nivel, disp, { busca: RECIBOS });
      const rot = `#321 ${nivel}, ${disp}`;
      await s.page.evaluate(() => sairDoModulo());
      await calmo(s.page);
      if (nivel === "local") {
        await s.page.evaluate(() => { abrirPainelBusca(); document.getElementById("campoBuscaLado").value = "70.16"; return executarBuscaGlobal("70.16"); });
        await espera(400);
        await foto(s, `321-busca-${disp}`);
        await s.page.evaluate(() => fecharPaineisLado());
      }
      ok(await buscar(s, "Recibo nº 70.167"), `${rot}: a busca mostra o recibo`);
      let e = await estado(s), b = ultimaPlanilha(s);
      ok(b && b.congregacaoId === "2" && b.mes === "2026-12", `${rot}: pede a planilha da congregação e do mês da folha`, b);
      ok(e.folha === "70167" && e.naTela && e.foco === "70167", `${rot}: a folha abre à vista, com o cursor nela`, e);
      ok((await textoTela(s.page)).includes("Ana Beatriz Moreira"), `${rot}: é a folha da pessoa achada`);
      await foto(s, `321-folha-${nivel}-${disp}`);
      // com a tela já aberta, outra folha
      ok((await buscar(s, "Recibo nº 70.165")) && (await estado(s)).folha === "70165", `${rot}: com a tela aberta, outra busca troca de folha`, await estado(s));
      if (nivel === "local") {
        await buscar(s, "Recibo nº 70.161");
        e = await estado(s);
        ok(disp === "notebook" ? e.foco === "70161" : (await textoTela(s.page)).includes("70.161"), `${rot}: a que espera o nome recebe o cursor`, e);
      }
      await fechar(s, rot);
    }
  }
  {
    const s = await abrir("local", "notebook", { busca: RECIBOS });
    await s.page.evaluate(() => sairDoModulo());
    await calmo(s.page);
    await buscar(s, "Recibo nº 70.167");
    ok(/Lançamentos[\s\S]*Recibo nº 70\.167/.test(await s.page.evaluate(() => document.body.innerText)), "#321 o caminho do topo diz o recibo aberto");
    // o menu (Lançamentos) volta à planilha de agora
    await s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroMenuRaiz button, #financeiroMenuRaiz a")].find((x) => x.textContent.trim() === "Lançamentos"); b.click(); });
    await calmo(s.page); await espera(200);
    let b = ultimaPlanilha(s), e = await estado(s);
    ok(b && !b.mes && !e.folha, "#321 o menu volta à planilha de agora, sem a folha aberta", { b, e });
    // com uma folha digitada e não salva, a busca avisa antes
    await s.page.evaluate(() => document.querySelector('#financeiroRaiz [data-quem="70171"]').focus());
    await s.page.keyboard.type("Paulo Teste");
    const antes = pedidos(s.api, P, "GET").length;
    await buscar(s, "Recibo nº 70.167");
    let t = await textoTela(s.page);
    ok(t.includes("Há 1 folha digitada e não salva.") && pedidos(s.api, P, "GET").length === antes, "#321 com folha digitada e não salva, avisa antes de trocar", t.slice(0, 300));
    await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button")].find((x) => x.textContent.trim() === "Descartar e trocar").click());
    await calmo(s.page); await espera(300);
    ok((await estado(s)).folha === "70167", "#321 descartado, a folha achada abre", await estado(s));
    await fechar(s, "#321, a volta e o que se digitou");
  }
};
