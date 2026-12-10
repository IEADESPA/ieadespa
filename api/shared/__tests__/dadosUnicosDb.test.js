// #124 (04/12/2026) — a procura da outra ficha que já tem o e-mail, o celular, o CPF ou o nome completo (shared/dadosUnicosDb.js), com o banco simulado
// por TEXTO da consulta. O comportamento contra o SQL Server de verdade está no tools/e2e-localdb/e2e-108-dados-unicos.js. Os dados são de mentira.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return typeof valor === "function" ? valor(inputs) : valor;
    return { recordset: [], recordsets: [[]], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: novaRequisicao }), sql: new Proxy({}, { get: () => () => undefined }) };
});
const mockCaso = jest.fn(async () => {});
const mockCasoDireto = jest.fn(async () => {});
jest.mock("../preCadastroDb", () => ({ registrarCasoForaDoEscopo: (...a) => mockCaso(...a), registrarCaso: (...a) => mockCasoDireto(...a) }));

const db = require("../db");
const dudb = require("../dadosUnicosDb");

beforeEach(() => { mockRegras = []; mockConsultas = []; mockCaso.mockClear(); mockCasoDireto.mockClear(); });
const poolSimulado = async () => db.getPool();
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const linha = (campo, membroId, nome, congregacao = "Vila Nova", extensao = null) => ({ Campo: campo, MembroId: membroId, Nome: nome, CongregacaoId: 2, CongregacaoNome: congregacao, ExtensaoNome: extensao });

