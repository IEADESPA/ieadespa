// FASE 10, módulo 3 (Estrutura), F6e — O CARGO VAGO (r36-vago): a rota (api/Estrutura, "vagos" e "subir"). Quem vê é quem tem a Estrutura; o "Confirmar"
// do 2º que sobe pede a marca da confirmação; o mandato que não existe e o que está fora do alcance recebem a MESMA resposta (404). A camada do banco é
// simulada aqui; o caminho no banco de verdade está no roteiro e2e-435 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({}));
jest.mock("../estruturaAcessosDb", () => ({}));
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } };
jest.mock("../estruturaVagoDb", () => ({
  vagos: jest.fn(async () => ({ nivel: "area", onde: "da Área 2", numeros: { vagos: 0 }, linhas: [] })),
  telaDoSubir: jest.fn(async (pool, visao, id) => (id === 404 ? NAO_ACHOU : { tela: { titulo: "O 2º passa a 1º: tesoureiro de Vila Nova" } })),
  subir: jest.fn(async (pool, visao, id) => (id === 404 ? NAO_ACHOU : { status: 201, body: { sucesso: true, mandatoId: 77 } }))
}));

const auth = require("../auth");
const vagoDb = require("../estruturaVagoDb");
const handler = require("../../Estrutura/index.js");

const recente = () => ({ via: "SENHA", em: Date.now() });
const tok = {
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["financeiro"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "vagos", id, query = {}, token, corpo } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
beforeEach(() => jest.clearAllMocks());

describe("os cargos vagos", () => {
  test("sem sessão: 401; sem a Estrutura: 403; o banco nem é chamado", async () => {
    expect((await chamar({})).status).toBe(401);
    expect((await chamar({ token: tok.semEstrutura() })).status).toBe(403);
    expect(vagoDb.vagos).not.toHaveBeenCalled();
  });
  test("com a Estrutura: a lista do nível de quem vê, sem cache, com o hoje", async () => {
    const r = await chamar({ token: tok.local() });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.body).toMatchObject({ sucesso: true, nivel: "area", onde: "da Área 2", hoje: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  });
  test("POST em vagos: 405", async () => {
    expect((await chamar({ metodo: "POST", token: tok.local() })).status).toBe(405);
  });
});

describe("O 2º passa a 1º", () => {
  test("sem sessão: 401; sem a Estrutura: 403", async () => {
    expect((await chamar({ acao: "subir", id: "5" })).status).toBe(401);
    expect((await chamar({ acao: "subir", id: "5", token: tok.semEstrutura() })).status).toBe(403);
    expect((await chamar({ metodo: "POST", acao: "subir", id: "5", token: tok.semEstrutura(), corpo: { confirmo: true } })).status).toBe(403);
    expect(vagoDb.subir).not.toHaveBeenCalled();
  });
  test("lixo no id: 400 sem ir ao banco (GET e POST)", async () => {
    for (const id of [undefined, "", "abc", "0", "-3", "2.5", "5' OR 1=1", "99999999999"]) {
      expect((await chamar({ acao: "subir", id, token: tok.local() })).status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "subir", id, token: tok.local(), corpo: { confirmo: true } })).status).toBe(400);
    }
    expect(vagoDb.telaDoSubir).not.toHaveBeenCalled();
    expect(vagoDb.subir).not.toHaveBeenCalled();
  });
  test("o Confirmar sem a marca (ou com lixo no corpo): 400 sem ir ao banco", async () => {
    for (const corpo of [undefined, null, {}, { confirmo: "true" }, { confirmo: 1 }, [true], "confirmo"]) {
      const r = await chamar({ metodo: "POST", acao: "subir", id: "5", token: tok.local(), corpo });
      expect([JSON.stringify(corpo), r.status, r.body.mensagem]).toEqual([JSON.stringify(corpo), 400, "Marque a confirmação de quem sobe."]);
    }
    expect(vagoDb.subir).not.toHaveBeenCalled();
  });
  test("a tela e o Confirmar: o id vai como número; o que não existe e o que está fora: o mesmo 404", async () => {
    const t = await chamar({ acao: "subir", id: "5", token: tok.local() });
    expect([t.status, t.body.titulo]).toEqual([200, "O 2º passa a 1º: tesoureiro de Vila Nova"]);
    expect(vagoDb.telaDoSubir.mock.calls[0][2]).toBe(5);
    const c = await chamar({ metodo: "POST", acao: "subir", id: "5", token: tok.local(), corpo: { confirmo: true } });
    expect([c.status, c.body.mandatoId]).toEqual([201, 77]);
    expect(vagoDb.subir.mock.calls[0][2]).toBe(5);
    expect((await chamar({ acao: "subir", id: "404", token: tok.local() })).body).toEqual({ sucesso: false, mensagem: "Cargo não encontrado." });
    expect((await chamar({ metodo: "POST", acao: "subir", id: "404", token: tok.local(), corpo: { confirmo: true } })).status).toBe(404);
  });
  test("a falha do banco: 500 com a mensagem certa, sem o erro", async () => {
    vagoDb.subir.mockRejectedValueOnce(new Error("deadlock"));
    const r = await chamar({ metodo: "POST", acao: "subir", id: "5", token: tok.local(), corpo: { confirmo: true } });
    expect([r.status, r.body.mensagem]).toEqual([500, "Não deu para confirmar agora. Tente de novo em instantes."]);
  });
});

// o portão da Estrutura (I-2, decisão dele de 15/12/2026): "O 2º passa a 1º" muda o cargo, então o Confirmar pede a confirmação reforçada; a tela, não
describe("o Confirmar do subir pede a confirmação reforçada (428)", () => {
  test("a confirmação passou de 10 minutos: o POST 428, sem ir ao banco; o GET da tela continua", async () => {
    const velho = auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: { via: "SENHA", em: Date.now() - 11 * 60 * 1000 }, nivel: "CONGREGACAO",
      escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] });
    expect((await chamar({ metodo: "POST", acao: "subir", id: "5", token: velho, corpo: { confirmo: true } })).status).toBe(428);
    expect(vagoDb.subir).not.toHaveBeenCalled();
    expect((await chamar({ acao: "subir", id: "5", token: velho })).status).toBe(200);
  });
});
