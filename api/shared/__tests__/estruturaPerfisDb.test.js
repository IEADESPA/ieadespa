// M-1 do portão de 15/12/2026: salvarPerfil não faz consulta dentro de laço (regra 1 do api/CLAUDE.md). As sessões de quem está no cargo caem numa
// consulta só (auth.revogarSessoesDosMembros, com a lista lida numa consulta), e os módulos do perfil se gravam num INSERT só. O banco é simulado pelo
// texto da consulta.
const mockConsultas = [];
let mockRegras = [];
function mockResponder(texto) {
  mockConsultas.push(texto);
  const r = mockRegras.find(([re]) => re.test(texto));
  return { recordset: r ? r[1] : [] };
}
jest.mock("../db", () => {
  class Request {
    input() { return this; }
    async query(texto) { return mockResponder(texto); }
  }
  class Transaction {
    async begin() {}
    async commit() {}
    async rollback() {}
  }
  const tipo = () => "tipo";
  return { sql: { Request, Transaction, Int: "Int", Date: "Date", NVarChar: tipo, MAX: "MAX" }, getPool: jest.fn() };
});
jest.mock("../auth", () => ({ revogarSessoesDoMembro: jest.fn(async () => 1), revogarSessoesDosMembros: jest.fn(async () => 3) }));
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));

const auth = require("../auth");
const { salvarPerfil } = require("../estruturaPerfisDb");

const pool = { request: () => ({ input() { return this; }, async query(texto) { return mockResponder(texto); } }) };
const visao = { membroId: 997001 };

beforeEach(() => {
  mockConsultas.length = 0;
  jest.clearAllMocks();
  mockRegras = [
    [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 7, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2 }]],
    [/SELECT Modulo FROM EstruturaPerfis/, [{ Modulo: "membros" }]],
    [/SELECT DISTINCT m\.MembroId FROM EstruturaMandatos/, [{ MembroId: 997011 }, { MembroId: 997012 }, { MembroId: 997013 }]],
    [/COUNT\(DISTINCT m\.MembroId\)/, [{ n: 3 }]]
  ];
});

describe("salvarPerfil sem consulta em laço (M-1)", () => {
  test("as sessões de quem está no cargo caem numa consulta só, sem uma consulta por pessoa", async () => {
    const r = await salvarPerfil(pool, visao, 7, ["membros", "financeiro"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: true, sessoesEncerradas: 3 });
    expect(auth.revogarSessoesDoMembro).not.toHaveBeenCalled();
    expect(auth.revogarSessoesDosMembros).toHaveBeenCalledTimes(1);
    expect(auth.revogarSessoesDosMembros.mock.calls[0][2]).toEqual([997011, 997012, 997013]);
    expect(mockConsultas.filter((c) => /SELECT DISTINCT m\.MembroId FROM EstruturaMandatos/.test(c))).toHaveLength(1);
  });

  test("os módulos do perfil se gravam num INSERT só", async () => {
    await salvarPerfil(pool, visao, 7, ["membros", "financeiro", "estrutura"], "2026-12-16");
    expect(mockConsultas.filter((c) => /INSERT INTO EstruturaPerfis/.test(c))).toHaveLength(1);
  });

  test("o cargo da Geral guarda o perfil, mas nenhuma sessão cai", async () => {
    mockRegras[0] = [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 9, Nome: "Tesoureiro Geral", Nivel: "GERAL", Posicoes: 1 }]];
    const r = await salvarPerfil(pool, visao, 9, ["membros", "financeiro"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: true, sessoesEncerradas: 0 });
    expect(auth.revogarSessoesDosMembros).not.toHaveBeenCalled();
  });

  test("as despesas (#137) não entram no cargo da Geral (a Tesouraria Geral aceita e paga pelo Financeiro): 409, nada se grava", async () => {
    mockRegras[0] = [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 9, Nome: "Tesoureiro Geral", Nivel: "GERAL", Posicoes: 1 }]];
    for (const m of ["despesas", "despesas_ver"]) {
      const r = await salvarPerfil(pool, visao, 9, ["financeiro", m], "2026-12-16");
      expect(r.erro.status).toBe(409);
      expect(r.erro.body.mensagem).toBe("As despesas entram só nos cargos da congregação e da área: a Geral aceita e paga pelo Financeiro.");
    }
    expect(mockConsultas.some((c) => /DELETE FROM EstruturaPerfis|INSERT INTO EstruturaPerfis/.test(c))).toBe(false);
  });

  test("as despesas no cargo da congregação: gravam com os outros módulos", async () => {
    const r = await salvarPerfil(pool, visao, 7, ["financeiro", "despesas"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: true, cargo: { modulos: ["financeiro", "despesas"] } });
  });

  test("sem mudança no perfil, nada se grava e nenhuma sessão cai", async () => {
    const r = await salvarPerfil(pool, visao, 7, ["membros"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: false, sessoesEncerradas: 0 });
    expect(mockConsultas.some((c) => /INSERT INTO EstruturaPerfis/.test(c))).toBe(false);
    expect(auth.revogarSessoesDosMembros).not.toHaveBeenCalled();
  });
});
