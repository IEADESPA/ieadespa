// Quem saiu do rol com a carta de mudança entra por 30 dias SÓ para baixar as cartas (r29/r31 "Minhas cartas"; D3): a entrada aceita a ficha DESLIGADA com a
// carta ainda viva (a saída própria aberta, o conteúdo não apagado, dentro dos 30 dias), e a sessão que nasce é restrita (shared/sessaoRestrita.js). A ficha
// ATIVA continua como antes; a DESLIGADA sem carta viva continua recusada com a mesma resposta.
// Com o login novo (#120, 03/12/2026) a entrada é uma só: a matrícula e a senha (auth/entrar); o PIN antigo e o código do "esqueci" só abrem "crie a sua
// senha" (auth/criar-senha), e só então a sessão nasce, restrita às cartas, sem cargo e sem lembrar o aparelho (a integração da saída do rol com o login).
let mockRegras = [];
jest.mock("../db", () => {
  const novo = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: novo }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../codigoAcesso", () => ({ ...jest.requireActual("../codigoAcesso"), podeSolicitarCodigo: jest.fn(async () => ({ podeEnviar: true })),
  registrarCodigo: jest.fn(async () => true), confirmarCodigo: jest.fn(async () => ({ valido: true })) }));
jest.mock("../senhaPessoa", () => ({ ...jest.requireActual("../senhaPessoa"), conferir: jest.fn(), lerSenha: jest.fn(async () => null),
  gravarSenha: jest.fn(async () => true), temCargo: jest.fn(async () => false) }));

process.env.PEDIR_CODIGO_MS = "0";      // a espera uniforme do código e da recusa tem o teste dela (codigoPorEmail e entradaTempo)
process.env.ENTRAR_FALHA_MIN_MS = "0";
const auth = require("../auth");
const senhas = require("../senhaPessoa");
const entrada = require("../entradaPessoa");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const hEntrar = require("../../AuthEntrar/index.js");
const hCriar = require("../../AuthCriarSenha/index.js");
const hPedirCodigo = require("../../SolicitarCodigoAcessoMembro/index.js");
const hCodigo = require("../../ConfirmarCodigoAcessoMembro/index.js");

const ID = 2317, SENHA = "Ipê amarelo na praça";
let ip = 0;
async function chamar(handler, corpo) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  ip++;
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-forwarded-for": `203.0.113.${ip % 250}` } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const ATIVA = /FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/;
const CARTA_VIVA = /FROM MembroReferencia m WHERE m\.MembroId = @id AND m\.Status = N'DESLIGADO'[\s\S]*SaidasDoRol/;
const CARGOS = /FROM Lideranca/;

beforeEach(() => {
  mockRegras = [];
  jest.clearAllMocks();
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: "11111111-2222-3333-4444-555555555555" }]);
  senhas.conferir.mockResolvedValue({ ok: true });
});

