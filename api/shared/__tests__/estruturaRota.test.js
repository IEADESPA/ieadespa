// FASE 10, módulo 3 (Estrutura), fatia 1 — a ROTA de leitura (api/Estrutura): quem pode (a permissão "estrutura"), o 404 igual para o que não existe e
// o que está fora do escopo, o id malformado (400), o 405 e a resposta sem cache. A camada do banco é simulada aqui; o caminho no banco de verdade está
// no roteiro e2e-400 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({
  inicio: jest.fn(async () => ({ nivel: "local", escopo: "Congregação Vila Nova", congregacoes: [{ id: 2 }], areas: [] })),
  fichaCongregacao: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { congregacao: { id: 2, nome: "Vila Nova" } } : null)),
  fichaArea: jest.fn(async (pool, visao, id) => (String(id) === "1" ? { area: { id: 1, nome: "Área 1" } } : null))
}));

const auth = require("../auth");
const db = require("../estruturaDb");
const handler = require("../../Estrutura/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "", id, token, query = {} } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
beforeEach(() => jest.clearAllMocks());

describe("quem pode", () => {
  test("sem sessão: 401; sem a permissão 'estrutura': 403 — e o banco nem é chamado", async () => {
    expect((await chamar({ acao: "inicio" })).res.status).toBe(401);
    expect((await chamar({ acao: "inicio", token: tok.semEstrutura() })).res.status).toBe(403);
    expect((await chamar({ acao: "congregacoes", id: "2", token: tok.semEstrutura() })).res.status).toBe(403);
    for (const f of Object.values(db)) expect(f).not.toHaveBeenCalled();
  });
  test("o início: o nível e o escopo, sem cache", async () => {
    const c = await chamar({ acao: "inicio", token: tok.local() });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Cache-Control"]).toBe("no-store");
    expect(c.res.body).toMatchObject({ sucesso: true, nivel: "local", escopo: "Congregação Vila Nova" });
  });
  test("a camada do banco recebe a VISÃO da permissão 'estrutura' (não a sessão inteira)", async () => {
    await chamar({ acao: "inicio", token: tok.geral() });
    const visao = db.inicio.mock.calls[0][1];
    expect(visao.permissoes).toEqual(["estrutura"]);
  });
});

describe("a ficha da congregação e a da área", () => {
  test("a que existe e está no escopo: 200 com os dados", async () => {
    const c = await chamar({ acao: "congregacoes", id: "2", token: tok.local() });
    expect(c.res.status).toBe(200);
    expect(c.res.body).toEqual({ sucesso: true, congregacao: { id: 2, nome: "Vila Nova" } });
  });
  test("a que não existe e a que está fora do escopo: o MESMO 404 (a rota não serve de sonda)", async () => {
    const naoExiste = await chamar({ acao: "congregacoes", id: "999", token: tok.local() });
    expect(naoExiste.res.status).toBe(404);
    expect(naoExiste.res.body).toEqual({ sucesso: false, mensagem: "Congregação não encontrada." });
    const area = await chamar({ acao: "areas", id: "7", token: tok.local() });
    expect(area.res.status).toBe(404);
    expect(area.res.body).toEqual({ sucesso: false, mensagem: "Área não encontrada." });
  });
  test("id malformado (texto, zero, negativo, injeção, número grande demais): 400 e o banco não é chamado", async () => {
    for (const id of ["abc", "0", "-1", "1 OR 1=1", "2;DROP TABLE Congregacoes", "99999999999", "1.5", ""]) {
      const c = await chamar({ acao: "congregacoes", id, token: tok.geral() });
      expect(c.res.status).toBe(400);
    }
    expect(db.fichaCongregacao).not.toHaveBeenCalled();
  });
  test("a área: 200 com os dados", async () => {
    const c = await chamar({ acao: "areas", id: "1", token: tok.geral() });
    expect(c.res.status).toBe(200);
    expect(c.res.body.area).toEqual({ id: 1, nome: "Área 1" });
  });
});

describe("o resto", () => {
  test("ação que não existe e método que não é GET: 405", async () => {
    expect((await chamar({ acao: "apagar", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "inicio", token: tok.geral() })).res.status).toBe(405);
  });
  test("o erro do banco não vaza: 500 com a mensagem neutra", async () => {
    db.fichaCongregacao.mockRejectedValueOnce(new Error("Invalid column name 'Segredo'"));
    const c = await chamar({ acao: "congregacoes", id: "2", token: tok.geral() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Segredo|column/);
  });
});
