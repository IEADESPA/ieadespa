// Financeiro (revisão de 23/11/2026, I4; revisão de 24/11/2026, m1): a regra 7 do banco (api/CLAUDE.md) nas gravações dos blocos de recibo
// (shared/finBlocosDb.js).
// - Cada consulta da transação leva o SET XACT_ABORT ON no PRÓPRIO lote: o .query() do mssql vai por sp_executesql, e o SET feito ali vale para
//   aquela consulta e se desfaz quando ela volta. Nada de SET na conexão (.batch): quando o banco desfaz a transação, o mssql 12.7.2 devolve a
//   conexão ao pool na hora (lib/tedious/transaction.js, _abort), e um "desligar" no fim já não chegaria ao banco (a conexão voltaria ligada).
// - A conferência de escopo da exceção da folha usa a MESMA conexão da transação (nenhum pedido ao pool enquanto a trava do bloco está presa).
// O mssql de mentira daqui imita o de verdade nesses três pontos: o .batch muda a conexão; o SET dentro do .query vale só para ele; e o erro com o
// XACT_ABORT ligado desfaz a transação, solta a conexão e faz falhar tudo o que vier depois nela (o rollback também).
// O SQL de verdade é provado no LocalDB (tools/e2e-localdb/e2e-200 e e2e-201).
let mockLog = [];
let mockRegras = [];
let mockErros = [];
let mockConexao = { xactAbort: false };
jest.mock("../db", () => {
  let proximo = 0;
  const abortada = () => Object.assign(new Error("Transaction has been aborted."), { code: "EABORT" });
  class Transaction {
    constructor() { this.id = ++proximo; this.abortada = false; }
    async begin() { mockLog.push({ via: `tx${this.id}`, op: "begin" }); }
    async commit() { if (this.abortada) throw abortada(); mockLog.push({ via: `tx${this.id}`, op: "commit" }); }
    async rollback() { if (this.abortada) throw abortada(); mockLog.push({ via: `tx${this.id}`, op: "rollback" }); }
  }
  const SET_NO_LOTE = /^\s*SET XACT_ABORT ON\s*;/i;
  class Request {
    constructor(origem) { this.tx = origem instanceof Transaction ? origem : null; this.via = this.tx ? `tx${this.tx.id}` : "pool"; this.entradas = {}; }
    input(nome, _tipo, valor) { this.entradas[nome] = valor; return this; }
    // execSql (sp_executesql): o SET no começo do lote vale só durante ele
    async query(texto) { return this.rodar("query", texto, SET_NO_LOTE.test(texto)); }
    // execSqlBatch: o SET fica na conexão
    async batch(texto) {
      const r = await this.rodar("batch", texto, false);
      const m = /^\s*SET XACT_ABORT (ON|OFF)\s*;?\s*$/i.exec(texto);
      if (m) mockConexao.xactAbort = m[1].toUpperCase() === "ON";
      return r;
    }
    async rodar(op, texto, xactNoLote) {
      if (this.tx && this.tx.abortada) throw abortada();
      mockLog.push({ via: this.via, op, sql: texto, entradas: { ...this.entradas } });
      for (const padrao of mockErros) {
        if (padrao.test(texto)) {
          // o erro do banco com o XACT_ABORT ligado desfaz a transação inteira e o mssql devolve a conexão ao pool na hora
          if (this.tx && (xactNoLote || mockConexao.xactAbort)) this.tx.abortada = true;
          throw Object.assign(new Error("Violation of UNIQUE KEY constraint"), { number: 2627 });
        }
      }
      for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: valor, rowsAffected: [valor.length || 1] };
      return { recordset: [], rowsAffected: [0] };
    }
  }
  const pool = { request: () => new Request(null) };
  return { getPool: async () => pool, sql: new Proxy({ Transaction, Request, MAX: -1 }, { get: (alvo, p) => (p in alvo ? alvo[p] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../financeiroSeguro", () => ({ obterTrava: jest.fn(async () => true) }));

const { getPool } = require("../db");
const finDb = require("../finBlocosDb");

const LIDER_VILA_NOVA = { membroId: 1003, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["financeiro"] };
const BLOCO_ENTREGUE = [{ BlocoId: 7, Numero: 1401, PrimeiraFolha: 70051, UltimaFolha: 70100, Situacao: "ENTREGUE", CongregacaoId: 2, Congregacao: "Vila Nova", SaidaDe: 70051,
  EntregueEm: new Date("2026-11-10T00:00:00Z"), DevolvidoEm: null, ChegouEm: new Date("2026-11-01T00:00:00Z") }];
const CAMINHO_DA_EXCECAO = () => [[/SELECT TOP 1 BlocoId FROM FinBlocos/, [{ BlocoId: 7 }]], [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, BLOCO_ENTREGUE],
  [/FROM Congregacoes/, [{ Nome: "Vila Nova", Ativa: true }]], [/INSERT INTO FinFolhas/, [{ FolhaId: 99 }]]];

// as operações de uma transação, na ordem
const daTransacao = () => {
  const tx = (mockLog.find((x) => x.op === "begin") || {}).via;
  return { tx, ops: mockLog.filter((x) => x.via === tx) };
};

beforeEach(() => { mockLog = []; mockRegras = []; mockErros = []; mockConexao = { xactAbort: false }; });

// cada gravação com o mínimo para abrir a transação (o resto do caminho pode recusar: o que importa é como ela abre e fecha)
const GRAVACOES = {
  cadastrarLote: (pool) => finDb.cadastrarLote(pool, { dados: { serie: 2026, primeiraFolha: 70001, totalFolhas: 100 }, por: 1002 }),
  registrarChegada: (pool) => finDb.registrarChegada(pool, { loteId: 1, ateFolha: 70100, por: 1002 }),
  entregar: (pool) => finDb.entregar(pool, { primeiraFolha: 70051, congregacaoId: 2, pessoa: { nome: "Rute Santos" }, por: 1002 }),
  registrarFolha: (pool) => finDb.registrarFolha(pool, LIDER_VILA_NOVA, { geral: false, dados: { folha: 70090, oQueAconteceu: "cancelada", observacao: "Rasgou" }, por: 1003 }),
  devolver: (pool) => finDb.devolver(pool, { primeiraFolha: 70051, pessoa: { nome: "Lia Fontes" }, por: 1002 }),
  desfazerFolha: (pool) => finDb.desfazerFolha(pool, { dados: { folha: 70090, motivo: "Marcada na folha errada" }, por: 1002 }),
  desfazerChegada: (pool) => finDb.desfazerChegada(pool, { loteId: 1, por: 1002 }),
  desfazerEntrega: (pool) => finDb.desfazerEntrega(pool, { registroId: 40, motivo: "número trocado", por: 1002 })
};

describe("as transações dos blocos de recibo: SET XACT_ABORT ON dentro de cada consulta (regra 7 do banco; revisão m1)", () => {
  for (const [nome, gravar] of Object.entries(GRAVACOES)) {
    test(`${nome}: toda consulta da transação leva o SET no próprio lote, e nenhum SET vai para a conexão`, async () => {
      await gravar(await getPool()).catch(() => undefined);
      const { tx, ops } = daTransacao();
      expect(tx).toBeTruthy();
      expect(ops[0].op).toBe("begin");
      const consultas = ops.filter((o) => o.op === "query");
      expect(consultas.length).toBeGreaterThan(0);
      for (const o of consultas) expect(o.sql).toMatch(/^SET XACT_ABORT ON;\n/);
      expect(mockLog.filter((o) => o.op === "batch")).toEqual([]);
      expect(ops.some((o) => o.op === "commit" || o.op === "rollback")).toBe(true);
      expect(mockConexao.xactAbort).toBe(false);
    });
  }

  test("com tudo certo, a gravação vai até o commit, e a conexão volta ao pool com o XACT_ABORT desligado", async () => {
    mockRegras = CAMINHO_DA_EXCECAO();
    const r = await GRAVACOES.registrarFolha(await getPool());
    expect(r.sucesso).toBe(true);
    expect(daTransacao().ops.map((o) => o.op).slice(-1)).toEqual(["commit"]);
    expect(mockConexao.xactAbort).toBe(false);
  });

  test("quando o banco desfaz a transação (o erro com o XACT_ABORT ligado), a conexão também volta desligada ao pool", async () => {
    mockRegras = CAMINHO_DA_EXCECAO();
    mockErros = [/INSERT INTO FinFolhas/];
    await expect(GRAVACOES.registrarFolha(await getPool())).rejects.toThrow(/UNIQUE KEY/);
    expect(mockConexao.xactAbort).toBe(false);
  });
});

describe("a entrega pelo primeiro recibo em branco (#316, decisão dele de 30/12/2026)", () => {
  const NA_GERAL = { ...BLOCO_ENTREGUE[0], Situacao: "NA_GERAL", CongregacaoId: null, EntregueEm: null };
  const caminho = (bloco = NA_GERAL, volta = []) => [[/SELECT Nome, Ativa FROM Congregacoes/, [{ Nome: "Vila Nova", Ativa: true }]], [/SELECT TOP 1 BlocoId FROM FinBlocos/, [{ BlocoId: 7 }]],
    [/WITH \(UPDLOCK, ROWLOCK\)/, [bloco]], [/Tipo = 'ENTRADA'/, volta], [/INSERT INTO FinLivroBlocos/, [{ RegistroId: 41 }]]];
  const entregar = async (dados) => finDb.entregar(await getPool(), { congregacaoId: 2, pessoa: { nome: "Rute Santos" }, por: 1002, ...dados });
  const saida = () => { const s = mockLog.find((x) => /INSERT INTO FinLivroBlocos/.test(x.sql || "")); return s && [s.entradas.de, s.entradas.ate, s.entradas.bp, s.entradas.metade]; };
  test("o primeiro do bloco: inteiro, como antes", async () => {
    mockRegras = caminho();
    expect(await entregar({ primeiraFolha: 70051, folha: 70051 })).toEqual({ sucesso: true, mensagem: "Bloco 70.051 a 70.100 entregue a Vila Nova. Está no livro." });
    expect(saida()).toEqual([70051, 70100, 70051, false]);
  });
  test("no meio do bloco: pela metade, a partir do número digitado", async () => {
    mockRegras = caminho();
    expect(await entregar({ primeiraFolha: 70051, folha: 70080 })).toEqual({ sucesso: true, mensagem: "Bloco 70.051 a 70.100, pela metade, entregue a Vila Nova: começa no 70.080. Está no livro." });
    expect(saida()).toEqual([70080, 70100, 70051, true]);
  });
  test("o que voltou em parte sai pelas folhas livres, sem virar \"pela metade\"", async () => {
    mockRegras = caminho(NA_GERAL, [{ Parcial: true, PrimeiraFolha: 70090, DataRegistro: new Date("2026-11-20T00:00:00Z") }]);
    expect((await entregar({ primeiraFolha: 70090, folha: 70095 })).sucesso).toBe(true);
    expect(saida()).toEqual([70090, 70100, 70051, false]);
  });
  test("o que ninguém cadastrou, o que a gráfica pulou e o que não chegou: diz o que cadastrar, com os números, e nada se grava", async () => {
    mockRegras = [caminho()[0]];
    expect((await entregar({ primeiraFolha: 60180 })).mensagem).toBe("O bloco 60.151 a 60.200 não está em nenhum lote: cadastre o lote da gráfica com as folhas 60.151 a 60.200 e marque a chegada.");
    mockRegras.push([/FROM FinLotesGrafica WHERE @f BETWEEN/, [{ Serie: 2026, PrimeiraFolha: 60001, UltimaFolha: 61000 }]]);
    expect((await entregar({ primeiraFolha: 60180 })).mensagem).toBe("O bloco 60.151 a 60.200 é do lote da série 2026 (60.001 a 61.000), mas ainda não chegou: marque a chegada dele no lote.");
    mockRegras = caminho({ ...NA_GERAL, ChegouEm: null });
    expect((await entregar({ primeiraFolha: 70080 })).mensagem).toBe("O bloco 70.051 a 70.100 ainda não chegou da gráfica: marque a chegada dele no lote.");
    expect(saida()).toBeUndefined();
  });
});

describe("a devolução do bloco que está na Geral", () => {
  const NA_GERAL = { ...BLOCO_ENTREGUE[0], Situacao: "NA_GERAL", CongregacaoId: null, Congregacao: null, EntregueEm: null };
  const ACHA = [/SELECT TOP 1 BlocoId FROM FinBlocos/, [{ BlocoId: 7 }]];

  test("que nunca saiu: \"não saiu para voltar\"", async () => {
    mockRegras = [ACHA, [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, [NA_GERAL]]];
    const r = await GRAVACOES.devolver(await getPool());
    expect(r).toEqual({ sucesso: false, mensagem: "O bloco 70.051 a 70.100 ainda está na Tesouraria Geral: não saiu para voltar." });
    expect(mockLog.filter((x) => /INSERT|UPDATE/.test(x.sql || ""))).toEqual([]);
  });

  test("que já voltou em parte (revisão m3): diz quando voltou e quais folhas estão livres, sem gravar nada", async () => {
    mockRegras = [ACHA, [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, [NA_GERAL]],
      [/Tipo = 'SAIDA' AND BlocoId = @b/, [{ RegistroId: 40, PrimeiraFolha: 70051 }]],
      [/Tipo = 'ENTRADA' AND BlocoId = @b/, [{ DataRegistro: new Date("2026-11-20T00:00:00Z"), PrimeiraFolha: 70081, UltimaFolha: 70100 }]]];
    const r = await GRAVACOES.devolver(await getPool());
    expect(r).toEqual({ sucesso: false, mensagem: "O bloco 70.051 a 70.100 já voltou, parcial, em 20/11/2026: as folhas 70.081 a 70.100 estão livres na Tesouraria Geral para outra entrega." });
    expect(mockLog.filter((x) => /INSERT|UPDATE/.test(x.sql || ""))).toEqual([]);
  });
});

// revisão m2 (migração 202): a saída e a entrada parcial gravam a primeira folha do bloco junto com a faixa (o banco confere a faixa contra o bloco)
describe("a faixa no livro leva a primeira folha do bloco (migração 202)", () => {
  const ACHA = [/SELECT TOP 1 BlocoId FROM FinBlocos/, [{ BlocoId: 7 }]];
  const gravacaoNoLivro = () => mockLog.find((x) => /INSERT INTO FinLivroBlocos/.test(x.sql || ""));

  test("a entrega: a faixa do bloco inteiro, com a primeira folha do bloco", async () => {
    mockRegras = [ACHA, [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, [{ ...BLOCO_ENTREGUE[0], Situacao: "NA_GERAL", CongregacaoId: null, Congregacao: null, EntregueEm: null }]],
      [/FROM Congregacoes/, [{ Nome: "Vila Nova", Ativa: true }]], [/INSERT INTO FinLivroBlocos/, [{ RegistroId: 50 }]]];
    const r = await GRAVACOES.entregar(await getPool());
    expect(r.sucesso).toBe(true);
    const g = gravacaoNoLivro();
    expect(g.sql).toMatch(/PrimeiraFolha, UltimaFolha, BlocoPrimeiraFolha, JaEstava\)/);
    expect(g.entradas).toMatchObject({ de: 70051, ate: 70100, bp: 70051 });
  });

  test("a devolução parcial: a faixa que voltou livre, com a primeira folha do bloco; a completa, sem faixa nenhuma", async () => {
    const caminho = () => [ACHA, [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, BLOCO_ENTREGUE],
      [/Tipo = 'SAIDA' AND BlocoId = @b/, [{ RegistroId: 40, PrimeiraFolha: 70051 }]], [/SELECT MAX\(Folha\)/, [{ Ultima: null }]],
      [/UPDATE FinBlocos/, []], [/INSERT INTO FinLivroBlocos/, [{ RegistroId: 60 }]]];
    mockRegras = caminho();
    const parcial = await finDb.devolver(await getPool(), { primeiraFolha: 70051, pessoa: { nome: "Lia Fontes" }, parcial: true, primeiraEmBranco: 70081, por: 1002 });
    expect(parcial.sucesso).toBe(true);
    let g = gravacaoNoLivro();
    expect(g.sql).toMatch(/PrimeiraFolha, UltimaFolha, BlocoPrimeiraFolha\)/);
    expect(g.entradas).toMatchObject({ saida: 40, parcial: true, de: 70081, ate: 70100, bp: 70051 });
    mockLog = []; mockRegras = caminho();
    const completa = await GRAVACOES.devolver(await getPool());
    expect(completa.sucesso).toBe(true);
    g = gravacaoNoLivro();
    expect(g.entradas).toMatchObject({ saida: 40, parcial: false, de: null, ate: null, bp: null });
  });
});

describe("a exceção da folha confere o escopo na mesma conexão da transação", () => {
  test("a congregação no escopo: nenhum pedido ao pool entre o abrir e o fechar da transação", async () => {
    mockRegras = CAMINHO_DA_EXCECAO();
    const r = await GRAVACOES.registrarFolha(await getPool());
    expect(r.sucesso).toBe(true);
    const inicio = mockLog.findIndex((x) => x.op === "begin");
    const fim = mockLog.findIndex((x) => x.op === "commit" || x.op === "rollback");
    expect(mockLog.slice(inicio, fim).filter((x) => x.via === "pool")).toEqual([]);
  });

  test("o bloco de outra congregação: a mesma resposta de \"não existe\", também sem pedido ao pool (revisão M9: o escopo também no jest)", async () => {
    mockRegras = [[/SELECT TOP 1 BlocoId FROM FinBlocos/, [{ BlocoId: 7 }]], [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, [{ ...BLOCO_ENTREGUE[0], CongregacaoId: 3, Congregacao: "Beta" }]], [/FROM Congregacoes/, [{ Nome: "Beta", Ativa: true }]]];
    const fora = await GRAVACOES.registrarFolha(await getPool());
    expect(fora).toEqual({ sucesso: false, naoExiste: true });
    const inicio = mockLog.findIndex((x) => x.op === "begin");
    const fim = mockLog.findIndex((x) => x.op === "commit" || x.op === "rollback");
    expect(mockLog.slice(inicio, fim).filter((x) => x.via === "pool")).toEqual([]);
    expect(mockLog.filter((x) => /INSERT/.test(x.sql || ""))).toEqual([]);
    mockLog = []; mockRegras = [];
    const nao = await GRAVACOES.registrarFolha(await getPool());
    expect(nao).toEqual(fora);
  });

  test("o bloco que ainda está na Geral: para a congregação, também \"não existe\"", async () => {
    mockRegras = [[/SELECT TOP 1 BlocoId FROM FinBlocos/, [{ BlocoId: 7 }]],
      [/FROM FinBlocos (b )?WITH \(UPDLOCK, ROWLOCK\)/, [{ ...BLOCO_ENTREGUE[0], Situacao: "NA_GERAL", CongregacaoId: null, Congregacao: null, EntregueEm: null }]]];
    expect(await GRAVACOES.registrarFolha(await getPool())).toEqual({ sucesso: false, naoExiste: true });
    expect(mockLog.filter((x) => /INSERT/.test(x.sql || ""))).toEqual([]);
  });
});

describe("a chegada por faixas (#155, a r28): os pulados saem, o que veio fora do pedido entra, o livro guarda as faixas", () => {
  const LOTE_2026 = [{ LoteId: 1, Serie: 2026, PrimeiraFolha: 60001, UltimaFolha: 70000, Cadastro: "2026-01-10" }];
  // o que já tinha chegado antes desta chegada (a trava do pedido conta com isso) e o que a gravação deixa no pedido
  const caminho = (noPedido, antes = { Chegaram: 0, ChegaramNoPedido: 0 }) => [
    [/AS Cadastro FROM FinLotesGrafica WHERE LoteId = @id/, LOTE_2026], [/AS ChegaramNoPedido/, [antes]], [/AS NoPedido/, [{ NoPedido: noPedido }]]];
  const faixasDoCasoReal = [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }];

  test("o caso real: 200 blocos chegam, 100 do pedido são pulados; numa transação só, até o commit", async () => {
    mockRegras = caminho(100);
    const r = await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: faixasDoCasoReal, data: "2026-02-05", por: 1002 });
    expect(r).toEqual({ sucesso: true, blocos: 200, pulados: 100, mensagem: "Chegaram 200 blocos da gráfica. 100 blocos do pedido foram pulados: não foram criados." });
    const { ops } = daTransacao();
    expect(ops.map((o) => o.op).slice(-1)).toEqual(["commit"]);
    const grava = ops.find((o) => /UPDATE b SET b\.ChegouEm/.test(o.sql || ""));
    // os do pedido chegam, os de fora são criados e os que esperavam e não vieram saem, só se nada os usa
    expect(grava.sql).toMatch(/INSERT INTO FinBlocos \(LoteId, Numero, PrimeiraFolha, UltimaFolha, ChegouEm\)/);
    expect(grava.sql).toMatch(/DELETE b FROM FinBlocos b\s+WHERE b\.LoteId = @id AND b\.ChegouEm IS NULL AND b\.Situacao = 'NA_GERAL'/);
    for (const t of ["FinFolhas f", "FinFolhasDesfeitas d", "FinLivroBlocos x", "FinLancamentos n", "FinDizimosDigitais z"]) expect(grava.sql).toContain(`NOT EXISTS (SELECT 1 FROM ${t} WHERE`);
    expect(JSON.parse(grava.entradas.blocos)).toHaveLength(200);
    expect([grava.entradas.p, grava.entradas.u, grava.entradas.d]).toEqual([60001, 70000, "2026-02-05"]);
    const livro = ops.find((o) => /INSERT INTO FinLivroBlocos/.test(o.sql || ""));
    expect(livro.entradas).toMatchObject({ q: 200, obs: "60.001 a 65.000 e 70.001 a 75.000", d: "2026-02-05" });
  });
  test("a folha de outro lote recusa antes de gravar (o pedido dele ou um bloco dele), com a faixa e a série", async () => {
    mockRegras = [...caminho(0), [/SELECT TOP 1 x\.Serie, x\.De, x\.Ate/, [{ Serie: 2025, De: 70001, Ate: 75000 }]]];
    const r = await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: faixasDoCasoReal, por: 1002 });
    expect(r).toEqual({ sucesso: false, mensagem: "As folhas 70.001 a 75.000 cruzam o lote da série 2025: uma folha nunca repete de um lote para outro." });
    expect(daTransacao().ops.filter((o) => /UPDATE|INSERT|DELETE/.test(o.sql || ""))).toHaveLength(0);
    expect(daTransacao().ops.map((o) => o.op).slice(-1)).toEqual(["rollback"]);
  });
  test("o bloco que já tinha chegado recusa (a mesma faixa duas vezes), sem gravar", async () => {
    mockRegras = [...caminho(0), [/b\.ChegouEm IS NOT NULL ORDER BY b\.Numero/, [{ Numero: 1200, ChegouEm: new Date("2026-02-05T00:00:00Z") }]]];
    const r = await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: faixasDoCasoReal, por: 1002 });
    expect(r).toEqual({ sucesso: false, mensagem: "O bloco 1.200 já tinha chegado em 05/02/2026: confira as faixas." });
    expect(daTransacao().ops.filter((o) => /UPDATE|INSERT|DELETE/.test(o.sql || ""))).toHaveLength(0);
  });
  // a trava (decisão dele de 11/12/2026): nada disso grava; a transação volta atrás
  const semGravar = () => {
    expect(daTransacao().ops.filter((o) => /UPDATE|INSERT|DELETE/.test(o.sql || ""))).toHaveLength(0);
    expect(daTransacao().ops.map((o) => o.op).slice(-1)).toEqual(["rollback"]);
  };
  test("a data antes do cadastro do lote é recusada (o dia do cadastro vale)", async () => {
    mockRegras = caminho(0);
    expect(await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: faixasDoCasoReal, data: "2026-01-09", por: 1002 }))
      .toEqual({ sucesso: false, mensagem: "A chegada não pode ser antes do cadastro do lote (10/01/2026)." });
    semGravar();
    mockLog = [];
    mockRegras = caminho(100);
    expect((await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: faixasDoCasoReal, data: "2026-01-10", por: 1002 })).sucesso).toBe(true);
  });
  // o I3 da reconferência (a nota (2) da r28, aprovada): a gráfica manda depois os números que pulou na 1ª chegada; a chegada é marcada de novo
  // no mesmo lote e os blocos são criados, enquanto o lote não passa do pedido. O banco diz que o bloco 1.300 não existe (a 1ª chegada o tirou)
  test("a 2ª remessa: os blocos que a gráfica pulou na 1ª chegada chegam depois e são criados no mesmo lote", async () => {
    mockRegras = [...caminho(200, { Chegaram: 100, ChegaramNoPedido: 100 }), [/AS BlocoPulado/, [{ BlocoPulado: 1300 }]]];
    const r = await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: [{ primeiraFolha: 65001, ultimaFolha: 70000 }], data: "2026-02-06", por: 1002 });
    expect(r).toEqual({ sucesso: true, blocos: 100, pulados: 0, mensagem: "Chegaram 100 blocos da gráfica." });
    const { ops } = daTransacao();
    expect(ops.map((o) => o.op).slice(-1)).toEqual(["commit"]);
    const grava = ops.find((o) => /UPDATE b SET b\.ChegouEm/.test(o.sql || ""));
    expect(JSON.parse(grava.entradas.blocos).map((b) => b.numero)).toEqual(Array.from({ length: 100 }, (_, i) => 1300 + i));
    expect(ops.find((o) => /INSERT INTO FinLivroBlocos/.test(o.sql || "")).entradas).toMatchObject({ q: 100, obs: "65.001 a 70.000", d: "2026-02-06" });
  });
  test("o lote nunca passa do pedido: no caso real da r28 (os de fora já ocuparam o lugar), os pulados que viessem depois são recusados, sem gravar", async () => {
    mockRegras = [...caminho(100, { Chegaram: 200, ChegaramNoPedido: 100 }), [/AS BlocoPulado/, [{ BlocoPulado: 1300 }]]];
    const r = await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: [{ primeiraFolha: 65001, ultimaFolha: 70000 }], data: "2026-02-06", por: 1002 });
    expect(r).toEqual({ sucesso: false, mensagem: "O pedido do lote foi de 200 blocos; com estas faixas, chegariam 300: confira as faixas." });
    semGravar();
  });
  test("acima da quantidade pedida e longe do pedido, contando o que já chegou: recusa sem gravar", async () => {
    mockRegras = caminho(100, { Chegaram: 200, ChegaramNoPedido: 100 });
    expect(await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: [{ primeiraFolha: 75001, ultimaFolha: 75050 }], data: "2026-02-06", por: 1002 }))
      .toEqual({ sucesso: false, mensagem: "O pedido do lote foi de 200 blocos; com estas faixas, chegariam 201: confira as faixas." });
    semGravar();
    mockLog = [];
    mockRegras = caminho(0);
    expect(await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: [{ primeiraFolha: 600001, ultimaFolha: 610000 }], data: "2026-02-05", por: 1002 }))
      .toEqual({ sucesso: false, mensagem: "As folhas 600.001 a 610.000 ficam longe do pedido do lote (60.001 a 70.000): fora dele, só vale o que continua logo depois, até a folha 80.000 (o tanto que a gráfica pulou)." });
    semGravar();
  });
  test("o lote que não existe e a data que não confere", async () => {
    expect(await finDb.registrarChegada(await getPool(), { loteId: 9, faixas: faixasDoCasoReal, por: 1002 })).toEqual({ sucesso: false, naoExiste: true });
    mockLog = [];
    expect(await finDb.registrarChegada(await getPool(), { loteId: 1, faixas: faixasDoCasoReal, data: "2099-01-01", por: 1002 })).toEqual({ sucesso: false, mensagem: "A data da chegada não confere." });
    expect(mockLog).toHaveLength(0);
  });
});

