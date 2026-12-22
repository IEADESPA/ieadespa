// FASE 10, módulo 3 (Estrutura), fatia 1 — a ROTA de leitura (api/Estrutura): quem pode (a permissão "estrutura"), o 404 igual para o que não existe e
// o que está fora do escopo, o id malformado (400), o 405 e a resposta sem cache. A camada do banco é simulada aqui; o caminho no banco de verdade está
// no roteiro e2e-400 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaDb", () => ({
  inicio: jest.fn(async () => ({ nivel: "local", escopo: "Congregação Vila Nova", congregacoes: [{ id: 2 }], areas: [] })),
  fichaCongregacao: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { congregacao: { id: 2, nome: "Vila Nova" } } : null)),
  fichaArea: jest.fn(async (pool, visao, id) => (String(id) === "1" ? { area: { id: 1, nome: "Área 1" } } : null)),
  candidatos: jest.fn(async () => ({ lista: [{ membroId: 5, nome: "Marcos Vieira" }] })),
  painel: jest.fn(async () => ({ nivel: "local", onde: "em Vila Nova", numeros: { vagos: 1 }, precisa: [] })),
  porNoCargo: jest.fn(async (pool, visao, p) => (p.membroId === 404 ? { erro: { status: 404, body: { sucesso: false, mensagem: "Pessoa não encontrada." } } }
    : { status: 201, body: { sucesso: true, mandatoId: 77 } }))
}));
jest.mock("../estruturaTermoDb", () => ({
  papeisDaGeral: jest.fn(async (pool, membroId) => (membroId === 100 ? ["PRESIDENTE"] : []))
}));

