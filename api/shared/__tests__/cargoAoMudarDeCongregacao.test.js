// O CARGO DE QUEM MUDA DE CONGREGAÇÃO JUNTO COM O PONTO DE CULTO (#284): o cargo que é só da congregação de origem termina na mesma gravação, com data e
// trilha; o da área e o da Geral continuam. E o cargo antigo de nível congregação (a tabela Lideranca) termina quando a pessoa muda. O banco é simulado pelo
// TEXTO da consulta; o SQL Server de verdade está em tools/e2e-localdb/e2e-284-cargo-ao-mudar.js. Dados de mentira.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const nova = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: valor, recordsets: [valor], rowsAffected: [valor.length || 1] };
    return { recordset: [], recordsets: [[]], rowsAffected: [1] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return nova(); } }
  return { getPool: async () => ({ request: nova }), sql: new Proxy({ Transaction, Request }, { get: (alvo, p) => (p in alvo ? alvo[p] : () => undefined) }) };
});
const mockTrilha = jest.fn(async () => true);
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: (...a) => mockTrilha(...a) }));

const { sql } = require("../db");
const tdb = require("../transferenciasDb");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const consulta = (padrao) => mockConsultas.find((c) => padrao.test(c.sql));
const FIM_DO_MANDATO = /UPDATE em SET EncerradoEm/, FIM_DO_ANTIGO = /UPDATE Lideranca SET AtivoAte/;
beforeEach(() => { mockRegras = []; mockConsultas = []; mockTrilha.mockClear(); });

describe("encerrarCargosDeQuemMudou (o ponto de culto que vira congregação e a emancipação)", () => {
  const rq = () => new sql.Request();
  const mudar = (membros) => tdb.encerrarCargosDeQuemMudou({}, rq, { membros, origemId: 1, hoje: "2027-02-07", por: 9, porque: "O ponto de culto virou congregação." });
  test("os mandatos só da congregação acabam no dia (o de depois, no dia em que começaria), cada um com a trilha", async () => {
    quando(FIM_DO_MANDATO, [{ MandatoId: 5, MembroId: 31, EncerradoEm: "2027-02-07", Pessoa: "José Exemplo", CargoMinisterial: "DIACONO", Nome: "Secretário", Posicoes: 2, Posicao: 2, Ano: 2027 },
      { MandatoId: 6, MembroId: 32, EncerradoEm: "2027-03-01", Pessoa: "Ana Exemplo", CargoMinisterial: null, Nome: "Tesoureiro", Posicoes: 2, Posicao: 1, Ano: 2027 }]);
    quando(FIM_DO_ANTIGO, [{ LiderancaId: 7, MembroId: 33 }]);
    expect(await mudar([31, 32, 33])).toEqual({ deixaram: [{ nome: "Ana Exemplo", cargo: "1º tesoureiro (2027)" }, { nome: "Dc. José Exemplo", cargo: "2º secretário (2027)" }], acessos: 1 });
    const c = consulta(FIM_DO_MANDATO);
    expect(c.sql).toMatch(/CASE WHEN em\.Inicio > @hoje THEN em\.Inicio ELSE @hoje END/);
    expect(c.sql).toMatch(/em\.EscopoTipo = N'CONGREGACAO'[\s\S]*em\.EncerradoEm IS NULL AND em\.Fim >= @hoje AND ec\.Ativo = 1 AND ec\.Nome <> @dirigente/);
    expect(c.inputs).toMatchObject({ hoje: "2027-02-07", por: 9, origem: 1, dirigente: "Dirigente" });
    expect(JSON.parse(c.inputs.membros)).toEqual([31, 32, 33]);
    expect(consulta(FIM_DO_ANTIGO).sql).toMatch(/EscopoTipo = 'CONGREGACAO' AND EscopoId = @origem/);
    expect(consulta(FIM_DO_ANTIGO).sql).not.toMatch(/EXTENSAO/);   // o acesso do ponto de culto acaba à parte, com o ponto
    expect(mockTrilha.mock.calls.map((x) => [x[1].tabela, x[1].registroId, x[1].usuarioId])).toEqual([["EstruturaMandatos", 5, 9], ["EstruturaMandatos", 6, 9], ["Lideranca", 7, 9]]);
    expect(mockTrilha.mock.calls[0][1].dadosDepois).toMatchObject({ encerradoEm: "2027-02-07", porque: "O ponto de culto virou congregação." });
  });
  test("ninguém mudou: nada se consulta", async () => {
    expect(await mudar([])).toEqual({ deixaram: [], acessos: 0 });
    expect(mockConsultas).toHaveLength(0);
  });
  test("antes de confirmar: quem deixa o cargo e, à parte, o dirigente, que continua", async () => {
    const linha = { ExtensaoId: 7, Pessoa: "José Exemplo", CargoMinisterial: "DIACONO", Nome: "Secretário", Posicoes: 2, Posicao: 2, Ano: 2027 };
    const dirigente = { ...linha, Pessoa: "Caio Exemplo", CargoMinisterial: "EVANGELISTA", Nome: "Dirigente", Posicoes: 1, Posicao: 1 };
    quando(/FROM EstruturaMandatos em/, [linha, dirigente, { ...dirigente, Ano: 2028 }]);
    expect((await tdb.quemDeixaOCargoPorPonto(rq, "2027-02-07")).get(7)).toEqual({ deixam: [{ nome: "Dc. José Exemplo", cargo: "2º secretário (2027)" }], dirigentes: ["Ev. Caio Exemplo"] });
  });
});