describe("desfazer a chegada (#155, decisão dele de 11/12/2026: \"travar e ter o desfazer\"; fora do desenho)", () => {
  const { registrarAuditoriaNaTransacao } = require("../auditoria");
  const LOTE = [{ LoteId: 1, Serie: 2026, PrimeiraFolha: 60001, UltimaFolha: 70000 }];
  const CHEGADAS = [{ Observacao: "60.001 a 65.000 e 70.001 a 75.000", Quantidade: 200, DataRegistro: new Date("2026-02-05T00:00:00Z") }];
  const caminho = ({ chegaram = 200, chegadas = CHEGADAS, usado = [] } = {}) => [
    [/FROM FinLotesGrafica WHERE LoteId = @id/, LOTE],
    [/FROM FinBlocos b WITH \(UPDLOCK, HOLDLOCK[^)]*\) WHERE b\.LoteId = @id/, [{ Blocos: 200, Chegaram: chegaram }]],
    [/FROM FinLivroBlocos WHERE LoteId = @id AND Tipo = 'CHEGADA' ORDER BY RegistroId/, chegadas],
    [/AS Saiu/, usado]];
  const semGravar = () => {
    expect(daTransacao().ops.filter((o) => /UPDATE|INSERT|DELETE/.test(o.sql || ""))).toHaveLength(0);
    expect(daTransacao().ops.map((o) => o.op).slice(-1)).toEqual(["rollback"]);
  };

  test("o lote volta a esperar a gráfica, como no cadastro: numa transação só, com os blocos presos, a auditoria e o commit no fim", async () => {
    registrarAuditoriaNaTransacao.mockClear();
    mockRegras = caminho();
    const r = await finDb.desfazerChegada(await getPool(), { loteId: 1, por: 1002 });
    expect(r).toEqual({ sucesso: true, blocos: 200, mensagem: "Chegada desfeita: os 200 blocos do lote 2026 voltaram a esperar a gráfica." });
    const { ops } = daTransacao();
    expect(ops.map((o) => o.op).slice(-1)).toEqual(["commit"]);
    const grava = ops.find((o) => /DELETE FROM FinLivroBlocos/.test(o.sql || ""));
    // a linha da chegada sai do livro; o que veio fora do pedido sai; o que chegou volta a esperar; os pulados voltam a existir
    expect(grava.sql).toMatch(/DELETE FROM FinLivroBlocos WHERE LoteId = @id AND Tipo = 'CHEGADA'/);
    expect(grava.sql).toMatch(/DELETE FROM FinBlocos WHERE LoteId = @id AND \(PrimeiraFolha < @p OR UltimaFolha > @u\)/);
    expect(grava.sql).toMatch(/UPDATE FinBlocos SET ChegouEm = NULL WHERE LoteId = @id AND ChegouEm IS NOT NULL/);
    expect(grava.sql).toMatch(/INSERT INTO FinBlocos \(LoteId, Numero, PrimeiraFolha, UltimaFolha\)/);
    const pedido = JSON.parse(grava.entradas.blocos);
    expect(pedido).toHaveLength(200);
    expect([pedido[0], pedido[199]]).toEqual([{ numero: 1200, primeiraFolha: 60001, ultimaFolha: 60050 }, { numero: 1399, primeiraFolha: 69951, ultimaFolha: 70000 }]);
    // a conferência do que foi usado vem antes de gravar, na mesma transação
    const usado = ops.findIndex((o) => /AS Saiu/.test(o.sql || "")), gravou = ops.indexOf(grava);
    expect(usado).toBeGreaterThan(-1);
    expect(usado).toBeLessThan(gravou);
    for (const t of ["FinFolhas f", "FinFolhasDesfeitas d", "FinLivroBlocos x", "FinLancamentos n", "FinDizimosDigitais z"]) expect(ops[usado].sql).toContain(`EXISTS (SELECT 1 FROM ${t} WHERE`);
    expect(registrarAuditoriaNaTransacao).toHaveBeenCalledTimes(1);
    expect(registrarAuditoriaNaTransacao.mock.calls[0][1]).toMatchObject({ tabela: "FinLotesGrafica", registroId: 1, acao: "FIN_LOTE_CHEGADA_DESFEITA", usuarioId: 1002,
      dadosAntes: { chegadas: [{ faixas: "60.001 a 65.000 e 70.001 a 75.000", blocos: 200, data: "2026-02-05" }], blocosQueChegaram: 200 }, dadosDepois: { esperando: 200 } });
  });
  test("os blocos ficam presos na linha de cada um (a chave que a entrega trava), antes de conferir o que foi usado (a corrida do e2e-155)", async () => {
    // o índice do lote (IX_FinBlocos_Lote: LoteId, UltimaFolha, com o ChegouEm e a chave BlocoId) cobria a consulta toda: a trava ficava só nele, a
    // entrega (que trava a linha pela chave) passava no meio e o UPDATE do desfazer batia no CK_FinBlocos_Chegou (erro 500, visto no e2e-155)
    mockRegras = caminho();
    await finDb.desfazerChegada(await getPool(), { loteId: 1, por: 1002 });
    const { ops } = daTransacao();
    const trava = ops.findIndex((o) => /FROM FinBlocos b WITH \(UPDLOCK, HOLDLOCK/.test(o.sql || ""));
    expect(trava).toBeGreaterThan(-1);
    expect(trava).toBeLessThan(ops.findIndex((o) => /AS Saiu/.test(o.sql || "")));
    const lidas = [...ops[trava].sql.matchAll(/\bb\.(\w+)/g)].map((m) => m[1]);
    expect(lidas.filter((c) => !["LoteId", "UltimaFolha", "ChegouEm", "BlocoId"].includes(c)).length).toBeGreaterThan(0);
    // pela busca no índice do lote (só as linhas dele), nunca a tabela inteira
    expect(ops[trava].sql).toMatch(/WITH \(UPDLOCK, HOLDLOCK, FORCESEEK\)/);
  });
  test("um bloco que saiu para uma congregação: recusa com a frase clara, sem gravar", async () => {
    mockRegras = caminho({ usado: [{ Numero: 1250, Saiu: 1, Congregacao: "Vila Nova" }] });
    expect(await finDb.desfazerChegada(await getPool(), { loteId: 1, por: 1002 })).toEqual({ sucesso: false,
      mensagem: "O bloco 1.250 já foi entregue a Vila Nova: a chegada só se desfaz enquanto nenhum bloco do lote saiu da Tesouraria Geral nem tem folha registrada." });
    semGravar();
  });
  test("um bloco com folha registrada (ainda na Geral): recusa, sem gravar", async () => {
    mockRegras = caminho({ usado: [{ Numero: 1201, Saiu: 0, Congregacao: null }] });
    expect(await finDb.desfazerChegada(await getPool(), { loteId: 1, por: 1002 })).toEqual({ sucesso: false,
      mensagem: "O bloco 1.201 já tem folha registrada: a chegada só se desfaz enquanto nenhum bloco do lote saiu da Tesouraria Geral nem tem folha registrada." });
    semGravar();
  });
  test("o lote sem chegada não tem o que desfazer; o lote que não existe", async () => {
    mockRegras = caminho({ chegaram: 0, chegadas: [] });
    expect(await finDb.desfazerChegada(await getPool(), { loteId: 1, por: 1002 }))
      .toEqual({ sucesso: false, mensagem: "A chegada deste lote ainda não foi marcada: não há o que desfazer." });
    semGravar();
    mockLog = [];
    mockRegras = [];
    expect(await finDb.desfazerChegada(await getPool(), { loteId: 9, por: 1002 })).toEqual({ sucesso: false, naoExiste: true });
    expect(await finDb.desfazerChegada(await getPool(), { loteId: "x", por: 1002 })).toEqual({ sucesso: false, naoExiste: true });
  });
  test("a trava do lote ocupada (outra chegada ou cadastro agora): 409, sem gravar", async () => {
    const { obterTrava } = require("../financeiroSeguro");
    obterTrava.mockImplementationOnce(async () => false);
    mockRegras = caminho();
    const r = await finDb.desfazerChegada(await getPool(), { loteId: 1, por: 1002 });
    expect(r).toMatchObject({ sucesso: false, conflito: true });
    semGravar();
  });
});

