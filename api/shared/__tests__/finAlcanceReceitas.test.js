// As receitas acessórias (bazar, cessão de salão, cantina) na congregação de cada um (#334, 30/12/2026): registrar e ligar a saída que comprova. A receita, a
// saída e o bem citados são os do alcance de quem pede; fora dele, a resposta é a de "não existe". A Geral age em todas. No banco de verdade:
// tools/e2e-localdb/e2e-334-alcance-leituras.js.
const mockBanco = { pool: null };
const mockAuditoria = jest.fn();
jest.mock("../db", () => ({ ...jest.requireActual("../db"), getPool: async () => mockBanco.pool }));
jest.mock("../auditoria", () => ({ ...jest.requireActual("../auditoria"), registrarAuditoria: (...a) => mockAuditoria(...a) }));
const auth = require("../auth");
const rota = require("../../GestaoReceitasAcessorias");

const pessoa = (membroId, nivel, escopoCongregacoes, permissoes = ["financeiro"]) => ({ membroId, nome: "Pessoa de Teste", via: "SENHA", nivel, escopoCongregacoes, permissoes });
const LOCAL = pessoa(81341, "CONGREGACAO", ["Vila Nova"]);
const AREA = pessoa(81342, "AREA", ["Vila Nova", "Liberdade"]);
const GERAL = pessoa(81343, "GLOBAL", "TODAS");
const SO_VE = pessoa(81344, "GLOBAL", "TODAS", ["pessoas", "financeiro_ver"]);
const CONGREGACOES = { 1: "Vila Nova", 2: "Liberdade", 7: "Outra Área" };
const RECEITAS = { 11: 1, 12: 2, 17: 7, 10: null };             // a 10 é da sede
const SAIDAS = { 21: [1, "LOCAL"], 22: [2, "LOCAL"], 27: [7, "LOCAL"], 29: [1, "GERAL"] };
const BENS = { 31: 1, 37: 7, 30: null };
let sid = 0, gravou;
const responde = (q, v) => {
  if (/INSERT INTO ReceitasAcessorias/.test(q)) { gravou.push({ cong: v.cong, saidaId: v.saidaId, bemId: v.bemId }); return [{ ReceitaAcessoriaId: 99 }]; }
  if (/UPDATE ReceitasAcessorias SET SaidaId/.test(q)) { gravou.push({ id: v.id, saidaId: v.saidaId }); return []; }
  if (/SELECT \* FROM ReceitasAcessorias/.test(q)) return v.id in RECEITAS ? [{ ReceitaAcessoriaId: v.id, CongregacaoId: RECEITAS[v.id], CanceladaEm: null }] : [];
  if (/FROM SaidasTesouraria/.test(q)) return v.id in SAIDAS ? [{ congregacaoNome: CONGREGACOES[SAIDAS[v.id][0]], centroCusto: SAIDAS[v.id][1] }] : [];
  if (/FROM BensPatrimoniais/.test(q)) return v.id in BENS ? [{ congregacaoNome: CONGREGACOES[BENS[v.id]] || null }] : [];
  if (/FROM Congregacoes WHERE CongregacaoId = @id/.test(q)) return CONGREGACOES[v.id] ? [{ Nome: CONGREGACOES[v.id] }] : [];
  // o escopo de quem pede: os nomes viram números, e a segunda consulta filtra por eles
  if (/FROM Congregacoes/.test(q)) return Object.entries(CONGREGACOES).filter(([id]) => !v.escopoCongIds || JSON.parse(v.escopoCongIds).includes(Number(id))).map(([id, Nome]) => ({ CongregacaoId: Number(id), Nome }));
  return [];
};
beforeEach(() => {
  gravou = []; mockAuditoria.mockClear();
  mockBanco.pool = { request: () => { const v = {}; const p = { input: (n, t, x) => { v[n] = x === undefined ? t : x; return p; }, query: async (q) => ({ recordset: responde(q, v), rowsAffected: [1] }) }; return p; } };
});
async function pedir(quem, method, body) {
  const ctx = { bindingData: {}, log: Object.assign(() => {}, { error: () => {}, warn: () => {} }) };
  await rota(ctx, { method, query: {}, body, headers: { "x-auth-token": auth.reassinarSessao({ ...quem, sid: `receitas-${++sid}` }) } });
  return { status: ctx.res.status, body: ctx.res.body };
}
const receita = (extra = {}) => ({ tipo: "BAZAR", valor: 50, dataRecebimento: "2026-12-10", aplicacaoFinalisticaDescricao: "uso", ...extra });

