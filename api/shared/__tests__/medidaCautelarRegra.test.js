// #224 (22/12/2026): a medida cautelar que vale é uma regra só (shared/medidaCautelar.js), e só a Geral, repondo a pessoa num cargo, a encerra — na mesma
// transação do cargo. O lote da Liderança não repõe ninguém. O banco é simulado pelo TEXTO da consulta; a prova no SQL Server é o e2e-500c.
const fs = require("fs");
const path = require("path");
let mockRegras = [];
let mockPassos = [];
jest.mock("../db", () => {
  const pedido = (naTransacao) => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    const t = texto.replace(/^SET XACT_ABORT ON;\s*/, "").trim();
    mockPassos.push({ sql: t, inputs: { ...inputs }, naTransacao });
    for (const [padrao, valor] of mockRegras) if (padrao.test(t)) { if (valor instanceof Error) throw valor; return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] }; }
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() { mockPassos.push({ sql: "BEGIN" }); } async commit() { mockPassos.push({ sql: "COMMIT" }); } async rollback() { mockPassos.push({ sql: "ROLLBACK" }); } }
  class Request { constructor() { return pedido(true); } }
  return { getPool: async () => ({ request: () => pedido(false) }), sql: new Proxy({ Transaction, Request }, { get: (a, p) => (p in a ? a[p] : () => undefined) }) };
});
jest.mock("../trilhas", () => ({ avaliarRequisitos: jest.fn(async () => ({ bloqueado: false })) }));
jest.mock("../canaisDb", () => ({ ...jest.requireActual("../canaisDb"), sincronizarSucessoes: jest.fn(async () => ({})) }));
const auth = require("../auth");
const handler = require("../../GestaoLideranca/index.js");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const passos = (padrao) => mockPassos.filter((p) => padrao.test(p.sql));
const MARCA = /^UPDATE MedidasCautelares SET RepostaEm/;
const CARGO = /^(UPDATE Lideranca|INSERT INTO Lideranca)/;
const COM_MEDIDA = 20, SEM_MEDIDA = 21;
function banco({ vale = true } = {}) {
  quando(/FROM MembroReferencia WHERE MembroId = @id/, (i) => [{ MembroId: i.id, CongregacaoId: 7 }]);
  quando(/SELECT PapelId, Nivel FROM Papeis WHERE PapelId = @id/, [{ PapelId: 2, Nivel: "CONGREGACAO" }]);
  quando(/SELECT LiderancaId, PapelId, EscopoTipo, EscopoId FROM Lideranca WHERE MembroId = @id/, [{ LiderancaId: 1, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }]);
  quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1 AND RepostaEm IS NULL/, (i) => (i.m === COM_MEDIDA ? [{ Tem: 1 }] : []));
  quando(/SELECT TOP 1 1 AS ok FROM Lideranca WHERE MembroId = @m/, vale ? [{ ok: 1 }] : []);
  quando(MARCA, [{ MedidaId: 9 }]);
  quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 7, Nome: "Congregação de Teste" }]);   // aberta (#370)
}
async function chamar(corpo, ligado = {}, sessao = {}) {
  const token = auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, permissoes: ["permissoes"], nivel: "GLOBAL",
    escopoCongregacoes: "TODAS", ...sessao });
  const context = { bindingData: ligado, log: { error() {}, info() {}, warn() {} } };
  await handler(context, { method: "POST", query: {}, headers: { "x-auth-token": token }, body: { papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7, duracaoMeses: 12, ...corpo } });
  return context.res;
}
beforeEach(() => { mockRegras = []; mockPassos = []; });

test("a condição mora num arquivo só: nenhum outro pergunta por SuspenderAcessoSistema = 1", () => {
  const raiz = path.join(__dirname, "..", "..");
  const arquivos = fs.readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "node_modules")
    .flatMap((d) => fs.readdirSync(path.join(raiz, d.name)).filter((n) => n.endsWith(".js")).map((n) => path.join(d.name, n)));
  const achados = arquivos.filter((a) => /SuspenderAcessoSistema\s*=\s*1/.test(fs.readFileSync(path.join(raiz, a), "utf8")));
  expect(achados).toEqual([path.join("shared", "medidaCautelar.js")]);
});

