// FASE 10, Membros (23/11/2026) — A TRAVA DAS MATRÍCULAS. Decisão do responsável: "Ninguém vai ser cadastrado antes da importação. Não é para ninguém se
// cadastrar antes disso. Eu só vou liberar depois de importar." Enquanto não existir uma importação do sistema pago CONCLUÍDA (ImportacoesMembros, migração
// 185), o servidor recusa criar ficha NOVA por qualquer caminho: o "Cadastrar" (matrícula gerada ou digitada), o importador antigo, o aceite da fila, o
// lançar na fila e o "Quero me cadastrar" do site. Editar uma ficha que já existe continua livre; o importador novo não passa por aqui. E a importação que
// terminaria com ZERO pessoas importadas é recusada na confirmação (não pode virar CONCLUIDA, soltar a trava nem gastar a importação única).
// O banco é simulado pelo TEXTO da consulta; contra o SQL Server de verdade: tools/e2e-localdb/e2e-97-trava-matriculas.js.
process.env.PRE_CADASTRO_SITE_MIN_MS = "0";
let mockConsultas = [];
let mockRegras = [];
let mockLiberadas = false;
let mockTransacao = { begin: 0, commit: 0, rollback: 0 };
let mockApplock = () => 0;   // o resultado do sp_getapplock (negativo = a trava não veio dentro da espera)
jest.mock("../db", () => {
  const rodar = async (texto, inputs) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    if (/FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'/.test(texto)) return { recordset: [{ liberadas: mockLiberadas ? 1 : 0 }], rowsAffected: [0] };
    if (/sp_getapplock/.test(texto)) { const rc = mockApplock(inputs); return { recordset: [{ rc, resultado: rc }], rowsAffected: [0] }; }
    for (const [padrao, valor, afetadas] of mockRegras) {
      if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [afetadas === undefined ? 1 : afetadas] };
    }
    // o pedido dentro da transação vem com "SET XACT_ABORT ON;" na frente (shared/transacaoCurta.js)
    return { recordset: [], rowsAffected: [/^\s*(SET XACT_ABORT ON;\s*)?(UPDATE|DELETE)\b/i.test(texto) ? 1 : 0] };
  };
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: (texto) => rodar(texto, inputs) }; return r; };
  class Transaction { async begin() { mockTransacao.begin++; } async commit() { mockTransacao.commit++; } async rollback() { mockTransacao.rollback++; } }
  class Request { constructor() { return novaRequisicao(); } }
  const sql = new Proxy({ Transaction, Request, MAX: -1 }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : (typeof prop === "string" && /^[A-Z]/.test(prop) ? () => undefined : undefined)) });
  return { getPool: async () => ({ request: novaRequisicao }), sql };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true),
  registrarAuditoriaEmLoteNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../vacancia", () => ({ encerrarVinculos: jest.fn(async () => {}) }));
jest.mock("../storage", () => ({ urlComSas: (u) => u, urlDocumentoComSas: (u) => u, salvarFoto: jest.fn(), salvarDocumento: jest.fn() }));

const auth = require("../auth");
const matriculaNova = require("../matriculaNova");
const pdb = require("../preCadastroDb");
const regrasPre = require("../preCadastro");
const importacao = require("../importacaoMembrosDb");
const hPessoas = require("../../GestaoPessoas/index.js");
const hImportar = require("../../ImportarPessoas/index.js");
const hFila = require("../../PreCadastros/index.js");
const hSite = require("../../PreCadastroSite/index.js");

