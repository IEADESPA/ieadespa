// A Estrutura (FASE 10, módulo 3), fatia 3: o cargo da diretoria SÓ acaba por causa (r35: o afastamento foi reprovado; a regra dele, 23/11/2026):
// a disciplina, a licença de candidatura e a saída do rol. Todas passam pela vacância (shared/vacancia.js, encerrarVinculos), que agora fecha também
// os mandatos da Estrutura (EstruturaMandatos) ainda valendo, com o motivo da causa e o dia de Brasília. O banco é simulado pelo texto da consulta.
const vacancia = require("../vacancia");

function poolFalso() {
  const consultas = [];
  const request = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => { consultas.push({ sql: texto, inputs: { ...inputs } }); return { recordset: [], rowsAffected: [0] }; } }; return r; };
  return { pool: { request }, consultas };
}
const sqlFalso = new Proxy({}, { get: () => () => undefined });
const doMandato = (consultas) => consultas.filter((c) => /UPDATE\s+EstruturaMandatos/i.test(c.sql));

describe("a vacância fecha os mandatos da Estrutura", () => {
  const NOITE_DE_BRASILIA = new Date("2026-11-25T00:30:00Z");   // 24/11/2026, 21h30 em Brasília
  beforeEach(() => jest.useFakeTimers({ now: NOITE_DE_BRASILIA, doNotFake: ["nextTick", "setImmediate", "setTimeout", "clearTimeout", "queueMicrotask"] }));
  afterEach(() => jest.useRealTimers());

  test.each([
    ["DESLIGAMENTO", "SAIDA_DO_ROL"],
    ["FALECIMENTO", "SAIDA_DO_ROL"],
    ["CARTA_MUDANCA", "CARTA_MUDANCA"],
    ["Carta de Mudança", "CARTA_MUDANCA"],
    ["DISCIPLINA", "DISCIPLINA"],
    ["LICENCA_CANDIDATURA", "CANDIDATURA"]
  ])("o motivo %s fecha o mandato como %s, no dia de Brasília", async (motivo, esperado) => {
    const { pool, consultas } = poolFalso();
    await vacancia.encerrarVinculos(pool, sqlFalso, 42, motivo);
    const m = doMandato(consultas);
    expect(m).toHaveLength(1);
    expect(m[0].inputs).toMatchObject({ id: 42, motivoMandato: esperado, hoje: "2026-11-24" });
    // só os que ainda valem (nem os já encerrados, nem os vencidos); e a tabela pode ainda não existir (a 400 entra antes da produção)
    expect(m[0].sql).toMatch(/EncerradoEm IS NULL/);
    expect(m[0].sql).toMatch(/Fim\s*>=\s*@hoje/);
    expect(m[0].sql).toMatch(/OBJECT_ID\(N'dbo\.EstruturaMandatos'/);
  });

  // F6e (r36-vago): a Geral vê a causa, e a carta de mudança é uma das três ("Disciplina", "Candidatura", "Carta de mudança"). O motivo CARTA_MUDANCA entra
  // com a migração 433; antes dela (as bases antigas dos roteiros), a carta continua gravando SAIDA_DO_ROL (o CK de antes recusaria o motivo novo).
  test("a carta de mudança: CARTA_MUDANCA só com a migração 433 no banco (a coluna SubiuDeMandatoId é a marca)", async () => {
    const { pool, consultas } = poolFalso();
    await vacancia.encerrarVinculos(pool, sqlFalso, 42, "CARTA_MUDANCA");
    const [m] = doMandato(consultas);
    expect(m.sql).toMatch(/COL_LENGTH\(N'dbo\.EstruturaMandatos', N'SubiuDeMandatoId'\) IS NULL/);
    expect(m.sql).toMatch(/N'SAIDA_DO_ROL'/);
  });
});

describe("a saída do rol cancela a transferência de congregação que esperava o destino", () => {
  const daTransferencia = (consultas) => consultas.filter((c) => /UPDATE\s+TransferenciasCongregacao/i.test(c.sql));
  test.each(["CARTA_MUDANCA", "FALECIMENTO", "ABANDONO_MATERIAL", "DESLIGAMENTO"])("%s: cancela só a pendente, com quem registrou a saída", async (motivo) => {
    const { pool, consultas } = poolFalso();
    await vacancia.encerrarVinculos(pool, sqlFalso, 42, motivo, 77);
    const [t, ...resto] = daTransferencia(consultas);
    expect(resto).toHaveLength(0);
    expect(t.inputs).toMatchObject({ id: 42, por: 77 });
    expect(t.sql).toMatch(/Situacao = N'CANCELADA'/);
    expect(t.sql).toMatch(/Situacao = N'PENDENTE'/);
  });
  test("sem quem registrou: a própria pessoa (a carta que ela mesma tirou)", async () => {
    const { pool, consultas } = poolFalso();
    await vacancia.encerrarVinculos(pool, sqlFalso, 42, "CARTA_MUDANCA");
    expect(daTransferencia(consultas)[0].inputs).toMatchObject({ por: 42 });
  });
  test.each(["DISCIPLINA", "LICENCA_CANDIDATURA"])("%s: a pessoa continua no rol, e o pedido fica", async (motivo) => {
    const { pool, consultas } = poolFalso();
    await vacancia.encerrarVinculos(pool, sqlFalso, 42, motivo, 77);
    expect(daTransferencia(consultas)).toHaveLength(0);
  });
});
