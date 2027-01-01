// #235, o M1 do portão de 22/12/2026: cada caminho que cria ou encerra um pedido de mudança CHAMA o aviso, uma vez e depois de gravar. As rotas e as camadas do
// banco são as de verdade; o banco responde pelo texto da consulta e o aviso é só anotado (o que ele faz está em estruturaPedidosAvisos.test.js e no e2e-228).
let mockResponder = () => [];
let mockPassos = [];
jest.mock("../db", () => {
  class Transaction { async begin() {} async commit() { mockPassos.push("commit"); } async rollback() { mockPassos.push("rollback"); } }
  class Request { input() { return this; } async query(q) { const l = mockResponder(q); return { recordset: l, recordsets: [l, mockResponder("OS RECUSADOS")], rowsAffected: [l.length] }; } }
  const tipo = () => ({});
  return { getPool: async () => ({ request: () => new Request() }), sql: new Proxy({ Transaction, Request, MAX: -1 }, { get: (a, p) => (p in a ? a[p] : tipo) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true) }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: jest.fn() }));
jest.mock("../estruturaPedidosAvisos", () => ({ pedidoNovo: jest.fn(async () => { mockPassos.push("avisou"); }), pedidoRespondido: jest.fn(async () => { mockPassos.push("avisou"); }) }));

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const avisos = require("../estruturaPedidosAvisos");
const mudancas = require("../estruturaMudancasDb");
const rota = require("../../EstruturaAgenda/index.js");

const HOJE = hojeBrasilia();
const CHAVE = "11111111-2222-3333-4444-555555555555";
const VILA = { CongregacaoId: 2, Nome: "Vila Nova", Numero: 7, Slug: "vila-nova", Ativa: true, AreaId: 1, AreaNome: "Área 1",
  HojeEndereco: "Rua Velha, 1", HojeBairroId: 4, HojeBairro: "Bairro Um", HojeCep: null, HojeTelefone: null };
const PEDIDO_END = { PedidoId: 60, PedidoPor: 9, Estado: "PENDENTE", CongregacaoId: 2, Endereco: "Rua Nova, 2", BairroId: 4, Bairro: "Bairro Um", Cep: null, Telefone: null,
  AntesEndereco: "Rua Velha, 1", AntesBairroId: 4, AntesBairro: "Bairro Um", AntesCep: null, AntesTelefone: null };
