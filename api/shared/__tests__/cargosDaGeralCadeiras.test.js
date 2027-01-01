// #242 — A CADEIRA vem do mandato da Estrutura. Quem lê a cadeira (o Presidente, os 3 conselheiros que votam, a sucessão, o aviso da Geral) vê também quem
// foi posto pela Estrutura; e ninguém acumula a Diretoria e o Conselho Fiscal, nem entra num com parente até o 2º grau no outro, seja qual for a tela em que
// o outro entrou (Órgãos ou Estrutura). O banco é simulado: as cadeiras (Assentos), os mandatos e os vínculos de família são listas.
let mockAssentos = [], mockMandatos = [], mockVinculos = [], mockLideranca = [], mockTrava = 0, mockConsultas = [];
const mockResponder = (texto, i) => {
  mockConsultas.push({ sql: texto, inputs: { ...i } });
  if (/sp_getapplock/.test(texto)) return [{ resultado: mockTrava }];
  if (/ec\.Nivel = N'GERAL'/.test(texto) && /FROM EstruturaMandatos em/.test(texto) && /AS Situacao/.test(texto)) {
    return mockMandatos.filter((x) => !x.EncerradoEm && x.Inicio <= i.ate && x.Fim >= i.de);
  }
  if (/FROM VinculosFamiliares/.test(texto)) return mockVinculos;
  if (/FROM Lideranca l JOIN Papeis p/.test(texto)) return mockLideranca;
  if (/FROM Orgaos/.test(texto)) return [{ OrgaoId: 1, orgaoId: 1, sigla: "DIRETORIA_EXECUTIVA" }];
  if (/FROM Assentos/.test(texto)) {
    if (/AS sigla/.test(texto) && i.membroId) return mockAssentos.filter((a) => a.membroId === i.membroId && new RegExp(`'${a.sigla}'`).test(texto));
    if (/CONSELHO_FISCAL' AND a\.CargoOuFuncao IN/.test(texto)) return mockAssentos.filter((a) => a.sigla === "CONSELHO_FISCAL" && /^TITULAR/.test(a.cargo)).map((a) => ({ MembroId: a.membroId, Nome: a.nome, Cargo: a.cargo }));
    if (/CargoOuFuncao = 'PRESIDENTE' AND MembroId/.test(texto)) return mockAssentos.filter((a) => a.cargo === "PRESIDENTE" && a.membroId === i.membroId);
    if (/CargoOuFuncao = 'PRESIDENTE'/.test(texto)) return mockAssentos.filter((a) => a.cargo === "PRESIDENTE");
    if (/CargoOuFuncao = @cargo/.test(texto)) return mockAssentos.filter((a) => a.cargo === i.cargo);
    if (/VICE_PRESIDENTE_1/.test(texto)) return mockAssentos.filter((a) => /^VICE/.test(a.cargo) && a.membroId !== i.alvo).map((a) => ({ ...a, MembroId: a.membroId, CargoOuFuncao: a.cargo }));
    if (/a\.DataTerminoPrevisao >= @de/.test(texto)) return mockAssentos.filter((a) => !a.ate || a.ate >= i.de);
    return mockAssentos;
  }
  return [];
};
jest.mock("../db", () => {
  const nova = () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; }, query: async (texto) => { const v = mockResponder(texto, i); return { recordset: v, recordsets: [v], rowsAffected: [v.length] }; } }; return r; };
  return { getPool: async () => ({ request: nova }), sql: new Proxy({ Request: function Request() { return nova(); } }, { get: (a, p) => (p in a ? a[p] : () => undefined) }) };
});
jest.mock("../notificacoes", () => ({ criarNotificacao: jest.fn(async () => true) }));

const { getPool, sql } = require("../db");
const diretoria = require("../diretoria");
const { conselheiros } = require("../finAberturaDb");
const { presidenteAtual } = require("../criseSegurancaDb");
const { avisarAtoNaGeral } = require("../avisoCargoDaGeral");
const notificacoes = require("../notificacoes");
const { hojeBrasilia } = require("../dataBrasilia");

const HOJE = hojeBrasilia();
const FIM = `${HOJE.slice(0, 4)}-12-31`;
const diasAtras = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const DEPOIS = `${Number(HOJE.slice(0, 4)) + 1}-01-01`;
const mandato = (Cargo, MembroId, Nome, extra) => ({ MandatoId: MembroId, MembroId, Nome, Situacao: "ATIVO", DataAdmissao: "2020-01-10", Confirmado: 1, Cargo, Inicio: "2026-01-01", Fim: FIM, ...extra });
const assento = (sigla, cargo, membroId, nome) => ({ sigla, cargo, membroId, nome });
let pool;
const pedir = () => pool.request();
beforeEach(async () => {
  mockAssentos = []; mockMandatos = []; mockVinculos = []; mockLideranca = []; mockTrava = 0; mockConsultas = [];
  notificacoes.criarNotificacao.mockClear();
  pool = await getPool();
});

