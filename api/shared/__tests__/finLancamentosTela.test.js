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
  return vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ podeCorrigirFolha, semFolhaEmBranco })`, { pedir, qs });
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

// #187 (17/12/2026): a tela diz, antes da digitação, por que não se lança: a congregação sem bloco de recibo entregue (o recado de cada nível,
// com o caminho, nos mesmos textos dos blocos vazios, front/src/financeiro/vazios.ts) e, na produção antes da virada, o dia em que se começa
// (o servidor manda `lancaAPartirDe`). Dados de mentira.
describe("#187: por que não se lança", () => {
  const F = vm.runInNewContext(`${semTipos(path.join("..", "comum", "formato.ts"))}\n;({ numero, dataBr })`);
  const V = vm.runInNewContext(`${semTipos("vazios.ts")}\n;({ vazioDasFolhas, vazioDoLancar, comecoDosLancamentos })`, F);
  test("a congregação sem bloco: cada nível com o seu caminho", () => {
    expect(V.vazioDoLancar("local", "Vila Nova")).toEqual({
      titulo: "Vila Nova está sem bloco de recibo agora.",
      texto: "Para receber um bloco, fale com a Tesouraria Geral. Quando ele chegar, as folhas aparecem aqui."
    });
    // o portão do #193 (M3): sem nenhum bloco no sistema, o primeiro passo da Geral é o lote da gráfica (o do livro vazio e o do manual)
    expect(V.vazioDoLancar("geral", "Vila Nova")).toEqual({
      titulo: "Vila Nova está sem bloco de recibo agora.",
      texto: "Para entregar um bloco, use “Registrar saída”, no livro de entrada e saída (Blocos de recibo). Se ainda não há bloco no sistema, comece em “Cadastrar lote da gráfica”, na aba Blocos, e marque a chegada. Depois da entrega, as folhas aparecem aqui."
    });
    expect(V.vazioDoLancar("area", "Vila Nova")).toEqual({
      titulo: "Vila Nova está sem bloco de recibo agora.",
      texto: "Os blocos saem da Tesouraria Geral. Quando um chegar a esta congregação, as folhas dele aparecem aqui."
    });
  });
  test("quem só vê o Financeiro (#142) recebe o recado de quem acompanha, sem o caminho de quem entrega (o portão do #193, M1)", () => {
    const acompanha = V.vazioDoLancar("area", "Vila Nova");
    expect(V.vazioDoLancar("geral", "Vila Nova", true)).toEqual(acompanha);
    expect(V.vazioDoLancar("geral", "Vila Nova", true).texto).not.toMatch(/Registrar saída|lote da gráfica/);
  });
  test("o texto da congregação é o mesmo da aba Folhas do bloco, e a congregação Sede não se confunde com a Sede administrativa", () => {
    const folhas = V.vazioDasFolhas("local", { geral: false, congregacoes: 1, area: "Área 2", congregacao: "Vila Nova" });
    expect(V.vazioDoLancar("local", "Vila Nova")).toEqual(folhas);
    expect(V.vazioDoLancar("geral", "Sede").titulo).toBe("A congregação Sede está sem bloco de recibo agora.");
  });
  test("na produção antes da virada: o dia em que se começa, na data brasileira", () => {
    expect(V.comecoDosLancamentos("2027-01-01")).toEqual({ titulo: "Os lançamentos começam em 01/01/2027.", texto: "O que é de 2026 já está no saldo de abertura." });
  });
});

// #202 (o M4 do portão do #193): a aba Folhas marca qualquer folha livre da entrega, sem ordem. Com a última folha do bloco marcada (o bloco veio
// sem ela), a planilha vem sem a próxima folha, mas as de antes continuam em branco para digitar: a congregação tem bloco, e a tela não pode dizer
// "sem bloco de recibo agora". O mesmo com a exceção desfeita pela Geral no bloco cheio (uma folha para trás). Dados de mentira.
describe("#202: o recado \"sem bloco\" só quando não há folha em branco a digitar", () => {
  const lin = (folha, situacao) => ({ folha, bloco: 1403, situacao });
  test("sem a próxima folha e sem nenhuma em branco: sem bloco (nenhum entregue, ou o que tinha acabou)", () => {
    expect(T.semFolhaEmBranco({ proxima: null, linhas: [] })).toBe(true);
    expect(T.semFolhaEmBranco({ proxima: null })).toBe(true);
    // a marcada "mês posterior" que espera o nome e o valor e a folha marcada não são folhas em branco
    expect(T.semFolhaEmBranco({ proxima: null, linhas: [lin(70161, "preencher"), lin(70168, "excecao"), lin(70170, "lancada")] })).toBe(true);
  });
  test("com a próxima folha, ou com a folha sem destino que ficou para trás, tem bloco", () => {
    expect(T.semFolhaEmBranco({ proxima: { folha: 70171, bloco: 1403 }, linhas: [] })).toBe(false);
    expect(T.semFolhaEmBranco({ proxima: null, linhas: [lin(70170, "lancada"), lin(70171, "pendente"), lin(70200, "excecao")] })).toBe(false);
  });
  test("#211: a folha em branco do bloco que já voltou não é bloco com a congregação: sem a próxima, o recado aparece", () => {
    const voltou = { ...lin(70166, "pendente"), voltou: true };
    expect(T.semFolhaEmBranco({ proxima: null, linhas: [lin(70165, "lancada"), voltou, lin(70167, "lancada")] })).toBe(true);
    // com outro bloco em curso (a próxima, ou uma folha para trás nele), não
    expect(T.semFolhaEmBranco({ proxima: { folha: 70201, bloco: 1404 }, linhas: [voltou] })).toBe(false);
    expect(T.semFolhaEmBranco({ proxima: null, linhas: [voltou, lin(70210, "pendente")] })).toBe(false);
  });
  test("a tela passa pela regra (a congregação, a Geral, a área e quem só vê)", () => {
    const tela = fs.readFileSync(path.join(PASTA, "telas", "Lancamentos.svelte"), "utf8");
    expect(tela).toContain("planilha?.congregacao && semFolhaEmBranco(planilha)");
  });
});
