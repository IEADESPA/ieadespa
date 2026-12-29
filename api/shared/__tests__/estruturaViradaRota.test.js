// FASE 10, módulo 3 (Estrutura) — A VIRADA DO ANO DA GERAL (r33-posse "virada"): a rota (api/Estrutura, "virada"). Só a Secretaria Geral; o resto recebe
// o mesmo 403 (com o mandato que existe e o que não existe); o lixo para antes do banco. A camada do banco é simulada aqui; o caminho no banco de verdade
// está no roteiro e2e-437 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({}));
jest.mock("../estruturaAcessosDb", () => ({}));
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } };
jest.mock("../estruturaViradaDb", () => ({
  virada: jest.fn(async () => ({ ano: 2027, deAno: 2026, numeros: {}, areas: [], pastores: { linhas: [] } })),
  marcar: jest.fn(async (pool, visao, id) => (id === 404 ? NAO_ACHOU : { status: 200, body: { sucesso: true, mandatoId: id } })),
  mandar: jest.fn(async () => ({ status: 201, body: { sucesso: true, mandados: 2 } }))
}));

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const viradaDb = require("../estruturaViradaDb");
const handler = require("../../Estrutura/index.js");

// a Geral confirma com a chave do aparelho (o Mandar pede a confirmação reforçada: o portão, I-2)
const recente = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: recente(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  area: () => auth.reassinarSessao({ membroId: 8, via: "SENHA", fator: recente(), nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", id, token, corpo } = {}) {
  const context = { bindingData: { acao: "virada", id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const anoQueVem = () => Number(hojeBrasilia().slice(0, 4)) + 1;
beforeEach(() => jest.clearAllMocks());

describe("quem pode", () => {
  test("sem sessão: 401; sem a Estrutura: 403; a área e o local: o mesmo 403, com o mandato que existe e o que não existe; o banco nem é chamado", async () => {
    expect((await chamar({})).status).toBe(401);
    expect((await chamar({ token: tok.semEstrutura() })).status).toBe(403);
    for (const t of [tok.area(), tok.local()]) {
      const respostas = [await chamar({ token: t }), await chamar({ metodo: "POST", token: t, corpo: { ano: anoQueVem(), mandatos: [5] } }),
        await chamar({ metodo: "POST", id: "5", token: t, corpo: { continua: false } }), await chamar({ metodo: "POST", id: "404", token: t, corpo: { continua: false } })];
      expect(respostas.map((r) => [r.status, r.body.mensagem])).toEqual(Array(4).fill([403, "A virada do ano, só a Secretaria Geral faz."]));
    }
    expect(viradaDb.virada).not.toHaveBeenCalled();
    expect(viradaDb.marcar).not.toHaveBeenCalled();
    expect(viradaDb.mandar).not.toHaveBeenCalled();
  });
  test("a Geral: a tela, sem cache, com o hoje", async () => {
    const r = await chamar({ token: tok.geral() });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.body).toMatchObject({ sucesso: true, ano: 2027, hoje: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(viradaDb.virada.mock.calls[0][1]).toBe(hojeBrasilia());
  });
  test("GET com id: 405", async () => {
    expect((await chamar({ id: "5", token: tok.geral() })).status).toBe(405);
  });
});

describe("a marca (continua / não continua)", () => {
  test("lixo no id: 400 sem ir ao banco", async () => {
    for (const id of ["", "abc", "0", "-3", "2.5", "5' OR 1=1", "99999999999"]) {
      expect([id, (await chamar({ metodo: "POST", id, token: tok.geral(), corpo: { continua: false } })).status]).toEqual([id, 400]);
    }
    expect(viradaDb.marcar).not.toHaveBeenCalled();
  });
  test("lixo no corpo: 400 sem ir ao banco", async () => {
    for (const corpo of [undefined, null, {}, { continua: "false" }, { continua: 0 }, [false], "continua"]) {
      const r = await chamar({ metodo: "POST", id: "5", token: tok.geral(), corpo });
      expect([JSON.stringify(corpo), r.status]).toEqual([JSON.stringify(corpo), 400]);
    }
    expect(viradaDb.marcar).not.toHaveBeenCalled();
  });
  test("o id vai como número, com a marca; o que não existe: 404", async () => {
    const r = await chamar({ metodo: "POST", id: "5", token: tok.geral(), corpo: { continua: false } });
    expect([r.status, r.body.mandatoId]).toEqual([200, 5]);
    expect(viradaDb.marcar.mock.calls[0].slice(2, 4)).toEqual([5, false]);
    expect((await chamar({ metodo: "POST", id: "404", token: tok.geral(), corpo: { continua: true } })).body).toEqual(NAO_ACHOU.erro.body);
  });
});

describe("Mandar os termos", () => {
  test("lixo no corpo (o ano errado, a lista vazia, repetida ou com lixo): 400 sem ir ao banco", async () => {
    const ano = anoQueVem();
    for (const corpo of [undefined, null, {}, [], { ano: ano - 1, mandatos: [5] }, { ano, mandatos: [] }, { ano, mandatos: [5, 5] }, { ano, mandatos: ["5; DROP TABLE x"] },
      { ano: `${ano}`, mandatos: [5] }]) {
      const r = await chamar({ metodo: "POST", token: tok.geral(), corpo });
      expect([JSON.stringify(corpo), r.status]).toEqual([JSON.stringify(corpo), 400]);
    }
    expect(viradaDb.mandar).not.toHaveBeenCalled();
  });
  test("o pedido certo vai ao banco com o ano e a lista", async () => {
    const r = await chamar({ metodo: "POST", token: tok.geral(), corpo: { ano: anoQueVem(), mandatos: [5, 9] } });
    expect([r.status, r.body.mandados]).toEqual([201, 2]);
    expect(viradaDb.mandar.mock.calls[0][2]).toEqual({ ano: anoQueVem(), mandatos: [5, 9] });
  });
  test("a falha do banco: 500 com a mensagem do Mandar, sem o erro de dentro", async () => {
    viradaDb.mandar.mockRejectedValueOnce(new Error("deadlock 1205 na tabela X"));
    const r = await chamar({ metodo: "POST", token: tok.geral(), corpo: { ano: anoQueVem(), mandatos: [5] } });
    expect([r.status, r.body.mensagem]).toEqual([500, "Não deu para mandar os termos agora. Tente de novo em instantes."]);
  });
});

// o portão da Estrutura (I-2, decisão dele de 15/12/2026): "Mandar os termos" põe nos cargos do ano que vem, então pede a confirmação reforçada; marcar, não
describe("mandar os termos da virada pede a confirmação reforçada (428)", () => {
  test("a confirmação passou de 10 minutos: o Mandar 428, sem ir ao banco; o marcar continua", async () => {
    const velho = auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: { via: "CHAVE", em: Date.now() - 11 * 60 * 1000 }, nivel: "GLOBAL",
      escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] });
    expect((await chamar({ metodo: "POST", token: velho, corpo: { ano: anoQueVem(), mandatos: [5, 9] } })).status).toBe(428);
    expect(viradaDb.mandar).not.toHaveBeenCalled();
    expect((await chamar({ metodo: "POST", id: "5", token: velho, corpo: { continua: false } })).status).not.toBe(428);
  });
});
