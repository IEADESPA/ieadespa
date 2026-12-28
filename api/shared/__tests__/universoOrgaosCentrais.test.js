// #282 — a reunião do órgão central (Diretoria, Conselho Fiscal, CEI, Conselho Consultivo) conta só quem é do órgão, no dia de Belém: a cadeira vale do dia
// do começo ao do fim, e o órgão sem ninguém valendo não abre reunião nem gera falta. As rotas e o universo são os de verdade; o banco é simulado pelo texto
// da consulta (a virada do dia, no SQL Server de verdade: tools/e2e-localdb/e2e-282-universo-orgaos.js).
let mockCadeiras = [];
let mockAbertas = [];
let mockSessao = null;
let mockPresencas = [];
let mockConsultas = [];
const mockOrgao = { orgaoId: 5, orgaoLocalId: null, sigla: "CONSELHO_FISCAL", nome: "Conselho Fiscal", nivel: null, referenciaId: null, quorumMinimoPct: 50 };
const mockAtivos = [31, 32, 33].map((membroId) => ({ membroId, nome: `Membro ${membroId}`, situacaoMembro: "EM_COMUNHAO" }));
jest.mock("../db", () => {
  const responder = (t) => {
    if (/UPDATE Sessoes SET Status = 'ENCERRADA'/.test(t)) return { recordset: [], rowsAffected: [1] };
    if (/INSERT INTO Sessoes/.test(t)) return { recordset: [{ SessaoId: 77 }] };
    if (/JOIN Orgaos o ON o\.OrgaoId = s\.OrgaoId WHERE s\.Status = 'ABERTA' AND o\.Sigla = 'ASSEMBLEIA_GERAL'/.test(t)) return { recordset: [] };
    if (/WHERE s\.Status = 'ABERTA'/.test(t)) return { recordset: mockAbertas };
    if (/FROM Sessoes/.test(t)) return { recordset: mockSessao ? [mockSessao] : [] };
    if (/INSERT INTO Presencas/.test(t)) return { recordset: [] };
    if (/FROM Presencas/.test(t)) return { recordset: mockPresencas };
    if (/FROM Orgaos o WHERE o\.OrgaoId = @id/.test(t)) return { recordset: [mockOrgao] };
    if (/FROM Assentos/.test(t)) return { recordset: mockCadeiras };
    if (/WHERE MembroId = @mat/.test(t)) return { recordset: [mockAtivos[0]] };
    if (/FROM MembroReferencia/.test(t)) return { recordset: mockAtivos };
    return { recordset: [] };
  };
  const pool = { request: () => { const inputs = {}; return { input(n, _t, v) { inputs[n] = v; return this; },
    query: async (t) => { mockConsultas.push({ sql: t, inputs }); return { rowsAffected: [0], ...responder(t) }; } }; } };
  return { getPool: async () => pool, sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../disciplina", () => ({ ...jest.requireActual("../disciplina"), membrosSobDisciplina: jest.fn(async () => new Set()) }));
jest.mock("../escopo", () => ({ ...jest.requireActual("../escopo"), resolverOrgao: jest.fn(), membroAutorizadoNoOrgaoLocal: jest.fn(async () => true) }));

const auth = require("../auth");
const { getPool } = require("../db");
const { resolverOrgao } = require("../escopo");
const universo = require("../universo");
const afmDb = require("../afmDb");
const { HOJE_BRASILIA_SQL } = require("../dataBrasilia");

const token = auth.reassinarSessao({ membroId: 1, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["reunioes"], termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() } });
async function chamar(rota, { corpo = {}, sessaoId, metodo = "POST" } = {}) {
  const context = { bindingData: { sessaoId }, log: { error() {}, info() {}, warn() {} } };
  await require(`../../${rota}/index.js`)(context, { method: metodo, query: {}, body: corpo, headers: { "x-auth-token": token } });
  return context.res;
}
const abrir = (corpo) => chamar("AbrirReuniao", { corpo: { orgaoId: 5, descricao: "Reunião de mentira", senhaAcesso: "senha-282", ...corpo } });
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const CADEIRA = { membroId: 40, nome: "Conselheiro De Mentira", situacaoMembro: "EM_COMUNHAO" };

beforeEach(() => {
  mockCadeiras = []; mockAbertas = []; mockSessao = null; mockPresencas = []; mockConsultas = [];
  resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao });
});

describe("o universo do órgão central", () => {
  const doOrgao = async (sigla) => (await universo.universoDoOrgao(await getPool(), { orgaoId: 5, sigla })).map((m) => m.membroId);
  test.each(["DIRETORIA_EXECUTIVA", "CONSELHO_FISCAL", "CEI", "CONSELHO_CONSULTIVO_TECNICO"])("%s sem cadeira valendo: ninguém", async (sigla) => {
    expect(await doOrgao(sigla)).toEqual([]);
  });
  test("a única cadeira é de quem está sem comunhão: ninguém", async () => {
    mockCadeiras = [{ ...CADEIRA, situacaoMembro: "SEM_COMUNHAO" }];
    expect(await doOrgao("CEI")).toEqual([]);
  });
  test("com cadeira valendo: só quem a ocupa", async () => {
    mockCadeiras = [CADEIRA];
    expect(await doOrgao("CEI")).toEqual([40]);
  });
  test("a cadeira vale do dia do começo ao do fim, no dia de Belém: no universo do órgão e na composição da CLI", async () => {
    jest.spyOn(afmDb, "idsComCredencialEmDia").mockResolvedValue(new Set());
    jest.spyOn(afmDb, "idsExcluidosCLI").mockResolvedValue(new Set());
    await doOrgao("CEI");
    await universo.composicaoCLI(await getPool(), 2);
    const lidas = rodou(/FROM Assentos/);
    expect(lidas.length).toBe(2);
    for (const c of lidas) {
      expect(c.sql).toContain(`(a.DataInicio IS NULL OR a.DataInicio <= ${HOJE_BRASILIA_SQL})`);
      expect(c.sql).toContain(`(a.DataTerminoPrevisao IS NULL OR a.DataTerminoPrevisao >= ${HOJE_BRASILIA_SQL})`);
    }
  });
});

