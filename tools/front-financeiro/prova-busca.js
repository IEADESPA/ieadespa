// prova-busca.js — a busca do alto e o Financeiro (issue #317) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=busca). O lançamento
// achado abre Finanças › Lançamentos, a tela nova, saindo do Início, de dentro de Finanças ou da tela antiga; o fornecedor, que não tem tela nova, abre a
// antiga direto na lista de fornecedores. Na versão de antes (APP=<a pasta app dela>), o lançamento cai na tela antiga.
"use strict";
const fs = require("fs");
const path = require("path");

const BUSCA = [
  { tipo: "Fornecedor", titulo: "Papelaria de Teste", subtitulo: "00.000.000/0000-00", aba: "financeiro" },
  { tipo: "Lançamento", titulo: "Termo nº 123", subtitulo: "Vila Teste — R$ 50,00", aba: "financeiro", tela: "lancamentos" }
];

module.exports = async function provarBusca(f) {
  const { abrir, fechar, ok, calmo, espera, textoTela } = f;
  const FOTOS = process.env.FOTOS || "";
  const buscar = async (s, titulo) => {
    await s.page.evaluate(() => { abrirPainelBusca(); if (buscaSoModulo) alternarBuscaSoModulo(); document.getElementById("campoBuscaLado").value = "teste"; return executarBuscaGlobal("teste"); });
    const achou = await s.page.evaluate((t) => {
      const el = [...document.querySelectorAll("#resultadosBuscaGlobal .item-notificacao")].find((x) => x.textContent.includes(t));
      if (el) el.click();
      return !!el;
    }, titulo);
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
    await fechar(s, `a busca, ${disp}`);
  }
};
