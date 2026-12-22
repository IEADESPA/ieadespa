// FASE 10, módulo 3 (Estrutura), F5 — O ACESSO PELO CARGO NA ENTRADA (auth/entrar e auth/renovar, o login novo): o cargo da Estrutura que vale hoje (o
// termo aceito e os 90 dias) entra na sessão como uma concessão por mandato (origem CARGO).
//  - quem tem linha de Lideranca ganha as concessões do cargo junto com a do papel; quem não tem e tem cargo que vale entra como liderança só com elas;
//  - sem cargo que vale, a sessão de membro, como sempre;
//  - uma concessão não alarga a outra (o financeiro do tesoureiro de Vila Nova não vale na área do secretário da área);
//  - quem entra só pelo cargo não assina de novo o termo de confidencialidade antigo (a parte 2 do termo de posse é o mesmo compromisso) e não recebe por
//    delegação o que pede a chave do aparelho (o Conselho Fiscal): falha fechada.
// O banco é simulado pelo TEXTO da consulta, como em authEntrar.test.js.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-acesso-pelo-cargo-0123456789";
process.env.ENTRAR_FALHA_MIN_MS = "0";   // a espera da recusa (#213) tem o teste dela: entradaTempo.test.js

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [0] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() { } async commit() { } async rollback() { } }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({}, { get: (_alvo, nome) => (nome === "Transaction" ? Transaction : nome === "Request" ? Request : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2027-03-10" }));

const crypto = require("crypto");
const auth = require("../auth");
const senhas = require("../senhaPessoa");
const hEntrar = require("../../AuthEntrar/index.js");
const hRenovar = require("../../AuthRenovar/index.js");

let contadorIp = 1;
const novoIp = () => `177.31.${Math.floor(contadorIp / 250)}.${(contadorIp++ % 250) + 1}`;
async function chamar(handler, { corpo = {}, cookie, origem = "http://localhost:4280" } = {}) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-forwarded-for": `${novoIp()}:5000, 40.70.146.136:6000`, origin: origem,
    "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile", ...(cookie ? { cookie } : {}) } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));

const SENHA = "Vila Nova 2026!";
const SID = "11111111-2222-3333-4444-555555555555";
const livre = { EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false };
const membroAtivo = [{ MembroId: 20, Nome: "Ana Souza", DataNascimento: "1990-05-10" }];
const senhaPropria = [{ SenhaHash: senhas.hashSenha(SENHA, 20), Provisoria: false, ProvisoriaExpiraEm: null }];
const daLideranca = (extra = {}) => [{ membroId: 20, papelId: 3, escopoTipo: "CONGREGACAO", escopoId: 3, senhaHash: null, departamentoId: null, ativoAte: null,
  papelNome: "Dirigente", papelNivel: "CONGREGACAO", permissoesStr: "pessoas,reunioes", nome: "Ana Souza", ativo: 1, ...extra }];
// uma linha da consulta do cargo (um mandato × um módulo do perfil)
const mandato = (x = {}) => ({ MandatoId: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7, Inicio: "2027-01-01", Fim: "2027-12-31", EncerradoEm: null, Posicao: 2,
  Cargo: "Tesoureiro", Posicoes: 2, Nivel: "CONGREGACAO", Ordem: 40, DataAdmissao: "2019-05-03", Lugar: "Vila Nova", AceitoEm: "2027-01-05T18:20:00",
  Modulo: "financeiro", ...x });
const secretarioDaArea = [mandato({ MandatoId: 2, EscopoTipo: "AREA", EscopoId: 2, Posicao: 1, Cargo: "Secretário da área", Posicoes: 1, Nivel: "AREA", Ordem: 20,
  Lugar: "Área 2", Modulo: "membros" }), mandato({ MandatoId: 2, EscopoTipo: "AREA", EscopoId: 2, Posicao: 1, Cargo: "Secretário da área", Posicoes: 1, Nivel: "AREA",
  Ordem: 20, Lugar: "Área 2", Modulo: "estrutura" })];

