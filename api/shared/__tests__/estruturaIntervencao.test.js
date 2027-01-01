// #233 — o território de um Distrito sob intervenção não muda pela Estrutura (Trava 9-A; Regimento, Art. 126-P, II): a mesma trava que o catálogo antigo
// tinha, agora em "Mudar de área" (ao marcar e no dia, pela rotina), na "Área nova" e em "Reabrir" (#277). O banco é simulado; o de verdade está no roteiro e2e-75.
jest.mock("../db", () => {
  class Request {
    input() { return this; }
    query(q) { return global.__consulta(q); }
  }
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  return { getPool: jest.fn(), sql: { Request, Transaction, NVarChar: () => null, Decimal: () => null } };
});
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: jest.fn() }));
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));
jest.mock("../disciplina", () => ({ membrosSobDisciplina: jest.fn(async () => new Set()) }));

const { sql } = require("../db");
const { registrarAuditoriaNaTransacao } = require("../auditoria");
const auth = require("../auth");
const areas = require("../estruturaAreasDb");
const mudancas = require("../estruturaMudancasDb");
const { reabrir } = require("../estruturaReabrirDb");

const HOJE = "2027-03-10";
const VISAO = { membroId: 100, sid: "s1", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"] };
const pool = { request: () => new sql.Request() };
let presa, gravacoes;

beforeEach(() => {
  jest.clearAllMocks();
  presa = null;
  gravacoes = [];
  jest.spyOn(auth, "revogarTodasAsSessoes").mockResolvedValue(0);
  global.__consulta = async (q) => {
    const linhas = (...r) => ({ recordset: r, recordsets: [r] });
    if (/DistritoIntervencoes/.test(q)) return presa ? linhas({ Nome: presa }) : linhas();
    if (/^\s*(INSERT|UPDATE|DELETE|DECLARE|IF NOT EXISTS)/.test(q)) gravacoes.push(q);
    if (/Ativa = 0 AND ExcluidaEm IS NULL/.test(q)) return linhas({ CongregacaoId: 31, Nome: "Monte Belo", Numero: 31, AreaId: 5, FechadaEm: "2026-08-20", Slug: "monte-belo", Endereco: "Rua Antiga, 10", BairroId: 4 });
    if (/FROM Bairros WHERE BairroId = @b/.test(q)) return linhas({ BairroId: 4, Nome: "Liberdade", Cidade: "Parauapebas", UF: "PA", Lat: -6, Lng: -49 });
    if (/INSERT INTO EstruturaMudancas/.test(q)) return linhas({ MudancaId: 9 });
    if (/INSERT INTO Areas/.test(q)) return linhas({ AreaId: 13 });
    if (/^\s*(INSERT|UPDATE|DELETE|DECLARE|IF NOT EXISTS)/.test(q)) return linhas();
    if (/FROM EstruturaCargos/.test(q)) return linhas({ CargoId: 4 });
    if (/FROM MembroReferencia m/.test(q)) return linhas({ MembroId: 50, Nome: "Pastor Teste", Status: "ATIVO", SituacaoMembro: "EM_COMUNHAO", Sexo: "M", DataAdmissao: "2015-01-01" });
    if (/Em <= @hoje/.test(q)) return linhas({ MudancaId: 9, Tipo: "AREA", CongregacaoId: 30, AreaDeId: 5, AreaId: 2, Em: HOJE, PorMembroId: 100 });
    if (/SELECT MudancaId FROM EstruturaMudancas/.test(q)) return linhas({ MudancaId: 9 });
    if (/mu\.Em AS MudancaEm/.test(q)) return linhas({ CongregacaoId: 30, Nome: "Recanto", AreaId: 5, MudancaEm: null });
    if (/a\.Nome AS AreaNome FROM Congregacoes c/.test(q)) return linhas({ CongregacaoId: 30, Nome: "Recanto", Numero: 30, AreaId: 5, AreaNome: "Área 5" });
    if (/FROM Areas WHERE AreaId = @a/.test(q)) return linhas({ AreaId: 2, Nome: "Área 2" });
    return linhas();
  };
});
afterAll(() => { delete global.__consulta; });

const TRAVA = /Distrito sob intervenção não muda até o Pastor Presidente encerrar/;
const pedido = { areaId: 2, desde: HOJE, motivo: "Mais perto", senha: "x" };

describe("mudar de área", () => {
  test("a congregação que entra no Distrito sob intervenção ou sai dele: 409, e nada é gravado (nem a marcada para depois)", async () => {
    presa = "Recanto";
    for (const desde of [HOJE, "2027-04-01"]) {
      const r = await mudancas.marcarMudanca(pool, VISAO, 30, { ...pedido, desde }, HOJE);
      expect([r.erro && r.erro.status, TRAVA.test(r.erro && r.erro.body.mensagem)]).toEqual([409, true]);
    }
    expect(gravacoes).toEqual([]);
  });
  test("sem intervenção, muda como antes", async () => {
    const r = await mudancas.marcarMudanca(pool, VISAO, 30, pedido, HOJE);
    expect(r).toMatchObject({ status: 201, body: { sucesso: true, aplicada: true } });
    expect(gravacoes.some((q) => /UPDATE c SET AreaId = @area/.test(q))).toBe(true);
  });
  test("marcada antes da intervenção: no dia, a rotina não aplica, e o porquê fica guardado na trilha", async () => {
    presa = "Recanto";
    const r = await mudancas.aplicarMudancas(pool, HOJE);
    expect(r).toMatchObject({ areas: 0, naoAplicadas: 1, falhas: 0 });
    expect(gravacoes.some((q) => /UPDATE c SET AreaId = @area/.test(q))).toBe(false);
    expect(registrarAuditoriaNaTransacao.mock.calls[0][1]).toMatchObject({ acao: "MUDANCA_NAO_APLICADA", dadosDepois: { motivo: expect.stringMatching(TRAVA) } });
  });
});

describe("a área nova", () => {
  const nova = { nome: "Área 13", pastorMembroId: 50, congregacaoIds: [30], senha: "x" };
  test("não leva congregação de um Distrito sob intervenção: 409 com o nome dela, e nada é gravado", async () => {
    presa = "Recanto";
    const r = await areas.criarArea(pool, VISAO, nova, HOJE);
    expect([r.erro && r.erro.status, TRAVA.test(r.erro && r.erro.body.mensagem), /Recanto/.test(r.erro && r.erro.body.mensagem)]).toEqual([409, true, true]);
    expect(gravacoes).toEqual([]);
  });
});

describe("reabrir a congregação fechada (#277)", () => {
  const corpo = { areaId: 2, em: HOJE, endereco: "Rua das Palmeiras, 45", bairroId: 4, pontoId: null, motivo: "O ponto de culto cresceu", senha: "x" };
  test("em outra área, entrando no Distrito sob intervenção ou saindo dele: 409, e nada é gravado", async () => {
    presa = "Monte Belo";
    const r = await reabrir(pool, VISAO, 31, corpo, HOJE);
    expect([r.erro && r.erro.status, TRAVA.test(r.erro && r.erro.body.mensagem)]).toEqual([409, true]);
    expect(gravacoes).toEqual([]);
  });
  test("sem intervenção, reabre", async () => {
    expect(await reabrir(pool, VISAO, 31, corpo, HOJE)).toMatchObject({ status: 200, body: { sucesso: true, nome: "Monte Belo" } });
  });
});