describe("o Presidente pelo mandato", () => {
  test("ehPresidenteAtual: o posto na Estrutura é; o vencido, o que ainda não começou, o encerrado e o vice não são", async () => {
    mockMandatos = [mandato("Presidente", 10, "Presidente Exemplo")];
    expect(await diretoria.ehPresidenteAtual(pool, sql, 10)).toBe(true);
    expect(await diretoria.ehPresidenteAtual(pool, sql, 11)).toBe(false);
    for (const x of [{ Fim: "2026-01-31" }, { Inicio: DEPOIS, Fim: `${DEPOIS.slice(0, 4)}-12-31` }, { EncerradoEm: "2026-02-01" }]) {
      mockMandatos = [mandato("Presidente", 10, "Presidente Exemplo", x)];
      expect(await diretoria.ehPresidenteAtual(pool, sql, 10)).toBe(false);
    }
    mockMandatos = [mandato("1º Vice-Presidente", 10, "Vice Exemplo")];
    expect(await diretoria.ehPresidenteAtual(pool, sql, 10)).toBe(false);
  });
  test("a cadeira dada em Órgãos continua valendo", async () => {
    mockAssentos = [assento("DIRETORIA_EXECUTIVA", "PRESIDENTE", 10, "Presidente Exemplo")];
    expect(await diretoria.ehPresidenteAtual(pool, sql, 10)).toBe(true);
  });
  test("a cadeira do Presidente anterior, vencida e ainda aberta em Órgãos, não faz dois Presidentes: vale o da Estrutura", async () => {
    mockAssentos = [assento("DIRETORIA_EXECUTIVA", "PRESIDENTE", 10, "Presidente Antigo")];
    mockMandatos = [mandato("Presidente", 11, "Presidente Novo")];
    expect(await diretoria.ehPresidenteAtual(pool, sql, 11)).toBe(true);
    expect(await diretoria.ehPresidenteAtual(pool, sql, 10)).toBe(false);
  });
  test("a sucessão: com o Presidente posto na Estrutura não há vacância; sem ele, assume o 1º vice da Estrutura", async () => {
    mockMandatos = [mandato("Presidente", 10, "Presidente Exemplo"), mandato("2º Vice-Presidente", 12, "Vice Dois"), mandato("1º Vice-Presidente", 11, "Vice Um")];
    expect(await diretoria.calcularSucessaoPresidencial(pool, sql, 1, 2)).toEqual({ vago: false, presidente: { membroId: 10, nome: "Presidente Exemplo" } });
    mockMandatos = mockMandatos.slice(1);
    const vago = await diretoria.calcularSucessaoPresidencial(pool, sql, 1, 2);
    expect([vago.vago, vago.interino]).toEqual([true, { membroId: 11, nome: "Vice Um", viaCEI: false }]);
  });
  test("quem recebe o aviso da Geral: o Presidente da Estrutura; se é dele que se trata, o 1º vice da Estrutura", async () => {
    mockMandatos = [mandato("Presidente", 10, "Presidente Exemplo"), mandato("1º Vice-Presidente", 11, "Vice Um")];
    expect(await presidenteAtual(pool)).toEqual({ membroId: 10, nome: "Presidente Exemplo" });
    const log = { error: jest.fn() };
    const avisar = (alvo) => avisarAtoNaGeral(pool, { regraChave: "X", titulo: "Senha", mensagem: "m", alvoMembroId: alvo, log });
    expect(await avisar(50)).toBe(1);
    expect(await avisar(10)).toBe(1);
    expect(notificacoes.criarNotificacao.mock.calls.map((c) => c[1].destinatarioMembroId)).toEqual([10, 11]);
  });
  test("sem mandato, o Presidente continua sendo o de Permissões", async () => {
    mockLideranca = [{ MembroId: 20, Nome: "Pelo Papel" }];
    expect(await presidenteAtual(pool)).toEqual({ membroId: 20, nome: "Pelo Papel" });
  });
});

