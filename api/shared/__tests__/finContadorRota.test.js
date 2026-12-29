// A rota de "Para o contador" (issue #129): desde a observação dele na r38 (18/12/2026, #137), só a Tesouraria Geral vê; a área e a congregação, que
// viam "o que falta" delas no ano, recebem 403 em tudo, sem nada ir ao banco. O banco é simulado (as consultas, no e2e-219 do LocalDB).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({})), sql: {} }));
jest.mock("../finContadorDb", () => Object.fromEntries(["daGeral", "resumo", "pacote", "mandar", "cadastrarEscritorio", "anotar"]
  .map((f) => [f, jest.fn(async () => ({ sucesso: true }))])));
const auth = require("../auth");
const { getPool } = require("../db");
const db = require("../finContadorDb");
const rota = require("../../FinContador/index.js");

let n = 0;
const sessao = (extra = {}, permissoes = ["financeiro"]) => auth.reassinarSessao({ membroId: 81234, sid: `cont-${++n}`, nome: "Pessoa de Teste", via: "SENHA",
  nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes, ...extra });
const GERAL = () => sessao({ membroId: 60001, nivel: "GLOBAL", escopoCongregacoes: "TODAS" });
const AREA = () => sessao({ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] });
const ACOES = [["", "GET"], ["resumo", "GET"], ["pacote", "GET"], ["mandar", "POST"], ["escritorio", "POST"], ["anotar", "POST"]];

const chamar = async (method, acao, token, { body, query } = {}) => {
  const ctx = { bindingData: { acao }, log: Object.assign(() => { }, { error() { }, warn() { }, info() { } }) };
  await rota(ctx, { method, headers: token ? { "x-auth-token": token } : {}, query: query || {}, body });
  return ctx.res;
};

beforeEach(() => jest.clearAllMocks());

describe("a rota de Para o contador: só a Tesouraria Geral (#137)", () => {
  test("sem sessão, 401; sem o Financeiro, 403", async () => {
    expect((await chamar("GET", "", null)).status).toBe(401);
    expect((await chamar("GET", "", sessao({}, ["pessoas", "despesas"]))).status).toBe(403);
  });
  test.each(ACOES)("a área e a congregação: 403 em \"%s\", com a mesma recusa e sem nada ir ao banco", async (acao, metodo) => {
    for (const token of [sessao(), AREA()]) {
      for (const query of [{}, { congregacao: "11" }, { congregacao: "999999", ano: "abc" }]) {
        const r = await chamar(metodo, acao, token, { query, body: { ano: 2027 } });
        expect(r.status).toBe(403);
        expect(r.body).toEqual({ sucesso: false, mensagem: "“Para o contador” é da Tesouraria Geral." });
      }
    }
    expect(getPool).not.toHaveBeenCalled();
  });
  test("a Geral abre o ano", async () => {
    expect((await chamar("GET", "", GERAL())).status).toBe(200);
    expect(db.daGeral).toHaveBeenCalledTimes(1);
  });
});
