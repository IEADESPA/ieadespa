// FASE 10, módulo 3 (Estrutura) — A DIRETORIA DE JANEIRO (r33-posse "janeiro"): a rota (api/Estrutura, GET "diretoria-do-ano/{id}"). Quem tem a Estrutura
// abre a do lugar que alcança; fora do escopo e o que não existe dão o mesmo 404; o lixo para antes do banco. A camada do banco é simulada aqui; o caminho
// no banco de verdade está no roteiro e2e-438 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({}));
jest.mock("../estruturaAcessosDb", () => ({}));
jest.mock("../estruturaViradaDb", () => ({}));
jest.mock("../estruturaDiretoriaDoAnoDb", () => ({
  diretoriaDoAno: jest.fn(async (pool, visao, tipo, id) => (id === 404 ? null : { ano: 2027, deAno: 2026, lugar: { tipo, id, nome: "Vila Nova" }, linhas: [], vagos: 0, total: 0 }))
}));

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const anoDb = require("../estruturaDiretoriaDoAnoDb");
const handler = require("../../Estrutura/index.js");

const recente = () => ({ via: "SENHA", em: Date.now() });
const tok = {
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["financeiro"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", id, token, query = {} } = {}) {
  const context = { bindingData: { acao: "diretoria-do-ano", id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: undefined, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
beforeEach(() => jest.clearAllMocks());

describe("quem abre", () => {
  test("sem sessão: 401; sem a Estrutura: 403; POST: 405; o banco nem é chamado", async () => {
    expect((await chamar({ id: "7" })).status).toBe(401);
    expect((await chamar({ id: "7", token: tok.semEstrutura() })).status).toBe(403);
    expect((await chamar({ metodo: "POST", id: "7", token: tok.local() })).status).toBe(405);
    expect(anoDb.diretoriaDoAno).not.toHaveBeenCalled();
  });
  test("a congregação do escopo: a tela, sem cache, com o hoje; o id vai como número e o tipo, CONGREGACAO", async () => {
    const r = await chamar({ id: "7", token: tok.local() });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.body).toMatchObject({ sucesso: true, ano: 2027, hoje: hojeBrasilia() });
    expect(anoDb.diretoriaDoAno.mock.calls[0].slice(2, 5)).toEqual(["CONGREGACAO", 7, hojeBrasilia()]);
  });
  test("a área: ?tipo=area", async () => {
    await chamar({ id: "2", token: tok.local(), query: { tipo: "area" } });
    expect(anoDb.diretoriaDoAno.mock.calls[0].slice(2, 4)).toEqual(["AREA", 2]);
  });
  test("fora do escopo e o que não existe: o mesmo 404, pelo tipo", async () => {
    expect((await chamar({ id: "404", token: tok.local() })).body).toEqual({ sucesso: false, mensagem: "Congregação não encontrada." });
    expect((await chamar({ id: "404", token: tok.local(), query: { tipo: "area" } })).body).toEqual({ sucesso: false, mensagem: "Área não encontrada." });
  });
});

describe("o lixo para antes do banco", () => {
  test("o id sem número, zero, negativo, quebrado, com SQL ou grande demais: 400", async () => {
    for (const id of [undefined, "", "abc", "0", "-3", "2.5", "7' OR 1=1", "99999999999"]) {
      expect([id, (await chamar({ id, token: tok.local() })).status]).toEqual([id, 400]);
    }
    expect(anoDb.diretoriaDoAno).not.toHaveBeenCalled();
  });
  test("o tipo que não é congregação nem área: 400", async () => {
    for (const tipo of ["AREA ", "geral", "1", ["area"], "<script>"]) {
      expect([JSON.stringify(tipo), (await chamar({ id: "7", token: tok.local(), query: { tipo } })).status]).toEqual([JSON.stringify(tipo), 400]);
    }
    expect(anoDb.diretoriaDoAno).not.toHaveBeenCalled();
  });
  test("a falha do banco: 500 com a mensagem de abrir, sem o erro de dentro", async () => {
    anoDb.diretoriaDoAno.mockRejectedValueOnce(new Error("timeout na tabela X"));
    const r = await chamar({ id: "7", token: tok.local() });
    expect([r.status, r.body.mensagem]).toEqual([500, "Não deu para abrir a Estrutura agora. Tente de novo em instantes."]);
  });
});
