// FASE 10, módulo 3 (Estrutura), r37-endereco (aprovada em 08/12/2026) — a ROTA do "Encerrar este ponto" (api/EstruturaIgrejas, ponto-encerrar):
// quem pode (a congregação, a área e a Geral, no alcance; sem a permissão "estrutura", 403), o lixo (400 sem ir ao banco), o 405 e a resposta sem
// cache. A camada do banco é simulada aqui; o caminho no banco de verdade (na hora e na data, a congregação de fora e a que não existe com a MESMA
// resposta, as sessões de quem tinha o acesso do ponto caindo) está no roteiro e2e-413 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
const NAO = { erro: { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } } };
jest.mock("../estruturaIgrejasDb", () => ({
  areasDaGeral: jest.fn(), formNova: jest.fn(), criarCongregacao: jest.fn(), formPonto: jest.fn(), buscarResponsavel: jest.fn(), salvarPonto: jest.fn(),
  avisosDaArea: jest.fn(),
  encerrarPonto: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { status: 200, body: { sucesso: true, encerrado: false, encerraEm: "2027-03-01" } } : NAO))
}));
jest.mock("../estruturaAreasDb", () => ({ buscarPastor: jest.fn(), formAreaNova: jest.fn(), criarArea: jest.fn(), formTroca: jest.fn(), trocarPastor: jest.fn(),
  trocaDaCongregacao: jest.fn(), moverDeArea: jest.fn() }));

const auth = require("../auth");
const db = require("../estruturaIgrejasDb");
const handler = require("../../EstruturaIgrejas/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  area: () => auth.reassinarSessao({ membroId: 50, via: "SENHA", fator: fator(), nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "POST", id, token, corpo } = {}) {
  const context = { bindingData: { acao: "ponto-encerrar", id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
const chamadas = () => db.encerrarPonto.mock.calls.length;
beforeEach(() => jest.clearAllMocks());

describe("encerrar o ponto de culto (r37Ponto)", () => {
  test("sem sessão: 401; sem a permissão 'estrutura': 403; GET: 405 — e o banco nem é chamado", async () => {
    expect((await chamar({ id: "2", corpo: { pontoId: 5, desde: null } })).res.status).toBe(401);
    expect((await chamar({ id: "2", token: tok.semEstrutura(), corpo: { pontoId: 5, desde: null } })).res.status).toBe(403);
    expect((await chamar({ metodo: "GET", id: "2", token: tok.local() })).res.status).toBe(405);
    expect(chamadas()).toBe(0);
  });
  test("a congregação, a área e a Geral: o banco recebe a congregação da rota, o corpo, o dia de hoje e a sessão de quem pede", async () => {
    for (const token of [tok.local(), tok.area(), tok.geral()]) {
      const c = await chamar({ id: "2", token, corpo: { pontoId: 5, desde: "2027-03-01" } });
      expect(c.res.status).toBe(200);
      expect(c.res.headers["Cache-Control"]).toBe("no-store");
      expect(c.res.body).toEqual({ sucesso: true, encerrado: false, encerraEm: "2027-03-01" });
    }
    expect(chamadas()).toBe(3);
    const [, visao, id, corpo, hoje] = db.encerrarPonto.mock.calls[0];
    expect([id, corpo, /^\d{4}-\d{2}-\d{2}$/.test(hoje), visao.membroId]).toEqual([2, { pontoId: 5, desde: "2027-03-01" }, true, 9]);
  });
  test("a congregação de fora e a que não existe: o mesmo 404 (o banco decide pelo alcance)", async () => {
    expect((await chamar({ id: "3", token: tok.local(), corpo: { pontoId: 5, desde: null } })).res.body.mensagem).toBe("Congregação não encontrada.");
    expect((await chamar({ id: "3", token: tok.local(), corpo: { pontoId: 5, desde: null } })).res.status).toBe(404);
  });
  test("lixo: o id da rota e o corpo que não é objeto, 400 sem ir ao banco", async () => {
    for (const id of ["abc", "0", "-1", "1.5", "2147483648", "2; DROP TABLE Congregacoes"]) {
      expect([id, (await chamar({ id, token: tok.local(), corpo: { pontoId: 5, desde: null } })).res.status]).toEqual([id, 400]);
    }
    for (const corpo of [null, "x", [1], 5]) expect((await chamar({ id: "2", token: tok.local(), corpo })).res.status).toBe(400);
    expect(chamadas()).toBe(0);
  });
  test("o erro do banco: 500 sem detalhe", async () => {
    db.encerrarPonto.mockRejectedValueOnce(new Error("Invalid column name 'Segredo'"));
    const c = await chamar({ id: "2", token: tok.local(), corpo: { pontoId: 5, desde: null } });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Segredo|column/);
  });
});
