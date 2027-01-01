// #282 — a reunião do órgão central (Diretoria, Conselho Fiscal, CEI, Conselho Consultivo) conta só quem é do órgão, no dia de Belém: a cadeira vale do dia
// do começo ao do fim, e o órgão sem ninguém valendo não abre reunião nem gera falta. As rotas e o universo são os de verdade; o banco é simulado pelo texto
// da consulta (a virada do dia, no SQL Server de verdade: tools/e2e-localdb/e2e-282-universo-orgaos.js).
let mockCadeiras = [];
let mockPostos = [];   // #227: os cargos postos na Estrutura
let mockAbertas = [];
let mockSessao = null;
let mockPresencas = [];
let mockTemLinha = false;   // quem se corrige à mão já tem a linha da presença ou da falta
let mockConsultas = [];
let mockMembro = null;   // quem registra a presença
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
    if (/^\s*DELETE FROM Presencas/.test(t)) return { recordset: [], rowsAffected: [mockTemLinha ? 1 : 0] };
    if (/UPDATE Presencas/.test(t)) return { recordset: [], rowsAffected: [mockTemLinha ? 1 : 0] };
    if (/FROM Presencas WHERE SessaoId = @sessaoId AND MembroId = @mat/.test(t)) return { recordset: [] };
    if (/FROM Presencas/.test(t)) return { recordset: mockPresencas };
    if (/FROM Orgaos o WHERE o\.OrgaoId = @id/.test(t)) return { recordset: [mockOrgao] };
    if (/FROM Assentos/.test(t)) return { recordset: mockCadeiras };
    if (/FROM EstruturaMandatos/.test(t)) return { recordset: mockPostos };
    if (/m\.MembroId IN \(/.test(t)) {
      const ids = /m\.MembroId IN \(([\d,]+)\)/.exec(t)[1].split(",").map(Number);
      return { recordset: mockPostos.filter((x) => ids.includes(x.MembroId)).map((x) => ({ membroId: x.MembroId, nome: x.Nome, congregacao: "Vila Exemplo", situacaoMembro: x.comunhao || "EM_COMUNHAO" })) };
    }
    if (/WHERE MembroId = @mat/.test(t)) return { recordset: [mockMembro || mockAtivos[0]] };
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
  mockCadeiras = []; mockPostos = []; mockAbertas = []; mockSessao = null; mockPresencas = []; mockConsultas = []; mockMembro = null; mockTemLinha = false;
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
    expect(r.body.mensagem).toBe("A reunião não abre: nenhum titular do órgão Conselho Fiscal está no cargo hoje. Veja no Painel da Estrutura os cargos vagos e ponha os nomes. Se já foram postos, confira se algum espera a confirmação ou ainda não começou.");
    expect(rodou(/INSERT INTO Sessoes/)).toEqual([]);
  });
  test("no órgão que só tem cadeira em Órgãos (o CEI), a mensagem aponta para lá", async () => {
    resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao, sigla: "CEI", nome: "CEI" });
    expect((await abrir()).body.mensagem).toBe("A reunião não abre: nenhum titular tem cadeira valendo hoje no órgão CEI. Ponha os nomes em Órgãos, na parte \"Cadeiras (Assentos)\", e tente de novo.");
  });
  test("quem está no cargo com a ficha a completar não conta, e a mensagem diz isso, com o nome", async () => {
    mockCadeiras = [{ ...CADEIRA, situacaoMembro: "ARROLAMENTO" }];
    const r = await abrir();
    expect(r.body).toEqual({ sucesso: false, mensagem: "A reunião não abre: quem está no cargo no órgão Conselho Fiscal ainda não conta. A ficha está a completar: Conselheiro De Mentira. Complete em Membros e tente de novo." });
    mockCadeiras = [{ ...CADEIRA, situacaoMembro: "SEM_COMUNHAO" }];
    expect((await abrir()).body.mensagem).toBe("A reunião não abre: quem está no cargo no órgão Conselho Fiscal não conta na reunião hoje. Confira em Membros a situação de cada um.");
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

test("o conselho do distrito (CDE) também vale pelo dia da reunião", async () => {
  const cde = jest.spyOn(require("../distritosDb"), "composicaoCDE").mockResolvedValue({ pastor: [], interventor: [], vices: [], superintendentes: [] });
  await universo.universoDoOrgao(await getPool(), { orgaoLocalId: 8, sigla: "CDE", nivel: 5, referenciaId: 2 }, { dia: "2027-01-10" });
  expect(cde.mock.calls[0][2]).toBe("2027-01-10");
});

describe("a reunião que já estava aberta num órgão que ficou sem ninguém", () => {
  beforeEach(() => { mockSessao = { sessaoId: 7, orgaoId: 5, orgaoLocalId: null, status: "ABERTA", sigla: "CONSELHO_FISCAL", orgaoSigla: "CONSELHO_FISCAL", orgaoNome: "Conselho Fiscal",
    SessaoId: 7, OrgaoId: 5, OrgaoLocalId: null, dataSessao: "2027-12-31", Status: "ABERTA", TipoSessao: "ORDINARIA" }; });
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

// #227 — a reunião da Diretoria e do Conselho Fiscal soma os dois lugares: a cadeira de Órgãos e o cargo posto na Estrutura.
describe("quem está no cargo pela Estrutura (#227)", () => {
  const posto = (MembroId, Cargo, mais = {}) => ({ MembroId, Nome: `Posto ${MembroId}`, Situacao: "ATIVO", DataAdmissao: "2020-01-01", Cargo, Confirmado: 1, ...mais });
  const cadeira = (membroId, cargoOuFuncao) => ({ membroId, nome: `Cadeira ${membroId}`, situacaoMembro: "EM_COMUNHAO", cargoOuFuncao });
  const quem = async (sigla, opcoes) => (await universo.universoDoOrgao(await getPool(), { orgaoId: 5, sigla }, opcoes)).map((m) => m.membroId).sort();
  const TITULARES = [posto(51, "1º Titular do Conselho Fiscal"), posto(52, "2º Titular do Conselho Fiscal"), posto(53, "3º Titular do Conselho Fiscal")];
  const SUPLENTE = posto(54, "1º Suplente do Conselho Fiscal");
  afterEach(() => { universo.REGRAS.suplenteSempreConta = false; });

  test("só na Estrutura, só em Órgãos e nos dois: cada pessoa uma vez, cada cargo no seu órgão", async () => {
    mockPostos = [posto(51, "Presidente"), posto(52, "Secretário Geral"), posto(60, "1º Titular do Conselho Fiscal")];
    mockCadeiras = [cadeira(52, "SECRETARIO_1"), cadeira(53, "TESOUREIRO_1")];
    expect(await quem("DIRETORIA_EXECUTIVA")).toEqual([51, 52, 53]);
  });
  test("a pessoa vem com o nome e a congregação", async () => {
    mockPostos = [posto(51, "Presidente")];
    expect(await universo.universoDoOrgao(await getPool(), { orgaoId: 5, sigla: "DIRETORIA_EXECUTIVA" }))
      .toEqual([expect.objectContaining({ membroId: 51, nome: "Posto 51", congregacao: "Vila Exemplo", situacaoMembro: "EM_COMUNHAO" })]);
  });
  test("não conta: quem espera a confirmação, quem não é ativo e quem está sem comunhão", async () => {
    mockPostos = [posto(51, "Presidente", { Confirmado: 0 }), posto(52, "Secretário Geral", { Situacao: "INATIVO" }), posto(53, "Tesoureiro Geral", { comunhao: "SEM_COMUNHAO" })];
    expect(await quem("DIRETORIA_EXECUTIVA")).toEqual([]);
  });
  test("a data: pergunta ao banco quem está no cargo hoje, no dia de Belém (o de 01/01 só conta em 01/01)", async () => {
    jest.useFakeTimers({ now: new Date("2027-01-01T01:00:00Z"), doNotFake: ["nextTick", "setImmediate"] });   // 31/12, 22h em Belém
    try { await quem("DIRETORIA_EXECUTIVA"); } finally { jest.useRealTimers(); }
    expect(rodou(/FROM EstruturaMandatos/).map((c) => [c.inputs.de, c.inputs.ate])).toEqual([["2026-12-31", "2026-12-31"]]);
  });
  test("os outros órgãos não leem a Estrutura", async () => {
    mockPostos = [posto(51, "Presidente")];
    expect(await quem("CEI")).toEqual([]);
    expect(rodou(/FROM EstruturaMandatos/)).toEqual([]);
  });

  test("o suplente do Conselho não é esperado; pode registrar a presença; titular nos dois lugares continua titular", async () => {
    mockPostos = [...TITULARES, SUPLENTE];
    mockCadeiras = [cadeira(55, "SUPLENTE_2"), cadeira(51, "SUPLENTE_3")];
    expect(await quem("CONSELHO_FISCAL")).toEqual([51, 52, 53]);
    expect(await quem("CONSELHO_FISCAL", { comSuplentes: true })).toEqual([51, 52, 53, 54, 55]);
  });
  test("virando a regra, o suplente é esperado como os titulares", async () => {
    universo.REGRAS.suplenteSempreConta = true;
    mockPostos = [...TITULARES, SUPLENTE];
    expect(await quem("CONSELHO_FISCAL")).toEqual([51, 52, 53, 54]);
  });
  test("o suplente do CEI segue a mesma regra (Regimento, Art. 91 §2º): só no lugar de um titular", async () => {
    mockCadeiras = [cadeira(61, "TITULAR_1"), cadeira(62, "SUPLENTE_1")];
    expect(await quem("CEI")).toEqual([61]);
    expect(await quem("CEI", { comSuplentes: true })).toEqual([61, 62]);
    universo.REGRAS.suplenteSempreConta = true;
    expect(await quem("CEI")).toEqual([61, 62]);
  });
  test("no CEI só com suplente, a reunião não abre, e a mensagem diz que falta o titular", async () => {
    mockCadeiras = [cadeira(62, "SUPLENTE_1")];
    resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao, sigla: "CEI", nome: "CEI" });
    expect((await abrir()).body.mensagem).toMatch(/^A reunião não abre: nenhum titular tem cadeira valendo hoje no órgão CEI\./);
  });

  test("abrir: com o Presidente só na Estrutura abre; no Conselho só com suplente, não", async () => {
    mockPostos = [posto(51, "Presidente")];
    resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao, sigla: "DIRETORIA_EXECUTIVA", nome: "Diretoria Executiva" });
    expect((await abrir()).status).toBe(201);
    mockPostos = [SUPLENTE];
    resolverOrgao.mockResolvedValue({ valido: true, ...mockOrgao });
    expect((await abrir()).body.mensagem).toMatch(/nenhum titular do órgão Conselho Fiscal está no cargo hoje/);
  });

  describe("a reunião do Conselho, com 3 titulares e 1 suplente", () => {
    const presente = (membroId) => ({ membroId, nome: `Posto ${membroId}`, presente: true, faltaJustificada: false });
    const faltas = () => rodou(/INSERT INTO Presencas/).map((c) => c.inputs.mat).sort();
    const quorum = async () => (await chamar("ListarFrequencia", { sessaoId: "7", metodo: "GET" })).body.quorum;
    beforeEach(() => {
      mockPostos = [...TITULARES, SUPLENTE];
      mockSessao = { sessaoId: 7, orgaoId: 5, orgaoLocalId: null, status: "ABERTA", sigla: "CONSELHO_FISCAL", orgaoSigla: "CONSELHO_FISCAL", orgaoNome: "Conselho Fiscal",
        SessaoId: 7, OrgaoId: 5, OrgaoLocalId: null, dataSessao: "2027-01-10", Status: "ENCERRADA", TipoSessao: "ORDINARIA" };
    });
    test.each([
      ["o suplente que não foi chamado não leva falta", false, [51, 52], [53]],
      ["o suplente no lugar do titular: a falta é só do titular", false, [51, 52, 54], [53]],
      ["virando a regra, o suplente ausente leva falta", true, [51, 52], [53, 54]]
    ])("faltas: %s", async (_nome, sempre, vieram, esperadas) => {
      universo.REGRAS.suplenteSempreConta = sempre;
      mockPresencas = vieram.map(presente);
      expect((await chamar("EncerrarReuniao", { sessaoId: "7" })).body.sucesso).toBe(true);
      expect(faltas()).toEqual(esperadas);
    });
    test.each([
      ["2 titulares", false, [51, 52], 2, 3],
      ["2 titulares e o suplente no lugar do 3º", false, [51, 52, 54], 3, 3],
      ["os 3 titulares e o suplente: ele não soma", false, [51, 52, 53, 54], 3, 3],
      ["virando a regra: 3 titulares sem o suplente", true, [51, 52, 53], 3, 4],
      ["virando a regra: os quatro", true, [51, 52, 53, 54], 4, 4]
    ])("quórum: %s", async (_nome, sempre, vieram, totalPresentes, totalAtivos) => {
      universo.REGRAS.suplenteSempreConta = sempre;
      mockPresencas = vieram.map(presente);
      expect(await quorum()).toMatchObject({ totalPresentes, totalAtivos });
    });
    test("a presença: o suplente entra na lista; quem não é do Conselho, não", async () => {
      mockAbertas = [{ ...mockSessao, sessaoId: 8, senhaAcesso: "senha-282" }];   // outra reunião: a rota lembra a lista de cada uma por 2 minutos
      const registrar = async (matricula) => { mockMembro = { membroId: matricula, nome: `Posto ${matricula}` }; return (await chamar("RegistrarPresenca", { corpo: { matricula, senha: "senha-282" } })).body.sucesso; };
      expect(await registrar(54)).toBe(true);
      expect(await registrar(31)).toBe(false);
    });
    const ata = async () => {
      const r = await chamar("MinutaAta", { sessaoId: "7", metodo: "GET" });
      return require("jszip").loadAsync(r.body).then((z) => z.file("word/document.xml").async("string"));
    };
    test("a minuta da ata: 3 de 3, e diz por que há um nome a mais", async () => {
      mockPresencas = [51, 52, 53, 54].map(presente);
      const xml = await ata();
      expect(xml).toContain("3 de 3 do universo do órgão compareceram.");
      expect(xml).toContain("O suplente só conta no lugar de um titular ausente");
    });

    // a reunião vale pela composição do dia dela (o portão da #227, 30/12/2026)
    const falta = (membroId) => ({ ...presente(membroId), presente: false });
    test("quem é do órgão se pergunta no dia da reunião, e não no dia em que se encerra, se chega atrasado ou se relê", async () => {
      mockAbertas = [{ ...mockSessao, sessaoId: 9, senhaAcesso: "senha-282" }];   // a reunião é de 10/01/2027, que não é hoje
      mockMembro = { membroId: 51, nome: "Posto 51" };
      await chamar("RegistrarPresenca", { corpo: { matricula: 51, senha: "senha-282" } });
      await chamar("ListarFrequencia", { sessaoId: "7", metodo: "GET" });
      await chamar("EncerrarReuniao", { sessaoId: "7" });
      const daEstrutura = rodou(/FROM EstruturaMandatos/), deOrgaos = rodou(/FROM Assentos/);
      expect(daEstrutura.length).toBeGreaterThanOrEqual(3);
      expect(deOrgaos.length).toBeGreaterThanOrEqual(3);
      for (const c of daEstrutura) { expect([c.inputs.de, c.inputs.ate]).toEqual(["2027-01-10", "2027-01-10"]); expect(c.sql).toContain("em.EncerradoEm > @de"); }
      for (const c of deOrgaos) { expect(c.inputs.dia).toBe("2027-01-10"); expect(c.sql).toContain("(a.DataFim IS NULL OR a.DataFim > @dia)"); }
    });
    test("a reunião aberta às 22h é do dia de Belém", async () => {
      expect((await abrir()).status).toBe(201);
      expect(rodou(/INSERT INTO Sessoes/)[0].sql).toContain(HOJE_BRASILIA_SQL);
      expect(rodou(/INSERT INTO Sessoes/)[0].sql).not.toContain("CAST(SYSUTCDATETIME() AS DATE)");
    });
    test("a reunião encerrada guarda os seus números: os esperados são os que têm presença ou falta, sem o suplente", async () => {
      Object.assign(mockSessao, { status: "ENCERRADA" });
      mockPresencas = [presente(51), falta(52), falta(53), presente(54)];
      mockPostos = [SUPLENTE];                                              // os titulares já são outros
      expect(await quorum()).toMatchObject({ totalPresentes: 2, totalAtivos: 3, percentualPresenca: 67 });
      const xml = await ata();
      expect(xml).toContain("2 de 3 do universo do órgão compareceram.");
      expect(xml).not.toContain("O suplente só conta");
    });
    test("a ata não fala em suplente quando nenhum veio, mesmo que a lista tenha mais nomes do que o quórum de hoje", async () => {
      Object.assign(mockSessao, { status: "ABERTA", Status: "ABERTA" });
      mockPostos = TITULARES.slice(0, 1);
      mockPresencas = [51, 52, 53].map(presente);
      expect(await ata()).not.toContain("O suplente só conta");
    });

    describe("o suplente que veio e não digitou a senha", () => {
      const corrigir = (membroId, veio) => chamar("AtualizarPresencaManual", { sessaoId: "7", corpo: { membroId, presente: veio } });
      const gravou = () => rodou(/INSERT INTO Presencas/).map((c) => [c.inputs.mat, c.inputs.sessaoId]);
      test("a frequência o mostra à parte, enquanto não tem a presença", async () => {
        mockPresencas = [51, 52].map(presente);
        expect((await chamar("ListarFrequencia", { sessaoId: "7", metodo: "GET" })).body.suplentes).toEqual([{ membroId: 54, nome: "Posto 54" }]);
        mockPresencas = [51, 52, 54].map(presente);
        const r = (await chamar("ListarFrequencia", { sessaoId: "7", metodo: "GET" })).body;
        expect(r.suplentes).toEqual([]);
        expect(r.frequencia.filter((x) => x.suplente).map((x) => x.membroId)).toEqual([54]);
      });
      test("a Secretaria lança a presença dele, com a reunião encerrada; a de quem não é suplente, não", async () => {
        Object.assign(mockSessao, { status: "ENCERRADA" });
        expect((await corrigir(54, true)).body.sucesso).toBe(true);
        expect(gravou()).toEqual([[54, 7]]);
        const r = await corrigir(31, true);
        expect(r.body).toEqual({ sucesso: false, mensagem: "Não há registro de frequência para esse membro nesta reunião." });
        expect(gravou().length).toBe(1);
      });
      test("tirar a presença dele não vira falta: a linha sai; a do titular vira falta, como antes", async () => {
        mockTemLinha = true;
        expect((await corrigir(54, false)).body.sucesso).toBe(true);
        expect([rodou(/DELETE FROM Presencas/).length, rodou(/UPDATE Presencas/).length]).toEqual([1, 0]);
        expect((await corrigir(51, false)).body.sucesso).toBe(true);
        expect([rodou(/DELETE FROM Presencas/).length, rodou(/UPDATE Presencas/).length]).toEqual([1, 1]);
      });
    });
  });
});
