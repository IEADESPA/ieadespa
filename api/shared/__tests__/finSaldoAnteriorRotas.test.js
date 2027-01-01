// #339, o que o portão pediu também no jest (antes, só o e2e-339 provava): quem lança e estorna à mão no caixa da congregação, quem recebe a linha
// como estornável e o saldo anterior fora do "Entrou do mês" dos departamentos. As rotas de verdade, com a sessão de verdade; o banco é simulado.
jest.mock("../db", () => ({ getPool: jest.fn(async () => mockPool), sql: { Int: "Int", Date: "Date", NVarChar: () => "NVarChar" } }));
const mockPool = { marca: "pool" };
jest.mock("../escopoRotas", () => ({ ...jest.requireActual("../escopoRotas"), congregacaoNoEscopo: jest.fn(async () => true) }));
const auth = require("../auth");
const { getPool } = require("../db");
const centrosDb = require("../finCentrosDb");
const saldosDb = require("../finSaldosDb");
const naCongregacao = require("../../FinSaldoCongregacoes/index.js");
const noTesouro = require("../../FinTesouro/index.js");
const nosDepartamentos = require("../../FinCentrosCusto/index.js");

let n = 0;
const sessao = (permissoes, extra = {}) => auth.reassinarSessao({ membroId: 9339, sid: `saldo-ant-${++n}`, nome: "Pessoa de Teste", via: "SENHA", nivel: "GLOBAL",
  escopoCongregacoes: "TODAS", permissoes, ...extra });
const GERAL = () => sessao(["financeiro"]);
const SO_VE = () => sessao(["financeiro_ver"]);
const CONSELHO = () => sessao(["conselho_fiscal"]);
const AREA = () => sessao(["financeiro"], { nivel: "AREA", escopoCongregacoes: [12, 13] });
const LOCAL = () => sessao(["financeiro"], { nivel: "CONGREGACAO", escopoCongregacoes: [12] });
async function chamar(rota, method, acao, token, { query = {}, body } = {}) {
  const context = { bindingData: { acao }, log: Object.assign(() => {}, { error: () => {}, warn: () => {} }) };
  await rota(context, { method, headers: { "x-auth-token": token }, query, body });
  return context.res;
}

afterEach(() => { jest.restoreAllMocks(); getPool.mockClear(); });

describe("o caixa da congregação: só a Tesouraria Geral lança e estorna", () => {
  const ENTRADA = { centro: 40, dia: "2027-01-25", categoria: "ANTERIOR", valor: "850,00" };
  test.each([["a área", AREA], ["a congregação", LOCAL], ["quem só vê", SO_VE], ["o Conselho Fiscal", CONSELHO]])("%s: 403, sem chegar ao banco", async (_, quem) => {
    const lancar = jest.spyOn(centrosDb, "lancar").mockResolvedValue({ sucesso: true, id: 1 }), estornar = jest.spyOn(centrosDb, "estornar").mockResolvedValue({ sucesso: true, id: 2 });
    expect((await chamar(naCongregacao, "POST", "entrada", quem(), { body: ENTRADA })).status).toBe(403);
    expect((await chamar(naCongregacao, "POST", "estornar", quem(), { body: { movimento: 1, motivo: "em dobro" } })).status).toBe(403);
    expect([lancar, estornar, getPool].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  });
  test("a Geral lança: 201", async () => {
    const lancar = jest.spyOn(centrosDb, "lancar").mockResolvedValue({ sucesso: true, id: 1 });
    expect((await chamar(naCongregacao, "POST", "entrada", GERAL(), { body: ENTRADA })).status).toBe(201);
    expect(lancar.mock.calls[0][1]).toBe("ENTRADA");
    expect(lancar.mock.calls[0][3]).toBe("congregacoes");
  });
});

describe("a linha estornável, só para quem estorna", () => {
  test.each([["a Geral", GERAL, true], ["quem só vê", SO_VE, false]])("o extrato da congregação, %s", async (_, quem, lanca) => {
    const extrato = jest.spyOn(saldosDb, "extrato").mockResolvedValue({ sucesso: true });
    await chamar(naCongregacao, "GET", "", quem(), { query: { congregacao: "12" } });
    expect(extrato.mock.calls[0][2]).toEqual({ daGeral: true, lanca });
  });
  test.each([["a Geral", GERAL, true], ["quem só vê", SO_VE, false], ["o Conselho Fiscal", CONSELHO, false]])("o livro do tesouro e o dos departamentos, %s", async (_, quem, lanca) => {
    const livro = jest.spyOn(centrosDb, "livro").mockResolvedValue({ sucesso: true });
    for (const rota of [noTesouro, nosDepartamentos]) await chamar(rota, "GET", "livro", quem(), { query: { centro: "2" } });
    expect(livro.mock.calls.map((x) => [x[3], x[4]])).toEqual([["tesouro", { lanca }], ["departamentos", { lanca }]]);
  });
});

/** o banco simulado: guarda os textos e responde com as linhas dadas, na ordem */
function banco(...respostas) {
  const textos = [];
  const pedido = { input: () => pedido, query: async (t) => { textos.push(t.replace(/\s+/g, " ")); const r = respostas.shift(); return { recordsets: r, recordset: r[0] }; } };
  return { textos, request: () => pedido };
}
describe("o painel e o livro dos departamentos no banco", () => {
  test("o saldo anterior fica fora do \"Entrou do mês\" (o valor e a quantidade), e a linha de baixo diz", async () => {
    const b = banco([[{ CentroCustoId: 21, Tipo: "DEPARTAMENTO", Ativo: 1, Nome: "União de Mocidade", Sigla: "UMADESPA", Saldo: 1150, Entrou: 300, NEntradas: 1, NAnteriores: 1, Saiu: null, NSaidas: 0 }],
      [], [], [{ Entradas: 2, Saidas: 0 }]]);
    const p = await centrosDb.painel(b);
    for (const coluna of ["SUM\\(m\\.Valor\\)", "COUNT\\(\\*\\)"]) {
      expect(b.textos[0]).toMatch(new RegExp(`\\(SELECT ${coluna} FROM FinMovimentosCentro m WHERE m\\.CentroCustoId = cc\\.CentroCustoId AND m\\.Tipo = 'ENTRADA' AND m\\.Categoria <> 'ANTERIOR' AND [^)]*DataMovimento`));
    }
    expect(p.numeros.slice(0, 2).map((x) => [x.valor, x.sub])).toEqual([[115000, expect.any(String)], [30000, "1 entrada, fora o saldo anterior"]]);
  });
  test("o aviso de que já há um olha a entrada e o saldo antigo (ABERTURA), sem o estornado", async () => {
    const b = banco([[{ DataMovimento: new Date("2027-01-01T00:00:00Z"), Valor: 850 }]]);
    expect(await centrosDb.saldoAnterior(b, 21)).toEqual({ dia: "2027-01-01", valor: 85000 });
    expect(b.textos[0]).toMatch(/\(m\.Tipo = 'ABERTURA' OR \(m\.Tipo = 'ENTRADA' AND m\.Categoria = 'ANTERIOR'\)\) AND CASE WHEN EXISTS .* END = 0/);
  });
});