const MSG = "As matrículas novas só começam depois da importação do sistema pago.";
const quando = (padrao, valor, afetadas) => mockRegras.push([padrao, valor, afetadas]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const ctx = (binding = {}) => ({ bindingData: binding, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) });
const cab = (extra = {}) => ({ "x-forwarded-for": "177.40.1.2:5000, 40.70.146.136:6000", ...extra });
async function chamar(handler, { metodo = "POST", corpo = {}, token, binding = {}, headers = {} } = {}) {
  const c = ctx(binding);
  await handler(c, { method: metodo, query: {}, body: corpo, headers: cab({ ...(token ? { "x-auth-token": token } : {}), ...headers }) });
  return c.res;
}
const fator = () => ({ via: "CHAVE", em: Date.now() });
const tokenLocal = () => auth.reassinarSessao({ membroId: 5, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"], termosPendentes: [] });
const tokenGeral = () => auth.reassinarSessao({ membroId: 7, via: "SENHA", fator: fator(), nivel: "GLOBAL", permissoes: ["pessoas"], escopoCongregacoes: "TODAS", termosPendentes: [] });
const linhaFicha = (id) => ({ membroId: id, nome: "Pessoa Teste", congregacao: "Vila Nova", congregacaoId: 2, extensao: null, status: "ATIVO", situacaoMembro: "EM_COMUNHAO",
  dataNascimento: "1990-03-14", fotoUrl: null, cargoMinisterial: null, cpfMascarado: null });
const existente = (id) => [{ MembroId: id, Status: "ATIVO", EmailAnterior: null, CpfAnterior: null, CargoAnterior: null, DizimistaAnterior: null, SexoAnterior: null,
  NascimentoAnterior: "1990-03-14", AdmissaoAnterior: null, EstadoCivilAnterior: null, EmProcessoDeCargo: 0, TemExclusao: 0, CongregacaoNome: "Vila Nova", ExtensaoNome: null,
  CongregacaoIdAnterior: 2 }];

beforeEach(() => {
  mockConsultas = []; mockRegras = []; mockLiberadas = false; mockTransacao = { begin: 0, commit: 0, rollback: 0 }; mockApplock = () => 0;
  delete process.env.CHAVE_SITE_SISTEMA;
});

describe("a trava em si (shared/matriculaNova.js)", () => {
  test("liberada só quando existe uma importação CONCLUIDA (a parada no meio, IMPORTANDO, não solta)", async () => {
    const pool = await require("../db").getPool();
    mockLiberadas = false;
    expect(await matriculaNova.matriculasLiberadas(() => pool.request())).toBe(false);
    mockLiberadas = true;
    expect(await matriculaNova.matriculasLiberadas(() => pool.request())).toBe(true);
    const c = rodou(/FROM ImportacoesMembros/);
    expect(c).toHaveLength(2);
    expect(c[0].sql).toMatch(/Situacao = N'CONCLUIDA'/);
    expect(c[0].sql).not.toMatch(/IMPORTANDO|PREVIA/);
    expect(matriculaNova.MSG_TRAVADA).toBe(MSG);
  });
  test("resposta vazia do banco conta como TRAVADA (falha fechada)", async () => {
    const vazio = () => ({ query: async () => ({ recordset: [] }) });
    expect(await matriculaNova.matriculasLiberadas(vazio)).toBe(false);
  });
});

describe("o \"Cadastrar\" (GestaoPessoas)", () => {
  const novo = (extra = {}) => ({ nome: "Pessoa Nova", congregacaoId: 2, status: "ATIVO", dataNascimento: "2000-01-01", gerarMatricula: true, ...extra });
  beforeEach(() => {
    // a situação no rol conferida no catálogo (acesso parte 3): ATIVO existe e está ativa
    quando(/FROM StatusMembro WHERE Sigla = @sigla/, (i) => (i.sigla === "ATIVO" ? [{ Sigla: "ATIVO", Ativa: 1 }] : []));
    quando(/SELECT TOP 1 Nome, Ativa FROM Congregacoes/, [{ Nome: "Vila Nova", Ativa: true }]);
    quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Vila Nova" }]);   // aberta (#370)
    quando(/AS cpfMascarado[\s\S]*WHERE m\.MembroId = @id/, (i) => [linhaFicha(i.id)]);
  });
  test("TRAVADA, matrícula gerada: 409 com a mensagem, sem gerar o número nem gravar", async () => {
    const r = await chamar(hPessoas, { corpo: novo(), token: tokenLocal() });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: MSG });
    expect(rodou(/FROM MatriculasLivres l/)).toHaveLength(0);
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
  });
  test("TRAVADA, matrícula DIGITADA de ficha que não existe (a tela antiga): 409, nada gravado", async () => {
    const r = await chamar(hPessoas, { corpo: novo({ gerarMatricula: undefined, membroId: "3" }), token: tokenLocal() });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: MSG });
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
  });
  test("TRAVADA, editar a ficha que JÁ existe: continua livre", async () => {
    quando(/SELECT m\.MembroId, m\.Status, m\.Email AS EmailAnterior/, existente(700412));
    const r = await chamar(hPessoas, { corpo: novo({ gerarMatricula: undefined, membroId: 700412, nome: "Ana Renomeada" }), token: tokenLocal() });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(/UPDATE MembroReferencia SET Nome/)).toHaveLength(1);
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
  });
  test("TRAVADA, destino fora do escopo: o 403 de sempre vem antes (a trava não muda quem pode)", async () => {
    quando(/SELECT TOP 1 Nome, Ativa FROM Congregacoes/, [{ Nome: "Outra Congregação", Ativa: true }]);
    quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Vila Nova" }]);   // aberta (#370)
    mockRegras.reverse();   // a congregação de fora vence a regra do beforeEach
    const r = await chamar(hPessoas, { corpo: novo({ gerarMatricula: undefined, membroId: "3" }), token: tokenLocal() });
    expect(r.status).toBe(403);
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
  });
  test.each([
    ["o telefone acima do tamanho", { telefone: "9".repeat(21) }, 400],
    ["o e-mail que não é texto", { email: ["a@exemplo.org"] }, 400],
    ["a data antiga demais", { dataBatismo: "0001-01-01" }, 400],
    ["o CPF inválido", { cpf: "123" }, 200],
    ["o nome da mãe acima do tamanho", { nomeMae: "a".repeat(151) }, 200],
    ["a escolaridade fora da lista", { escolaridade: "QUALQUER" }, 200]
  ])("matrícula gerada com %s: a mesma recusa com a trava fechada e aberta, antes de qualquer consulta (nem a trava, nem o número)", async (_rotulo, erro, status) => {
    const respostas = [];
    for (const liberadas of [false, true]) {
      mockConsultas = []; mockLiberadas = liberadas;
      quando(/FROM MatriculasLivres l/, [{ id: 700981 }]);
      const r = await chamar(hPessoas, { corpo: novo(erro), token: tokenLocal() });
      expect(r.status).toBe(status);
      expect(r.body.sucesso).toBe(false);
      expect(mockConsultas).toHaveLength(0);
      respostas.push(JSON.stringify(r.body));
    }
    expect(new Set(respostas).size).toBe(1);
  });
  test("LIBERADA: a matrícula gerada e a digitada voltam a gravar", async () => {
    mockLiberadas = true;
    quando(/FROM MatriculasLivres l/, [{ id: 700981 }]);
    const g = await chamar(hPessoas, { corpo: novo(), token: tokenLocal() });
    expect(g.body.sucesso).toBe(true);
    expect(rodou(/INSERT INTO MembroReferencia/)[0].inputs.id).toBe(700981);
    mockConsultas = [];
    const d = await chamar(hPessoas, { corpo: novo({ gerarMatricula: undefined, membroId: "700500" }), token: tokenLocal() });
    expect(d.body.sucesso).toBe(true);
    expect(rodou(/INSERT INTO MembroReferencia/)[0].inputs.id).toBe(700500);
  });
});

