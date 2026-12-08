// FASE 10, módulo 3 (Estrutura), F6c — O ACESSO SEM CARGO, a exceção (r36-varios "dar"): a rota (api/Estrutura, "sem-cargo"). Só a Secretaria Geral dá,
// vê e tira; dar pede a confirmação reforçada (428: a casca pede a chave do aparelho na Geral). O pedido: quem, o perfil de que cargo, onde (a congregação
// ou a área), até quando (de hoje a 31/12) e o motivo, que fica guardado. A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro
// e2e-433 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({}));
jest.mock("../estruturaAcessosDb", () => ({}));
jest.mock("../estruturaSemCargoDb", () => ({
  tela: jest.fn(async () => ({ semCargo: [{ mandatoId: 41, nome: "Ana Paula Reis" }], perfis: [], lugares: { congregacoes: [], areas: [] }, ateMaximo: "2027-12-31" })),
  quem: jest.fn(async () => [{ membroId: 7, nome: "Ana Paula Reis" }]),
  dar: jest.fn(async (pool, visao, pedido) => (pedido.membroId === 404 ? { erro: { status: 404, body: { sucesso: false, mensagem: "Pessoa não encontrada." } } }
    : { status: 201, body: { sucesso: true, mandatoId: 41, termoId: 9, nome: "Ana Paula Reis" } })),
  tirar: jest.fn(async (pool, visao, mandatoId) => (mandatoId === 404 ? { erro: { status: 404, body: { sucesso: false, mensagem: "Acesso não encontrado." } } }
    : mandatoId === 409 ? { erro: { status: 409, body: { sucesso: false, mensagem: "Este acesso já acabou." } } }
      : { status: 200, body: { sucesso: true, nome: "Ana Paula Reis", sessoesEncerradas: 1 } }))
}));

const auth = require("../auth");
const semCargoDb = require("../estruturaSemCargoDb");
const regras = require("../estrutura");
const handler = require("../../Estrutura/index.js");

