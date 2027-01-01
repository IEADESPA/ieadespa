// M-1 do portão de 15/12/2026: salvarPerfil não faz consulta dentro de laço (regra 1 do api/CLAUDE.md). As sessões de quem está no cargo caem numa
// consulta só (auth.revogarSessoesDosMembros, com a lista lida numa consulta), e os módulos do perfil se gravam num INSERT só. O banco é simulado pelo
// texto da consulta.
const mockConsultas = [];
let mockRegras = [];
function mockResponder(texto) {
  mockConsultas.push(texto);
  const r = mockRegras.find(([re]) => re.test(texto));
  return { recordset: r ? r[1] : [] };
}
jest.mock("../db", () => {
  class Request {
    input() { return this; }
    async query(texto) { return mockResponder(texto); }
  }
  class Transaction {
    async begin() {}
    async commit() {}
    async rollback() {}
  }
  const tipo = () => "tipo";
  return { sql: { Request, Transaction, Int: "Int", Date: "Date", NVarChar: tipo, MAX: "MAX" }, getPool: jest.fn() };
});
jest.mock("../auth", () => ({ concessoesDaVisao: (v) => [v], revogarSessoesDoMembro: jest.fn(async () => 1), revogarSessoesDosMembros: jest.fn(async () => 3) }));
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));

const auth = require("../auth");
const { salvarPerfil, perfis, quemTem } = require("../estruturaPerfisDb");
const { modulosDoPapel } = require("../cargosDaGeral");

const pool = { request: () => ({ input() { return this; }, async query(texto) { return mockResponder(texto); } }) };
const visao = { membroId: 997001 };

beforeEach(() => {
  mockConsultas.length = 0;
  jest.clearAllMocks();
  mockRegras = [
    [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 7, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2 }]],
    [/SELECT Modulo FROM EstruturaPerfis/, [{ Modulo: "membros" }]],
    [/SELECT DISTINCT m\.MembroId FROM EstruturaMandatos/, [{ MembroId: 997011 }, { MembroId: 997012 }, { MembroId: 997013 }]],
    [/COUNT\(DISTINCT m\.MembroId\)/, [{ n: 3 }]]
  ];
});

describe("salvarPerfil sem consulta em laço (M-1)", () => {
  test("as sessões de quem está no cargo caem numa consulta só, sem uma consulta por pessoa", async () => {
    const r = await salvarPerfil(pool, visao, 7, ["membros", "financeiro"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: true, sessoesEncerradas: 3 });
    expect(auth.revogarSessoesDoMembro).not.toHaveBeenCalled();
    expect(auth.revogarSessoesDosMembros).toHaveBeenCalledTimes(1);
    expect(auth.revogarSessoesDosMembros.mock.calls[0][2]).toEqual([997011, 997012, 997013]);
    expect(mockConsultas.filter((c) => /SELECT DISTINCT m\.MembroId FROM EstruturaMandatos/.test(c))).toHaveLength(1);
  });

  test("os módulos do perfil se gravam num INSERT só", async () => {
    await salvarPerfil(pool, visao, 7, ["membros", "financeiro", "estrutura"], "2026-12-16");
    expect(mockConsultas.filter((c) => /INSERT INTO EstruturaPerfis/.test(c))).toHaveLength(1);
  });

  // #242: o acesso do cargo da Geral é o do papel (Permissões > Papéis, com "permissoes"); aqui basta "estrutura", então aqui ele não muda
  test("o cargo da Geral não muda por aqui: 409, dizendo onde se muda, e nada se grava", async () => {
    mockRegras[0] = [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 9, Nome: "Tesoureiro Geral", Nivel: "GERAL", Posicoes: 1 }]];
    const r = await salvarPerfil(pool, visao, 9, ["membros", "financeiro"], "2026-12-16");
    expect(r.erro).toEqual({ status: 409, body: { sucesso: false,
      mensagem: "O acesso de Tesoureiro Geral vem do papel “Tesoureiro”, em Permissões, Papéis: lá só muda quem dá os acessos." } });
    expect(mockConsultas.some((c) => /(INSERT INTO|DELETE FROM) EstruturaPerfis/.test(c))).toBe(false);
    expect(auth.revogarSessoesDosMembros).not.toHaveBeenCalled();
  });

  // o cargo sem papel não existe hoje: ele prova que a recusa é a do nível, e não a de ter um papel (o m-1 do portão de 28/12)
  test.each(["Tesoureiro Geral", "Cargo da Geral sem papel"])("as despesas (#137) não entram em cargo nenhum da Geral, com papel ou sem (%s): 409, nada se grava e nenhuma sessão cai", async (nome) => {
    mockRegras[0] = [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 9, Nome: nome, Nivel: "GERAL", Posicoes: 1 }]];
    for (const m of ["despesas", "despesas_ver"]) {
      const r = await salvarPerfil(pool, visao, 9, ["financeiro", m], "2026-12-16");
      expect(r.erro && r.erro.status).toBe(409);
    }
    expect(mockConsultas.some((c) => /DELETE FROM EstruturaPerfis|INSERT INTO EstruturaPerfis/.test(c))).toBe(false);
    expect(auth.revogarSessoesDosMembros).not.toHaveBeenCalled();
  });

  test("as despesas no cargo da congregação: gravam com os outros módulos", async () => {
    const r = await salvarPerfil(pool, visao, 7, ["financeiro", "despesas"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: true, cargo: { modulos: ["financeiro", "despesas"] } });
  });

  test("só os totais do Financeiro (#330) entram no cargo da área; no da congregação: 400, nada se grava e nenhuma sessão cai", async () => {
    const daCongregacao = await salvarPerfil(pool, visao, 7, ["membros", "fin_totais"], "2026-12-16");
    expect(daCongregacao.erro && daCongregacao.erro.status).toBe(400);
    expect(mockConsultas.some((c) => /DELETE FROM EstruturaPerfis|INSERT INTO EstruturaPerfis/.test(c))).toBe(false);
    expect(auth.revogarSessoesDosMembros).not.toHaveBeenCalled();
    mockRegras[0] = [/FROM EstruturaCargos WITH \(UPDLOCK, HOLDLOCK\)/, [{ CargoId: 5, Nome: "Pastor de área", Nivel: "AREA", Posicoes: 1 }]];
    const daArea = await salvarPerfil(pool, visao, 5, ["membros", "fin_totais"], "2026-12-16");
    expect(daArea.body).toMatchObject({ sucesso: true, mudou: true, cargo: { modulos: ["membros", "fin_totais"] } });
  });

  test("sem mudança no perfil, nada se grava e nenhuma sessão cai", async () => {
    const r = await salvarPerfil(pool, visao, 7, ["membros"], "2026-12-16");
    expect(r.body).toMatchObject({ sucesso: true, mudou: false, sessoesEncerradas: 0 });
    expect(mockConsultas.some((c) => /INSERT INTO EstruturaPerfis/.test(c))).toBe(false);
    expect(auth.revogarSessoesDosMembros).not.toHaveBeenCalled();
  });
});

