// #327 (30/12/2026): o nível de quem abre o Financeiro (front/src/financeiro/nivel.ts). A sessão é a que o servidor monta (shared/sessaoLideranca.js):
// o conselheiro com o cargo posto na Estrutura vem "geral" e "GLOBAL", mas só na permissão do Conselho Fiscal. O arquivo .ts é carregado direto.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const { ehGeral } = require("../escopoRotas");
const auth = require("../auth");
const { nivelNoFinanceiro } = require("../sessaoLideranca");

const RAIZ = path.join(__dirname, "..", "..", "..");
const js = stripTypeScriptTypes(fs.readFileSync(path.join(RAIZ, "front", "src", "financeiro", "nivel.ts"), "utf8"), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const { nivelDaPessoa } = vm.runInNewContext(`${js}\n;({ nivelDaPessoa })`, {});

const da = (permissoes, nivel, escopoCongregacoes) => ({ origem: "CARGO", mandatoId: 1, permissoes, nivel, escopoCongregacoes });
const CONSELHO = da(["conselho_fiscal"], "GLOBAL", "TODAS");
const TESOUREIRA = da(["financeiro", "despesas"], "CONGREGACAO", ["Vila Nova"]);
const DA_AREA = da(["financeiro", "despesas"], "AREA", ["Vila Nova", "Jardim"]);
/** a sessão que a tela recebe, com as contas do servidor (nivel: o mais alto dos cargos) */
const sessao = (nivel, ...concessoes) => {
  const s = auth.getSessao(auth.reassinarSessao({ membroId: 77, via: "SENHA", termosPendentes: [], concessoes }));
  return { permissoes: s.permissoes, geral: ehGeral(s), nivel, permissoesGerais: s.permissoes.filter((p) => ehGeral(auth.visaoDaPermissao(s, p))),
    nivelFinanceiro: nivelNoFinanceiro(s) };
};

describe("o nível no Financeiro", () => {
  test("o conselheiro (cargo da Igreja toda, só no Conselho Fiscal) é do Conselho, e não da Geral", () => {
    const s = sessao("GLOBAL", CONSELHO);
    expect(s).toMatchObject({ geral: true, permissoesGerais: ["conselho_fiscal"] });
    expect(nivelDaPessoa(s)).toBe("conselho");
  });
  test("a tesoureira da congregação que também é conselheira vê a congregação dela", () => {
    expect(nivelDaPessoa(sessao("GLOBAL", TESOUREIRA, CONSELHO))).toBe("local");
  });
  test("o tesoureiro da área que também é conselheiro continua na área", () => {
    expect(nivelDaPessoa(sessao("GLOBAL", DA_AREA, CONSELHO))).toBe("area");
    expect(nivelDaPessoa(sessao("GLOBAL", DA_AREA, da(["pessoas"], "GLOBAL", "TODAS")))).toBe("area");
  });
  test("quem só tem as despesas, da congregação ou da área, e outro cargo da Igreja toda: vale o nível das despesas", () => {
    const pessoas = da(["pessoas"], "GLOBAL", "TODAS");
    expect(nivelDaPessoa(sessao("GLOBAL", da(["despesas"], "CONGREGACAO", ["Vila Nova"]), pessoas))).toBe("local");
    expect(nivelDaPessoa(sessao("GLOBAL", da(["despesas"], "AREA", ["Vila Nova", "Jardim"]), pessoas))).toBe("area");
  });
  test("quem é da Geral noutro assunto (o cadastro) e tesoureiro de uma congregação vê a congregação dele", () => {
    expect(nivelDaPessoa(sessao("GLOBAL", da(["pessoas"], "GLOBAL", "TODAS"), TESOUREIRA))).toBe("local");
  });
  test("a Tesouraria Geral, o Presidente e quem só consulta a Geral continuam na Geral, também com o Conselho junto", () => {
    expect(nivelDaPessoa(sessao("GLOBAL", da(["financeiro"], "GLOBAL", "TODAS")))).toBe("geral");
    expect(nivelDaPessoa(sessao("GLOBAL", da(["financeiro_ver", "pessoas"], "GLOBAL", "TODAS")))).toBe("geral");
    expect(nivelDaPessoa(sessao("GLOBAL", da(["financeiro_ver", "conselho_fiscal"], "GLOBAL", "TODAS")))).toBe("geral");
  });
  test("a tesoureira da congregação e o tesoureiro da área ficam como eram", () => {
    expect(nivelDaPessoa(sessao("CONGREGACAO", TESOUREIRA))).toBe("local");
    expect(nivelDaPessoa(sessao("AREA", DA_AREA))).toBe("area");
  });
  test("sem a lista do que é geral (a sessão aberta antes dela), vale o \"geral\" da sessão, menos para quem só tem o Conselho", () => {
    expect(nivelDaPessoa({ permissoes: ["financeiro"], geral: true, nivel: "GLOBAL", permissoesGerais: null, nivelFinanceiro: null })).toBe("geral");
    expect(nivelDaPessoa({ permissoes: ["conselho_fiscal"], geral: true, nivel: "GLOBAL", permissoesGerais: null, nivelFinanceiro: null })).toBe("conselho");
  });
});
