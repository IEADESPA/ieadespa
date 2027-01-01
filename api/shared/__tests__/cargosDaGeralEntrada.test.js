// #242 — O ACESSO do cargo da Geral posto na Estrutura, na entrada (auth/entrar) e no que continua valendo para a Geral:
//  - o acesso é o do PAPEL daquele cargo (Permissões > Papéis), na igreja toda, e acaba com o mandato (`ate`);
//  - a senha basta, com ou sem chave cadastrada (#320), e o termo de confidencialidade vem antes de usar;
//  - o que foi dado em Permissões fica como está, ao lado;
//  - o papel sem permissão nenhuma (o vice, o suplente) não dá acesso: só a cadeira;
//  - quem administra os acessos só pelo mandato conta na trava do último administrador.
// O banco é simulado pelo TEXTO da consulta, como em segundaEtapaGeral.test.js.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-acesso-da-geral-0123456789";
process.env.ENTRAR_FALHA_MIN_MS = "0";

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: () => novaRequisicao() }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2027-03-10" }));

const auth = require("../auth");
const senhas = require("../senhaPessoa");
const trava = require("../travaPermissoes");
const { getPool, sql } = require("../db");
const hEntrar = require("../../AuthEntrar/index.js");

let contadorIp = 1;
const novoIp = () => `177.61.${Math.floor(contadorIp / 250)}.${(contadorIp++ % 250) + 1}`;
async function chamar(handler, { acao = "", corpo = {} } = {}) {
  const context = { bindingData: { acao }, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-forwarded-for": `${novoIp()}:5000, 40.70.146.136:6000`, origin: "http://localhost:4280", "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile" } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));

const SENHA = "Vila Nova 2026!";
const SID = "11111111-2222-3333-4444-555555555555";
const chave = [{ chaveId: 1, credencialId: "Y3JlZA", chavePublica: "cGs", contador: 0, transportes: "internal", apelido: "celular", dispositivoInfo: null, criadoEm: null, ultimoUsoEm: null }];
const daGeral = (CargoDaGeral, Permissoes, extra) => ({ MandatoId: 50, CargoDaGeral, Permissoes, Inicio: "2027-01-01", Fim: "2027-12-31", DataAdmissao: "2019-05-03", ...extra });
const TESOUREIRO = daGeral("2º Tesoureiro Geral", "financeiro");
const dirigente = [{ membroId: 20, papelId: 3, escopoTipo: "CONGREGACAO", escopoId: 3, senhaHash: null, departamentoId: null, ativoAte: null,
  papelNome: "Dirigente", papelNivel: "CONGREGACAO", permissoesStr: "pessoas,reunioes", nome: "Ana Souza", ativo: 1 }];
const RX_GERAL = /AS CargoDaGeral/;

function banco({ cargos = [], geral = [], assinados = [] } = {}) {
  quando(RX_GERAL, geral);
  quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, [{ MembroId: 20, Nome: "Ana Souza", DataNascimento: "1990-05-10" }]);
  quando(/FROM SenhasPessoa/, [{ SenhaHash: senhas.hashSenha(SENHA, 20), Provisoria: false, ProvisoriaExpiraEm: null }]);
  quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false }]);
  quando(/FROM Lideranca l\s/, cargos);
  quando(/FROM TermosAssinados/, assinados);
  quando(/FROM Congregacoes WHERE CongregacaoId = @id/, [{ Nome: "Betel" }]);
  quando(/FROM dbo\.ChavesAcesso WHERE MembroId = @m AND Ativa = 1/, chave);
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: SID }]);
}
const ASSINADO = [{ TipoTermo: "CONFIDENCIALIDADE", VersaoTermo: "2026-1" }];
beforeEach(() => { mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes(); });

const entrarComSenha = () => chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });

