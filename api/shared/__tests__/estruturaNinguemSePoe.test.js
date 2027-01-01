// NINGUÉM SE PÕE NUM CARGO (o portão da Estrutura de 15/12/2026, B-3 e I-1; decisão dele): fica a regra da r36 (quem tem a Estrutura naquele nível põe a
// diretoria e os cargos), mas ninguém põe a SI MESMO em cargo nenhum: no "Dar a posse", no "O 2º passa a 1º", no acesso sem cargo e na virada do ano. Sem
// isso, o secretário da área (membros e estrutura, sem o Financeiro) se punha de 1º tesoureiro de Monte Sião (sem dirigente) e ganhava o Financeiro
// sozinho (o R3 do portão). E a frase da recusa diz a regra da r36. O banco é simulado pelo TEXTO da consulta.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v, v], rowsAffected: [0] }; }
    return { recordset: [], recordsets: [[], []], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const { getPool } = require("../db");
const estruturaDb = require("../estruturaDb");
const vagoDb = require("../estruturaVagoDb");
const semCargoDb = require("../estruturaSemCargoDb");
const viradaDb = require("../estruturaViradaDb");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const gravou = () => mockConsultas.filter((c) => /INSERT INTO EstruturaMandatos|UPDATE EstruturaMandatos/.test(c.sql));
beforeEach(() => { mockRegras = []; mockConsultas = []; });

const HOJE = "2026-12-08";
const SE_POE = "Ninguém põe a si mesmo num cargo. Peça a outra pessoa que tenha a Estrutura.";
// o secretário da área 2 (membroId 30): membros e estrutura na área, sem o Financeiro
const SECRETARIO_DA_AREA = { membroId: 30, nome: "Secretário da Área", nivel: "AREA", escopoCongregacoes: ["Monte Sião"], _daVisao: [{ nivel: "AREA", escopoCongregacoes: ["Monte Sião"] }] };
const GERAL = { membroId: 5, nome: "Secretária Geral", nivel: "GLOBAL", escopoCongregacoes: "TODAS", _daVisao: [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] }] };
const CARGOS = {
  4: { CargoId: 4, Nome: "Dirigente", Nivel: "CONGREGACAO", Posicoes: 1 }, 6: { CargoId: 6, Nome: "Pastor de área", Nivel: "AREA", Posicoes: 1 },
  7: { CargoId: 7, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2 }, 8: { CargoId: 8, Nome: "Secretário", Nivel: "AREA", Posicoes: 2 },
  9: { CargoId: 9, Nome: "Presidente", Nivel: "GERAL", Posicoes: 1 }
};
const pessoa = (id) => ({ MembroId: id, Nome: id === 30 ? "Secretário da Área" : "Joana Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO",
  Status: "ATIVO", Sexo: id === 30 ? "M" : "F", DataAdmissao: "2020-01-10", CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1 });
function bancoDaPosse() {
  quando(/FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1/, (i) => (CARGOS[i.id] ? [CARGOS[i.id]] : []));
  quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Congregação de Teste" }]);   // aberta (#370)
  quando(/FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1/, [{ CongregacaoId: 2, Nome: "Monte Sião" }]);
  quando(/FROM Areas WHERE AreaId = @id AND Ativa = 1/, [{ AreaId: 3, Nome: "Área 2" }]);
  quando(/FROM Congregacoes WHERE AreaId = @id AND Ativa = 1/, [{ CongregacaoId: 2, Nome: "Monte Sião", Numero: 12 }]);
  // Monte Sião sem dirigente hoje (a pergunta 14: o pastor de área também põe a diretoria)
  quando(/SELECT TOP 1 1 AS Tem FROM EstruturaMandatos/, []);
  quando(/FROM MembroReferencia m JOIN Congregacoes c/, (i) => [pessoa(Number(i.m))]);
  quando(/SELECT CongregacaoId FROM MembroReferencia WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2 }]);
  quando(/INSERT INTO EstruturaMandatos/, [{ MandatoId: 77 }]);
  quando(/INSERT INTO EstruturaTermos/, [{ TermoId: 9 }]);
}
const posse = (extra) => ({ cargoId: 7, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 2, membroId: 31, inicio: HOJE, fim: "2026-12-31", ...extra });