// a cadeira olha o mesmo que o acesso: a confirmação de quem dá os acessos, o rol ATIVO e os 90 dias de membro
describe("quem não teria o acesso também não exerce a cadeira", () => {
  test.each([["o mandato sem a confirmação", { Confirmado: 0 }], ["o inativo", { Situacao: "INATIVO" }], ["o afastado", { Situacao: "AFASTADO" }], ["10 dias de membro", { DataAdmissao: diasAtras(10) }]])(
    "%s: não é o Presidente, não vota, não assume e não recebe o aviso", async (_n, x) => {
      mockMandatos = [mandato("Presidente", 10, "Presidente Exemplo", x), mandato("1º Vice-Presidente", 11, "Vice Um", x), mandato("1º Titular do Conselho Fiscal", 31, "Conselheiro Um", x)];
      expect(await diretoria.ehPresidenteAtual(pool, sql, 10)).toBe(false);
      expect(await presidenteAtual(pool)).toBeNull();
      const s = await diretoria.calcularSucessaoPresidencial(pool, sql, 1, 2);
      expect([s.vago, s.interino]).toEqual([true, null]);
      expect(await conselheiros(pedir)).toEqual([]);
    });
  test("mas a cadeira continua ocupada para quem entra: o acúmulo e a cadeira de Órgãos contam o que espera a confirmação", async () => {
    mockMandatos = [mandato("1º Titular do Conselho Fiscal", 31, "Conselheiro Um", { Confirmado: 0 })];
    expect(await diretoria.recusaDaCadeira(pedir, { cargo: "Presidente", membroId: 31, nome: "Conselheiro Um", de: HOJE, ate: FIM })).toMatch(/já está no Conselho Fiscal/);
    expect((await diretoria.validarIncompatibilidadeExecutiva(pool, sql, 31, "DIRETORIA_EXECUTIVA")).bloqueado).toBe(true);
    expect(await diretoria.cargoJaOcupado(pool, sql, 1, "TITULAR_1", "CONSELHO_FISCAL")).toBe(true);
  });
});

describe("os conselheiros que votam", () => {
  test("os titulares da Estrutura, na ordem do cargo; os suplentes e a Diretoria ficam fora", async () => {
    mockMandatos = [mandato("2º Titular do Conselho Fiscal", 32, "Conselheiro Dois"), mandato("1º Titular do Conselho Fiscal", 31, "Conselheiro Um"),
      mandato("1º Suplente do Conselho Fiscal", 34, "Suplente Um"), mandato("Presidente", 10, "Presidente Exemplo")];
    expect(await conselheiros(pedir)).toEqual([{ id: 31, nome: "Conselheiro Um" }, { id: 32, nome: "Conselheiro Dois" }]);
  });
  test("os dois cadastros juntos: cada pessoa uma vez, e o mandato vencido não vota", async () => {
    mockAssentos = [assento("CONSELHO_FISCAL", "TITULAR_1", 31, "Conselheiro Um"), assento("CONSELHO_FISCAL", "TITULAR_3", 33, "Conselheiro Três")];
    mockMandatos = [mandato("1º Titular do Conselho Fiscal", 31, "Conselheiro Um"), mandato("2º Titular do Conselho Fiscal", 32, "Conselheiro Dois")];
    expect((await conselheiros(pedir)).map((x) => x.id)).toEqual([31, 32, 33]);
    expect((await conselheiros(pedir, DEPOIS)).map((x) => x.id)).toEqual([31, 33]);
  });
});

