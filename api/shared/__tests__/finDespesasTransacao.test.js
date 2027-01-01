// Como termina a transação dos atos das despesas (#137; api/CLAUDE.md, regra 7, a #200): a recusa (o resultado com sucesso false) e o erro DESFAZEM
// pelo shared/transacao.js, e o commit recusado também desfaz e o erro sobe; nunca a transação aberta. O defeito que este teste segura: depois da
// mescla da #203, o desfazerTransacao saiu do shared/db.js, e o finDespesasDb ainda o pedia de lá (undefined): a recusa deixava a transação aberta.
// O banco é simulado (a transação anota o que lhe pediram); o caminho no banco de verdade está no e2e-137.
const mockTransacoes = [];
let mockLinhas = [];
let mockCommitFalha = false;
jest.mock("../db", () => {
  class Transaction {
    constructor() { this.feito = []; mockTransacoes.push(this); }
    async begin() { this.feito.push("begin"); }
    async commit() { this.feito.push("commit"); if (mockCommitFalha) throw Object.assign(new Error("recusado"), { code: "EREQINPROG" }); }
    async rollback() { this.feito.push("rollback"); }
  }
  const tipo = () => "tipo";
  return { sql: { Transaction, Int: "Int", Bit: "Bit", NVarChar: tipo, Date: "Date", Decimal: tipo }, getPool: jest.fn() };
});
const mockPedidos = [];
let mockUltimos = [];
jest.mock("../finBlocosDb", () => ({
  pedidoNaTransacao: () => ({ input() { return this; }, async query(texto) { mockPedidos.push(texto); return { recordset: /FROM FinRepasses/.test(texto) ? mockUltimos : mockLinhas }; } })
}));
jest.mock("../finTravaMes", () => ({ pegarTravaDoFechamento: async () => true, mesFechadoNoDia: async () => false, OCUPADO: "ocupado" }));
jest.mock("../financeiroSeguro", () => ({ ...jest.requireActual("../financeiroSeguro"), obterTrava: async () => true }));
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));

const db = require("../finDespesasDb");

beforeEach(() => { mockTransacoes.length = 0; mockPedidos.length = 0; mockLinhas = []; mockUltimos = []; mockCommitFalha = false; });

describe("a transação dos atos das despesas termina sempre (regra 7)", () => {
  test("o tipo que não existe: a recusa desfaz a transação (rollback), sem commit", async () => {
    const r = await db.tipoLigar({}, { id: 5, por: 60001 });
    expect(r).toMatchObject({ sucesso: false, naoExiste: true });
    expect(mockTransacoes[0].feito).toEqual(["begin", "rollback"]);
  });
  test("o tipo já ligado: o conflito também desfaz", async () => {
    mockLinhas = [{ Nome: "Luz", Ativo: true }];
    const r = await db.tipoLigar({}, { id: 5, por: 60001 });
    expect(r).toMatchObject({ sucesso: false, conflito: true });
    expect(mockTransacoes[0].feito).toEqual(["begin", "rollback"]);
  });
  test("o ato que deu certo: commit, sem rollback", async () => {
    mockLinhas = [{ Nome: "Luz", Ativo: false }];
    const r = await db.tipoLigar({}, { id: 5, por: 60001 });
    expect(r).toMatchObject({ sucesso: true });
    expect(mockTransacoes[0].feito).toEqual(["begin", "commit"]);
  });
  test("o commit recusado: desfaz e o erro sobe (nunca 'gravado' sem ter gravado)", async () => {
    mockLinhas = [{ Nome: "Luz", Ativo: false }];
    mockCommitFalha = true;
    await expect(db.tipoLigar({}, { id: 5, por: 60001 })).rejects.toThrow("recusado");
    expect(mockTransacoes[0].feito).toEqual(["begin", "commit", "rollback"]);
  });
});

