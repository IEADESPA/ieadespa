// A rota antiga dos relatórios (GestaoRelatoriosDepartamentais) só deixa de GRAVAR o que é de 2027 em diante (#194: o caminho novo tem as chancelas e a conta
// do dinheiro, nas mesmas tabelas). O de 2026 segue igual; ler, sempre.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-" + "x".repeat(30);
let consultas = [], ano = 2026;
const linha = () => ({ relatorioDepartamentalId: 9, congregacaoId: 1, congregacaoNome: "Vila Nova", departamentoId: 2, mesReferencia: 3, anoReferencia: ano, schemaRelatorioId: 5, status: "RASCUNHO" });
const mockResponder = (texto) => {
  consultas.push(texto);
  if (/^\s*(INSERT|UPDATE|DELETE|MERGE)/i.test(texto)) return { recordset: [{ RelatorioDepartamentalId: 9, relatorioDepartamentalId: 9 }], rowsAffected: [1] };
  if (/FROM Congregacoes WHERE/.test(texto)) return { recordset: [{ Nome: "Vila Nova" }] };
  if (/WHERE r\.RelatorioDepartamentalId = @id/.test(texto)) return { recordset: [linha()] };
  if (/FROM SchemasRelatorioDepartamental/.test(texto)) return { recordset: [{ schemaRelatorioId: 5, departamentoId: 2, rotuloPapelLocal: "Líder Local", tipoDepartamento: "SECRETARIA_ADJUNTA" }] };
  return { recordset: [] };
};
jest.mock("../db", () => {
  const tipo = new Proxy(() => ({}), { get: () => tipo, apply: () => ({}) });
  return { sql: tipo, getPool: async () => ({ request: () => { const r = { input: () => r, query: async (t) => mockResponder(t) }; return r; } }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));
const auth = require("../auth");
const rota = require("../../GestaoRelatoriosDepartamentais/index.js");
const token = auth.criarSessao ? auth.reassinarSessao({ membroId: 1, permissoes: ["relatorios_departamentais"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", termosPendentes: [] }) : null;

const tokenDoCargo = (c) => auth.reassinarSessao({ membroId: 2, termosPendentes: [], concessoes: [{ origem: "CARGO", permissoes: ["relatorios_departamentais"], escopoExtensaoNome: null, departamentoId: null, ...c }] });

async function chamar(method, { id, acao, body, query = {}, quem = token } = {}) {
  consultas = [];
  const context = { bindingData: { id, acao }, log: Object.assign(() => {}, { error() {}, warn() {}, info() {} }) };
  await rota(context, { method, body, query, headers: { "x-auth-token": quem } });
  return context.res;
}
const gravou = () => consultas.some((t) => /\b(INSERT INTO|UPDATE|DELETE FROM|MERGE)\b/i.test(t));
const abrir = (anoReferencia) => chamar("POST", { body: { congregacaoId: 1, departamentoId: 2, mesReferencia: 3, anoReferencia } });

describe("2027 em diante: não grava por aqui", () => {
  test.each([[2027], [2028], ["2027"], [2027.5]])("abrir o rascunho de %s", async (a) => {
    const r = await abrir(a);
    expect(r.status).toBe(409);
    expect(r.body.mensagem).toContain("2027");
    expect(gravou()).toBe(false);
  });
  test.each([["PUT", undefined], ["POST", "enviar"], ["POST", "aprovar-area"], ["POST", "corrigir"], ["POST", "aprovar-geral"], ["POST", "retificar"], ["POST", "reabrir"], ["POST", "comentar"]])("%s %s", async (m, acao) => {
    ano = 2027;
    const r = await chamar(m, { id: 9, acao, body: { valores: { casasVisitadas: 3 }, comentario: "x", justificativa: "x" } });
    expect(r.status).toBe(409);
    expect(gravou()).toBe(false);
  });
});
describe("2026: como sempre foi", () => {
  test("abrir, editar e enviar gravam", async () => {
    ano = 2026;
    expect((await abrir(2026)).status).not.toBe(409);
    expect(gravou()).toBe(true);
    expect((await chamar("PUT", { id: 9, body: { eventos: { local: 1 } } })).status).toBe(200);
    expect(gravou()).toBe(true);
    expect((await chamar("POST", { id: 9, acao: "enviar", body: {} })).status).toBe(200);
    expect(gravou()).toBe(true);
  });
  // decisão do responsável de 18/12/2026: ninguém lança os totais de 2026; quem já lançava segue até o fim do ano
  test.each([["o dirigente", { nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }], ["o líder local", { nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], departamentoId: 2 }],
    ["o pastor de área", { nivel: "AREA", escopoCongregacoes: ["Vila Nova"] }], ["o líder geral", { nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS", departamentoId: 2 }]])("%s, posto pela Estrutura, lê e não grava", async (_n, c) => {
    ano = 2026;
    const quem = tokenDoCargo(c);
    for (const pedido of [["POST", { body: { congregacaoId: 1, departamentoId: 2, mesReferencia: 12, anoReferencia: 2026 } }], ["PUT", { id: 9, body: { eventos: { local: 1 } } }], ["POST", { id: 9, acao: "enviar", body: {} }]]) {
      const r = await chamar(pedido[0], { ...pedido[1], quem });
      expect(r.status).toBe(403);
      expect(gravou()).toBe(false);
    }
    expect((await chamar("GET", { id: 9, quem })).status).toBe(200);
  });
  test("o Secretário Geral posto pela Estrutura segue como antes", async () => {
    ano = 2026;
    await chamar("PUT", { id: 9, body: { eventos: { local: 1 } }, quem: tokenDoCargo({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }) });
    expect(gravou()).toBe(true);
  });
  test("ler o de 2027 continua", async () => { ano = 2027; expect((await chamar("GET", { id: 9 })).status).toBe(200); });
});
