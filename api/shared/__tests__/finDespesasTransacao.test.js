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
jest.mock("../finBlocosDb", () => ({
  pedidoNaTransacao: () => ({ input() { return this; }, async query() { return { recordset: mockLinhas }; } })
}));
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));

const db = require("../finDespesasDb");

beforeEach(() => { mockTransacoes.length = 0; mockLinhas = []; mockCommitFalha = false; });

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
