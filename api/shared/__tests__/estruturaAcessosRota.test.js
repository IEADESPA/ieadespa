// FASE 10, módulo 3 (Estrutura), F6b — OS ACESSOS DOS CARGOS (r36-varios, local e área; a Geral escolhe a área): a rota (api/Estrutura, "acessos" e
// "lembrar"). Quem vê é quem tem a Estrutura; o lugar fora do alcance e o que não existe recebem a MESMA resposta (404). O "Lembrar" põe o aviso no sino
// de quem ainda não aceitou o termo. A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro e2e-432 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({}));
jest.mock("../estruturaAcessosDb", () => ({
  acessos: jest.fn(async (pool, visao, pedido) => (pedido.congregacao === 404 || pedido.area === 404 ? null
    : { tipo: pedido.area ? "area" : "congregacao", linhas: [] })),
  lembrar: jest.fn(async (pool, visao, mandatoId) => (mandatoId === 404 ? { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } }
    : mandatoId === 409 ? { erro: { status: 409, body: { sucesso: false, mensagem: "O termo já foi aceito." } } }
      : { status: 200, body: { sucesso: true, criada: true, nome: "Paulo Mendes" } }))
}));

const auth = require("../auth");
const acessosDb = require("../estruturaAcessosDb");
const handler = require("../../Estrutura/index.js");

const recente = () => ({ via: "SENHA", em: Date.now() });
const tok = {
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["financeiro"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "acessos", id, query = {}, token, corpo } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
beforeEach(() => jest.clearAllMocks());

describe("os acessos dos cargos: ler", () => {
  test("sem sessão: 401; sem a Estrutura: 403; o banco nem é chamado", async () => {
    expect((await chamar({})).status).toBe(401);
    expect((await chamar({ token: tok.semEstrutura() })).status).toBe(403);
    expect(acessosDb.acessos).not.toHaveBeenCalled();
  });
  test("sem lugar: o do nível de quem vê; com a congregação ou a área: o lugar pedido, como número; sem cache", async () => {
    const r = await chamar({ token: tok.local() });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(acessosDb.acessos.mock.calls[0][2]).toEqual({});
    await chamar({ token: tok.local(), query: { congregacao: "7" } });
    expect(acessosDb.acessos.mock.calls[1][2]).toEqual({ congregacao: 7 });
    const a = await chamar({ token: tok.local(), query: { area: "2" } });
    expect(acessosDb.acessos.mock.calls[2][2]).toEqual({ area: 2 });
    expect(a.body).toMatchObject({ sucesso: true, tipo: "area" });
  });
  test("o lugar que não existe e o que está fora do alcance: a mesma resposta (404)", async () => {
    const r = await chamar({ token: tok.local(), query: { congregacao: "404" } });
    expect([r.status, r.body.mensagem]).toEqual([404, "Lugar não encontrado."]);
    expect((await chamar({ token: tok.local(), query: { area: "404" } })).body.mensagem).toBe("Lugar não encontrado.");
  });
  test("lixo: o id malformado ou os dois lugares de uma vez: 400 sem ir ao banco", async () => {
    for (const query of [{ congregacao: "abc" }, { congregacao: "0" }, { congregacao: "7' OR 1=1" }, { area: "-2" }, { area: "2.5" }, { congregacao: "7", area: "2" },
      { congregacao: ["7", "8"] }]) {
      const r = await chamar({ token: tok.local(), query });
      expect([JSON.stringify(query), r.status]).toEqual([JSON.stringify(query), 400]);
    }
    expect(acessosDb.acessos).not.toHaveBeenCalled();
  });
  test("POST em acessos e GET em lembrar: 405", async () => {
    expect((await chamar({ metodo: "POST", token: tok.local() })).status).toBe(405);
    expect((await chamar({ acao: "lembrar", id: "5", token: tok.local() })).status).toBe(405);
  });
});

describe("Lembrar o termo", () => {
  test("o pedido certo: a camada do banco recebe o mandato; 200 com quem foi lembrado", async () => {
    const r = await chamar({ metodo: "POST", acao: "lembrar", id: "15", token: tok.local() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, criada: true });
    expect(acessosDb.lembrar.mock.calls[0][2]).toBe(15);
  });
  test("o id malformado ou ausente: 400 sem ir ao banco; o cargo que não existe ou está fora do alcance: 404; o termo já aceito: 409", async () => {
    for (const id of [undefined, "abc", "0", "15 OR 1=1"]) expect((await chamar({ metodo: "POST", acao: "lembrar", id, token: tok.local() })).status).toBe(400);
    expect(acessosDb.lembrar).not.toHaveBeenCalled();
    expect((await chamar({ metodo: "POST", acao: "lembrar", id: "404", token: tok.local() })).status).toBe(404);
    expect((await chamar({ metodo: "POST", acao: "lembrar", id: "409", token: tok.local() })).status).toBe(409);
  });
  test("sem a Estrutura: 403", async () => {
    expect((await chamar({ metodo: "POST", acao: "lembrar", id: "15", token: tok.semEstrutura() })).status).toBe(403);
    expect(acessosDb.lembrar).not.toHaveBeenCalled();
  });
});
