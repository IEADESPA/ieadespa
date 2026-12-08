// FASE 10, módulo 3 (Estrutura), r37-endereco (08/12/2026) — a rotina das 7h da Estrutura (api/EstruturaRotina, estrutura-rotina-interna): só com o
// segredo da rotina; encerra os pontos de culto marcados para parar até hoje (o dia de Brasília); a falha de um ponto deixa o job vermelho (500), sem
// detalhe na resposta. O caminho no banco de verdade está no roteiro e2e-413 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaIgrejasDb", () => ({ aplicarPontosEncerrados: jest.fn(async () => ({ encerrados: 2, falhas: 0 })) }));
const db = require("../estruturaIgrejasDb");
const handler = require("../../EstruturaRotina/index.js");

const SEGREDO = "segredo-de-teste-da-rotina";
async function chamar(headers = {}) {
  const context = { log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: "POST", query: {}, body: {}, headers });
  return context;
}
beforeEach(() => { jest.clearAllMocks(); process.env.CRON_SECRET = SEGREDO; });
afterAll(() => { delete process.env.CRON_SECRET; });

describe("a rotina das 7h da Estrutura", () => {
  test("sem o segredo, com o segredo errado ou sem segredo configurado: 401, e o banco nem é chamado", async () => {
    expect((await chamar()).res.status).toBe(401);
    expect((await chamar({ "x-cron-secret": "outro" })).res.status).toBe(401);
    delete process.env.CRON_SECRET;
    expect((await chamar({ "x-cron-secret": "" })).res.status).toBe(401);
    expect(db.aplicarPontosEncerrados).not.toHaveBeenCalled();
  });
  test("com o segredo: encerra os pontos marcados até hoje (o dia de Brasília) e diz quantos", async () => {
    const c = await chamar({ "x-cron-secret": SEGREDO });
    expect(c.res.status).toBe(200);
    expect(c.res.body).toEqual({ sucesso: true, pontos: { encerrados: 2, falhas: 0 } });
    const [pool, hoje] = db.aplicarPontosEncerrados.mock.calls[0];
    expect([pool, /^\d{4}-\d{2}-\d{2}$/.test(hoje)]).toEqual([{ fake: true }, true]);
  });
  test("um ponto que falhou: 500 (o job fica vermelho e o aviso de falha sai), com o resumo; o erro do banco: 500 sem detalhe", async () => {
    db.aplicarPontosEncerrados.mockResolvedValueOnce({ encerrados: 1, falhas: 1 });
    const c = await chamar({ "x-cron-secret": SEGREDO });
    expect([c.res.status, c.res.body.pontos]).toEqual([500, { encerrados: 1, falhas: 1 }]);
    db.aplicarPontosEncerrados.mockRejectedValueOnce(new Error("Invalid column name 'Segredo'"));
    const d = await chamar({ "x-cron-secret": SEGREDO });
    expect(d.res.status).toBe(500);
    expect(JSON.stringify(d.res.body)).not.toMatch(/Segredo|column/);
  });
});