describe("a Geral repõe pela tela de Liderança (uma pessoa)", () => {
  test("com a medida: o cargo, a marca e a trilha na MESMA transação, e a marca só daquela pessoa", async () => {
    banco();
    const r = await chamar({ membroId: COM_MEDIDA });
    expect(r.body.sucesso).toBe(true);
    const nomes = mockPassos.map((p) => p.sql);
    const [begin, cargo, marca, commit] = [nomes.indexOf("BEGIN"), nomes.findIndex((s) => CARGO.test(s)), nomes.findIndex((s) => MARCA.test(s)), nomes.indexOf("COMMIT")];
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(begin < cargo && cargo < marca && marca < commit).toBe(true);
    expect(passos(CARGO)[0].naTransacao && passos(MARCA)[0].naTransacao).toBe(true);
    expect(passos(MARCA)[0].inputs).toEqual({ m: COM_MEDIDA });
    expect(mockPassos.some((p) => p.naTransacao && /INSERT INTO AuditLog/.test(p.sql) && p.inputs.tabela === "MedidasCautelares" && p.inputs.registroId === 9)).toBe(true);
  });
  test("a gravação falha: desfaz tudo, nada confirmado", async () => {
    banco();
    mockRegras.unshift([MARCA, new Error("caiu")]);
    await chamar({ membroId: COM_MEDIDA }).catch(() => null);
    expect(passos(/^COMMIT$/)).toHaveLength(0);
    expect(passos(/^ROLLBACK$/)).toHaveLength(1);
  });
  test("o cargo não passou a valer (sem prazo novo, o fim continua no passado): não marca", async () => {
    banco({ vale: false });
    await chamar({ membroId: COM_MEDIDA, duracaoMeses: undefined });
    expect(passos(CARGO)).toHaveLength(1);
    expect(passos(MARCA)).toHaveLength(0);
  });
  test("sem a medida: grava como sempre, sem marcar", async () => {
    banco();
    await chamar({ membroId: SEM_MEDIDA });
    expect(passos(CARGO)).toHaveLength(1);
    expect(passos(MARCA)).toHaveLength(0);
  });
  test("quem não é da Geral não chega nem a gravar: 403", async () => {
    banco();
    const r = await chamar({ membroId: COM_MEDIDA }, {}, { nivel: "AREA", escopoCongregacoes: ["Vila Nova"] });
    expect(r.status).toBe(403);
    expect(passos(CARGO)).toHaveLength(0);
    expect(passos(MARCA)).toHaveLength(0);
  });
});

test("o lote: quem tem a medida fica de fora e aparece na lista; ninguém é marcado", async () => {
  banco();
  const r = await chamar({ membroIds: [COM_MEDIDA, SEM_MEDIDA] }, { membroId: "lote" });
  const [com, sem] = r.body.resultados;
  expect(com).toEqual({ membroId: COM_MEDIDA, sucesso: false, mensagem: "Ficou de fora: tem medida cautelar com o acesso suspenso. Para repor, dê o cargo só a esta pessoa." });
  expect(sem).toMatchObject({ membroId: SEM_MEDIDA, sucesso: true });
  expect(passos(CARGO).map((p) => p.inputs.id)).toEqual([SEM_MEDIDA]);
  expect(passos(MARCA)).toHaveLength(0);
});

test("a migração 230: a coluna aceita nulo, e o preenchimento roda só no deploy em que ela nasce, na mesma transação", () => {
  const sqlDaMigracao = fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "230_medida_cautelar_reposta.sql"), "utf8")
    .split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join(" ").replace(/\s+/g, " ").trim();
  expect(sqlDaMigracao).toMatch(/^IF COL_LENGTH\(N'dbo\.MedidasCautelares', N'RepostaEm'\) IS NULL BEGIN SET XACT_ABORT ON; BEGIN TRANSACTION; ALTER TABLE dbo\.MedidasCautelares ADD RepostaEm DATETIME2\(0\) NULL;/);
  expect(sqlDaMigracao).toMatch(/COMMIT TRANSACTION; END GO$/);
  expect(sqlDaMigracao).not.toMatch(/DROP|DELETE/);
});
