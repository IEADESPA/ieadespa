// #295 — a cadeira (Assentos) e a vaga de comissão (ComissaoMembros) com início no futuro não contam antes do dia, no dia de Belém. Aqui, a condição em cada
// consulta que diz quem é do órgão hoje; o dia virando no SQL Server de verdade está em tools/e2e-localdb/e2e-295-cadeira-inicio-futuro.js.
let mockConsultas = [];
let mockLinhas = () => [];
jest.mock("../db", () => {
  const pool = { request: () => { const inputs = {}; return { input(n, _t, v) { inputs[n] = v; return this; },
    query: async (t) => { mockConsultas.push({ sql: t, inputs }); return { recordset: mockLinhas(t), rowsAffected: [1] }; } }; } };
  const sql = new Proxy({ Transaction: class { async begin() {} async commit() {} async rollback() {} }, Request: function () { return pool.request(); } },
    { get: (alvo, nome) => (nome in alvo ? alvo[nome] : () => undefined) });
  return { getPool: async () => pool, sql };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../financeiroSeguro", () => ({ ...jest.requireActual("../financeiroSeguro"), obterTrava: jest.fn(async () => true) }));
jest.mock("../criseSegurancaDb", () => ({ ...jest.requireActual("../criseSegurancaDb"), presidenteAtual: jest.fn(async () => null) }));

const { getPool, sql } = require("../db");
const { cadeiraComecou, hojeBrasilia, HOJE_BRASILIA_SQL } = require("../dataBrasilia");
const comissoes = require("../comissoes");
const diretoria = require("../diretoria");

beforeEach(() => { mockConsultas = []; mockLinhas = (t) => (/SELECT TOP 1 OrgaoId FROM Orgaos/.test(t) ? [{ OrgaoId: 3 }] : []); });
afterEach(() => jest.useRealTimers());

// As consultas do texto pedido, cada uma com a condição do dia.
const conferir = (tabela, condicao, quantas = 1) => {
  const lidas = mockConsultas.filter((c) => new RegExp(`FROM ${tabela}\\b`).test(c.sql));
  expect(lidas.length).toBe(quantas);
  for (const c of lidas) expect(c.sql).toContain(condicao);
};
const HOJE = "2027-12-31";

test("a condição: sem início ou já começada, no dia de Belém", () => {
  expect(cadeiraComecou("a")).toBe(`(a.DataInicio IS NULL OR a.DataInicio <= ${HOJE_BRASILIA_SQL})`);
  expect(cadeiraComecou("a", "@h")).toBe("(a.DataInicio IS NULL OR a.DataInicio <= @h)");
});

describe("as comissões", () => {
  test.each([["CFO", "composicaoCFO", "Assentos", "a"], ["CEP", "composicaoCEP", "Assentos", "a"], ["CCJ", "composicaoCCJ", "ComissaoMembros", "c"]])("%s", async (_n, funcao, tabela, apelido) => {
    await comissoes[funcao](await getPool());
    conferir(tabela, cadeiraComecou(apelido));
  });
  test("a PMO e os mestres da CDER", async () => {
    await comissoes.composicaoPorSiglaEleita(await getPool(), "PMO");
    await comissoes.composicaoCDER(await getPool(), HOJE, new Set());
    conferir("ComissaoMembros", cadeiraComecou("c"), 2);
  });
  test("quem é posto na comissão às 22h de Belém começa no mesmo dia, e já conta", async () => {
    jest.useFakeTimers({ now: new Date("2028-01-01T01:00:00Z"), doNotFake: ["nextTick", "setImmediate", "setTimeout", "queueMicrotask"] });
    mockLinhas = (t) => (/INSERT INTO ComissaoMembros/.test(t) ? [{ ComissaoMembroId: 9 }] : /FROM MembroReferencia WHERE/.test(t) ? [{ MembroId: 40, SituacaoMembro: "EM_COMUNHAO" }] : []);
    const token = require("../auth").reassinarSessao({ membroId: 1, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() } });
    const context = { bindingData: { sigla: "CCJ" }, log: { error() {}, info() {}, warn() {} } };
    await require("../../GestaoComissoes/index.js")(context, { method: "POST", query: {}, body: { membroId: 40 }, headers: { "x-auth-token": token } });
    expect(context.res.status).toBe(201);
    const gravou = mockConsultas.find((c) => /INSERT INTO ComissaoMembros/.test(c.sql));
    expect(gravou.sql).toMatch(/\(Sigla, MembroId, Qualificacao, DataInicio\)/);
    expect(gravou.inputs.hoje).toBe("2027-12-31");
  });
});

describe("quem exerce a cadeira", () => {
  test("o caminho da pessoa na CLI", async () => {
    await require("../afmDb").caminhosNaCLI(await getPool(), 40);
    conferir("Assentos", cadeiraComecou("a"));
  });
  test("os conselheiros que votam no Conselho Fiscal", async () => {
    const pool = await getPool();
    await require("../finAberturaDb").conselheiros(() => pool.request(), HOJE);
    conferir("Assentos", cadeiraComecou("a", "@h"));
    expect(mockConsultas.find((c) => /FROM Assentos/.test(c.sql)).inputs.h).toBe(HOJE);
  });
  test("o Conselho Fiscal que acompanha os Distritos", async () => {
    await require("../distritosDb").montarAlcance(await getPool(), { membroId: 40, geral: false, hoje: HOJE });
    conferir("Assentos o|Assentos a JOIN", cadeiraComecou("a", "@h"));
  });
  test("o parecer do Conselho Consultivo Técnico", async () => {
    await require("../parecerViabilidade").membroNoConselhoConsultivo(await getPool(), 40);
    conferir("Assentos", cadeiraComecou("a"));
  });
  test("o Presidente em exercício", async () => {
    await diretoria.ehPresidenteAtual(await getPool(), sql, 40);
    conferir("Assentos", cadeiraComecou("Assentos"));
  });
  test("a sucessão: o Presidente, os vices e o CEI", async () => {
    await diretoria.calcularSucessaoPresidencial(await getPool(), sql, 3, 4);
    conferir("Assentos", cadeiraComecou("a"), 3);
  });
});

test("as conferências antes de pôr alguém olham também quem já foi escolhido e ainda não começou", async () => {
  const pool = await getPool();
  await diretoria.validarIncompatibilidadeExecutiva(pool, sql, 40, "CEI");
  await diretoria.cargoJaOcupado(pool, sql, 3, "PRESIDENTE", "DIRETORIA_EXECUTIVA");
  await diretoria.idsDaDiretoria(pool);
  const lidas = mockConsultas.filter((c) => /FROM Assentos/.test(c.sql));
  expect(lidas.length).toBe(3);
  for (const c of lidas) expect(c.sql).not.toMatch(/DataInicio/);
});

// Toda leitura das duas tabelas na api: [quantas consultas, quantas só contam a cadeira que já começou]. A leitura nova entra aqui com a escolha feita.
test("cada consulta das cadeiras e das vagas escolheu se olha o dia do início", () => {
  const fs = require("fs"), path = require("path"), raiz = path.join(__dirname, "..", "..");
  const esperado = {
    "GestaoAssentos/index.js": [2, 0],            // a lista e o encerrar: todas as abertas
    "GestaoComissoes/index.js": [2, 0],           // o encerrar e o limite de vagas: a vaga de quem começa depois já está tomada
    "GestaoOuvidoria/index.js": [1, 0], "shared/anexos.js": [1, 0], "shared/ouvidoria.js": [1, 0],   // o conflito de interesse: vale também para quem foi escolhido
    "MeusDadosLGPD/index.js": [1, 0], "shared/saidaRolDb.js": [1, 0],   // o histórico inteiro da pessoa
    "shared/painelMembros.js": [2, 0],            // o aviso das cadeiras a encerrar
    "MinhaFrequencia/index.js": [1, 1], "shared/afmDb.js": [1, 1], "shared/avisoCargoDaGeral.js": [1, 1], "shared/comissoes.js": [5, 5], "shared/distritosDb.js": [1, 1],
    "shared/diretoria.js": [8, 4],                // sem o dia: o acúmulo, o cargo ocupado, a recusa da posse e o parentesco
    "shared/entidadesVinculadasDb.js": [2, 1],    // sem o dia: o parentesco
    "shared/finAberturaDb.js": [1, 1], "shared/missoesDb.js": [1, 1], "shared/parecerViabilidade.js": [1, 1],
    "shared/universo.js": [2, 2]
  };
  const achado = {};
  const andar = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "__tests__") continue;
    const cheio = path.join(dir, e.name);
    if (e.isDirectory()) { andar(cheio); continue; }
    if (!e.name.endsWith(".js")) continue;
    const texto = fs.readFileSync(cheio, "utf8").split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join("\n").replace(/const cadeiraValendo = [^;]*;/, "").replace(/\$\{cadeiraValendo\(dia\)\}/g, '${cadeiraComecou("a")}');
    const leituras = (texto.match(/\b(?:FROM|JOIN)\s+(?:dbo\.)?(?:Assentos|ComissaoMembros)\b/g) || []).length;
    if (leituras) achado[path.relative(raiz, cheio).replace(/\\/g, "/")] = [leituras, (texto.match(/\$\{cadeiraComecou\(/g) || []).length];
  } };
  andar(raiz);
  expect(achado).toEqual(esperado);
});
