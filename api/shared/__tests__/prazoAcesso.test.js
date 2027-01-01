// O prazo do acesso com DATA exata (issue #148, decisão do responsável de 10/12/2026: os acessos da gestão vencem em 31/12/2027). Em Permissões, uma a uma e
// em lote, o prazo vai em meses contados do dia (como sempre) ou por data ("vale até dd/mm/aaaa", inclusive: o acesso some no dia seguinte, shared/
// sessaoLideranca.js). A data no passado é recusada com a mensagem clara; os dois juntos também. A regra pura (shared/prazoAcesso.js) e a gravação
// (GestaoLideranca).
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const request = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (completo) => {
    const texto = completo.replace("SET XACT_ABORT ON;\n", "");
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return request(); } }
  return { getPool: async () => ({ request }), sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
const mockAuditoria = jest.fn(async () => true);
jest.mock("../auditoria", () => ({ registrarAuditoria: (...a) => mockAuditoria(...a), sha256: () => "" }));
jest.mock("../trilhas", () => ({ avaliarRequisitos: jest.fn(async () => ({ bloqueado: false })) }));
jest.mock("../canaisDb", () => ({ sincronizarSucessoes: jest.fn(async () => ({})) }));

const auth = require("../auth");
const { lerPrazo } = require("../prazoAcesso");
const handler = require("../../GestaoLideranca/index.js");

const HOJE = "2026-12-28";
describe("lerPrazo: meses ou data (regra pura)", () => {
  test("sem prazo: nada muda (como antes)", () => {
    expect(lerPrazo({}, HOJE)).toEqual({ ok: true, duracaoMeses: null, ativoAte: null });
    expect(lerPrazo({ duracaoMeses: "", ativoAte: "" }, HOJE)).toEqual({ ok: true, duracaoMeses: null, ativoAte: null });
  });
  test("os meses continuam (o número ou o texto da tela)", () => {
    expect(lerPrazo({ duracaoMeses: 12 }, HOJE)).toEqual({ ok: true, duracaoMeses: 12, ativoAte: null });
    expect(lerPrazo({ duracaoMeses: "13" }, HOJE)).toEqual({ ok: true, duracaoMeses: 13, ativoAte: null });
  });
  test("a data exata: o dia de 31/12/2027, e hoje também vale (até o dia, inclusive)", () => {
    expect(lerPrazo({ ativoAte: "2027-12-31" }, HOJE)).toEqual({ ok: true, duracaoMeses: null, ativoAte: "2027-12-31" });
    expect(lerPrazo({ ativoAte: HOJE }, HOJE)).toEqual({ ok: true, duracaoMeses: null, ativoAte: HOJE });
  });
  // M-1 do portão de 10/12/2026: o "hoje" é o de Belém/Brasília (UTC-3), não o do servidor (UTC). Das 21h à meia-noite o servidor já está no dia seguinte.
  test("o hoje do relógio é o de Belém: às 21h30 de 31/12/2027 (já 01/01 em UTC), o próprio 31/12 ainda vale e o 30/12 não", () => {
    jest.useFakeTimers({ now: new Date("2028-01-01T00:30:00Z"), doNotFake: ["nextTick", "setImmediate"] });
    try {
      expect(lerPrazo({ ativoAte: "2027-12-31" })).toEqual({ ok: true, duracaoMeses: null, ativoAte: "2027-12-31" });
      expect(lerPrazo({ ativoAte: "2027-12-30" }).ok).toBe(false);
    } finally { jest.useRealTimers(); }
  });
  test("a data no passado: recusada, com a data na mensagem em dd/mm/aaaa", () => {
    const r = lerPrazo({ ativoAte: "2026-12-27" }, HOJE);
    expect(r.ok).toBe(false);
    expect(r.mensagem).toBe("A data final do acesso (27/12/2026) já passou: escolha hoje ou um dia depois.");
  });
  test.each(["2027-02-30", "31/12/2027", "2027-13-01", "amanhã", "2027-12-31T00:00:00", 20271231, true, {}, ["2027-12-31"]])("data que não é data (%p): recusada", (v) => {
    expect(lerPrazo({ ativoAte: v }, HOJE)).toEqual({ ok: false, mensagem: "A data final do acesso não é uma data válida. Use o calendário do campo." });
  });
  test("a data longe demais (um ano digitado errado): recusada", () => {
    expect(lerPrazo({ ativoAte: "2207-12-31" }, HOJE)).toEqual({ ok: false, mensagem: "A data final do acesso passa de 50 anos: confira o ano." });
  });
  test("os meses e a data juntos: recusados (escolha um)", () => {
    expect(lerPrazo({ duracaoMeses: 12, ativoAte: "2027-12-31" }, HOJE)).toEqual({ ok: false, mensagem: "Escolha o prazo em meses OU a data final, não os dois." });
  });
  test.each([0, -1, 1.5, "abc", 601, true])("meses fora de 1 a 600 (%p): recusados", (v) => {
    expect(lerPrazo({ duracaoMeses: v }, HOJE)).toEqual({ ok: false, mensagem: "O prazo em meses vai de 1 a 600." });
  });
});

// ---- a gravação (GestaoLideranca) ----
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const gravacoes = () => mockConsultas.filter((c) => /^\s*(INSERT INTO Lideranca|UPDATE Lideranca)/.test(c.sql));
const token = () => auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, permissoes: ["permissoes"],
  nivel: "GLOBAL", escopoCongregacoes: "TODAS" });
