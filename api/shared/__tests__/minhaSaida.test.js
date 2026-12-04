// A rota da saída do próprio membro (MinhaSaida, FASE 10, Membros, missão B, fatia 1; rodadas 29 e 31). A transação é provada no e2e-106; aqui, a porta:
// a sessão e o titular, a prévia com o jeito de confirmar (PIN ou código no e-mail, D8), o PIN conferido ANTES de sair (com a tentativa contada), o código,
// as recusas sem sessão nova, e o que vem depois do commit: a sessão nova só das cartas, o e-mail com os protocolos e o aviso à Geral do último que
// administra os acessos. E a porta antiga (SolicitarCarta) recusando a MUDANCA: a carta de mudança só sai pela porta nova.
let mockRegras = [];
jest.mock("../db", () => {
  const novoRequest = () => {
    const inputs = {};
    const r = {
      input: (n, _t, v) => { inputs[n] = v; return r; },
      query: async (texto) => {
        for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
        return { recordset: [], rowsAffected: [0] };
      }
    };
    return r;
  };
  return { getPool: async () => ({ request: novoRequest }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../saidaRol", () => ({ ...jest.requireActual("../saidaRol"), lerPrevia: jest.fn(), sairDoRol: jest.fn() }));
jest.mock("../pinMembro", () => ({ ...jest.requireActual("../pinMembro"), lerPin: jest.fn(), reservarTentativa: jest.fn(), limparTentativas: jest.fn(async () => true) }));
jest.mock("../codigoAcesso", () => ({ ...jest.requireActual("../codigoAcesso"), podeSolicitarCodigo: jest.fn(async () => ({ podeEnviar: true })),
  registrarCodigo: jest.fn(async () => true), confirmarCodigo: jest.fn() }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../travaPermissoes", () => ({ ...jest.requireActual("../travaPermissoes"), avisarGeralSaidaDoUltimoPelaCarta: jest.fn(async () => ({ avisados: 2 })) }));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const saidaRol = require("../saidaRol");
const pinMembro = require("../pinMembro");
const codigoAcesso = require("../codigoAcesso");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const travaPermissoes = require("../travaPermissoes");
const hSaida = require("../../MinhaSaida/index.js");
const hCarta = require("../../SolicitarCarta/index.js");

const CARLOS = 2317;
const sessao = (membroId = CARLOS, extra = {}) => auth.reassinarSessao({ membroId, via: "PIN", permissoes: [], escopoCongregacoes: [], termosPendentes: [], ...extra });
async function chamar(handler, { metodo = "POST", acao, query = {}, corpo, token = sessao() } = {}) {
  const context = { bindingData: acao ? { acao } : {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const PIN_CERTO = "4826";
const SAIDAS = [
  { saidaId: 1, membroId: CARLOS, nome: "Carlos Moreira", papel: "a sua", situacao: "membro em comunhão", protocolo: "CARTA-2026-0318", codigo: "K7P-4M2" },
  { saidaId: 2, membroId: 2318, nome: "Lucas Moreira", papel: "o filho", situacao: "congregado", protocolo: "CARTA-2026-0319", codigo: "Q3R-8T5" }
];
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);

beforeEach(() => {
  mockRegras = [];
  jest.clearAllMocks();
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: "11111111-2222-3333-4444-555555555555" }]);
  quando(/SELECT Nome, Email FROM MembroReferencia/, [{ Nome: "Carlos Moreira", Email: "carlos.moreira@exemplo.org" }]);
  pinMembro.lerPin.mockResolvedValue({ pinHash: pinMembro.hashPin(PIN_CERTO, CARLOS), provisorio: false });
  pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: false, falhas: 1 });
  saidaRol.lerPrevia.mockResolvedValue({ ok: true, pessoa: { membroId: CARLOS, nome: "Carlos Moreira" }, filhos: [], conjuge: null, emailMascarado: "c••••••@exemplo.org",
    dia: "2026-12-02", ultimoDia: "2027-01-01" });
  saidaRol.sairDoRol.mockResolvedValue({ ok: true, saidas: SAIDAS, ultimoAdministrador: false, titular: { nome: "Carlos Moreira", email: "carlos.moreira@exemplo.org" } });
});

describe("a prévia (GET)", () => {
  test("sem sessão: 401; a matrícula de outra pessoa: 403; malformada: 400 — sem ler nada", async () => {
    expect((await chamar(hSaida, { metodo: "GET", query: { matricula: CARLOS }, token: null })).status).toBe(401);
    expect((await chamar(hSaida, { metodo: "GET", query: { matricula: 999 } })).status).toBe(403);
    expect((await chamar(hSaida, { metodo: "GET", query: { matricula: "0x10" } })).status).toBe(400);
    expect(saidaRol.lerPrevia).not.toHaveBeenCalled();
  });
  test("a própria: a prévia, e o jeito de confirmar (PIN, ou o código no e-mail para quem não tem PIN)", async () => {
    const r = await chamar(hSaida, { metodo: "GET", query: { matricula: CARLOS } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, pessoa: { nome: "Carlos Moreira" }, confirmarCom: "PIN" });
    expect(saidaRol.lerPrevia).toHaveBeenCalledWith(expect.anything(), CARLOS, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    pinMembro.lerPin.mockResolvedValue(null);
    expect((await chamar(hSaida, { metodo: "GET", query: { matricula: CARLOS } })).body.confirmarCom).toBe("CODIGO");
    pinMembro.lerPin.mockResolvedValue({ pinHash: "x:y", provisorio: true });
    expect((await chamar(hSaida, { metodo: "GET", query: { matricula: CARLOS } })).body.confirmarCom).toBe("CODIGO");
  });
  test("quem já saiu: a recusa da prévia, sem o resto", async () => {
    saidaRol.lerPrevia.mockResolvedValue({ ok: false, motivo: "JA_SAIU", mensagem: saidaRol.MENSAGENS.JA_SAIU });
    const r = await chamar(hSaida, { metodo: "GET", query: { matricula: CARLOS } });
    expect(r.body).toEqual({ sucesso: false, motivo: "JA_SAIU", mensagem: saidaRol.MENSAGENS.JA_SAIU });
  });
  // (desde o login novo, #120, a sessão do PIN provisório de antes não vale como sessão nenhuma: 401, como sem sessão — auth.exigirTitular)
  test("a sessão do PIN provisório (que a secretaria conhece) não abre a prévia", async () => {
    const r = await chamar(hSaida, { metodo: "GET", query: { matricula: CARLOS }, token: sessao(CARLOS, { pinProvisorio: true }) });
    expect(r.status).toBe(401);
    expect(saidaRol.lerPrevia).not.toHaveBeenCalled();
  });
});

describe("sair (POST sair): o PIN ou o código conferidos antes", () => {
  const corpo = (extra = {}) => ({ matricula: CARLOS, destino: "Marabá - PA", filhos: [2318], ...extra });
  test("sem PIN e sem código, ou com os dois: 400, sem sair", async () => {
    expect((await chamar(hSaida, { acao: "sair", corpo: corpo() })).status).toBe(400);
    expect((await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO, codigo: "123456" }) })).status).toBe(400);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("o PIN errado: a recusa, a tentativa contada, sem sair e sem sessão nova", async () => {
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: "1111" }) });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(false);
    expect(r.body.token).toBeUndefined();
    expect(pinMembro.reservarTentativa).toHaveBeenCalledWith(expect.anything(), CARLOS, "PIN");
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("o PIN bloqueado por tentativas: a recusa mesmo com o PIN certo", async () => {
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: true, falhas: 5 });
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(r.body.sucesso).toBe(false);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("o PIN em formato errado: 400", async () => {
    for (const pin of ["12", "abcd", "12345", 1234, ["1234"]]) {
      expect((await chamar(hSaida, { acao: "sair", corpo: corpo({ pin }) })).status).toBe(400);
    }
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("o PIN certo: sai, com os filhos, o destino, o dia de Brasília e a entrada da sessão", async () => {
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(r.status).toBe(200);
    expect(saidaRol.sairDoRol).toHaveBeenCalledWith(expect.anything(), { membroId: CARLOS, filhos: [2318], destino: "Marabá - PA",
      dia: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), via: "PIN" });
    expect(pinMembro.limparTentativas).toHaveBeenCalledWith(expect.anything(), CARLOS, "PIN");
    expect(r.body).toMatchObject({ sucesso: true, emailMascarado: "c••••••@exemplo.org" });
    expect(r.body.saidas.map((s) => s.protocolo)).toEqual(["CARTA-2026-0318", "CARTA-2026-0319"]);
    expect(r.body.saidas[0].codigo).toBeUndefined();   // o código curto vai no PDF e no e-mail, não na lista
  });
  test("depois da saída: a sessão nova só das cartas (restrita), com a mesma pessoa", async () => {
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    const s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: CARLOS, restrita: "CARTAS", permissoes: [], nivel: null });
  });
  test("depois da saída: o e-mail com os protocolos e os códigos de cada carta, e o prazo", async () => {
    await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(enviarEmailNotificacao).toHaveBeenCalledTimes(1);
    const e = enviarEmailNotificacao.mock.calls[0][0];
    expect(e.email).toBe("carlos.moreira@exemplo.org");
    expect(e.mensagem).toMatch(/CARTA-2026-0318/);
    expect(e.mensagem).toMatch(/K7P-4M2/);
    expect(e.mensagem).toMatch(/CARTA-2026-0319/);
    expect(e.mensagem).toMatch(/Minhas cartas/);
  });
  test("o e-mail que falha não desfaz a saída", async () => {
    enviarEmailNotificacao.mockRejectedValueOnce(new Error("serviço fora"));
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(r.body.sucesso).toBe(true);
    expect(r.body.emailEnviado).toBe(false);
  });
  test("se o e-mail saiu fica marcado nas saídas do pedido (as \"Minhas cartas\" dizem para onde foi), e a marca que falha não derruba a resposta", async () => {
    const marcas = [];
    quando(/UPDATE SaidasDoRol SET AvisoPorEmail/, (inputs) => { marcas.push({ ...inputs }); return []; });
    await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(marcas).toEqual([{ saidaId: 1, enviado: true }]);
    enviarEmailNotificacao.mockResolvedValueOnce(false);
    await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(marcas[1]).toEqual({ saidaId: 1, enviado: false });
    mockRegras.unshift([/UPDATE SaidasDoRol SET AvisoPorEmail/, () => { throw new Error("banco fora"); }]);
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(r.body.sucesso).toBe(true);
  });
  test("o último que administra os acessos: sai, e a Geral é avisada depois do commit", async () => {
    saidaRol.sairDoRol.mockResolvedValue({ ok: true, saidas: SAIDAS, ultimoAdministrador: true, titular: { nome: "Carlos Moreira", email: null } });
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(r.body.sucesso).toBe(true);
    expect(travaPermissoes.avisarGeralSaidaDoUltimoPelaCarta).toHaveBeenCalledWith(expect.anything(), { saidaId: 1, protocolo: "CARTA-2026-0318", membroId: CARLOS });
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();   // sem e-mail na ficha
  });
  test("a recusa da saída (o filho de fora, o destino, já saiu): a mensagem, sem sessão nova nem e-mail", async () => {
    saidaRol.sairDoRol.mockResolvedValue({ ok: false, motivo: "FILHO", mensagem: saidaRol.MENSAGENS.FILHO });
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ pin: PIN_CERTO }) });
    expect(r.body).toEqual({ sucesso: false, motivo: "FILHO", mensagem: saidaRol.MENSAGENS.FILHO });
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
  });
  test("o código do e-mail (quem não tem PIN): conferido, depois sai; o código errado não sai", async () => {
    codigoAcesso.confirmarCodigo.mockResolvedValueOnce({ valido: false, mensagem: codigoAcesso.MENSAGEM_FALHA });
    const errado = await chamar(hSaida, { acao: "sair", corpo: corpo({ codigo: "000000" }) });
    expect(errado.body).toMatchObject({ sucesso: false, mensagem: codigoAcesso.MENSAGEM_FALHA });
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
    codigoAcesso.confirmarCodigo.mockResolvedValueOnce({ valido: true });
    const certo = await chamar(hSaida, { acao: "sair", corpo: corpo({ codigo: " 482913 " }) });
    expect(codigoAcesso.confirmarCodigo).toHaveBeenLastCalledWith(expect.anything(), CARLOS, "482913");
    expect(certo.body.sucesso).toBe(true);
  });
  test("a matrícula de outra pessoa no corpo: 403, sem conferir PIN nem sair", async () => {
    const r = await chamar(hSaida, { acao: "sair", corpo: corpo({ matricula: 999, pin: PIN_CERTO }) });
    expect(r.status).toBe(403);
    expect(pinMembro.reservarTentativa).not.toHaveBeenCalled();
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
});

