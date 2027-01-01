// FASE 10, módulo 3 (Estrutura), F10 — a ROTA das áreas, dos números e das congregações (api/EstruturaIgrejas; desenho aprovado r35-igrejas): quem
// pode (a permissão "estrutura"; as áreas e os números e a congregação nova só a Geral), o lixo (400 sem ir ao banco), o 405, a resposta sem cache e o
// erro sem detalhe. A camada do banco é simulada aqui; o caminho no banco de verdade (a senha, o número, a corrida, as sessões que caem, a congregação de
// fora e a que não existe com a MESMA resposta) está no roteiro e2e-412 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
const NAO = { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } };
jest.mock("../estruturaIgrejasDb", () => ({
  areasDaGeral: jest.fn(async () => ({ numeros: { areas: 9, congregacoes: 45, proximo: 46 }, areas: [] })),
  formNova: jest.fn(async () => ({ areas: [], proximoNumero: 46, pontos: [] })),
  criarCongregacao: jest.fn(async () => ({ status: 201, body: { sucesso: true, congregacaoId: 46 } })),
  formPonto: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { congregacao: { id: 2, nome: "Vila Nova" }, pontos: [] } : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } })),
  buscarResponsavel: jest.fn(async () => ({ pessoas: [] })),
  salvarPonto: jest.fn(async () => ({ status: 201, body: { sucesso: true, pontoId: 9 } })),
  avisosDaArea: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { novas: [] } : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } }))
}));

const NAO_AREA = { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } };
jest.mock("../estruturaAreasDb", () => ({
  buscarPastor: jest.fn(async () => ({ pessoas: [] })),
  formAreaNova: jest.fn(async () => ({ proximoNumero: 13, congregacoes: [] })),
  criarArea: jest.fn(async () => ({ status: 201, body: { sucesso: true, areaId: 13 } })),
  formTroca: jest.fn(async (pool, id) => (String(id) === "5" ? { area: { id: 5 }, pastor: null, marcada: null } : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } })),
  trocarPastor: jest.fn(async () => ({ status: 201, body: { sucesso: true, mandatoId: 9 } })),
  trocaDaCongregacao: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { troca: null } : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } })),
  moverDeArea: jest.fn()
}));

jest.mock("../estruturaMudancasDb", () => {
  const nao = () => ({ erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } });
  return {
    formMudar: jest.fn(async (pool, id) => (String(id) === "30" ? { congregacao: { id: 30, nome: "Recanto" }, areas: [], marcada: null } : nao())),
    marcarMudanca: jest.fn(async () => ({ status: 201, body: { sucesso: true, mudancaId: 1, aplicada: false } })),
    formJuntar: jest.fn(async (pool, id) => (String(id) === "12" ? { congregacao: { id: 12, nome: "Monte Sião" }, recebem: [], numeracao: [] } : nao())),
    marcarFechamento: jest.fn(async () => ({ status: 201, body: { sucesso: true, mudancaId: 2, aplicada: false } })),
    desmarcar: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
    chegaram: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { chegada: null } : nao())),
    chegandoNaArea: jest.fn(async () => [{ id: 30, nome: "Recanto", numero: 30, em: "2027-03-01", de: "Área 5", dirigente: null }]),
    aplicarMudancas: jest.fn()
  };
});

jest.mock("../estruturaReabrirDb", () => ({
  formReabrir: jest.fn(async (pool, id) => (String(id) === "31" ? { congregacao: { id: 31, nome: "Monte Belo", numero: 31 }, areas: [], pontos: [] }
    : { erro: { status: 404, body: { sucesso: false, mensagem: "Não encontrado." } } })),
  reabrir: jest.fn(async () => ({ status: 200, body: { sucesso: true, nome: "Monte Belo", numero: 31 } }))
}));