describe("o importador antigo (POST /api/pessoas/importar)", () => {
  beforeEach(() => {
    quando(/SELECT Sigla FROM SituacoesMembro/, [{ Sigla: "EM_COMUNHAO" }, { Sigla: "SEM_COMUNHAO" }]);
    quando(/SELECT MembroId FROM MembroReferencia WHERE MembroId = @id/, (i) => (i.id === 101 ? [{ MembroId: 101 }] : []));
  });
  test("TRAVADA com uma linha NOVA na planilha: 409, desfaz tudo (nem a linha que só atualiza fica), nada criado", async () => {
    const linhas = [{ membroId: 101, nome: "Existente Renomeada", sobrescrever: true }, { membroId: 100, nome: "Pessoa Nova" }];
    const r = await chamar(hImportar, { corpo: { linhas }, token: tokenGeral() });
    expect(r.status).toBe(409);
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toContain(MSG);
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
    expect(mockTransacao).toEqual({ begin: 1, commit: 0, rollback: 1 });
  });
  test("TRAVADA só com fichas que já existem (sobrescrever): continua livre", async () => {
    const r = await chamar(hImportar, { corpo: { linhas: [{ membroId: 101, nome: "Existente Renomeada", sobrescrever: true }] }, token: tokenGeral() });
    expect(r.status).toBe(200);
    expect(r.body.resumo).toEqual({ criados: 0, atualizados: 1, ignorados: 0, nomeRepetido: 0 });
    expect(mockTransacao).toEqual({ begin: 1, commit: 1, rollback: 0 });
  });
  test("LIBERADA: a linha nova é criada", async () => {
    mockLiberadas = true;
    const r = await chamar(hImportar, { corpo: { linhas: [{ membroId: 100, nome: "Pessoa Nova" }] }, token: tokenGeral() });
    expect(r.status).toBe(200);
    expect(rodou(/INSERT INTO MembroReferencia/).map((c) => c.inputs.id)).toEqual([100]);
  });
});

describe("a fila: o aceite (preCadastroDb.processar)", () => {
  const preCadastro = (extra = {}) => ({ Cpf: "52998224725", Situacao: "PENDENTE", VersaoTexto: "1", Nome: "Maria Nova Teste", Email: "maria@example.org", Telefone: null,
    DataNascimento: new Date("1990-05-10T00:00:00Z"), Sexo: "F", EstadoCivil: "SOLTEIRO", CongregacaoId: 2, CriadoPor: null, Origem: "SECRETARIA", ResponsavelConfirmado: false,
    RepeticaoConferida: false, ...extra });
  beforeEach(() => {
    quando(/SELECT Cpf, CongregacaoId FROM PreCadastros/, [{ Cpf: "52998224725", CongregacaoId: 2 }]);
    quando(/SELECT p\.\*/, [preCadastro()]);
  });
  test("TRAVADA, sem pendência: não cria a ficha; devolve a trava com a mensagem e desfaz", async () => {
    const pool = await require("../db").getPool();
    const r = await pdb.processar(pool, 501, { porQuem: 5, como: "LOCAL" });
    expect(r).toEqual({ sucesso: false, travada: true, mensagem: MSG });
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
    expect(rodou(/SET Situacao = N'ACEITO'/)).toHaveLength(0);
    expect(mockTransacao.rollback).toBe(1);
  });
  test("TRAVADA, com pendência: as pendências continuam gravadas como sempre (nada de número)", async () => {
    mockRegras = [];
    quando(/SELECT Cpf, CongregacaoId FROM PreCadastros/, [{ Cpf: "52998224725", CongregacaoId: 2 }]);
    quando(/SELECT p\.\*/, [preCadastro({ Email: null })]);
    const pool = await require("../db").getPool();
    const r = await pdb.processar(pool, 501);
    expect(r).toMatchObject({ sucesso: true, situacao: "PENDENTE", pendencias: ["FALTA_EMAIL"] });
    expect(rodou(/UPDATE PreCadastros SET Situacao = @s/)).toHaveLength(1);
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
  });
  test("LIBERADA, sem pendência: entra sozinho, com a matrícula", async () => {
    mockLiberadas = true;
    quando(/FROM MatriculasLivres l/, [{ id: 700990 }]);
    const pool = await require("../db").getPool();
    const r = await pdb.processar(pool, 501);
    expect(r).toEqual({ sucesso: true, situacao: "ACEITO", matricula: 700990 });
    expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(1);
  });
});

