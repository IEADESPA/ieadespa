// #247 — a Geral escolhe os meses do batismo (decisão do responsável, 22/12/2026): a rota /api/meses-batismo de verdade contra um banco simulado por texto.
let mockMeses = "5,10";
let mockTurmas = [];
let mockConsultas = [];
let mockFim = [];
jest.mock("../db", () => {
  const novo = (naTransacao) => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...i }, naTransacao });
    if (/SELECT Meses FROM BatismoParametros/.test(texto)) return { recordset: [{ Meses: mockMeses }], rowsAffected: [1] };
    if (/UPDATE BatismoParametros/.test(texto)) { mockMeses = i.meses; return { recordset: [], rowsAffected: [1] }; }
    if (/FROM TurmasBatismo/.test(texto)) return { recordset: mockTurmas, rowsAffected: [mockTurmas.length] };
    if (/INSERT INTO TurmasBatismo/.test(texto)) return { recordset: [{ TurmaId: 9 }], rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() { mockFim.push("commit"); } async rollback() { mockFim.push("rollback"); } }
  return {
    getPool: async () => ({ request: () => novo(false) }),
    sql: new Proxy({}, { get: (_a, k) => (k === "Transaction" ? Transaction : k === "Request" ? function () { return novo(true); } : () => undefined) })
  };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const { registrarAuditoriaNaTransacao } = require("../auditoria");
const { MSG_GERAL } = require("../escopoRotas");
const batismo = require("../batismo");
const { hojeBrasilia } = require("../dataBrasilia");
const hMeses = require("../../GestaoMesesBatismo/index.js");
const hTurmas = require("../../GestaoTurmasBatismo/index.js");

const token = (extra) => auth.reassinarSessao({ membroId: 1, via: "SENHA", nivel: "GLOBAL", permissoes: ["consagracoes"], escopoCongregacoes: "TODAS", termosPendentes: [], ...extra });
const GERAL = token();
async function chamar(handler, metodo, tk, corpo) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {} } };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: tk ? { "x-auth-token": tk } : {} });
  return context.res;
}
const gravou = () => mockConsultas.some((c) => /^\s*(SET XACT_ABORT ON;\s*)?(UPDATE|INSERT|DELETE)/.test(c.sql));

beforeEach(() => { mockMeses = "5,10"; mockTurmas = []; mockConsultas = []; mockFim = []; registrarAuditoriaNaTransacao.mockClear(); });

describe("a regra", () => {
  test("a turma só cai num mês escolhido (o dia 1º e o último dia do mês não escapam para o mês vizinho)", () => {
    expect(batismo.mesValidoParaTurma("2027-05-01", [5, 10])).toBe(true);
    expect(batismo.mesValidoParaTurma("2027-05-31", [5, 10])).toBe(true);
    expect(batismo.mesValidoParaTurma("2027-06-01", [5, 10])).toBe(false);
    expect(batismo.mesValidoParaTurma("2027-04-30", [5, 10])).toBe(false);
    expect(batismo.mesValidoParaTurma("lixo", [5, 10])).toBe(false);
  });
  // noutro processo, com o fuso escolhido: no de Brasília o dia 1º cairia no mês anterior, e no das ilhas Kiritimati o último dia cairia no seguinte. Assim o
  // teste acusa em qualquer máquina, também na do GitHub (que anda em UTC)
  test.each(["America/Sao_Paulo", "Pacific/Kiritimati", "UTC"])("no fuso %s, o mesmo mês", (TZ) => {
    const codigo = `const { mesValidoParaTurma: m } = require(${JSON.stringify(require.resolve("../batismo"))});
      process.stdout.write(JSON.stringify([new Date("2027-05-01").getTimezoneOffset(), ["2027-05-01", "2027-05-31", "2027-05-31T23:00:00Z", "2027-06-01", "2027-04-30"].map((d) => m(d, [5]))]));`;
    const [fuso, meses] = JSON.parse(require("child_process").execFileSync(process.execPath, ["-e", codigo], { env: { ...process.env, TZ }, encoding: "utf8" }));
    expect(fuso).toBe({ "America/Sao_Paulo": 180, "Pacific/Kiritimati": -840, UTC: 0 }[TZ]);   // o fuso pegou mesmo
    expect(meses).toEqual([true, true, true, false, false]);
  });
  test("o texto dos meses, em português", () => {
    expect(batismo.textoDosMeses([5, 10])).toBe("maio e outubro");
    expect(batismo.textoDosMeses([3, 7, 11])).toBe("março, julho e novembro");
    expect(batismo.textoDosMeses([12])).toBe("dezembro");
  });
});

