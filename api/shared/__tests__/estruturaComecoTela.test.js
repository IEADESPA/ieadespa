// #251 (22/12/2026): o "Começa em" do "Preencher o cargo" no fim de dezembro. De 20 a 31/12 já vem com 01/01 do ano que vem (o cargo vence em 31/12 do ano
// em que começa: posto em 30/12 com "hoje", acabaria em dois dias); com uma data deste ano, a tela avisa quando acaba. A regra é da TELA
// (front/src/estrutura/comeco.ts), carregada direto, como em finLotesTela.test.js; o servidor (shared/estrutura.js) confere a data sugerida.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const { validarPosse } = require("../estrutura");

const FRONT = path.join(__dirname, "..", "..", "..", "front", "src");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(FRONT, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const { comecoSugerido, avisoDoFim, comecoDoCargo, jaEDeAlguem } = vm.runInNewContext(`${semTipos("comum/formato.ts")}\n${semTipos("estrutura/comeco.ts")}\n;({ comecoSugerido, avisoDoFim, comecoDoCargo, jaEDeAlguem })`);

describe("o \"Começa em\" sugerido, com o relógio em cada dia", () => {
  test.each([
    ["2026-12-19", "2026-12-19"], ["2026-12-20", "2027-01-01"], ["2026-12-30", "2027-01-01"], ["2026-12-31", "2027-01-01"], ["2027-01-01", "2027-01-01"],
    ["2026-11-25", "2026-11-25"], ["2027-12-20", "2028-01-01"]
  ])("em %s, vem %s", (hoje, comeco) => expect(comecoSugerido(hoje)).toBe(comeco));

  test("o servidor aceita a data sugerida, e o cargo vai até 31/12 do ano dela (a regra do vencimento é a mesma)", () => {
    for (const hoje of ["2026-12-19", "2026-12-20", "2026-12-31", "2027-01-01"]) {
      const inicio = comecoSugerido(hoje);
      expect(validarPosse({ cargoId: 1, posicao: 1, lugar: { tipo: "GLOBAL" }, membroId: 5, inicio }, hoje)).toMatchObject({ inicio, fim: `${inicio.slice(0, 4)}-12-31` });
    }
  });
});

// #325 (o ensaio de 30/12): na Geral o cargo dá o acesso sem termo; vir com hoje dava o acesso na hora a quem só começava em janeiro
describe("o cargo que já tem alguém posto", () => {
  const PROXIMO = { texto: "Pr. Abel Teste começa em 01/01/2027", inicio: "2027-01-01" };
  test("na Geral, o começo é o de quem já foi posto (nunca hoje), e esse ano já é de alguém; com a data de hoje, pode", () => {
    for (const hoje of ["2026-12-10", "2026-12-30"]) expect(comecoDoCargo({ jaPosto: true, proximo: PROXIMO }, hoje)).toBe("2027-01-01");
    expect(jaEDeAlguem(PROXIMO, "2027-01-01")).toBe(true);
    expect(jaEDeAlguem(PROXIMO, "2027-03-01")).toBe(true);
    expect(jaEDeAlguem(PROXIMO, "2026-12-30")).toBe(false);
    expect(jaEDeAlguem(undefined, "2027-01-01")).toBe(false);
  });
  test("na congregação e na área continua hoje (#255); o começo já escrito ganha; sem ninguém, o sugerido", () => {
    expect(comecoDoCargo({ jaPosto: true }, "2026-12-30")).toBe("2026-12-30");
    expect(comecoDoCargo({ inicio: "2027-01-01" }, "2026-11-30")).toBe("2027-01-01");
    expect(comecoDoCargo({}, "2026-12-30")).toBe("2027-01-01");
  });
});

describe("o aviso de quando o cargo acaba", () => {
  test.each(["2026-12-20", "2026-12-31"])("em %s, com uma data deste ano", (hoje) => expect(avisoDoFim(hoje, hoje, "2026-12-31")).toBe("Este cargo acaba em 31/12/2026."));
  test("com o \"Termina em\" antes da virada, diz a data marcada", () => expect(avisoDoFim("2026-12-20", "2026-12-21", "2026-12-28")).toBe("Este cargo acaba em 28/12/2026."));
  test.each([
    ["o começo no ano que vem", "2026-12-30", "2027-01-01", "2027-12-31"], ["a véspera do período", "2026-12-19", "2026-12-19", "2026-12-31"],
    ["o dia 1º", "2027-01-01", "2027-01-01", "2027-12-31"], ["o começo apagado", "2026-12-30", "", "2026-12-31"], ["o fim apagado", "2026-12-30", "2026-12-30", ""]
  ])("sem aviso: %s", (_, hoje, inicio, fim) => expect(avisoDoFim(hoje, inicio, fim)).toBe(""));
});
