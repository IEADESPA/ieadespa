// FASE 10, módulo 3 (Estrutura), r37-endereco e F10b (08/12/2026) — a rotina das 7h da Estrutura (api/EstruturaRotina, estrutura-rotina-interna): só
// com o segredo da rotina; encerra os pontos de culto marcados para parar até hoje (o dia de Brasília) e aplica as mudanças de área e os fechamentos
// marcados (r35-mudar), com a numeração que desce; a falha de um deixa o job vermelho (500), sem detalhe na resposta. Um passo que falha não segura o
// outro. O caminho no banco de verdade está nos roteiros e2e-413 e e2e-412-estrutura-mudancas (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaIgrejasDb", () => ({ aplicarPontosEncerrados: jest.fn(async () => ({ encerrados: 2, falhas: 0 })) }));
jest.mock("../estruturaMudancasDb", () => ({ aplicarMudancas: jest.fn(async () => ({ areas: 1, fechadas: 1, naoAplicadas: 0, desceram: 3, falhas: 0 })) }));
// r36-agenda (08/12): a regra das ceias gerais estende as datas até o fim do ano que vem
jest.mock("../estruturaCeiaRegraDb", () => ({ garantirCeias: jest.fn(async () => ({ geradas: 2 })) }));
// o portão de 15/12 (I-5): a guarda de 5 anos dos termos de posse (r35-guardados: "Depois dos 5 anos, o termo se apaga")
jest.mock("../estruturaTermosGuardadosDb", () => ({ eliminarTermosVencidos: jest.fn(async () => ({ apagados: 3, falhas: 0 })) }));
// #244: quem fez 12 ou 31 anos, ou casou, passa de departamento
jest.mock("../departamentoDaIdade", () => ({ passarPelaIdade: jest.fn(async () => ({ passaram: 4 })) }));
const dbTermos = require("../estruturaTermosGuardadosDb");
const dbCeias = require("../estruturaCeiaRegraDb");
const db = require("../estruturaIgrejasDb");
const dbMud = require("../estruturaMudancasDb");
const handler = require("../../EstruturaRotina/index.js");

const MUD = { areas: 1, fechadas: 1, naoAplicadas: 0, desceram: 3, falhas: 0 };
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
    expect(dbMud.aplicarMudancas).not.toHaveBeenCalled();
    expect(dbCeias.garantirCeias).not.toHaveBeenCalled();
    expect(dbTermos.eliminarTermosVencidos).not.toHaveBeenCalled();
  });
  test("com o segredo: encerra os pontos e aplica as mudanças marcadas até hoje (o dia de Brasília) e diz quantos", async () => {
    const c = await chamar({ "x-cron-secret": SEGREDO });
    expect(c.res.status).toBe(200);
    expect(c.res.body).toEqual({ sucesso: true, pontos: { encerrados: 2, falhas: 0 }, mudancas: MUD, ceias: { geradas: 2, falhas: 0 }, termos: { apagados: 3, falhas: 0 }, departamentos: { passaram: 4, falhas: 0 } });
    expect(require("../departamentoDaIdade").passarPelaIdade.mock.calls[0][1]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const [pool, hoje] = db.aplicarPontosEncerrados.mock.calls[0];
    expect([pool, /^\d{4}-\d{2}-\d{2}$/.test(hoje)]).toEqual([{ fake: true }, true]);
    expect(dbMud.aplicarMudancas.mock.calls[0].slice(0, 2)).toEqual([{ fake: true }, hoje]);
    expect(dbCeias.garantirCeias.mock.calls[0]).toEqual([{ fake: true }, hoje]);
    expect(dbTermos.eliminarTermosVencidos.mock.calls[0]).toEqual([{ fake: true }, hoje]);
  });
  test("a guarda dos termos que falha: 500, sem detalhe; os outros passos rodam do mesmo jeito", async () => {
    dbTermos.eliminarTermosVencidos.mockRejectedValueOnce(new Error("Invalid object name 'Segredo'"));
    const c = await chamar({ "x-cron-secret": SEGREDO });
    expect([c.res.status, c.res.body.termos, c.res.body.mudancas, c.res.body.ceias]).toEqual([500, { apagados: 0, falhas: 1, interrompido: true }, MUD, { geradas: 2, falhas: 0 }]);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Segredo|object/);
  });
  test("as ceias gerais que falham: 500, sem detalhe; os outros passos rodam do mesmo jeito", async () => {
    dbCeias.garantirCeias.mockRejectedValueOnce(new Error("Invalid object name 'Segredo'"));
    const c = await chamar({ "x-cron-secret": SEGREDO });
    expect([c.res.status, c.res.body.ceias.falhas, c.res.body.mudancas]).toEqual([500, 1, MUD]);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Segredo|object/);
  });
  test("um ponto ou uma mudança que falhou: 500 (o job fica vermelho e o aviso de falha sai), com o resumo; o outro passo roda do mesmo jeito", async () => {
    db.aplicarPontosEncerrados.mockResolvedValueOnce({ encerrados: 1, falhas: 1 });
    const c = await chamar({ "x-cron-secret": SEGREDO });
    expect([c.res.status, c.res.body.pontos, c.res.body.mudancas]).toEqual([500, { encerrados: 1, falhas: 1 }, MUD]);
    dbMud.aplicarMudancas.mockResolvedValueOnce({ ...MUD, falhas: 1 });
    expect((await chamar({ "x-cron-secret": SEGREDO })).res.status).toBe(500);
    db.aplicarPontosEncerrados.mockRejectedValueOnce(new Error("Invalid column name 'Segredo'"));
    const d = await chamar({ "x-cron-secret": SEGREDO });
    expect([d.res.status, d.res.body.mudancas]).toEqual([500, MUD]);
    expect(JSON.stringify(d.res.body)).not.toMatch(/Segredo|column/);
  });
});
