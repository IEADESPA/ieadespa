// O aviso do aparelho novo no sino (issue #320): quem o tira de vez é um aparelho que a pessoa já usava; em outro, ele some só ali.
// O banco é simulado por TEXTO da consulta; contra o SQL Server de verdade, tools/e2e-localdb/e2e-500b-geral-chave.js, seção 5.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-sino-do-aparelho-0123456789";

const mockT0 = Date.parse("2026-12-29T12:00:00Z");
let mockAvisos, mockSessoes, mockGravou, mockSemColuna;
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    if (/AvisosVistos/.test(texto) && mockSemColuna) throw new Error("Invalid column name 'AvisosVistos'.");
    if (/SELECT s\.CriadoEm, s\.AvisosVistos/.test(texto)) return { recordset: mockSessoes };
    if (/^\s*UPDATE/.test(texto)) { mockGravou.push({ sql: texto, inputs: { ...inputs } }); return { recordset: [] }; }
    if (/COUNT\(\*\) AS naoLidas/.test(texto)) return { recordset: [{ naoLidas: mockAvisos.filter((a) => !JSON.parse(inputs.vistos).includes(a.id)).length }] };
    if (/WHERE NotificacaoId = @id/.test(texto)) return { recordset: mockAvisos.filter((a) => a.id === inputs.id).map((a) => ({ DestinatarioMembroId: 20, RegraChave: a.regra, CriadaEm: new Date(a.em) })) };
    if (/RegraChave = @regra/.test(texto)) return { recordset: mockAvisos.filter((a) => a.regra === inputs.regra).map((a) => ({ NotificacaoId: a.id, CriadaEm: new Date(a.em) })) };
    if (/AS notificacaoId/.test(texto)) return { recordset: mockAvisos.map((a) => ({ notificacaoId: a.id, lida: false, arquivada: false })) };
    return { recordset: [] };
  } }; return r; };
  return { getPool: async () => ({ request: novaRequisicao }), sql: new Proxy({}, { get: () => () => undefined }) };
});

const auth = require("../auth");
const rota = require("../../Notificacoes/index.js");
const SID = "11111111-2222-3333-4444-555555555555";
const MIN = 60000;
const NOVO = 7, OUTRO = 8;   // o aviso do aparelho novo e um aviso comum
const chamar = async (metodo, recurso, corpo) => {
  const token = auth.reassinarSessao({ membroId: 20, nome: "Ana", via: "MEMBRO", sid: SID, permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
  const context = { bindingData: { recurso } };
  await rota(context, { method: metodo, query: {}, body: corpo || {}, headers: { "x-auth-token": token } });
  return context.res;
};
const noAviso = () => mockGravou.filter((g) => /UPDATE Notificacoes/.test(g.sql));
const naSessao = () => mockGravou.filter((g) => /UPDATE SessoesAtivas/.test(g.sql));
const sessao = (criadaEm, vistos = null) => ({ CriadoEm: new Date(criadaEm), AvisosVistos: vistos });
beforeEach(() => { mockGravou = []; mockSemColuna = false; mockSessoes = [sessao(mockT0)];
  mockAvisos = [{ id: NOVO, regra: "APARELHO_NOVO", em: mockT0 + 1000 }, { id: OUTRO, regra: "CADASTRO", em: mockT0 + 1000 }]; });

describe.each([["no aparelho que acabou de entrar", () => [sessao(mockT0)]], ["num aparelho que veio depois do aviso", () => [sessao(mockT0 + 60 * MIN)]], ["sem a sessão no banco", () => []]])("%s", (_rotulo, sessoes) => {
  beforeEach(() => { mockSessoes = sessoes(); });
  test.each([["LER", `,L${NOVO}`], ["ARQUIVAR", `,A${NOVO}`]])("%s guarda só no aparelho; o aviso da pessoa fica como estava", async (acao, marca) => {
    const r = await chamar("PUT", String(NOVO), { acao });
    expect(r.status).toBe(200);
    expect(r.body.mensagem).toMatch(/neste aparelho/);
    expect(noAviso()).toHaveLength(0);
    expect(naSessao().map((g) => g.inputs)).toEqual([expect.objectContaining({ sid: SID, membroId: 20, marcas: marca })]);
  });
  test("marcar todas como lidas: os outros avisos sim, este não", async () => {
    await chamar("PUT", "marcar-todas-lidas");
    expect(noAviso()).toHaveLength(1);
    expect(noAviso()[0].inputs).toMatchObject({ regra: "APARELHO_NOVO", podem: "[]" });
    expect(noAviso()[0].sql).toMatch(/RegraChave <> @regra OR NotificacaoId IN/);
    expect(naSessao()[0].inputs.marcas).toBe(`,L${NOVO}`);
  });
});

test("num aparelho que a pessoa já usava antes do aviso: lê, arquiva e marca todas de vez", async () => {
  mockSessoes = [sessao(mockT0 + 5 * MIN), sessao(mockT0 - 30 * MIN)];   // a sessão de agora e uma antiga, do mesmo aparelho
  for (const acao of ["LER", "ARQUIVAR"]) expect((await chamar("PUT", String(NOVO), { acao })).status).toBe(200);
  await chamar("PUT", "marcar-todas-lidas");
  expect(noAviso()).toHaveLength(3);
  expect(noAviso()[2].inputs.podem).toBe(`[${NOVO}]`);
  expect(naSessao()).toHaveLength(0);
});
test("os outros avisos saem de vez em qualquer aparelho", async () => {
  await chamar("PUT", String(OUTRO), { acao: "ARQUIVAR" });
  expect(noAviso()).toHaveLength(1);
  expect(naSessao()).toHaveLength(0);
});
test("o que este aparelho já viu: não conta no sino, vem como lido, e o arquivado sai da lista; de novo, não repete a marca", async () => {
  mockSessoes = [sessao(mockT0, `,L${NOVO}`)];
  expect((await chamar("GET", "contagem")).body).toEqual({ naoLidas: 1 });
  expect((await chamar("GET")).body.map((n) => [n.notificacaoId, n.lida])).toEqual([[NOVO, true], [OUTRO, false]]);
  await chamar("PUT", String(NOVO), { acao: "LER" });
  expect(mockGravou).toHaveLength(0);
  mockSessoes = [sessao(mockT0, `,L${NOVO},A${NOVO}`)];
  expect((await chamar("GET")).body.map((n) => n.notificacaoId)).toEqual([OUTRO]);
});
test("o servidor na frente do banco (sem a coluna): o sino abre igual", async () => {
  mockSemColuna = true;
  const calado = jest.spyOn(console, "error").mockImplementation(() => {});
  expect((await chamar("GET", "contagem")).body).toEqual({ naoLidas: 2 });
  expect((await chamar("GET")).body).toHaveLength(2);
  expect((await chamar("PUT", "marcar-todas-lidas")).status).toBe(200);
  calado.mockRestore();
});
