// O TEMPO da entrada recusada (#213, 22/12/2026): a matrícula que não existe não pode responder mais rápido que a que existe com a senha errada (o tempo
// contaria que a matrícula é de alguém). O banco simulado demora de propósito em cada consulta que só a matrícula que existe faz (a senha, a reserva da
// tentativa). A medida contra o SQL Server de verdade, com 100 tentativas de cada: tools/e2e-localdb/e2e-500d-tempo-da-entrada.js.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-tempo-da-entrada-0123456789";
const DEMORA = 60;
const PISO = 500;
jest.mock("../db", () => {
  const demorar = (ms) => new Promise((r) => setTimeout(r, ms));
  const request = () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; }, query: async (texto) => {
    if (/FROM MembroReferencia/.test(texto)) return { recordset: i.id === 20 ? [{ MembroId: 20, Nome: "Ana Souza" }] : [] };
    await demorar(60);
    if (/FROM SenhasPessoa/.test(texto)) return { recordset: [{ SenhaHash: `s1:${"a".repeat(32)}:${"b".repeat(128)}`, Provisoria: false, ProvisoriaExpiraEm: null }] };
    if (/UPDATE t SET\s+Falhas = CASE/.test(texto)) return { recordset: [{ EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false }] };
    return { recordset: [] };
  } }; return r; };
  return { getPool: async () => ({ request }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));

const handler = require("../../AuthEntrar/index.js");

let seq = 0;
async function tempoDe(matricula) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  const t = performance.now();
  await handler(context, { method: "POST", query: {}, headers: { "x-forwarded-for": `177.60.0.${++seq}:1, 40.70.146.136:2` }, body: { matricula, senha: "senha errada 0000" } });
  const ms = performance.now() - t;
  expect(context.res).toMatchObject({ status: 200, body: { sucesso: false, mensagem: expect.stringMatching(/^Matrícula ou senha incorreta/) } });
  return ms;
}
const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
async function medir(vezes) {
  const existe = [], naoExiste = [];
  for (let i = 0; i < vezes; i++) { naoExiste.push(await tempoDe(99999)); existe.push(await tempoDe(20)); }
  return { existe: mediana(existe), naoExiste: mediana(naoExiste), menor: Math.min(...existe, ...naoExiste) };
}
afterEach(() => { delete process.env.ENTRAR_FALHA_MIN_MS; });

test("a recusa sai no mesmo tempo para a matrícula que existe e a que não existe, nunca antes do mínimo", async () => {
  process.env.ENTRAR_FALHA_MIN_MS = String(PISO);
  const m = await medir(5);
  expect(m.menor).toBeGreaterThanOrEqual(PISO);
  expect(Math.abs(m.existe - m.naoExiste)).toBeLessThan(DEMORA / 2);
}, 20000);

test("o controle: sem o tempo mínimo, a que existe demora mais (o que o teste acima mede é de verdade)", async () => {
  process.env.ENTRAR_FALHA_MIN_MS = "0";
  const m = await medir(5);
  expect(m.existe - m.naoExiste).toBeGreaterThan(DEMORA);
}, 20000);

test("sem configuração (ou com lixo nela), o mínimo é 1 segundo", async () => {
  expect(await tempoDe(99999)).toBeGreaterThanOrEqual(1000);
  process.env.ENTRAR_FALHA_MIN_MS = "lixo";
  expect(await tempoDe(20)).toBeGreaterThanOrEqual(1000);
}, 20000);
