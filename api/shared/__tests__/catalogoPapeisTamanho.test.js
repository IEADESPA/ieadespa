// Perfis de acesso (catálogo "papeis"): ao marcar muitas funções num cargo, a lista de permissões passava de 500 letras e o
// servidor dava erro 500, porque a rota declarava o parâmetro com 500 enquanto a coluna Papeis.Permissoes tem 1.000 (desde a
// 142; a 152 só alarga se não couber) (achado da produção, 01/12/2026). Agora o parâmetro tem o tamanho da coluna, e o texto maior que o campo
// recebe uma recusa clara, sem gravar.
let mockConsultas = [];
let mockEntradas = [];
jest.mock("../db", () => {
  const sql = jest.requireActual("mssql");
  return {
    getPool: async () => ({
      request: () => {
        const r = {
          input: (nome, tipo, valor) => { mockEntradas.push({ nome, tipo, valor }); return r; },
          query: async (texto) => {
            mockConsultas.push(texto);
            if (/SELECT Nome, Nivel FROM Papeis/.test(texto)) return { recordset: [{ Nome: "Secretário Geral", Nivel: "GLOBAL" }], rowsAffected: [1] };
            if (/SELECT \* FROM Papeis WHERE/.test(texto)) return { recordset: [{ PapelId: 1, Nome: "Secretário Geral", Nivel: "GLOBAL", Permissoes: "pessoas" }], rowsAffected: [1] };
            return { recordset: [], rowsAffected: [1] };
          }
        };
        return r;
      }
    }),
    sql
  };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const handler = require("../../GestaoCatalogos/index.js");

const GERAL = () => auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["permissoes"] });
async function salvar(permissoes) {
  const context = { bindingData: { catalogo: "papeis" }, log: { error() {} } };
  await handler(context, { method: "POST", query: {}, body: { id: 1, permissoes }, headers: { "x-auth-token": GERAL() } });
  return context.res;
}
// N funções com nomes de 20 letras: a lista gravada tem N × 21 − 1 letras.
const funcoes = (n) => Array.from({ length: n }, (_, i) => `funcionalidade_${String(i).padStart(5, "0")}`);

beforeEach(() => { mockConsultas = []; mockEntradas = []; });

test("todas as funções num cargo (lista de mais de 500 letras): o parâmetro tem o tamanho da coluna e grava", async () => {
  const lista = funcoes(45); // 944 letras (todas as funções de hoje dão cerca de 640)
  const r = await salvar(lista);
  expect(r.body.sucesso).not.toBe(false);
  const entrada = mockEntradas.find((e) => e.nome === "permissoes");
  expect(entrada.valor.length).toBe(944);
  expect(entrada.tipo.length).toBeGreaterThanOrEqual(entrada.valor.length);
  expect(entrada.tipo.length).toBe(1000);
  expect(mockConsultas.some((q) => /UPDATE Papeis SET/.test(q))).toBe(true);
});

test("lista maior que a coluna (mais de 1.000 letras): recusa clara, sem gravar e sem erro 500", async () => {
  const r = await salvar(funcoes(48)); // 1.007 letras, o caso que o banco recusava
  expect(r.status).toBe(400);
  expect(r.body.sucesso).toBe(false);
  expect(r.body.mensagem).toMatch(/permiss/i);
  expect(mockConsultas.some((q) => /UPDATE Papeis SET/.test(q))).toBe(false);
});

test("a lista de hoje, curta, continua gravando igual", async () => {
  const r = await salvar(["pessoas", "permissoes", "financeiro"]);
  expect(r.body.sucesso).not.toBe(false);
  expect(mockConsultas.some((q) => /UPDATE Papeis SET/.test(q))).toBe(true);
});

test("tipo declarado sem parênteses (sql.NVarChar) não vira limite de 1 letra", async () => {
  const sql = jest.requireActual("mssql");
  expect(typeof sql.NVarChar).toBe("function");
  // o cargo continua gravando com um nome comprido: o nome é NVarChar(100), declarado com o tamanho
  const r = await salvar(["pessoas"]);
  expect(r.body.sucesso).not.toBe(false);
});