describe("a fila: a rota (lançar e aceitar)", () => {
  test("TRAVADA, lançar (o cadastro rápido, o líder): 409 com a mensagem, sem gravar o pré-cadastro", async () => {
    quando(/FROM Congregacoes/, [{ CongregacaoId: 2, Nome: "Vila Nova", AreaId: 1, Ativa: true }]);
    const r = await chamar(hFila, { corpo: { nome: "Pedro Novo Teste", congregacaoId: 2, consentimentoDaPessoa: true }, token: tokenLocal() });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: MSG });
    expect(rodou(/INSERT INTO PreCadastros/)).toHaveLength(0);
  });
  test("TRAVADA, quem não pode lançar continua recebendo o 403 de sempre", async () => {
    const membro = auth.reassinarSessao({ membroId: 9, via: "PIN", permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
    quando(/FROM Congregacoes/, [{ CongregacaoId: 2, Nome: "Vila Nova", AreaId: 1, Ativa: true }]);
    quando(/AS pode/, [{ pode: 0 }]);
    const r = await chamar(hFila, { corpo: { nome: "Pedro Novo Teste", congregacaoId: 2, consentimentoDaPessoa: true }, token: membro });
    expect(r.status).toBe(403);
    expect(rodou(/INSERT INTO PreCadastros/)).toHaveLength(0);
  });
  test("TRAVADA, aceitar: 409 com a mensagem da trava (não a de 'ainda há pendências')", async () => {
    const linha = { PreCadastroId: 77, Origem: "SITE", CriadoPor: null, CongregacaoId: 2, CongregacaoNome: "Vila Nova", Nome: "Maria Nova Teste", CpfMascarado: "***.982.247-**",
      Email: "maria@example.org", Telefone: null, DataNascimento: "1990-05-10", Sexo: "F", EstadoCivil: "SOLTEIRO", Situacao: "PENDENTE", Pendencias: null, MembroIdResultado: null,
      MembroIdRepetido: null, PreCadastroRepetidoId: null, ResponsavelConfirmado: false, RepeticaoConferida: false, CriadoEm: new Date(), Versao: "1" };
    const original = pdb.lerPreCadastro;
    const originalProc = pdb.processar;
    pdb.lerPreCadastro = async () => linha;
    pdb.processar = async () => ({ sucesso: false, travada: true, mensagem: MSG });
    try {
      const r = await chamar(hFila, { corpo: {}, token: tokenLocal(), binding: { id: "77", acao: "aceitar" } });
      expect(r.status).toBe(409);
      expect(r.body).toMatchObject({ sucesso: false, mensagem: MSG });
    } finally { pdb.lerPreCadastro = original; pdb.processar = originalProc; }
  });
});

describe("o \"Quero me cadastrar\" do site", () => {
  const ENVIO = "0123456789abcdef0123456789abcdef";
  const corpo = () => ({ nome: "Maria Nova Teste", cpf: "529.982.247-25", email: "maria@example.org", telefone: "(00) 98888-7777", dataNascimento: "1990-05-10", sexo: "F",
    estadoCivil: "SOLTEIRO", congregacaoId: 2, consentimento: { aceito: true, versao: regrasPre.CONSENTIMENTO.versao }, origemVisitante: "visitante-1", envioId: ENVIO });
  const chave = () => { process.env.CHAVE_SITE_SISTEMA = "chave-do-site-teste"; return { "x-site-key": "chave-do-site-teste" }; };
  test("TRAVADA: 409 com a mensagem, sem gravar o pré-cadastro (nada fica numa fila)", async () => {
    quando(/FROM Congregacoes/, [{ CongregacaoId: 2, Nome: "Vila Nova", AreaId: 1, Ativa: true }]);
    const r = await chamar(hSite, { corpo: corpo(), headers: chave() });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: MSG });
    expect(rodou(/INSERT INTO PreCadastros/)).toHaveLength(0);
  });
  test("TRAVADA: a chave errada continua 401 (a trava não aparece para quem não é o site)", async () => {
    chave();
    const r = await chamar(hSite, { corpo: corpo(), headers: { "x-site-key": "errada" } });
    expect(r.status).toBe(401);
    expect(rodou(/FROM ImportacoesMembros/)).toHaveLength(0);
  });
});

