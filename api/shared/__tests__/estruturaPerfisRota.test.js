// FASE 10, módulo 3 (Estrutura), F6a — os PERFIS DE ACESSO de cada cargo (r36-perfis): a rota (api/Estrutura, "perfis"). Só a Secretaria Geral vê e muda;
// os módulos são os 3 do lançamento (membros, financeiro, estrutura); salvar pede a confirmação reforçada (428: a casca pede a senha de novo ou a chave).
// "Quem tem este cargo": GET perfis/{cargoId}, a lista de quem está no cargo agora.
// A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro e2e-431 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({}));
jest.mock("../estruturaTermoDb", () => ({ papeisDaGeral: jest.fn(async () => []) }));
jest.mock("../estruturaPerfisDb", () => ({
  perfis: jest.fn(async () => ({ grupos: [{ nivel: "CONGREGACAO", cargos: [{ cargoId: 4, nome: "Tesoureiro", modulos: ["financeiro"], pessoas: 82 }] }] })),
  salvarPerfil: jest.fn(async (pool, visao, cargoId) => (cargoId === 404 ? { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } }
    : { status: 200, body: { sucesso: true, cargo: { cargoId, modulos: ["financeiro"] }, sessoesEncerradas: 3 } })),
  quemTem: jest.fn(async (pool, visao, cargoId) => (cargoId === 404 ? null : { cargo: { cargoId, nome: "Tesoureiro" }, pessoas: [{ nome: "Sueli Rocha" }] }))
}));

const auth = require("../auth");
const perfisDb = require("../estruturaPerfisDb");
const handler = require("../../Estrutura/index.js");

