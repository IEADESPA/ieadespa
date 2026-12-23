// FASE 10, módulo 3 (Estrutura), F8 — a ROTA da agenda (api/EstruturaAgenda): quem pode (a permissão "estrutura"; a agenda padrão, as ceias gerais e a
// resposta aos pedidos só a Geral), o 404 igual para a congregação que não existe e a que está fora do escopo, o lixo (400 sem ir ao banco), o 405 e a
// resposta sem cache. A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro e2e-410 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
jest.mock("../estruturaAgendaDb", () => ({
  agendaPadrao: jest.fn(async () => ({ rascunho: false, semana: [], mudancas: [] })),
  lerCeias: jest.fn(async () => [{ ceiaId: 1, sabado: "2027-02-27" }]),
  pedidosDaGeral: jest.fn(async () => ({ pedidos: [], acrescentadosDaSemana: [] })),
  cultosDaCongregacao: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { congregacao: { id: 2, nome: "Vila Nova" } } : null)),
  cultosDaArea: jest.fn(async (pool, visao, id) => (String(id) === "1" ? { area: { id: 1, nome: "Área 1" }, congregacoes: [] } : null)),
  salvarCulto: jest.fn(async () => ({ status: 201, body: { sucesso: true, chave: "x" } })),
  tirarCulto: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  salvarDomingos: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  mandar: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  marcarCeia: jest.fn(async () => ({ status: 201, body: { sucesso: true } })),
  desmarcarCeia: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  responder: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  conferir: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { status: 200, body: { sucesso: true } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } } })),
  pedir: jest.fn(async () => ({ status: 201, body: { sucesso: true } })),
  acrescentar: jest.fn(async () => ({ status: 201, body: { sucesso: true } })),
  mudarAcrescentado: jest.fn(async () => ({ status: 200, body: { sucesso: true } })),
  formEndereco: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { bairroId: 4, mapsUrl: null, podeMudarLink: false } : null))
}));
// o pedido de mudança do endereço (#222): fora da Geral, o endereço só se SUGERE
jest.mock("../estruturaEnderecoPedidosDb", () => ({
  mudarEndereco: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { status: 200, body: { sucesso: true } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } } })),
  pedir: jest.fn(async (pool, visao, id) => (String(id) === "2" ? { status: 201, body: { sucesso: true, pedidoId: 9 } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } } })),
  responder: jest.fn(async () => ({ status: 200, body: { sucesso: true, estado: "ACEITO" } })),
  pendentes: jest.fn(async () => [{ id: 9 }]),
  daCongregacao: jest.fn(async () => ({ pedido: null, recusa: null }))
}));
const endDb = require("../estruturaEnderecoPedidosDb");
// a regra das ceias gerais (r36-agenda, 08/12)
jest.mock("../estruturaCeiaRegraDb", () => ({ salvarRegra: jest.fn(async () => ({ status: 201, body: { sucesso: true, entraram: 4, sairam: 0 } })) }));
const regraDb = require("../estruturaCeiaRegraDb");

const auth = require("../auth");
const db = require("../estruturaAgendaDb");
const handler = require("../../EstruturaAgenda/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  area: () => auth.reassinarSessao({ membroId: 50, via: "SENHA", fator: fator(), nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "", id, token, query = {}, corpo } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context;
}
const chamadas = () => [...Object.values(db), ...Object.values(endDb)].reduce((n, f) => n + f.mock.calls.length, 0);
beforeEach(() => jest.clearAllMocks());

