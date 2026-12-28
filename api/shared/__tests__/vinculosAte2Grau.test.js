// #245 (rodada 41, aprovada em 22/12/2026) — os vínculos de família até o 2º grau: a migração 232 (o grau e os 4 vínculos novos, sem mudar o que já está gravado),
// a conta do parentesco (o vínculo novo de 2º grau conta dois passos), o "neto dela" da ficha e a lista das Configurações (só a Geral).
// A migração roda no SQL Server de verdade (a ida, a ida de novo, a volta e a ida depois da volta) em tools/e2e-localdb/e2e-245-vinculos-ate-2-grau.js; aqui fica
// só a guarda do texto, que o CI sem banco consegue ler.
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
const { naFicha } = require("../vinculosFamiliares");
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
  test("os nomes novos entram uma vez só, com a coluna; o nome que a Geral mudou fica", () => {
    const guarda = codigo.indexOf("IF COL_LENGTH(N'dbo.TiposVinculoFamiliar', N'Grau') IS NULL BEGIN");
    const fim = codigo.indexOf("COMMIT TRANSACTION; END");
    expect(guarda).toBeGreaterThanOrEqual(0);
    for (const m of codigo.matchAll(/SET RotuloDireto/g)) { expect(m.index).toBeGreaterThan(guarda); expect(m.index).toBeLessThan(fim); }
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

// O sentido gravado não é confiável (o portão de 28/12/2026, B1): o lado sai do responsável legal e das datas de nascimento, nunca de quem é MembroId.
describe("como fica na ficha", () => {
  const ANO = 365;
  const T = { CONJUGE: ["Cônjuge de", null], PAI_FILHO: ["Pai ou mãe de", "Filho(a) de"], AVO_NETO: ["Avô ou avó de", "Neto(a) de"], PADRASTO_ENTEADO: ["Padrasto ou madrasta de", "Enteado(a) de"],
    SOGRO_GENRO_NORA: ["Sogro(a) de", "Genro ou nora de"], CUNHADO: ["Cunhado(a) de", null], IRMAO: ["Irmão ou irmã de", null], PADRINHO: ["Padrinho de", "Afilhado(a) de"] };
  // a linha como o banco a devolve para a ficha de alguém. `maisVelha`: quantos dias a outra pessoa nasceu antes da dona da ficha (null = falta um nascimento)
  const linha = (tipoCodigo, donoEhMembro, extra = {}) => ({ vinculoId: 1, outraPessoaId: 2, outraPessoaNome: "Teste", tipoCodigo, grau: 1, donoEhMembro: donoEhMembro ? 1 : 0, sexoOutra: "F", sexoDono: "M",
    rotuloDireto: T[tipoCodigo][0], rotuloInverso: T[tipoCodigo][1], responsavelLegal: 0, maisVelha: null, outraPessoaEhResponsavel: 0, ...extra });
  const ver = (...a) => { const { rotulo, parentesco } = naFicha(linha(...a)); return [rotulo, parentesco]; };

  test("a mãe e o filho pequeno, gravados nos dois sentidos: a data de nascimento diz quem é quem, nas duas fichas", () => {
    for (const donoEhMembro of [true, false]) {
      expect(ver("PAI_FILHO", donoEhMembro, { maisVelha: 25 * ANO })).toEqual(["Pai ou mãe de", "mãe dele"]);
      expect(ver("PAI_FILHO", donoEhMembro, { maisVelha: -25 * ANO })).toEqual(["Filho(a) de", "filha dele"]);
      expect(ver("AVO_NETO", donoEhMembro, { maisVelha: 60 * ANO })).toEqual(["Avô ou avó de", "avó dele"]);
      expect(ver("AVO_NETO", donoEhMembro, { maisVelha: -60 * ANO, sexoOutra: "M", sexoDono: "F" })).toEqual(["Neto(a) de", "neto dela"]);
    }
  });
  test("sem as datas, vale o responsável legal, que é sempre a ponta MembroParenteId", () => {
    expect(ver("PAI_FILHO", true, { responsavelLegal: 1 })).toEqual(["Pai ou mãe de", "mãe dele"]);
    expect(ver("PAI_FILHO", false, { responsavelLegal: 1 })).toEqual(["Filho(a) de", "filha dele"]);
    expect(ver("AVO_NETO", true, { responsavelLegal: 1 })).toEqual(["Avô ou avó de", "avó dele"]);
    expect(ver("PADRASTO_ENTEADO", true, { responsavelLegal: 1 })).toEqual(["Padrasto ou madrasta de", "madrasta dele"]);
  });
  test("sem sinal nenhum, o rótulo neutro nos dois sentidos, nunca um palpite", () => {
    for (const donoEhMembro of [true, false]) {
      expect(ver("PAI_FILHO", donoEhMembro)).toEqual(["Pai ou mãe de / Filho(a) de", "pai/mãe ou filho(a)"]);
      expect(ver("AVO_NETO", donoEhMembro)).toEqual(["Avô ou avó de / Neto(a) de", "avô/avó ou neto(a)"]);
      expect(ver("PADRASTO_ENTEADO", donoEhMembro)[1]).toBe("padrasto/madrasta ou enteado(a)");
      // a idade não prova quem é o sogro nem o padrasto
      expect(ver("SOGRO_GENRO_NORA", donoEhMembro, { maisVelha: 30 * ANO })[1]).toBe("sogro(a) ou genro/nora");
      expect(ver("PADRASTO_ENTEADO", donoEhMembro, { maisVelha: 30 * ANO })[1]).toBe("padrasto/madrasta ou enteado(a)");
    }
  });
  test("os sinais que se contradizem, ou datas que não cabem no parentesco: neutro", () => {
    expect(ver("PAI_FILHO", true, { responsavelLegal: 1, maisVelha: -30 * ANO })[1]).toBe("pai/mãe ou filho(a)");   // o filho é o curador do pai idoso
    expect(ver("PAI_FILHO", false, { responsavelLegal: 1, maisVelha: 30 * ANO })[1]).toBe("pai/mãe ou filho(a)");
    expect(ver("PADRASTO_ENTEADO", true, { responsavelLegal: 1, maisVelha: -5 * ANO })[1]).toBe("padrasto/madrasta ou enteado(a)");
    for (const maisVelha of [0, 3 * ANO, -3 * ANO]) expect(ver("PAI_FILHO", true, { maisVelha })[1]).toBe("pai/mãe ou filho(a)");
    expect(ver("AVO_NETO", true, { maisVelha: 12 * ANO })[1]).toBe("avô/avó ou neto(a)");
  });
  test("o vínculo igual dos dois lados não precisa de sinal; sem o sexo, os dois jeitos; o criado à mão fica com o nome dele", () => {
    expect(ver("CUNHADO", false, { sexoOutra: "M", sexoDono: "F" })).toEqual(["Cunhado(a) de", "cunhado dela"]);
    expect(ver("IRMAO", true, { sexoOutra: null, sexoDono: null })).toEqual(["Irmão ou irmã de", "irmão ou irmã"]);
    expect(ver("PADRINHO", true)).toEqual(["Padrinho de", null]);
    expect(ver("PADRINHO", false)).toEqual(["Afilhado(a) de", null]);
  });
  test("a resposta não leva o sexo, a diferença de idade nem os sinais usados", () => {
    expect(Object.keys(naFicha(linha("PAI_FILHO", true, { maisVelha: 25 * ANO }))).sort())
      .toEqual(["grau", "outraPessoaEhResponsavel", "outraPessoaId", "outraPessoaNome", "parentesco", "rotulo", "tipoCodigo", "vinculoId"]);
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
