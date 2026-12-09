// "Monte o seu gráfico" para quem só VÊ o Financeiro (issue #142, 09/12/2026: o Presidente e o Secretário Geral, com "financeiro_ver"). Guardar e
// apagar um gráfico não mexe no dinheiro: é a montagem da própria pessoa (até 8), sempre pelo membroId dela. Quem só vê guarda e apaga os PRÓPRIOS
// gráficos, no mesmo nível em que os vê (a Geral, a área ou a congregação); o resto do Financeiro continua recusando a gravação (financeiroVer.test.js).
// O banco é simulado: aqui se prova a porta da rota e o que ela manda ao banco (a pessoa e o nível).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({})) }));
jest.mock("../finGraficosDb", () => ({
  dados: jest.fn(async () => ({ congregacoes: [], meses: [], linhas: [] })),
  guardados: jest.fn(async () => []),
  guardar: jest.fn(async () => ({ sucesso: true, id: 7 })),
  apagar: jest.fn(async () => ({ sucesso: true }))
}));
const auth = require("../auth");
const db = require("../finGraficosDb");
const rota = require("../../FinGraficos/index.js");

let n = 0;
const sessao = (permissoes, extra = {}) => auth.reassinarSessao({ membroId: 91420, sid: `graf-ver-${++n}`, nome: "Presidente de Teste", via: "SENHA",
  nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes, ...extra });
const chamar = async (method, acao, token, body) => {
  const ctx = { bindingData: { acao }, log: Object.assign(() => { }, { error() { }, warn() { }, info() { } }) };
  await rota(ctx, { method, headers: { "x-auth-token": token }, query: {}, body });
  return ctx.res;
};
const MONTAGEM = { nome: "Dízimos do ano", montagem: { numeros: ["dizimos"], jeito: "linha", periodo: 12, por: "igreja" } };

beforeEach(() => jest.clearAllMocks());

describe("Meus gráficos para quem só vê o Financeiro (#142)", () => {
  test("quem só vê, da Geral, guarda o próprio gráfico no nível da Geral (o mesmo em que vê)", async () => {
    const r = await chamar("POST", "guardar", sessao(["financeiro_ver"]), MONTAGEM);
    expect(r.status).toBe(201);
    expect(db.guardar).toHaveBeenCalledTimes(1);
    expect(db.guardar.mock.calls[0][1]).toMatchObject({ membroId: 91420, nivel: "geral" });
    const g = await chamar("GET", "", sessao(["financeiro_ver"]));
    expect(g.status).toBe(200);
    expect(g.body.nivel).toBe("geral");
    expect(db.guardados.mock.calls[0].slice(1)).toEqual([91420, "geral"]);
  });

  test("e apaga o próprio (a consulta vai sempre com o membroId de quem pede)", async () => {
    const r = await chamar("POST", "apagar", sessao(["financeiro_ver"]), { id: 7 });
    expect(r.status).toBe(200);
    expect(db.apagar.mock.calls[0][1]).toEqual({ membroId: 91420, nivel: "geral", id: 7 });
  });

  test("quem só vê na congregação guarda no nível da congregação", async () => {
    const token = sessao(["financeiro_ver"], { nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] });
    expect((await chamar("POST", "guardar", token, MONTAGEM)).status).toBe(201);
    expect(db.guardar.mock.calls[0][1]).toMatchObject({ membroId: 91420, nivel: "local" });
  });

  test("sem nenhuma permissão do Financeiro, nem guardar nem apagar (403, nada vai ao banco)", async () => {
    for (const [acao, corpo] of [["guardar", MONTAGEM], ["apagar", { id: 7 }]]) {
      const r = await chamar("POST", acao, sessao(["pessoas"]), corpo);
      expect(r.status).toBe(403);
    }
    expect(db.guardar).not.toHaveBeenCalled();
    expect(db.apagar).not.toHaveBeenCalled();
  });

  test("quem tem \"financeiro\" continua guardando como antes", async () => {
    expect((await chamar("POST", "guardar", sessao(["financeiro"]), MONTAGEM)).status).toBe(201);
    expect(db.guardar.mock.calls[0][1]).toMatchObject({ membroId: 91420, nivel: "geral" });
  });
});
