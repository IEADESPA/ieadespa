// A #313 (29/12/2026): o departamento e a secretaria ganham o centro de custo na hora, na mesma transação do catálogo, pela mesma regra da migração 212
// (o caminho no banco de verdade está no roteiro e2e-313, tools/e2e-localdb).
const fs = require("fs");
const path = require("path");
let mockConsultas = [], mockFalha = null;
jest.mock("../db", () => {
  const sql = jest.requireActual("mssql");
  class Pedido {
    constructor(tx) { this.tx = tx; this.valores = {}; }
    input(nome, _tipo, valor) { this.valores[nome] = valor; return this; }
    async query(texto) {
      mockConsultas.push({ texto, valores: this.valores, tx: !!this.tx });
      if (/INSERT INTO FinCentrosCusto/.test(texto) && mockFalha) throw mockFalha;
      if (/INSERT INTO Departamentos/.test(texto)) return { recordset: [{ DepartamentoId: 9 }], rowsAffected: [1] };
      if (/SELECT \* FROM Departamentos WHERE/.test(texto)) return { recordset: [{ DepartamentoId: 9, Sigla: "NOVA", Nome: "Nova", Tipo: "SECRETARIA_ADJUNTA", Ativo: true }], rowsAffected: [1] };
      return { recordset: [], rowsAffected: [1] };
    }
  }
  class Transacao {
    async begin() { mockConsultas.push({ texto: "BEGIN" }); }
    async commit() { mockConsultas.push({ texto: "COMMIT" }); }
    async rollback() { mockConsultas.push({ texto: "ROLLBACK" }); }
  }
  return { getPool: async () => ({ request: () => new Pedido(null) }), sql: { ...sql, Transaction: Transacao, Request: Pedido } };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(), sha256: () => "" }));

const auth = require("../auth");
const handler = require("../../GestaoCatalogos/index.js");
const enxuto = (t) => t.replace(/dbo\./g, "").replace(/SET XACT_ABORT ON;/, "").replace(/\s+/g, " ").trim();
const token = () => auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] });
async function salvar(corpo, catalogo = "departamentos") {
  const context = { bindingData: { catalogo }, log: { error() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-auth-token": token() } });
  return context.res;
}
const ordem = () => mockConsultas.map((c) => (/^(BEGIN|COMMIT|ROLLBACK)$/.test(c.texto) ? c.texto : (/INSERT INTO \w+|UPDATE \w+/.exec(c.texto) || ["-"])[0])).filter((x) => x !== "-");

beforeEach(() => { mockConsultas = []; mockFalha = null; });

test("criar: o centro nasce na mesma transação, pela regra da migração 212", async () => {
  expect((await salvar({ sigla: "NOVA", nome: "Nova", tipo: "SECRETARIA_ADJUNTA", ativo: true })).body.sucesso).toBe(true);
  expect(ordem()).toEqual(["BEGIN", "INSERT INTO Departamentos", "INSERT INTO FinCentrosCusto", "COMMIT"]);
  const centro = mockConsultas.find((c) => /INSERT INTO FinCentrosCusto/.test(c.texto));
  const migracao = enxuto(fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "212_financeiro_centros_departamentos.sql"), "utf8"));
  const regra = /INSERT INTO FinCentrosCusto \(Codigo, Nome, Tipo, DepartamentoId\) SELECT .*?d\.DepartamentoId\)\);/.exec(migracao)[0].replace(/;$/, "");
  expect(enxuto(centro.texto)).toBe(`${regra} AND d.DepartamentoId = @dep`);
  expect(centro).toMatchObject({ tx: true, valores: { dep: 9 } });
});

test("mudar (reativar, trocar o tipo): confere o centro na mesma transação", async () => {
  expect((await salvar({ id: 9, ativo: true })).body.sucesso).toBe(true);
  expect(ordem()).toEqual(["BEGIN", "UPDATE Departamentos", "INSERT INTO FinCentrosCusto", "COMMIT"]);
});

test("se o centro falha, o departamento também não fica", async () => {
  mockFalha = Object.assign(new Error("Timeout expired"), { number: -2 });
  await expect(salvar({ sigla: "NOVA", nome: "Nova" })).rejects.toThrow("Timeout expired");
  expect(ordem()).toEqual(["BEGIN", "INSERT INTO Departamentos", "INSERT INTO FinCentrosCusto", "ROLLBACK"]);
});

test("os outros catálogos gravam como antes, sem o centro", async () => {
  await salvar({ id: 1, nome: "X" }, "regioes");
  expect(ordem()).toEqual(["UPDATE Regioes"]);
});