describe("quem autorizou não anota o pagamento da mesma despesa (a regra dele de 22/12/2026)", () => {
  const PRESIDENTE = 70001, TESOUREIRA = 60001;
  const aceita = (autorizou) => ({ DespesaId: 7, CongregacaoId: 2, Congregacao: "Vila Nova", Situacao: "ACEITA", Jeito: "FIXA", Valor: 6000, QuemPaga: "GERAL",
    Tipo: "Aluguel", PresidentePor: autorizou, Mes: new Date("2027-01-01") });
  /** o pool: a leitura de antes da transação (e o nome do banco) */
  const pool = (linha) => ({ request: () => ({ input() { return this; }, async query(texto) { return { recordset: /DB_NAME/.test(texto) ? [{ Banco: "x" }] : [linha] }; } }) });
  const pagar = (p, por) => db.pagar(p, { id: 7, dados: { dia: "2027-02-10", de: "CONTA_GERAL" }, por });
  const gravou = () => mockPedidos.some((t) => /UPDATE FinDespesas SET Situacao = N'PAGA'/.test(t));
  beforeAll(() => jest.useFakeTimers({ now: new Date("2027-02-16T15:00:00Z") }));
  afterAll(() => jest.useRealTimers());

  test("quem autorizou: recusado antes de subir o comprovante e de abrir a transação", async () => {
    const r = await pagar(pool(aceita(PRESIDENTE)), PRESIDENTE);
    expect(r).toEqual({ sucesso: false, conflito: true, mensagem: "Quem autorizou esta despesa não anota o pagamento dela: outra pessoa da Tesouraria Geral anota." });
    expect(mockTransacoes).toHaveLength(0);
  });
  test("a conferência se repete DENTRO da transação, com a despesa travada: nada gravado e a transação desfeita", async () => {
    mockLinhas = [aceita(PRESIDENTE)];
    const r = await pagar(pool(aceita(null)), PRESIDENTE);
    expect(r).toMatchObject({ sucesso: false, conflito: true });
    expect(gravou()).toBe(false);
    expect(mockTransacoes[0].feito).toEqual(["begin", "rollback"]);
  });
  test("outra pessoa paga a que o Presidente autorizou", async () => {
    mockLinhas = [aceita(PRESIDENTE)];
    const r = await pagar(pool(aceita(PRESIDENTE)), TESOUREIRA);
    expect(r).toMatchObject({ sucesso: true, situacao: "PAGA" });
    expect(gravou()).toBe(true);
    expect(mockTransacoes[0].feito).toEqual(["begin", "commit"]);
  });
  test("a fixa paga com o mês dela já fechado pela congregação passa para o primeiro mês aberto, e a mensagem diz (#217, o menor 5 do portão)", async () => {
    mockLinhas = [aceita(null)];
    mockUltimos = [{ Mes: new Date("2027-01-01") }, { Mes: new Date("2027-02-01") }];
    const r = await pagar(pool(aceita(null)), TESOUREIRA);
    expect(r.mensagem).toContain(" O relatório de janeiro já fechou: ela entra no de março. A fixa sai do próximo repasse");
    expect(mockPedidos.find((t) => /FROM FinRepasses/.test(t))).toMatch(/Ultimo = 1 AND Situacao = N'ACEITO'/);
    mockUltimos = [];
    expect((await pagar(pool(aceita(null)), TESOUREIRA)).mensagem).not.toContain("já fechou");
  });
  test("a despesa é lida com quem autorizou (sem a coluna, a regra não valeria no banco de verdade)", async () => {
    mockLinhas = [aceita(PRESIDENTE)];
    await pagar(pool(aceita(PRESIDENTE)), TESOUREIRA);
    expect(mockPedidos[0]).toMatch(/SELECT[^;]*d\.PresidentePor[^;]*FROM FinDespesas d WITH \(UPDLOCK, HOLDLOCK\)/);
  });
});

