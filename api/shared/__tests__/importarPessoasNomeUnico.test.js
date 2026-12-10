// #124 (04/12/2026, "tudo trava") — o importador ANTIGO de pessoas (api/ImportarPessoas, a planilha do app antigo, só da Geral) também não repete o nome
// completo: a linha com o nome de outra ficha, ou de outra linha da planilha, fica de fora (conta nos ignorados e em nomeRepetido). O nome que não muda numa
// ficha que já existe não trava. O banco é simulado pelo TEXTO da consulta. Os dados são de mentira.
let mockConsultas = [];
let mockRegras = [];
jest.mock("../db", () => {
  const rodar = async (texto, inputs) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    if (/FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'/.test(texto)) return { recordset: [{ liberadas: 1 }], rowsAffected: [0] };
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  };
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: (texto) => rodar(texto, inputs) }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  const sql = new Proxy({ Transaction, Request, MAX: -1 }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : (typeof prop === "string" && /^[A-Z]/.test(prop) ? () => undefined : undefined)) });
  return { getPool: async () => ({ request: novaRequisicao }), sql };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));

const auth = require("../auth");
const hImportar = require("../../ImportarPessoas/index.js");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const fator = () => ({ via: "CHAVE", em: Date.now() });
const tokenGeral = () => auth.reassinarSessao({ membroId: 7, via: "SENHA", fator: fator(), nivel: "GLOBAL", permissoes: ["pessoas"], escopoCongregacoes: "TODAS", termosPendentes: [] });
async function importar(linhas) {
  const c = { bindingData: {}, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await hImportar(c, { method: "POST", query: {}, body: { linhas }, headers: { "x-forwarded-for": "177.40.1.2:5000", "x-auth-token": tokenGeral() } });
  return c.res;
}

beforeEach(() => { mockConsultas = []; mockRegras = []; quando(/FROM SituacoesMembro/, [{ Sigla: "EM_COMUNHAO" }]); });

test("o nome completo de outra ficha: a linha fica de fora (nem cria nem renomeia)", async () => {
  quando(/NomeChave = @nome/, (inp) => (/^jos[eé] da silva teste$/i.test(inp.nome) ? [{ MembroId: 40 }] : []));
  const r = await importar([{ membroId: 100, nome: "  JOSÉ  da Silva Teste " }, { membroId: 101, nome: "Maria Livre Teste" }]);
  expect(r.status).toBe(200);
  expect(r.body.resumo).toEqual({ criados: 1, atualizados: 0, ignorados: 1, nomeRepetido: 1 });
  expect(rodou(/INSERT INTO MembroReferencia/).map((c) => c.inputs.id)).toEqual([101]);
  expect(r.body.mensagem).toMatch(/nome completo/);
  // a procura vai pelo índice da 190, sem a ficha da própria linha, e o valor nunca entra no texto da consulta
  const procura = rodou(/NomeChave = @nome/)[0];
  expect(procura.sql).toMatch(/MembroId <> @id/);
  expect(procura.inputs.nome).toBe("JOSÉ da Silva Teste");   // os espaços juntos (a chave do banco ignora caixa e acento)
  expect(procura.sql).not.toMatch(/José|JOSÉ/);
});

test("o mesmo nome em duas linhas da planilha: a primeira entra, a segunda fica de fora", async () => {
  const r = await importar([{ membroId: 100, nome: "Ana Paula Teste" }, { membroId: 101, nome: "ana  paula teste" }]);
  expect(r.body.resumo).toEqual({ criados: 1, atualizados: 0, ignorados: 1, nomeRepetido: 1 });
  expect(rodou(/INSERT INTO MembroReferencia/).map((c) => c.inputs.id)).toEqual([100]);
});

test("renomear uma ficha para o nome de outra: fica de fora", async () => {
  quando(/SELECT MembroId FROM MembroReferencia WHERE MembroId = @id/, [{ MembroId: 55 }]);
  quando(/NomeChave = @nome/, [{ MembroId: 40 }]);
  const r = await importar([{ membroId: 55, nome: "Nome de Outra Ficha", sobrescrever: true }]);
  expect(r.body.resumo).toEqual({ criados: 0, atualizados: 0, ignorados: 1, nomeRepetido: 1 });
  expect(rodou(/UPDATE MembroReferencia/)).toHaveLength(0);
});

test("o nome que não muda numa ficha que já existe não trava: a procura deixa de fora quando a própria ficha já tem a chave", async () => {
  quando(/SELECT MembroId FROM MembroReferencia WHERE MembroId = @id/, [{ MembroId: 55 }]);
  const r = await importar([{ membroId: 55, nome: "JOSÉ DA SILVA TESTE", situacaoMembro: "EM_COMUNHAO", sobrescrever: true }]);
  expect(r.body.resumo).toEqual({ criados: 0, atualizados: 1, ignorados: 0, nomeRepetido: 0 });
  // contra o SQL Server de verdade: tools/e2e-localdb/e2e-108-dados-unicos.js
  expect(rodou(/NomeChave = @nome/)[0].sql).toMatch(/NOT EXISTS \(SELECT 1 FROM MembroReferencia a WHERE a\.MembroId = @id AND a\.NomeChave = @nome\)/);
});
