// FASE 10, módulo 3 (Estrutura), F6d — VÁRIOS CARGOS: as duas leituras novas nas rotas.
//  - GET estrutura/candidatos/{membroId}?cargoId=&lugarTipo=&lugarId= : "como fica o acesso" de quem já tem cargo, em "Pôr no cargo" (a permissão "estrutura";
//    quem pode pôr e o alcance da busca, conferidos em shared/estruturaDb.pessoaParaPosse, simulada aqui);
//  - GET termos-posse/meu-acesso : "O meu acesso no sistema", na Minha vida (a sessão da própria pessoa, também a de PIN; nunca de outra pessoa).
// A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro e2e-434 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({}));
jest.mock("../estruturaAcessosDb", () => ({}));
jest.mock("../estruturaSemCargoDb", () => ({}));
jest.mock("../pdfTermoPosse", () => ({}));
jest.mock("../entradaPessoa", () => ({}));
const JA_TEM = { cargos: [{ mandatoId: 1, texto: "1º tesoureiro de Liberdade (nº 31)" }], modulos: [], regra: null };
jest.mock("../estruturaVariosCargos", () => ({
  comoFicaDaPosse: jest.fn(async (pool, visao, alvo, membroId) => (membroId === 404 ? { erro: { status: 404, body: { sucesso: false, mensagem: "Pessoa não encontrada." } } }
    : membroId === 403 ? { erro: { status: 403, body: { sucesso: false, mensagem: "O pastor de área, a Geral põe." } } }
      : membroId === 5 ? { jaTem: null } : { jaTem: JA_TEM })),
  meuAcessoDb: jest.fn(async () => ({ cargos: [{ mandatoId: 1, titulo: "1º tesoureiro de Liberdade" }], modulos: [], naoVe: [], abre: [] }))
}));

const auth = require("../auth");
const varios = require("../estruturaVariosCargos");
const estrutura = require("../../Estrutura/index.js");
const termos = require("../../EstruturaTermos/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  pin: () => auth.reassinarSessao({ membroId: 50, via: "PIN", nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] }),
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar(handler, { metodo = "GET", acao, id, token, query = {}, corpo } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const ALVO = { cargoId: "5", lugarTipo: "AREA", lugarId: "4" };
beforeEach(() => jest.clearAllMocks());

describe("como fica o acesso de quem já tem cargo (GET estrutura/candidatos/{membroId})", () => {
  test("sem sessão: 401; sem a permissão da Estrutura: 403; o banco nem é chamado", async () => {
    expect((await chamar(estrutura, { acao: "candidatos", id: "7", query: ALVO })).status).toBe(401);
    expect((await chamar(estrutura, { acao: "candidatos", id: "7", query: ALVO, token: tok.semEstrutura() })).status).toBe(403);
    expect((await chamar(estrutura, { acao: "candidatos", id: "7", query: ALVO, token: tok.pin() })).status).toBe(403);
    expect(varios.comoFicaDaPosse).not.toHaveBeenCalled();
  });
  test("a pessoa e o alvo vão como pedidos; a resposta: o que ela já tem (ou null)", async () => {
    const r = await chamar(estrutura, { acao: "candidatos", id: "7", query: ALVO, token: tok.geral() });
    expect([r.status, r.body]).toEqual([200, { sucesso: true, jaTem: JA_TEM }]);
    const [, visao, alvo, membroId, hoje] = varios.comoFicaDaPosse.mock.calls[0];
    expect(visao.membroId).toBe(100);
    expect(alvo).toEqual({ cargoId: 5, lugarTipo: "AREA", lugarId: 4 });
    expect(membroId).toBe(7);
    expect(hoje).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await chamar(estrutura, { acao: "candidatos", id: "5", query: ALVO, token: tok.geral() })).body).toEqual({ sucesso: true, jaTem: null });
  });
  test("lixo: a pessoa malformada e o alvo inválido são 400, sem ir ao banco (injeção, negativo, zero, texto)", async () => {
    for (const id of ["0", "-3", "7 OR 1=1", "abc", "1e3", "99999999999"]) {
      const r = await chamar(estrutura, { acao: "candidatos", id, query: ALVO, token: tok.geral() });
      expect([id, r.status, r.body.mensagem]).toEqual([id, 400, "Pessoa inválida."]);
    }
    for (const q of [{}, { cargoId: "x", lugarTipo: "AREA", lugarId: "4" }, { cargoId: "5", lugarTipo: "PAIS", lugarId: "4" }, { cargoId: "5", lugarTipo: "AREA", lugarId: "0" }]) {
      expect((await chamar(estrutura, { acao: "candidatos", id: "7", query: q, token: tok.geral() })).status).toBe(400);
    }
    expect(varios.comoFicaDaPosse).not.toHaveBeenCalled();
  });
  test("quem não pode pôr: o 403 do banco; a pessoa fora do alcance e a que não existe: o MESMO 404", async () => {
    expect((await chamar(estrutura, { acao: "candidatos", id: "403", query: ALVO, token: tok.local() })).status).toBe(403);
    const fora = await chamar(estrutura, { acao: "candidatos", id: "404", query: ALVO, token: tok.local() });
    expect([fora.status, fora.body]).toEqual([404, { sucesso: false, mensagem: "Pessoa não encontrada." }]);
  });
  test("POST com id: 405; a falha do banco: 500 sem detalhe", async () => {
    expect((await chamar(estrutura, { metodo: "POST", acao: "candidatos", id: "7", query: ALVO, token: tok.geral() })).status).toBe(405);
    varios.comoFicaDaPosse.mockRejectedValueOnce(new Error("Invalid column name 'PerfilCargoId'"));
    const r = await chamar(estrutura, { acao: "candidatos", id: "7", query: ALVO, token: tok.geral() });
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toMatch(/PerfilCargoId/);
  });
});

describe("o meu acesso no sistema (GET termos-posse/meu-acesso)", () => {
  test("sem sessão: 401; com a sessão (também a de PIN): o MEU acesso, pela matrícula da sessão", async () => {
    expect((await chamar(termos, { acao: "meu-acesso" })).status).toBe(401);
    const r = await chamar(termos, { acao: "meu-acesso", token: tok.pin() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, cargos: [{ mandatoId: 1, titulo: "1º tesoureiro de Liberdade" }], modulos: [], naoVe: [], abre: [] });
    expect(r.body.hoje).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(varios.meuAcessoDb.mock.calls[0][1]).toBe(50);
  });
  test("o id e a matrícula de outra pessoa na URL não mudam nada: é sempre o da sessão", async () => {
    await chamar(termos, { acao: "meu-acesso", id: "100", query: { matricula: "100", membroId: "100" }, token: tok.pin() });
    expect(varios.meuAcessoDb.mock.calls[0][1]).toBe(50);
  });
  test("POST: 405; a falha do banco: 500 sem detalhe", async () => {
    expect((await chamar(termos, { metodo: "POST", acao: "meu-acesso", token: tok.pin() })).status).toBe(405);
    varios.meuAcessoDb.mockRejectedValueOnce(new Error("Invalid object name 'EstruturaPerfis'"));
    const r = await chamar(termos, { acao: "meu-acesso", token: tok.pin() });
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toMatch(/EstruturaPerfis/);
  });
});
