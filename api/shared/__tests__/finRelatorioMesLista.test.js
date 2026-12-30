// #328 (30/12/2026): a lista do Relatório do mês (a área, a Geral e o Conselho Fiscal). Com o mês em curso, ninguém está atrasado; acabado o mês, quem
// não fechou vai com o seguinte. As consultas são simuladas.
jest.mock("../finFechamentoMesDb", () => ({ rodadas: async () => new Map() }));
const { lista } = require("../finRelatorioMesDb");

const pool = (fechados = []) => ({ request: () => { const r = { input: () => r, query: async () => ({ recordsets: [fechados, []], recordset: [] }) }; return r; } });
const congregacoes = [{ id: 2, nome: "Vila Nova", area: "Área 2" }, { id: 3, nome: "Jardim", area: "Área 2" }];
const FECHOU = { CongregacaoId: 2, Arrecadado: 100, Liquido: 100, ParteGeral: 60, AceitoEm: new Date("2027-01-31T15:00:00Z") };
const vaiCom = (r) => [r.itens.map((x) => x.vaiCom), r.numeros.vaiCom.map((x) => x.nome)];

test("no mês em curso, do primeiro ao último dia, nenhuma congregação vai com o mês seguinte", async () => {
  for (const hoje of ["2027-01-01", "2027-01-31"]) expect(vaiCom(await lista(pool(), { congregacoes, mes: "2027-01", hoje }))).toEqual([[null, null], []]);
});
test("acabado o mês, quem não fechou vai com o seguinte; quem fechou, não", async () => {
  expect(vaiCom(await lista(pool([FECHOU]), { congregacoes, mes: "2027-01", hoje: "2027-02-01" }))).toEqual([[null, "2027-02"], ["Jardim"]]);
  expect(vaiCom(await lista(pool(), { congregacoes, mes: "2026-12", hoje: "2027-01-01" }))[0]).toEqual(["2027-01", "2027-01"]);
});