describe("a transferência e o cargo antigo de nível congregação", () => {
  function banco(antigos) {
    quando(/FROM MembroReferencia m WITH \(UPDLOCK, ROWLOCK\)/, [{ MembroId: 31, Nome: "Joana Exemplo", Status: "ATIVO", CongregacaoId: 1, CongregacaoNome: "Vila Nova", AreaId: 5 }]);
    quando(/FROM Congregacoes WITH \(HOLDLOCK, ROWLOCK\) WHERE CongregacaoId = @id/, [{ CongregacaoId: 2, Nome: "Monte Sião", Ativa: true, AreaId: 5 }]);
    quando(/FROM TransferenciasCongregacao t/, [{ TransferenciaId: 8, MembroId: 31, PessoaNome: "Joana Exemplo", CongregacaoOrigemId: 1, OrigemNome: "Vila Nova", CongregacaoDestinoId: 2,
      DestinoNome: "Monte Sião", Regra: "ENTRE_AREAS", PedidoComo: "ORIGEM", PedidoPor: 9, PedidoEm: new Date("2027-01-20T12:00:00Z"), Situacao: "PENDENTE" }]);
    quando(/INSERT INTO TransferenciasCongregacao/, [{ TransferenciaId: 8 }]);
    quando(FIM_DO_ANTIGO, antigos);
  }
  const pedir = () => tdb.pedir({}, { membroId: 31, destinoId: 2, motivo: null, pedidoComo: "ORIGEM", por: 9, origemEsperadaId: 1 });
  const aceitar = () => tdb.decidir({}, { transferenciaId: 8, aceitar: true, decididoComo: "DESTINO", por: 9, destinoEsperadoId: 2 });
  test.each([["na hora", pedir], ["no aceite", aceitar]])("%s: acaba junto, com a trilha, as sessões da pessoa caem e a resposta diz", async (_r, fazer) => {
    banco([{ LiderancaId: 7, MembroId: 31 }]);
    const r = await fazer();
    expect(r).toMatchObject({ sucesso: true, situacao: "CONCLUIDA", acessoEncerrado: true });
    expect(r.mensagem).toMatch(/O acesso que tinha em Vila Nova acabou\.$/);
    expect(consulta(FIM_DO_ANTIGO).inputs).toMatchObject({ origem: 1 });
    expect(consulta(FIM_DO_ANTIGO).sql).toMatch(/EscopoTipo = 'EXTENSAO' AND EscopoId IN \(SELECT ExtensaoId FROM ExtensoesTenda WHERE CongregacaoMaeId = @origem\)/);
    expect(consulta(/UPDATE SessoesAtivas/).inputs.membroId).toBe(31);
    expect(mockTrilha.mock.calls.some((x) => x[1].tabela === "Lideranca" && x[1].registroId === 7)).toBe(true);
    expect(consulta(FIM_DO_MANDATO)).toBeUndefined();
  });
  test("quem não tem: a mesma resposta de sempre, e ninguém cai", async () => {
    banco([]);
    const r = await pedir();
    expect(r.sucesso).toBe(true);
    expect(r.acessoEncerrado).toBeUndefined();
    expect(r.mensagem).not.toMatch(/acabou/);
    expect(consulta(/UPDATE SessoesAtivas/)).toBeUndefined();
  });
  test("o pedido que espera o aceite não acaba com nada", async () => {
    banco([{ LiderancaId: 7, MembroId: 31 }]);
    mockRegras[1] = [/FROM Congregacoes WITH \(HOLDLOCK, ROWLOCK\) WHERE CongregacaoId = @id/, [{ CongregacaoId: 2, Nome: "Monte Sião", Ativa: true, AreaId: 6 }]];
    expect(await pedir()).toMatchObject({ sucesso: true, situacao: "PENDENTE" });
    expect(consulta(FIM_DO_ANTIGO)).toBeUndefined();
  });
});
