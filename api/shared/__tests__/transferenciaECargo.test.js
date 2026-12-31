// A TRANSFERÊNCIA DE QUEM TEM CARGO (28/12/2026): o cargo que é só da congregação (o vice, os secretários, os tesoureiros) acaba antes da transferência, e a
// recusa diz o que fazer; quem tem cargo da área ou da Geral só a Secretaria Geral transfere, e o cargo dele continua. O banco é simulado pelo TEXTO da
// consulta; o SQL Server de verdade está no roteiro tools/e2e-localdb/e2e-2812-cargo-e-transferencia.js. Dados de mentira.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const nova = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v], rowsAffected: [1] }; }
    return { recordset: [], recordsets: [[]], rowsAffected: [1] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return nova(); } }
  return { getPool: async () => ({ request: nova }), sql: new Proxy({ Transaction, Request }, { get: (alvo, p) => (p in alvo ? alvo[p] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true) }));

const regras = require("../transferencias");
const tdb = require("../transferenciasDb");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const moveu = () => mockConsultas.some((c) => /UPDATE MembroReferencia SET CongregacaoId/.test(c.sql));
const TESOUREIRO = { Nome: "Tesoureiro", Posicoes: 2, Posicao: 1, Ano: 2027, EscopoId: 1 };
const VICE = { Nome: "Vice-dirigente", Posicoes: 1, Posicao: 1, Ano: 2026, EscopoId: 1 };
function banco({ locais = [], alcances = [], status = "PENDENTE" } = {}) {
  quando(/FROM MembroReferencia m WITH \(UPDLOCK, ROWLOCK\)/, [{ MembroId: 31, Nome: "Joana Exemplo", Status: "ATIVO", CongregacaoId: 1, CongregacaoNome: "Vila Nova", AreaId: 5 }]);
  quando(/FROM Congregacoes WITH \(HOLDLOCK, ROWLOCK\) WHERE CongregacaoId = @id/, [{ CongregacaoId: 2, Nome: "Monte Sião", Ativa: true, AreaId: 5 }]);
  quando(/FROM TransferenciasCongregacao t/, [{ TransferenciaId: 8, MembroId: 31, PessoaNome: "Joana Exemplo", CongregacaoOrigemId: 1, OrigemNome: "Vila Nova", CongregacaoDestinoId: 2,
    DestinoNome: "Monte Sião", Regra: "ENTRE_AREAS", PedidoComo: "ORIGEM", PedidoPor: 9, PedidoEm: new Date("2026-12-20T12:00:00Z"), Situacao: status }]);
  quando(/INSERT INTO TransferenciasCongregacao/, [{ TransferenciaId: 8 }]);
  quando(/ec\.Nome <> @dirigente/, locais);
  quando(/FROM @cargos/, alcances);
}
const pedir = (pedidoComo) => tdb.pedir({}, { membroId: 31, destinoId: 2, motivo: null, pedidoComo, por: 9, origemEsperadaId: 1 });
const decidir = (decididoComo, aceitar = true) => tdb.decidir({}, { transferenciaId: 8, aceitar, motivoRecusa: aceitar ? null : "Não a conhecemos.", decididoComo, por: 9, destinoEsperadoId: 2 });
beforeEach(() => { mockRegras = []; mockConsultas = []; });

describe("o cargo que é só da congregação de origem", () => {
  test.each(["GERAL", "ORIGEM", "PROPRIO"])("pedida por %s: recusa, diz o cargo e o que fazer, e nada é gravado", async (como) => {
    banco({ locais: [TESOUREIRO] });
    const r = await pedir(como);
    expect(r).toMatchObject({ sucesso: false, conflito: true });
    expect(r.mensagem).toMatch(/1º tesoureiro \(2027\)/);
    expect(r.mensagem).toMatch(/do cargo primeiro/);
    expect(mockConsultas.some((c) => /INSERT INTO TransferenciasCongregacao/.test(c.sql))).toBe(false);
    expect(moveu()).toBe(false);
  });
  test.each(["GERAL", "DESTINO"])("o pedido é de antes do cargo: no aceite (%s), a mesma recusa", async (como) => {
    banco({ locais: [VICE, TESOUREIRO] });
    const r = await decidir(como);
    expect(r).toMatchObject({ sucesso: false, conflito: true });
    expect(r.mensagem).toMatch(/Vice-dirigente \(2026\) e 1º tesoureiro \(2027\)/);
    expect(moveu()).toBe(false);
  });
  test("recusar o pedido de quem tem cargo continua podendo", async () => {
    banco({ locais: [TESOUREIRO], alcances: [{ EscopoTipo: "GLOBAL", EscopoId: null }] });
    expect(await decidir("DESTINO", false)).toMatchObject({ sucesso: true, situacao: "RECUSADA" });
  });
  test("a consulta conta o cargo aberto de hoje e o que ainda vai começar, da congregação de origem, menos o dirigente e o acesso sem cargo", async () => {
    banco();
    await pedir("ORIGEM");
    const c = mockConsultas.find((x) => /ec\.Nome <> @dirigente/.test(x.sql));
    expect(c.inputs).toMatchObject({ m: 31, dirigente: "Dirigente" });
    expect(c.sql).toMatch(/EncerradoEm IS NULL AND em\.Fim >= @hoje/);
    expect(c.sql).toMatch(/ec\.Ativo = 1/);
    expect(c.sql).not.toMatch(/em\.Inicio <=/);
  });
});