describe("entrar numa cadeira pela Estrutura (recusaDaCadeira)", () => {
  const pode = (cargo, membroId, extra) => diretoria.recusaDaCadeira(pedir, { cargo, membroId, nome: "Pessoa Exemplo", de: HOJE, ate: FIM, ...extra });
  test("a cadeira livre: pode; o cargo da congregação não tem cadeira e nem consulta", async () => {
    expect(await pode("Presidente", 10)).toBeNull();
    mockConsultas = [];
    expect(await pode("Tesoureiro", 10)).toBeNull();
    expect(mockConsultas).toHaveLength(0);
  });
  test("a cadeira aberta em Órgãos com outra pessoa: recusa dizendo onde encerrar; com a mesma pessoa, pode", async () => {
    mockAssentos = [assento("DIRETORIA_EXECUTIVA", "PRESIDENTE", 10, "Presidente Antigo")];
    expect(await pode("Presidente", 11)).toBe("Em Órgãos, a cadeira de Presidente ainda está com Presidente Antigo. Encerre a cadeira lá antes de pôr outra pessoa.");
    expect(await pode("Presidente", 10)).toBeNull();
    expect(await pode("1º Vice-Presidente", 11)).toBeNull();
  });
  test("a cadeira de Órgãos que acaba antes do começo do novo não impede: nem a cadeira, nem o acúmulo, nem o parente", async () => {
    const ANO_QUE_VEM = { de: DEPOIS, ate: `${DEPOIS.slice(0, 4)}-12-31` };
    mockVinculos = [{ a: 10, b: 12 }];
    const ate = (dia) => { mockAssentos = [{ ...assento("DIRETORIA_EXECUTIVA", "PRESIDENTE", 10, "Presidente Antigo"), ate: dia }]; };
    const casos = [["Presidente", 11], ["1º Titular do Conselho Fiscal", 10], ["1º Titular do Conselho Fiscal", 12]];
    ate(FIM);                                                                  // o último dia é a véspera do começo do novo
    for (const [cargo, quem] of casos) expect(await pode(cargo, quem, ANO_QUE_VEM)).toBeNull();
    for (const [cargo, quem] of casos) expect(await pode(cargo, quem)).not.toBeNull();   // no mesmo período, impede
    for (const dia of [DEPOIS, null]) {                                        // acaba no dia do começo do novo, ou não tem fim: impede
      ate(dia);
      for (const [cargo, quem] of casos) expect(await pode(cargo, quem, ANO_QUE_VEM)).not.toBeNull();
    }
  });
  test.each([["a cadeira", () => { mockAssentos = [assento("CONSELHO_FISCAL", "SUPLENTE_1", 10, "Pessoa Exemplo")]; }],
    ["o mandato", () => { mockMandatos = [mandato("1º Suplente do Conselho Fiscal", 10, "Pessoa Exemplo")]; }]])(
    "ninguém acumula a Diretoria e o Conselho Fiscal: o outro é %s", async (_n, montar) => {
      montar();
      expect(await pode("Tesoureiro Geral", 10)).toBe("Pessoa Exemplo já está no Conselho Fiscal: ninguém acumula a Diretoria, o Conselho Fiscal e o Conselho de Ética e Integridade.");
      expect(await pode("Tesoureiro Geral", 11)).toBeNull();
    });
  test("o período separado não acumula: o suplente deste ano pode ser vice no ano que vem", async () => {
    mockMandatos = [mandato("1º Suplente do Conselho Fiscal", 10, "Pessoa Exemplo")];
    expect(await pode("1º Vice-Presidente", 10, { de: DEPOIS, ate: `${DEPOIS.slice(0, 4)}-12-31` })).toBeNull();
  });
  test("o parente até o 2º grau, nas duas ordens e nos dois cadastros", async () => {
    mockVinculos = [{ a: 10, b: 77 }, { a: 77, b: 12 }];                      // 12 é cunhado de 10
    mockMandatos = [mandato("Presidente", 10, "Presidente Exemplo")];
    expect(await pode("1º Titular do Conselho Fiscal", 12)).toBe("Pessoa Exemplo é parente até o 2º grau de Presidente Exemplo, que está na Diretoria: parente de um não entra no outro.");
    mockMandatos = [mandato("1º Titular do Conselho Fiscal", 10, "Conselheira Exemplo")];
    expect(await pode("2º Tesoureiro Geral", 12)).toMatch(/que está no Conselho Fiscal/);
    mockMandatos = []; mockAssentos = [assento("DIRETORIA_EXECUTIVA", "SECRETARIO_1", 10, "Secretária Exemplo")];
    expect(await pode("3º Suplente do Conselho Fiscal", 12)).toMatch(/que está na Diretoria/);
    expect(await pode("2º Secretário Geral", 12)).toBeNull();                 // parente dentro da mesma Diretoria: a regra não fala disso
  });
});

describe("a tela antiga (Órgãos) enxerga quem está na Estrutura", () => {
  test("validarIncompatibilidadeExecutiva e cargoJaOcupado contam o mandato aberto, também o que ainda vai começar", async () => {
    mockMandatos = [mandato("1º Titular do Conselho Fiscal", 10, "Conselheiro Um", { Inicio: DEPOIS, Fim: `${DEPOIS.slice(0, 4)}-12-31` })];
    expect((await diretoria.validarIncompatibilidadeExecutiva(pool, sql, 10, "DIRETORIA_EXECUTIVA")).bloqueado).toBe(true);
    expect((await diretoria.validarIncompatibilidadeExecutiva(pool, sql, 11, "DIRETORIA_EXECUTIVA")).bloqueado).toBe(false);
    expect(await diretoria.cargoJaOcupado(pool, sql, 1, "TITULAR_1", "CONSELHO_FISCAL")).toBe(true);
    expect(await diretoria.cargoJaOcupado(pool, sql, 1, "TITULAR_2", "CONSELHO_FISCAL")).toBe(false);
  });
});