describe("o cadastro do lote (m2 do portão): a folha de outro lote conta o pedido e o que veio fora dele, como a tela", () => {
  test("o lote novo nas folhas que vieram fora do pedido de outro é recusado, com a faixa de verdade dele", async () => {
    mockRegras = [[/AS Maior\s+FROM FinLotesGrafica l\b/, [{ Serie: 2026, Menor: 60001, Maior: 75000 }]]];
    const r = await finDb.cadastrarLote(await getPool(), { dados: { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 }, por: 1002 });
    expect(r).toEqual({ sucesso: false, mensagem: "As folhas 70.001 a 80.000 cruzam o lote da série 2026 (60.001 a 75.000)." });
    const q = daTransacao().ops.find((o) => /AS Maior\s+FROM FinLotesGrafica l\b/.test(o.sql || ""));
    expect(q.entradas).toMatchObject({ p: 70001, u: 80000 });
    expect(q.sql).toMatch(/OUTER APPLY \(SELECT MIN\(b\.PrimeiraFolha\) AS Menor, MAX\(b\.UltimaFolha\) AS Maior FROM FinBlocos b WHERE b\.LoteId = l\.LoteId\) x/);
    expect(daTransacao().ops.filter((o) => /INSERT|UPDATE|DELETE/.test(o.sql || ""))).toHaveLength(0);
  });
});