const recente = () => ({ via: "CHAVE", em: Date.now() });
const velho = () => ({ via: "CHAVE", em: Date.now() - 11 * 60 * 1000 });
const tok = {
  geral: (fator = recente()) => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  area: () => auth.reassinarSessao({ membroId: 8, via: "SENHA", fator: recente(), nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: recente(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", id, token, corpo } = {}) {
  const context = { bindingData: { acao: "perfis", id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
beforeEach(() => jest.clearAllMocks());

describe("os perfis de acesso: quem pode", () => {
  test("sem sessão: 401; a congregação e a área: 403 (só a Secretaria Geral cuida dos perfis), e o banco nem é chamado", async () => {
    expect((await chamar({})).status).toBe(401);
    for (const t of [tok.local(), tok.area()]) {
      const g = await chamar({ token: t });
      expect([g.status, g.body.mensagem]).toEqual([403, "Os perfis de acesso, só a Secretaria Geral cuida."]);
      expect((await chamar({ metodo: "POST", id: "4", token: t, corpo: { modulos: ["financeiro"] } })).status).toBe(403);
    }
    expect(perfisDb.perfis).not.toHaveBeenCalled();
    expect(perfisDb.salvarPerfil).not.toHaveBeenCalled();
    expect(perfisDb.quemTem).not.toHaveBeenCalled();
  });
  test("a Geral lê os perfis, sem cache", async () => {
    const r = await chamar({ token: tok.geral() });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.body).toMatchObject({ sucesso: true, grupos: [{ nivel: "CONGREGACAO" }] });
  });
});

describe("salvar o perfil de um cargo", () => {
  test("o pedido certo: a camada do banco recebe o cargo e os módulos na ordem da tela, sem repetir", async () => {
    const r = await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: ["estrutura", "membros"], extra: "<b>" } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, sessoesEncerradas: 3 });
    expect(perfisDb.salvarPerfil.mock.calls[0][2]).toBe(4);
    expect(perfisDb.salvarPerfil.mock.calls[0][3]).toEqual(["membros", "estrutura"]);
  });
  test("nenhum módulo também vale (o cargo fica sem acesso pelo sistema)", async () => {
    expect((await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: [] } })).status).toBe(200);
    expect(perfisDb.salvarPerfil.mock.calls[0][3]).toEqual([]);
  });
  test("lixo: o id malformado, os módulos que não são lista, um módulo fora dos três, repetido ou de outro tipo: 400 sem ir ao banco", async () => {
    const casos = [{ id: "abc", corpo: { modulos: [] } }, { id: "0", corpo: { modulos: [] } }, { id: "4' OR 1=1", corpo: { modulos: [] } },
      { id: "4", corpo: {} }, { id: "4", corpo: { modulos: "financeiro" } }, { id: "4", corpo: { modulos: ["permissoes"] } },
      { id: "4", corpo: { modulos: ["financeiro", "financeiro"] } }, { id: "4", corpo: { modulos: [1] } }, { id: "4", corpo: null },
      { id: "4", corpo: { modulos: ["membros", "financeiro", "estrutura", "membros"] } }];
    for (const c of casos) {
      const r = await chamar({ metodo: "POST", id: c.id, token: tok.geral(), corpo: c.corpo });
      expect([c.id, r.status]).toEqual([c.id, 400]);
    }
    expect(perfisDb.salvarPerfil).not.toHaveBeenCalled();
  });
  test("as despesas (#137): 'despesas' (cadastra) ou 'despesas_ver' (só vê) entram, depois dos três, na ordem da tela", async () => {
    expect((await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: ["despesas", "financeiro"] } })).status).toBe(200);
    expect(perfisDb.salvarPerfil.mock.calls[0][3]).toEqual(["financeiro", "despesas"]);
    expect((await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: ["despesas_ver", "membros", "estrutura", "financeiro"] } })).status).toBe(200);
    expect(perfisDb.salvarPerfil.mock.calls[1][3]).toEqual(["membros", "financeiro", "estrutura", "despesas_ver"]);
  });
  test("as despesas: os dois juntos (cadastra e só vê) é lixo: 400 sem ir ao banco", async () => {
    const r = await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: ["despesas", "despesas_ver"] } });
    expect(r.status).toBe(400);
    expect(perfisDb.salvarPerfil).not.toHaveBeenCalled();
  });
  test("os totais do Financeiro (#330) entram depois dos três; com o Financeiro inteiro junto: 400 sem ir ao banco", async () => {
    expect((await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: ["despesas_ver", "fin_totais", "estrutura"] } })).status).toBe(200);
    expect(perfisDb.salvarPerfil.mock.calls[0][3]).toEqual(["estrutura", "fin_totais", "despesas_ver"]);
    perfisDb.salvarPerfil.mockClear();
    expect((await chamar({ metodo: "POST", id: "4", token: tok.geral(), corpo: { modulos: ["financeiro", "fin_totais"] } })).status).toBe(400);
    expect(perfisDb.salvarPerfil).not.toHaveBeenCalled();
  });
  test("a confirmação passou de 10 minutos: 428 (a casca pede a confirmação), sem ir ao banco", async () => {
    const r = await chamar({ metodo: "POST", id: "4", token: tok.geral(velho()), corpo: { modulos: ["financeiro"] } });
    expect(r.status).toBe(428);
    expect(r.body).toMatchObject({ precisaFator: true, confirmarCom: "SENHA" });
    expect(perfisDb.salvarPerfil).not.toHaveBeenCalled();
  });
  test("o cargo que não existe: a resposta da camada do banco (404)", async () => {
    const r = await chamar({ metodo: "POST", id: "404", token: tok.geral(), corpo: { modulos: ["financeiro"] } });
    expect([r.status, r.body.mensagem]).toEqual([404, "Cargo não encontrado."]);
  });
  test("POST sem id: 405", async () => {
    expect((await chamar({ metodo: "POST", token: tok.geral(), corpo: { modulos: [] } })).status).toBe(405);
  });
});

describe("quem tem este cargo", () => {
  test("a Geral vê a lista do cargo; o cargo que não existe é 404; o id malformado, 400 sem ir ao banco", async () => {
    const r = await chamar({ id: "4", token: tok.geral() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, cargo: { cargoId: 4 }, pessoas: [{ nome: "Sueli Rocha" }] });
    expect((await chamar({ id: "404", token: tok.geral() })).status).toBe(404);
    perfisDb.quemTem.mockClear();
    expect((await chamar({ id: "x1", token: tok.geral() })).status).toBe(400);
    expect(perfisDb.quemTem).not.toHaveBeenCalled();
  });
});
