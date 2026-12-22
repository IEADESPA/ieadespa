// "Esqueci a senha": a resposta uniforme (shared/respostaUniforme.js). O pedido do código responde sempre no mesmo prazo, e o e-mail segue por trás; o código
// recusado sai como a entrada recusada (ENTRAR_FALHA_MIN_MS). O banco simulado demora de propósito em cada consulta depois da ficha.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-a-resposta-uniforme-0123456789";
const DEMORA = 60;
const PRAZO = 500;
let mockFalha = null;
const mockGravados = [];
jest.mock("../db", () => {
  const request = () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; }, query: async (texto) => {
    if (/FROM MembroReferencia/.test(texto)) {
      if (mockFalha === "ficha") throw new Error("banco fora");
      return { recordset: i.id === 20 ? [{ MembroId: 20, Nome: "Ana Souza", Email: "ana@exemplo.invalid" }] : [] };
    }
    await new Promise((ok) => setTimeout(ok, 60));
    if (mockFalha === "codigo") throw new Error("banco fora");
    if (/INSERT INTO CodigosAcessoMembro/.test(texto)) mockGravados.push(i.membroId);
    return { recordset: [] };
  } }; return r; };
  return { getPool: async () => ({ request }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => { await new Promise((ok) => setTimeout(ok, 60)); return true; }) }));
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const pedir = require("../../SolicitarCodigoAcessoMembro/index.js");
const confirmar = require("../../ConfirmarCodigoAcessoMembro/index.js");

let seq = 0;
async function chamar(handler, body) {
  const context = { bindingData: {}, log: { error: jest.fn(), info() {}, warn() {}, verbose() {} } };
  const t = performance.now();
  await handler(context, { method: "POST", query: {}, headers: { "x-forwarded-for": `177.61.0.${++seq}:1, 40.70.146.136:2` }, body });
  return { ms: performance.now() - t, res: context.res };
}
const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
async function medir(handler, extra = {}) {
  const um = [], outro = [];
  for (let i = 0; i < 5; i++) {
    const a = await chamar(handler, { matricula: 99999, ...extra }), b = await chamar(handler, { matricula: 20, ...extra });
    expect(b.res).toEqual(a.res);
    um.push(a.ms); outro.push(b.ms);
  }
  return { diferenca: Math.abs(mediana(outro) - mediana(um)), menor: Math.min(...um, ...outro) };
}
beforeEach(() => { mockFalha = null; mockGravados.length = 0; enviarEmailNotificacao.mockClear(); process.env.PEDIR_CODIGO_MS = String(PRAZO); process.env.ENTRAR_FALHA_MIN_MS = String(PRAZO); });
afterAll(() => { delete process.env.PEDIR_CODIGO_MS; delete process.env.ENTRAR_FALHA_MIN_MS; });

test("pedir o código: a mesma resposta no mesmo prazo, e o código e o e-mail saem", async () => {
  const m = await medir(pedir);
  expect(m.menor).toBeGreaterThanOrEqual(PRAZO);
  expect(m.diferenca).toBeLessThan(DEMORA / 2);
  expect(mockGravados).toEqual([20, 20, 20, 20, 20]);
  expect(enviarEmailNotificacao).toHaveBeenCalledTimes(5);
  expect(enviarEmailNotificacao.mock.calls[0][0]).toMatchObject({ email: "ana@exemplo.invalid", aguardarEntrega: false });
}, 20000);

test("pedir o código: o serviço de e-mail demorado não segura a resposta, e o envio termina depois dela", async () => {
  let terminou = false;
  enviarEmailNotificacao.mockImplementationOnce(async () => { await new Promise((ok) => setTimeout(ok, PRAZO)); terminou = true; return true; });
  const r = await chamar(pedir, { matricula: 20 });
  expect(r.res.status).toBe(200);
  expect(r.ms).toBeLessThan(PRAZO + DEMORA * 2);
  expect(terminou).toBe(false);
  await new Promise((ok) => setTimeout(ok, PRAZO));
  expect(terminou).toBe(true);
}, 20000);

test("pedir o código: a falha ao gravar dá a mesma resposta e fica no registro, sem dado de ninguém; o banco fora é erro para todos", async () => {
  const erro = jest.spyOn(console, "error").mockImplementation(() => {});
  mockFalha = "codigo";
  const r = await chamar(pedir, { matricula: 20 });
  expect(r.res).toEqual((await chamar(pedir, { matricula: 99999 })).res);
  expect(r.ms).toBeGreaterThanOrEqual(PRAZO);
  expect(erro).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(erro.mock.calls)).not.toMatch(/exemplo\.invalid|Ana Souza|\b20\b/);
  erro.mockRestore();
  mockFalha = "ficha";
  await expect(chamar(pedir, { matricula: 20 })).rejects.toThrow("banco fora");
  await expect(chamar(pedir, { matricula: 99999 })).rejects.toThrow("banco fora");
}, 20000);

test("confirmar o código: a recusa sai como a da entrada", async () => {
  const m = await medir(confirmar, { codigo: "135790" });
  expect(m.menor).toBeGreaterThanOrEqual(PRAZO);
  expect(m.diferenca).toBeLessThan(DEMORA / 2);
}, 20000);

test("sem configuração (ou com lixo nela), o prazo do pedido é de 3 segundos; a forma errada (400) não espera", async () => {
  process.env.PEDIR_CODIGO_MS = "lixo";
  expect((await chamar(pedir, { matricula: 99999 })).ms).toBeGreaterThanOrEqual(3000);
  const r = await chamar(pedir, { matricula: "0x10" });
  expect(r.res.status).toBe(400);
  expect(r.ms).toBeLessThan(PRAZO);
}, 20000);
