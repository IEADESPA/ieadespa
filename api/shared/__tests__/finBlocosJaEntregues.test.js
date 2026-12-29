// #316 (29/12/2026): os blocos de recibo que já estavam com as congregações quando o sistema começou. A regra pura (shared/finBlocos.js), a porta da
// rota, a próxima folha e a tira do lançamento, e o texto da migração 238. O SQL de verdade é provado no LocalDB (tools/e2e-localdb/e2e-316-blocos-ja-entregues.js).
let mockConsultas = [];
jest.mock("../db", () => {
  const req = () => { const r = { input: () => r, query: async (texto) => { mockConsultas.push(texto); return { recordset: [], recordsets: [[], []], rowsAffected: [0] }; } }; return r; };
  return { getPool: async () => ({ request: req }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => true), registrarAuditoriaEmLoteNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const fs = require("fs");
const path = require("path");
const regra = require("../finBlocos");
const L = require("../finLancamentos");
const auth = require("../auth");
const rota = require("../../FinBlocos/index.js");

describe("os blocos por um recibo de cada um, na ordem que vierem", () => {
  test("fora de sequência, o inteiro e o já começado: a faixa sai do recibo, e o começo é o próximo em branco", () => {
    expect(regra.blocosJaEntregues([{ recibo: "60.501" }, { recibo: "60162", proximo: "60.180" }, { recibo: 60300, proximo: "" }])).toEqual({ blocos: [
      { linha: 0, numero: 1210, primeiraFolha: 60501, ultimaFolha: 60550, inicio: 60501 },
      { linha: 1, numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, inicio: 60180 },
      { linha: 2, numero: 1205, primeiraFolha: 60251, ultimaFolha: 60300, inicio: 60251 }
    ] });
  });
  test("o último recibo e o bloco dos recibos 1 a 50 valem", () => {
    expect(regra.blocosJaEntregues([{ recibo: 60151, proximo: 60200 }]).blocos[0].inicio).toBe(60200);
    expect(regra.blocosJaEntregues([{ recibo: 50, proximo: 30 }]).blocos[0]).toEqual({ linha: 0, numero: 0, primeiraFolha: 1, ultimaFolha: 50, inicio: 30 });
  });
  test("o próximo em branco de outro bloco: recusa com a faixa e o que fazer com o bloco que acabou", () => {
    expect(regra.blocosJaEntregues([{ recibo: 60501 }, { recibo: 60151, proximo: 60201 }])).toEqual({ linha: 1,
      erro: "O próximo em branco, 60.201, não é do bloco 60.151 a 60.200. Se todos os recibos já foram usados, este bloco não precisa ser registrado." });
  });
  test("o mesmo bloco em duas linhas: recusa com a linha de antes", () => {
    expect(regra.blocosJaEntregues([{ recibo: 60151 }, { recibo: 60501 }, { recibo: 60200 }])).toEqual({ linha: 2, erro: "O bloco 60.151 a 60.200 está repetido: é o mesmo da linha 1." });
  });
  test("lixo na lista ou nos números: a recusa, nunca um erro", () => {
    for (const lista of [undefined, null, [], {}, "60151"]) expect(regra.blocosJaEntregues(lista).erro).toBe("Informe um recibo de cada bloco.");
    for (const recibo of [null, "", "abc", 0, -1, 1.5, "1e3", "060151", {}, [60151], 1000000000, 2 ** 40]) expect(regra.blocosJaEntregues([{ recibo }]).erro).toBe("Confira o número do recibo.");
    for (const proximo of ["abc", 0, -1, 1.5, {}, [60151]]) expect(regra.blocosJaEntregues([{ recibo: 60151, proximo }]).erro).toBe("Confira o número do próximo recibo em branco.");
    expect(regra.blocosJaEntregues(Array.from({ length: 21 }, (_, i) => ({ recibo: 60151 + i * 50 }))).erro).toBe("Registre no máximo 20 blocos de cada vez.");
  });
});

describe("o bloco que já existe no sistema", () => {
  const b = { primeiraFolha: 60151, ultimaFolha: 60200, situacao: "NA_GERAL", congregacao: null, entregueEm: null, chegou: true, jaSaiu: false };
  test("o que chegou e nunca saiu pode; os outros dizem com quem está e o que fazer", () => {
    expect(regra.recusaDoJaEntregue(b)).toBe("");
    expect(regra.recusaDoJaEntregue({ ...b, situacao: "ENTREGUE", congregacao: "Vila Nova", entregueEm: "2026-12-29" })).toBe("O bloco 60.151 a 60.200 já está registrado com Vila Nova, desde 29/12/2026.");
    expect(regra.recusaDoJaEntregue({ ...b, situacao: "DEVOLVIDO", congregacao: "Vila Nova" })).toBe("O bloco 60.151 a 60.200 já foi devolvido por Vila Nova: não tem recibo em branco.");
    expect(regra.recusaDoJaEntregue({ ...b, chegou: false })).toBe("O bloco 60.151 a 60.200 está num lote que ainda espera a gráfica: marque a chegada do lote e registre de novo.");
    expect(regra.recusaDoJaEntregue({ ...b, jaSaiu: true })).toBe("O bloco 60.151 a 60.200 já voltou para a Tesouraria Geral: use “Registrar saída”, no livro.");
  });
  test("o recibo usado antes do sistema diz onde o sistema começa", () => {
    expect(regra.mensagemUsadaAntes(60160, 60180)).toBe("O recibo 60.160 foi usado antes do sistema: neste bloco, o sistema começa no 60.180.");
  });
  test("o motivo da correção é obrigatório e cabe na coluna", () => {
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
  test("sem sessão 401; a congregação 403; quem só vê não grava; nada toca no banco", async () => {
    for (const [metodo, acao] of [["GET", "ja-entregues"], ["POST", "ja-entregues"], ["POST", "corrigir-ja-entregue"]]) {
      expect((await chamar(metodo, acao, { corpo: {} })).status).toBe(401);
      expect((await chamar(metodo, acao, { corpo: {}, token: LOCAL() })).status).toBe(403);
      if (metodo === "POST") expect((await chamar(metodo, acao, { corpo: {}, token: SO_VE() })).status).toBe(403);
    }
    expect(mockConsultas).toHaveLength(0);
  });
  test("a recusa traz a linha errada, antes do banco; o id que não é número tem a resposta do que não existe", async () => {
    const pessoa = { nome: "Lia Fontes" };
    let r = await chamar("POST", "ja-entregues", { token: GERAL(), corpo: { congregacaoId: 2, pessoa, linhas: [{ recibo: 60151 }, { recibo: "x" }] } });
    expect([r.status, r.body.linha, r.body.mensagem]).toEqual([422, 1, "Confira o número do recibo."]);
    r = await chamar("POST", "ja-entregues", { token: GERAL(), corpo: { pessoa, linhas: [{ recibo: 60151 }] } });
    expect([r.status, r.body.mensagem]).toEqual([422, "Escolha a congregação."]);
    r = await chamar("POST", "ja-entregues", { token: GERAL(), corpo: { congregacaoId: 2, linhas: [{ recibo: 60151 }] } });
    expect([r.status, r.body.mensagem]).toEqual([422, "Escolha quem está com os blocos."]);
    for (const id of [undefined, "1 OR 1=1", 1.5, 0, {}]) {
      expect((await chamar("GET", "ja-entregues", { token: GERAL(), query: { congregacaoId: id } })).status).toBe(404);
      expect((await chamar("POST", "corrigir-ja-entregue", { token: GERAL(), corpo: { blocoId: id, motivo: "x" } })).status).toBe(404);
    }
    r = await chamar("POST", "corrigir-ja-entregue", { token: GERAL(), corpo: { blocoId: 7 } });
    expect([r.status, r.body.mensagem]).toEqual([422, "Escreva o motivo da correção."]);
    expect(mockConsultas).toHaveLength(0);
  });
});

test("o que falta no pedido só é \"pulado\" depois de uma chegada (o M2 do portão); a faixa do bloco pelo número", () => {
  const l = { pedidos: 10, esperando: 9, noPedido: 9, jaEstavam: 0 };
  expect(regra.faltaNoPedido({ ...l, chegaram: 0 })).toEqual({ esperando: 10, pulados: 0 });
  expect(regra.faltaNoPedido({ ...l, chegaram: 9, esperando: 0 })).toEqual({ esperando: 0, pulados: 1 });
  expect([0, 1203].map(regra.faixaDoBloco)).toEqual(["1 a 50", "60.151 a 60.200"]);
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