describe("o código para confirmar (POST codigo, D8)", () => {
  test("com e-mail na ficha: manda o código e diz para onde, mascarado", async () => {
    const r = await chamar(hSaida, { acao: "codigo", corpo: { matricula: CARLOS } });
    expect(r.body).toMatchObject({ sucesso: true });
    expect(r.body.mensagem).toMatch(/c••••••@exemplo\.org/);
    expect(codigoAcesso.registrarCodigo).toHaveBeenCalledWith(expect.anything(), CARLOS, expect.stringMatching(/^\d{6}$/));
    expect(enviarEmailNotificacao.mock.calls[0][0]).toMatchObject({ email: "carlos.moreira@exemplo.org" });
    expect(enviarEmailNotificacao.mock.calls[0][0].mensagem).toMatch(/saída/);
  });
  test("sem e-mail: a recusa que manda procurar a secretaria, sem código", async () => {
    mockRegras = mockRegras.filter(([p]) => !p.test("SELECT Nome, Email FROM MembroReferencia"));
    quando(/SELECT Nome, Email FROM MembroReferencia/, [{ Nome: "Carlos Moreira", Email: null }]);
    const r = await chamar(hSaida, { acao: "codigo", corpo: { matricula: CARLOS } });
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/secretaria/);
    expect(codigoAcesso.registrarCodigo).not.toHaveBeenCalled();
  });
});