describe("a nota antes de pagar a comum (#354)", () => {
  const TESOUREIRA = 60001;
  const comum = (nota) => ({ DespesaId: 7, CongregacaoId: 2, Congregacao: "Vila Nova", Situacao: "ACEITA", Jeito: "COMUM", Valor: 480, QuemPaga: "GERAL",
    Tipo: "Luz", PresidentePor: null, Mes: new Date("2027-02-01"), NotaNome: nota });
  const pool = (linha) => ({ request: () => ({ input() { return this; }, async query(texto) { return { recordset: /DB_NAME/.test(texto) ? [{ Banco: "x" }] : [linha] }; } }) });
  const FOTO = { buffer: Buffer.from("x"), tipo: "image/jpeg" };
  let armazem;
  const pagar = (p, o = {}) => db.pagar(p, { id: 7, dados: { dia: "2027-02-10", de: "CONTA_GERAL" }, por: TESOUREIRA, guardar: armazem.comprovante, guardarNota: armazem.nota, apagar: armazem.apagar, ...o });
  const gravou = (rx) => mockPedidos.some((t) => rx.test(t));
  const PAGA = /UPDATE FinDespesas SET Situacao = N'PAGA'/, NOTA = /UPDATE FinDespesas SET NotaNome = @nn/;
  let livros;
  beforeAll(() => jest.useFakeTimers({ now: new Date("2027-02-16T15:00:00Z") }));
  afterAll(() => jest.useRealTimers());
  beforeEach(() => {
    armazem = { comprovante: jest.fn(async () => "dsc-1"), nota: jest.fn(async () => "dsn-1"), apagar: jest.fn(async () => {}) };
    livros = jest.spyOn(require("../finSaldosDb"), "livros").mockResolvedValue(new Map([[2, { abertura: null, pix: [{ dia: "2027-02-01", valor: 290000, n: 1 }], entregas: [], partes: [] }]]));
  });
  afterEach(() => livros.mockRestore());

  test("sem a nota: recusada antes de subir o comprovante e de abrir a transação", async () => {
    const r = await pagar(pool(comum(null)), { comprovante: FOTO, arquivo: "pix.jpg" });
    expect(r).toMatchObject({ sucesso: false });
    expect(r.mensagem).toMatch(/^Falta a nota:/);
    expect(armazem.comprovante).not.toHaveBeenCalled();
    expect(mockTransacoes).toHaveLength(0);
  });
  test("a nota anexada no pagamento fica guardada com ele, na mesma transação", async () => {
    mockLinhas = [comum(null)];
    const r = await pagar(pool(comum(null)), { nota: FOTO, notaArquivo: "boleto.jpg", comprovante: FOTO, arquivo: "pix.jpg" });
    expect(r).toMatchObject({ sucesso: true, situacao: "PAGA", caixa: 242000 });
    expect(gravou(NOTA) && gravou(PAGA)).toBe(true);
    expect(mockTransacoes).toHaveLength(1);
    expect(armazem.apagar).not.toHaveBeenCalled();
  });
  test("a que já tem a nota: paga como sempre", async () => {
    mockLinhas = [comum("dsn-0")];
    expect(await pagar(pool(comum("dsn-0")))).toMatchObject({ sucesso: true });
    expect(gravou(NOTA)).toBe(false);
  });
  test("a congregação anexou no mesmo instante: a nota dela fica, nada é pago sem a Geral ver, e os dois arquivos somem", async () => {
    mockLinhas = [comum("dsn-0")];
    const r = await pagar(pool(comum(null)), { nota: FOTO, notaArquivo: "boleto.jpg", comprovante: FOTO, arquivo: "pix.jpg" });
    expect(r).toMatchObject({ sucesso: false, conflito: true, mensagem: "A congregação acabou de anexar a nota desta despesa: confira a nota e anote o pagamento de novo." });
    expect(gravou(NOTA) || gravou(PAGA)).toBe(false);
    expect(armazem.apagar.mock.calls.map((x) => x[0]).sort()).toEqual(["dsc-1", "dsn-1"]);
  });
});