describe("o \"Dar a posse\": ninguém põe a si mesmo", () => {
  test("o R3 do portão: o secretário da área põe a si mesmo de 1º tesoureiro de Monte Sião (sem dirigente): 403, nada gravado", async () => {
    bancoDaPosse();
    const r = await estruturaDb.porNoCargo(await getPool(), SECRETARIO_DA_AREA, posse({ membroId: 30 }), HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: SE_POE } });
    expect(gravou()).toHaveLength(0);
  });
  test("a mesma posse para outra pessoa continua valendo (a regra da r36: quem tem a Estrutura na área põe a diretoria sem dirigente)", async () => {
    bancoDaPosse();
    const r = await estruturaDb.porNoCargo(await getPool(), SECRETARIO_DA_AREA, posse(), HOJE);
    expect(r.status).toBe(201);
  });
  test("a pessoa transferida no mesmo instante (28/12/2026): a posse confere a congregação de novo, com a ficha travada, e recusa sem gravar", async () => {
    quando(/SELECT CongregacaoId FROM MembroReferencia WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 9 }]);
    bancoDaPosse();
    const r = await estruturaDb.porNoCargo(await getPool(), SECRETARIO_DA_AREA, posse(), HOJE);
    expect(r.erro.status).toBe(409);
    expect(r.erro.body.mensagem).toMatch(/mudou agora há pouco/);
    expect(gravou()).toHaveLength(0);
  });
  test("nem a Geral põe a si mesma (o pastor de área, o dirigente, um cargo da Geral)", async () => {
    for (const p of [posse({ cargoId: 6, lugarTipo: "AREA", lugarId: 3, membroId: 5 }), posse({ cargoId: 4, membroId: 5 }), posse({ cargoId: 9, lugarTipo: "GLOBAL", lugarId: null, membroId: 5 })]) {
      mockRegras = []; mockConsultas = [];
      bancoDaPosse();
      quando(/FROM MembroReferencia m JOIN Congregacoes c/, (i) => [pessoa(Number(i.m))]);
      const r = await estruturaDb.porNoCargo(await getPool(), GERAL, p, HOJE);
      expect([p.cargoId, r.erro && r.erro.status, r.erro && r.erro.body.mensagem]).toEqual([p.cargoId, 403, SE_POE]);
      expect(gravou()).toHaveLength(0);
    }
  });
  test("fora do alcance continua o 404 de quem não existe (a recusa de si mesmo não vem antes)", async () => {
    bancoDaPosse();
    mockRegras.unshift([/FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1/, [{ CongregacaoId: 2, Nome: "Outra" }]]);
    const r = await estruturaDb.porNoCargo(await getPool(), SECRETARIO_DA_AREA, posse({ membroId: 30 }), HOJE);
    expect(r.erro.status).toBe(404);
  });
});

describe("a frase de quem põe diz a regra da r36 (quem tem a Estrutura naquele nível)", () => {
  const SEM = { membroId: 40, nivel: "GLOBAL", escopoCongregacoes: "TODAS", _daVisao: [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Outra"] }] };
  test.each([
    [posse({ cargoId: 4 }), "Quem põe o dirigente é quem tem a Estrutura na área da congregação ou na Geral."],
    [posse(), "A diretoria da congregação, quem põe é quem tem a Estrutura nela ou na Geral; sem dirigente, também quem a tem na área."],
    [posse({ cargoId: 6, lugarTipo: "AREA", lugarId: 3 }), "Quem põe o pastor de área é quem tem a Estrutura na Geral."],
    [posse({ cargoId: 8, lugarTipo: "AREA", lugarId: 3 }), "A diretoria da área, quem põe é quem tem a Estrutura na área inteira ou na Geral."],
    [posse({ cargoId: 9, lugarTipo: "GLOBAL", lugarId: null }), "Os cargos da Geral dão o acesso da Geral: só põe quem tem, na Geral, a Estrutura e as Permissões."]
  ])("%#", async (p, frase) => {
    bancoDaPosse();
    const r = await estruturaDb.porNoCargo(await getPool(), SEM, p, HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: frase } });
  });
});

