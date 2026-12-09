// FASE 10, módulo 3 (Estrutura), F10c (08/12/2026) — a ROTA dos termos guardados (GET /api/termos-posse/guardados, r35-guardados): só a secretaria (a
// permissão "estrutura"), o pedido lixo é 400 sem ir ao banco, a congregação de fora do alcance e a que não existe recebem a mesma resposta, só GET, e o
// 500 sem vazar detalhe. A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro e2e-412-estrutura-guardados (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaTermoDb", () => ({}));
jest.mock("../pdfTermoPosse", () => ({ gerarPdfTermo: jest.fn() }));
jest.mock("../entradaPessoa", () => ({}));
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } } };
jest.mock("../estruturaTermosGuardadosDb", () => ({
  termosGuardados: jest.fn(async (pool, visao, hoje, pedido) => (pedido.congregacaoId === 999 ? NAO_ACHOU : { nivel: "geral", vista: "geral", lista: [] }))
}));

const auth = require("../auth");
const guardados = require("../estruturaTermosGuardadosDb");
const handler = require("../../EstruturaTermos/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  pin: () => auth.reassinarSessao({ membroId: 50, via: "PIN", nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] }),
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", token, query = {} } = {}) {
  const context = { bindingData: { acao: "guardados" }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: undefined, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
beforeEach(() => jest.clearAllMocks());

describe("os termos guardados: quem pode", () => {
  test("sem sessão: 401; a sessão do PIN (sem a permissão): 403; sem a permissão \"estrutura\": 403; nada vai ao banco", async () => {
    expect((await chamar({})).res.status).toBe(401);
    expect((await chamar({ token: tok.pin() })).res.status).toBe(403);
    expect((await chamar({ token: tok.semEstrutura() })).res.status).toBe(403);
    expect(guardados.termosGuardados).not.toHaveBeenCalled();
  });
  test("a secretaria (a local e a Geral): 200, sem cache, com a visão da sessão e o pedido validado", async () => {
    const c = await chamar({ token: tok.geral(), query: { ano: "2025", situacao: "ENCERRADOS", q: " Débora ", pagina: "2" } });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Cache-Control"]).toBe("no-store");
    expect(c.res.body).toMatchObject({ sucesso: true, vista: "geral" });
    const [, visao, hoje, pedido] = guardados.termosGuardados.mock.calls[0];
    expect(visao.membroId).toBe(100);
    expect(hoje).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(pedido).toEqual({ ano: 2025, situacao: "ENCERRADOS", q: "Débora", pagina: 2, congregacaoId: null });
    expect((await chamar({ token: tok.local() })).res.status).toBe(200);
    expect(guardados.termosGuardados.mock.calls[1][1].membroId).toBe(9);
  });
  test("a congregação de fora do alcance e a que não existe: a mesma resposta (404)", async () => {
    const c = await chamar({ token: tok.local(), query: { congregacaoId: "999" } });
    expect(c.res.status).toBe(404);
    expect(c.res.body).toEqual({ sucesso: false, mensagem: "Congregação não encontrada." });
  });
  test("só GET: o POST é 405", async () => {
    expect((await chamar({ metodo: "POST", token: tok.geral() })).res.status).toBe(405);
  });
});

describe("os termos guardados: o pedido lixo", () => {
  test.each([[{ ano: "abc" }], [{ situacao: "TODOS" }], [{ situacao: ["VALENDO"] }], [{ q: "x".repeat(81) }], [{ q: "a\u202Eb" }], [{ pagina: "0" }],
    [{ congregacaoId: "1 OR 1=1" }], [{ congregacaoId: "-3" }]])("400 sem ir ao banco (%j)", async (query) => {
    const c = await chamar({ token: tok.geral(), query });
    expect(c.res.status).toBe(400);
    expect(c.res.body).toEqual({ sucesso: false, mensagem: "Pedido inválido." });
    expect(guardados.termosGuardados).not.toHaveBeenCalled();
  });
  test("o erro do banco: 500 sem o detalhe", async () => {
    guardados.termosGuardados.mockRejectedValueOnce(new Error("Invalid column name 'Segredo'"));
    const c = await chamar({ token: tok.geral() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Segredo|column/);
  });
});