const auth = require("../auth");
const db = require("../estruturaDb");
const termoDb = require("../estruturaTermoDb");
const handler = require("../../Estrutura/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "", id, token, query = {}, corpo } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
beforeEach(() => jest.clearAllMocks());

describe("quem pode", () => {
  test("sem sessão: 401; sem a permissão 'estrutura': 403 — e o banco nem é chamado", async () => {
    expect((await chamar({ acao: "inicio" })).res.status).toBe(401);
    expect((await chamar({ acao: "inicio", token: tok.semEstrutura() })).res.status).toBe(403);
    expect((await chamar({ acao: "congregacoes", id: "2", token: tok.semEstrutura() })).res.status).toBe(403);
    for (const f of Object.values(db)) expect(f).not.toHaveBeenCalled();
    expect(termoDb.papeisDaGeral).not.toHaveBeenCalled();
  });
  test("o início: o nível e o escopo, sem cache; quem não assina termos tem `assinante` null", async () => {
    const c = await chamar({ acao: "inicio", token: tok.local() });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Cache-Control"]).toBe("no-store");
    expect(c.res.body).toMatchObject({ sucesso: true, nivel: "local", escopo: "Congregação Vila Nova", assinante: null });
    expect(termoDb.papeisDaGeral.mock.calls[0][1]).toBe(9);
  });
  test("o início do Presidente: `assinante` PRESIDENTE (o item 'Termos para assinar' do menu)", async () => {
    const c = await chamar({ acao: "inicio", token: tok.geral() });
    expect(c.res.body.assinante).toBe("PRESIDENTE");
  });
  test("a camada do banco recebe a VISÃO da permissão 'estrutura' (não a sessão inteira)", async () => {
    await chamar({ acao: "inicio", token: tok.geral() });
    const visao = db.inicio.mock.calls[0][1];
    expect(visao.permissoes).toEqual(["estrutura"]);
  });
});

describe("a ficha da congregação e a da área", () => {
  test("a que existe e está no escopo: 200 com os dados", async () => {
    const c = await chamar({ acao: "congregacoes", id: "2", token: tok.local() });
    expect(c.res.status).toBe(200);
    expect(c.res.body).toEqual({ sucesso: true, congregacao: { id: 2, nome: "Vila Nova" } });
  });
  test("a que não existe e a que está fora do escopo: o MESMO 404 (a rota não serve de sonda)", async () => {
    const naoExiste = await chamar({ acao: "congregacoes", id: "999", token: tok.local() });
    expect(naoExiste.res.status).toBe(404);
    expect(naoExiste.res.body).toEqual({ sucesso: false, mensagem: "Congregação não encontrada." });
    const area = await chamar({ acao: "areas", id: "7", token: tok.local() });
    expect(area.res.status).toBe(404);
    expect(area.res.body).toEqual({ sucesso: false, mensagem: "Área não encontrada." });
  });
  test("id malformado (texto, zero, negativo, injeção, número grande demais): 400 e o banco não é chamado", async () => {
    for (const id of ["abc", "0", "-1", "1 OR 1=1", "2;DROP TABLE Congregacoes", "99999999999", "1.5", ""]) {
      const c = await chamar({ acao: "congregacoes", id, token: tok.geral() });
      expect(c.res.status).toBe(400);
    }
    expect(db.fichaCongregacao).not.toHaveBeenCalled();
  });
  test("a área: 200 com os dados", async () => {
    const c = await chamar({ acao: "areas", id: "1", token: tok.geral() });
    expect(c.res.status).toBe(200);
    expect(c.res.body.area).toEqual({ id: 1, nome: "Área 1" });
  });
});

describe("o resto", () => {
  test("ação que não existe e método que não é GET: 405", async () => {
    expect((await chamar({ acao: "apagar", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "inicio", token: tok.geral() })).res.status).toBe(405);
  });
  test("o erro do banco não vaza: 500 com a mensagem neutra", async () => {
    db.fichaCongregacao.mockRejectedValueOnce(new Error("Invalid column name 'Segredo'"));
    const c = await chamar({ acao: "congregacoes", id: "2", token: tok.geral() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Segredo|column/);
  });
});

// FASE 10, módulo 3, fatia 3 — pôr no cargo: a rota confere o pedido (sem ir ao banco quando ele é lixo) e devolve o que a camada do banco decidiu
describe("pôr no cargo (POST mandatos) e a busca de quem toma posse (GET candidatos)", () => {
  const HOJE = require("../dataBrasilia").hojeBrasilia();
  const pedido = { cargoId: 4, posicao: 1, lugar: { tipo: "CONGREGACAO", id: 2 }, membroId: 5, inicio: HOJE };
  test("sem sessão 401; sem a permissão 'estrutura' 403; e o banco nem é chamado", async () => {
    expect((await chamar({ metodo: "POST", acao: "mandatos", corpo: pedido })).res.status).toBe(401);
    expect((await chamar({ metodo: "POST", acao: "mandatos", corpo: pedido, token: tok.semEstrutura() })).res.status).toBe(403);
    expect((await chamar({ acao: "candidatos", query: { cargoId: "4", lugarTipo: "CONGREGACAO", lugarId: "2", busca: "Ma" }, token: tok.semEstrutura() })).res.status).toBe(403);
    expect(db.porNoCargo).not.toHaveBeenCalled();
    expect(db.candidatos).not.toHaveBeenCalled();
  });
  test("o pedido certo vai ao banco limpo; o 201 e o 404 do banco voltam como vieram, sem cache", async () => {
    const c = await chamar({ metodo: "POST", acao: "mandatos", corpo: { ...pedido, extra: "<b>" }, token: tok.local() });
    expect(c.res.status).toBe(201);
    expect(c.res.headers["Cache-Control"]).toBe("no-store");
    expect(c.res.body).toEqual({ sucesso: true, mandatoId: 77 });
    expect(db.porNoCargo.mock.calls[0][2]).toEqual({ cargoId: 4, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 2, membroId: 5, inicio: HOJE, fim: `${HOJE.slice(0, 4)}-12-31` });
    const n = await chamar({ metodo: "POST", acao: "mandatos", corpo: { ...pedido, membroId: 404 }, token: tok.local() });
    expect(n.res.status).toBe(404);
    expect(n.res.body.mensagem).toBe("Pessoa não encontrada.");
  });
  test("lixo no corpo: 400 com a mensagem, sem ir ao banco", async () => {
    for (const corpo of [null, "x", [], { ...pedido, cargoId: "abc" }, { ...pedido, inicio: "2001-01-01" }, { ...pedido, lugar: "Vila Nova" }]) {
      const c = await chamar({ metodo: "POST", acao: "mandatos", corpo, token: tok.local() });
      expect(c.res.status).toBe(400);
      expect(typeof c.res.body.mensagem).toBe("string");
    }
    expect(db.porNoCargo).not.toHaveBeenCalled();
  });
  test("a busca: o cargo e o lugar conferidos; a lista do banco", async () => {
    const c = await chamar({ acao: "candidatos", query: { cargoId: "4", lugarTipo: "CONGREGACAO", lugarId: "2", busca: "Ma" }, token: tok.local() });
    expect(c.res.status).toBe(200);
    expect(c.res.body).toEqual({ sucesso: true, lista: [{ membroId: 5, nome: "Marcos Vieira" }] });
    expect(db.candidatos.mock.calls[0][2]).toEqual({ cargoId: 4, lugarTipo: "CONGREGACAO", lugarId: 2, busca: "Ma" });
    // ninguém da congregação com esse nome: a frase de quem é de outra vai junto (só quando o banco a manda)
    db.candidatos.mockResolvedValueOnce({ lista: [], deFora: ["Lia é membro de Monte Sião. Para este cargo, transfira primeiro para Vila Nova."] });
    const fora = await chamar({ acao: "candidatos", query: { cargoId: "4", lugarTipo: "CONGREGACAO", lugarId: "2", busca: "Lia" }, token: tok.local() });
    expect(fora.res.body).toEqual({ sucesso: true, lista: [], deFora: ["Lia é membro de Monte Sião. Para este cargo, transfira primeiro para Vila Nova."] });
    const lixo = await chamar({ acao: "candidatos", query: { cargoId: "x", lugarTipo: "CONGREGACAO", lugarId: "2" }, token: tok.local() });
    expect(lixo.res.status).toBe(400);
    expect(db.candidatos).toHaveBeenCalledTimes(2);
  });
  test("método trocado: 405", async () => {
    expect((await chamar({ metodo: "GET", acao: "mandatos", token: tok.local() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "candidatos", corpo: {}, token: tok.local() })).res.status).toBe(405);
    expect((await chamar({ metodo: "PUT", acao: "mandatos", corpo: pedido, token: tok.local() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "inicio", corpo: {}, token: tok.local() })).res.status).toBe(405);
  });
});

// FASE 10, módulo 3, fatia 7 — o painel da estrutura (r32-painel): só com a permissão "estrutura", a VISÃO dela para o banco, a data de hoje, sem cache
describe("o painel (GET painel)", () => {
  test("sem sessão 401; sem a permissão 'estrutura' 403; o banco nem é chamado", async () => {
    expect((await chamar({ acao: "painel" })).res.status).toBe(401);
    expect((await chamar({ acao: "painel", token: tok.semEstrutura() })).res.status).toBe(403);
    expect(db.painel).not.toHaveBeenCalled();
  });
  test("200 com o painel, a data de hoje (Brasília) e sem cache; o banco recebe a visão e o hoje", async () => {
    const HOJE = require("../dataBrasilia").hojeBrasilia();
    const c = await chamar({ acao: "painel", token: tok.local() });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Cache-Control"]).toBe("no-store");
    expect(c.res.body).toEqual({ sucesso: true, hoje: HOJE, nivel: "local", onde: "em Vila Nova", numeros: { vagos: 1 }, precisa: [] });
    expect(db.painel.mock.calls[0][1].permissoes).toEqual(["estrutura"]);
    expect(db.painel.mock.calls[0][2]).toBe(HOJE);
  });
  test("o painel só se lê (POST 405) e o erro do banco não vaza", async () => {
    expect((await chamar({ metodo: "POST", acao: "painel", corpo: {}, token: tok.local() })).res.status).toBe(405);
    db.painel.mockRejectedValueOnce(new Error("Invalid object name 'EstruturaMandatos'"));
    const c = await chamar({ acao: "painel", token: tok.geral() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/EstruturaMandatos|object/);
  });
});

// o portão da Estrutura (I-2, decisão dele de 15/12/2026): pôr no cargo leva o acesso, então pede a confirmação reforçada, como o perfil e o acesso sem cargo
describe("pôr no cargo pede a confirmação reforçada (428)", () => {
  test("a confirmação passou de 10 minutos: 428, sem ir ao banco", async () => {
    const HOJE = require("../dataBrasilia").hojeBrasilia();
    const velho = auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: { via: "SENHA", em: Date.now() - 11 * 60 * 1000 }, nivel: "CONGREGACAO",
      escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] });
    const c = await chamar({ metodo: "POST", acao: "mandatos", corpo: { cargoId: 4, posicao: 1, lugar: { tipo: "CONGREGACAO", id: 2 }, membroId: 5, inicio: HOJE }, token: velho });
    expect(c.res.status).toBe(428);
    expect(db.porNoCargo).not.toHaveBeenCalled();
  });
});