describe("\"O 2º passa a 1º\": ninguém sobe a si mesmo", () => {
  function bancoDoSubir(membroId) {
    bancoDaPosse();
    quando(/FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId JOIN MembroReferencia p/, [{ MandatoId: 50, CargoId: 7, Posicao: 2,
      EscopoTipo: "CONGREGACAO", EscopoId: 2, MembroId: membroId, Inicio: "2026-01-05", Fim: "2026-12-31", EncerradoEm: null, Ano: 2026, PerfilCargoId: null,
      Cargo: "Tesoureiro", Posicoes: 2, Ativo: 1, TermoModelo: null, Nome: "Secretário da Área", CargoMinisterial: null, Sexo: "M", DataAdmissao: "2020-01-10",
      SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO" }]);
  }
  test("o 2º tesoureiro, que tem a Estrutura na área, não se passa a 1º: 403, nada gravado; a tela do subir diz o mesmo", async () => {
    bancoDoSubir(30);
    const r = await vagoDb.subir(await getPool(), SECRETARIO_DA_AREA, 50, HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: SE_POE } });
    expect(gravou()).toHaveLength(0);
    const tela = await vagoDb.telaDoSubir(await getPool(), SECRETARIO_DA_AREA, 50, HOJE);
    expect(tela.erro && tela.erro.status).toBe(403);
  });
  test("o 2º de outra pessoa sobe (passa da recusa de si mesmo)", async () => {
    bancoDoSubir(31);
    const p = await vagoDb.prepararSubir(await getPool(), SECRETARIO_DA_AREA, 50, HOJE);
    expect(p.erro).toBeUndefined();
  });
});

describe("o acesso sem cargo: a Geral não dá a si mesma", () => {
  function bancoDoSemCargo() {
    quando(/FROM EstruturaCargos c WHERE c.CargoId = @id AND c.Ativo = 1/, [{ CargoId: 7, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2, Modulos: 1 }]);
    quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Congregação de Teste" }]);   // aberta (#370)
  quando(/FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1/, [{ Id: 2, Nome: "Monte Sião" }]);
    quando(/FROM MembroReferencia m WHERE m.MembroId = @m/, (i) => [{ ...pessoa(Number(i.m)) }]);
  }
  const pedido = (membroId) => ({ membroId, perfilCargoId: 7, lugarTipo: "CONGREGACAO", lugarId: 2, fim: "2026-12-31", motivo: "Ajuda na tesouraria" });
  test("a Geral dá o acesso a si mesma: 403, nada gravado", async () => {
    bancoDoSemCargo();
    const r = await semCargoDb.dar(await getPool(), GERAL, pedido(5), HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: SE_POE } });
    expect(gravou()).toHaveLength(0);
  });
});

describe("a virada do ano: a Geral não manda o próprio termo", () => {
  test("o nome de quem manda está na lista: 403, nada gravado", async () => {
    quando(/SELECT CargoId, Nome, Nivel FROM EstruturaCargos WHERE Ativo = 1/, [{ CargoId: 4, Nome: "Dirigente", Nivel: "CONGREGACAO" }, { CargoId: 6, Nome: "Pastor de área", Nivel: "AREA" }]);
    quando(/SELECT em.MandatoId, em.CargoId, em.EscopoTipo, em.EscopoId, em.MembroId, em.NaoContinua/, [
      { MandatoId: 60, CargoId: 4, EscopoTipo: "CONGREGACAO", EscopoId: 2, MembroId: 31, NaoContinua: false, SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO" },
      { MandatoId: 61, CargoId: 6, EscopoTipo: "AREA", EscopoId: 3, MembroId: 5, NaoContinua: false, SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO" }]);
    const r = await viradaDb.mandar(await getPool(), GERAL, { ano: 2027, mandatos: [60, 61] }, HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: "Ninguém põe a si mesmo num cargo, e o seu nome está na lista. Peça a outra pessoa da Geral que mande os termos." } });
    expect(gravou()).toHaveLength(0);
  });
});
