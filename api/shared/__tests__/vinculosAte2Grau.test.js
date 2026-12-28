// #245 (rodada 41, aprovada em 22/12/2026) — os vínculos de família até o 2º grau: a migração 232 (o grau e os 4 vínculos novos, sem mudar o que já está gravado),
// a conta do parentesco (o vínculo novo de 2º grau conta dois passos), o "neto dela" da ficha e a lista das Configurações (só a Geral).
// A prova contra o SQL Server de verdade: tools/e2e-localdb/e2e-245-vinculos-ate-2-grau.js.
const fs = require("fs");
const path = require("path");

let mockLinhas = [];
let mockConsultas = [];
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const r = { input: () => r, query: async (t) => { mockConsultas.push(t); return { recordset: mockLinhas }; } }; return r; } }),
  sql: { Int: 1 }
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn() }));

const auth = require("../auth");
const { existeParentescoAte2Grau } = require("../parentesco");
const { parentescoNaFicha } = require("../vinculosFamiliares");
const rota = require("../../VinculosTipos/index.js");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("232_")) || "";
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const codigo = TEXTO.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n").replace(/\s+/g, " ");

describe("migração 232", () => {
  test("os vínculos já gravados não mudam: nada toca em VinculosFamiliares, nada se apaga", () => {
    expect(NOME).toBe("232_vinculos_ate_2_grau.sql");
    expect(codigo).not.toMatch(/VinculosFamiliares\b/);
    expect(codigo).not.toMatch(/\bDROP\b|\bDELETE\b|\bMERGE\b/);
  });
  test("o grau e os nomes novos entram uma vez só, com a coluna; o nome que a Geral mudou fica", () => {
    const guarda = codigo.indexOf("IF COL_LENGTH(N'dbo.TiposVinculoFamiliar', N'Grau') IS NULL BEGIN");
    const fim = codigo.indexOf("COMMIT TRANSACTION; END");
    expect(guarda).toBeGreaterThanOrEqual(0);
    for (const m of codigo.matchAll(/UPDATE /g)) { expect(m.index).toBeGreaterThan(guarda); expect(m.index).toBeLessThan(fim); }
    expect(codigo).toMatch(/t\.RotuloDireto = v\.DiretoAntes/);
  });
  test("tio, sobrinho e primo ficam de fora", () => {
    expect(codigo).not.toMatch(/\btio|sobrinh|\bprimo/i);
    expect(codigo).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM dbo\.TiposVinculoFamiliar t WHERE t\.Codigo = v\.Codigo\)/);
  });
});

describe("a conta do parentesco", () => {
  // cada ligação: [de, para, passos]
  const banco = (L) => ({ request: () => ({ query: async (t) => {
    const ids = new Set(t.match(/IN \(([\d,]+)\)\s+OR/)[1].split(",").map(Number));
    return { recordset: L.filter(([a, b]) => ids.has(a) || ids.has(b)).map(([a, b, passos]) => ({ a, b, passos })) };
  } }) });
  const parente = async (L, de, ate, max) => (await existeParentescoAte2Grau(banco(L), {}, de, new Set([ate]), max)).encontrado;

  test("o vínculo novo de 2º grau, sozinho, conta; somado a mais um, passa do 2º grau", async () => {
    expect(await parente([[1, 2, 2]], 1, 2)).toBe(true);
    expect(await parente([[1, 2, 2]], 2, 1)).toBe(true);
    expect(await parente([[1, 2, 2], [1, 3, 1]], 2, 3)).toBe(false);   // o neto e outro filho da avó: tio
    expect(await parente([[1, 2, 2], [1, 3, 1]], 2, 3, 3)).toBe(true); // o 3º grau do relator (Art. 91)
    expect(await parente([[1, 2, 2], [2, 3, 2]], 1, 3, 3)).toBe(false);
  });
  test("os vínculos de antes contam como antes: um passo cada", async () => {
    expect(await parente([[1, 2], [2, 3]], 1, 3)).toBe(true);
    expect(await parente([[1, 2], [2, 3], [3, 4]], 1, 4)).toBe(false);
  });
  test("vale o caminho mais curto, venha ele antes ou depois do mais longo", async () => {
    const L = [[1, 2, 2], [1, 3, 1], [3, 2, 1], [2, 4, 1]];
    expect(await parente(L, 1, 4, 3)).toBe(true);
    expect(await parente([[1, 2, 2], [1, 2, 1], [2, 4, 1]], 1, 4)).toBe(true);
    expect(await parente([[1, 2, 1], [1, 2, 2], [2, 4, 1]], 1, 4)).toBe(true);
  });
});