describe("quem escolhe", () => {
  test.each([
    ["liderança da congregação", { nivel: "CONGREGACAO", escopoCongregacoes: ["A"] }],
    ["papel Global preso a uma congregação", { escopoCongregacoes: ["A"] }],
    ["papel local com o escopo de todas", { nivel: "CONGREGACAO" }]
  ])("%s: lê os meses, e gravar é 403 antes do banco", async (_n, extra) => {
    const tk = token(extra);
    expect(await chamar(hMeses, "PUT", tk, { meses: [3] })).toMatchObject({ status: 403, body: { mensagem: MSG_GERAL } });
    expect(mockConsultas).toHaveLength(0);
    const r = await chamar(hMeses, "GET", tk);
    expect(r.body).toEqual({ sucesso: true, meses: [5, 10], texto: "maio e outubro" });
  });
  test("a Geral sem a permissão do batismo: 403 para ler e para gravar; sem sessão: 401", async () => {
    const tk = token({ permissoes: ["pessoas"] });
    expect((await chamar(hMeses, "GET", tk)).status).toBe(403);
    expect((await chamar(hMeses, "PUT", tk, { meses: [3] })).status).toBe(403);
    expect((await chamar(hMeses, "GET")).status).toBe(401);
    expect((await chamar(hMeses, "PUT", undefined, { meses: [3] })).status).toBe(401);
    expect(mockConsultas).toHaveLength(0);
  });
});

describe("a Geral muda os meses", () => {
  test("grava em ordem e sem repetir, com a Auditoria na mesma transação", async () => {
    const r = await chamar(hMeses, "PUT", GERAL, { meses: [11, 3, 7, 3] });
    expect(r).toMatchObject({ status: 200, body: { sucesso: true, meses: [3, 7, 11], texto: "março, julho e novembro", foraDosMeses: [] } });
    expect(mockMeses).toBe("3,7,11");
    expect(mockConsultas.find((c) => /UPDATE BatismoParametros/.test(c.sql)).naTransacao).toBe(true);
    expect(registrarAuditoriaNaTransacao.mock.calls[0][1]).toMatchObject({ tabela: "BatismoParametros", usuarioId: 1, dadosAntes: { meses: [5, 10] }, dadosDepois: { meses: [3, 7, 11] } });
    expect(mockFim).toEqual(["commit"]);
  });
  test("os mesmos meses de antes: nada muda e nada vai para a Auditoria", async () => {
    expect((await chamar(hMeses, "PUT", GERAL, { meses: [10, 5] })).body.sucesso).toBe(true);
    expect(gravou()).toBe(false);
    expect(registrarAuditoriaNaTransacao).not.toHaveBeenCalled();
  });
  test.each([[undefined], [null], [[]], ["5,10"], [{ 0: 5 }], [[0]], [[13]], [[5.5]], [["5"]], [[null]], [[5, "x"]], [["5; DROP TABLE TurmasBatismo"]], [Array(13).fill(5)]])(
    "lixo (%j): 400 e nada gravado", async (meses) => {
      expect((await chamar(hMeses, "PUT", GERAL, { meses })).status).toBe(400);
      expect(mockConsultas).toHaveLength(0);
    });
  test("sem corpo: 400", async () => {
    expect((await chamar(hMeses, "PUT", GERAL)).status).toBe(400);
  });
  test("falhou ao gravar: desfaz tudo", async () => {
    registrarAuditoriaNaTransacao.mockRejectedValueOnce(new Error("banco"));
    await expect(chamar(hMeses, "PUT", GERAL, { meses: [3] })).rejects.toThrow("banco");
    expect(mockFim).toEqual(["rollback"]);
  });
  test("o batismo já marcado em outro mês fica de pé, e a Geral é avisada (na resposta e sempre que abre a tela)", async () => {
    mockTurmas = [{ dataBatismo: "2027-05-09", local: "Templo Sede" }, { dataBatismo: "2027-07-11", local: "Central" }];
    const fora = [{ dataBatismo: "2027-05-09", local: "Templo Sede" }];
    expect((await chamar(hMeses, "PUT", GERAL, { meses: [3, 7, 11] })).body.foraDosMeses).toEqual(fora);
    expect(mockConsultas.some((c) => /(UPDATE|DELETE).*TurmasBatismo/s.test(c.sql))).toBe(false);
    expect((await chamar(hMeses, "GET", GERAL)).body.foraDosMeses).toEqual(fora);
    const lida = mockConsultas.find((c) => /FROM TurmasBatismo/.test(c.sql));
    expect(lida.sql).toMatch(/Status = 'ABERTA' AND DataBatismo >= @hoje/);   // a turma aberta de data que já passou não é "já marcada"
    expect(lida.inputs.hoje).toBe(hojeBrasilia());
  });
});

describe("marcar o batismo segue a escolha da Geral", () => {
  const criar = (dataBatismo) => chamar(hTurmas, "POST", GERAL, { dataBatismo, local: "Templo Sede", tipoLocal: "TEMPLO" });
  test("até a Geral mudar: maio e outubro", async () => {
    expect((await criar("2027-05-09")).status).toBe(201);
    const r = await criar("2027-07-11");
    expect(r.status).toBe(400);
    expect(r.body.mensagem).toMatch(/maio e outubro/);
    expect(mockConsultas.filter((c) => /INSERT INTO TurmasBatismo/.test(c.sql))).toHaveLength(1);
  });
  test("depois da mudança: os meses novos, e maio não vale mais", async () => {
    mockMeses = "3,7,11";
    expect((await criar("2027-07-11")).status).toBe(201);
    const r = await criar("2027-05-09");
    expect(r.status).toBe(400);
    expect(r.body.mensagem).toMatch(/março, julho e novembro/);
  });
});
