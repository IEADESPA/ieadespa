// FASE 10, módulo 3 (Estrutura), F9 — a ROTA do mapa (api/EstruturaMapa; desenho aprovado r33-mapa): quem pode (a permissão "estrutura"; a lista dos
// bairros, os pedidos de bairro novo e os escritos à mão só a Geral), o lixo (400 sem ir ao banco), o 405, a resposta sem cache e o erro sem detalhe.
// A camada do banco é simulada aqui; o caminho no banco de verdade (o ponto de cada membro só a congregação vê; a área e a Geral só a contagem; a
// congregação de fora e a que não existe com a MESMA resposta) está no roteiro e2e-411 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } };
jest.mock("../estruturaMapaDb", () => ({
  mapaDaCongregacao: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { congregacao: { id: 2, nome: "Vila Nova" }, membros: [] } : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } })),
  contagem: jest.fn(async () => ({ nivel: "geral", bairros: [] })),
  paraEscolher: jest.fn(async () => ({ bairros: [{ bairroId: 1, nome: "Vila Nova", rural: false }], cidade: "Parauapebas" })),
  pontoDoMembro: jest.fn(async (pool, visao, id) => (String(id) === "5" ? { membro: { membroId: 5 } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } })),
  bairrosDaGeral: jest.fn(async () => ({ bairros: [], pedidos: [], escritos: [] })),
  porPonto: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  pedirBairro: jest.fn(async () => ({ status: 201, body: { sucesso: true, pedidoId: 1 } })),
  responderPedido: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  passarEscritos: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  bairroNovo: jest.fn(async () => ({ status: 201, body: { sucesso: true } })),
  mudarBairro: jest.fn(async () => ({ status: 200, body: { sucesso: true } }))
}));

