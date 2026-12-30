// #316: o bloco entregue pela metade (decisão dele de 30/12/2026: sem tela à parte, pelo "Registrar saída"). A regra pura (shared/finBlocos.js), a porta
// do desfazer da entrega, a próxima folha e a tira do lançamento, e o texto da migração 238. A entrega está em finBlocosTransacoes.test.js; o SQL de
// verdade é provado no LocalDB (tools/e2e-localdb/e2e-316-bloco-pela-metade.js).
let mockConsultas = [];
jest.mock("../db", () => {
  const req = () => { const r = { input: () => r, query: async (texto) => { mockConsultas.push(texto); return { recordset: [], recordsets: [[], []], rowsAffected: [0] }; } }; return r; };
  return { getPool: async () => ({ request: req }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const fs = require("fs");
const path = require("path");
const regra = require("../finBlocos");
const L = require("../finLancamentos");
const auth = require("../auth");
const rota = require("../../FinBlocos/index.js");

describe("a regra", () => {
  test("o recibo que não acha bloco diz o que cadastrar; o que não pode ser de lote nenhum, só que não existe", () => {
    const lote = { serie: 2026, primeiraFolha: 60001, ultimaFolha: 61000 };
    expect(regra.mensagemSemBloco(60200, null)).toBe("O bloco 60.151 a 60.200 não está em nenhum lote: cadastre o lote da gráfica com as folhas 60.151 a 60.200 e marque a chegada.");
    expect(regra.mensagemSemBloco(60151, lote)).toBe("O bloco 60.151 a 60.200 é do lote da série 2026 (60.001 a 61.000), mas ainda não chegou: marque a chegada dele no lote.");
    for (const f of [5, 50, 2147483647]) expect(regra.mensagemSemBloco(f, null)).toMatch(/^Nenhum bloco tem a folha [\d.]+\.$/);
  });
  test("o recibo usado antes do sistema diz onde o sistema começa; a faixa do bloco pelo número", () => {
    expect(regra.mensagemUsadaAntes(60160, 60180)).toBe("O recibo 60.160 foi usado antes do sistema: neste bloco, o sistema começa no 60.180.");
    expect([0, 1203].map(regra.faixaDoBloco)).toEqual(["1 a 50", "60.151 a 60.200"]);
  });
  test("o motivo é obrigatório e cabe na coluna", () => {
    expect(regra.lerMotivo("  ", "Escreva.")).toEqual({ erro: "Escreva." });
    expect(regra.lerMotivo({}, "Escreva.")).toEqual({ erro: "Escreva." });
    expect(regra.lerMotivo("x".repeat(301), "Escreva.").erro).toBe("O motivo passou de 300 letras.");
    expect(regra.lerMotivo(" número trocado ", "Escreva.")).toEqual({ motivo: "número trocado" });
  });
});

describe("a porta da rota", () => {
  beforeAll(() => { process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-so-do-teste-" + "x".repeat(24); });
  beforeEach(() => { mockConsultas = []; });
  const sessao = (extra) => auth.reassinarSessao({ membroId: 700002, permissoes: [], escopoCongregacoes: [], termosPendentes: [], via: "SENHA", ...extra });
  const LOCAL = () => sessao({ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["financeiro"] });
  const SO_VE = () => sessao({ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro_ver"] });
  const GERAL = () => sessao({ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
  async function chamar(metodo, acao, { token, corpo, query = {} } = {}) {
    const context = { bindingData: { acao }, log: { error() {}, info() {}, warn() {}, verbose() {} } };
    await rota(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
    return context.res;
  }
  test("desfazer a entrega: sem sessão 401; a congregação e quem só vê, 403; nada toca no banco", async () => {
    expect((await chamar("POST", "desfazer-entrega", { corpo: {} })).status).toBe(401);
    for (const token of [LOCAL(), SO_VE()]) expect((await chamar("POST", "desfazer-entrega", { corpo: {}, token })).status).toBe(403);
    expect(mockConsultas).toHaveLength(0);
  });
  test("o registro que não é número tem a resposta do que não existe; o motivo é obrigatório", async () => {
    for (const registroId of [undefined, "1 OR 1=1", 1.5, 0, {}]) expect((await chamar("POST", "desfazer-entrega", { token: GERAL(), corpo: { registroId, motivo: "x" } })).status).toBe(404);
    const r = await chamar("POST", "desfazer-entrega", { token: GERAL(), corpo: { registroId: 7 } });
    expect([r.status, r.body.mensagem]).toEqual([422, "Escreva o motivo para desfazer."]);
    expect(mockConsultas).toHaveLength(0);
  });
  test("a tela reprovada em 30/12/2026 não deixou porta aberta", async () => {
    for (const [metodo, acao] of [["GET", "ja-entregues"], ["POST", "ja-entregues"], ["POST", "corrigir-ja-entregue"]]) expect((await chamar(metodo, acao, { corpo: {}, token: GERAL() })).status).toBe(404);
  });
});

describe("o lançamento no bloco já começado", () => {
  const fx = (blocoId, de, ate, uso = 0) => ({ saidaId: blocoId, blocoId, bloco: (ate - 50) / 50, de, ate, aberta: true, blocoDe: ate - 49, blocoAte: ate, uso });
  const vazio = { lancamentos: [], excecoes: [], lancadasSemDados: [], mes: "2027-01-01" };
  test("sem uso, o de menor número; a escolhida vale; sem pendência antes do começo (o I1 do portão)", () => {
    const faixas = [fx(2, 60530, 60550), fx(1, 60180, 60200), fx(3, 61001, 61050)];
    const p = L.montarPlanilha({ ...vazio, faixas });
    expect([p.proxima.folha, p.linhas]).toEqual([60180, []]);
    expect(p.blocos.map((b) => [b.blocoDe, b.blocoAte, b.folha])).toEqual([[60151, 60200, 60180], [60501, 60550, 60530], [61001, 61050, 61001]]);
    expect(L.montarPlanilha({ ...vazio, faixas, escolhido: 60501 }).proxima).toMatchObject({ folha: 60530, blocoId: 2 });
    expect(L.montarPlanilha({ ...vazio, faixas, escolhido: 99951 }).proxima.folha).toBe(60180);
  });
  test("o usado por último fica, mesmo com outro de número menor registrado depois; o que acabou dá a vez", () => {
    expect(L.montarPlanilha({ ...vazio, faixas: [fx(4, 60060, 60100), fx(1, 60180, 60200, 7), fx(2, 60530, 60550, 9)] }).proxima.folha).toBe(60530);
    const acabou = L.montarPlanilha({ ...vazio, faixas: [fx(4, 60060, 60100), fx(1, 60180, 60200, 7), fx(2, 60550, 60550, 9)], lancadasSemDados: [60550], escolhido: 60501 });
    expect([acabou.proxima.folha, acabou.blocos.length]).toEqual([60180, 2]);
  });
  test("a tira mostra os de antes como usados antes do sistema, e não como livres", () => {
    const t = L.tiraDoBloco({ ...vazio, bloco: { blocoId: 2, numero: 1210, primeiraFolha: 60501, ultimaFolha: 60550 }, proxima: { folha: 60530 }, comecaEm: 60530 });
    expect(t.posicoes.slice(0, 31)).toEqual([...Array(29).fill("antes-do-sistema"), "proxima", "livre"]);
    expect(t.legenda).toEqual([{ estado: "antes-do-sistema", texto: "usados antes do sistema: 1ª a 29ª" }, { estado: "proxima", texto: "a próxima: 60.530" }]);
  });
});

describe("migração 238", () => {
  const texto = fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "238_financeiro_blocos_ja_entregues.sql"), "utf8").replace(/\s+/g, " ");
  test("roda a cada deploy: o ALTER só na primeira vez, numa transação, com o índice de volta; só a saída pode ser \"já estava\"", () => {
    expect(texto).toMatch(/IF COLUMNPROPERTY\(OBJECT_ID\(N'dbo\.FinBlocos'\), N'LoteId', 'AllowsNull'\) = 0 BEGIN BEGIN TRANSACTION;.*?ALTER COLUMN LoteId INT NULL; CREATE INDEX IX_FinBlocos_Lote ON dbo\.FinBlocos \(LoteId, UltimaFolha\) INCLUDE \(ChegouEm\); COMMIT TRANSACTION; END/);
    expect(texto).toContain("IF COL_LENGTH(N'dbo.FinLivroBlocos', N'JaEstava') IS NULL");
    expect(texto).toContain("CHECK (JaEstava = 0 OR Tipo = 'SAIDA')");
  });
});