describe("a importação que terminaria com ZERO pessoas (confirmar)", () => {
  const previa = [{ ImportacaoId: 7, Situacao: "PREVIA", NomeArquivo: "x.csv", HashArquivo: "a".repeat(64), CriadaEm: new Date(), CriadaPor: 7, ConfirmadaEm: null,
    ConfirmadaPor: null, ConcluidaEm: null, Resumo: "{}" }];
  test("nenhuma linha entra (todas de fora): recusada; continua prévia; não vira IMPORTANDO", async () => {
    quando(/FROM ImportacoesMembros WHERE Situacao IN/, previa);
    quando(/SELECT COUNT\(\*\) AS n FROM ImportacoesMembrosLinhas/, [{ n: 0 }]);
    const pool = await require("../db").getPool();
    const r = await importacao.confirmar(pool, { membroId: 7 }, 7);
    expect(r.sucesso).toBe(false);
    expect(r.status).toBe(409);
    expect(r.mensagem).toMatch(/nenhuma pessoa/i);
    expect(rodou(/SET Situacao = N'IMPORTANDO'/)).toHaveLength(0);
    expect(mockTransacao.commit).toBe(0);
  });
  test("com pelo menos uma pessoa para entrar: confirma como antes", async () => {
    quando(/FROM ImportacoesMembros WHERE Situacao IN/, previa);
    quando(/SELECT COUNT\(\*\) AS n FROM ImportacoesMembrosLinhas/, [{ n: 3 }]);
    const pool = await require("../db").getPool();
    const r = await importacao.confirmar(pool, { membroId: 7 }, 7);
    expect(r).toEqual({ sucesso: true, importacaoId: 7, restantes: 3 });
    expect(rodou(/SET Situacao = N'IMPORTANDO'/)).toHaveLength(1);
  });
});

