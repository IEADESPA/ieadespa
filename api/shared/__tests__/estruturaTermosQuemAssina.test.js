// #242 — quem assina os termos de posse e abre os de todos: o Presidente e o Secretário Geral, pela mesma régua do acesso e da cadeira (o mandato da Geral
// confirmado, a pessoa ativa no rol e com 90 dias de membro). Pelas quatro rotas (api/EstruturaTermos): a lista para assinar, o termo, o PDF e a assinatura.
// O banco é simulado pelo TEXTO da consulta; no banco de verdade, o e2e-226b (tools/e2e-localdb).
let mockMandatos = [];
let mockConsultas = [];
const mockTermo = { TermoId: 7, Ano: 2027, AceitoEm: "2027-01-05T12:00:00Z", PessoaId: 60, PessoaNome: "Titular Exemplo", Posicao: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7, CongId: 7, CongNome: "Vila Teste",
  Inicio: "2027-01-01", Fim: "2027-12-31", CargoNome: "Secretário", CargoNivel: "CONGREGACAO", Posicoes: 2, TermoModelo: "SECRETARIO", MandatoId: 90, PostoPor: 5, Codigo: "D4M8K27QX", Protocolo: "TP-2027-00001" };
jest.mock("../db", () => {
  const pedido = () => { const p = {}; const r = { input: (n, _t, v) => { p[n] = v; return r; }, query: async (q) => {
    mockConsultas.push({ q, p });
    const linhas = /UPDATE t SET/.test(q) ? [{ TermoId: 7 }]
      : /FROM EstruturaTermos t\s+JOIN EstruturaMandatos em/.test(q) ? [mockTermo]
        : /FROM EstruturaMandatos em JOIN EstruturaCargos ec/.test(q) ? mockMandatos.filter((x) => (p.m === undefined || x.MembroId === p.m) && (x.EscopoTipo === "GLOBAL" || !/EscopoTipo = N'GLOBAL'/.test(q)))
          : /FROM EstruturaTermoModelos WHERE/.test(q) ? [{ Chave: "SECRETARIO", Nome: "Secretário", Texto: "Servir com zelo.", Regimento: null }]
            : /SELECT m\.Cpf, m\.Endereco/.test(q) ? [{ Cpf: "52998224725", Endereco: "Rua de Mentira, 10" }] : [];
    return { recordset: linhas, recordsets: [linhas], rowsAffected: [linhas.length] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return pedido(); } }
  return { getPool: async () => ({ request: pedido }), sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true) }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: jest.fn() }));
jest.mock("../pdfTermoPosse", () => ({ gerarPdfTermo: jest.fn(async () => Buffer.from("%PDF-1.3 de mentira")), urlDoQr: (c) => `https://exemplo.test/${c}` }));

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const handler = require("../../EstruturaTermos/index.js");

const diasAtras = (n) => new Date(Date.parse(`${hojeBrasilia()}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const mandato = (Cargo, extra) => ({ MembroId: 31, Cargo, Nome: Cargo, Situacao: "ATIVO", DataAdmissao: "2020-01-10", EscopoTipo: "GLOBAL", Confirmado: 1, ...extra });
// a sessão de membro: estas rotas não pedem permissão nenhuma, só quem a pessoa é
const token = () => auth.reassinarSessao({ membroId: 31, via: "SENHA", fator: { via: "SENHA", em: Date.now() }, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] });
async function chamar(acao, id, metodo = "GET", corpo) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: { "x-auth-token": token() } });
  return context.res;
}
const asQuatro = async () => [await chamar("assinar"), await chamar("termo", "7"), await chamar("pdf", "7"), await chamar("assinar", undefined, "POST", { termoIds: [7], frase: true, senha: "Senha de mentira" })];
const assinou = () => mockConsultas.some((c) => /UPDATE t SET/.test(c.q));
beforeEach(() => { mockConsultas = []; mockMandatos = []; });

describe.each([["Presidente", "PRESIDENTE", "PresidenteId"], ["Secretário Geral", "SECRETARIO", "SecretarioId"]])("%s", (cargo, papel, coluna) => {
  test("confirmado: lista, abre com o CPF, baixa o PDF e assina", async () => {
    mockMandatos = [mandato(cargo)];
    const [lista, termo, pdf, assinar] = await asQuatro();
    expect([lista.status, termo.status, pdf.status, assinar.status]).toEqual([200, 200, 200, 200]);
    expect(lista.body.papel).toBe(papel);
    expect(JSON.stringify(termo.body)).toContain("529.982.247-25");
    expect(mockConsultas.find((c) => /UPDATE t SET/.test(c.q)).q).toContain(`SET ${coluna} = @eu`);
  });
  test.each([["sem a confirmação", { Confirmado: 0 }], ["o mandato fora do escopo da Geral", { EscopoTipo: "AREA" }], ["inativo no rol", { Situacao: "INATIVO" }], ["com 10 dias de membro", { DataAdmissao: diasAtras(10) }]])(
    "%s: 404 nas quatro, igual ao termo que não existe, e nada é assinado", async (_n, extra) => {
      mockMandatos = [mandato(cargo, extra)];
      const quatro = await asQuatro();
      expect(quatro.map((r) => [r.status, r.body.mensagem])).toEqual(Array(4).fill([404, "Termo não encontrado."]));
      expect(assinou()).toBe(false);
    });
});
test("os outros cargos da Geral, mesmo confirmados, não assinam nem abrem os termos", async () => {
  mockMandatos = [mandato("1º Vice-Presidente"), mandato("2º Secretário Geral"), mandato("1º Titular do Conselho Fiscal")];
  expect((await asQuatro()).map((r) => r.status)).toEqual([404, 404, 404, 404]);
  expect(assinou()).toBe(false);
});
