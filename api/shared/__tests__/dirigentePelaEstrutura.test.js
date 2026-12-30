// #227, decisão do responsável de 30/12/2026 — o dirigente posto pela Estrutura entra na Câmara (CLI) só depois de aceitar o termo de posse; quem já está nela
// por outro caminho (o obreiro) conta com ou sem o termo, e uma vez só. O Colégio de Dirigentes segue a mesma regra (Estatuto, Art. 57; Regimento, Art. 116-A, IV).
// O banco é simulado pelo texto da consulta, com as datas filtradas como lá (no SQL Server: tools/e2e-localdb/e2e-227-dirigentes.js).
let mockMandatos = [], mockOrdenados = [], mockAntigos = [];
const mockPedidos = [];
jest.mock("../db", () => {
  const responder = (t, i) => {
    if (/FROM EstruturaMandatos em JOIN EstruturaCargos ec[\s\S]*LEFT JOIN EstruturaTermos/.test(t)) {
      mockPedidos.push(i);
      const cargos = JSON.parse(i.cargos);
      return mockMandatos.filter((x) => cargos.includes(x.Cargo) && x.Inicio <= i.dia && x.Fim >= i.dia && (!x.EncerradoEm || x.EncerradoEm > i.dia) && (i.membro == null || x.MembroId === i.membro));
    }
    if (/AS via/.test(t)) return mockOrdenados.filter((m) => m.membroId === i.id).map(() => ({ via: "ORDENACAO", orgaoSigla: null, cargo: "Presbítero" }))
      .concat(mockAntigos.filter((m) => m.membroId === i.id).map((m) => ({ via: "LIDERANCA", orgaoSigla: "CONGREGACAO", cargo: m.cargoOuFuncao })));
    if (/CargoMinisterial IN \('PRESBITERO'/.test(t)) return mockOrdenados;
    if (/FROM Lideranca l/.test(t)) return mockAntigos;
    return [];
  };
  const pool = { request: () => { const i = {}; return { input(n, _t, v) { i[n] = v; return this; }, query: async (t) => ({ recordset: responder(t, i), rowsAffected: [1] }) }; } };
  return { getPool: async () => pool, sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const { getPool } = require("../db");
const universo = require("../universo");
const afmDb = require("../afmDb");

const DIA = "2027-03-10";
const posto = (MembroId, mais = {}) => ({ MembroId, Nome: `Posto ${MembroId}`, Cargo: "Dirigente", Congregacao: "Vila Exemplo", SituacaoMembro: "EM_COMUNHAO", DataAdmissao: "2020-01-01",
  Inicio: "2027-01-01", Fim: "2027-12-31", EncerradoEm: null, Aceito: "2027-01-05", ...mais });
const pessoa = (membroId, mais = {}) => ({ membroId, nome: `Posto ${membroId}`, congregacao: "Vila Exemplo", situacaoMembro: "EM_COMUNHAO", ...mais });
const reuniao = async (sigla, dia = DIA) => (await universo.universoDoOrgao(await getPool(), { orgaoId: 2, sigla }, { dia })).map((m) => m.membroId);

beforeEach(() => {
  mockMandatos = []; mockOrdenados = []; mockAntigos = []; mockPedidos.length = 0;
  jest.spyOn(afmDb, "idsComCredencialEmDia").mockImplementation(async (_p, ids) => new Set(ids.map(Number)));
  jest.spyOn(afmDb, "idsExcluidosCLI").mockResolvedValue(new Set());
});

describe.each(["CLI", "COLEGIO_DIRIGENTES"])("%s: o dirigente posto pela Estrutura", (sigla) => {
  test("sem o termo aceito, não conta", async () => {
    mockMandatos = [posto(61, { Aceito: null })];
    expect(await reuniao(sigla)).toEqual([]);
  });
  test("com o termo aceito e o cargo começado, conta", async () => {
    mockMandatos = [posto(61)];
    expect(await reuniao(sigla)).toEqual([61]);
  });
  test("com o termo aceito em dezembro e o cargo a partir de 01/01, só conta em 01/01", async () => {
    mockMandatos = [posto(61, { Aceito: "2026-12-20" })];
    expect(await reuniao(sigla, "2026-12-31")).toEqual([]);
    expect(await reuniao(sigla, "2027-01-01")).toEqual([61]);
  });
  test("a reunião relida usa o dia dela: o aceite de depois não conta, e quem saiu depois ainda conta", async () => {
    mockMandatos = [posto(61, { Aceito: "2027-03-11" }), posto(62, { EncerradoEm: "2027-03-11" }), posto(63, { EncerradoEm: DIA })];
    expect(await reuniao(sigla)).toEqual([62]);
    expect(await reuniao(sigla, "2027-03-11")).toEqual([61]);
  });
  test("menos de 90 dias de membro, sem comunhão ou em arrolamento: não conta", async () => {
    mockMandatos = [posto(61, { DataAdmissao: "2027-02-01" }), posto(62, { SituacaoMembro: "SEM_COMUNHAO" }), posto(63, { SituacaoMembro: "ARROLAMENTO" })];
    expect(await reuniao(sigla)).toEqual([]);
  });
  test("em Permissões e na Estrutura, ou em duas congregações: uma vez só", async () => {
    mockMandatos = [posto(61), posto(61, { Congregacao: "Vila Modelo" }), posto(62)];
    mockAntigos = [pessoa(61, { cargoOuFuncao: "Dirigente de Congregação" }), pessoa(64, { cargoOuFuncao: "Dirigente de Congregação" }), pessoa(64, { cargoOuFuncao: "Dirigente de Congregação", congregacao: "Vila Modelo" })];
    expect((await reuniao(sigla)).sort()).toEqual([61, 62, 64]);
  });
  test("em Permissões, sem o termo na Estrutura: continua contando", async () => {
    mockMandatos = [posto(61, { Aceito: null })];
    mockAntigos = [pessoa(61, { cargoOuFuncao: "Dirigente de Congregação" })];
    expect(await reuniao(sigla)).toEqual([61]);
  });
});

describe("a Câmara", () => {
  const camara = async () => universo.composicaoCLI(await getPool(), 2, DIA);
  test("o obreiro sem o termo conta pela ordenação; com o termo, uma vez só, ainda pela ordenação", async () => {
    mockOrdenados = [pessoa(71, { cargoMinisterial: "PRESBITERO" })];
    for (const Aceito of [null, "2027-01-05"]) {
      mockMandatos = [posto(71, { Aceito })];
      expect((await camara()).map((m) => [m.membroId, m.viaOrdenacao])).toEqual([[71, true]]);
    }
  });
  test("diz a congregação que a pessoa dirige e o nome do cargo, como quem vem de Permissões", async () => {
    mockMandatos = [posto(61)];
    expect(await camara()).toEqual([expect.objectContaining({ membroId: 61, nome: "Posto 61", congregacao: "Vila Exemplo", cargoOuFuncao: "Dirigente de Congregação", viaFuncao: true, viaOrdenacao: false, orgaoOrigemNome: null })]);
  });
  test("o vice, o secretário e o pastor de área não entram por aqui; no Colégio, o pastor de área entra com o termo", async () => {
    mockMandatos = [posto(61, { Cargo: "Vice-dirigente" }), posto(62, { Cargo: "Secretário" }), posto(63, { Cargo: "Pastor de área", Congregacao: "Área Exemplo" }), posto(64, { Cargo: "Pastor de área", Aceito: null })];
    expect(await camara()).toEqual([]);
    expect(await universo.composicaoColegioDirigentes(await getPool(), DIA)).toEqual([expect.objectContaining({ membroId: 63, congregacao: "Área Exemplo", cargoOuFuncao: "Pastor de Área" })]);
  });
  test("por onde a pessoa entra (as faltas e o Meu Painel): o dirigente com o termo, uma vez, no dia de hoje", async () => {
    const ano = new Date().getFullYear();
    const hoje = { Inicio: `${ano}-01-01`, Fim: `${ano}-12-31`, Aceito: `${ano}-01-01` };
    const caminhos = async (id) => afmDb.caminhosNaCLI(await getPool(), id);
    const DIRIGENTE = { via: "LIDERANCA", orgaoSigla: null, cargo: "Dirigente de Congregação" };
    mockMandatos = [posto(61, hoje), posto(62, { ...hoje, Aceito: null })];
    expect(await caminhos(61)).toEqual([DIRIGENTE]);
    expect(await caminhos(62)).toEqual([]);
    mockAntigos = [pessoa(61, { cargoOuFuncao: "Dirigente de Congregação" })];
    expect(await caminhos(61)).toEqual([DIRIGENTE]);
  });
});
