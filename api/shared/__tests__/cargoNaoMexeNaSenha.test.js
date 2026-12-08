// A SENHA NUNCA CAI POR CAUSA DE CARGO (decisão final do Presidente de 08/12/2026, que substitui a de 04/12): ganhar, perder, trocar ou subir de cargo, ganhar
// ou perder perfil de acesso — a senha da pessoa continua a mesma. Só existem a senha provisória (a secretaria dá; a pessoa troca na 1ª entrada) e o "Esqueci
// a senha". Aqui, a tela de Permissões (api/GestaoLideranca): dar o 1º cargo, subir de nível (inclusive para a Geral) e dar em lote não apagam a senha, a
// provisória, o PIN nem a senha velha do cargo, não cancelam os códigos do "Esqueci a senha" e não mandam e-mail nenhum (nada de link de criar a senha). As
// sessões abertas continuam caindo quando o cargo muda, como desde a v7.6: o crachá da sessão é o do cargo, e a pessoa entra de novo com a MESMA senha.
// O banco é simulado pelo TEXTO da consulta. A junção de fichas (o cargo que vem da ficha que sai) está no e2e-500, seção 13.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-do-cargo-que-nao-mexe-na-senha-0123456789";

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) {
      const v = typeof valor === "function" ? valor(inputs) : valor;
      return v && v.linhasAfetadas !== undefined ? { recordset: v.recordset || [], rowsAffected: [v.linhasAfetadas] } : { recordset: v, rowsAffected: [0] };
    }
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
const mockEmails = [];
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async (e) => { mockEmails.push(e); return true; }) }));
jest.mock("../trilhas", () => ({ avaliarRequisitos: jest.fn(async () => ({ bloqueado: false })) }));
jest.mock("../canaisDb", () => ({ sincronizarSucessoes: jest.fn(async () => ({})) }));

const auth = require("../auth");
const hLideranca = require("../../GestaoLideranca/index.js");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
// tudo o que daria a senha por perdida: a senha própria e a provisória, o PIN, a senha velha do cargo, os códigos do "Esqueci a senha" e um link de criar a senha
const MEXE_NA_SENHA = /DELETE FROM SenhasPessoa|DELETE FROM MembroPins|SET SenhaHash = NULL|UPDATE CodigosAcessoMembro SET Usado = 1|LinksCriarSenha/;
let contadorIp = 1;
async function chamar({ metodo = "POST", corpo = {}, token, ligado = {} } = {}) {
  const context = { bindingData: ligado, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await hLideranca(context, { method: metodo, query: {}, body: corpo, headers: { "x-forwarded-for": `177.41.0.${contadorIp++ % 250}:5000`, "user-agent": "Teste",
    origin: "https://app.ieadespa.org.br", ...(token ? { "x-auth-token": token } : {}) } });
  return context.res;
}
const geral = () => auth.reassinarSessao({ membroId: 5, nome: "Secretária Geral", termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() },
  nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["permissoes", "pessoas"], sid: "bbbbbbbb-0000-0000-0000-000000000005" });
const NIVEL = { 1: "GLOBAL", 2: "CONGREGACAO", 3: "AREA" };
function banco({ lideranca = [] } = {}) {
  quando(/FROM MembroReferencia WHERE MembroId = @id/, (i) => ([20, 21].includes(Number(i.id)) ? [{ MembroId: Number(i.id), Nome: "Joana" }] : []));
  quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, [{ Nome: "Joana", Email: "joana@exemplo.org" }]);
  quando(/SELECT PapelId, Nivel FROM Papeis WHERE PapelId = @id/, (i) => (NIVEL[i.id] ? [{ PapelId: i.id, Nivel: NIVEL[i.id] }] : []));
  quando(/SELECT Nivel FROM Papeis WHERE PapelId = @id/, (i) => (NIVEL[i.id] ? [{ Nivel: NIVEL[i.id] }] : []));
  quando(/SELECT LiderancaId, PapelId, EscopoTipo, EscopoId FROM Lideranca WHERE MembroId = @id/, lideranca);
  quando(/SELECT 1 AS ok FROM (Congregacoes|Areas) WHERE/, [{ ok: 1 }]);
}
const conceder = (extra) => ({ membroId: 20, papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7, ...extra });
const DERRUBA = /UPDATE SessoesAtivas SET Encerrada = 1/;

beforeEach(() => { mockRegras = []; mockConsultas = []; mockEmails.length = 0; auth._reiniciarRevogacoes(); });

describe("a tela de Permissões: o cargo não mexe na senha", () => {
  test("o 1º cargo: a senha, o PIN e os códigos ficam; nenhum e-mail; as sessões de membro caem (o crachá novo, com a mesma senha)", async () => {
    banco();
    const r = await chamar({ token: geral(), corpo: conceder() });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(MEXE_NA_SENHA).map((c) => c.sql.slice(0, 60))).toEqual([]);
    expect(mockEmails).toHaveLength(0);
    expect(r.body.mensagem).not.toMatch(/senha|link/i);
    expect(rodou(DERRUBA).length).toBeGreaterThan(0);
  });
  test("o cargo que sobe de nível (congregação → Geral, congregação → área): a senha fica, nenhum e-mail", async () => {
    for (const novo of [conceder({ papelId: 1, escopoTipo: "GLOBAL", escopoId: null }), conceder({ papelId: 3, escopoTipo: "AREA", escopoId: 4 })]) {
      mockRegras = []; mockConsultas = []; mockEmails.length = 0;
      banco({ lideranca: [{ LiderancaId: 9, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }] });
      const r = await chamar({ token: geral(), corpo: novo });
      expect([novo.escopoTipo, r.body.sucesso]).toEqual([novo.escopoTipo, true]);
      expect([novo.escopoTipo, rodou(MEXE_NA_SENHA).length, mockEmails.length]).toEqual([novo.escopoTipo, 0, 0]);
      expect(r.body.mensagem).not.toMatch(/senha|link/i);
    }
  });
  test("em lote: ninguém perde a senha e nenhum e-mail sai", async () => {
    banco();
    const r = await chamar({ token: geral(), corpo: { membroIds: [20, 21], papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7 }, ligado: { membroId: "lote" } });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(MEXE_NA_SENHA)).toHaveLength(0);
    expect(mockEmails).toHaveLength(0);
    expect(r.body.resultados.every((x) => !/senha|link/i.test(x.mensagem))).toBe(true);
  });
  test("tirar o cargo: a senha fica (só a linha do cargo sai e as sessões caem)", async () => {
    banco();
    quando(/DELETE FROM Lideranca/, { linhasAfetadas: 1 });
    quando(/SELECT COUNT\(\*\) AS total/, [{ total: 2 }]);
    const r = await chamar({ metodo: "DELETE", token: geral(), ligado: { membroId: "20" } });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(MEXE_NA_SENHA)).toHaveLength(0);
  });
});