describe("o lixo nunca é 500", () => {
  test("corpo estranho, ação desconhecida, método errado", async () => {
    for (const c of [undefined, null, "texto", [1], { matricula: [CARLOS] }, { matricula: CARLOS, pin: { a: 1 } }, { matricula: CARLOS, filhos: "x", pin: PIN_CERTO }]) {
      const r = await chamar(hSaida, { acao: "sair", corpo: c });
      expect([200, 400, 403]).toContain(r.status);
    }
    expect((await chamar(hSaida, { acao: "apagar", corpo: { matricula: CARLOS } })).status).toBe(404);
    expect((await chamar(hSaida, { metodo: "DELETE", corpo: { matricula: CARLOS } })).status).toBe(405);
  });
});

describe("a porta antiga (SolicitarCarta) não faz mais a carta de mudança", () => {
  test("pedir ou confirmar a MUDANCA: a recusa que aponta a porta nova, sem gravar", async () => {
    let gravou = false;
    quando(/INSERT INTO CartasTransito|UPDATE CartasTransito/, () => { gravou = true; return []; });
    for (const corpo of [{ matricula: CARLOS, tipo: "MUDANCA" }, { matricula: CARLOS, tipo: "MUDANCA", confirmar: true }]) {
      const r = await chamar(hCarta, { corpo });
      expect(r.body.sucesso).toBe(false);
      expect(r.body.mensagem).toMatch(/Pedir a minha carta/);
    }
    expect(gravou).toBe(false);
  });
});
