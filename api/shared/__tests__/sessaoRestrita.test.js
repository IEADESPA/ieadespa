// A sessão restrita às cartas (FASE 10, Membros, missão B, fatia 1; decisão D3): quem saiu do rol entra por 30 dias SÓ para baixar as cartas. A trava é no
// ponto único de entrada (shared/entrada.js), negando por padrão: a sessão com `restrita` só alcança as pastas da lista curta (shared/sessaoRestrita.js) e
// recebe 403 em TODAS as outras, antes de o handler ser carregado. O teste varre todas as pastas de função: uma rota nova entra negada sem ninguém lembrar.
const fs = require("fs");
const path = require("path");

jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const r = { input: () => r, query: async () => ({ recordset: [], rowsAffected: [0] }) }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const RAIZ_API = path.resolve(__dirname, "..", "..");
const auth = require("../auth");
const entrada = require("../entrada");
const sessaoRestrita = require("../sessaoRestrita");

const pastasHttp = () => fs.readdirSync(RAIZ_API).filter((p) => {
  const arq = path.join(RAIZ_API, p, "function.json");
  return fs.existsSync(arq) && (JSON.parse(fs.readFileSync(arq, "utf8")).bindings || []).some((b) => b.type === "httpTrigger");
});
const SID = "cccccccc-1111-2222-3333-444444444444";
const tokenRestrito = () => auth.reassinarSessao({ membroId: 2317, nome: "Quem saiu", via: "PIN", nivel: null, permissoes: [], escopoCongregacoes: [], termosPendentes: [],
  restrita: "CARTAS", sid: SID });
const contexto = (pasta) => ({ bindingData: {}, executionContext: { functionDirectory: path.join(RAIZ_API, pasta), functionName: pasta },
  log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) });
async function pelaEntrada(pasta, token, metodo = "GET") {
  const context = contexto(pasta);
  await entrada(context, { method: metodo, query: {}, body: {}, headers: { "x-auth-token": token } });
  return context.res;
}

beforeAll(async () => { auth._reiniciarRevogacoes(); await auth.sincronizarRevogacoes(); });

describe("a lista curta", () => {
  test("toda pasta da lista existe e é uma rota HTTP (um nome errado não abriria nada, mas esconderia o erro)", () => {
    const http = new Set(pastasHttp());
    for (const pasta of sessaoRestrita.PASTAS.CARTAS) expect(http.has(pasta)).toBe(true);
  });
  test("a restrição desconhecida não abre nada", () => {
    expect(sessaoRestrita.pastaPermitida("OUTRA", "LogoutSecretaria")).toBe(false);
    expect(sessaoRestrita.pastaPermitida("CARTAS", "GestaoPessoas")).toBe(false);
    expect(sessaoRestrita.pastaPermitida("CARTAS", "LogoutSecretaria")).toBe(true);
  });
});

describe("negar por padrão: a varredura de todas as pastas", () => {
  test("a sessão restrita às cartas recebe o 403 da restrição em toda pasta fora da lista, nos dois métodos", async () => {
    const token = tokenRestrito();
    const fora = pastasHttp().filter((p) => !sessaoRestrita.PASTAS.CARTAS.includes(p));
    expect(fora.length).toBeGreaterThan(200);
    const abertas = [];
    for (const pasta of fora) {
      for (const metodo of ["GET", "POST"]) {
        const r = await pelaEntrada(pasta, token, metodo);
        if (!r || r.status !== 403 || !r.body || r.body.restrita !== "CARTAS") abertas.push(`${metodo} ${pasta} → ${r && r.status}`);
      }
    }
    expect(abertas).toEqual([]);
  });
  test("a recusa diz o que a pessoa pode fazer, sem dado nenhum", async () => {
    const r = await pelaEntrada("GestaoPessoas", tokenRestrito());
    expect(r.body).toEqual({ sucesso: false, restrita: "CARTAS", mensagem: sessaoRestrita.MENSAGENS.CARTAS });
  });
  test("as pastas da lista passam para o handler (o sair encerra a sessão)", async () => {
    for (const pasta of sessaoRestrita.PASTAS.CARTAS) {
      const r = await pelaEntrada(pasta, tokenRestrito(), "POST");
      expect(r && r.body && r.body.restrita).toBeUndefined();
    }
  });
  test("a sessão comum (sem restrição) não é tocada pela trava", async () => {
    const comum = auth.reassinarSessao({ membroId: 2317, nome: "Membro", via: "PIN", nivel: null, permissoes: [], escopoCongregacoes: [], termosPendentes: [], sid: SID });
    const r = await pelaEntrada("GestaoPessoas", comum);
    expect(r && r.body && r.body.restrita).toBeUndefined();
  });
});
