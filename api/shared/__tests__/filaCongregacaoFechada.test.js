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

const bancoDoFechamento = (texto) => {
    if (/sp_getapplock/.test(texto)) return [{ rc: 0, resultado: 0 }];
    if (/FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\)/.test(texto)) return [{ CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1, Ativa: true }, { CongregacaoId: 8, Nome: "Vila Nova Teste", Numero: 13, AreaId: 1, Ativa: true }];
    if (/AS Cadastros FROM PreCadastros/.test(texto)) return [{ Cadastros: 3 }];
    if (/FROM Congregacoes c/.test(texto)) return [{ CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1 }];
    if (/INSERT INTO EstruturaMudancas/.test(texto)) return [{ MudancaId: 50 }];
    if (/DECLARE @movidos/.test(texto)) return [{ Pessoas: 4, Membros: 3, Pontos: 0, Cargos: 0, Acessos: 0, Transferencias: 0, Pedidos: 0, Cultos: 0, Bairros: 0, Cadastros: 2, CadastrosIds: "[41,42]" }];
    return [];
  };
describe("a volta ao rol numa congregação fechada (#78)", () => {
  const volta = require("../voltaRol");
  const visao = { membroId: 9, permissoes: ["pessoas"], nivel: "GLOBAL", escopoCongregacoes: "TODAS" };
  const LINHA_VOLTA = { PreCadastroId: 5, Versao: "10", CongregacaoId: 7, CongregacaoNome: "Monte Sião Teste", CongregacaoAtiva: false, Situacao: "CORRECAO", Pendencias: "CPF_REPETIDO", MembroIdRepetido: 31, RepetidoStatus: "DESLIGADO" };
  const voltar = (extra = {}, linhas = [LINHA_VOLTA]) => { let n = 0; return volta.voltar(pool, visao, { id: 5, versao: "10", papel: "GERAL", por: 9, hoje: "2027-01-02", lerPreCadastro: async () => linhas[Math.min(n++, linhas.length - 1)], ...extra }); };
  const TRAVADA = /FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/;
  const banco = (abertas) => (texto, inp) => (/sp_getapplock/.test(texto) ? [{ resultado: 0 }]
    : TRAVADA.test(texto) ? (abertas.includes(inp.id) ? [{ CongregacaoId: inp.id, Nome: "Aberta Teste" }] : [])
      : /FROM MembroReferencia m/.test(texto) ? [{ MembroId: 31, Nome: "Pessoa Teste", Status: "DESLIGADO", CongregacaoId: 7, Disciplina: 0 }] : /UPDATE m SET Status/.test(texto) ? [{}] : []);
  test("sem escolher outra: recusada com o recado, antes de travar a pessoa", async () => {
    mockResponder = banco([8]);
    expect(await voltar()).toEqual({ ok: false, conflito: true, mensagem: regras.MSG.CONGREGACAO_FECHADA });
    expect(achar(/UPDATE m SET Status/)).toBe(-1);
    expect(achar(/sp_getapplock/)).toBe(-1);
  });
  test("escolhida uma aberta: a congregação é travada antes da pessoa, do cadastro e da ficha, e a pessoa volta nela", async () => {
    mockResponder = banco([8]);
    expect(await voltar({ congregacaoId: 8 })).toMatchObject({ ok: true, matricula: 31 });
    const ordem = [TRAVADA, /sp_getapplock/, /FROM PreCadastros WITH \(UPDLOCK, HOLDLOCK\)/, /FROM MembroReferencia m WITH/].map(achar);
    expect(ordem.every((x) => x > -1)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    expect(mockConsultas[achar(/UPDATE m SET Status/)].inputs.c).toBe(8);
    expect(mockConsultas[achar(/UPDATE PreCadastros SET Situacao = N'ACEITO'/)].inputs.c).toBe(8);
  });
  test("o fechamento passou o cadastro para outra no meio: a tela se atualiza, sem gravar", async () => {
    mockResponder = banco([8]);
    expect(await voltar({}, [LINHA_VOLTA, { ...LINHA_VOLTA, CongregacaoId: 8, CongregacaoAtiva: true }])).toEqual({ ok: false, conflito: true, mensagem: volta.MSG.MUDOU });
    expect(achar(/UPDATE m SET Status/)).toBe(-1);
  });
  test("a prévia diz se a congregação fechou", async () => {
    mockResponder = banco([8]);
    expect((await volta.lerVolta(pool, visao, LINHA_VOLTA, "2027-01-02")).volta.fechada).toBe(true);
    expect((await volta.lerVolta(pool, visao, { ...LINHA_VOLTA, CongregacaoAtiva: true }, "2027-01-02")).volta.fechada).toBe(false);
  });
});

describe("o fechamento", () => {
  const HOJE = "2027-02-10", banco = bancoDoFechamento;
  test("fechar entra na fila das mudanças de congregação antes de qualquer outra trava; ocupada, pede para tentar de novo", async () => {
    mockResponder = banco;
    const pedir = () => mudancas.marcarFechamento(pool, { membroId: 9, sid: "s" }, "7", { recebeId: 8, em: HOJE, senha: "senha-de-mentira" }, HOJE);
    await pedir();
    const travas = mockConsultas.filter((c) => c.tx && /sp_getapplock/.test(c.sql));
    expect(travas[0].inputs.recurso).toBe("congregacoes-mudancas");
    expect(mockConsultas.findIndex((c) => c === travas[0])).toBeLessThan(achar(CONG));
    mockResponder = (texto) => (/sp_getapplock/.test(texto) ? [{ rc: 0, resultado: -1 }] : banco(texto));
    mockConsultas = [];
    const r = await pedir();
    expect(r.erro.status).toBe(409);
    expect(r.erro.body.mensagem).toMatch(/Tente de novo/);
    expect(achar(/UPDATE |INSERT /)).toBe(-1);
  });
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
  test("a leitura nunca espera quem está gravando o fechamento", async () => {
    await entrar([4, 4]);
    const lidas = mockConsultas.filter((c) => /COUNT\(AplicadaEm\)/.test(c.sql));
    expect(lidas).toHaveLength(2);
    for (const c of lidas) expect(c.sql).not.toMatch(/READCOMMITTEDLOCK|HOLDLOCK|UPDLOCK/);
  });
  test("a leitura falhou: a pessoa entra do mesmo jeito, com uma sessão só", async () => {
    let sessoes = 0;
    mockResponder = (texto) => { if (/COUNT\(AplicadaEm\)/.test(texto)) throw new Error("fora do ar"); return /INSERT INTO SessoesAtivas/.test(texto) ? [{ SessaoId: `00000000-0000-4000-8000-00000000000${++sessoes}` }] : []; };
    const r = await aposSenha(pool, { headers: {} }, { membroId: 31, nome: "Pessoa Teste" });
    expect([r.body.sucesso, sessoes]).toEqual([true, 1]);
  });
  test("a leitura demora: a pessoa entra sem esperar por ela", async () => {
    mockResponder = (texto) => (/COUNT\(AplicadaEm\)/.test(texto) ? new Promise(() => {}) : /INSERT INTO SessoesAtivas/.test(texto) ? [{ SessaoId: "00000000-0000-4000-8000-000000000001" }] : []);
    const ini = Date.now();
    const r = await aposSenha(pool, { headers: {} }, { membroId: 31, nome: "Pessoa Teste" });
    expect(r.body.sucesso).toBe(true);
    expect(Date.now() - ini).toBeLessThan(4000);
  });
  test("o fechamento confere de novo, depois de gravar, quem entrou no meio: só as sessões de quem alcançava a que fechou", async () => {
    mockResponder = (texto) => (/WITH alcances/.test(texto) ? [{ MembroId: 31 }, { MembroId: 32 }] : bancoDoFechamento(texto));
    const r = await mudancas.marcarFechamento(pool, { membroId: 9, sid: "00000000-0000-4000-8000-000000000009" }, "7", { recebeId: 8, em: "2027-02-10", senha: "senha-de-mentira" }, "2027-02-10");
    expect(r.body).toMatchObject({ aplicada: true });
    const depois = mockConsultas.slice(achar(/^COMMIT$/)).filter((c) => /UPDATE SessoesAtivas SET Encerrada/.test(c.sql));
    expect(depois).toHaveLength(1);
    expect(depois[0].inputs).toMatchObject({ ids: "[31,32]", exceto: "00000000-0000-4000-8000-000000000009" });
  });
  test("a conferência de depois falhou: o fechamento já está gravado, e responde como sempre", async () => {
    mockResponder = (texto) => { if (/UPDATE SessoesAtivas SET Encerrada/.test(texto) && achar(/^COMMIT$/) > -1) throw new Error("fora do ar"); return /WITH alcances/.test(texto) ? [{ MembroId: 31 }] : bancoDoFechamento(texto); };
    const r = await mudancas.marcarFechamento(pool, { membroId: 9, sid: "s" }, "7", { recebeId: 8, em: "2027-02-10", senha: "senha-de-mentira" }, "2027-02-10");
    expect(r.status).toBe(201);
  });
  test("mudou: a sessão aberta cai, e a entrada se refaz com o que vale agora", async () => {
    const { r, abertas, encerradas } = await entrar([4, 5, 5]);
    expect([r.body.sucesso, abertas, encerradas.length]).toEqual([true, 2, 1]);
    expect(auth.getSessao(r.body.token).sid).toMatch(/2$/);
    expect(encerradas[0].inputs.id).toMatch(/1$/);
  });
});