describe("a entrada pelo cargo da Geral", () => {
  test("sem linha em Permissões: a senha basta (com chave cadastrada e tudo): a sessão com o acesso do papel, na igreja toda, até o fim do mandato", async () => {
    banco({ geral: [TESOUREIRO], assinados: ASSINADO });
    const r = await entrarComSenha();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, tipo: "2º Tesoureiro Geral", nivel: "GLOBAL", geral: true, permissoes: ["financeiro"], escopo: "TODAS", termosPendentes: [] });
    const s = auth.getSessao(r.body.token);
    expect(s.concessoes).toEqual([{ origem: "CARGO", mandatoId: 50, ate: "2027-12-31", permissoes: ["financeiro"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null }]);
    expect(auth.ehSessaoDeLideranca(s)).toBe(true);
    expect(s.fator.via).toBe("SENHA");
  });
  test("o termo de confidencialidade continua: pendente, a sessão nasce com ele por assinar", async () => {
    banco({ geral: [TESOUREIRO] });
    expect((await entrarComSenha()).body.termosPendentes).toEqual(["CONFIDENCIALIDADE"]);
  });
  test("com o cargo de dirigente em Permissões: as duas concessões ficam lado a lado e a sessão é da Geral", async () => {
    banco({ cargos: dirigente, geral: [TESOUREIRO], assinados: ASSINADO });
    const r = await entrarComSenha();
    expect(r.body).toMatchObject({ tipo: "2º Tesoureiro Geral", nivel: "GLOBAL" });
    const s = auth.getSessao(r.body.token);
    expect(s.concessoes.map((c) => c.origem)).toEqual(["PROPRIA", "CARGO"]);
    expect(auth.visaoDaPermissao(s, "pessoas").escopoCongregacoes).toEqual(["Betel"]);
    expect(auth.visaoDaPermissao(s, "financeiro").escopoCongregacoes).toBe("TODAS");
  });
  test.each([["o papel sem permissão (só a cadeira)", daGeral("1º Vice-Presidente", null)], ["menos de 90 dias de membro", { ...TESOUREIRO, DataAdmissao: "2027-02-20" }]])(
    "%s não dá acesso: a sessão de membro", async (_n, linha) => {
      banco({ geral: [linha] });
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(auth.getSessao(r.body.token)).toMatchObject({ via: "MEMBRO", permissoes: [] });
    });
  test("a consulta só traz o mandato que vale hoje: aberto, entre o início e o fim", async () => {
    banco({ geral: [TESOUREIRO] });
    await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    const c = rodou(RX_GERAL)[0];
    expect(c.inputs).toMatchObject({ m: 20, hoje: "2027-03-10" });
    expect(c.sql).toMatch(/em\.EncerradoEm IS NULL AND em\.Inicio <= @hoje AND em\.Fim >= @hoje/);
  });
  test("a sessão velha, com o mandato vencido, não vale mais nada", () => {
    const vencida = { origem: "CARGO", mandatoId: 50, ate: "2027-03-09", permissoes: ["financeiro"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null };
    const s = auth.getSessao(auth.reassinarSessao({ membroId: 20, via: "SENHA", concessoes: [vencida], termosPendentes: [] }));
    expect(auth.visaoDaPermissao(s, "financeiro")).toBeNull();
  });
});

describe("a trava do último administrador", () => {
  const situacao = async ({ lideranca, mandatos }) => {
    mockRegras = [];
    quando(/WITH Administram AS/, [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 0, ...lideranca }]);
    quando(/FROM EstruturaMandatos em/, mandatos.map((MembroId) => ({ MembroId })));
    return trava.situacaoDoCargo(await getPool(), sql, 20, "2027-03-10");
  };
  test("quem administra só pelo mandato é contado, no alvo e nos outros", async () => {
    const sozinho = await situacao({ lideranca: {}, mandatos: [20] });
    expect(sozinho).toEqual({ temCargoVigente: false, alvoAdministra: true, outros: 0 });
    expect(trava.ficariaSemAdministrador(sozinho)).toBe(true);
    expect(trava.ficariaSemAdministrador(await situacao({ lideranca: {}, mandatos: [20, 21] }))).toBe(false);
    expect(trava.ficariaSemAdministrador(await situacao({ lideranca: { AlvoAdministra: 1 }, mandatos: [21] }))).toBe(false);
    expect(await situacao({ lideranca: { AlvoAdministra: 1, Outros: 1 }, mandatos: [] })).toEqual({ temCargoVigente: false, alvoAdministra: true, outros: 1 });
  });
});
