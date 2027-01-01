// O nível no Financeiro (#327) chega por TODA entrada: a senha, a senha recém-criada e o aparelho lembrado (a #320 reescreveu a entrada). Em cada porta, o
// cargo de Permissões, o da congregação, o da área, o da Geral, o do Conselho Fiscal e os dois juntos; e a tela decide com a resposta de verdade da rota.
// O banco é simulado pelo TEXTO da consulta, como em acessoPeloCargoEntrada.test.js.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-nivel-na-entrada-0123456789";
process.env.ENTRAR_FALHA_MIN_MS = "0";

let mockRegras = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() { } async commit() { } async rollback() { } }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({}, { get: (_alvo, nome) => (nome === "Transaction" ? Transaction : nome === "Request" ? Request : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../aparelhoNovo", () => ({ avisarSeNovo: async () => {}, marcarAparelho: async () => {} }));   // o aviso tem o teste dele
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2027-03-10" }));

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");
const { stripTypeScriptTypes } = require("node:module");
const auth = require("../auth");
const senhas = require("../senhaPessoa");
const entrada = require("../entradaPessoa");
const hEntrar = require("../../AuthEntrar/index.js");
const hRenovar = require("../../AuthRenovar/index.js");
const hCriar = require("../../AuthCriarSenha/index.js");

const RAIZ = path.join(__dirname, "..", "..", "..");
const js = stripTypeScriptTypes(fs.readFileSync(path.join(RAIZ, "front", "src", "financeiro", "nivel.ts"), "utf8"), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const { nivelDaPessoa } = vm.runInNewContext(`${js}\n;({ nivelDaPessoa })`, {});

let contadorIp = 1;
async function chamar(handler, corpo, cookie) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-forwarded-for": `177.62.0.${contadorIp++}:5000, 40.70.146.136:6000`, origin: "http://localhost:4280",
    "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile", ...(cookie ? { cookie } : {}) } });
  return context.res;
}

const SENHA = "Vila Nova 2026!";
const SID = "11111111-2222-3333-4444-555555555555";
const SEGREDO = "A".repeat(43);
const HASH = senhas.hashSenha(SENHA, 20);
const PORTAS = {
  "a senha": () => chamar(hEntrar, { matricula: 20, senha: SENHA }),
  "a senha recém-criada": () => chamar(hCriar, { bilhete: entrada.bilheteDeCriarSenha(20, { hash: HASH }, "FRACA"), senha: "Outra frase boa 1" }),
  "o aparelho lembrado": () => chamar(hRenovar, {}, `ieadespa_aparelho=${SID}.${SEGREDO}`)
};

const emPermissoes = (permissoesStr) => [{ membroId: 20, papelId: 3, escopoTipo: "CONGREGACAO", escopoId: 3, senhaHash: null, departamentoId: null, ativoAte: null,
  papelNome: "Tesoureira", papelNivel: "CONGREGACAO", permissoesStr, nome: "Ana Souza", ativo: 1 }];
const mandato = (x) => ({ MandatoId: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7, Inicio: "2027-01-01", Fim: "2027-12-31", EncerradoEm: null, Posicao: 1, Cargo: "Tesoureiro", Posicoes: 2,
  Nivel: "CONGREGACAO", Ordem: 40, DataAdmissao: "2019-05-03", Lugar: "Vila Nova", AceitoEm: "2027-01-05T18:20:00", Modulo: "financeiro", ...x });
const DA_AREA = mandato({ MandatoId: 2, EscopoTipo: "AREA", EscopoId: 2, Cargo: "Pastor de área", Posicoes: 1, Nivel: "AREA", Ordem: 10, Lugar: "Área 2" });
const daGeral = (CargoDaGeral, Permissoes) => ({ MandatoId: 50, CargoDaGeral, Permissoes, Inicio: "2027-01-01", Fim: "2027-12-31", DataAdmissao: "2019-05-03" });
const CONSELHO = daGeral("Conselho Fiscal", "conselho_fiscal");

// [quem é, os cargos, o nível que a resposta traz, a parte de Finanças que a tela abre]
const PESSOAS = [
  ["a tesoureira pelo cargo de Permissões", { cargos: emPermissoes("financeiro") }, "CONGREGACAO", "local"],
  ["o tesoureiro da congregação", { mandatos: [mandato()] }, "CONGREGACAO", "local"],
  ["o pastor de área", { mandatos: [DA_AREA] }, "AREA", "area"],
  ["o tesoureiro da Geral", { geral: [daGeral("1º Tesoureiro Geral", "financeiro")] }, "GLOBAL", "geral"],
  ["o conselheiro", { geral: [CONSELHO] }, null, "conselho"],
  ["o conselheiro que é tesoureiro da congregação", { mandatos: [mandato()], geral: [CONSELHO] }, "CONGREGACAO", "local"],
  ["a tesoureira de Permissões que é conselheira", { cargos: emPermissoes("financeiro"), geral: [CONSELHO] }, "CONGREGACAO", "local"]
];

function banco({ cargos = [], mandatos = [], geral = [] }) {
  const sha = (s) => crypto.createHash("sha256").update(s).digest();
  mockRegras = [
    [/AS CargoDaGeral/, geral],
    [/FROM EstruturaMandatos em/, mandatos],
    [/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, [{ MembroId: 20, Nome: "Ana Souza", DataNascimento: "1990-05-10" }]],
    [/FROM SenhasPessoa/, [{ SenhaHash: HASH, Provisoria: false, ProvisoriaExpiraEm: null }]],
    [/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false }]],
    [/FROM Lideranca l\s/, cargos],
    [/FROM TermosAssinados/, [{ TipoTermo: "CONFIDENCIALIDADE", VersaoTermo: "2026-1" }]],
    [/FROM Congregacoes WHERE CongregacaoId = @id/, (p) => [{ Nome: { 3: "Betel", 7: "Vila Nova" }[p.id] }]],
    [/FROM Congregacoes WHERE AreaId = @id/, [{ Nome: "Monte Sião" }, { Nome: "Jardim Ipê" }]],
    [/FROM SessoesAtivas WHERE SessaoId = @sid/, [{ MembroId: 20, Encerrada: false, AparelhoHash: sha(SEGREDO), AparelhoAnteriorHash: null, AparelhoAnteriorAte: null,
      LembrarAte: new Date(Date.now() + 86400000) }]],
    [/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]],
    [/INSERT INTO SessoesAtivas/, [{ SessaoId: SID }]]
  ];
}

beforeEach(() => { mockRegras = []; auth._reiniciarRevogacoes(); });

describe.each(Object.entries(PORTAS))("a entrada por %s", (_porta, entrar) => {
  test.each(PESSOAS)("%s: o nível no Financeiro vem na resposta e a tela abre a parte certa", async (_quem, cargos, nivel, parte) => {
    banco(cargos);
    const r = await entrar();
    expect(r.body).toMatchObject({ sucesso: true });
    expect(r.body).toHaveProperty("nivelFinanceiro", nivel);
    expect(nivelDaPessoa(r.body)).toBe(parte);
  });
});

test("a página guarda o nível em toda resposta de entrada (a senha, o aparelho lembrado e o termo aceito)", () => {
  const pagina = fs.readFileSync(path.join(RAIZ, "app", "script.js"), "utf8");
  const chamadas = pagina.match(/^\s*salvarSessao\(.*\);$/gm) || [];
  expect(chamadas).toHaveLength(3);
  for (const c of chamadas) expect(c).toMatch(/data\.permissoesGerais, data\.nivelFinanceiro(, data\.restrita)?\);$/);
});
