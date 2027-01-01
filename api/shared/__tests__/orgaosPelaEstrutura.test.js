// #227 — a Câmara (CLI), a Comissão de Finanças, a lista das cadeiras e o "Meus órgãos" enxergam quem foi posto na Diretoria e no Conselho Fiscal pela
// Estrutura. As funções e as rotas são as de verdade; o banco é simulado pelo texto da consulta (no SQL Server: tools/e2e-localdb/e2e-227-reunioes-pelos-cargos.js).
let mockCadeiras = [], mockPostos = [], mockOrdenados = [], mockOutrosCaminhos = [];
const mockOrgaos = [["DIRETORIA_EXECUTIVA", 3, "Diretoria Executiva"], ["CONSELHO_FISCAL", 4, "Conselho Fiscal"]].map(([Sigla, OrgaoId, Nome]) => ({ OrgaoId, Nome, Sigla }));
jest.mock("../db", () => {
  const responder = (t, i) => {
    if (/FROM EstruturaMandatos/.test(t)) return mockPostos.filter((x) => x.Inicio <= i.ate && x.Fim >= i.de);
    if (/AS via/.test(t)) return mockOutrosCaminhos;
    if (/FROM Assentos/.test(t)) return mockCadeiras;
    if (/FROM Orgaos/.test(t)) return mockOrgaos;
    if (/m\.MembroId IN \(/.test(t)) {
      const ids = /m\.MembroId IN \(([\d,]+)\)/.exec(t)[1].split(",").map(Number);
      return mockPostos.filter((x) => ids.includes(x.MembroId)).map((x) => ({ membroId: x.MembroId, nome: x.Nome, congregacao: "Vila Exemplo", situacaoMembro: "EM_COMUNHAO" }));
    }
    if (/CargoMinisterial IN \('PRESBITERO'/.test(t)) return mockOrdenados;
    if (/WHERE m\.MembroId = @mat/.test(t)) return [{ membroId: i.mat, nome: "Pessoa" }];
    return [];
  };
  const pool = { request: () => { const i = {}; return { input(n, _t, v) { i[n] = v; return this; }, query: async (t) => ({ recordset: responder(t, i), rowsAffected: [1] }) }; } };
  return { getPool: async () => pool, sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const { getPool } = require("../db");
const universo = require("../universo");
const afmDb = require("../afmDb");
const { hojeBrasilia } = require("../dataBrasilia");

const ANO = Number(hojeBrasilia().slice(0, 4));
const posto = (MembroId, Cargo, mais = {}) => ({ MembroId, Nome: `Posto ${MembroId}`, Situacao: "ATIVO", DataAdmissao: "2020-01-01", Cargo, Confirmado: 1, Inicio: `${ANO}-01-01`, Fim: `${ANO}-12-31`, ...mais });
const cadeira = (membroId, cargoOuFuncao, orgaoOrigemSigla) => ({ membroId, nome: `Cadeira ${membroId}`, situacaoMembro: "EM_COMUNHAO", cargoOuFuncao, orgaoOrigemSigla, origemSigla: orgaoOrigemSigla, orgaoOrigemNome: "Órgão" });
async function ver(rota, { permissoes = ["pessoas"], membroId = 1, query = {}, bindingData = {} } = {}) {
  const context = { bindingData, log: { error() {}, info() {}, warn() {} } };
  const token = auth.reassinarSessao({ membroId, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() } });
  await require(`../../${rota}/index.js`)(context, { method: "GET", query, headers: { "x-auth-token": token } });
  return context.res;
}

beforeEach(() => {
  mockCadeiras = []; mockPostos = []; mockOrdenados = []; mockOutrosCaminhos = [];
  jest.spyOn(afmDb, "idsComCredencialEmDia").mockImplementation(async (_p, ids) => new Set(ids.map(Number)));
  jest.spyOn(afmDb, "idsExcluidosCLI").mockResolvedValue(new Set());
});

describe("a Câmara de Liderança (Estatuto, Art. 15 §1º, II)", () => {
  const camara = async () => universo.composicaoCLI(await getPool(), 2);
  test("quem está na Diretoria ou é titular do Conselho pela Estrutura entra pela função, com o órgão de onde vem", async () => {
    mockPostos = [posto(51, "Presidente"), posto(52, "1º Titular do Conselho Fiscal")];
    expect(await camara()).toEqual([
      expect.objectContaining({ membroId: 51, nome: "Posto 51", congregacao: "Vila Exemplo", viaFuncao: true, viaOrdenacao: false, cargoOuFuncao: "PRESIDENTE", orgaoOrigemNome: "Diretoria Executiva", orgaoOrigemId: 3 }),
      expect.objectContaining({ membroId: 52, cargoOuFuncao: "TITULAR_1", orgaoOrigemNome: "Conselho Fiscal", orgaoOrigemId: 4 })]);
  });
  test("cada pessoa uma vez: a que também tem a cadeira em Órgãos e a que já entra pela ordenação", async () => {
    mockPostos = [posto(51, "Presidente"), posto(52, "Tesoureiro Geral")];
    mockCadeiras = [cadeira(52, "TESOUREIRO_1", "DIRETORIA_EXECUTIVA"), cadeira(53, "TITULAR_1", "CEI"), cadeira(53, "Relator", "CLI")];
    mockOrdenados = [{ membroId: 51, nome: "Posto 51", cargoMinisterial: "PASTOR", situacaoMembro: "EM_COMUNHAO" }];
    expect((await camara()).map((m) => [m.membroId, m.viaOrdenacao])).toEqual([[51, true], [52, false], [53, false]]);
  });
  test("o suplente do Conselho e o do CEI não entram; o suplente que também tem cadeira na Câmara, sim", async () => {
    mockPostos = [posto(54, "1º Suplente do Conselho Fiscal")];
    mockCadeiras = [cadeira(55, "SUPLENTE_2", "CONSELHO_FISCAL"), cadeira(56, "SUPLENTE_1", "CEI"), cadeira(57, "SUPLENTE_2", "CEI"), cadeira(57, "Relator", "CLI")];
    expect((await camara()).map((m) => m.membroId)).toEqual([57]);
  });
  test("quem espera a confirmação ou só começa no ano que vem ainda não entra", async () => {
    mockPostos = [posto(51, "Presidente", { Confirmado: 0 }), posto(52, "Tesoureiro Geral", { Inicio: `${ANO + 1}-01-01`, Fim: `${ANO + 1}-12-31` })];
    expect(await camara()).toEqual([]);
  });
  test("por onde a pessoa entra (as faltas e o Meu Painel): o cargo da Estrutura conta, uma vez; o de suplente, não", async () => {
    mockPostos = [posto(51, "Presidente"), posto(54, "1º Suplente do Conselho Fiscal")];
    const DA_DIRETORIA = { via: "ASSENTO", orgaoSigla: "DIRETORIA_EXECUTIVA", cargo: "PRESIDENTE" };
    const caminhos = async (id) => afmDb.caminhosNaCLI(await getPool(), id);
    expect(await caminhos(51)).toEqual([DA_DIRETORIA]);
    expect(await caminhos(54)).toEqual([]);
    expect(await caminhos(99)).toEqual([]);
    mockOutrosCaminhos = [DA_DIRETORIA, { via: "ASSENTO", orgaoSigla: "CEI", cargo: "SUPLENTE_1" }];
    expect(await caminhos(51)).toEqual([DA_DIRETORIA]);
  });
});

test("a Comissão de Finanças (Regimento, Art. 20): os titulares do Conselho e os dois tesoureiros, dos dois lugares, uma vez", async () => {
  mockPostos = [posto(51, "Presidente"), posto(52, "Tesoureiro Geral"), posto(53, "2º Titular do Conselho Fiscal"), posto(54, "1º Suplente do Conselho Fiscal")];
  mockCadeiras = [cadeira(53, "TITULAR_2", "CONSELHO_FISCAL"), cadeira(55, "TESOUREIRO_2", "DIRETORIA_EXECUTIVA"), cadeira(56, "SUPLENTE_2", "CONSELHO_FISCAL")];
  const cfo = await require("../comissoes").composicaoCFO(await getPool());
  expect(cfo.map((m) => [m.membroId, m.cargoOuFuncao, m.origemSigla])).toEqual([[53, "TITULAR_2", "CONSELHO_FISCAL"], [55, "TESOUREIRO_2", "DIRETORIA_EXECUTIVA"], [52, "TESOUREIRO_1", "DIRETORIA_EXECUTIVA"]]);
  expect(cfo[2].nome).toBe("Posto 52");
});

describe("a lista das cadeiras (Órgãos)", () => {
  test("mostra quem foi posto pela Estrutura, sem o número de cadeira que se encerra em Órgãos", async () => {
    mockPostos = [posto(51, "Presidente"), posto(52, "Tesoureiro Geral", { Inicio: `${ANO + 1}-01-01`, Fim: `${ANO + 1}-12-31` }), posto(53, "1º Titular do Conselho Fiscal", { Confirmado: 0 })];
    const r = await ver("GestaoAssentos");
    expect(r.status).toBe(200);
    expect(r.body.map((a) => [a.membroId, a.orgaoNome, a.cargoOuFuncao, a.dataInicio, a.dataTerminoPrevisao, a.situacaoEfetiva, a.assentoId, a.pelaEstrutura])).toEqual([
      [53, "Conselho Fiscal", "TITULAR_1", `${ANO}-01-01`, `${ANO}-12-31`, "ESPERA_CONFIRMACAO", null, true],
      [51, "Diretoria Executiva", "PRESIDENTE", `${ANO}-01-01`, `${ANO}-12-31`, "ATIVA", null, true],
      [52, "Diretoria Executiva", "TESOUREIRO_1", `${ANO + 1}-01-01`, `${ANO + 1}-12-31`, "A_COMECAR", null, true]]);
  });
  test("diz quem está com a ficha a completar, dos dois lugares (ainda não conta na reunião)", async () => {
    mockPostos = [posto(51, "Presidente", { SituacaoMembro: "ARROLAMENTO" }), posto(52, "Tesoureiro Geral")];
    mockCadeiras = [{ membroId: 53, cargoOuFuncao: "SECRETARIO_1", fichaACompletar: true }];
    expect((await ver("GestaoAssentos")).body.map((a) => [a.membroId, a.situacaoEfetiva, !!a.fichaACompletar])).toEqual(expect.arrayContaining([[53, "ATIVA", true], [51, "ATIVA", true], [52, "ATIVA", false]]));
  });
  test("os filtros do órgão e da pessoa valem também para eles", async () => {
    mockPostos = [posto(51, "Presidente"), posto(53, "1º Titular do Conselho Fiscal")];
    expect((await ver("GestaoAssentos", { query: { orgaoId: "4" } })).body.map((a) => a.membroId)).toEqual([53]);
    expect((await ver("GestaoAssentos", { query: { membroId: "51" } })).body.map((a) => a.membroId)).toEqual([51]);
    expect((await ver("GestaoAssentos", { query: { orgaoId: "9" } })).body).toEqual([]);
  });
});

test("Meus órgãos (Meu Painel): o cargo da Estrutura aparece uma vez, com a data de quem ainda vai começar", async () => {
  mockPostos = [posto(51, "Presidente", { Inicio: `${ANO + 1}-01-01`, Fim: `${ANO + 1}-12-31` }), posto(52, "Tesoureiro Geral")];
  const meus = async (id) => (await ver("MinhaFrequencia", { membroId: id, permissoes: [], bindingData: { matricula: String(id) } })).body.assentos;
  expect(await meus(51)).toEqual([expect.objectContaining({ orgao: "Diretoria Executiva", orgaoSigla: "DIRETORIA_EXECUTIVA", cargoOuFuncao: "PRESIDENTE", dataInicio: `${ANO + 1}-01-01`, aComecar: true })]);
  mockCadeiras = [{ orgao: "Diretoria Executiva", orgaoSigla: "DIRETORIA_EXECUTIVA", cargoOuFuncao: "TESOUREIRO_1", aComecar: false }];
  expect((await meus(52)).length).toBe(1);
});

describe("Meus órgãos de quem foi reeleito para outro cargo", () => {
  const meus = async () => (await ver("MinhaFrequencia", { membroId: 51, permissoes: [], bindingData: { matricula: "51" } })).body.assentos.map((a) => [a.cargoOuFuncao, a.aComecar]);
  const daDiretoria = (cargoOuFuncao, dataTerminoPrevisao) => ({ orgao: "Diretoria Executiva", orgaoSigla: "DIRETORIA_EXECUTIVA", cargoOuFuncao, dataTerminoPrevisao, aComecar: false });
  test("a cadeira de antes, já vencida, dá lugar ao cargo novo, também no mesmo cargo", async () => {
    mockPostos = [posto(51, "Presidente")];
    for (const cargo of ["VICE_PRESIDENTE_1", "PRESIDENTE"]) {
      mockCadeiras = [daDiretoria(cargo, `${ANO - 1}-12-31`)];
      expect(await meus()).toEqual([["PRESIDENTE", false]]);
    }
  });
  test("antes da virada, a cadeira de agora e o cargo que vai começar", async () => {
    mockPostos = [posto(51, "Presidente", { Inicio: `${ANO + 1}-01-01`, Fim: `${ANO + 1}-12-31` })];
    mockCadeiras = [daDiretoria("VICE_PRESIDENTE_1", `${ANO}-12-31`)];
    expect(await meus()).toEqual([["VICE_PRESIDENTE_1", false], ["PRESIDENTE", true]]);
  });
  test("a cadeira vencida sem cargo novo continua como está", async () => {
    mockCadeiras = [daDiretoria("VICE_PRESIDENTE_1", `${ANO - 1}-12-31`)];
    expect(await meus()).toEqual([["VICE_PRESIDENTE_1", false]]);
  });
});
