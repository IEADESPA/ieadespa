// As rotas da volta de quem saiu, pela Fila de cadastros (GET e POST /pre-cadastros/{id}/volta): quem pode, a ficha fora do alcance, o lixo e o conflito. O banco e
// a transação estão em tools/e2e-localdb/e2e-113-volta-e-apagamento.js.
let mockLinha = null;
const mockVoltar = jest.fn(), mockLer = jest.fn();
jest.mock("../preCadastroDb", () => { const real = jest.requireActual("../preCadastroDb"); return { ...real, lerPreCadastro: async () => mockLinha }; });
jest.mock("../voltaRol", () => ({ ...jest.requireActual("../voltaRol"), lerVolta: (...a) => mockLer(...a), voltar: (...a) => mockVoltar(...a) }));
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const r = { input: () => r, query: async () => ({ recordset: [], recordsets: [[], []], rowsAffected: [0] }) }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const { MSG } = require("../voltaRol");
const hFila = require("../../PreCadastros/index.js");

const linha = (extra = {}) => ({ PreCadastroId: 77, Origem: "SITE", CongregacaoId: 2, CongregacaoNome: "Vila Nova", Nome: "Carlos Moreira", Situacao: "CORRECAO", Pendencias: "NOME_REPETIDO",
  DataNascimento: "1978-04-02", MembroIdRepetido: 2317, RepetidoNome: "Carlos Moreira", RepetidoCongregacao: "Vila Nova", RepetidoExtensao: null, RepetidoStatus: "DESLIGADO",
  RepetidoNascimento: "1978-04-02", Versao: "500", ...extra });
const sessao = (extra) => auth.reassinarSessao({ membroId: 5, via: "SENHA", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"], nivel: "CONGREGACAO", termosPendentes: [], ...extra });
const LOCAL = sessao(), AREA = sessao({ membroId: 8, nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] }), GERAL = sessao({ membroId: 7, nivel: "GLOBAL", escopoCongregacoes: "TODAS" }),
  OUTRA = sessao({ membroId: 6, escopoCongregacoes: ["Monte Sião"] }), MEMBRO = auth.reassinarSessao({ membroId: 9, via: "PIN", permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
async function chamar(method, token, body = {}) {
  const ctx = { bindingData: { id: "77", acao: "volta" }, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await hFila(ctx, { method, body, query: {}, headers: { "x-forwarded-for": "177.40.1.2:5000, 40.70.146.136:6000", "x-auth-token": token } });
  return ctx.res;
}

beforeEach(() => {
  mockLinha = linha();
  mockLer.mockReset().mockResolvedValue({ ok: true, volta: { pessoa: { membroId: 2317 } } });
  mockVoltar.mockReset().mockResolvedValue({ ok: true, matricula: 2317, nome: "Carlos Moreira", filhos: [] });
});

test("a secretaria da congregação e a Geral veem e confirmam a volta, com a versão lida e os filhos marcados", async () => {
  for (const token of [LOCAL, GERAL]) {
    expect((await chamar("GET", token)).body).toMatchObject({ sucesso: true, volta: { pessoa: { membroId: 2317 } } });
    const r = await chamar("POST", token, { versao: "500", filhos: [30641] });
    expect(r.body).toMatchObject({ sucesso: true, matricula: 2317, mensagem: "Carlos Moreira voltou ao rol com a mesma matrícula: 2317." });
  }
  expect(mockVoltar.mock.calls[0][2]).toMatchObject({ id: 77, versao: "500", filhos: [30641], papel: "LOCAL", por: 5 });
  expect(mockVoltar.mock.calls[1][2]).toMatchObject({ papel: "GERAL", por: 7 });
});

test("a área acompanha (403); de outra congregação e o membro comum, a mesma resposta de sempre; nada é lido nem gravado", async () => {
  expect((await chamar("GET", AREA)).status).toBe(403);
  expect((await chamar("POST", AREA, { versao: "500" })).status).toBe(403);
  const fora = await chamar("GET", OUTRA), foraPost = await chamar("POST", OUTRA, { versao: "500" });
  mockLinha = null;
  expect((await chamar("GET", LOCAL)).body).toEqual(fora.body);
  expect((await chamar("POST", LOCAL)).body).toEqual(foraPost.body);
  expect((await chamar("GET", MEMBRO)).status).toBe(403);
  await chamar("POST", MEMBRO);
  expect(mockLer).not.toHaveBeenCalled();
  expect(mockVoltar).not.toHaveBeenCalled();
});

test("a ficha de outra congregação: a secretaria local não confirma (nem sabe que é uma volta); a Geral confirma", async () => {
  mockLinha = linha({ RepetidoCongregacao: "Monte Sião" });
  const emDobro = (await chamar("GET", LOCAL)).body;
  expect(emDobro).toEqual({ sucesso: false, mensagem: MSG.NAO_E_VOLTA });
  mockLinha = linha({ RepetidoCongregacao: "Monte Sião", RepetidoStatus: "ATIVO" });
  expect((await chamar("GET", LOCAL)).body).toEqual(emDobro);
  mockLinha = linha({ RepetidoCongregacao: "Monte Sião" });
  expect((await chamar("POST", LOCAL, { versao: "500" })).body).toEqual(emDobro);
  expect(mockVoltar).not.toHaveBeenCalled();
  expect((await chamar("POST", GERAL, { versao: "500" })).body.sucesso).toBe(true);
});

test("a ficha que está no rol não é volta; o lixo nos filhos não passa; o conflito é 409", async () => {
  mockLinha = linha({ RepetidoStatus: "ATIVO" });
  expect((await chamar("POST", LOCAL)).body.mensagem).toBe(MSG.NAO_E_VOLTA);
  mockLinha = linha();
  for (const filhos of ["x", [0], ["1;DROP"], [5, 5], [2317]]) expect((await chamar("POST", LOCAL, { filhos })).body).toEqual({ sucesso: false, mensagem: MSG.FILHO });
  expect(mockVoltar).not.toHaveBeenCalled();
  mockVoltar.mockResolvedValue({ ok: false, mensagem: MSG.MUDOU, conflito: true });
  const r = await chamar("POST", LOCAL, { versao: "499" });
  expect([r.status, r.body]).toEqual([409, { sucesso: false, mensagem: MSG.MUDOU }]);
});
