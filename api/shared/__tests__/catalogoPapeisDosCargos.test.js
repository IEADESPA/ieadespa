// #242 — os papéis dos cargos da Geral (Presidente, Vice-Presidente, Secretário Geral, Tesoureiro, Conselho Fiscal e o suplente) não se renomeiam, não mudam
// de nível e não se excluem em Permissões > Papéis: o acesso do cargo posto na Estrutura é achado pelo nome (shared/cargosDaGeral.js). As permissões mudam.
let mockPapel = null;
let mockConsultas = [];
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const r = { input: () => r, query: async (texto) => {
    mockConsultas.push(texto);
    if (/AS Usos FROM Papeis/.test(texto)) return { recordset: [{ ...mockPapel, Usos: 0 }], rowsAffected: [1] };
    if (/FROM Papeis WHERE/.test(texto)) return { recordset: [{ PapelId: 1, Permissoes: null, ...mockPapel }], rowsAffected: [1] };
    return { recordset: [], rowsAffected: [1] };
  } }; return r; } }),
  sql: jest.requireActual("mssql")
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const { PAPEIS_RESERVADOS } = require("../cargosDaGeral");
const handler = require("../../GestaoCatalogos/index.js");

async function chamar(metodo, body) {
  const token = auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["permissoes"] });
  const context = { bindingData: { catalogo: "papeis", id: metodo === "DELETE" ? "1" : undefined }, log: { error() {} } };
  await handler(context, { method: metodo, query: { id: "1" }, body, headers: { "x-auth-token": token } });
  return context.res;
}
const gravou = () => mockConsultas.some((q) => /(UPDATE|INSERT INTO|DELETE FROM) Papeis/.test(q));
beforeEach(() => { mockConsultas = []; });

test.each(PAPEIS_RESERVADOS)("o papel \"%s\": renomear, mudar o nível e excluir são recusados; mudar as permissões grava", async (nome) => {
  mockPapel = { Nome: nome, Nivel: "GLOBAL" };
  for (const corpo of [{ id: 1, nome: "Outro nome" }, { id: 1, nivel: "CONGREGACAO" }]) {
    const r = await chamar("POST", corpo);
    expect([r.body.sucesso, r.body.mensagem]).toEqual([false, expect.stringMatching(/não se renomeia nem muda de nível/)]);
  }
  expect((await chamar("DELETE")).body.sucesso).toBe(false);
  expect(gravou()).toBe(false);
  expect((await chamar("POST", { id: 1, permissoes: ["relatorios"] })).body.sucesso).not.toBe(false);
  expect(gravou()).toBe(true);
});