describe("os cargos da Geral na tela dos perfis (#242): o que a tela mostra é o do papel, de verdade", () => {
  const geral = (CargoId, Nome, Ordem) => ({ CargoId, Nome, Nivel: "GERAL", Posicoes: 1, Ordem });
  beforeEach(() => {
    mockRegras = [
      [/FROM EstruturaCargos WHERE Ativo = 1/, [geral(9, "2º Tesoureiro Geral", 31), geral(8, "Secretário Geral", 20), geral(7, "1º Vice-Presidente", 11), geral(10, "1º Titular do Conselho Fiscal", 40),
        { CargoId: 4, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2, Ordem: 40 }]],
      [/SELECT CargoId, Modulo FROM EstruturaPerfis/, [{ CargoId: 9, Modulo: "membros" }, { CargoId: 4, Modulo: "financeiro" }]],
      [/FROM Papeis/, [{ Nome: "Tesoureiro", Permissoes: "financeiro" }, { Nome: "Secretário Geral", Permissoes: "pessoas, permissoes,estrutura,financeiro_ver" },
        { Nome: "Vice-Presidente", Permissoes: null }, { Nome: "Conselho Fiscal", Permissoes: "conselho_fiscal" }]],
      [/COUNT\(DISTINCT m\.MembroId\) AS Pessoas/, []]
    ];
  });
  test("os módulos vêm do papel de cada cargo, e não da tabela dos perfis; o da congregação continua o da tabela", async () => {
    const { grupos } = await perfis(pool, "2027-01-04");
    expect(grupos[2].cargos.map((c) => [c.nome, c.papel, c.modulos, c.soVe])).toEqual([
      ["1º Vice-Presidente", "Vice-Presidente", [], []],
      ["Secretário Geral", "Secretário Geral", ["membros", "estrutura"], ["financeiro"]],
      ["2º Tesoureiro Geral", "Tesoureiro", ["financeiro"], []],
      ["1º Titular do Conselho Fiscal", "Conselho Fiscal", [], ["financeiro"]]]);
    expect(grupos[0].cargos.map((c) => [c.nome, c.papel, c.modulos, c.soVe])).toEqual([["Tesoureiro", null, ["financeiro"], []]]);
  });
  const VE = { membroId: 5, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] };
  test("quem tem o cargo da Geral: o acesso vale; o do papel sem permissão tem só a cadeira (null)", async () => {
    mockRegras.push([/FROM EstruturaMandatos m\s+JOIN MembroReferencia/, [{ MandatoId: 1, Posicao: 1, EscopoTipo: "GLOBAL", Nome: "Pessoa Exemplo", AceitoEm: null }]]);
    const valendo = async (cargo) => { mockRegras[0][1] = [cargo]; return (await quemTem(pool, VE, cargo.CargoId, "2027-01-04")).pessoas[0].valendo; };
    expect(await valendo(geral(9, "2º Tesoureiro Geral", 31))).toBe(true);
    expect(await valendo(geral(7, "1º Vice-Presidente", 11))).toBeNull();
  });
  test("o cargo da Geral que espera a confirmação aparece esperando, e não valendo", async () => {
    mockRegras[0][1] = [geral(9, "2º Tesoureiro Geral", 31)];
    mockRegras.push([/FROM EstruturaMandatos m\s+JOIN MembroReferencia/, [1, 2].map((MandatoId) => ({ MandatoId, Posicao: 1, EscopoTipo: "GLOBAL", Nome: "Pessoa Exemplo", AceitoEm: null }))], [/AS EsperaConfirmacao/, [{ EsperaConfirmacao: 2 }]]);
    const { pessoas } = await quemTem(pool, VE, 9, "2027-01-04");
    expect(pessoas.map((x) => [x.valendo, x.espera])).toEqual([[true, undefined], [false, true]]);
  });
  test("#271: quem ainda não começou vem com o dia; o \"Tirar ›\" é de quem pode pôr o cargo, nunca no próprio", async () => {
    mockRegras[0][1] = [geral(9, "2º Tesoureiro Geral", 31)];
    mockRegras.push([/FROM EstruturaMandatos m\s+JOIN MembroReferencia/, [[1, 31, "2027-01-01"], [2, 5, "2027-01-01"], [3, 32, "2027-03-01"]]
      .map(([MandatoId, MembroId, Inicio]) => ({ MandatoId, MembroId, Inicio, Posicao: 1, EscopoTipo: "GLOBAL", Nome: "Pessoa Exemplo", AceitoEm: null }))]);
    const ve = async (visao) => (await quemTem(pool, visao, 9, "2027-01-04")).pessoas.map((x) => [x.comeca, x.podeTirar]);
    expect(await ve(VE)).toEqual([[undefined, true], [undefined, undefined], ["2027-03-01", true]]);
    expect(await ve({ ...VE, permissoes: ["estrutura"] })).toEqual([[undefined, undefined], [undefined, undefined], ["2027-03-01", undefined]]);
  });
  // #325 (o ensaio de 30/12): a rota já aceita o nome do ano que vem no cargo ocupado até 31/12; faltava a tela oferecer
  test("em dezembro, o cargo da Geral que acaba em 31/12 oferece pôr o do ano que vem; com alguém já posto, sem poder pôr ou fora de dezembro, não", async () => {
    mockRegras[0][1] = [geral(9, "2º Tesoureiro Geral", 31)];
    const gente = (...l) => { mockRegras[4] = [/FROM EstruturaMandatos m\s+JOIN MembroReferencia/, l.map(([MandatoId, Inicio, Fim]) => (
      { MandatoId, MembroId: 30 + MandatoId, Inicio, Fim, Posicao: 1, EscopoTipo: "GLOBAL", Nome: "Pessoa Exemplo", AceitoEm: null }))]; };
    const ve = async (visao, hoje) => (await quemTem(pool, visao, 9, hoje)).pessoas.map((x) => x.porONovo);
    const ATE = [1, "2026-02-01", "2026-12-31"];
    gente(ATE);
    expect(await ve(VE, "2026-12-30")).toEqual([{ cargoId: 9, posicao: 1, lugarTipo: "GLOBAL", lugarId: null, rotulo: "2º Tesoureiro Geral", lugarNome: "a Geral", vagoDesde: null, inicio: "2027-01-01" }]);
    expect(await ve({ ...VE, permissoes: ["estrutura"] }, "2026-12-30")).toEqual([undefined]);
    expect(await ve(VE, "2026-11-30")).toEqual([undefined]);
    gente(ATE, [2, "2027-01-01", "2027-12-31"]);
    expect(await ve(VE, "2026-12-30")).toEqual([undefined, undefined]);
  });
  test("modulosDoPapel: o de agir ganha do só ver", () => {
    expect(modulosDoPapel(["financeiro", "financeiro_ver", "pessoas_ver", "relatorios"])).toEqual({ modulos: ["financeiro"], soVe: ["membros"] });
    expect(modulosDoPapel([])).toEqual({ modulos: [], soVe: [] });
  });
});