// #143 (Membros na produção, 10/12/2026): vários cadastros NOVOS no mesmo instante não dão erro de matrícula. O número sai DENTRO da transação de quem grava,
// debaixo da trava de aplicação da matrícula nova (sp_getapplock, dona a transação), a mesma no "Cadastrar" e no aceite da fila, e sempre DEPOIS da trava do
// nome (nos dois caminhos: nome → matrícula; na ordem trocada, um cadastro e um aceite podiam se esperar em roda). Contra o SQL Server de verdade, com vários
// processos ao mesmo tempo: tools/e2e-localdb/e2e-143-matricula-corrida.js.
describe("#143: a matrícula nova sai debaixo da trava (vários cadastros no mesmo instante)", () => {
  const TRAVA = "matricula-nova";
  const ehTrava = (c) => /sp_getapplock/.test(c.sql) && (c.inputs.recurso === TRAVA || c.inputs.r === TRAVA);
  const ehNomeTravado = (c) => /NomeChave = @nome/.test(c.sql) && /UPDLOCK, HOLDLOCK/.test(c.sql);
  const ehNumero = (c) => /FROM MatriculasLivres l/.test(c.sql);
  const ehGravacao = (c) => /INSERT INTO MembroReferencia/.test(c.sql);
  const primeira = (f) => mockConsultas.findIndex(f);
  const ultima = (f) => mockConsultas.reduce((p, c, i) => (f(c) ? i : p), -1);
  let ultimoNumero;
  const numerosEmSequencia = () => { let n = 700980; quando(/FROM MatriculasLivres l/, () => [{ id: (ultimoNumero = ++n) }]); };
  // o mssql corta em 15 s todo pedido sem limite próprio (mssql/lib/tedious/connection-pool.js, requestTimeout padrão) e o erro sai com o código ETIMEOUT
  const LIMITE_DO_DRIVER_MS = 15000;
  const cortePeloDriver = () => Object.assign(new Error("Timeout: Request failed to complete in 15000ms"), { code: "ETIMEOUT" });
  test("a trava tem um nome só, o mesmo nos dois caminhos", () => {
    expect(matriculaNova.TRAVA_MATRICULA_NOVA).toBe(TRAVA);
  });

  describe("o \"Cadastrar\" (GestaoPessoas)", () => {
    const novo = (extra = {}) => ({ nome: "Pessoa Nova Corrida", congregacaoId: 2, status: "ATIVO", dataNascimento: "2000-01-01", gerarMatricula: true, ...extra });
    beforeEach(() => {
      mockLiberadas = true;
      quando(/FROM StatusMembro WHERE Sigla = @sigla/, (i) => (i.sigla === "ATIVO" ? [{ Sigla: "ATIVO", Ativa: 1 }] : []));
      quando(/SELECT TOP 1 Nome, Ativa FROM Congregacoes/, [{ Nome: "Vila Nova", Ativa: true }]);
      quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Vila Nova" }]);   // aberta (#370)
      quando(/AS cpfMascarado[\s\S]*WHERE m\.MembroId = @id/, (i) => [linhaFicha(i.id)]);
      numerosEmSequencia();
    });
    test("o número gravado é o calculado DENTRO da transação, debaixo da trava, e a trava vem depois da do nome", async () => {
      const r = await chamar(hPessoas, { corpo: novo(), token: tokenGeral() });
      expect(r.body.sucesso).toBe(true);
      expect(mockConsultas.filter(ehTrava)).toHaveLength(1);
      const trava = primeira(ehTrava);
      expect(primeira(ehNomeTravado)).toBeGreaterThan(-1);
      expect(primeira(ehNomeTravado)).toBeLessThan(trava);
      expect(ultima(ehNumero)).toBeGreaterThan(trava);
      expect(primeira(ehGravacao)).toBeGreaterThan(ultima(ehNumero));
      expect(mockConsultas[primeira(ehGravacao)].inputs.id).toBe(ultimoNumero);
      expect(r.body.mensagem).toContain(`matrícula ${ultimoNumero}`);
      expect(mockTransacao.commit).toBe(1);
    });
    test("o número de fora tomado por outro cadastro no meio: grava a pessoa NOVA com o número de dentro (nem 409, nem a ficha do outro)", async () => {
      quando(/AS CongregacaoIdAnterior/, (i) => existente(i.id));   // qualquer número procurado fora da transação já tem ficha
      const r = await chamar(hPessoas, { corpo: novo(), token: tokenGeral() });
      expect(r.status).toBe(200);
      expect(r.body.sucesso).toBe(true);
      expect(mockConsultas.filter(ehGravacao)).toHaveLength(1);
      expect(rodou(/UPDATE MembroReferencia SET Nome/)).toHaveLength(0);
      expect(mockConsultas[primeira(ehGravacao)].inputs.id).toBe(ultimoNumero);
    });
    test("a matrícula repetida na gravação (um número digitado por outra tela no meio): refaz a transação e calcula de novo, debaixo da trava", async () => {
      let vez = 0;
      quando(/INSERT INTO MembroReferencia/, () => {
        if (vez++ === 0) throw Object.assign(new Error("Violation of PRIMARY KEY constraint 'PK_MembroReferencia'. Cannot insert duplicate key."), { number: 2627 });
        return [];
      });
      const r = await chamar(hPessoas, { corpo: novo(), token: tokenGeral() });
      expect(r.body.sucesso).toBe(true);
      expect(mockConsultas.filter(ehTrava)).toHaveLength(2);
      const gravacoes = mockConsultas.filter(ehGravacao);
      expect(gravacoes).toHaveLength(2);
      expect(gravacoes[1].inputs.id).toBe(ultimoNumero);
      expect(gravacoes[1].inputs.id).not.toBe(gravacoes[0].inputs.id);
    });
    test("a trava não vem dentro da espera: 409 \"tente de novo\", nada gravado, a transação desfeita", async () => {
      mockApplock = (i) => (i.recurso === TRAVA || i.r === TRAVA ? -1 : 0);
      const r = await chamar(hPessoas, { corpo: novo(), token: tokenGeral() });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ sucesso: false, mensagem: "Não foi possível gerar a matrícula agora. Tente de novo." });
      expect(mockConsultas.filter(ehGravacao)).toHaveLength(0);
      expect(mockTransacao.commit).toBe(0);
      expect(mockTransacao.rollback).toBe(1);
    });
    // Portão de 10/12 (I-1): o driver corta em 15 s todo pedido sem limite próprio; a espera da trava precisa acabar antes, para a recusa vir da trava (409)
    test("a espera da trava fica abaixo do limite de 15 s que o driver põe em todo pedido", async () => {
      await chamar(hPessoas, { corpo: novo(), token: tokenGeral() });
      const travas = mockConsultas.filter(ehTrava);
      expect(travas).toHaveLength(1);
      expect(travas[0].inputs.espera).toBeGreaterThan(0);
      expect(travas[0].inputs.espera).toBeLessThan(LIMITE_DO_DRIVER_MS);
    });
    test("o pedido da trava cortado pelo driver (ETIMEOUT): o mesmo 409 \"tente de novo\", nada gravado, a transação desfeita", async () => {
      mockApplock = (i) => { if (i.recurso === TRAVA) throw cortePeloDriver(); return 0; };
      const r = await chamar(hPessoas, { corpo: novo(), token: tokenGeral() });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ sucesso: false, mensagem: "Não foi possível gerar a matrícula agora. Tente de novo." });
      expect(mockConsultas.filter(ehGravacao)).toHaveLength(0);
      expect(mockTransacao.commit).toBe(0);
      expect(mockTransacao.rollback).toBe(1);
    });
    // Portão de 10/12 (M-1): fora da transação não há número "provável"; a Extensão, o CPF e a trava da escada não olham a ficha de outra pessoa
    test("nada usa um número de fora: a Extensão e o CPF conferidos sem ficha própria, e sem a trava da escada (a ficha ainda não existe)", async () => {
      quando(/SELECT TOP 1 Sigla FROM CargosMinisteriais/, [{ Sigla: "AUXILIAR" }]);
      quando(/FROM ExtensoesTenda WHERE ExtensaoId = @id/, [{ Nome: "Extensão Teste" }]);
      const r = await chamar(hPessoas, { corpo: novo({ cargoMinisterial: "AUXILIAR", extensaoId: 4, cpf: "52998224725", sexo: "M" }), token: tokenGeral() });
      expect(r.body.sucesso).toBe(true);
      expect(mockConsultas.filter(ehNumero)).toHaveLength(1);
      expect(primeira(ehNumero)).toBeGreaterThan(primeira(ehTrava));
      expect(rodou(/FROM ExtensoesTenda WHERE ExtensaoId = @id/)[0].inputs.m).toBeNull();
      expect(rodou(/WHERE m\.Cpf = @cpf AND \(@ex IS NULL/)[0].inputs.ex).toBeNull();
      expect(mockConsultas.filter((c) => /sp_getapplock/.test(c.sql) && /^escada_/.test(String(c.inputs.recurso)))).toHaveLength(0);
      expect(mockConsultas[primeira(ehGravacao)].inputs.id).toBe(ultimoNumero);
    });
    test("a matrícula DIGITADA não passa pela trava (o número é o de quem digitou)", async () => {
      const r = await chamar(hPessoas, { corpo: novo({ gerarMatricula: undefined, membroId: "700500" }), token: tokenGeral() });
      expect(r.body.sucesso).toBe(true);
      expect(mockConsultas.filter(ehTrava)).toHaveLength(0);
      expect(mockConsultas[primeira(ehGravacao)].inputs.id).toBe(700500);
    });
  });

  describe("o aceite da fila (preCadastroDb.processar)", () => {
    const preCadastro = (extra = {}) => ({ Cpf: "52998224725", Situacao: "PENDENTE", VersaoTexto: "1", Nome: "Maria Nova Corrida", Email: "maria.corrida@example.org",
      Telefone: null, DataNascimento: new Date("1990-05-10T00:00:00Z"), Sexo: "F", EstadoCivil: "SOLTEIRO", CongregacaoId: 2, CriadoPor: null, Origem: "SECRETARIA",
      ResponsavelConfirmado: false, RepeticaoConferida: false, ...extra });
    beforeEach(() => {
      mockLiberadas = true;
      quando(/SELECT Cpf, CongregacaoId FROM PreCadastros/, [{ Cpf: "52998224725", CongregacaoId: 2 }]);
      numerosEmSequencia();
    });
    test("sem pendência: a trava vem depois da do nome e antes do número; a ficha nasce com ele", async () => {
      quando(/SELECT p\.\*/, [preCadastro()]);
      const pool = await require("../db").getPool();
      const r = await pdb.processar(pool, 501);
      expect(r).toEqual({ sucesso: true, situacao: "ACEITO", matricula: ultimoNumero });
      expect(mockConsultas.filter(ehTrava)).toHaveLength(1);
      const trava = primeira(ehTrava);
      expect(primeira(ehNomeTravado)).toBeGreaterThan(-1);
      expect(primeira(ehNomeTravado)).toBeLessThan(trava);
      expect(primeira(ehNumero)).toBeGreaterThan(trava);
      expect(mockConsultas[primeira(ehGravacao)].inputs.id).toBe(ultimoNumero);
    });
    test("a espera das duas travas (a do CPF e a da matrícula nova) fica abaixo do limite de 15 s do driver", async () => {
      quando(/SELECT p\.\*/, [preCadastro()]);
      const pool = await require("../db").getPool();
      await pdb.processar(pool, 501);
      const travas = mockConsultas.filter((c) => /sp_getapplock/.test(c.sql));
      expect(travas.map((c) => c.inputs.r)).toEqual(["precad-cpf:52998224725", TRAVA]);
      for (const t of travas) {
        expect(t.inputs.ms).toBeGreaterThan(0);
        expect(t.inputs.ms).toBeLessThan(LIMITE_DO_DRIVER_MS);
      }
    });
    test("com pendência (fica na fila): nem a trava nem o número", async () => {
      quando(/SELECT p\.\*/, [preCadastro({ Email: null })]);
      const pool = await require("../db").getPool();
      const r = await pdb.processar(pool, 501);
      expect(r).toMatchObject({ sucesso: true, situacao: "PENDENTE" });
      expect(mockConsultas.filter(ehTrava)).toHaveLength(0);
      expect(mockConsultas.filter(ehNumero)).toHaveLength(0);
    });
    test("a trava não vem dentro da espera: nada gravado e a transação desfeita (o pré-cadastro fica na fila)", async () => {
      quando(/SELECT p\.\*/, [preCadastro()]);
      mockApplock = (i) => (i.recurso === TRAVA || i.r === TRAVA ? -1 : 0);
      const pool = await require("../db").getPool();
      await expect(pdb.processar(pool, 501)).rejects.toThrow();
      expect(mockConsultas.filter(ehGravacao)).toHaveLength(0);
      expect(rodou(/SET Situacao = N'ACEITO'/)).toHaveLength(0);
      expect(mockTransacao.commit).toBe(0);
      expect(mockTransacao.rollback).toBe(1);
    });
  });
});