async function chamar(corpo, ligado = {}) {
  const context = { bindingData: ligado, log: { error() {}, info() {}, warn() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-auth-token": token() } });
  return context.res;
}
// pessoas 20 e 21 existem; o papel 2 é de congregação; a unidade 7 existe
function banco({ lideranca = [] } = {}) {
  quando(/FROM MembroReferencia WHERE MembroId = @id/, (i) => ([20, 21].includes(i.id) ? [{ MembroId: i.id }] : []));
  quando(/SELECT PapelId, Nivel FROM Papeis WHERE PapelId = @id/, (i) => (i.id === 2 ? [{ PapelId: 2, Nivel: "CONGREGACAO" }] : []));
  quando(/SELECT LiderancaId, PapelId, EscopoTipo, EscopoId FROM Lideranca WHERE MembroId = @id/, lideranca);
  quando(/SELECT 1 AS ok FROM Congregacoes WHERE/, (i) => (i.id === 7 ? [{ ok: 1 }] : []));
  quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 7, Nome: "Congregação de Teste" }]);   // aberta (#370)
}
const concede = (extra) => ({ membroId: 20, papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7, ...extra });
const amanha = () => new Date(Date.now() - 3 * 3600 * 1000 + 86400000).toISOString().slice(0, 10);
const ontem = () => new Date(Date.now() - 3 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
beforeEach(() => { mockRegras = []; mockConsultas = []; mockAuditoria.mockClear(); });

describe("GestaoLideranca: o prazo por data exata (#148)", () => {
  test("acesso novo com a data: grava AtivoAte = a data", async () => {
    banco();
    const r = await chamar(concede({ ativoAte: "2027-12-31" }));
    expect(r.body.sucesso).toBe(true);
    const g = gravacoes();
    expect(g).toHaveLength(1);
    expect(g[0].sql).toMatch(/INSERT INTO Lideranca/);
    expect(g[0].sql).toMatch(/WHEN @ativoAte IS NOT NULL THEN @ativoAte/);
    expect(g[0].inputs.ativoAte).toBe("2027-12-31");
    expect(mockAuditoria).toHaveBeenCalledWith(expect.objectContaining({ dadosDepois: expect.objectContaining({ ativoAte: "2027-12-31" }) }));
  });

  test("quem já tem o acesso: a data renova o prazo (UPDATE com AtivoAte = a data)", async () => {
    banco({ lideranca: [{ LiderancaId: 1, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }] });
    const r = await chamar(concede({ ativoAte: amanha() }));
    expect(r.body.sucesso).toBe(true);
    const g = gravacoes();
    expect(g).toHaveLength(1);
    expect(g[0].sql).toMatch(/UPDATE Lideranca SET [^;]*AtivoAte = @ativoAte/);
    expect(g[0].inputs.ativoAte).toBe(amanha());
  });

  test("os meses continuam como antes", async () => {
    banco({ lideranca: [{ LiderancaId: 1, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }] });
    const r = await chamar(concede({ duracaoMeses: "12" }));
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].sql).toMatch(/AtivoAte = DATEADD\(month, @duracaoMeses/);
    expect(gravacoes()[0].inputs.duracaoMeses).toBe(12);
  });

  test("sem prazo: o UPDATE não mexe no AtivoAte (uma suspensão em andamento fica)", async () => {
    banco({ lideranca: [{ LiderancaId: 1, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }] });
    await chamar(concede());
    expect(gravacoes()[0].sql).not.toMatch(/AtivoAte/);
  });

  test("a data no passado: recusada com a mensagem, sem gravar", async () => {
    banco();
    const r = await chamar(concede({ ativoAte: ontem() }));
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/^A data final do acesso \(\d{2}\/\d{2}\/\d{4}\) já passou: escolha hoje ou um dia depois\.$/);
    expect(gravacoes()).toHaveLength(0);
  });

  test("no lote: a data vale para todos; a data no passado recusa o lote inteiro antes de gravar", async () => {
    banco();
    const r = await chamar({ membroIds: [20, 21], papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7, ativoAte: "2027-12-31" }, { membroId: "lote" });
    expect(r.body.sucesso).toBe(true);
    expect(r.body.resultados.map((x) => x.sucesso)).toEqual([true, true]);
    expect(gravacoes().map((g) => g.inputs.ativoAte)).toEqual(["2027-12-31", "2027-12-31"]);
    mockConsultas = [];
    const passado = await chamar({ membroIds: [20, 21], papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7, ativoAte: ontem() }, { membroId: "lote" });
    expect(passado.body.sucesso).toBe(false);
    expect(passado.body.mensagem).toMatch(/já passou/);
    expect(gravacoes()).toHaveLength(0);
  });
});