describe("AbrirReuniao", () => {
  test("o órgão central sem ninguém valendo não abre, e a mensagem diz onde pôr os nomes", async () => {
    const r = await abrir();
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toBe("A reunião não abre: ninguém tem cadeira valendo hoje no órgão Conselho Fiscal. Ponha os nomes em Órgãos, na parte \"Cadeiras (Assentos)\", e tente de novo.");
    expect(rodou(/INSERT INTO Sessoes/)).toEqual([]);
  });
  test("com uma cadeira valendo, abre", async () => {
    mockCadeiras = [CADEIRA];
    expect((await abrir()).status).toBe(201);
  });
  test("o Colégio de Dirigentes e o órgão da congregação continuam abrindo como antes, mesmo sem ninguém na conta", async () => {
    jest.spyOn(require("../escopo"), "resolverEscopoCongregacoes").mockResolvedValue([]);
    for (const outro of [{ sigla: "COLEGIO_DIRIGENTES" }, { orgaoId: null, orgaoLocalId: 3, sigla: "JAI", nivel: 2, referenciaId: 9 }]) {
      resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao, ...outro });
      expect((await abrir()).status).toBe(201);
    }
  });
  test("a CLI continua abrindo como antes", async () => {
    resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao, sigla: "CLI" });
    expect((await abrir({ tipoSessao: "EXTRAORDINARIA" })).status).toBe(201);
  });
  test("a reunião aberta de um órgão que ficou sem ninguém não impede a de outro órgão", async () => {
    mockAbertas = [{ orgaoId: 9, orgaoLocalId: null, sigla: "CEI", nome: "CEI", tipoSessao: "ORDINARIA" }];
    jest.spyOn(require("../escopo"), "resolverEscopoCongregacoes").mockResolvedValue("TODAS");
    resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao, orgaoId: null, orgaoLocalId: 3, sigla: "JAI", nivel: 2, referenciaId: 9 });
    expect((await abrir()).status).toBe(201);
  });
});

describe("a reunião que já estava aberta num órgão que ficou sem ninguém", () => {
  beforeEach(() => { mockSessao = { sessaoId: 7, orgaoId: 5, orgaoLocalId: null, status: "ABERTA", sigla: "CONSELHO_FISCAL", orgaoSigla: "CONSELHO_FISCAL", orgaoNome: "Conselho Fiscal",
    SessaoId: 7, OrgaoId: 5, OrgaoLocalId: null, dataSessao: "2027-12-31", Status: "ENCERRADA", TipoSessao: "ORDINARIA" }; });
  test("encerra, sem nenhuma falta, e guarda quem já tinha a presença", async () => {
    mockPresencas = [{ membroId: 40, presente: true, faltaJustificada: false }];
    const r = await chamar("EncerrarReuniao", { sessaoId: "7" });
    expect(r.body.sucesso).toBe(true);
    expect(r.body.mensagem).toMatch(/Presentes: 1\nFaltas geradas: 0/);
    expect(rodou(/INSERT INTO Presencas/)).toEqual([]);
  });
  test("a presença também conta só quem é do órgão", async () => {
    mockAbertas = [{ ...mockSessao, senhaAcesso: "senha-282" }];
    const r = await chamar("RegistrarPresenca", { corpo: { matricula: 31, senha: "senha-282" } });
    expect(r.body).toEqual({ sucesso: false, mensagem: "Você não está na lista de participantes desta convocação." });
    expect(rodou(/INSERT INTO Presencas/)).toEqual([]);
  });
  test("a frequência mostra 0%, sem conta por zero", async () => {
    mockPresencas = [{ membroId: 40, nome: "Conselheiro De Mentira", presente: true }];
    const r = await chamar("ListarFrequencia", { sessaoId: "7", metodo: "GET" });
    expect(r.body.quorum).toMatchObject({ totalAtivos: 0, totalPresentes: 1, percentualPresenca: 0, quorumAtingido: false });
  });
  test("a minuta da ata sai, e diz só quantos compareceram", async () => {
    mockPresencas = [{ nome: "Conselheiro De Mentira", presente: true }];
    const r = await chamar("MinutaAta", { sessaoId: "7", metodo: "GET" });
    expect(r.status).toBe(200);
    const xml = await require("jszip").loadAsync(r.body).then((z) => z.file("word/document.xml").async("string"));
    expect(xml).toContain("Compareceram: 1.");
    expect(xml).not.toContain("do universo do órgão");
  });
});
