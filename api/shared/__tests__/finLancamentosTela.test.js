// A tela de Lançamentos (front/src/financeiro/lancamentos.ts, carregado direto, sem os tipos, como em finRelatorioSistemaTela.test.js): quem vê
// o "Corrigir" na folha lançada que se clica. #159 (16/12/2026): com o mês reaberto pelo Conselho Fiscal, a Tesouraria Geral corrige a folha que já
// foi num repasse aceito (o servidor marca a linha: `corrigivel`); a congregação, a área e quem só vê, não. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  return vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ podeCorrigirFolha })`, { pedir, qs });
}
const T = carregar();
const linha = (o = {}) => ({ folha: 70054, bloco: 1401, situacao: "lancada", tipo: "DIZIMO", forma: "ESPECIE", valor: 20000, ...o });

describe("#159: o Corrigir da folha lançada", () => {
  test("no mês que ainda se lança, quem lança corrige (como antes)", () => {
    expect(T.podeCorrigirFolha(linha(), true)).toBe(true);
  });
  test("no mês que já não se lança, só a folha que o servidor marcou (a Geral, com o mês reaberto)", () => {
    expect(T.podeCorrigirFolha(linha({ corrigivel: true }), false)).toBe(true);
    expect(T.podeCorrigirFolha(linha(), false)).toBe(false);
    expect(T.podeCorrigirFolha(linha({ corrigivel: false }), false)).toBe(false);
  });
  test("a tela passa pela regra e guarda quem só vê", () => {
    const tela = fs.readFileSync(path.join(PASTA, "telas", "Lancamentos.svelte"), "utf8");
    expect(tela).toContain("pode={!soVe && podeCorrigirFolha(clicada, lancavel)}");
  });
});