// #149 (portão de 10/12/2026): a matrícula DIGITADA de pessoa nova (a tela antiga) igual à próxima, no mesmo instante de outro cadastro, dava 500 (a chave
// primária) ou gravava por cima da ficha que o outro cadastro tinha acabado de criar. Agora: recusada com 409 e a mensagem, e nunca grava por cima. A tela
// antiga diz que é pessoa nova (novaPessoa: true); sem isso, a matrícula que existe continua sendo a ficha a editar. Contra o SQL Server de verdade, com
// vários processos: tools/e2e-localdb/e2e-149-matricula-digitada.js.
describe("#149: a matrícula digitada de pessoa nova nunca grava por cima de outra ficha", () => {
  const MSG_EM_USO = (n) => `A matrícula ${n} já é de outra ficha. Nada foi gravado: confira o número (ou deixe o sistema gerar a matrícula).`;
  const nova = (extra = {}) => ({ membroId: "700412", nome: "Pessoa Digitada Nova", congregacaoId: 2, status: "ATIVO", dataNascimento: "2000-01-01", novaPessoa: true, ...extra });
  beforeEach(() => {
    mockLiberadas = true;
    quando(/FROM StatusMembro WHERE Sigla = @sigla/, (i) => (i.sigla === "ATIVO" ? [{ Sigla: "ATIVO", Ativa: 1 }] : []));
    quando(/SELECT TOP 1 Nome, Ativa FROM Congregacoes/, [{ Nome: "Vila Nova", Ativa: true }]);
    quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Vila Nova" }]);   // aberta (#370)
    quando(/AS cpfMascarado[\s\S]*WHERE m\.MembroId = @id/, (i) => [linhaFicha(i.id)]);
  });
  test("pessoa nova com a matrícula que já é de outra ficha: 409 com a mensagem, nada gravado (nem o UPDATE da outra ficha)", async () => {
    quando(/SELECT m\.MembroId, m\.Status, m\.Email AS EmailAnterior/, existente(700412));
    for (const token of [tokenLocal(), tokenGeral()]) {
      mockConsultas = [];
      const r = await chamar(hPessoas, { corpo: nova(), token });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ sucesso: false, mensagem: MSG_EM_USO(700412) });
      expect(rodou(/UPDATE MembroReferencia SET Nome/)).toHaveLength(0);
      expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(0);
    }
    expect(mockTransacao.begin).toBe(0);
  });
  test("a matrícula que já existe fora do escopo: o 403 de sempre vem antes (a resposta não diz quem tem cadastro)", async () => {
    quando(/SELECT m\.MembroId, m\.Status, m\.Email AS EmailAnterior/, [{ ...existente(700412)[0], CongregacaoNome: "Outra Congregação" }]);
    const r = await chamar(hPessoas, { corpo: nova(), token: tokenLocal() });
    expect(r.status).toBe(403);
    expect(rodou(/UPDATE MembroReferencia SET Nome|INSERT INTO MembroReferencia/)).toHaveLength(0);
  });
  test.each([["com", true], ["sem (a página antiga ainda aberta)", undefined]])(
    "a matrícula tomada no mesmo instante (a chave primária recusa o INSERT), %s o aviso de pessoa nova: 409 com a mensagem, sem 500 e sem tentar de novo", async (_r, novaPessoa) => {
      quando(/INSERT INTO MembroReferencia/, () => {
        throw Object.assign(new Error("Violation of PRIMARY KEY constraint 'PK__MembroRe__6D50D4E6'. Cannot insert duplicate key."), { number: 2627 });
      });
      const r = await chamar(hPessoas, { corpo: nova({ membroId: "700500", novaPessoa }), token: tokenGeral() });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ sucesso: false, mensagem: MSG_EM_USO(700500) });
      expect(rodou(/INSERT INTO MembroReferencia/)).toHaveLength(1);
      expect(mockTransacao.commit).toBe(0);
    });
  test("sem o aviso de pessoa nova, a matrícula que existe continua sendo a ficha a editar (a tela de editar)", async () => {
    quando(/SELECT m\.MembroId, m\.Status, m\.Email AS EmailAnterior/, existente(700412));
    const r = await chamar(hPessoas, { corpo: nova({ novaPessoa: undefined, nome: "Ana Renomeada" }), token: tokenGeral() });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(/UPDATE MembroReferencia SET Nome/)).toHaveLength(1);
  });
  test("a tela antiga manda o aviso de pessoa nova só quando o formulário está no Cadastrar (no Editar, não)", () => {
    const fonte = require("fs").readFileSync(require("path").join(__dirname, "../../../app/modulos/pessoas.js"), "utf8");
    const salvar = fonte.slice(fonte.indexOf("async function salvarPessoa"), fonte.indexOf("await carregarPessoas();", fonte.indexOf("async function salvarPessoa")));
    expect(salvar).toMatch(/const novaPessoa = document\.getElementById\("blocoFormPessoa"\)\.parentElement\.id === "slotFormPessoaCadastrar"/);
    expect(salvar).toMatch(/\.\.\.\(novaPessoa \? \{ novaPessoa: true \} : \{\}\)/);
  });
});
