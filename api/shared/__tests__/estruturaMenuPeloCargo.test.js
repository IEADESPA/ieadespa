// #264 (23/12/2026): o módulo Estrutura no menu segue a permissão que o servidor confere ("estrutura"), a mesma que o cargo dá (shared/acessoPeloCargo.js).
// O pastor de área entra pelo cargo com "pessoas_ver" e "estrutura": vê o módulo e cai nas telas novas. As abas antigas do módulo (Órgãos e Catálogos) são
// da Geral, e a mesma regra não abre nenhuma outra aba. Aqui roda o trecho de verdade do app/script.js, com a sessão de cada cargo.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { permissoesDosModulos } = require("../acessoPeloCargo");

const script = fs.readFileSync(path.join(__dirname, "..", "..", "..", "app", "script.js"), "utf8").replace(/\r\n/g, "\n");
const trecho = (de, ate) => {
  const i = script.indexOf(de), f = script.indexOf(ate, i);
  if (i < 0 || f < 0) throw new Error(`não achei no script.js: ${de}`);
  return script.slice(i, f);
};
const fonte = trecho("const NOMES_ABAS = [", "async function carregarTurmasProfessorEbd") + trecho("const MODULOS = {", "function montarGradeModulos") + trecho("function entrarModulo(", "function sairDoModulo");

// a tela de uma sessão: os módulos e as abas que ela vê, e a aba em que o módulo abre
function tela(permissoes, geral = false) {
  const abertas = [];
  const elemento = { style: {} };
  const ctx = vm.createContext({ authPermissoes: permissoes, authGeral: geral, ebdTurmasProfessor: [], sessaoDeLiderancaNaTela: () => false, moduloAtual: null,
    capitalize: (t) => t, document: { querySelectorAll: () => [], getElementById: () => elemento }, mostrarAbaSecretaria: (a) => abertas.push(a) });
  const r = vm.runInContext(`${fonte.replace("let moduloAtual = null;", "")}\n;({ ve: podeAcessarModulo, aba: podeAcessarAba, abas: NOMES_ABAS, entrar: entrarModulo })`, ctx);
  return { ve: r.ve("territorio"), abas: [...r.abas].filter((a) => r.aba(a)), abreEm: () => { r.entrar("territorio"); return abertas.pop(); } };
}
const ANTIGAS = ["orgaos", "catalogos"];

describe("o módulo Estrutura no menu (#264)", () => {
  test("o pastor de área, com o acesso do cargo, vê o módulo e cai nas telas novas; Órgãos, Catálogos e Cartas não abrem", () => {
    const doCargo = permissoesDosModulos(["membros", "estrutura"], true);
    expect(doCargo).toEqual(["pessoas_ver", "estrutura"]);
    const t = tela(doCargo);
    expect(t.ve).toBe(true);
    expect(t.abreEm()).toBe("estrutura");
    for (const a of [...ANTIGAS, "cartas", "pessoas", "permissoes"]) expect(t.abas).not.toContain(a);
  });
  test("só o que o cargo dá: além do que é aberto a todos, o pastor de área tem Membros e Estrutura, e mais nada", () => {
    const deTodos = tela([]).abas;
    expect(tela(["pessoas_ver", "estrutura"]).abas.filter((a) => !deTodos.includes(a)).sort()).toEqual(["estrutura", "membros"]);
  });
  test("o dirigente e o secretário (membros e estrutura) continuam a ver e caem nas telas novas, sem as abas da Geral", () => {
    const t = tela(permissoesDosModulos(["membros", "estrutura"]));
    expect(t.ve).toBe(true);
    expect(t.abreEm()).toBe("estrutura");
    for (const a of ANTIGAS) expect(t.abas).not.toContain(a);
  });
  test("a Geral vê o módulo, com Órgãos e Catálogos", () => {
    const t = tela(["pessoas", "estrutura", "permissoes"], true);
    expect(t.ve).toBe(true);
    expect(t.abreEm()).toBe("estrutura");
    for (const a of ANTIGAS) expect(t.abas).toContain(a);
  });
  test.each([["o tesoureiro", ["financeiro"]], ["quem só vê o cadastro", ["pessoas_ver"]], ["quem só cuida do cadastro (o servidor recusa a Estrutura)", ["pessoas"]], ["o membro", []]])(
    "%s não vê o módulo", (_q, permissoes) => {
      const t = tela(permissoes);
      expect(t.ve).toBe(false);
      for (const a of ["estrutura", ...ANTIGAS]) expect(t.abas).not.toContain(a);
    });
});