const auth = require("../auth");
const db = require("../estruturaIgrejasDb");
const dbAreas = require("../estruturaAreasDb");
const dbMud = require("../estruturaMudancasDb");
const dbReabrir = require("../estruturaReabrirDb");
const handler = require("../../EstruturaIgrejas/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  area: () => auth.reassinarSessao({ membroId: 50, via: "SENHA", fator: fator(), nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "", id, token, corpo, query = {} } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
const chamadas = () => [...Object.values(db), ...Object.values(dbAreas), ...Object.values(dbMud), ...Object.values(dbReabrir)].reduce((n, f) => n + f.mock.calls.length, 0);
beforeEach(() => jest.clearAllMocks());

describe("quem pode", () => {
  test("sem sessão: 401; sem a permissão 'estrutura': 403 — e o banco nem é chamado", async () => {
    expect((await chamar({ acao: "areas" })).res.status).toBe(401);
    expect((await chamar({ acao: "ponto", id: "2" })).res.status).toBe(401);
    expect((await chamar({ acao: "areas", token: tok.semEstrutura() })).res.status).toBe(403);
    expect((await chamar({ metodo: "POST", acao: "ponto", id: "2", token: tok.semEstrutura(), corpo: {} })).res.status).toBe(403);
    expect(chamadas()).toBe(0);
  });
  test("as áreas e os números e a congregação nova: só a Geral (a área e o local recebem 403 sem ir ao banco)", async () => {
    for (const token of [tok.local(), tok.area()]) {
      for (const [metodo, acao] of [["GET", "areas"], ["GET", "nova"], ["POST", "nova"]]) {
        const c = await chamar({ metodo, acao, token, corpo: { nome: "Nova Carajás", senha: "x" } });
        expect([acao, c.res.status]).toEqual([acao, 403]);
      }
    }
    expect(chamadas()).toBe(0);
    const g = await chamar({ acao: "areas", token: tok.geral() });
    expect(g.res.status).toBe(200);
    expect(g.res.headers["Cache-Control"]).toBe("no-store");
    expect(g.res.body).toMatchObject({ sucesso: true, numeros: { proximo: 46 } });
    const n = await chamar({ metodo: "POST", acao: "nova", token: tok.geral(), corpo: { nome: "Nova Carajás", areaId: 2, abertaEm: "2027-02-07", senha: "x" } });
    expect(n.res.status).toBe(201);
    expect(db.criarCongregacao.mock.calls[0][1].membroId).toBe(100);
    expect(db.criarCongregacao.mock.calls[0][2]).toEqual({ nome: "Nova Carajás", areaId: 2, abertaEm: "2027-02-07", senha: "x" });
  });
  test("o ponto de culto: a congregação no alcance, 200; a de fora e a que não existe, a MESMA resposta", async () => {
    const ok = await chamar({ acao: "ponto", id: "2", token: tok.local() });
    expect(ok.res.status).toBe(200);
    expect(ok.res.body).toMatchObject({ sucesso: true, congregacao: { id: 2 } });
    const a = await chamar({ acao: "ponto", id: "999", token: tok.local() });
    const b = await chamar({ acao: "ponto", id: "3", token: tok.local() });
    expect(a.res.status).toBe(404);
    expect(b.res.body).toEqual(a.res.body);
    const s = await chamar({ metodo: "POST", acao: "ponto", id: "2", token: tok.local(), corpo: { bairroId: 4, dia: 2, hora: "19:30", responsavelMembroId: 7 } });
    expect(s.res.status).toBe(201);
    expect(db.salvarPonto.mock.calls[0].slice(2, 4)).toEqual([2, { bairroId: 4, dia: 2, hora: "19:30", responsavelMembroId: 7 }]);
    expect(db.salvarPonto.mock.calls[0][4]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  test("a busca do responsável leva o texto da busca (?q=) e o id da congregação", async () => {
    const r = await chamar({ acao: "responsavel", id: "2", token: tok.local(), query: { q: "Otá" } });
    expect(r.res.status).toBe(200);
    expect(db.buscarResponsavel.mock.calls[0].slice(2)).toEqual([2, "Otá"]);
    await chamar({ acao: "responsavel", id: "2", token: tok.local(), query: { q: ["a", "b"] } });
    expect(db.buscarResponsavel.mock.calls[1][3]).toBe("");
  });
  test("o aviso da área: a área no alcance, 200 (com a congregação que chega numa mudança marcada, r35MuArea); a de fora e a que não existe, 404 igual", async () => {
    const ok = await chamar({ acao: "area", id: "2", token: tok.area() });
    expect(ok.res.status).toBe(200);
    expect(ok.res.body.chegando).toEqual([{ id: 30, nome: "Recanto", numero: 30, em: "2027-03-01", de: "Área 5", dirigente: null }]);
    expect(dbMud.chegandoNaArea.mock.calls[0].slice(1)).toEqual([2, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)]);
    const a = await chamar({ acao: "area", id: "8", token: tok.area() });
    expect(a.res.status).toBe(404);
    expect(a.res.body).toEqual({ sucesso: false, mensagem: "Não encontrado." });
    expect(dbMud.chegandoNaArea).toHaveBeenCalledTimes(1);
  });
});

describe("o lixo não passa", () => {
  test("id malformado: 400 sem ir ao banco", async () => {
    for (const id of ["abc", "1;DROP TABLE Congregacoes", "-1", "0", "1.5", "99999999999"]) {
      expect([id, (await chamar({ acao: "ponto", id, token: tok.local() })).res.status]).toEqual([id, 400]);
      expect([id, (await chamar({ acao: "area", id, token: tok.area() })).res.status]).toEqual([id, 400]);
      expect([id, (await chamar({ acao: "responsavel", id, token: tok.local(), query: { q: "Ana" } })).res.status]).toEqual([id, 400]);
      expect([id, (await chamar({ metodo: "POST", acao: "ponto", id, token: tok.local(), corpo: { bairroId: 4 } })).res.status]).toEqual([id, 400]);
    }
    expect(chamadas()).toBe(0);
  });
  test("corpo que não é objeto: 400 sem ir ao banco", async () => {
    for (const corpo of [undefined, null, "x", 5, [], [{ nome: "x" }]]) {
      expect((await chamar({ metodo: "POST", acao: "nova", token: tok.geral(), corpo })).res.status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "ponto", id: "2", token: tok.local(), corpo })).res.status).toBe(400);
    }
    expect(chamadas()).toBe(0);
  });
  test("rota que não existe e método errado: 405 (depois da sessão)", async () => {
    expect((await chamar({ acao: "apagar", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "DELETE", acao: "areas", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "areas", token: tok.geral(), corpo: {} })).res.status).toBe(405);
    expect((await chamar({ acao: "apagar" })).res.status).toBe(401);
    expect(chamadas()).toBe(0);
  });
  test("o erro do banco não vaza: 500 com mensagem simples", async () => {
    db.areasDaGeral.mockRejectedValueOnce(new Error("Login failed for user 'sa' at 10.0.0.1"));
    const c = await chamar({ acao: "areas", token: tok.geral() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Login|10\.0|sa'/);
    db.criarCongregacao.mockRejectedValueOnce(new Error("Violation of PRIMARY KEY in dbo.Congregacoes"));
    const p = await chamar({ metodo: "POST", acao: "nova", token: tok.geral(), corpo: { nome: "x" } });
    expect(p.res.status).toBe(500);
    expect(JSON.stringify(p.res.body)).not.toMatch(/PRIMARY|dbo/);
  });
});

describe("a área nova e trocar o pastor de área (r36-area)", () => {
  test("só a Geral: a área e o local recebem 403 sem ir ao banco", async () => {
    for (const token of [tok.local(), tok.area()]) {
      for (const [metodo, acao, id] of [["GET", "pastor"], ["GET", "area-nova"], ["POST", "area-nova"], ["GET", "trocar-pastor", "5"], ["POST", "trocar-pastor", "5"]]) {
        const c = await chamar({ metodo, acao, id, token, corpo: { nome: "Área 13", senha: "x" }, query: { q: "Otá" } });
        expect([acao, metodo, c.res.status]).toEqual([acao, metodo, 403]);
      }
    }
    expect(chamadas()).toBe(0);
  });
  // a posse do pastor não manda link nem mexe na senha (decisão final de 08/12): a rota não passa nada além do pedido
  test("a Geral: a busca do pastor (?q=), o formulário, criar a área e trocar o pastor (sem link de senha)", async () => {
    const b = await chamar({ acao: "pastor", token: tok.geral(), query: { q: "Otávio" } });
    expect(b.res.status).toBe(200);
    expect(dbAreas.buscarPastor.mock.calls[0][1]).toBe("Otávio");
    expect(dbAreas.buscarPastor.mock.calls[0][2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const f = await chamar({ acao: "area-nova", token: tok.geral() });
    expect(f.res.status).toBe(200);
    expect(f.res.body).toMatchObject({ sucesso: true, proximoNumero: 13 });
    const corpo = { nome: "Área 13", pastorMembroId: 41, congregacaoIds: [40, 42], senha: "x" };
    const n = await chamar({ metodo: "POST", acao: "area-nova", token: tok.geral(), corpo });
    expect(n.res.status).toBe(201);
    expect(dbAreas.criarArea.mock.calls[0][1].membroId).toBe(100);
    expect(dbAreas.criarArea.mock.calls[0][2]).toEqual(corpo);
    expect(dbAreas.criarArea.mock.calls[0]).toHaveLength(4);
    const t = await chamar({ metodo: "POST", acao: "trocar-pastor", id: "5", token: tok.geral(), corpo: { membroId: 77, desde: "2027-03-01", decididoPor: "a Presidência", senha: "x" } });
    expect(t.res.status).toBe(201);
    expect(dbAreas.trocarPastor.mock.calls[0][2]).toBe(5);
    expect(dbAreas.trocarPastor.mock.calls[0][3]).toEqual({ membroId: 77, desde: "2027-03-01", decididoPor: "a Presidência", senha: "x" });
    expect(dbAreas.trocarPastor.mock.calls[0]).toHaveLength(5);
  });
  test("o formulário da troca: a área que não existe, 404", async () => {
    expect((await chamar({ acao: "trocar-pastor", id: "5", token: tok.geral() })).res.status).toBe(200);
    expect((await chamar({ acao: "trocar-pastor", id: "8", token: tok.geral() })).res.status).toBe(404);
  });
  test("a troca marcada na ficha: a congregação no alcance, 200; a de fora e a que não existe, 404 igual", async () => {
    expect((await chamar({ acao: "troca", id: "2", token: tok.local() })).res.status).toBe(200);
    const a = await chamar({ acao: "troca", id: "3", token: tok.local() });
    expect(a.res.status).toBe(404);
    expect(a.res.body).toEqual(NAO_AREA.erro.body);
  });
  test("o lixo: id malformado e corpo que não é objeto, 400 sem ir ao banco", async () => {
    for (const id of ["abc", "-1", "0", "1.5", "99999999999"]) {
      expect((await chamar({ acao: "trocar-pastor", id, token: tok.geral() })).res.status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "trocar-pastor", id, token: tok.geral(), corpo: { membroId: 7 } })).res.status).toBe(400);
      expect((await chamar({ acao: "troca", id, token: tok.local() })).res.status).toBe(400);
    }
    for (const corpo of [undefined, null, "x", 5, []]) {
      expect((await chamar({ metodo: "POST", acao: "area-nova", token: tok.geral(), corpo })).res.status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "trocar-pastor", id: "5", token: tok.geral(), corpo })).res.status).toBe(400);
    }
    expect(chamadas()).toBe(0);
  });
});