describe("ligar a saída que comprova a receita", () => {
  test("a tesouraria da congregação e a da área ligam nas suas", async () => {
    expect((await pedir(LOCAL, "PUT", { id: 11, saidaId: 21 })).body.sucesso).toBe(true);
    expect((await pedir(AREA, "PUT", { id: 12, saidaId: 22 })).body.sucesso).toBe(true);
    expect(gravou).toEqual([{ id: 11, saidaId: 21 }, { id: 12, saidaId: 22 }]);
    expect(mockAuditoria).toHaveBeenCalledTimes(2);
  });
  test("a receita que não é do alcance e a que não existe têm a mesma resposta, e nada grava", async () => {
    for (const [quem, outras] of [[LOCAL, [12, 17, 10]], [AREA, [17, 10]]]) {
      const naoExiste = await pedir(quem, "PUT", { id: 999, saidaId: 21 });
      expect(naoExiste.body).toEqual({ sucesso: false, mensagem: "Receita acessória não encontrada." });
      for (const id of [...outras, "1e1", "abc", true, [11]]) expect(await pedir(quem, "PUT", { id, saidaId: 21 })).toEqual(naoExiste);
    }
    expect(gravou).toEqual([]);
    expect(mockAuditoria).not.toHaveBeenCalled();
  });
  test("o mesmo com a saída, também a do centro de custo da igreja inteira", async () => {
    const naoExiste = await pedir(LOCAL, "PUT", { id: 11, saidaId: 999 });
    expect(naoExiste.body).toEqual({ sucesso: false, mensagem: "Saída não encontrada." });
    for (const saidaId of [22, 27, 29, "1e1", "abc", {}]) expect(await pedir(LOCAL, "PUT", { id: 11, saidaId })).toEqual(naoExiste);
    expect(gravou).toEqual([]);
  });
  test("a Geral liga em qualquer uma, como antes; quem só consulta não grava", async () => {
    for (const id of [11, 17, 10]) expect((await pedir(GERAL, "PUT", { id, saidaId: 27 })).body.sucesso).toBe(true);
    expect(gravou).toHaveLength(3);
    expect((await pedir(SO_VE, "PUT", { id: 11, saidaId: 21 })).status).toBe(403);
    expect(gravou).toHaveLength(3);
  });
});

describe("registrar a receita", () => {
  test("quem tem uma congregação só: vai para ela, com ou sem o campo", async () => {
    for (const extra of [{}, { congregacaoId: null }, { congregacaoId: "" }, { congregacaoId: 0 }, { congregacaoId: 1 }]) expect((await pedir(LOCAL, "POST", receita(extra))).status).toBe(201);
    expect(gravou.map((g) => Number(g.cong))).toEqual([1, 1, 1, 1, 1]);
  });
  test("quem tem várias escolhe a congregação", async () => {
    const r = await pedir(AREA, "POST", receita());
    expect([r.status, r.body.sucesso, r.body.mensagem]).toEqual([400, false, "Escolha a congregação da receita."]);
    expect(gravou).toEqual([]);
    expect((await pedir(AREA, "POST", receita({ congregacaoId: 2 }))).status).toBe(201);
    expect(gravou.map((g) => g.cong)).toEqual([2]);
  });
  test("a congregação, a saída e o bem são os do alcance; o que não é e o que não existe têm a mesma resposta", async () => {
    const recusa = await pedir(LOCAL, "POST", receita({ congregacaoId: 999 }));
    expect(recusa.status).toBe(403);
    for (const extra of [{ congregacaoId: 7 }, { saidaId: 999 }, { saidaId: 27 }, { saidaId: 29 }, { bemId: 999 }, { bemId: 37 }, { bemId: 30 }, { bemId: "abc" }]) expect(await pedir(LOCAL, "POST", receita(extra))).toEqual(recusa);
    expect(gravou).toEqual([]);
    expect((await pedir(LOCAL, "POST", receita({ saidaId: 21, bemId: 31 }))).status).toBe(201);
    expect(gravou).toEqual([{ cong: 1, saidaId: 21, bemId: 31 }]);
  });
  test("a Geral continua a registrar na sede (sem congregação) e em qualquer uma; quem só consulta não grava", async () => {
    expect((await pedir(GERAL, "POST", receita({ bemId: 30 }))).status).toBe(201);
    expect((await pedir(GERAL, "POST", receita({ congregacaoId: 7, saidaId: 27, bemId: 37 }))).status).toBe(201);
    expect(gravou).toEqual([{ cong: null, saidaId: null, bemId: 30 }, { cong: 7, saidaId: 27, bemId: 37 }]);
    expect((await pedir(SO_VE, "POST", receita())).status).toBe(403);
    expect(gravou).toHaveLength(2);
  });
});