describe("quem saiu com a carta viva", () => {
  let cargoConsultado;
  beforeEach(() => {
    cargoConsultado = false;
    quando(CARTA_VIVA, [{ MembroId: ID, Nome: "Carlos Moreira", Email: "carlos.moreira@exemplo.org", DataNascimento: "1984-03-12" }]);
    quando(CARGOS, () => { cargoConsultado = true; return [{ papelId: 9, papelNivel: "CONGREGACAO", escopoTipo: "CONGREGACAO", escopoId: 1 }]; });
  });
  test("entra com a senha, e a sessão é restrita às cartas: sem cargo e sem lembrar o aparelho", async () => {
    const r = await chamar(hEntrar, { matricula: ID, senha: SENHA, lembrar: true });
    expect(r.body).toMatchObject({ sucesso: true, restrita: "CARTAS", matricula: ID });
    expect(auth.getSessao(r.body.token)).toMatchObject({ membroId: ID, restrita: "CARTAS", permissoes: [], nivel: null });
    expect((r.headers || {})["Set-Cookie"]).toBeUndefined();
    expect(cargoConsultado).toBe(false);
  });
  test("a senha errada continua a mesma falha de quem não existe", async () => {
    senhas.conferir.mockResolvedValue({ ok: false });
    const errada = await chamar(hEntrar, { matricula: ID, senha: "nao-e-esta-senha" });
    mockRegras = [];
    const naoExiste = await chamar(hEntrar, { matricula: ID, senha: "nao-e-esta-senha" });
    expect(errada.body).toEqual(naoExiste.body);
    expect(errada.body.sucesso).toBe(false);
  });
  test("o PIN antigo abre \"crie a sua senha\"; criada, a sessão nasce restrita", async () => {
    senhas.conferir.mockResolvedValue({ ok: true, criarSenha: "PIN" });
    const p = await chamar(hEntrar, { matricula: ID, senha: "4826" });
    expect(p.body).toMatchObject({ sucesso: true, criarSenha: "PIN" });
    expect(p.body.token).toBeUndefined();
    const c = await chamar(hCriar, { bilhete: p.body.bilhete, senha: SENHA, lembrar: true });
    expect(c.body).toMatchObject({ sucesso: true, restrita: "CARTAS" });
    expect(auth.getSessao(c.body.token)).toMatchObject({ restrita: "CARTAS", permissoes: [] });
    expect((c.headers || {})["Set-Cookie"]).toBeUndefined();
  });
  test("pede o código (vai ao e-mail da ficha); o código só abre \"crie a sua senha\", e a sessão nasce restrita", async () => {
    await chamar(hPedirCodigo, { matricula: ID });
    expect(enviarEmailNotificacao).toHaveBeenCalledTimes(1);
    const k = await chamar(hCodigo, { matricula: ID, codigo: "123456" });
    expect(k.body).toMatchObject({ sucesso: true, criarSenha: "ESQUECI" });
    expect(k.body.token).toBeUndefined();
    const c = await chamar(hCriar, { bilhete: k.body.bilhete, senha: SENHA });
    expect(c.body).toMatchObject({ sucesso: true, restrita: "CARTAS" });
    expect(auth.getSessao(c.body.token)).toMatchObject({ restrita: "CARTAS" });
  });
  test("a data de nascimento dela também vale na regra da senha nova", async () => {
    const k = await chamar(hCodigo, { matricula: ID, codigo: "123456" });
    const c = await chamar(hCriar, { bilhete: k.body.bilhete, senha: "carlos12031984" });
    expect(c.status).toBe(400);
    expect(senhas.gravarSenha).not.toHaveBeenCalled();
  });
});

describe("a ficha ativa e a desligada sem carta viva: como antes", () => {
  test("a ativa entra sem restrição", async () => {
    quando(ATIVA, [{ MembroId: ID, Nome: "Carlos Moreira", Email: "carlos.moreira@exemplo.org" }]);
    const r = await chamar(hEntrar, { matricula: ID, senha: SENHA });
    expect(r.body.sucesso).toBe(true);
    expect(r.body.restrita).toBeUndefined();
    expect(auth.getSessao(r.body.token).restrita).toBeUndefined();
  });
  test("a desligada sem carta viva (ou que não existe): a mesma falha, sem código mandado; o bilhete de antes não serve", async () => {
    const r = await chamar(hEntrar, { matricula: ID, senha: SENHA });
    expect(r.body.sucesso).toBe(false);
    expect(senhas.conferir).not.toHaveBeenCalled();
    await chamar(hPedirCodigo, { matricula: ID });
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
    const c = await chamar(hCodigo, { matricula: ID, codigo: "123456" });
    expect(c.body.sucesso).toBe(false);
    const bilhete = entrada.bilheteDeCriarSenha(ID, null, "ESQUECI");
    const criar = await chamar(hCriar, { bilhete, senha: SENHA });
    expect(criar.status).toBe(401);
    expect(senhas.gravarSenha).not.toHaveBeenCalled();
  });
  test("a consulta da carta viva confere a saída própria aberta, o conteúdo não apagado e os 30 dias", () => {
    const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "saidaRolDb.js"), "utf8");
    const trecho = fonte.slice(fonte.indexOf("async function lerQuemSaiuComCartaViva"));
    expect(trecho).toMatch(/s\.VoltouEm IS NULL/);
    expect(trecho).toMatch(/s\.ConteudoApagadoEm IS NULL/);
    expect(trecho).toMatch(/s\.DiaSaida >= DATEADD\(DAY, -30, @hoje\)/);
    expect(trecho.slice(0, 600)).toMatch(/m\.DataNascimento/);
  });
});