describe("o cargo da área ou da Geral", () => {
  const AREA = [{ EscopoTipo: "AREA", EscopoId: 5 }], DA_GERAL = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
  test.each([["ORIGEM", AREA], ["PROPRIO", AREA], ["ORIGEM", DA_GERAL], ["PROPRIO", DA_GERAL]])("pedida por %s: só a Secretaria Geral transfere", async (como, alcances) => {
    banco({ alcances });
    const r = await pedir(como);
    expect(r).toMatchObject({ sucesso: false, proibido: true });
    expect(r.mensagem).toMatch(/Secretaria Geral/);
    expect(moveu()).toBe(false);
  });
  test("a secretaria do destino não aceita o pedido antigo; a Geral aceita e transfere, e nenhum cargo é encerrado", async () => {
    banco({ alcances: AREA });
    expect(await decidir("DESTINO")).toMatchObject({ sucesso: false, proibido: true });
    expect(moveu()).toBe(false);
    expect(await decidir("GERAL")).toMatchObject({ sucesso: true, situacao: "CONCLUIDA" });
    mockConsultas = [];
    expect(await pedir("GERAL")).toMatchObject({ sucesso: true, situacao: "CONCLUIDA" });
    expect(moveu()).toBe(true);
    expect(mockConsultas.some((c) => /UPDATE EstruturaMandatos|UPDATE em SET|DELETE FROM Lideranca/.test(c.sql))).toBe(false);
    // na tabela antiga, só o cargo de nível congregação da origem pode acabar (cargoAoMudarDeCongregacao.test.js)
    expect(mockConsultas.filter((c) => /UPDATE Lideranca/.test(c.sql)).every((c) => /EscopoTipo = 'CONGREGACAO' AND EscopoId = @origem/.test(c.sql))).toBe(true);
  });
});

describe("quem não tem cargo, e o cargo antigo de nível congregação", () => {
  test("transfere como sempre", async () => {
    banco();
    expect(await pedir("ORIGEM")).toMatchObject({ sucesso: true, situacao: "CONCLUIDA" });
    mockRegras = [];
    banco({ alcances: [{ EscopoTipo: "CONGREGACAO", EscopoId: 1 }] });
    expect(await decidir("DESTINO")).toMatchObject({ sucesso: true });
  });
});

describe("a recusa, em palavras (shared/transferencias.js)", () => {
  const base = { locais: [], temDeCima: false, nome: "Joana Exemplo", origemNome: "Vila Nova" };
  test("cada um lê o que ele mesmo pode fazer", () => {
    expect(regras.recusaPeloCargo({ ...base, como: "ORIGEM" })).toBeNull();
    const L = { ...base, locais: ["Vice-dirigente (2027)"] };
    expect(regras.recusaPeloCargo({ ...L, como: "ORIGEM" }).mensagem).toBe("Joana Exemplo tem cargo em Vila Nova: Vice-dirigente (2027). Tire do cargo primeiro, na Estrutura, e depois faça a transferência.");
    expect(regras.recusaPeloCargo({ ...L, como: "PROPRIO" }).mensagem).toMatch(/^Você tem cargo em Vila Nova: .*saia do cargo primeiro: fale com o dirigente ou com a secretaria\.$/);
    expect(regras.recusaPeloCargo({ ...L, como: "DESTINO" }).mensagem).toMatch(/quem cuida da Estrutura em Vila Nova/);
  });
  test("com os dois cargos, fora da Geral vem primeiro a recusa do cargo de cima; na Geral, a do cargo da congregação", () => {
    const os2 = { ...base, locais: ["Vice-dirigente (2027)"], temDeCima: true };
    expect(regras.recusaPeloCargo({ ...os2, como: "ORIGEM" })).toMatchObject({ proibido: true });
    expect(regras.recusaPeloCargo({ ...os2, como: "GERAL" })).toMatchObject({ conflito: true });
  });
});
