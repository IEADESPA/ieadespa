// api/Abandono e api/MeuAvisoAbandono (#78, fatia 4) — quem pode cada ato, o escopo e as respostas iguais para o que não existe e o que é de fora. O banco de
// verdade (as travas, a vacância, a reunião tudo ou nada) é provado no e2e-111-abandono-e-falecimento.
jest.mock("../db", () => ({ getPool: async () => ({}), sql: new Proxy({}, { get: () => () => undefined }) }));
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2026-12-23" }));
jest.mock("../escopoRotas", () => ({ ...jest.requireActual("../escopoRotas"), pessoaAlcancavel: jest.fn() }));
jest.mock("../abandonoDb", () => ({ lerPainel: jest.fn(), lerCaso: jest.fn(), lerPrevia: jest.fn(), pedir: jest.fn(), conferir: jest.fn(), devolver: jest.fn(), arquivar: jest.fn(),
  registrarReuniao: jest.fn(), lerAvisoDaPessoa: jest.fn(), responder: jest.fn(), lerCargos: jest.fn(), arquivarPelaSaida: jest.fn() }));
jest.mock("../saidaRolDb", () => ({ ...jest.requireActual("../saidaRolDb"), lerDirigente: jest.fn(async () => ({ membroId: 9, nome: "Pr. Abel Nogueira" })) }));
jest.mock("../notificacoes", () => ({ criarNotificacao: jest.fn(async () => ({ criada: true, notificacaoId: 3 })), marcarEmailEnviado: jest.fn(async () => undefined) }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const auth = require("../auth");
const banco = require("../abandonoDb");
const { pessoaAlcancavel } = require("../escopoRotas");
const { criarNotificacao, marcarEmailEnviado } = require("../notificacoes");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const h = require("../../Abandono/index.js");
const meu = require("../../MeuAvisoAbandono/index.js");

const DEBORA = 50, JONAS = 40;
const sessao = (extra) => auth.reassinarSessao({ membroId: DEBORA, nome: "Débora Lima", via: "SENHA", nivel: "CONGREGACAO", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"],
  termosPendentes: [], ...extra });
const GERAL = () => sessao({ membroId: 60, nome: "João da Silva", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas", "disciplina"] });
const AREA = () => sessao({ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] });
async function chamar(rota, { acao, id, metodo = "GET", query = {}, corpo, token = sessao() } = {}) {
  const context = { bindingData: { acao, id }, log: { error() {}, info() {}, warn() {} } };
  await rota(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const postar = (acao, corpo, token) => chamar(h, { acao, metodo: "POST", corpo, token });
const reuniao = { data: "2026-12-22", ata: "47", casos: [{ id: 1, resultado: "APROVADO" }] };

beforeEach(() => {
  jest.clearAllMocks();
  pessoaAlcancavel.mockImplementation(async (_p, _v, id) => (Number(id) === JONAS || Number(id) === DEBORA ? { membroId: Number(id), nome: "Jonas Ferreira", status: "ATIVO", congregacaoNome: "Vila Nova" } : null));
  banco.lerPainel.mockResolvedValue({ casos: [], radar: [], congregacoes: [] });
  banco.lerPrevia.mockResolvedValue({ ok: true, dias: 265 });
  banco.pedir.mockResolvedValue({ ok: true, id: 5, prazoAte: "2027-01-07", pessoa: { membroId: JONAS, nome: "Jonas Ferreira", email: "jonas@exemplo.org", congregacao: "Vila Nova" } });
  for (const ato of ["conferir", "devolver", "arquivar"]) banco[ato].mockResolvedValue({ ok: true });
  banco.registrarReuniao.mockResolvedValue({ ok: true, aprovados: 1, naoAprovados: 0, sairam: [{ id: 1, membroId: JONAS, nome: "Jonas Ferreira", email: "jonas@exemplo.org" }] });
});

describe("quem pode", () => {
  test("sem sessão, 401; sem a permissão, 403, em toda ação", async () => {
    for (const acao of ["", "caso", "previa"]) {
      expect((await chamar(h, { acao, id: 1, token: null })).status).toBe(401);
      expect((await chamar(h, { acao, id: 1, token: sessao({ permissoes: ["financeiro"] }) })).status).toBe(403);
    }
    for (const acao of ["pedir", "conferir", "devolver", "arquivar", "reuniao", "xyz"]) expect((await postar(acao, {}, null)).status).toBe(401);
  });
  test("conferir, devolver, arquivar e registrar a reunião: só a disciplina no nível geral", async () => {
    const disciplinaLocal = sessao({ permissoes: ["pessoas", "disciplina"] });
    const geralSemDisciplina = sessao({ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] });
    for (const [acao, corpo] of [["conferir", { id: 1 }], ["devolver", { id: 1, motivo: "x" }], ["arquivar", { id: 1 }], ["reuniao", reuniao]]) {
      for (const token of [sessao(), AREA(), disciplinaLocal, geralSemDisciplina]) expect([acao, (await postar(acao, corpo, token)).status]).toEqual([acao, 403]);
      expect([acao, (await postar(acao, corpo, GERAL())).body.sucesso]).toEqual([acao, true]);
    }
    expect(banco.conferir).toHaveBeenCalledTimes(1);
    expect(banco.conferir.mock.calls[0][1]).toMatchObject({ id: 1, quem: 60, hoje: "2026-12-23" });
  });
  test("pedir: só a secretaria da congregação; a área e a Geral acompanham; quem só vê não pede", async () => {
    expect((await postar("pedir", { membroId: JONAS })).status).toBe(201);
    for (const token of [AREA(), GERAL()]) expect((await postar("pedir", { membroId: JONAS }, token)).body).toEqual({ sucesso: false, mensagem: "Quem pede é a secretaria da congregação da pessoa." });
    expect((await postar("pedir", { membroId: JONAS }, sessao({ permissoes: ["pessoas_ver"] }))).status).toBe(403);
    expect((await postar("pedir", { membroId: DEBORA })).body.mensagem).toMatch(/próprio abandono/);
    expect(banco.pedir).toHaveBeenCalledTimes(1);
  });
  test("quem só vê o cadastro não abre a lista do abandono, nem um caso", async () => {
    const soVe = sessao({ permissoes: ["pessoas_ver"] });
    for (const acao of ["", "caso", "previa"]) expect((await chamar(h, { acao, id: 1, token: soVe })).status).toBe(403);
    expect(banco.lerPainel).not.toHaveBeenCalled();
    expect(banco.lerCaso).not.toHaveBeenCalled();
  });
  test("a lista diz se quem olha decide", async () => {
    expect((await chamar(h, {})).body).toMatchObject({ sucesso: true, decide: false, hoje: "2026-12-23" });
    expect((await chamar(h, { token: GERAL() })).body.decide).toBe(true);
  });
});

describe("o que não existe, o de fora e o lixo têm a mesma resposta", () => {
  test("a pessoa", async () => {
    for (const membroId of [77, 999, "1 OR 1=1", null, { a: 1 }]) {
      expect((await postar("pedir", { membroId })).body).toEqual({ sucesso: false, mensagem: "Matrícula não encontrada." });
      expect((await chamar(h, { acao: "previa", id: membroId })).body).toEqual({ sucesso: false, mensagem: "Matrícula não encontrada." });
    }
  });
  test("o caso", async () => {
    banco.lerCaso.mockResolvedValue(null);
    banco.conferir.mockResolvedValue(null);
    for (const id of [9, "0", "1;DROP", null]) {
      expect(await chamar(h, { acao: "caso", id })).toMatchObject({ status: 404, body: { mensagem: "Caso não encontrado." } });
      expect((await postar("conferir", { id }, GERAL())).body.mensagem).toBe("Caso não encontrado.");
    }
  });
  test("devolver pede o motivo; a reunião com data ou ata erradas não chega ao banco; outro método e outra ação recusam", async () => {
    for (const motivo of [undefined, "", "   ", 5, "x".repeat(501)]) expect((await postar("devolver", { id: 1, motivo }, GERAL())).body.sucesso).toBe(false);
    expect((await postar("reuniao", { ...reuniao, data: "2026-12-24" }, GERAL())).body.sucesso).toBe(false);
    expect((await postar("reuniao", null, GERAL())).body.sucesso).toBe(false);
    expect(banco.devolver).not.toHaveBeenCalled();
    expect(banco.registrarReuniao).not.toHaveBeenCalled();
    expect((await chamar(h, { metodo: "DELETE" })).status).toBe(405);
    expect((await chamar(h, { acao: "xyz" })).status).toBe(404);
    expect((await postar("xyz", {})).status).toBe(404);
  });
});

describe("o aviso à pessoa, depois do pedido", () => {
  test("vai ao sino e ao e-mail, com o prazo; a tela sabe se o e-mail saiu", async () => {
    expect((await postar("pedir", { membroId: JONAS })).body).toEqual({ sucesso: true, id: 5, prazoAte: "2027-01-07", aviso: "EMAIL" });
    expect(criarNotificacao.mock.calls[0][1]).toMatchObject({ regraChave: "ABANDONO_AVISO", destinatarioMembroId: JONAS, referenciaId: 5, mensagem: expect.stringMatching(/15 dias, até 07\/01\/2027/) });
    expect(marcarEmailEnviado).toHaveBeenCalledTimes(1);
    enviarEmailNotificacao.mockRejectedValueOnce(new Error("fora do ar"));
    expect((await postar("pedir", { membroId: JONAS })).body.aviso).toBe("NAO_SAIU");
    banco.pedir.mockResolvedValue({ ok: true, id: 6, prazoAte: "2027-01-07", pessoa: { membroId: JONAS, nome: "Jonas Ferreira", email: null, congregacao: "Vila Nova" } });
    expect((await postar("pedir", { membroId: JONAS })).body.aviso).toBe("SEM_EMAIL");
  });
  test("quem pediu: a congregação ou, pela tela antiga, a Secretaria Geral", async () => {
    const { avisarPessoa } = require("../abandonoAvisos");
    const pessoa = { membroId: JONAS, nome: "Jonas Ferreira", email: null, congregacao: "Vila Nova" };
    for (const [onde, titulo, comeco] of [["secretaria de Vila Nova", "Um aviso da sua congregação", "A congregação Vila Nova pediu"], [undefined, "Um aviso da sua congregação", "A congregação Vila Nova pediu"],
      ["Secretaria Geral", "Um aviso da Secretaria Geral", "A Secretaria Geral pediu"]]) {
      await avisarPessoa({}, { id: 5, prazoAte: "2027-01-07", onde, pessoa });
      expect(criarNotificacao.mock.calls.at(-1)[1]).toMatchObject({ titulo, mensagem: expect.stringContaining(`${comeco} o registro de abandono`) });
    }
  });
  test("a recusa do banco chega à tela, sem aviso nenhum", async () => {
    banco.pedir.mockResolvedValue({ ok: false, mensagem: "Já existe um pedido." });
    expect((await postar("pedir", { membroId: JONAS })).body).toEqual({ sucesso: false, mensagem: "Já existe um pedido." });
    expect(criarNotificacao).not.toHaveBeenCalled();
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
  });
});

describe("a aprovação avisa a pessoa, com o prazo do recurso", () => {
  test("vai ao sino e ao e-mail; o recurso conta de hoje, não da reunião; a resposta não leva a lista das pessoas", async () => {
    const r = await postar("reuniao", reuniao, GERAL());
    expect(r.body).toEqual({ sucesso: true, aprovados: 1, naoAprovados: 0, semAviso: [] });
    expect(criarNotificacao.mock.calls[0][1]).toMatchObject({ regraChave: "ABANDONO_APROVADO", destinatarioMembroId: JONAS, referenciaId: 1, mensagem: expect.stringMatching(/recorrer à Assembleia.*até 22\/01\/2027/) });
    expect(enviarEmailNotificacao.mock.calls[0][0]).toMatchObject({ email: "jonas@exemplo.org", mensagem: expect.stringMatching(/22\/12\/2026[\s\S]*22\/01\/2027/) });
    expect(marcarEmailEnviado).toHaveBeenCalledTimes(1);
  });
  test("sem e-mail na ficha, ou com o e-mail fora do ar: a Geral fica sabendo quem avisar", async () => {
    banco.registrarReuniao.mockResolvedValue({ ok: true, aprovados: 2, naoAprovados: 0, sairam: [{ id: 1, membroId: JONAS, nome: "Jonas Ferreira", email: null }, { id: 2, membroId: 41, nome: "Neide Costa", email: "n@exemplo.org" }] });
    enviarEmailNotificacao.mockRejectedValueOnce(new Error("fora do ar"));
    expect((await postar("reuniao", reuniao, GERAL())).body.semAviso).toEqual(["Jonas Ferreira", "Neide Costa"]);
  });
  test("a reunião recusada não avisa ninguém", async () => {
    banco.registrarReuniao.mockResolvedValue({ ok: false, mensagem: "mudou" });
    await postar("reuniao", reuniao, GERAL());
    expect(criarNotificacao).not.toHaveBeenCalled();
  });
});

describe("a resposta da própria pessoa", () => {
  const jonas = () => auth.reassinarSessao({ membroId: JONAS, nome: "Jonas Ferreira", via: "SENHA", permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
  const caso = { id: 5, nome: "Jonas Ferreira", congregacao: "Vila Nova", prazoAte: "2027-01-07", resposta: null, respondidoEm: null, pedidoPorId: DEBORA };
  const responder = (corpo, token = jonas()) => chamar(meu, { acao: "responder", metodo: "POST", corpo: { matricula: JONAS, ...corpo }, token });
  test("só a dona da matrícula lê e responde", async () => {
    expect((await chamar(meu, { query: { matricula: JONAS }, token: null })).status).toBe(401);
    expect((await chamar(meu, { query: { matricula: 41 }, token: jonas() })).status).toBe(403);
    expect((await responder({ matricula: 41, resposta: "VOLTAR" })).status).toBe(403);
    expect(banco.responder).not.toHaveBeenCalled();
  });
  test("lê o aviso com o prazo e o pastor; sem aviso, null", async () => {
    banco.lerAvisoDaPessoa.mockResolvedValue({ caso, congregacaoId: 1 });
    expect((await chamar(meu, { query: { matricula: JONAS }, token: jonas() })).body.aviso).toEqual({ congregacao: "Vila Nova", pedidoOnde: null, prazoAte: "2027-01-07", resposta: null, respondidoEm: null, pastor: "Pr. Abel Nogueira" });
    banco.lerAvisoDaPessoa.mockResolvedValue({ caso: { ...caso, pedidoOnde: "Secretaria Geral" }, congregacaoId: 1 });
    expect((await chamar(meu, { query: { matricula: JONAS }, token: jonas() })).body.aviso.pedidoOnde).toBe("Secretaria Geral");
    banco.lerAvisoDaPessoa.mockResolvedValue(null);
    expect((await chamar(meu, { query: { matricula: JONAS }, token: jonas() })).body.aviso).toBeNull();
  });
  test("\"quero voltar\" avisa quem pediu; \"quero conversar\", o dirigente; outra resposta é recusada", async () => {
    banco.responder.mockResolvedValue({ ok: true, caso, congregacaoId: 1 });
    expect((await responder({ resposta: "VOLTAR" })).body).toEqual({ sucesso: true });
    expect(criarNotificacao.mock.calls[0][1]).toMatchObject({ regraChave: "ABANDONO_VOLTAR", destinatarioMembroId: DEBORA });
    await responder({ resposta: "PASTOR" });
    expect(criarNotificacao.mock.calls[1][1]).toMatchObject({ regraChave: "ABANDONO_PASTOR", destinatarioMembroId: 9 });
    for (const resposta of [undefined, "CARTA", "voltar", ["VOLTAR"]]) expect((await responder({ resposta })).status).toBe(400);
    expect(banco.responder).toHaveBeenCalledTimes(2);
  });
  test("a sessão só das cartas (quem já saiu) não entra aqui", () => {
    expect(require("fs").readFileSync(require.resolve("../sessaoRestrita"), "utf8")).not.toMatch(/abandono/i);
  });
});
