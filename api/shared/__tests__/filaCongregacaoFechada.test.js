// A FILA DE CADASTROS e a congregação que fecha (#370): o cadastro de uma congregação fechada não entra, com o recado; quem espera na Fila passa para a que
// recebe, antes de o resto fechar; o acesso de cargo e a importação conferem se ela continua aberta; e a entrada que cruza com um fechamento é refeita.
// O banco é simulado pelo TEXTO da consulta; o SQL Server de verdade, com as corridas: tools/e2e-localdb/e2e-370-fila-congregacao-fechada.js. Dados de mentira.
let mockConsultas = [];
let mockResponder = () => [];
jest.mock("../db", () => {
  const nova = (tx) => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ tx: !!tx, sql: texto, inputs: { ...inputs } }); const l = mockResponder(texto, inputs) || []; return { recordset: l, recordsets: [l, []], rowsAffected: [l.length] }; } }; return r; };
  class Transaction { async begin() { mockConsultas.push({ sql: "BEGIN", inputs: {} }); } async commit() { mockConsultas.push({ sql: "COMMIT", inputs: {} }); } async rollback() { mockConsultas.push({ sql: "ROLLBACK", inputs: {} }); } }
  class Request { constructor(t) { return nova(t); } }
  return { getPool: async () => ({ request: () => nova() }), sql: new Proxy({ Transaction, Request }, { get: (alvo, p) => (p in alvo ? alvo[p] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), registrarAuditoriaEmLoteNaTransacao: jest.fn(async () => {}), sha256: () => "" }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: jest.fn() }));

const { sql } = require("../db");
const pdb = require("../preCadastroDb");
const regras = require("../preCadastro");
const mudancas = require("../estruturaMudancasDb");
const pool = { request: () => new sql.Request() };
const achar = (padrao) => mockConsultas.findIndex((c) => padrao.test(c.sql));
const PRE = { PreCadastroId: 5, Nome: "Maria Teste Exemplo", Cpf: "52998224725", Email: "maria@example.org", Telefone: null, DataNascimento: "1990-05-10", Sexo: "F", EstadoCivil: "SOLTEIRO",
  CongregacaoId: 7, Situacao: "PENDENTE", Pendencias: "VEIO_DO_SITE", Origem: "SITE", VersaoTexto: "10" };
const CONG = /FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\)/, LINHA = /FROM PreCadastros( p)? WITH \(UPDLOCK, HOLDLOCK\)/;
const fila = ({ ativa = { 7: false, 8: true }, linha = PRE } = {}) => (texto, inp) => {
  if (/sp_getapplock/.test(texto)) return [{ rc: 0 }];
  if (CONG.test(texto)) return [{ CongregacaoId: inp.c, Nome: "Monte Sião Teste", AreaId: 1, Ativa: !!ativa[inp.c] }];
  if (/FROM PreCadastros/.test(texto) && /@id$/.test(texto.trim())) return [linha];
  return [];
};
beforeEach(() => { mockConsultas = []; mockResponder = () => []; });

describe("o cadastro de uma congregação fechada", () => {
  test("aceitar: fica na Fila com o que falta, e ninguém nasce; a congregação é travada antes da linha do cadastro", async () => {
    mockResponder = fila();
    const r = await pdb.processar(pool, 5, { porQuem: 9, como: "GERAL" });
    expect(r).toMatchObject({ sucesso: true, situacao: "PENDENTE", pendencias: ["CONGREGACAO_FECHADA"] });
    expect(achar(/INSERT INTO MembroReferencia/)).toBe(-1);
    expect(achar(CONG)).toBeGreaterThan(-1);
    expect(achar(CONG)).toBeLessThan(achar(LINHA));
  });
  test("o fechamento passou o cadastro para outra no meio: começa de novo, com a congregação de agora", async () => {
    let lidas = 0;
    const de = fila();
    mockResponder = (texto, inp) => (/FROM PreCadastros/.test(texto) && /@id$/.test(texto.trim()) ? [{ ...PRE, CongregacaoId: ++lidas === 1 ? 7 : 8, Cpf: null }] : de(texto, inp));
    const r = await pdb.processar(pool, 5, { porQuem: 9, como: "GERAL" });
    expect(r.pendencias).toEqual(["FALTA_CPF"]);
    expect(mockConsultas.filter((c) => CONG.test(c.sql)).map((c) => c.inputs.c)).toEqual([7, 8]);
    expect(achar(/^ROLLBACK$/)).toBeGreaterThan(-1);
  });
  test("completar com outra congregação: a nova é travada antes da linha, e a fechada é recusada", async () => {
    mockResponder = fila({ ativa: { 7: false, 8: false } });
    const r = await pdb.completar(pool, { id: 5, campos: { congregacaoId: 8 }, papel: "GERAL", por: 9 });
    expect(r).toEqual({ sucesso: false, mensagem: "Congregação inválida." });
    expect(achar(CONG)).toBeGreaterThan(-1);
    expect(achar(CONG)).toBeLessThan(achar(LINHA));
    expect(achar(/UPDATE PreCadastros/)).toBe(-1);
  });
  test("a tela: a pendência aparece enquanto a congregação está fechada, e some quando ela reabre", () => {
    const geral = { membroId: 7, permissoes: ["pessoas"], nivel: "GLOBAL", escopoCongregacoes: "TODAS" };
    const l = { ...PRE, CongregacaoNome: "Monte Sião Teste" };
    const codigos = (linha) => pdb.mapear(linha, geral).pendencias.map((p) => p.codigo);
    expect(codigos({ ...l, CongregacaoAtiva: false })).toEqual(["CONGREGACAO_FECHADA"]);
    expect(codigos({ ...l, CongregacaoAtiva: true })).toEqual(["VEIO_DO_SITE"]);
    expect(codigos({ ...l, CongregacaoAtiva: true, Pendencias: "CONGREGACAO_FECHADA" })).toEqual([]);
    expect(codigos({ ...l, CongregacaoAtiva: false, Situacao: "ACEITO", Pendencias: null })).toEqual([]);
    expect(regras.PENDENCIAS.CONGREGACAO_FECHADA.quem).toBe("a Secretaria Geral");
  });
});