const HOJE = require("../dataBrasilia").hojeBrasilia();
const ANO = HOJE.slice(0, 4);
const recente = () => ({ via: "CHAVE", em: Date.now() });
const velho = () => ({ via: "CHAVE", em: Date.now() - 11 * 60 * 1000 });
const tok = {
  geral: (fator = recente()) => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  area: () => auth.reassinarSessao({ membroId: 8, via: "SENHA", fator: recente(), nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", id, query = {}, token, corpo } = {}) {
  const context = { bindingData: { acao: "sem-cargo", id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const bom = (extra = {}) => ({ membroId: 7, perfilCargoId: 3, lugar: { tipo: "CONGREGACAO", id: 12 }, fim: `${ANO}-12-31`,
  motivo: "Ajuda a secretaria de Vila Nova a conferir os membros que vieram da importação.", ...extra });
beforeEach(() => jest.clearAllMocks());

describe("o acesso sem cargo: quem pode", () => {
  test("sem sessão: 401; a congregação e a área: 403 (só a Secretaria Geral), em ler, buscar, dar e tirar; o banco nem é chamado", async () => {
    expect((await chamar({})).status).toBe(401);
    for (const t of [tok.local(), tok.area()]) {
      const g = await chamar({ token: t });
      expect([g.status, g.body.mensagem]).toEqual([403, "O acesso sem cargo, só a Secretaria Geral dá."]);
      expect((await chamar({ id: "quem", query: { busca: "Ana" }, token: t })).status).toBe(403);
      expect((await chamar({ metodo: "POST", token: t, corpo: bom() })).status).toBe(403);
      expect((await chamar({ metodo: "POST", id: "41", token: t, corpo: {} })).status).toBe(403);
    }
    for (const f of Object.values(semCargoDb)) expect(f).not.toHaveBeenCalled();
  });
});

describe("ler e buscar", () => {
  test("a Geral abre a tela: os acessos sem cargo de hoje, os perfis, os lugares e o máximo; sem cache", async () => {
    const r = await chamar({ token: tok.geral() });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.body).toMatchObject({ sucesso: true, hoje: HOJE, semCargo: [{ mandatoId: 41 }], ateMaximo: "2027-12-31" });
  });
  test("a busca de Quem: o texto vai aparado e cortado em 60; menos de 2 letras não vai ao banco", async () => {
    const r = await chamar({ id: "quem", query: { busca: "  Ana  " }, token: tok.geral() });
    expect([r.status, r.body.lista.length]).toEqual([200, 1]);
    expect(semCargoDb.quem.mock.calls[0][1]).toBe("Ana");
    await chamar({ id: "quem", query: { busca: "x".repeat(90) }, token: tok.geral() });
    expect(semCargoDb.quem.mock.calls[1][1]).toHaveLength(60);
    for (const busca of ["", "a", undefined, ["Ana", "Paulo"]]) {
      const v = await chamar({ id: "quem", query: { busca }, token: tok.geral() });
      expect([v.status, v.body.lista]).toEqual([200, []]);
    }
    expect(semCargoDb.quem).toHaveBeenCalledTimes(2);
  });
  test("GET com um id que não é a busca: 405", async () => {
    expect((await chamar({ id: "41", token: tok.geral() })).status).toBe(405);
  });
});

describe("dar o acesso", () => {
  test("o pedido certo: 201; a camada do banco recebe o pedido limpo (o motivo aparado)", async () => {
    const r = await chamar({ metodo: "POST", token: tok.geral(), corpo: bom({ motivo: "  Ajuda   na importação de Vila Nova.  " }) });
    expect(r.status).toBe(201);
    expect(semCargoDb.dar.mock.calls[0][2]).toEqual({ membroId: 7, perfilCargoId: 3, lugarTipo: "CONGREGACAO", lugarId: 12, fim: `${ANO}-12-31`,
      motivo: "Ajuda na importação de Vila Nova." });
  });
  test("a confirmação passou de 10 minutos: 428 (a casca pede a chave do aparelho), sem ir ao banco", async () => {
    const r = await chamar({ metodo: "POST", token: tok.geral(velho()), corpo: bom() });
    expect([r.status, r.body.confirmarCom]).toEqual([428, "CHAVE"]);
    expect(semCargoDb.dar).not.toHaveBeenCalled();
  });
  test("lixo: 400 sem ir ao banco (quem, o perfil, o lugar, a data e o motivo)", async () => {
    const lixos = [null, [], "texto", bom({ membroId: "abc" }), bom({ membroId: 0 }), bom({ membroId: "7 OR 1=1" }), bom({ perfilCargoId: undefined }),
      bom({ perfilCargoId: -3 }), bom({ lugar: undefined }), bom({ lugar: { tipo: "GLOBAL" } }), bom({ lugar: { tipo: "CONGREGACAO", id: "x" } }),
      bom({ lugar: { tipo: "BAIRRO", id: 3 } }), bom({ fim: undefined }), bom({ fim: "31/12/2027" }), bom({ fim: `${ANO}-02-30` }),
      bom({ fim: `${Number(ANO) + 1}-01-31` }), bom({ fim: "2020-01-01" }), bom({ motivo: undefined }), bom({ motivo: "curto" }), bom({ motivo: "x".repeat(501) }),
      bom({ motivo: 42 })];
    for (const corpo of lixos) {
      const r = await chamar({ metodo: "POST", token: tok.geral(), corpo });
      expect([JSON.stringify(corpo).slice(0, 80), r.status]).toEqual([JSON.stringify(corpo).slice(0, 80), 400]);
    }
    expect(semCargoDb.dar).not.toHaveBeenCalled();
  });
  test("a recusa do banco passa adiante (404 da pessoa que não existe)", async () => {
    const r = await chamar({ metodo: "POST", token: tok.geral(), corpo: bom({ membroId: 404 }) });
    expect([r.status, r.body.mensagem]).toEqual([404, "Pessoa não encontrada."]);
  });
});

describe("tirar o acesso", () => {
  test("o pedido certo: 200 com quem perdeu o acesso; o id vai como número", async () => {
    const r = await chamar({ metodo: "POST", id: "41", token: tok.geral(), corpo: {} });
    expect([r.status, r.body.nome]).toEqual([200, "Ana Paula Reis"]);
    expect(semCargoDb.tirar.mock.calls[0][2]).toBe(41);
  });
  test("o id malformado: 400 sem ir ao banco; o que não existe (ou é cargo): 404; o que já acabou: 409", async () => {
    for (const id of ["abc", "0", "41 OR 1=1", "quem"]) expect((await chamar({ metodo: "POST", id, token: tok.geral(), corpo: {} })).status).toBe(400);
    expect(semCargoDb.tirar).not.toHaveBeenCalled();
    expect((await chamar({ metodo: "POST", id: "404", token: tok.geral(), corpo: {} })).status).toBe(404);
    expect((await chamar({ metodo: "POST", id: "409", token: tok.geral(), corpo: {} })).status).toBe(409);
  });
});

describe("a validação (shared/estrutura.validarSemCargo)", () => {
  test("o máximo é 31/12 do ano de hoje; hoje vale", () => {
    expect(regras.validarSemCargo(bom({ fim: HOJE }), HOJE)).toMatchObject({ fim: HOJE });
    expect(regras.validarSemCargo(bom({ fim: `${ANO}-12-31` }), HOJE).erro).toBeUndefined();
    expect(regras.validarSemCargo(bom({ fim: `${Number(ANO) + 1}-01-01` }), HOJE).erro).toBe(`"Até" precisa ser de hoje a 31/12/${ANO}.`);
  });
  test("a área também vale; a Geral não", () => {
    expect(regras.validarSemCargo(bom({ lugar: { tipo: "AREA", id: "2" } }), HOJE)).toMatchObject({ lugarTipo: "AREA", lugarId: 2 });
    expect(regras.validarSemCargo(bom({ lugar: { tipo: "GLOBAL", id: null } }), HOJE).erro).toBe("Escolha onde: a congregação ou a área.");
  });
});