function basico({ cargos = [], mandatos = [], delegacoes = [] } = {}) {
  quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo);
  quando(/FROM SenhasPessoa/, senhaPropria);
  quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
  quando(/FROM Lideranca l\s/, cargos);
  quando(/FROM EstruturaMandatos em/, mandatos);
  quando(/FROM DelegacoesAcesso d/, delegacoes);
  quando(/FROM Congregacoes WHERE CongregacaoId = @id/, (p) => [{ Nome: { 3: "Betel", 7: "Vila Nova" }[p.id] }]);
  quando(/FROM Congregacoes WHERE AreaId = @id/, [{ Nome: "Monte Sião" }, { Nome: "Jardim Ipê" }]);
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: SID }]);
}

beforeEach(() => { mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes(); });

describe("auth/entrar com o cargo da Estrutura", () => {
  test("sem linha de Lideranca e com o cargo que vale: a sessão da liderança (via SENHA) só com a concessão do cargo", async () => {
    basico({ mandatos: [mandato()] });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, nome: "Ana Souza", tipo: "2º tesoureiro · Vila Nova", nivel: "CONGREGACAO", permissoes: ["financeiro"],
      escopo: ["Vila Nova"], geral: false, termosPendentes: [] });
    const s = auth.getSessao(r.body.token);
    expect(s.via).toBe("SENHA");
    expect(auth.ehSessaoDeLideranca(s)).toBe(true);
    expect(s.fator.via).toBe("SENHA");
    expect(s.concessoes).toEqual([{ origem: "CARGO", mandatoId: 1, ate: "2027-12-31", permissoes: ["financeiro"], nivel: "CONGREGACAO",
      escopoCongregacoes: ["Vila Nova"], escopoExtensaoNome: null, departamentoId: null }]);
    expect(auth.visaoDaPermissao(s, "pessoas")).toBeNull();
    // a consulta do cargo leva a matrícula e o dia de Brasília
    expect(rodou(/FROM EstruturaMandatos em/)[0].inputs).toMatchObject({ m: 20, hoje: "2027-03-10" });
  });

  test("dois cargos: uma concessão cada, sem uma alargar a outra", async () => {
    basico({ mandatos: [mandato(), ...secretarioDaArea] });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ tipo: "Secretário da área · Área 2", nivel: "AREA" });
    const s = auth.getSessao(r.body.token);
    expect(s.concessoes.map((c) => c.mandatoId)).toEqual([1, 2]);
    expect(auth.visaoDaPermissao(s, "financeiro").escopoCongregacoes).toEqual(["Vila Nova"]);
    expect(auth.visaoDaPermissao(s, "pessoas").escopoCongregacoes).toEqual(["Monte Sião", "Jardim Ipê"]);
    expect(auth.estaNoEscopo(auth.visaoDaPermissao(s, "pessoas"), "Vila Nova")).toBe(false);
  });

  test("com linha de Lideranca: a concessão do papel e a do cargo, juntas e separadas", async () => {
    basico({ cargos: daLideranca(), mandatos: [mandato()] });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, tipo: "Dirigente", nivel: "CONGREGACAO" });
    const s = auth.getSessao(r.body.token);
    expect(s.concessoes.map((c) => c.origem)).toEqual(["PROPRIA", "CARGO"]);
    expect(auth.visaoDaPermissao(s, "pessoas").escopoCongregacoes).toEqual(["Betel"]);
    expect(auth.visaoDaPermissao(s, "financeiro").escopoCongregacoes).toEqual(["Vila Nova"]);
    expect(auth.nivelDoCargoProprio(s)).toBe("CONGREGACAO");
  });

  // #207 (18/12/2026): o cargo que acabou na Lideranca fica de fora; não derruba a entrada pelo cargo da Estrutura que vale. Só a medida cautelar barra.
  test("a Lideranca que acabou (sem medida) e o cargo da Estrutura que vale: entra pelo cargo da Estrutura, só com a concessão dele", async () => {
    basico({ cargos: daLideranca({ ativoAte: "2026-12-31" }), mandatos: [mandato()] });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, tipo: "2º tesoureiro · Vila Nova", nivel: "CONGREGACAO", permissoes: ["financeiro"] });
    const s = auth.getSessao(r.body.token);
    expect(s.concessoes.map((c) => c.origem)).toEqual(["CARGO"]);
    expect(auth.visaoDaPermissao(s, "pessoas")).toBeNull();
  });

  test("a Lideranca encerrada pela medida cautelar (o acesso suspenso): não entra, nem pelo cargo da Estrutura, como hoje", async () => {
    basico({ cargos: daLideranca({ ativoAte: "2026-12-31" }), mandatos: [mandato()] });
    quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1/, [{ Tem: 1 }]);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toEqual({ sucesso: false, mensagem: "Acesso suspenso — procure a Secretaria Geral." });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  test("o cargo que não vale (termo sem aceite): a sessão de membro, como sempre", async () => {
    basico({ mandatos: [mandato({ AceitoEm: null })] });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    const s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ via: "MEMBRO", permissoes: [], nivel: null });
    expect(auth.ehSessaoDeLideranca(s)).toBe(false);
  });

  test("a permissão com a recertificação vencida não entra pela concessão do cargo", async () => {
    basico({ mandatos: [mandato(), ...secretarioDaArea] });
    quando(/FROM RecertificacoesAcesso r\s+WHERE r\.MembroId = @membro/, [{ Permissao: "financeiro" }]);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    const s = auth.getSessao(r.body.token);
    expect(auth.visaoDaPermissao(s, "financeiro")).toBeNull();
    expect(auth.visaoDaPermissao(s, "pessoas")).not.toBeNull();
  });

  test("quem entra só pelo cargo não recebe por delegação o que pede a chave do aparelho (falha fechada); o resto da delegação vale", async () => {
    basico({ mandatos: [mandato()], delegacoes: [{ DelegacaoId: 5, LiderancaId: 1, DataFim: null, DataFimTexto: "2027-06-30", deleganteNome: "Paulo Mendes",
      EscopoTipo: "CONGREGACAO", EscopoId: 7, DepartamentoId: null, LiderancaAtivoAteTexto: null, papelNome: "Conselheiro fiscal", papelNivel: "CONGREGACAO",
      permissoesStr: "conselho_fiscal,reunioes", ExpiradasDoTitular: null }] });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    const s = auth.getSessao(r.body.token);
    expect(s.concessoes.some((c) => (c.permissoes || []).includes("conselho_fiscal"))).toBe(false);
    expect(auth.visaoDaPermissao(s, "conselho_fiscal")).toBeNull();
    expect(auth.visaoDaPermissao(s, "reunioes").escopoCongregacoes).toEqual(["Vila Nova"]);
    expect(r.body.delegacoesAtivas).toHaveLength(1);
  });
});

describe("auth/renovar (o aparelho lembrado) com o cargo da Estrutura", () => {
  const seg = "A".repeat(43);
  const cookie = `ieadespa_aparelho=${SID}.${seg}`;
  const sha = (s) => crypto.createHash("sha256").update(s).digest();
  const linhaSessao = [{ MembroId: 20, Encerrada: false, AparelhoHash: sha(seg), AparelhoAnteriorHash: null, AparelhoAnteriorAte: null,
    LembrarAte: new Date(Date.now() + 86400000) }];
  test("a MESMA sessão, relida: o cargo que passou a valer entra; o que deixou de valer sai", async () => {
    basico({ mandatos: [mandato()] });
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao);
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    let r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(200);
    let s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: 20, sid: SID, via: "SENHA", tipo: "2º tesoureiro · Vila Nova" });
    expect(s.fator.via).toBe("NENHUM");
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);

    mockRegras = []; mockConsultas = [];
    basico({ mandatos: [] });
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao);
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    r = await chamar(hRenovar, { cookie });
    s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: 20, sid: SID, via: "MEMBRO", permissoes: [] });
  });
});
