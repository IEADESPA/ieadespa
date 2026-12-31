// A exclusão da ficha (#341) não anda com a importação no meio: o lote grava centenas de fichas numa transação, e a menor vaga e a lista dele mudariam por baixo.
// O banco é de mentira; as corridas de verdade estão em tools/e2e-localdb/e2e-341-excluir-ficha.js.
const mockPedidos = [];
let mockTrava = 0, mockImportando = false, mockFichas = [], mockMexidas = [];
jest.mock("../transacaoCurta", () => ({
  emTransacao: async (pool, fazer) => {
    const rq = () => { const p = { input: () => p, query: async (t) => { mockPedidos.push(t);
      if (/sp_getapplock/.test(t)) return { recordset: [{ rc: mockTrava }] };
      if (/IMPORTANDO/.test(t)) return { recordset: mockImportando ? [{ ha: 1 }] : [] };
      if (/SELECT m\.MembroId, m\.Nome/.test(t)) return { recordset: mockFichas };
      if (/AS mexida/.test(t)) return { recordset: mockMexidas };
      return { recordset: [] }; } }; return p; };
    return fazer({ rq, transacao: {}, desistir: async () => { mockPedidos.push("desistiu"); } });
  }
}));
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: async () => {} }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: async () => ({ ok: true, via: "SENHA" }), respostaDaRecusa: () => ({}) }));
const { excluir, conferir } = require("../excluirFichaDb");

const pedir = () => excluir({}, { membroId: 1 }, { matriculas: [7], motivo: "SAIU_ANTES", senha: "x" }, "2027-01-10");
beforeEach(() => { mockPedidos.length = 0; mockTrava = 0; mockImportando = false; mockFichas = []; mockMexidas = []; });

describe("excluir a ficha com a importação da planilha", () => {
  test("em andamento: 409, dizendo para esperar, e nenhuma ficha é tocada", async () => {
    mockImportando = true;
    const r = await pedir();
    expect(r.erro).toMatchObject({ status: 409, body: { sucesso: false, mensagem: "A importação da planilha está em andamento. Espere ela terminar." } });
    expect(mockPedidos.pop()).toBe("desistiu");
    expect(mockPedidos.some((t) => /MembroReferencia/.test(t))).toBe(false);
  });
  test("um lote gravando agora (a trava não vem): o mesmo 409", async () => {
    mockTrava = -1;
    expect((await pedir()).erro.status).toBe(409);
    expect(mockPedidos.some((t) => /MembroReferencia/.test(t))).toBe(false);
  });
  test("sem importação: a trava dela vem antes de qualquer ficha, e a exclusão segue", async () => {
    expect((await pedir()).erro.status).toBe(404);   // (o banco de mentira não tem a ficha)
    expect(mockPedidos[0]).toMatch(/sp_getapplock/);
    expect(mockPedidos.some((t) => /MembroReferencia/.test(t))).toBe(true);
  });
});

describe("o que a resposta diz", () => {
  test("a matrícula que não existe, no meio de um lote, é dita: não some calada", async () => {
    mockFichas = [{ MembroId: 7, Nome: "Pessoa Teste", Status: "ATIVO" }];
    const r = await excluir({}, { membroId: 1 }, { matriculas: [7, 8, 9], motivo: "SAIU_ANTES", senha: "x" }, "2027-01-10");
    expect(r.body).toMatchObject({ sucesso: true, excluidas: [7], ficam: [], naoAchadas: [8, 9] });
  });
  test("a ficha que alguém já cadastrou ou corrigiu à mão vem marcada: essa mudança antiga continua na trilha", async () => {
    mockFichas = [{ MembroId: 7, Nome: "Pessoa Teste", Status: "ATIVO" }, { MembroId: 8, Nome: "Outra Teste", Status: "ATIVO" }];
    mockMexidas = [{ mexida: 8 }];
    const textos = [], rq = () => { const p = { input: () => p, query: async (t) => { textos.push(t); return { recordset: /SELECT m\.MembroId, m\.Nome/.test(t) ? mockFichas : /AS mexida/.test(t) ? mockMexidas : [] }; } }; return p; };
    expect((await conferir(rq, [7, 8], 1)).map((f) => f.naTrilha)).toEqual([false, true]);
    const t = textos.find((x) => /AS mexida/.test(x));
    expect(t).toMatch(/Acao NOT LIKE N'Importou pessoa do sistema pago%'/);   // a linha da importação não tem o nome
    expect(t).toMatch(/FichasExcluidas/);                                     // nem conta a trilha de quem teve o número antes
  });
});
