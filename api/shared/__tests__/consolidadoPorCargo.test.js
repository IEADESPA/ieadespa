// O consolidado e a lista dos relatórios dos departamentos: cada um vê o do seu departamento, no seu território; quem responde pela igreja toda vê os 8. Vale
// concessão por concessão: a pessoa de dois cargos soma os dois alcances, e um não alarga o outro. (No SQL Server de verdade: e2e-530.)
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-" + "x".repeat(30);
let mockConsultas = [];
const mockCongregacoes = [{ CongregacaoId: 1, Nome: "Central" }, { CongregacaoId: 2, Nome: "Vila" }];
const mockLinhas = [1, 2].flatMap((c) => [7, 8].map((d) => ({ relatorioDepartamentalId: c * 10 + d, departamentoId: d, sigla: `D${d}`, nome: `Departamento ${d}`,
  congregacaoId: c, congregacaoNome: mockCongregacoes[c - 1].Nome, status: "ENVIADO", mesReferencia: 1, anoReferencia: 2027, eventosLocal: 1, valorParaGeral: 10, valorParaLocal: 5 })));
const mockResponder = (texto, inputs) => {
  if (/SELECT CongregacaoId, Nome FROM Congregacoes WHERE/.test(texto)) return mockCongregacoes.filter((c) => Object.values(inputs).map(Number).includes(c.CongregacaoId));
  if (/SELECT CongregacaoId, Nome FROM Congregacoes/.test(texto)) return mockCongregacoes;
  if (/^SELECT CongregacaoId FROM Congregacoes/.test(texto.trim())) return mockCongregacoes.map(({ CongregacaoId }) => ({ CongregacaoId }));
  if (/CROSS JOIN Departamentos d/.test(texto)) return mockLinhas.filter((x) => [inputs.cong0, inputs.cong1].includes(x.congregacaoId)).map((x) => ({ ...x }));
  if (/SELECT r\.RelatorioDepartamentalId AS/.test(texto)) return mockLinhas.map((x) => ({ ...x }));
  return [];
};
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; },
    query: async (sql) => { mockConsultas.push({ sql, inputs: { ...inputs } }); return { recordset: mockResponder(sql, inputs), rowsAffected: [0] }; } }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));
const auth = require("../auth");
const consolidado = require("../../GestaoConsolidadoDepartamental/index.js");
const lista = require("../../GestaoRelatoriosDepartamentais/index.js");

const P = ["relatorios_departamentais"];
const cargo = (nivel, escopoCongregacoes, departamentoId = null) => ({ origem: "CARGO", permissoes: P, nivel, escopoCongregacoes, escopoExtensaoNome: null, departamentoId });
const LIDER_GERAL = cargo("DEPARTAMENTO", "TODAS", 7), LIDER_LOCAL = cargo("CONGREGACAO", ["Central"], 7), DIRIGENTE = cargo("CONGREGACAO", ["Central"]);
const SECRETARIA = cargo("GLOBAL", "TODAS");
async function pedir(rota, concessoes, query) {
  mockConsultas = [];
  const token = auth.reassinarSessao({ membroId: 5, via: "SENHA", termosPendentes: [], concessoes });
  const context = { bindingData: {}, log: Object.assign(() => {}, { error() {}, info() {}, warn() {} }) };
  await rota(context, { method: "GET", query, body: {}, headers: { "x-auth-token": token } });
  return context.res;
}
const CAMPO = { nivel: "campo", mes: "1", ano: "2027" }, CENTRAL = { nivel: "congregacao", id: "1", mes: "1", ano: "2027" };
const deptos = (r) => r.body.porDepartamento.map((d) => `${d.departamentoId}:${d.totalCongregacoes}`).join();
const doRelatorio = () => mockConsultas.filter((c) => /RelatoriosDepartamentais/.test(c.sql));
const NA_CONSULTA = /DepartamentoId IN \(SELECT CAST\(value AS INT\) FROM OPENJSON\(@/;

describe("o consolidado do seu departamento", () => {
  test("o líder geral: a igreja toda, só o departamento dele", async () => {
    const r = await pedir(consolidado, [LIDER_GERAL], CAMPO);
    expect(r.status).toBe(200);
    expect(deptos(r)).toBe("7:2");
    expect(r.body.totais.valorParaGeral).toBe(20);
  });
  test("o líder local: a congregação dele, só o departamento dele", async () => {
    expect(deptos(await pedir(consolidado, [LIDER_LOCAL], CENTRAL))).toBe("7:1");
    expect((await pedir(consolidado, [LIDER_LOCAL], { ...CENTRAL, id: "2" })).status).toBe(403);
    expect((await pedir(consolidado, [LIDER_LOCAL], CAMPO)).status).toBe(403);
  });
  test("o histórico, o campo e o porte levam o mesmo filtro ao banco", async () => {
    const r = await pedir(consolidado, [LIDER_GERAL], { ...CAMPO, historico: "12", campo: "ofertas", departamentoId: "7", porte: "1" });
    expect(r.status).toBe(200);
    const c = doRelatorio();
    expect(c).toHaveLength(4);
    for (const x of c) { expect(x.sql).toMatch(NA_CONSULTA); expect(Object.values(x.inputs)).toContain("[7]"); }
  });
  test.each([["8"], ["999"]])("o campo do departamento %s, que não é o dele: a mesma recusa, exista ou não", async (departamentoId) => {
    const r = await pedir(consolidado, [LIDER_GERAL], { ...CAMPO, campo: "ofertas", departamentoId });
    expect([r.status, r.body.mensagem]).toEqual([403, "Fora do seu escopo de atuação."]);
    expect(doRelatorio()).toHaveLength(0);
  });
  test("dois cargos: cada um com o alcance dele, sem emprestar", async () => {
    expect(deptos(await pedir(consolidado, [LIDER_GERAL, DIRIGENTE], CAMPO))).toBe("7:2,8:1");
  });
});
describe("quem responde por todos continua vendo todos", () => {
  test("a Secretaria Geral e a Presidência: os departamentos da igreja toda, sem filtro", async () => {
    const r = await pedir(consolidado, [SECRETARIA], { ...CAMPO, historico: "12", campo: "ofertas", departamentoId: "8", porte: "1" });
    expect(deptos(r)).toBe("7:2,8:2");
    for (const x of doRelatorio()) expect(x.sql).not.toMatch(/OPENJSON/);
  });
  test("o dirigente: os departamentos da congregação dele", async () => { expect(deptos(await pedir(consolidado, [DIRIGENTE], CENTRAL))).toBe("7:1,8:1"); });
});
describe("a lista segue a mesma regra", () => {
  const ids = (r) => r.body.map((x) => x.relatorioDepartamentalId).join();
  test("um cargo e dois cargos", async () => {
    expect(ids(await pedir(lista, [LIDER_GERAL], {}))).toBe("17,27");
    expect(ids(await pedir(lista, [LIDER_GERAL, DIRIGENTE], {}))).toBe("17,18,27");
    expect(ids(await pedir(lista, [SECRETARIA], {}))).toBe("17,18,27,28");
  });
  test("o formulário vigente: o do seu departamento", async () => {
    expect((await pedir(lista, [LIDER_GERAL], { schema: "1", departamentoId: "8" })).status).toBe(403);
    expect((await pedir(lista, [LIDER_GERAL], { schema: "1", departamentoId: "7" })).status).toBe(200);
    expect((await pedir(lista, [DIRIGENTE], { schema: "1", departamentoId: "8" })).status).toBe(200);
  });
});
