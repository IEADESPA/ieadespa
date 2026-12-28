// O reforço da confirmação ao mudar permissões e cadeiras (23/12/2026): criar, mudar e excluir um papel (Catálogos › Papéis) e criar e encerrar uma cadeira
// pedem a confirmação recente, como dar o cargo em Permissões (o 428 do shared/auth.exigirFatorRecente). Ler continua igual, e os outros catálogos também.
// A tela: o fetchProtegido da casca pede a confirmação e repete o mesmo pedido uma vez; aqui roda o trecho de verdade do app/script.js.
let mockConsultas = [];
let mockRegras = [];
jest.mock("../db", () => {
  const pedir = () => { const r = { input: () => r, query: async (texto) => {
    mockConsultas.push(texto);
    for (const [padrao, linhas] of mockRegras) if (padrao.test(texto)) return { recordset: linhas, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [1] };
  } }; return r; };
  return { getPool: async () => ({ request: pedir }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const auth = require("../auth");
const hCatalogos = require("../../GestaoCatalogos/index.js");
const hAssentos = require("../../GestaoAssentos/index.js");

const MINUTO = 60 * 1000;
const geral = (fator) => auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas", "permissoes"],
  ...(fator ? { fator } : {}) });
const recente = () => geral({ via: "CHAVE", em: Date.now() - MINUTO });
async function chamar(handler, { metodo, token, ligado = {}, corpo = {} }) {
  const context = { bindingData: ligado, log: { error() {} } };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: { "x-auth-token": token } });
  return context.res;
}
const gravou = () => mockConsultas.filter((q) => /INSERT INTO|UPDATE (Papeis|Assentos|Situacoes)|DELETE FROM/.test(q));

beforeEach(() => {
  mockConsultas = [];
  mockRegras = [
    [/SELECT Nome, Nivel FROM Papeis/, [{ Nome: "Auxiliar Teste", Nivel: "CONGREGACAO" }]],
    [/SELECT Nome, \(SELECT COUNT/, [{ Nome: "Auxiliar Teste", Usos: 0 }]],
    [/SELECT \* FROM Papeis/, [{ PapelId: 9, Nome: "Auxiliar Teste", Nivel: "CONGREGACAO", Permissoes: "reunioes" }]],
    [/INSERT INTO Papeis/, [{ PapelId: 9 }]],
    [/SELECT MembroId, SituacaoMembro FROM MembroReferencia/, [{ MembroId: 40, SituacaoMembro: "EM_COMUNHAO" }]],
    [/SELECT OrgaoId, Sigla FROM Orgaos/, [{ OrgaoId: 3, Sigla: "CLI" }]],
    [/INSERT INTO Assentos/, [{ AssentoId: 8 }]],
    [/SELECT \* FROM Assentos/, [{ AssentoId: 8, DataFim: null }]],
    [/FROM Assentos a\s+JOIN MembroReferencia/, [{ assentoId: 8, dataFim: null }]]
  ];
});

const ATOS = [
  ["criar um papel", hCatalogos, { metodo: "POST", ligado: { catalogo: "papeis" }, corpo: { nome: "Papel Teste", nivel: "CONGREGACAO", permissoes: ["reunioes"] } }],
  ["mudar as permissões de um papel", hCatalogos, { metodo: "POST", ligado: { catalogo: "papeis" }, corpo: { id: 9, permissoes: ["reunioes", "pessoas"] } }],
  ["excluir um papel", hCatalogos, { metodo: "DELETE", ligado: { catalogo: "papeis", id: "9" } }],
  ["criar uma cadeira", hAssentos, { metodo: "POST", corpo: { membroId: 40, orgaoId: 3, tipoAssento: "FUNCAO", cargoOuFuncao: "Membro" } }],
  ["encerrar uma cadeira", hAssentos, { metodo: "POST", ligado: { id: "8", acao: "encerrar" }, corpo: { motivoEncerramento: "Fim do mandato" } }]
];
describe.each(ATOS)("%s pede a confirmação recente", (_nome, handler, pedido) => {
  test.each([["sem nenhuma", () => geral()], ["com a de 11 minutos atrás", () => geral({ via: "CHAVE", em: Date.now() - 11 * MINUTO })], ["com a senha, na Geral (vale a chave)", () => geral({ via: "SENHA", em: Date.now() })]])(
    "%s: 428, com o jeito de confirmar, e nada gravado", async (_q, token) => {
      const r = await chamar(handler, { ...pedido, token: token() });
      expect(r.status).toBe(428);
      expect(r.body).toMatchObject({ sucesso: false, precisaFator: true, confirmarCom: "CHAVE" });
      expect(gravou()).toHaveLength(0);
    });
  test("com a confirmação recente, grava", async () => {
    const r = await chamar(handler, { ...pedido, token: recente() });
    expect([200, 201]).toContain(r.status);
    expect(r.body.sucesso).toBe(true);
    expect(gravou().length).toBeGreaterThan(0);
  });
});

describe("o que não muda", () => {
  test("um método que a rota não tem: 405, sem pedir a confirmação e sem gravar", async () => {
    const r = await chamar(hCatalogos, { metodo: "PUT", token: geral(), ligado: { catalogo: "papeis" }, corpo: { id: 9 } });
    expect([r.status, r.body.precisaFator]).toEqual([405, undefined]);
    expect(gravou()).toHaveLength(0);
  });
  test("ler os papéis e as cadeiras não pede a confirmação", async () => {
    expect((await chamar(hCatalogos, { metodo: "GET", token: geral(), ligado: { catalogo: "papeis" } })).status).toBe(200);
    expect((await chamar(hAssentos, { metodo: "GET", token: geral() })).status).toBe(200);
  });
  test("os outros catálogos gravam como antes", async () => {
    expect((await chamar(hCatalogos, { metodo: "POST", token: geral(), ligado: { catalogo: "situacoes" }, corpo: { id: 3, nome: "Teste" } })).status).toBe(200);
  });
  test("quem não pode recebe o 403 de sempre, antes de qualquer confirmação", async () => {
    const local = auth.reassinarSessao({ membroId: 6, termosPendentes: [], via: "SENHA", nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], permissoes: ["pessoas", "permissoes"] });
    for (const [, handler, pedido] of ATOS) expect((await chamar(handler, { ...pedido, token: local })).status).toBe(403);
  });
  test("a cadeira com o pedido incompleto é recusada antes, sem pedir a confirmação à toa", async () => {
    expect((await chamar(hAssentos, { metodo: "POST", token: geral(), corpo: { membroId: 40 } })).status).toBe(400);
    expect((await chamar(hAssentos, { metodo: "POST", token: geral(), ligado: { id: "8", acao: "encerrar" }, corpo: {} })).status).toBe(400);
  });
});

