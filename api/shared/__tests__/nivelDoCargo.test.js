// shared/nivelDoCargo.js por conta própria: só a concessão que tem "pessoas" conta para alcançar o cargo, mesmo quando quem chama passa a sessão inteira (e não a
// visão da permissão). Os casos de rota (local, área, geral, 428, mais de um cargo) estão em pessoasGravacao.test.js e no e2e-152 (seção 3).
const nivelDoCargo = require("../nivelDoCargo");
const { sqlFalso } = require("./testUtils");

// O banco por TEXTO: o cargo de área 3 da pessoa e as congregações da área 3.
const pool = {
  request: () => {
    const r = {
      input: () => r,
      query: async (texto) => {
        if (/FROM Lideranca l/.test(texto)) return { recordset: [{ EscopoTipo: "AREA", EscopoId: 3 }] };
        if (/FROM Congregacoes WHERE AreaId = @id/.test(texto)) return { recordset: [{ Nome: "Central" }, { Nome: "Vila Nova" }] };
        return { recordset: [] };
      }
    };
    return r;
  }
};
const sessao = (concessoes) => ({ membroId: 9, concessoes });
const local = { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], permissoes: ["pessoas"] };

test("a concessão de área SEM 'pessoas' não alcança o cargo de área (a de 'pessoas' é só local)", async () => {
  const usuario = sessao([local, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], permissoes: ["financeiro"] }]);
  expect(await nivelDoCargo.alcancaOsCargos(pool, sqlFalso, usuario, 50, "2026-11-25")).toBe(false);
});

test("a concessão de área COM 'pessoas' alcança", async () => {
  const usuario = sessao([local, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], permissoes: ["pessoas"] }]);
  expect(await nivelDoCargo.alcancaOsCargos(pool, sqlFalso, usuario, 50, "2026-11-25")).toBe(true);
});

// O celular de quem tem cargo: a troca é comparada pela régua do celular que se grava (dadosUnicos.chaveTelefone: o número nacional, sem o +55 e sem o
// 0). Antes, só os algarismos: o mesmo celular com o "+55" ou o "0" na frente contava como troca e pedia a secretaria do nível de cima (09/12/2026).
describe("mesmoTelefone: o mesmo celular escrito de outro jeito não é troca", () => {
  test.each([
    ["91988887777", "+55 (91) 98888-7777"],
    ["91988887777", "55 91 98888-7777"],
    ["91988887777", "091 98888-7777"],
    ["91988887777", "0055 91 98888-7777"],
    ["(91) 98888-7777", "+55 91 98888-7777"],
    ["91988887777", "91 98888-7777"],
    [null, ""],
    [null, undefined]
  ])("%s e %s são o mesmo", (a, b) => {
    expect(nivelDoCargo.mesmoTelefone(a, b)).toBe(true);
    expect(nivelDoCargo.mesmoTelefone(b, a)).toBe(true);
  });
  test.each([
    ["91988887777", "91988887776"],
    ["91988887777", "+55 (91) 98888-7776"],
    ["91988887777", "11988887777"],
    ["91988887777", null],
    ["91988887777", ""],
    [null, "91988887777"]
  ])("%s e %s são diferentes (troca)", (a, b) => {
    expect(nivelDoCargo.mesmoTelefone(a, b)).toBe(false);
  });
});
