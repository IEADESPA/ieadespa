// #242 — "O meu acesso" e "Como fica o acesso": o cargo da Geral mostra os módulos do PAPEL dele (o acesso de verdade), e não os do perfil da Estrutura.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => ({ getPool: jest.fn(), sql: new Proxy({}, { get: () => () => undefined }) }));
const v = require("../estruturaVariosCargos");
const pool = { request: () => { const r = { input: () => r, query: async (texto) => { mockConsultas.push(texto); const a = mockRegras.find(([re]) => re.test(texto)); const l = a ? a[1] : []; return { recordset: l, recordsets: [l, [], []] }; } }; return r; } };
const linha = (x) => ({ MandatoId: 1, MembroId: 20, EscopoTipo: "GLOBAL", EscopoId: null, Posicao: 1, Inicio: "2027-01-01", Fim: "2027-12-31", Cargo: "1º Titular do Conselho Fiscal", Posicoes: 1, Ordem: 40,
  Perfil: null, DataAdmissao: "2019-05-03", AceitoEm: null, Modulo: "membros", ...x });
beforeEach(() => { mockConsultas = []; mockRegras = [[/FROM Papeis/, [{ Nome: "Conselho Fiscal", Permissoes: "conselho_fiscal" }, { Nome: "Tesoureiro", Permissoes: "financeiro" }]]]; });

test("o conselheiro vê o Financeiro da igreja toda, pelo papel; a marca antiga do perfil não conta", async () => {
  mockRegras.push([/FROM EstruturaMandatos em/, [linha()]]);
  const fontes = (await v.lerFontes(pool, [20], "2027-01-04")).get(20);
  expect(fontes[0].modulos).toEqual(["financeiro"]);
  expect(v.meuAcesso(fontes, new Map(), "2027-01-04").modulos).toEqual([{ modulo: "financeiro", nome: "Financeiro", onde: "a igreja toda", pelo: "pelo cargo de 1º Titular do Conselho Fiscal" }]);
});
test("sem cargo da Geral, os papéis nem se consultam", async () => {
  mockRegras.push([/FROM EstruturaMandatos em/, [linha({ EscopoTipo: "CONGREGACAO", EscopoId: 7, Cargo: "Tesoureiro", Congregacao: "Vila Nova", Modulo: "financeiro" })]]);
  expect((await v.lerFontes(pool, [20], "2027-01-04")).get(20)[0].modulos).toEqual(["financeiro"]);
  expect(mockConsultas.some((c) => /FROM Papeis/.test(c))).toBe(false);
});