describe("a tela de Permissões: o campo da data, uma a uma e em lote (#148)", () => {
  const fs = require("fs");
  const path = require("path");
  const RAIZ = path.join(__dirname, "..", "..", "..");
  const html = fs.readFileSync(path.join(RAIZ, "app", "index.html"), "utf8");
  const js = fs.readFileSync(path.join(RAIZ, "app", "modulos", "permissoes.js"), "utf8");
  test.each(["permissao", "lote"])("%s: o campo de data ao lado dos meses, e ele vai no pedido", (p) => {
    expect(html).toMatch(new RegExp(`id="${p}DuracaoMeses"[^\\n]*\\r?\\n\\s*<label[^>]*>ou vale até <input type="date" id="${p}AtivoAte"`));
    expect(js).toContain(`const ativoAte = document.getElementById("${p}AtivoAte").value || undefined;`);
    expect(js).toContain(`document.getElementById("${p}AtivoAte").value = "";`);
  });
  test("os dois pedidos levam o ativoAte; o lote não limpa mais o campo da senha que não existe", () => {
    expect(js).toContain("body: JSON.stringify({ membroId, papelId, escopoTipo, escopoId, duracaoMeses, ativoAte })");
    expect(js).toContain("body: JSON.stringify({ membroIds, papelId, escopoTipo, escopoId, duracaoMeses, ativoAte })");
    expect(js).not.toContain("loteSenha");
    expect(html).not.toContain('id="loteSenha"');
  });
});