describe("reabrir a congregação fechada (#277)", () => {
  const corpo = { areaId: 2, em: "2027-01-01", endereco: "Rua A, 1", bairroId: 4, motivo: "Voltou", senha: "x" };
  test("só a Geral: sem sessão 401; a área, o local e quem não tem a permissão, 403, sem ir ao banco", async () => {
    for (const metodo of ["GET", "POST"]) {
      expect((await chamar({ metodo, acao: "reabrir", id: "31", corpo })).res.status).toBe(401);
      for (const token of [tok.local(), tok.area(), tok.semEstrutura()]) expect((await chamar({ metodo, acao: "reabrir", id: "31", token, corpo })).res.status).toBe(403);
    }
    expect(chamadas()).toBe(0);
  });
  test("a Geral: o formulário (sem cache), o ato com quem faz, o id e o corpo; a que não está fechada, 404", async () => {
    const f = await chamar({ acao: "reabrir", id: "31", token: tok.geral() });
    expect(f.res.status).toBe(200);
    expect(f.res.headers["Cache-Control"]).toBe("no-store");
    expect(f.res.body).toMatchObject({ sucesso: true, congregacao: { numero: 31 } });
    expect((await chamar({ acao: "reabrir", id: "8", token: tok.geral() })).res.status).toBe(404);
    const r = await chamar({ metodo: "POST", acao: "reabrir", id: "31", token: tok.geral(), corpo });
    expect(r.res.status).toBe(200);
    expect(dbReabrir.reabrir.mock.calls[0][1].membroId).toBe(100);
    expect(dbReabrir.reabrir.mock.calls[0].slice(2, 4)).toEqual([31, corpo]);
  });
  test("o lixo: id malformado e corpo que não é objeto, 400 sem ir ao banco", async () => {
    for (const id of ["abc", "1;DROP TABLE Congregacoes", "-1", "0", "99999999999"]) expect((await chamar({ metodo: "POST", acao: "reabrir", id, token: tok.geral(), corpo })).res.status).toBe(400);
    for (const ruim of [undefined, null, "x", 5, []]) expect((await chamar({ metodo: "POST", acao: "reabrir", id: "31", token: tok.geral(), corpo: ruim })).res.status).toBe(400);
    expect(chamadas()).toBe(0);
  });
});

