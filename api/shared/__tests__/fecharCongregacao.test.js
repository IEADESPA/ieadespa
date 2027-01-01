// FECHAR OU JUNTAR (#336): só entra de novo quem alcança a congregação que fechou; e o fechamento espera a importação da planilha terminar. O banco é simulado
// pelo TEXTO da consulta; o SQL Server de verdade está em tools/e2e-localdb/e2e-412-estrutura-mudancas.js. Dados de mentira.
const HOJE = "2027-02-10", AMANHA = "2027-02-11";
let mockConsultas = [];
let mockImportando = false;
jest.mock("../db", () => {
  const responder = (texto) => {
    if (/sp_getapplock/.test(texto)) return [{ rc: 0, resultado: 0 }];
    if (/FROM ImportacoesMembros/.test(texto)) return mockImportando ? [{ ha: 1 }] : [];
    if (/FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\)/.test(texto)) return [{ CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1, Ativa: true }, { CongregacaoId: 8, Nome: "Vila Nova Teste", Numero: 13, AreaId: 1, Ativa: true }];
    if (/FROM Congregacoes c/.test(texto)) return [{ CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1 }];
    if (/WITH alcances/.test(texto)) return [{ MembroId: 31 }, { MembroId: 32 }];
    if (/INSERT INTO EstruturaMudancas/.test(texto)) return [{ MudancaId: 50 }];
    if (/WHERE AplicadaEm IS NULL AND Em <= @hoje/.test(texto)) return [{ MudancaId: 51, Tipo: "FECHAR", CongregacaoId: 7, AreaDeId: 1, AreaId: null, RecebeId: 8, Em: "2027-02-10", PorMembroId: 9 }];
    if (/WITH \(UPDLOCK, ROWLOCK\) WHERE MudancaId = @id/.test(texto)) return [{ MudancaId: 51 }];
    if (/DECLARE @movidos/.test(texto)) return [{ Pessoas: 4, Membros: 3, Pontos: 1, Cargos: 1, Acessos: 1, Transferencias: 0, Pedidos: 0, Cultos: 0, Bairros: 0 }];
    return [];
  };
  const nova = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } }); const l = responder(texto); return { recordset: l, recordsets: [l, []], rowsAffected: [l.length] }; } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return nova(); } }
  return { getPool: async () => ({ request: nova }), sql: new Proxy({ Transaction, Request }, { get: (alvo, p) => (p in alvo ? alvo[p] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true) }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: jest.fn() }));

const { sql } = require("../db");
const mudancas = require("../estruturaMudancasDb");
const pool = { request: () => new sql.Request() };
const GERAL = { membroId: 9, sid: "00000000-0000-0000-0000-000000000009" };
const fechar = (em) => mudancas.marcarFechamento(pool, GERAL, "7", { recebeId: 8, em, senha: "senha-de-mentira" }, HOJE);
const achar = (padrao) => mockConsultas.findIndex((c) => padrao.test(c.sql));
beforeEach(() => { mockConsultas = []; mockImportando = false; });

test("fechar hoje: cai só a sessão de quem alcança a que fechou, lido antes de os cargos dela acabarem; a de quem fez fica", async () => {
  expect((await fechar(HOJE)).body).toMatchObject({ sucesso: true, aplicada: true });
  const quem = achar(/WITH alcances/), fim = achar(/DECLARE @movidos/), queda = mockConsultas.filter((c) => /UPDATE SessoesAtivas/.test(c.sql));
  expect(quem).toBeGreaterThan(-1);
  expect(quem).toBeLessThan(fim);
  expect(mockConsultas[quem].inputs).toEqual({ c: 7, hoje: HOJE });
  expect(queda).toHaveLength(2);   // na transação e, depois de gravado, quem entrou no meio (#370): as mesmas pessoas
  for (const k of queda) expect(k.inputs).toMatchObject({ ids: "[31,32]", exceto: GERAL.sid });
});

test("com a importação da planilha em andamento: fechar hoje é recusado, sem gravar nada, e marcar para outro dia continua", async () => {
  mockImportando = true;
  const r = await fechar(HOJE);
  expect(r.erro.status).toBe(409);
  expect(r.erro.body.mensagem).toBe("A importação da planilha está em andamento. Espere ela terminar.");
  expect(achar(/EstruturaMudancas|UPDATE/)).toBe(-1);
  expect((await fechar(AMANHA)).body).toMatchObject({ sucesso: true, aplicada: false });
});

test("a rotina das 7h: com a importação em andamento o fechamento continua marcado, sem falha; terminada, ele vale", async () => {
  mockImportando = true;
  expect(await mudancas.aplicarMudancas(pool, HOJE)).toEqual({ areas: 0, fechadas: 0, naoAplicadas: 0, esperam: 1, falhas: 0 });
  expect(achar(/DECLARE @movidos|UPDATE EstruturaMudancas/)).toBe(-1);
  mockImportando = false;
  expect(await mudancas.aplicarMudancas(pool, HOJE)).toMatchObject({ fechadas: 1, esperam: 0, falhas: 0 });
});
