// Quem saiu do rol com a carta de mudança entra por 30 dias SÓ para baixar as cartas (r29/r31 "Minhas cartas"; D3): a entrada por PIN, o pedido do código e
// a entrada pelo código aceitam a ficha DESLIGADA com a carta ainda viva (a saída própria aberta, o conteúdo não apagado, dentro dos 30 dias), e a sessão que
// nasce é restrita (shared/sessaoRestrita.js). A ficha ATIVA continua como antes; a DESLIGADA sem carta viva continua recusada com a mesma resposta.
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
jest.mock("../pinMembro", () => ({ ...jest.requireActual("../pinMembro"), lerPin: jest.fn(), reservarTentativa: jest.fn(async () => ({ bloqueado: false, falhas: 1 })),
  limparTentativas: jest.fn(async () => true) }));
jest.mock("../codigoAcesso", () => ({ ...jest.requireActual("../codigoAcesso"), podeSolicitarCodigo: jest.fn(async () => ({ podeEnviar: true })),
  registrarCodigo: jest.fn(async () => true), confirmarCodigo: jest.fn(async () => ({ valido: true })) }));

const auth = require("../auth");
const pinMembro = require("../pinMembro");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const hEntrar = require("../../MembroEntrar/index.js");
const hPedirCodigo = require("../../SolicitarCodigoAcessoMembro/index.js");
const hCodigo = require("../../ConfirmarCodigoAcessoMembro/index.js");

const ID = 2317, PIN = "4826";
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

beforeEach(() => {
  mockRegras = [];
  jest.clearAllMocks();
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: "11111111-2222-3333-4444-555555555555" }]);
  pinMembro.lerPin.mockResolvedValue({ pinHash: pinMembro.hashPin(PIN, ID), provisorio: false });
});

describe("quem saiu com a carta viva", () => {
  beforeEach(() => quando(CARTA_VIVA, [{ MembroId: ID, Nome: "Carlos Moreira", Email: "carlos.moreira@exemplo.org" }]));
  test("entra pelo PIN, e a sessão é restrita às cartas", async () => {
    const r = await chamar(hEntrar, { matricula: ID, pin: PIN });
    expect(r.body).toMatchObject({ sucesso: true, restrita: "CARTAS" });
    expect(auth.getSessao(r.body.token)).toMatchObject({ membroId: ID, restrita: "CARTAS", permissoes: [] });
  });
  test("o PIN errado continua a mesma falha", async () => {
    const r = await chamar(hEntrar, { matricula: ID, pin: "1111" });
    expect(r.body).toEqual({ sucesso: false, mensagem: pinMembro.MENSAGEM_GENERICA });
  });
  test("pede o código (vai ao e-mail da ficha) e entra por ele, restrita, sem precisar criar PIN", async () => {
    await chamar(hPedirCodigo, { matricula: ID });
    expect(enviarEmailNotificacao).toHaveBeenCalledTimes(1);
    pinMembro.lerPin.mockResolvedValue(null);
    const r = await chamar(hCodigo, { matricula: ID, codigo: "123456" });
    expect(r.body).toMatchObject({ sucesso: true, restrita: "CARTAS", precisaCriarPin: false });
    expect(auth.getSessao(r.body.token)).toMatchObject({ restrita: "CARTAS" });
  });
});

describe("a ficha ativa e a desligada sem carta viva: como antes", () => {
  test("a ativa entra sem restrição", async () => {
    quando(ATIVA, [{ MembroId: ID, Nome: "Carlos Moreira", Email: "carlos.moreira@exemplo.org" }]);
    const r = await chamar(hEntrar, { matricula: ID, pin: PIN });
    expect(r.body.sucesso).toBe(true);
    expect(r.body.restrita).toBeUndefined();
    expect(auth.getSessao(r.body.token).restrita).toBeUndefined();
  });
  test("a desligada sem carta viva (ou que não existe): a mesma falha, sem código mandado", async () => {
    const r = await chamar(hEntrar, { matricula: ID, pin: PIN });
    expect(r.body).toEqual({ sucesso: false, mensagem: pinMembro.MENSAGEM_GENERICA });
    await chamar(hPedirCodigo, { matricula: ID });
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
    const c = await chamar(hCodigo, { matricula: ID, codigo: "123456" });
    expect(c.body.sucesso).toBe(false);
  });
  test("a consulta da carta viva confere a saída própria aberta, o conteúdo não apagado e os 30 dias", () => {
    const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "saidaRolDb.js"), "utf8");
    const trecho = fonte.slice(fonte.indexOf("async function lerQuemSaiuComCartaViva"));
    expect(trecho).toMatch(/s\.VoltouEm IS NULL/);
    expect(trecho).toMatch(/s\.ConteudoApagadoEm IS NULL/);
    expect(trecho).toMatch(/s\.DiaSaida >= DATEADD\(DAY, -30, @hoje\)/);
  });
});
