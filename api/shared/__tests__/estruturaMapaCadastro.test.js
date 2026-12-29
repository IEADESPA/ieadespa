// O MAPA E O CADASTRO (o portão da Estrutura de 15/12/2026, I-4; decisão dele; LGPD: o dado pessoal só para o papel que precisa dele): o ponto, o nome e a
// casa de cada membro no mapa da congregação só para quem VÊ o cadastro (Membros: "pessoas" ou "pessoas_ver") daquela congregação. Quem tem só a Estrutura
// vê o mapa sem os membros (a contagem fica: não é de ninguém). O alfinete de um membro (a ficha) pede o mesmo; soltar o alfinete na casa muda a ficha e
// pede "pessoas" de verdade (o só ver não grava). A rota de verdade (api/EstruturaMapa) e a camada de verdade (shared/estruturaMapaDb.js), com o banco
// simulado pelo TEXTO da consulta.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v], rowsAffected: [v.length] }; }
    return { recordset: [], recordsets: [[]], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const handler = require("../../EstruturaMapa/index.js");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const leuMembros = () => mockConsultas.filter((c) => /FROM MembroReferencia m/.test(c.sql));
const SO_QUEM_VE = "O ponto de cada membro, só quem vê o cadastro (Membros) da congregação.";
const token = (permissoes) => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "CONGREGACAO",
  escopoCongregacoes: ["Vila Nova"], permissoes, termosPendentes: [] });
async function chamar({ metodo = "GET", acao, id, permissoes, corpo }) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: { "x-auth-token": token(permissoes) } });
  return context.res;
}
const ANA = { MembroId: 5, Nome: "Ana Exemplo", Status: "ATIVO", Endereco: "Rua Um, 10", EnderecoLogradouro: "Rua Um", EnderecoNumero: "10", EnderecoBairroId: 1,
  BairroNome: "Centro", BairroLat: -6.06, BairroLng: -49.89, PontoLat: null, PontoLng: null, PontoEndereco: null, CongNome: "Vila Nova" };
function banco() {
  quando(/FROM Congregacoes WHERE CongregacaoId = @id/, [{ CongregacaoId: 2, Nome: "Vila Nova", Ativa: 1, Lat: -6.07, Lng: -49.9 }]);
  quando(/FROM MembroReferencia m/, [ANA]);
}
beforeEach(() => { mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes(); });

describe("o mapa da congregação", () => {
  test("só a Estrutura: o mapa sem os membros (nem nome, nem casa, nem ponto), com a contagem e a marca", async () => {
    banco();
    const r = await chamar({ acao: "congregacao", id: "2", permissoes: ["estrutura"] });
    expect(r.status).toBe(200);
    expect(r.body.membros).toEqual([]);
    expect(r.body.membrosOcultos).toBe(true);
    expect(r.body.resumo).toMatchObject({ total: 1, meioDoBairro: 1 });
    expect(JSON.stringify(r.body)).not.toMatch(/Ana Exemplo|Rua Um/);
  });
  test("a Estrutura e o cadastro (ver ou editar): cada membro com o nome, a casa e o ponto", async () => {
    for (const p of [["estrutura", "pessoas_ver"], ["estrutura", "pessoas"]]) {
      mockRegras = []; mockConsultas = [];
      banco();
      const r = await chamar({ acao: "congregacao", id: "2", permissoes: p });
      expect([p.join(","), r.status, r.body.membrosOcultos, r.body.membros.map((m) => m.nome)]).toEqual([p.join(","), 200, false, ["Ana Exemplo"]]);
    }
  });
});

describe("o alfinete de um membro (a ficha)", () => {
  test("só a Estrutura: 403 sem ler ninguém", async () => {
    banco();
    const r = await chamar({ acao: "membro", id: "5", permissoes: ["estrutura"] });
    expect([r.status, r.body.mensagem]).toEqual([403, SO_QUEM_VE]);
    expect(leuMembros()).toHaveLength(0);
  });
  test("com o cadastro para ver: o alfinete", async () => {
    banco();
    const r = await chamar({ acao: "membro", id: "5", permissoes: ["estrutura", "pessoas_ver"] });
    expect([r.status, r.body.membro && r.body.membro.nome]).toEqual([200, "Ana Exemplo"]);
  });
});

describe("soltar o alfinete na casa (muda a ficha)", () => {
  const LUGAR = { lat: -6.065, lng: -49.895 };
  test("só a Estrutura ou só ver o cadastro: 403 sem ler nem gravar", async () => {
    for (const p of [["estrutura"], ["estrutura", "pessoas_ver"]]) {
      mockRegras = []; mockConsultas = [];
      banco();
      const r = await chamar({ metodo: "POST", acao: "ponto", id: "5", permissoes: p, corpo: LUGAR });
      expect([p.join(","), r.status, r.body.mensagem]).toEqual([p.join(","), 403, SO_QUEM_VE]);
      expect(leuMembros()).toHaveLength(0);
    }
  });
  test("com o cadastro: grava o lugar", async () => {
    banco();
    const r = await chamar({ metodo: "POST", acao: "ponto", id: "5", permissoes: ["estrutura", "pessoas"], corpo: LUGAR });
    expect(r.status).toBe(200);
    expect(mockConsultas.some((c) => /UPDATE MembroReferencia SET PontoLat/.test(c.sql))).toBe(true);
  });
});
