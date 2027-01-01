// As reuniões dos órgãos gerais (a Diretoria, o Conselho Fiscal, o CEI, a Câmara, a Assembleia...) ficam com o nível geral em todos os atos: abrir, encerrar, corrigir
// a presença, justificar e recusar o pedido. As do órgão da congregação ou do território seguem como antes. E a própria presença, depois de encerrada a reunião, quem
// corrige é outra pessoa. As rotas são as de verdade; o banco é simulado pelo texto da consulta.
let mockSessao = null, mockGravou = [];
const mockOrgaoLocal = { orgaoId: null, orgaoLocalId: 3, sigla: "JAI", nome: "JAI", nivel: 1, referenciaId: 9 };
jest.mock("../db", () => {
  const responder = (t) => {
    if (/^\s*(INSERT INTO|UPDATE|DELETE FROM) (Sessoes|Presencas)/.test(t)) { mockGravou.push(t.trim().split(/\s+/).slice(0, 3).join(" ")); return { recordset: [{ SessaoId: 77 }], rowsAffected: [1] }; }
    if (/Status = 'ABERTA'/.test(t)) return { recordset: [] };
    if (/FROM Sessoes/.test(t)) return { recordset: mockSessao ? [mockSessao] : [] };
    if (/SELECT c\.Nome AS Congregacao/.test(t)) return { recordset: [{ Congregacao: "Vila Exemplo" }] };
    return { recordset: [] };
  };
  const pool = { request: () => ({ input() { return this; }, query: async (t) => ({ rowsAffected: [0], ...responder(t) }) }) };
  return { getPool: async () => pool, sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../universo", () => ({ ...jest.requireActual("../universo"), universoDoOrgao: jest.fn(async () => [{ membroId: 50, nome: "Pessoa 50" }]), suplentesDaReuniao: jest.fn(async () => []) }));
jest.mock("../afmDb", () => ({ ...jest.requireActual("../afmDb"), apurarSemFalhar: jest.fn(async () => null), resumoDaApuracao: () => "" }));
jest.mock("../juntarFichasDb", () => ({ contarPendenciasGerais: jest.fn(async () => ({})), textoDoAlerta: () => ({ precisaConfirmar: false }) }));
jest.mock("../escopo", () => ({ ...jest.requireActual("../escopo"), resolverOrgao: jest.fn(), membroAutorizadoNoOrgaoLocal: jest.fn(async () => true) }));

const auth = require("../auth");
const { resolverOrgao } = require("../escopo");

const EU = 1, OUTRO = 50;
const sessao = (nivel, escopoCongregacoes, permissoes = ["reunioes"]) => auth.reassinarSessao({ membroId: EU, nivel, escopoCongregacoes, permissoes, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() } });
const GERAL = sessao("GLOBAL", "TODAS"), LOCAL = sessao("CONGREGACAO", ["Vila Exemplo"]);
const AREA = sessao("AREA", ["Vila Exemplo"], ["reunioes", "assembleia"]), DEPARTAMENTO = sessao("DEPARTAMENTO", "TODAS");
async function chamar(rota, token, corpo, sessaoId) {
  const context = { bindingData: { sessaoId }, log: { error() {}, info() {}, warn() {} } };
  await require(`../../${rota}/index.js`)(context, { method: "POST", query: {}, body: corpo, headers: { "x-auth-token": token } });
  return context.res;
}
const reuniaoDe = (sigla, status, mais = {}) => ({ sessaoId: 7, orgaoId: 5, orgaoLocalId: null, sigla, status, dataSessao: "2027-01-10", tipoSessao: "ORDINARIA", contaFaltasCLI: false, ...mais });
const doLocal = (status) => reuniaoDe(null, status, { orgaoId: null, orgaoLocalId: 3 });
const abrir = (token, orgao) => { resolverOrgao.mockResolvedValue({ valido: true, ...orgao }); return chamar("AbrirReuniao", token, { orgaoId: 5, descricao: "Reunião", senhaAcesso: "senha", tipoSessao: "EXTRAORDINARIA" }); };
const ATOS = [
  ["encerrar", "ABERTA", (t) => chamar("EncerrarReuniao", t, {}, "7")],
  ["corrigir a presença", "ENCERRADA", (t) => chamar("AtualizarPresencaManual", t, { membroId: OUTRO, presente: true }, "7")],
  ["tirar a presença", "ABERTA", (t) => chamar("AtualizarPresencaManual", t, { membroId: OUTRO, presente: false }, "7")],
  ["justificar a falta", "ENCERRADA", (t) => chamar("JustificarFalta", t, { membroId: OUTRO, motivo: "Viagem", codigo: "DOENCA" }, "7")],
  ["recusar o pedido", "ENCERRADA", (t) => chamar("RejeitarJustificativa", t, { membroId: OUTRO }, "7")]
];
const CENTRAIS = ["DIRETORIA_EXECUTIVA", "CONSELHO_FISCAL", "CEI", "CLI", "COLEGIO_DIRIGENTES", "CONSELHO_CONSULTIVO_TECNICO", "ASSEMBLEIA_GERAL"];
beforeEach(() => { mockSessao = null; mockGravou = []; });

describe.each(CENTRAIS)("%s", (sigla) => {
  test.each([["da congregação", LOCAL], ["da área", AREA], ["do departamento", DEPARTAMENTO]])("quem tem a permissão %s não faz nenhum dos atos", async (_n, token) => {
    const r = await abrir(token, { orgaoId: 5, orgaoLocalId: null, sigla, nome: sigla });
    expect([r.status, r.body.sucesso]).toEqual([403, false]);
    for (const [nome, status, ato] of ATOS) {
      mockSessao = reuniaoDe(sigla, status);
      expect([nome, (await ato(token)).status]).toEqual([nome, 403]);
    }
    expect(mockGravou).toEqual([]);
  });
  test("o nível geral encerra, corrige e recusa", async () => {
    for (const i of [0, 1, 2, 4]) { const [nome, status, ato] = ATOS[i]; mockSessao = reuniaoDe(sigla, status); expect([nome, (await ato(GERAL)).body.sucesso]).toEqual([nome, true]); }
  });
});
test("o nível geral abre e justifica a do Conselho Fiscal", async () => {
  expect((await abrir(GERAL, { orgaoId: 5, orgaoLocalId: null, sigla: "CONSELHO_FISCAL", nome: "Conselho Fiscal" })).status).toBe(201);
  mockSessao = reuniaoDe("CONSELHO_FISCAL", "ENCERRADA");
  expect((await ATOS[3][2](GERAL)).body.sucesso).toBe(true);
});
test("iniciar a Assembleia convocada também é do nível geral", async () => {
  mockSessao = { sessaoId: 7, orgaoId: 1, status: "CONVOCADA", dataPrevista: "2020-01-01", sigla: "ASSEMBLEIA_GERAL", nome: "Assembleia Geral" };
  const iniciar = (token) => chamar("AbrirReuniao", token, { sessaoId: 7, senhaAcesso: "senha" });
  expect((await iniciar(AREA)).status).toBe(403);
  expect(mockGravou).toEqual([]);
  expect((await iniciar(GERAL)).body.sucesso).toBe(true);
});
test("a reunião do órgão da congregação continua com quem é dela, em todos os atos", async () => {
  expect((await abrir(LOCAL, mockOrgaoLocal)).status).toBe(201);
  for (const [nome, status, ato] of ATOS) { mockSessao = doLocal(status); expect([nome, (await ato(LOCAL)).body.sucesso]).toEqual([nome, true]); }
});

describe("a própria presença", () => {
  const corrigir = (token, presente) => chamar("AtualizarPresencaManual", token, { membroId: EU, presente }, "7");
  test.each([["do Conselho Fiscal", GERAL, () => reuniaoDe("CONSELHO_FISCAL", "ENCERRADA")], ["da congregação", LOCAL, () => doLocal("ENCERRADA")]])("com a reunião %s encerrada, ninguém corrige a sua nem justifica a sua falta", async (_n, token, qual) => {
    mockSessao = qual();
    for (const presente of [true, false]) expect((await corrigir(token, presente)).status).toBe(403);
    expect((await chamar("JustificarFalta", token, { membroId: EU, motivo: "Viagem" }, "7")).status).toBe(403);
    expect(mockGravou).toEqual([]);
  });
  test("com a reunião aberta, sim; na Câmara, nem aberta", async () => {
    mockSessao = reuniaoDe("CONSELHO_FISCAL", "ABERTA");
    expect((await corrigir(GERAL, true)).body.sucesso).toBe(true);
    mockSessao = reuniaoDe("CLI", "ABERTA");
    expect((await corrigir(GERAL, true)).status).toBe(403);
  });
});