const auth = require("../auth");
const db = require("../estruturaMapaDb");
const handler = require("../../EstruturaMapa/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "", id, token, corpo } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
const chamadas = () => Object.values(db).reduce((n, f) => n + f.mock.calls.length, 0);
beforeEach(() => jest.clearAllMocks());

describe("quem pode", () => {
  test("sem sessão: 401; sem a permissão 'estrutura': 403 — e o banco nem é chamado", async () => {
    expect((await chamar({ acao: "congregacao", id: "2" })).res.status).toBe(401);
    expect((await chamar({ acao: "contagem", token: tok.semEstrutura() })).res.status).toBe(403);
    expect((await chamar({ metodo: "POST", acao: "ponto", id: "5", token: tok.semEstrutura(), corpo: { lat: -6.06, lng: -49.9 } })).res.status).toBe(403);
    expect(chamadas()).toBe(0);
  });
  test("a lista dos bairros, os pedidos, os escritos à mão e o bairro novo: só a Geral (o local recebe 403 sem ir ao banco)", async () => {
    const soGeral = [["GET", "bairros"], ["POST", "bairro"], ["POST", "bairro-mudar"], ["POST", "pedido", "5"], ["POST", "passar"]];
    for (const [metodo, acao, id] of soGeral) {
      const c = await chamar({ metodo, acao, id, token: tok.local(), corpo: { acao: "POR" } });
      expect([acao, c.res.status]).toEqual([acao, 403]);
    }
    expect(chamadas()).toBe(0);
    const g = await chamar({ acao: "bairros", token: tok.geral() });
    expect(g.res.status).toBe(200);
    expect(g.res.headers["Cache-Control"]).toBe("no-store");
    expect(g.res.body).toEqual({ sucesso: true, bairros: [], pedidos: [], escritos: [] });
  });
  test("o mapa da congregação: a que existe e está no alcance, 200; a que não existe e a de fora, a MESMA resposta", async () => {
    const ok = await chamar({ acao: "congregacao", id: "2", token: tok.local() });
    expect(ok.res.status).toBe(200);
    expect(ok.res.body).toMatchObject({ sucesso: true, congregacao: { id: 2, nome: "Vila Nova" } });
    const a = await chamar({ acao: "congregacao", id: "999", token: tok.local() });
    const b = await chamar({ acao: "congregacao", id: "3", token: tok.local() });
    expect(a.res.status).toBe(404);
    expect(b.res.body).toEqual(a.res.body);
    expect((await chamar({ acao: "membro", id: "5", token: tok.local() })).res.status).toBe(200);
    const x = await chamar({ acao: "membro", id: "6", token: tok.local() });
    expect(x.res.status).toBe(404);
    expect(x.res.body).toEqual(a.res.body);
  });
  test("a lista para escolher o bairro na ficha: quem tem a permissão (sem dado de ninguém)", async () => {
    const r = await chamar({ acao: "escolher", token: tok.local() });
    expect(r.res.status).toBe(200);
    expect(r.res.body.bairros[0]).toEqual({ bairroId: 1, nome: "Vila Nova", rural: false });
  });
  test("cada ato recebe a VISÃO da sessão, o id da rota e o corpo", async () => {
    await chamar({ metodo: "POST", acao: "ponto", id: "5", token: tok.local(), corpo: { lat: -6.06, lng: -49.9 } });
    expect(db.porPonto).toHaveBeenCalledTimes(1);
    expect(db.porPonto.mock.calls[0][1].membroId).toBe(9);
    expect(db.porPonto.mock.calls[0][2]).toBe(5);
    expect(db.porPonto.mock.calls[0][3]).toEqual({ lat: -6.06, lng: -49.9 });
    const p = await chamar({ metodo: "POST", acao: "pedir-bairro", id: "2", token: tok.local(), corpo: { nome: "Jardim dos Ipês" } });
    expect(p.res.status).toBe(201);
    expect(db.pedirBairro.mock.calls[0].slice(2)).toEqual([2, { nome: "Jardim dos Ipês" }]);
    await chamar({ metodo: "POST", acao: "pedido", id: "7", token: tok.geral(), corpo: { acao: "MESMO", bairroId: 3 } });
    expect(db.responderPedido.mock.calls[0].slice(2)).toEqual([7, { acao: "MESMO", bairroId: 3 }]);
  });
});

describe("o lixo não passa", () => {
  test("id malformado: 400 sem ir ao banco", async () => {
    for (const id of ["abc", "1;DROP TABLE Bairros", "-1", "0", "1.5", "99999999999"]) {
      const c = await chamar({ acao: "congregacao", id, token: tok.local() });
      expect([id, c.res.status]).toEqual([id, 400]);
      expect((await chamar({ acao: "membro", id, token: tok.local() })).res.status).toBe(400);
      const d = await chamar({ metodo: "POST", acao: "ponto", id, token: tok.local(), corpo: { lat: -6, lng: -49.9 } });
      expect([id, d.res.status]).toEqual([id, 400]);
    }
    expect(chamadas()).toBe(0);
  });
  test("corpo que não é objeto: 400 sem ir ao banco", async () => {
    for (const corpo of [undefined, null, "x", 5, [], [{ lat: 1 }]]) {
      expect((await chamar({ metodo: "POST", acao: "pedir-bairro", id: "2", token: tok.local(), corpo })).res.status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "passar", token: tok.geral(), corpo })).res.status).toBe(400);
    }
    expect(chamadas()).toBe(0);
  });
  test("rota que não existe e método errado: 405 (depois da sessão)", async () => {
    expect((await chamar({ acao: "apagar", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "DELETE", acao: "bairros", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "contagem", token: tok.geral(), corpo: {} })).res.status).toBe(405);
    expect((await chamar({ acao: "apagar" })).res.status).toBe(401);
    expect(chamadas()).toBe(0);
  });
  test("o erro do banco não vaza: 500 com mensagem simples", async () => {
    db.contagem.mockRejectedValueOnce(new Error("Login failed for user 'sa' at 10.0.0.1"));
    const c = await chamar({ acao: "contagem", token: tok.geral() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Login|10\.0|sa'/);
  });
});