describe("o fechamento", () => {
  const HOJE = "2027-02-10";
  const banco = (texto) => {
    if (/sp_getapplock/.test(texto)) return [{ rc: 0 }];
    if (/FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\)/.test(texto)) return [{ CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1, Ativa: true }, { CongregacaoId: 8, Nome: "Vila Nova Teste", Numero: 13, AreaId: 1, Ativa: true }];
    if (/AS Cadastros FROM PreCadastros/.test(texto)) return [{ Cadastros: 3 }];
    if (/FROM Congregacoes c/.test(texto)) return [{ CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1 }];
    if (/INSERT INTO EstruturaMudancas/.test(texto)) return [{ MudancaId: 50 }];
    if (/DECLARE @movidos/.test(texto)) return [{ Pessoas: 4, Membros: 3, Pontos: 0, Cargos: 0, Acessos: 0, Transferencias: 0, Pedidos: 0, Cultos: 0, Bairros: 0, Cadastros: 2, CadastrosIds: "[41,42]" }];
    return [];
  };
  test("quem espera na Fila passa para a que recebe, antes das pessoas do rol; a trilha diz quais", async () => {
    mockResponder = banco;
    const r = await mudancas.marcarFechamento(pool, { membroId: 9, sid: "s" }, "7", { recebeId: 8, em: HOJE, senha: "senha-de-mentira" }, HOJE);
    expect(r.body).toMatchObject({ aplicada: true });
    const lote = mockConsultas[achar(/DECLARE @movidos/)].sql;
    const passa = lote.search(/UPDATE p SET CongregacaoId = @y[\s\S]{0,200}FROM PreCadastros p [^\n]*WHERE p\.CongregacaoId = @x AND p\.Situacao IN \(N'PENDENTE', N'CORRECAO'\)/);
    expect(passa).toBeGreaterThan(-1);
    expect(passa).toBeLessThan(lote.indexOf("UPDATE m SET CongregacaoId = @y"));
    const trilha = require("../auditoria").registrarAuditoriaNaTransacao.mock.calls.map((c) => c[1]).find((a) => a.acao === "CONGREGACAO_FECHADA");
    expect(trilha.dadosDepois).toMatchObject({ cadastros: 2, cadastrosDaFila: [41, 42] });
  });
  test("o formulário diz quantos esperam na Fila", async () => {
    mockResponder = banco;
    expect((await mudancas.formJuntar(pool, "7", HOJE)).fatos.cadastros).toBe(3);
  });
  test("as sessões: só o cargo, o mandato e a delegação que valem hoje contam", async () => {
    mockResponder = banco;
    await mudancas.marcarFechamento(pool, { membroId: 9, sid: "s" }, "7", { recebeId: 8, em: HOJE, senha: "senha-de-mentira" }, HOJE);
    const q = mockConsultas[achar(/WITH alcances/)];
    expect(q.inputs).toEqual({ c: 7, hoje: HOJE });
    expect(q.sql).toMatch(/FROM Lideranca WHERE AtivoAte IS NULL OR AtivoAte >= @hoje/);
    expect(q.sql).toMatch(/Inicio <= @hoje AND Fim >= @hoje/);
    expect(q.sql).toMatch(/@hoje BETWEEN d\.DataInicio AND d\.DataFim/);
  });
});

describe("a entrada que cruza com um fechamento", () => {
  const auth = require("../auth");
  const { aposSenha } = require("../entradaPessoa");
  const entrar = async (contagens) => {
    let n = 0, sessoes = 0;
    mockResponder = (texto) => (/COUNT\(AplicadaEm\)/.test(texto) ? [{ n: contagens[Math.min(n++, contagens.length - 1)] }]
      : /INSERT INTO SessoesAtivas/.test(texto) ? [{ SessaoId: `00000000-0000-4000-8000-00000000000${++sessoes}` }] : []);
    const r = await aposSenha(pool, { headers: {} }, { membroId: 31, nome: "Pessoa Teste" });
    return { r, abertas: mockConsultas.filter((c) => /INSERT INTO SessoesAtivas/.test(c.sql)).length, encerradas: mockConsultas.filter((c) => /UPDATE SessoesAtivas SET Encerrada/.test(c.sql)) };
  };
  beforeEach(() => { process.env.AUTH_SECRET = "segredo-de-teste-" + "x".repeat(32); });
  test("nada mudou no meio: uma sessão só", async () => {
    const { r, abertas, encerradas } = await entrar([4, 4]);
    expect([r.body.sucesso, abertas, encerradas.length]).toEqual([true, 1, 0]);
  });
  test("mudou: a sessão aberta cai, e a entrada se refaz com o que vale agora", async () => {
    const { r, abertas, encerradas } = await entrar([4, 5, 5]);
    expect([r.body.sucesso, abertas, encerradas.length]).toEqual([true, 2, 1]);
    expect(auth.getSessao(r.body.token).sid).toMatch(/2$/);
    expect(encerradas[0].inputs.id).toMatch(/1$/);
  });
});