const LOCAL = { membroId: 5, nivel: "CONGREGACAO", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"] };
const GERAL = { membroId: 7, nivel: "GLOBAL", permissoes: ["pessoas"], escopoCongregacoes: "TODAS" };

describe("procurar: uma ida ao banco, só os campos que vieram, com o valor normalizado", () => {
  test("nada para procurar: nem vai ao banco", async () => {
    const p = await poolSimulado();
    const r = await dudb.procurar(() => p.request(), { nome: "  ", email: "", telefone: null });
    expect(r.size).toBe(0);
    expect(mockConsultas).toHaveLength(0);
  });
  test("os quatro campos numa consulta só, com os parâmetros normalizados e a ficha em edição de fora", async () => {
    const p = await poolSimulado();
    quando(/EmailChave/, { recordset: [linha("email", 40, "Fulana Teste"), linha("nome", 41, "José Teste")] });
    const r = await dudb.procurar(() => p.request(), { nome: "  José   Teste ", email: " Fulana@Exemplo.COM ", telefone: "(91) 98888-7777", cpf: "52998224725" }, { excluirMembroId: 9 });
    expect(mockConsultas).toHaveLength(1);
    const c = mockConsultas[0];
    expect(c.sql).toMatch(/NomeChave = @nome/);
    expect(c.sql).toMatch(/EmailChave = @email/);
    expect(c.sql).toMatch(/TelefoneChave = @telefone/);
    expect(c.sql).toMatch(/Cpf = @cpf/);
    expect(c.inputs).toMatchObject({ nome: "José Teste", email: "fulana@exemplo.com", telefone: "91988887777", cpf: "52998224725", ex: 9 });
    expect(r.get("email")).toMatchObject({ membroId: 40, nome: "Fulana Teste", congregacaoNome: "Vila Nova" });
    expect(r.get("nome").membroId).toBe(41);
    expect(r.has("telefone")).toBe(false);
  });
  test("o celular com +55 ou 0 na frente vai com a chave do número; o CPF com 0 na frente fica inteiro", async () => {
    const p = await poolSimulado();
    await dudb.procurar(() => p.request(), { telefone: "+55 (91) 98888-7777", cpf: "012.345.678-90" });
    expect(mockConsultas[0].inputs).toMatchObject({ telefone: "91988887777", cpf: "01234567890" });
  });
  test("travar (dentro da transação de quem grava): a faixa da chave fica presa até o fim (UPDLOCK, HOLDLOCK); sem travar, a leitura é a comum", async () => {
    const p = await poolSimulado();
    await dudb.procurar(() => p.request(), { nome: "José Teste" }, { travar: true });
    expect(mockConsultas[0].sql).toMatch(/FROM MembroReferencia WITH \(UPDLOCK, HOLDLOCK\) WHERE NomeChave = @nome/);
    await dudb.procurar(() => p.request(), { nome: "José Teste" });
    expect(mockConsultas[1].sql).not.toMatch(/UPDLOCK/);
  });
  test("nomeEmOutraFicha: a matrícula da outra ficha com o nome, com a trava, sem contar a própria", async () => {
    const p = await poolSimulado();
    quando(/NomeChave = @nome/, { recordset: [linha("nome", 41, "José Teste")] });
    expect(await dudb.nomeEmOutraFicha(() => p.request(), "  josé   teste ", 9)).toBe(41);
    expect(mockConsultas[0].sql).toMatch(/UPDLOCK, HOLDLOCK/);
    expect(mockConsultas[0].inputs).toMatchObject({ nome: "josé teste", ex: 9 });
    mockRegras = [];
    expect(await dudb.nomeEmOutraFicha(() => p.request(), "Livre Teste", 9)).toBeNull();
    expect(await dudb.nomeEmOutraFicha(() => p.request(), "   ", 9)).toBeNull();
  });
  test("só o e-mail: a consulta não procura os outros campos", async () => {
    const p = await poolSimulado();
    await dudb.procurar(() => p.request(), { email: "a@b.com" });
    expect(mockConsultas[0].sql).not.toMatch(/NomeChave|TelefoneChave|Cpf =/);
  });
  test("nenhum valor do usuário entra no texto da consulta", async () => {
    const p = await poolSimulado();
    await dudb.procurar(() => p.request(), { nome: "x'; DROP TABLE MembroReferencia; --", email: "o'brien@teste.com" });
    expect(mockConsultas[0].sql).not.toMatch(/DROP|o'brien/);
  });
});

describe("conferir: a régua do CPF repetido (17/11) para os quatro campos", () => {
  test("livre: não bloqueia", async () => {
    const p = await poolSimulado();
    const r = await dudb.conferir(p, LOCAL, { email: "livre@teste.com" });
    expect(r).toEqual({ bloqueia: false, repetidos: [], mensagem: null });
  });
  test("no escopo de quem cadastra: o nome e a matrícula da outra ficha", async () => {
    const p = await poolSimulado();
    quando(/EmailChave/, { recordset: [linha("email", 40, "Fulana Teste")] });
    const r = await dudb.conferir(p, LOCAL, { email: "fulana@teste.com" });
    expect(r.bloqueia).toBe(true);
    expect(r.repetidos[0]).toMatchObject({ campo: "email", situacao: "NO_ESCOPO", matricula: 40, nome: "Fulana Teste" });
    expect(r.mensagem).toContain("Fulana Teste");
    expect(mockCaso).not.toHaveBeenCalled();
  });
  test("fora do escopo: nem nome nem matrícula, e o caso vai à Secretaria Geral", async () => {
    const p = await poolSimulado();
    quando(/TelefoneChave/, { recordset: [linha("telefone", 77, "Outra Pessoa", "Marabá")] });
    const r = await dudb.conferir(p, LOCAL, { telefone: "91988887777" }, { congregacaoId: 2, nomeInformado: "Nova Teste" });
    expect(r.bloqueia).toBe(true);
    expect(r.repetidos[0]).toEqual({ campo: "telefone", situacao: "FORA_DO_ESCOPO", mensagem: expect.stringMatching(/Secretaria Geral/), enviadoGeral: true });
    expect(JSON.stringify(r)).not.toMatch(/Outra Pessoa|77|Marabá/);
    expect(mockCaso).toHaveBeenCalledWith(expect.any(Function), LOCAL, expect.objectContaining({ tipo: "TELEFONE_FORA_DO_ESCOPO", membroIdExistente: 77, congregacaoId: 2,
      nome: "Nova Teste" }));
  });
  test("a Geral alcança todas as fichas", async () => {
    const p = await poolSimulado();
    quando(/NomeChave/, { recordset: [linha("nome", 77, "Outra Pessoa", "Marabá")] });
    const r = await dudb.conferir(p, GERAL, { nome: "Outra Pessoa" });
    expect(r.repetidos[0]).toMatchObject({ campo: "nome", situacao: "NO_ESCOPO", matricula: 77 });
  });
  test("a própria pessoa (sem visão de secretaria): só 'outro cadastro', sem caso", async () => {
    const p = await poolSimulado();
    quando(/EmailChave/, { recordset: [linha("email", 40, "Fulana Teste")] });
    const r = await dudb.conferir(p, null, { email: "fulana@teste.com" });
    expect(r.repetidos[0]).toEqual({ campo: "email", situacao: "OUTRO_CADASTRO", mensagem: expect.stringMatching(/outro cadastro/) });
    expect(JSON.stringify(r)).not.toMatch(/Fulana|40/);
    expect(mockCaso).not.toHaveBeenCalled();
  });
  test("a própria pessoa (pedidoPor): a resposta continua só 'outro cadastro', e o caso vai à Geral com quem tentou e a congregação dela", async () => {
    const p = await poolSimulado();
    quando(/EmailChave/, { recordset: [linha("email", 40, "Fulana Teste")] });
    quando(/SELECT Nome, CongregacaoId/, { recordset: [{ Nome: "Davi Teste", CongregacaoId: 3, Nasc: "1990-01-02" }] });
    const r = await dudb.conferir(p, null, { email: "fulana@teste.com" }, { pedidoPor: 12 });
    expect(r.repetidos[0]).toEqual({ campo: "email", situacao: "OUTRO_CADASTRO", mensagem: expect.stringMatching(/outro cadastro/) });
    expect(JSON.stringify(r)).not.toMatch(/Fulana|40/);
    expect(mockCasoDireto).toHaveBeenCalledWith(expect.any(Function), { tipo: "EMAIL_FORA_DO_ESCOPO", membroIdExistente: 40, congregacaoQuePediuId: 3, pedidoPor: 12,
      nome: "Davi Teste", nascimento: "1990-01-02" });
  });
  test("vários campos repetidos: um por campo, na ordem nome, e-mail, celular, CPF", async () => {
    const p = await poolSimulado();
    quando(/EmailChave/, { recordset: [linha("telefone", 41, "B"), linha("email", 40, "A")] });
    const r = await dudb.conferir(p, GERAL, { email: "a@b.com", telefone: "91988887777" });
    expect(r.repetidos.map((x) => x.campo)).toEqual(["email", "telefone"]);
    expect(r.mensagem).toBe(r.repetidos[0].mensagem);
  });
  test("o caso que não grava não vira \"o caso foi enviado à Secretaria Geral\": o erro sobe (portão de 09/12/2026)", async () => {
    const p = await poolSimulado();
    mockCaso.mockRejectedValueOnce(new Error("caiu"));
    quando(/EmailChave/, { recordset: [linha("email", 77, "Outra", "Marabá")] });
    await expect(dudb.conferir(p, LOCAL, { email: "x@y.com" })).rejects.toThrow("caiu");
  });
});

describe("a resposta da rota quando repete", () => {
  test("respostaRepetido: a mensagem, o campo e a matrícula só quando no escopo", () => {
    expect(dudb.respostaRepetido({ campo: "email", situacao: "NO_ESCOPO", matricula: 40, nome: "F", mensagem: "m" })).toEqual({ sucesso: false, mensagem: "m", campoRepetido: "email", matricula: 40 });
    expect(dudb.respostaRepetido({ campo: "email", situacao: "FORA_DO_ESCOPO", mensagem: "m2", enviadoGeral: true })).toEqual({ sucesso: false, mensagem: "m2", campoRepetido: "email" });
  });
});

describe("o valor maior que a coluna", () => {
  test("não vai ao banco (não está em ficha nenhuma)", async () => {
    const p = await db.getPool();
    const r = await dudb.procurar(() => p.request(), { email: `${"a".repeat(200)}@x.com`, telefone: "9".repeat(40), nome: "N".repeat(201) });
    expect(r.size).toBe(0);
    expect(mockConsultas).toHaveLength(0);
  });
});

describe("soOQueMuda: o que não mudou não trava", () => {
  test("ficha nova: tudo o que veio", async () => {
    const p = await db.getPool();
    expect(await dudb.soOQueMuda(() => p.request(), null, { nome: "A B", email: "a@b.com" })).toEqual({ nome: "A B", email: "a@b.com" });
    expect(mockConsultas).toHaveLength(0);
  });
  test("ficha que existe: só os campos com outra chave (caixa, espaço e pontuação não contam como mudança)", async () => {
    const p = await db.getPool();
    quando(/SELECT Nome, Email, Telefone, Cpf FROM MembroReferencia/, { recordset: [{ Nome: "José  da Silva", Email: "JOSE@teste.com", Telefone: "(91) 98888-7777", Cpf: null }] });
    const r = await dudb.soOQueMuda(() => p.request(), 12, { nome: "jose da silva", email: "jose@teste.com ", telefone: "91988880000", outro: "x" });
    expect(r).toEqual({ telefone: "91988880000" });
  });
});