const PEDIDO_CULTO = { PedidoId: 50, PedidoPor: 9, Estado: "PENDENTE", CongregacaoId: 2, CultoTexto: "Quinta, 19h30 · Culto de ensino", CongNome: "Vila Nova" };
const RECUSADOS = [{ Tabela: "EstruturaAgendaPedidos", PedidoId: 50, PedidoPor: 9, CultoTexto: PEDIDO_CULTO.CultoTexto }, { Tabela: "EstruturaEnderecoPedidos", PedidoId: 60, PedidoPor: 9, CultoTexto: null }];
let fila = [];
function banco(q) {
  if (q === "OS RECUSADOS") return RECUSADOS;
  if (/sp_getapplock/.test(q)) return [{ rc: 0, resultado: 0 }];
  if (/INSERT INTO EstruturaAgendaPedidos/.test(q)) return [{ PedidoId: 50 }];
  if (/INSERT INTO EstruturaEnderecoPedidos/.test(q)) return [{ PedidoId: 60, Bairro: "Bairro Um" }];
  if (/INSERT INTO EstruturaMudancas|FROM EstruturaMudancas WITH/.test(q)) return [{ MudancaId: 70 }];
  if (/WHERE AplicadaEm IS NULL AND Em <= @hoje/.test(q)) return fila;
  if (/DECLARE @movidos/.test(q)) return [{ Pessoas: 1, Membros: 1, Pontos: 0, Cargos: 0, Acessos: 0, Transferencias: 0, Pedidos: 2, Cultos: 0, Bairros: 0 }];
  if (/^\s*(UPDATE|DELETE|SET)/.test(q)) return [];
  if (/FROM EstruturaAgendaVersoes/.test(q)) return [{ VersaoId: 1, Estado: "MANDADA", ValeDesde: "2026-01-04", MandadaEm: null }];
  if (/FROM EstruturaAgendaCultos/.test(q)) return [{ VersaoId: 1, Chave: CHAVE, DiaSemana: 4, Hora: "19:30", Nome: "Culto de ensino", ParaQuem: "TODAS", PorDomingo: false }];
  if (/FROM EstruturaAgendaPedidos/.test(q) && /WHERE (p\.)?PedidoId = @id/.test(q)) return [PEDIDO_CULTO];
  if (/FROM EstruturaEnderecoPedidos/.test(q)) return [PEDIDO_END];
  if (/FROM Bairros/.test(q)) return [{ BairroId: 4, Nome: "Bairro Um", Cidade: "Parauapebas", UF: "PA" }];
  if (/FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\) WHERE CongregacaoId IN/.test(q)) return [VILA, { ...VILA, CongregacaoId: 3, Nome: "Monte Sião", Numero: 8 }];
  if (/FROM Congregacoes/.test(q)) return [VILA];
  return [];
}
const sessao = (extra) => auth.reassinarSessao({ via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, permissoes: ["estrutura"], termosPendentes: [], ...extra });
const LOCAL = sessao({ membroId: 9, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] });
const GERAL = sessao({ membroId: 100, nivel: "GLOBAL", escopoCongregacoes: "TODAS" });
async function postar(token, acao, id, corpo) {
  const context = { bindingData: { acao, id: String(id) }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await rota(context, { method: "POST", query: {}, body: corpo, headers: { "x-auth-token": token } });
  return context.res;
}
const NOVO = { endereco: "Rua Nova, 2", bairroId: 4, cep: null, telefone: null };
beforeEach(() => { jest.clearAllMocks(); mockPassos = []; fila = []; mockResponder = banco; });
const depoisDeGravar = () => expect(mockPassos).toEqual(["commit", "avisou"]);

describe("o pedido novo avisa a Geral", () => {
  test("o do culto", async () => {
    expect((await postar(LOCAL, "pedir", 2, { chave: CHAVE, oQue: "HORA", novaHora: "20:00", motivo: "O turno acaba às 19h" })).status).toBe(201);
    expect(avisos.pedidoNovo.mock.calls.map((c) => [c[1].membroId, c[2]])).toEqual([[9, { tabela: "EstruturaAgendaPedidos", pedidoId: 50, congNome: "Vila Nova",
      oQue: "Quinta, 19h30 · Culto de ensino: passar para as 20h" }]]);
    depoisDeGravar();
  });
  test("o do endereço", async () => {
    expect((await postar(LOCAL, "pedir-endereco", 2, { ...NOVO, motivo: "Mudamos" })).status).toBe(201);
    expect(avisos.pedidoNovo.mock.calls.map((c) => [c[1].membroId, c[2]])).toEqual([[9, { tabela: "EstruturaEnderecoPedidos", pedidoId: 60, congNome: "Vila Nova",
      oQue: "É o endereço ou o contato que vai ao site" }]]);
    depoisDeGravar();
  });
  test("o pedido que não valeu não avisa ninguém", async () => {
    expect((await postar(LOCAL, "pedir", 2, { chave: CHAVE, oQue: "HORA", novaHora: "19:30", motivo: "x" })).status).toBe(400);
    expect((await postar(LOCAL, "pedir-endereco", 2, { ...NOVO, endereco: "Rua Velha, 1", motivo: "x" })).status).toBe(400);
    expect(avisos.pedidoNovo).not.toHaveBeenCalled();
  });
});

describe("o pedido que deixa de esperar avisa quem pediu e sai do sino da Geral", () => {
  const CULTO = { Tabela: "EstruturaAgendaPedidos", PedidoId: 50, PedidoPor: 9, CongNome: "Vila Nova", CultoTexto: PEDIDO_CULTO.CultoTexto, RespondidoPor: 100 };
  const END = { Tabela: "EstruturaEnderecoPedidos", PedidoId: 60, PedidoPor: 9, CongNome: "Vila Nova", RespondidoPor: 100 };
  const chamou = (p, aceitou, motivo) => { expect(avisos.pedidoRespondido).toHaveBeenCalledTimes(1);
    const c = avisos.pedidoRespondido.mock.calls[0]; expect(c[1]).toMatchObject(p); expect(c[2]).toBe(aceitou); if (motivo) expect(c[3]).toBe(motivo); depoisDeGravar(); };
  test.each([["responder", 50, CULTO], ["responder-endereco", 60, END]])("%s: aceito e recusado", async (acao, id, p) => {
    expect((await postar(GERAL, acao, id, { aceitar: true })).status).toBe(200);
    chamou(p, true);
    avisos.pedidoRespondido.mockClear(); mockPassos = [];
    expect((await postar(GERAL, acao, id, { aceitar: false, motivo: "Confira" })).status).toBe(200);
    chamou(p, false, "Confira");
  });
  test("a mudança direta que fez o que foi pedido", async () => {
    expect((await postar(GERAL, "endereco", 2, NOVO)).status).toBe(200);
    chamou(END, true);
  });
  test("o já respondido (409) não avisa de novo", async () => {
    mockResponder = (q) => banco(q).map((l) => (l.Estado === "PENDENTE" ? { ...l, Estado: "ACEITO" } : l));
    for (const [acao, id] of [["responder", 50], ["responder-endereco", 60]]) expect((await postar(GERAL, acao, id, { aceitar: true })).status).toBe(409);
    expect(avisos.pedidoRespondido).not.toHaveBeenCalled();
  });
  const dosDois = () => expect(avisos.pedidoRespondido.mock.calls.map((c) => [c[1], c[2], /fechou/.test(c[3])])).toEqual(RECUSADOS.map((p) => [{ ...p, CongNome: "Vila Nova", RespondidoPor: 100 }, false, true]));
  test("a congregação que fecha na hora: os dois pedidos dela", async () => {
    const r = await mudancas.marcarFechamento({ request: () => ({ input() { return this; }, query: async (q) => ({ recordset: banco(q) }) }) }, { membroId: 100, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"] },
      "2", { recebeId: 3, em: HOJE, senha: "senha-de-mentira" }, HOJE);
    expect(r.status).toBe(201);
    dosDois();
  });
  test("a que fecha pela rotina das 7h também", async () => {
    fila = [{ MudancaId: 70, Tipo: "FECHAR", CongregacaoId: 2, RecebeId: 3, Em: HOJE, PorMembroId: 100 }];
    const resumo = await mudancas.aplicarMudancas({ request: () => ({ input() { return this; }, query: async (q) => ({ recordset: banco(q) }) }) }, HOJE);
    expect(resumo).toMatchObject({ fechadas: 1, falhas: 0 });
    dosDois();
  });
});