describe("quem pode", () => {
  test("sem sessão: 401; sem a permissão 'estrutura': 403 — e o banco nem é chamado", async () => {
    expect((await chamar({ acao: "congregacao", id: "2" })).res.status).toBe(401);
    expect((await chamar({ acao: "congregacao", id: "2", token: tok.semEstrutura() })).res.status).toBe(403);
    expect((await chamar({ metodo: "POST", acao: "pedir", id: "2", token: tok.semEstrutura(), corpo: {} })).res.status).toBe(403);
    expect(chamadas()).toBe(0);
  });
  test("a agenda padrão, as ceias gerais, os pedidos e a resposta: só a Geral (o local recebe 403 sem ir ao banco)", async () => {
    const soGeral = [["GET", "padrao"], ["GET", "ceias"], ["GET", "pedidos"], ["POST", "cultos"], ["POST", "tirar-culto"], ["POST", "domingos"], ["POST", "mandar"],
      ["POST", "ceias"], ["POST", "desmarcar-ceia"], ["POST", "regra-ceias"], ["POST", "responder", "5"], ["POST", "responder-endereco", "5"]];
    for (const [metodo, acao, id] of soGeral) {
      const c = await chamar({ metodo, acao, id, token: tok.local(), corpo: {} });
      expect([acao, c.res.status]).toEqual([acao, 403]);
    }
    expect(chamadas()).toBe(0);
    const g = await chamar({ acao: "padrao", token: tok.geral() });
    expect(g.res.status).toBe(200);
    expect(g.res.headers["Cache-Control"]).toBe("no-store");
    expect(g.res.body).toMatchObject({ sucesso: true, rascunho: false });
  });
  test("a Geral manda com a VISÃO da Geral; o 'hoje' é o do servidor", async () => {
    await chamar({ metodo: "POST", acao: "mandar", token: tok.geral() });
    expect(db.mandar).toHaveBeenCalledTimes(1);
    expect(db.mandar.mock.calls[0][1].permissoes).toEqual(["estrutura"]);
    expect(db.mandar.mock.calls[0][2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("a congregação e a área", () => {
  test("a que existe e está no escopo: 200; a que não existe e a de fora: o MESMO 404", async () => {
    const ok = await chamar({ acao: "congregacao", id: "2", token: tok.local() });
    expect(ok.res.status).toBe(200);
    expect(ok.res.body).toEqual({ sucesso: true, hoje: expect.any(String), congregacao: { id: 2, nome: "Vila Nova" } });
    const a = await chamar({ acao: "congregacao", id: "999", token: tok.local() });
    const b = await chamar({ acao: "congregacao", id: "3", token: tok.local() });
    expect(a.res.status).toBe(404);
    expect(b.res.body).toEqual(a.res.body);
    expect((await chamar({ acao: "area", id: "7", token: tok.local() })).res.status).toBe(404);
    expect((await chamar({ acao: "area", id: "1", token: tok.geral() })).res.status).toBe(200);
  });
  test("o id malformado: 400 sem ir ao banco", async () => {
    for (const id of ["abc", "-1", "0", "1.5", "1;DROP", "99999999999", undefined]) {
      expect((await chamar({ acao: "congregacao", id, token: tok.local() })).res.status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "pedir", id, token: tok.local(), corpo: {} })).res.status).toBe(400);
    }
    expect(chamadas()).toBe(0);
  });
  test("o corpo que não é objeto: 400 sem ir ao banco", async () => {
    for (const corpo of [null, "texto", 5, [1, 2]]) {
      expect((await chamar({ metodo: "POST", acao: "acrescentar", id: "2", token: tok.local(), corpo })).res.status).toBe(400);
      expect((await chamar({ metodo: "POST", acao: "cultos", token: tok.geral(), corpo })).res.status).toBe(400);
    }
    expect(chamadas()).toBe(0);
  });
  test("o erro da camada do banco volta com o status dela (o 404 do conferir de fora do escopo)", async () => {
    const c = await chamar({ metodo: "POST", acao: "conferir", id: "3", token: tok.local() });
    expect(c.res.status).toBe(404);
    expect(c.res.body.mensagem).toBe("Congregação não encontrada.");
  });
});

describe("o endereço e o contato (F2)", () => {
  test("a gravação direta é só da Geral (#222): a congregação e a área recebem 403, igual para toda congregação, sem ir ao banco", async () => {
    const corpo = { endereco: "Rua Sete, 410", bairroId: 4 };
    for (const token of [tok.local(), tok.area()]) {
      const textos = new Set();
      for (const id of ["2", "3", "999"]) {
        const c = await chamar({ metodo: "POST", acao: "endereco", id, token, corpo });
        expect(c.res.status).toBe(403);
        textos.add(c.res.body.mensagem);
      }
      expect([...textos]).toEqual([expect.stringMatching(/Só a Secretaria Geral muda.*pedido/)]);
    }
    expect(chamadas()).toBe(0);
    const g = await chamar({ metodo: "POST", acao: "endereco", id: "2", token: tok.geral(), corpo });
    expect(g.res.status).toBe(200);
    expect(endDb.mudarEndereco.mock.calls[0].slice(1, 4)).toEqual([expect.objectContaining({ permissoes: ["estrutura"] }), 2, corpo]);
  });
  test("a congregação e a área MANDAM O PEDIDO (#222), com a VISÃO delas; a de fora: o mesmo 404", async () => {
    const corpo = { endereco: "Rua Oito, 12", bairroId: 4, motivo: "Mudamos de casa" };
    for (const token of [tok.local(), tok.area()]) {
      expect((await chamar({ metodo: "POST", acao: "pedir-endereco", id: "2", token, corpo })).res.status).toBe(201);
    }
    expect(endDb.pedir.mock.calls[0].slice(1, 4)).toEqual([expect.objectContaining({ permissoes: ["estrutura"] }), 2, corpo]);
    expect((await chamar({ metodo: "POST", acao: "pedir-endereco", id: "3", token: tok.local(), corpo })).res.status).toBe(404);
    expect(endDb.mudarEndereco).not.toHaveBeenCalled();
  });
  test("o pedido: sem a permissão, o id malformado ou o corpo lixo, recusa sem ir ao banco; a Geral responde", async () => {
    expect((await chamar({ metodo: "POST", acao: "pedir-endereco", id: "2", token: tok.semEstrutura(), corpo: {} })).res.status).toBe(403);
    for (const acao of ["pedir-endereco", "responder-endereco"]) {
      for (const id of ["abc", "0", "1;DROP", undefined]) expect((await chamar({ metodo: "POST", acao, id, token: tok.geral(), corpo: {} })).res.status).toBe(400);
      for (const corpo of [null, "x", 5, [1]]) expect((await chamar({ metodo: "POST", acao, id: "2", token: tok.geral(), corpo })).res.status).toBe(400);
    }
    expect(chamadas()).toBe(0);
    const r = await chamar({ metodo: "POST", acao: "responder-endereco", id: "9", token: tok.geral(), corpo: { aceitar: true } });
    expect([r.res.status, endDb.responder.mock.calls[0].slice(2, 4)]).toEqual([200, [9, { aceitar: true }]]);
    expect((await chamar({ acao: "responder-endereco", id: "9", token: tok.geral() })).res.status).toBe(405);
  });
  test("os pedidos da Geral trazem também os de endereço; o formulário, o pedido que espera e a última recusa", async () => {
    expect((await chamar({ acao: "pedidos", token: tok.geral() })).res.body).toMatchObject({ pedidos: [], enderecos: [{ id: 9 }] });
    expect((await chamar({ acao: "endereco", id: "2", token: tok.local() })).res.body).toMatchObject({ bairroId: 4, pedido: null, recusa: null });
    endDb.daCongregacao.mockClear();
    expect((await chamar({ acao: "endereco", id: "3", token: tok.local() })).res.status).toBe(404);
    expect(endDb.daCongregacao).not.toHaveBeenCalled();
  });
  test("sem a permissão, o id malformado ou o corpo lixo: recusa sem ir ao banco", async () => {
    expect((await chamar({ metodo: "POST", acao: "endereco", id: "2", token: tok.semEstrutura(), corpo: {} })).res.status).toBe(403);
    for (const id of ["abc", "0", "1;DROP", undefined]) expect((await chamar({ metodo: "POST", acao: "endereco", id, token: tok.geral(), corpo: {} })).res.status).toBe(400);
    for (const corpo of [null, "Rua Sete", 5, [1]]) expect((await chamar({ metodo: "POST", acao: "endereco", id: "2", token: tok.geral(), corpo })).res.status).toBe(400);
    expect(chamadas()).toBe(0);
  });
});

describe("o link do Google Maps da igreja (r37-endereco: NÃO há alfinete; só a Geral põe ou muda o link)", () => {
  test("a congregação e a área mandando o link: 403, e o banco nem é chamado (nem o endereço que veio junto)", async () => {
    for (const token of [tok.local(), tok.area()]) {
      for (const mapsUrl of ["https://www.google.com/maps/@-6.0675,-49.9034,17z", "", null, 5]) {
        const c = await chamar({ metodo: "POST", acao: "endereco", id: "2", token, corpo: { endereco: "Rua Sete, 410", bairroId: 4, mapsUrl } });
        expect([mapsUrl, c.res.status]).toEqual([mapsUrl, 403]);
        expect(c.res.body.mensagem).toMatch(/Secretaria Geral/);
      }
    }
    expect(chamadas()).toBe(0);
  });
  test("a Geral manda o link junto com o endereço: passa para o banco", async () => {
    const corpo = { endereco: "Rua Sete, 410", bairroId: 4, mapsUrl: "https://www.google.com/maps/@-6.0675,-49.9034,17z" };
    const c = await chamar({ metodo: "POST", acao: "endereco", id: "2", token: tok.geral(), corpo });
    expect(c.res.status).toBe(200);
    expect(endDb.mudarEndereco.mock.calls[0][3]).toEqual(corpo);
  });
  test("o formulário do endereço (GET): a congregação no alcance, 200 sem cache; a de fora e a que não existe, o mesmo 404", async () => {
    const ok = await chamar({ acao: "endereco", id: "2", token: tok.local() });
    expect(ok.res.status).toBe(200);
    expect(ok.res.headers["Cache-Control"]).toBe("no-store");
    expect(ok.res.body).toMatchObject({ sucesso: true, bairroId: 4 });
    expect(db.formEndereco.mock.calls[0].slice(2, 3)).toEqual([2]);
    const fora = await chamar({ acao: "endereco", id: "3", token: tok.local() });
    expect(fora.res.status).toBe(404);
    for (const id of ["abc", "0", "-1", "1.5"]) expect((await chamar({ acao: "endereco", id, token: tok.local() })).res.status).toBe(400);
  });
});

describe("método e rota", () => {
  test("ação desconhecida ou método errado: 405", async () => {
    expect((await chamar({ acao: "apagar-tudo", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "DELETE", acao: "padrao", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "GET", acao: "mandar", token: tok.geral() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "padrao", token: tok.geral(), corpo: {} })).res.status).toBe(405);
  });
  test("a falha do banco vira 500 sem detalhe", async () => {
    db.cultosDaCongregacao.mockRejectedValueOnce(new Error("Login failed for user 'sa'"));
    const c = await chamar({ acao: "congregacao", id: "2", token: tok.local() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Login|sa'/);
  });
});

describe("a regra das ceias gerais (r36-agenda, 08/12)", () => {
  test("só a Geral grava a regra; o corpo que não é objeto é 400 sem ir ao banco; a Geral recebe o que a regra fez", async () => {
    expect((await chamar({ metodo: "POST", acao: "regra-ceias", token: tok.area(), corpo: { porAno: 4 } })).res.status).toBe(403);
    expect((await chamar({ metodo: "POST", acao: "regra-ceias", token: tok.geral(), corpo: "lixo" })).res.status).toBe(400);
    expect((await chamar({ metodo: "POST", acao: "regra-ceias", token: tok.geral(), corpo: [1] })).res.status).toBe(400);
    expect(regraDb.salvarRegra).not.toHaveBeenCalled();
    const corpo = { porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO", hora: "19:00", onde: "Na Sede" };
    const c = await chamar({ metodo: "POST", acao: "regra-ceias", token: tok.geral(), corpo });
    expect(c.res.status).toBe(201);
    expect(c.res.body).toEqual({ sucesso: true, entraram: 4, sairam: 0 });
    const [, visao, recebido, hoje] = regraDb.salvarRegra.mock.calls[0];
    expect([visao.membroId, recebido, /^\d{4}-\d{2}-\d{2}$/.test(hoje)]).toEqual([100, corpo, true]);
    expect((await chamar({ acao: "regra-ceias", token: tok.geral() })).res.status).toBe(405);
  });
});
