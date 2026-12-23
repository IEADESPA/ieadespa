// #242 (22/12/2026): o aviso do sino chega também a quem tem a permissão só pelo cargo da Geral posto na Estrutura. O banco é simulado por TEXTO da consulta
// (Lideranca e o mandato, cada um com a resposta dele); o fim do mandato e a medida cautelar contra o SQL Server estão em tools/e2e-localdb/e2e-226-diretoria-geral.js.
let mockConsultas = [], mockLideranca = [], mockMandatos = [];
jest.mock("../db", () => ({ getPool: async () => null, sql: new Proxy({}, { get: () => () => undefined }) }));
const { resolverDestinatariosPorPermissao } = require("../notificacoes");

const pool = { request: () => {
  const entradas = {};
  const r = { input: (nome, ...resto) => { entradas[nome] = resto[resto.length - 1]; return r; },
    query: async (texto) => { mockConsultas.push({ texto, entradas }); return { recordset: /FROM Lideranca l/.test(texto) ? mockLideranca : /FROM EstruturaMandatos em/.test(texto) ? mockMandatos : [] }; } };
  return r;
} };
const pessoa = (membroId, extra = {}) => ({ membroId, nome: `Pessoa ${membroId}`, email: null, ...extra });
const doMandato = () => mockConsultas.find((c) => /FROM EstruturaMandatos em/.test(c.texto));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2027-01-02T01:30:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });   // 01/01/2027, 22h30 em Brasília
  mockConsultas = []; mockLideranca = []; mockMandatos = [];
});
afterEach(() => jest.useRealTimers());

test("quem tem a permissão só pelo cargo da Geral recebe, com o mesmo formato de quem a tem em Permissões", async () => {
  mockLideranca = [pessoa(1)]; mockMandatos = [pessoa(2, { admissao: new Date("2020-01-01T00:00:00Z") })];
  expect(await resolverDestinatariosPorPermissao(pool, { permissao: "estrutura", nivel: "GLOBAL" })).toEqual([pessoa(1), pessoa(2)]);
});
test("quem a tem dos dois jeitos recebe uma vez só", async () => {
  mockLideranca = [pessoa(1)]; mockMandatos = [pessoa(1, { admissao: null }), pessoa(3, { admissao: null })];
  expect((await resolverDestinatariosPorPermissao(pool, { permissao: "estrutura", nivel: "GLOBAL", soEscopoGeral: true })).map((d) => d.membroId)).toEqual([1, 3]);
});
test("só o mandato que vale hoje (o dia de Brasília), de quem está no rol, com aquela permissão e a recertificação dela em dia", async () => {
  await resolverDestinatariosPorPermissao(pool, { permissao: "estrutura", nivel: "GLOBAL" });
  const { texto, entradas } = doMandato();
  expect(texto).toMatch(/em\.EncerradoEm IS NULL AND em\.Inicio <= @hoje AND em\.Fim >= @hoje/);
  expect(texto).toMatch(/m\.Status = 'ATIVO'/);
  expect(texto).toMatch(/r\.MembroId = em\.MembroId AND r\.Permissao = @permissaoNome AND r\.Status = 'EXPIRADA'/);
  expect(entradas).toMatchObject({ hoje: "2027-01-01", permissao: "%,estrutura,%", permissaoNome: "estrutura" });
});
test("antes dos 90 dias de membro o cargo ainda não dá acesso: não recebe", async () => {
  mockMandatos = [pessoa(4, { admissao: new Date("2026-12-01T00:00:00Z") }), pessoa(5, { admissao: new Date("2026-06-01T00:00:00Z") })];
  expect((await resolverDestinatariosPorPermissao(pool, { permissao: "estrutura" })).map((d) => d.membroId)).toEqual([5]);
});
test("o aviso de outro nível (a congregação, a área) não vai aos cargos da Geral", async () => {
  mockLideranca = [pessoa(1)]; mockMandatos = [pessoa(2, { admissao: null })];
  expect((await resolverDestinatariosPorPermissao(pool, { permissao: "pessoas", nivel: "CONGREGACAO" })).map((d) => d.membroId)).toEqual([1]);
});