describe("mudar de área, fechar ou juntar (r35-mudar)", () => {
  const ATOS_DA_GERAL = [["GET", "mudar", "30"], ["POST", "mudar", "30"], ["GET", "juntar", "12"], ["POST", "juntar", "12"], ["POST", "desmarcar", "12"]];
  test("só a Geral: a área e o local recebem 403 sem ir ao banco", async () => {
    for (const token of [tok.local(), tok.area()]) {
      for (const [metodo, acao, id] of ATOS_DA_GERAL) {
        const c = await chamar({ metodo, acao, id, token, corpo: { areaId: 5, desde: "2027-03-01", senha: "x" } });
        expect([acao, metodo, c.res.status]).toEqual([acao, metodo, 403]);
      }
    }
    expect(chamadas()).toBe(0);
  });
  test("a Geral: os formulários, marcar a mudança, marcar o fechamento e desmarcar (com o id, o corpo, o dia e a sessão de quem faz)", async () => {
    const f = await chamar({ acao: "mudar", id: "30", token: tok.geral() });
    expect(f.res.status).toBe(200);
    expect(f.res.headers["Cache-Control"]).toBe("no-store");
    expect(f.res.body).toMatchObject({ sucesso: true, congregacao: { id: 30 } });
    expect(dbMud.formMudar.mock.calls[0][1]).toBe(30);
    const corpo = { areaId: 5, desde: "2027-03-01", motivo: "Do outro lado da PA-275.", senha: "x" };
    const m = await chamar({ metodo: "POST", acao: "mudar", id: "30", token: tok.geral(), corpo });
    expect(m.res.status).toBe(201);
    expect(dbMud.marcarMudanca.mock.calls[0][1].membroId).toBe(100);
    expect(dbMud.marcarMudanca.mock.calls[0].slice(2, 4)).toEqual([30, corpo]);
    expect(dbMud.marcarMudanca.mock.calls[0][4]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await chamar({ acao: "juntar", id: "12", token: tok.geral() })).res.body).toMatchObject({ sucesso: true, congregacao: { id: 12 } });
    const j = await chamar({ metodo: "POST", acao: "juntar", id: "12", token: tok.geral(), corpo: { recebeId: 7, em: "2027-02-28", senha: "x" } });
    expect(j.res.status).toBe(201);
    expect(dbMud.marcarFechamento.mock.calls[0].slice(2, 4)).toEqual([12, { recebeId: 7, em: "2027-02-28", senha: "x" }]);
    const d = await chamar({ metodo: "POST", acao: "desmarcar", id: "12", token: tok.geral(), corpo: {} });
    expect(d.res.status).toBe(200);
    expect(dbMud.desmarcar.mock.calls[0][2]).toBe(12);
  });
  test("a congregação que não existe (ou já fechou): 404", async () => {
    expect((await chamar({ acao: "mudar", id: "31", token: tok.geral() })).res.status).toBe(404);
    expect((await chamar({ acao: "juntar", id: "31", token: tok.geral() })).res.status).toBe(404);
  });
  test("os que chegaram (r35MuLocal): a congregação no alcance, 200; a de fora e a que não existe, 404 igual", async () => {
    expect((await chamar({ acao: "chegaram", id: "2", token: tok.local() })).res.status).toBe(200);
    expect(dbMud.chegaram.mock.calls[0][1].membroId).toBe(9);
    const a = await chamar({ acao: "chegaram", id: "3", token: tok.local() });
    expect(a.res.status).toBe(404);
    expect(a.res.body).toEqual({ sucesso: false, mensagem: "Não encontrado." });
  });
  test("o lixo: id malformado e corpo que não é objeto, 400 sem ir ao banco", async () => {
    for (const id of ["abc", "1;DROP TABLE Congregacoes", "-1", "0", "1.5", "99999999999"]) {
      for (const [metodo, acao] of [["GET", "mudar"], ["POST", "mudar"], ["GET", "juntar"], ["POST", "juntar"], ["POST", "desmarcar"]]) {
        expect([acao, id, (await chamar({ metodo, acao, id, token: tok.geral(), corpo: { areaId: 5 } })).res.status]).toEqual([acao, id, 400]);
      }
      expect((await chamar({ acao: "chegaram", id, token: tok.local() })).res.status).toBe(400);
    }
    for (const corpo of [undefined, null, "x", 5, []]) {
      for (const acao of ["mudar", "juntar", "desmarcar"]) expect((await chamar({ metodo: "POST", acao, id: "12", token: tok.geral(), corpo })).res.status).toBe(400);
    }
    expect((await chamar({ metodo: "POST", acao: "chegaram", id: "2", token: tok.geral(), corpo: {} })).res.status).toBe(405);
    expect((await chamar({ acao: "desmarcar", id: "2", token: tok.geral() })).res.status).toBe(405);
    expect(chamadas()).toBe(0);
  });
});

// decisão dele de 30/12/2026: congregação não se exclui; o registro das filiais fica
test("excluir e trazer de volta não existem: 405 até para a Geral, sem ir ao banco; sem sessão, 401; sem a Estrutura, 403", async () => {
  for (const [metodo, acao] of [["GET", "excluir"], ["POST", "excluir"], ["DELETE", "excluir"], ["POST", "trazer"], ["DELETE", "areas"]]) {
    const pedido = { metodo, acao, id: "12", corpo: { senha: "x" } };
    expect((await chamar({ ...pedido, token: tok.geral() })).res.status).toBe(405);
    expect((await chamar(pedido)).res.status).toBe(401);
    expect((await chamar({ ...pedido, token: tok.semEstrutura() })).res.status).toBe(403);
  }
  expect(chamadas()).toBe(0);
});
