// "Totais da área" na TELA (issue #330, 30/12/2026): por onde o pastor de área entra em Finanças (front/src/financeiro/estado.svelte.ts), o que ele vê no menu e as
// contas da tela (front/src/financeiro/totaisArea.ts). Os .ts são carregados direto, como em finPainelTela.test.js. A prova do que se vê é a do navegador (SO=totais).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const RAIZ = path.join(__dirname, "..", "..", "..");
const SRC = path.join(RAIZ, "front", "src");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(SRC, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const rodar = (arq, nomes, mundo = {}) => vm.runInNewContext(`${semTipos(arq)}\n;({ ${nomes.join(", ")} })`, mundo);
const igual = (a, b) => expect(JSON.parse(JSON.stringify(a))).toEqual(b);

function estado(sessao) {
  const soVer = rodar("financeiro/soVer.ts", ["soVeAsPermissoes"]);
  const nivel = rodar("financeiro/nivel.ts", ["nivelDaPessoa"]);
  return rodar("financeiro/estado.svelte.ts",
    ["nav", "zerarModulo", "menuDoNivel", "itemDoMenu", "itemDe", "lerRota", "irItem", "nivelDaSessao", "temConselhoFiscal", "acessoDespesas", "acessoTotais"],
    { $state: (x) => x, ponte: () => ({ sessao: () => sessao }), document: { querySelector: () => null }, ...soVer, ...nivel });
}
const S = (permissoes, o = {}) => ({ geral: false, nivel: "AREA", permissoes, permissoesGerais: [], nivelFinanceiro: null, ...o });
/** o menu como o Menu.svelte o monta */
const menu = (E) => E.menuDoNivel(E.nivelDaSessao(), E.temConselhoFiscal(), E.acessoDespesas(), E.acessoTotais()).flatMap((g) => g.itens.map((i) => i.chave));

describe("por onde o pastor de área entra em Finanças", () => {
  test("com só os totais: abre em Totais da área, e o menu só tem ela", () => {
    const E = estado(S(["pessoas_ver", "financeiro_totais"]));
    E.zerarModulo();
    igual(E.nav.rota, { tela: "totais-area" });
    igual(menu(E), ["totais-area"]);
    expect(E.itemDe("totais-area").rotulo).toBe("Totais da área");
  });
  test("os totais e as despesas de uma congregação: Saídas e Totais da área, e começa nas despesas, como antes", () => {
    const E = estado(S(["despesas", "financeiro_totais"], { nivelFinanceiro: "CONGREGACAO" }));
    E.zerarModulo();
    igual(E.nav.rota, { tela: "saidas" });
    igual(menu(E), ["saidas", "totais-area"]);
  });
  test("pastor de área e tesoureiro de uma congregação: o menu da congregação, com os totais a mais, e começa no Painel", () => {
    const E = estado(S(["financeiro", "despesas", "financeiro_totais"], { nivelFinanceiro: "CONGREGACAO" }));
    const semTotais = estado(S(["financeiro", "despesas"], { nivel: "CONGREGACAO", nivelFinanceiro: "CONGREGACAO" }));
    E.zerarModulo();
    igual(E.nav.rota, { tela: "painel" });
    igual(menu(E).filter((c) => c !== "totais-area"), menu(semTotais));
    expect(menu(E)).toContain("totais-area");
  });
  test.each([
    ["a Tesouraria Geral", S(["financeiro"], { geral: true, nivel: "GLOBAL", permissoesGerais: ["financeiro"], nivelFinanceiro: "GLOBAL" })],
    ["a área com o Financeiro inteiro", S(["financeiro"], { nivelFinanceiro: "AREA" })],
    ["a tesoureira", S(["financeiro", "despesas"], { nivel: "CONGREGACAO", nivelFinanceiro: "CONGREGACAO" })],
    ["o dirigente", S(["pessoas", "despesas"], { nivel: "CONGREGACAO", nivelFinanceiro: "CONGREGACAO" })],
    ["o Conselho Fiscal", S(["conselho_fiscal"], { geral: true, nivel: "GLOBAL" })]
  ])("%s: nada muda, sem o item novo", (_n, sessao) => {
    const E = estado(sessao);
    expect(menu(E).length).toBeGreaterThan(0);
    expect(menu(E)).not.toContain("totais-area");
  });
  test("o item do menu abre a tela, e a casca pode pedi-la", () => {
    const E = estado(S(["financeiro_totais"]));
    E.nav.rota = { tela: "painel" };
    E.irItem("totais-area");
    igual(E.nav.rota, { tela: "totais-area" });
    expect(E.itemDoMenu(E.nav.rota)).toBe("totais-area");
    igual(E.lerRota({ tela: "totais-area" }), { tela: "totais-area" });
    expect(E.lerRota({ tela: "obra", item: "totais-area" })).toBeNull();
  });
  test("a casca abre Finanças a quem só tem os totais", () => {
    const m = fs.readFileSync(path.join(RAIZ, "app", "script.js"), "utf8").match(/^\s*financas: \[([^\]]*)\]/m);
    expect(m[1]).toContain('"financeiro_totais"');
  });
});

describe("as contas da tela", () => {
  const pedidos = [];
  const lanc = rodar("financeiro/lancamentos.ts", ["emReais", "NomeDoMes", "nomeDoMes", "mesVizinho"], { pedir: () => null, qs: () => "" });
  const T = rodar("financeiro/totaisArea.ts", ["lerTotais", "mesesDaLista", "numerosDaArea", "subDaTela"],
    { ...lanc, plural: (n, a, b) => `${n} ${n === 1 ? a : b}`, pedir: (c) => { pedidos.push(c); return null; }, qs: (o) => (o.mes ? `?mes=${o.mes}` : "") });
  const d = { hoje: "2027-02-03", mes: "2027-01-01", desde: "2026-12-01", area: "Área 2", congregacoes: [{ nome: "Vila Nova", numero: 7, entrou: 125050, saiu: 30000 }], total: { entrou: 125050, saiu: 30000 } };

  test("os meses: do mês de hoje até o primeiro com movimento, o mais novo primeiro", () => {
    igual(T.mesesDaLista(d), [{ valor: "2027-02", rotulo: "Fevereiro de 2027" }, { valor: "2027-01", rotulo: "Janeiro de 2027" }, { valor: "2026-12", rotulo: "Dezembro de 2026" }]);
  });
  test("o pedido leva só o mês (nenhuma congregação)", () => {
    T.lerTotais("2027-01");
    T.lerTotais(null);
    igual(pedidos, ["/financeiro/totais-area?mes=2027-01", "/financeiro/totais-area"]);
  });
  test("os números do alto: só o que entrou e o que saiu na área", () => {
    igual(T.numerosDaArea(d), [{ rotulo: "Entrou em janeiro", valor: "R$ 1.250,50" }, { rotulo: "Saiu em janeiro", valor: "R$ 300,00" }]);
  });
  test("o texto de baixo do título diz a área e quantas congregações", () => {
    expect(T.subDaTela(d)).toBe("Área 2 · 1 congregação");
    expect(T.subDaTela({ ...d, area: null, congregacoes: [...d.congregacoes, ...d.congregacoes] })).toBe("2 congregações");
  });
});
