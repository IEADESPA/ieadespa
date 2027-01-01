// O alcance das leituras do Financeiro segue a congregação de cada um (#334, 30/12/2026): a conciliação por congregação e o relatório de origem e destino das
// receitas acessórias. Quem é da Geral, e quem só consulta a Geral ("financeiro_ver", #142), vê todas. No banco de verdade: tools/e2e-localdb/e2e-334-alcance-leituras.js.
const mockBanco = { pool: null };
jest.mock("../db", () => ({ ...jest.requireActual("../db"), getPool: async () => mockBanco.pool }));
jest.mock("../storage", () => ({ ...jest.requireActual("../storage"), urlDocumentoComSas: (u) => `sas:${u}` }));
const auth = require("../auth");

const pessoa = (membroId, nivel, escopoCongregacoes, permissoes) => ({ membroId, nome: "Pessoa de Teste", via: "SENHA", nivel, escopoCongregacoes, permissoes });
const LOCAL = pessoa(81331, "CONGREGACAO", ["Vila Nova"], ["financeiro"]);
const AREA = pessoa(81332, "AREA", ["Vila Nova", "Liberdade"], ["financeiro"]);
const GERAL = pessoa(81333, "GLOBAL", "TODAS", ["financeiro"]);
const SO_VE = pessoa(81334, "GLOBAL", "TODAS", ["pessoas", "financeiro_ver"]);
const SEM = pessoa(81335, "CONGREGACAO", ["Vila Nova"], ["pessoas", "despesas"]);
let sid = 0, consultas, respostas;
const pedido = (quem, query = {}) => ({ method: "GET", query, body: {}, headers: { "x-auth-token": auth.reassinarSessao({ ...quem, sid: `alcance-${++sid}` }) } });
const pool = { request: () => { const p = { valores: {}, input: (n, t, v) => { p.valores[n] = v === undefined ? t : v; return p; },
  query: async (q) => { consultas.push(q); const r = respostas.find(([re]) => re.test(q)); return { recordset: r ? (typeof r[1] === "function" ? r[1](p.valores) : r[1]) : [] }; } }; return p; } };
async function chamar(nome, req, bindingData = {}) {
  const ctx = { bindingData, log: Object.assign(() => {}, { error: () => {}, warn: () => {} }) };
  await require(`../../${nome}`)(ctx, req);
  return ctx.res;
}
beforeEach(() => { consultas = []; mockBanco.pool = pool; });

describe("a conciliação por congregação", () => {
  const NOMES = { 1: "Vila Nova", 2: "Liberdade", 7: "Outra Área" };
  beforeEach(() => {
    respostas = [[/SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id/, (v) => (NOMES[v.id] ? [{ Nome: NOMES[v.id] }] : [])],
      [/FROM ConciliacoesTesouraria/, [{ conciliacaoId: 5, valorTotal: 10, comprovanteUrl: "x" }]]];
  });
  const ver = (quem, congregacaoId) => chamar("ConciliarPixTesouraria", pedido(quem, { congregacaoId: String(congregacaoId), mesReferencia: "2026-12" }));
  test.each([["a tesouraria da congregação", LOCAL, [1], [2, 7]], ["a tesouraria da área", AREA, [1, 2], [7]], ["a Tesouraria Geral", GERAL, [1, 2, 7], []], ["quem só consulta a Geral", SO_VE, [1, 2, 7], []]])(
    "%s", async (_n, quem, suas, outras) => {
      for (const c of suas) expect((await ver(quem, c)).body).toHaveLength(1);
      consultas = [];
      const naoExiste = await ver(quem, 99);
      expect(naoExiste.status).toBe(403);
      for (const c of [...outras, "1e1", "abc"]) expect(await ver(quem, c)).toEqual(naoExiste);
      expect(consultas.some((q) => /ConciliacoesTesouraria/.test(q))).toBe(false);
    });
  test("quem não tem o Financeiro não abre", async () => {
    expect((await ver(SEM, 1)).status).toBe(403);
    expect(consultas).toEqual([]);
  });
});

test("o relatório de origem e destino soma as congregações de quem pede; a Geral e quem só consulta a Geral veem todas", async () => {
  respostas = [[/FROM ReceitasAcessorias/, [{ Valor: 100, bemDescricao: "Salão", congregacaoNome: "Vila Nova", SaidaId: null }, { Valor: 30, bemDescricao: "Cantina", congregacaoNome: "Liberdade", SaidaId: null },
    { Valor: 900, bemDescricao: "Salão", congregacaoNome: "Outra Área", SaidaId: 3 }, { Valor: 50, bemDescricao: "Sede", congregacaoNome: null, SaidaId: null }]]];
  const ver = async (quem) => { const r = await chamar("GestaoReceitasAcessorias", pedido(quem), { recurso: "relatorio-origem-destino" }); return r.status === 200 ? r.body.map((g) => `${g.origemDestino} ${g.totalArrecadado}`) : r.status; };
  expect(await ver(LOCAL)).toEqual(["Salão 100"]);
  expect(await ver(AREA)).toEqual(["Salão 100", "Cantina 30"]);
  expect(await ver(GERAL)).toEqual(["Salão 1000", "Cantina 30", "Sede 50"]);
  expect(await ver(SO_VE)).toEqual(await ver(GERAL));
  expect(await ver(SEM)).toBe(403);
});
