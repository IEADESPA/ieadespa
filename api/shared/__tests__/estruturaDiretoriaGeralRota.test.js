// #242 — quem põe a diretoria da Geral e o Conselho Fiscal, provado PELA ROTA (api/Estrutura): só quem tem, na Geral, a permissão de dar acesso
// ("permissoes") além da Estrutura. Quem só tem "estrutura" recebe 403 e nada é gravado: senão ele se tornaria capaz de dar o acesso da Geral a quem
// quisesse. O banco é simulado pelo TEXTO da consulta; o caminho no banco de verdade: tools/e2e-localdb/e2e-226-diretoria-geral.js.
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

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const handler = require("../../Estrutura/index.js");

const HOJE = hojeBrasilia();
const FIM = `${HOJE.slice(0, 4)}-12-31`;
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const gravou = () => mockConsultas.filter((c) => /INSERT INTO EstruturaMandatos/.test(c.sql));
const derrubadas = () => mockConsultas.filter((c) => /UPDATE SessoesAtivas SET Encerrada = 1/.test(c.sql)).map((c) => c.inputs.membroId);
const token = (permissoes, extra) => auth.reassinarSessao({ membroId: 5, nome: "Secretária Exemplo", via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL",
  escopoCongregacoes: "TODAS", permissoes, termosPendentes: [], ...extra });
async function chamar({ metodo = "GET", acao, token: t, corpo, query = {} }) {
  const context = { bindingData: { acao }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: { "x-auth-token": t } });
  return context.res;
}
const CARGOS = { 9: "Presidente", 21: "2º Tesoureiro Geral", 40: "1º Titular do Conselho Fiscal" };
const posse = (extra) => ({ cargoId: 9, posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: 31, inicio: HOJE, fim: FIM, ...extra });
const SO_COM_PERMISSOES = "Os cargos da Geral dão o acesso da Geral: só põe quem tem, na Geral, a Estrutura e as Permissões.";

beforeEach(() => {
  mockRegras = []; mockConsultas = [];
  quando(/FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1/, (i) => (CARGOS[i.id] ? [{ CargoId: i.id, Nome: CARGOS[i.id], Nivel: "GERAL", Posicoes: 1 }] : []));
  quando(/FROM MembroReferencia m JOIN Congregacoes c/, (i) => [{ MembroId: Number(i.m) || 31, Nome: "Pessoa Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO",
    Status: "ATIVO", Sexo: "M", DataAdmissao: "2020-01-10", CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1 }]);
  quando(/INSERT INTO EstruturaMandatos/, [{ MandatoId: 77 }]);
  quando(/sp_getapplock/, [{ resultado: 0 }]);
});

describe("pôr um cargo da Geral: a Estrutura sozinha não basta", () => {
  test.each(Object.keys(CARGOS).map(Number))("o cargo %i: quem só tem \"estrutura\" na Geral recebe 403, na posse e na busca de \"Quem\", e nada é gravado", async (cargoId) => {
    const t = token(["estrutura", "pessoas"]);
    const p = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse({ cargoId }) });
    expect([p.status, p.body.mensagem]).toEqual([403, SO_COM_PERMISSOES]);
    const q = await chamar({ acao: "candidatos", token: t, query: { cargoId: String(cargoId), lugarTipo: "GLOBAL", busca: "Exemplo" } });
    expect([q.status, q.body.mensagem]).toEqual([403, SO_COM_PERMISSOES]);
    expect(gravou()).toHaveLength(0);
    expect(mockConsultas.some((c) => /FROM MembroReferencia/.test(c.sql))).toBe(false);
  });
  test("quem tem as duas na Geral põe", async () => {
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse() });
    expect(r.status).toBe(201);
    expect(gravou()).toHaveLength(1);
    // o acesso muda na hora: as sessões abertas da pessoa caem
    expect(derrubadas()).toEqual([31]);
  });
  test("o cargo que começa depois não derruba ninguém agora", async () => {
    const ano = Number(HOJE.slice(0, 4)) + 1;
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse({ inicio: `${ano}-01-01`, fim: `${ano}-12-31` }) });
    expect(r.status).toBe(201);
    expect(derrubadas()).toEqual([]);
  });
  test("as duas em concessões separadas não somam: \"estrutura\" da Geral com \"permissoes\" de uma congregação é 403", async () => {
    const separadas = token(["estrutura", "permissoes"], { concessoes: [
      { origem: "PROPRIA", permissoes: ["estrutura"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null },
      { origem: "CARGO", permissoes: ["permissoes"], nivel: "CONGREGACAO", escopoCongregacoes: ["Monte Sião"], escopoExtensaoNome: null, departamentoId: null }] });
    expect((await chamar({ metodo: "POST", acao: "mandatos", token: separadas, corpo: posse() })).status).toBe(403);
    expect(gravou()).toHaveLength(0);
  });
  test("a cadeira: quem está no Conselho Fiscal em Órgãos não vira Presidente (409), e com a trava ocupada pede para tentar de novo; nada é gravado", async () => {
    quando(/FROM Assentos a JOIN Orgaos/, [{ membroId: 31, nome: "Pessoa Exemplo", sigla: "CONSELHO_FISCAL", cargo: "TITULAR_1" }]);
    const t = token(["estrutura", "permissoes"]);
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse() });
    expect([r.status, r.body.mensagem]).toEqual([409, "Pessoa Exemplo já está no Conselho Fiscal: ninguém acumula a Diretoria, o Conselho Fiscal e o Conselho de Ética e Integridade."]);
    mockRegras = mockRegras.filter(([re]) => !/getapplock/.test(re.source));
    quando(/sp_getapplock/, [{ resultado: -1 }]);
    const ocupada = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse() });
    expect([ocupada.status, ocupada.body.mensagem]).toEqual([409, expect.stringMatching(/Tente de novo/)]);
    expect(gravou()).toHaveLength(0);
  });
  test("só membro ativo no rol: o afastado e o inativo ficariam com a cadeira sem o acesso (409)", async () => {
    for (const Status of ["AFASTADO", "INATIVO"]) {
      mockRegras.unshift([/FROM MembroReferencia m JOIN Congregacoes c/, [{ MembroId: 31, Nome: "Pessoa Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO", Status, Sexo: "M",
        DataAdmissao: "2020-01-10", CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1 }]]);
      const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse() });
      expect([r.status, r.body.mensagem]).toEqual([409, "Só quem está ativo no rol pode tomar posse de um cargo da Geral."]);
    }
    expect(gravou()).toHaveLength(0);
  });
  test("ninguém põe a si mesmo, nem com as duas", async () => {
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse({ membroId: 5 }) });
    expect(r.status).toBe(403);
    expect(r.body.mensagem).toMatch(/Ninguém põe a si mesmo/);
    expect(gravou()).toHaveLength(0);
  });
});