describe("como fica na ficha", () => {
  test("a Rute (avó) vê o neto; o Pedro vê a avó, sem ligar de novo", () => {
    expect(parentescoNaFicha({ tipoCodigo: "AVO_NETO", donoEhMembro: true, sexoOutra: "M", sexoDono: "F" })).toBe("neto dela");
    expect(parentescoNaFicha({ tipoCodigo: "AVO_NETO", donoEhMembro: false, sexoOutra: "F", sexoDono: "M" })).toBe("avó dele");
    expect(parentescoNaFicha({ tipoCodigo: "PAI_FILHO", donoEhMembro: true, sexoOutra: "F", sexoDono: "F" })).toBe("filha dela");
    expect(parentescoNaFicha({ tipoCodigo: "CUNHADO", donoEhMembro: false, sexoOutra: "M", sexoDono: "F" })).toBe("cunhado dela");
  });
  test("sem o sexo na ficha, os dois jeitos; vínculo criado à mão, sem frase (a tela mostra o nome do vínculo)", () => {
    expect(parentescoNaFicha({ tipoCodigo: "IRMAO", donoEhMembro: true, sexoOutra: null, sexoDono: null })).toBe("irmão ou irmã");
    expect(parentescoNaFicha({ tipoCodigo: "PADRINHO", donoEhMembro: true, sexoOutra: "M", sexoDono: "M" })).toBeNull();
    expect(parentescoNaFicha({ tipoCodigo: "constructor", donoEhMembro: true, sexoOutra: "M", sexoDono: "M" })).toBeNull();
  });
});

describe("GET vinculos-tipos", () => {
  const ficha = (nivel, escopoCongregacoes, permissoes = ["pessoas"]) => auth.reassinarSessao({ membroId: 1, permissoes, nivel, escopoCongregacoes, termosPendentes: [],
    via: "SENHA", fator: { via: "CHAVE", em: Date.now() } });
  async function chamar(token) {
    const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
    await rota(context, { method: "GET", query: {}, body: {}, headers: token ? { "x-auth-token": token } : {} });
    return context.res;
  }
  beforeEach(() => { mockConsultas = []; mockLinhas = []; });
  test("sem sessão, 401; congregação e área, 403, sem tocar o banco", async () => {
    expect((await chamar(null)).status).toBe(401);
    expect((await chamar(ficha("CONGREGACAO", ["Central"]))).status).toBe(403);
    expect((await chamar(ficha("AREA", ["Central", "Norte"]))).status).toBe(403);
    expect((await chamar(ficha("GLOBAL", "TODAS", []))).status).toBe(403);
    expect(mockConsultas.filter((t) => /TiposVinculoFamiliar/.test(t))).toHaveLength(0);
  });
  test("a Geral recebe a lista na ordem do desenho; o vínculo criado à mão, no fim", async () => {
    mockLinhas = ["CUNHADO", "FEITO_A_MAO", "PAI_FILHO", "CONJUGE", "AVO_CONJUGE", "IRMAO", "SOGRO_GENRO_NORA", "AVO_NETO", "PADRASTO_ENTEADO"].map((codigo, i) => ({ tipoVinculoId: i + 1, codigo, ligacoes: i }));
    const r = await chamar(ficha("GLOBAL", "TODAS"));
    expect(r.status).toBe(200);
    expect(r.body.tipos.map((t) => t.codigo)).toEqual(["CONJUGE", "PAI_FILHO", "SOGRO_GENRO_NORA", "PADRASTO_ENTEADO", "IRMAO", "AVO_NETO", "CUNHADO", "AVO_CONJUGE", "FEITO_A_MAO"]);
  });
});
