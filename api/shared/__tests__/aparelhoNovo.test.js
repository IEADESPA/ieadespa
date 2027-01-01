// O aviso no sino quando a conta entra num aparelho novo (issue #320, 29/12/2026: a senha basta para todo cargo, e a pessoa fica sabendo).
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-aparelho-novo-0123456789";

let mockConhecido = false;
let mockQuebra = null;                  // null | "erro" | "trava"
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    if (mockQuebra === "erro") throw new Error("Invalid column name 'AparelhoId'.");
    if (mockQuebra === "trava") return new Promise(() => {});
    if (/AS conhecido/.test(texto)) return { recordset: mockConhecido ? [{ conhecido: 1 }] : [] };
    if (/INSERT INTO Notificacoes/.test(texto)) return { recordset: [{ NotificacaoId: 1 }] };
    return { recordset: [] };
  } }; return r; };
  return { getPool: async () => ({ request: novaRequisicao }), sql: new Proxy({}, { get: () => () => undefined }) };
});

const auth = require("../auth");
const { avisarSeNovo, marcarAparelho, TETO_MS } = require("../aparelhoNovo");
const { getPool } = require("../db");

const SID = "11111111-2222-3333-4444-555555555555";
const APARELHO = "0b0f4a52-6d3a-4a6e-9a5d-1c2d3e4f5a6b";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 Mobile Safari/537.36";
const req = (aparelho, ua = ANDROID) => ({ headers: { "user-agent": ua }, body: { matricula: 20, ...(aparelho === undefined ? {} : { aparelho }) } });
const token = () => auth.reassinarSessao({ membroId: 20, nome: "Ana", via: "MEMBRO", sid: SID, permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
const avisos = () => mockConsultas.filter((c) => /INSERT INTO Notificacoes/.test(c.sql));
let erros;
beforeEach(() => { mockConhecido = false; mockQuebra = null; mockConsultas = []; erros = jest.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => erros.mockRestore());

test("aparelho em que a pessoa nunca entrou: guarda o número na sessão e avisa a PRÓPRIA pessoa, com o dia, a hora e o tipo de aparelho", async () => {
  await avisarSeNovo(await getPool(), req(APARELHO), token());
  expect(mockConsultas[0].inputs).toMatchObject({ sid: SID, m: 20, a: APARELHO });
  expect(avisos()).toHaveLength(1);
  const { inputs } = avisos()[0];
  expect(inputs).toMatchObject({ regraChave: "APARELHO_NOVO", destinatarioMembroId: 20 });
  expect(inputs.mensagem).toMatch(/^Em \d{2}\/\d{2}\/\d{4},? \d{2}:\d{2}.*Aparelho: celular Android\..*Se não foi, troque a sua senha/);
});
test("aparelho em que ela já entrou: sem aviso", async () => {
  mockConhecido = true;
  await avisarSeNovo(await getPool(), req(APARELHO), token());
  expect(avisos()).toHaveLength(0);
});
test("duas entradas juntas no mesmo aparelho novo: só a sessão mais ANTIGA conta como \"já tinha entrado\" (a primeira sempre avisa)", async () => {
  await avisarSeNovo(await getPool(), req(APARELHO), token());
  const consulta = mockConsultas.find((c) => /AS conhecido/.test(c.sql)).sql;
  expect(consulta).toMatch(/s\.CriadoEm < eu\.CriadoEm OR \(s\.CriadoEm = eu\.CriadoEm AND s\.SessaoId < eu\.SessaoId\)/);
  expect(consulta).not.toMatch(/SessaoId <> @sid/);
});
test("sem o número (a tela antiga), ou com um que não tem a forma certa: avisa, e o valor torto nunca vai ao banco", async () => {
  for (const torto of [undefined, null, 7, "", "x", ["a"], `${APARELHO}' OR 1=1`]) {
    mockConsultas = [];
    await avisarSeNovo(await getPool(), req(torto), token());
    expect([torto, avisos().length]).toEqual([torto, 1]);
    expect(mockConsultas.some((c) => /AS conhecido/.test(c.sql))).toBe(false);
  }
});
test("o aviso que falha, ou o banco que não responde: a entrada segue, no máximo TETO_MS depois", async () => {
  mockQuebra = "erro";
  await expect(avisarSeNovo(await getPool(), req(APARELHO), token())).resolves.toBeUndefined();
  expect(erros).toHaveBeenCalled();
  mockQuebra = "trava";
  jest.useFakeTimers();
  try {
    const entrada = avisarSeNovo(await getPool(), req(APARELHO), token());
    await jest.advanceTimersByTimeAsync(TETO_MS);
    await expect(entrada).resolves.toBeUndefined();
  } finally { jest.useRealTimers(); }
  expect(TETO_MS).toBeLessThanOrEqual(2000);
});
test("o aparelho lembrado que renovou fica conhecido, sem aviso", async () => {
  await marcarAparelho(await getPool(), req(APARELHO), { sid: SID, membroId: 20 });
  expect(mockConsultas).toHaveLength(1);
  expect(avisos()).toHaveLength(0);
});