describe("a tela pede a confirmação e repete o pedido", () => {
  const APP = path.join(__dirname, "..", "..", "..", "app");
  const script = fs.readFileSync(path.join(APP, "script.js"), "utf8").replace(/\r\n/g, "\n");
  const inicio = script.indexOf("async function fetchProtegido(");
  const fonte = script.slice(inicio, script.indexOf("\nfunction mensagemPadraoDaRecusa", inicio));
  function casca(confirma) {
    const idas = [];
    const ctx = vm.createContext({ authToken: "antigo", ultimaRecusa: null, mostrarToast() {}, mensagemPadraoDaRecusa: () => "", Date,
      confirmarFatorAgora: async (com) => { idas.push(`confirmar:${com}`); if (confirma) ctx.authToken = "novo"; return confirma; },
      fetch: async (url, o) => {
        idas.push(`${o.method} ${url} ${o.headers["x-auth-token"]} ${o.body}`);
        const ok = o.headers["x-auth-token"] === "novo";
        const corpo = ok ? { sucesso: true } : { sucesso: false, precisaFator: true, confirmarCom: "CHAVE" };
        const res = { ok, status: ok ? 200 : 428, json: async () => corpo, clone: () => ({ json: async () => corpo }) };
        return res;
      } });
    vm.runInContext(fonte, ctx);
    return { idas, pedir: (...a) => ctx.fetchProtegido(...a) };
  }
  test("confirmou: o mesmo pedido vai de novo, uma vez, com a sessão confirmada", async () => {
    const c = casca(true);
    const r = await c.pedir("/api/catalogos/papeis", { method: "POST", body: "{\"id\":9}" });
    expect(r.status).toBe(200);
    expect(c.idas).toEqual(["POST /api/catalogos/papeis antigo {\"id\":9}", "confirmar:CHAVE", "POST /api/catalogos/papeis novo {\"id\":9}"]);
  });
  test("desistiu: nada se repete, e a tela recebe a recusa", async () => {
    const c = casca(false);
    expect((await c.pedir("/api/assentos", { method: "POST", body: "{}" })).status).toBe(428);
    expect(c.idas).toHaveLength(2);
  });
  test("toda tela que grava papel ou cadeira passa por ele, sem desligar a confirmação", () => {
    const pasta = path.join(APP, "modulos");
    let vistos = 0;
    for (const arq of fs.readdirSync(pasta).filter((a) => a.endsWith(".js"))) {
      for (const linha of fs.readFileSync(path.join(pasta, arq), "utf8").split("\n").filter((l) => /\$\{API_BASE\}\/(assentos|catalogos\/papeis|catalogos\/\$\{key\})/.test(l))) {
        vistos += 1;
        expect(`${arq}: ${linha.trim()}`).toMatch(/fetchProtegido\(/);
        expect(linha).not.toMatch(/semFator/);
      }
    }
    expect(vistos).toBeGreaterThan(10);
  });
});
