// #235 (decisão dele, 22/12/2026): o aviso no sino para a Geral quando chega um pedido de mudança (o endereço ou o culto), que some quando ele é respondido, e
// a resposta para quem pediu, também nos cultos. O caminho no banco de verdade está no roteiro e2e-228.
jest.mock("../notificacoes", () => ({ resolverDestinatariosPorPermissao: jest.fn(), criarNotificacao: jest.fn() }));
jest.mock("../notificacaoMotor", () => ({ enviarCanaisNotificacao: jest.fn() }));
const { resolverDestinatariosPorPermissao, criarNotificacao } = require("../notificacoes");
const { enviarCanaisNotificacao } = require("../notificacaoMotor");
const avisos = require("../estruturaPedidosAvisos");

const consultas = [];
let bancoCai = false;
const pool = { request: () => { const r = { valores: {}, input: (n, _t, v) => { r.valores[n] = v; return r; }, query: async (q) => {
  if (bancoCai) throw new Error("banco fora");
  consultas.push({ q, valores: r.valores });
  return { recordset: [] };
} }; return r; } };
const visao = { membroId: 9, nivel: "CONGREGACAO" };
const fecharam = () => consultas.filter((c) => /UPDATE n SET Arquivada = 1/.test(c.q));

beforeEach(() => {
  consultas.length = 0;
  bancoCai = false;
  jest.spyOn(console, "error").mockImplementation(() => {});
  resolverDestinatariosPorPermissao.mockReset().mockResolvedValue([{ membroId: 1 }, { membroId: 2 }]);
  criarNotificacao.mockReset().mockResolvedValue({ criada: true, notificacaoId: 77 });
  enviarCanaisNotificacao.mockReset().mockResolvedValue({});
});
afterEach(() => console.error.mockRestore());

describe("o pedido novo avisa a Geral", () => {
  const novo = { tabela: "EstruturaAgendaPedidos", pedidoId: 5, congNome: "Vila Nova", oQue: "Quinta, 19h30 · Culto de ensino: passar para as 20h" };
  test("quem recebe é quem responde: a permissão da Estrutura no nível geral, com escopo de todas; um aviso por pessoa, no sino e no celular", async () => {
    await avisos.pedidoNovo(pool, visao, novo);
    expect(resolverDestinatariosPorPermissao).toHaveBeenCalledWith(pool, { permissao: "estrutura", nivel: "GLOBAL", soEscopoGeral: true });
    expect(criarNotificacao.mock.calls.map((c) => c[1])).toEqual([1, 2].map((destinatarioMembroId) => ({ regraChave: "ESTRUTURA_PEDIDO_NOVO", destinatarioMembroId, categoria: "ESTRUTURA",
      titulo: "Pedido de mudança de culto de Vila Nova", mensagem: "Vila Nova pediu uma mudança. Quinta, 19h30 · Culto de ensino: passar para as 20h. Responda em Estrutura › Agenda padrão › Pedidos de mudança.",
      referenciaTabela: "EstruturaAgendaPedidos", referenciaId: 5 })));
    expect(enviarCanaisNotificacao).toHaveBeenCalledTimes(2);
  });
  test("o culto e o endereço da mesma congregação têm títulos diferentes (o Para você hoje junta os de título igual)", async () => {
    await avisos.pedidoNovo(pool, visao, { ...novo, tabela: "EstruturaEnderecoPedidos" });
    expect(criarNotificacao.mock.calls[0][1].titulo).toBe("Pedido de mudança de endereço de Vila Nova");
  });
  test("quem pediu não recebe o aviso do próprio pedido", async () => {
    await avisos.pedidoNovo(pool, { membroId: 2 }, novo);
    expect(criarNotificacao.mock.calls.map((c) => c[1].destinatarioMembroId)).toEqual([1]);
  });
  test("a resposta que chegou no meio do aviso não deixa aviso esquecido: ao fim, some o de pedido que não espera mais", async () => {
    await avisos.pedidoNovo(pool, visao, novo);
    expect(fecharam()).toHaveLength(1);
    expect(fecharam()[0].q).toMatch(/NOT EXISTS \(SELECT 1 FROM EstruturaAgendaPedidos p WHERE p\.PedidoId = @id AND p\.Estado = N'PENDENTE'\)/);
    expect(fecharam()[0].valores).toEqual({ regra: "ESTRUTURA_PEDIDO_NOVO", tabela: "EstruturaAgendaPedidos", id: 5 });
  });
  test("a falha do aviso não derruba o pedido, e a de uma pessoa não tira o aviso das outras", async () => {
    criarNotificacao.mockRejectedValueOnce(new Error("x"));
    await avisos.pedidoNovo(pool, visao, novo);
    expect(enviarCanaisNotificacao).toHaveBeenCalledTimes(1);
    resolverDestinatariosPorPermissao.mockRejectedValueOnce(new Error("x"));
    await expect(avisos.pedidoNovo(pool, visao, novo)).resolves.toBeUndefined();
  });
});

describe("o pedido respondido", () => {
  const culto = { Tabela: "EstruturaAgendaPedidos", PedidoId: 5, PedidoPor: 9, CongNome: "Vila Nova", CultoTexto: "Quinta, 19h30 · Culto de ensino" };
  const endereco = { Tabela: "EstruturaEnderecoPedidos", PedidoId: 6, PedidoPor: 9, CongNome: "Vila Nova" };
  test("some do sino da Geral, e quem pediu recebe a resposta: o culto aceito e o recusado, com o motivo", async () => {
    await avisos.pedidoRespondido(pool, culto, true);
    await avisos.pedidoRespondido(pool, culto, false, "Já há culto nesse horário");
    expect(fecharam().map((c) => c.valores.id)).toEqual([5, 5]);
    expect(criarNotificacao.mock.calls.map((c) => c[1])).toEqual([
      { regraChave: "CULTO_PEDIDO_RESPONDIDO", destinatarioMembroId: 9, categoria: "ESTRUTURA", titulo: "O pedido do culto de Vila Nova foi aceito",
        mensagem: "A Secretaria Geral aceitou a mudança que Vila Nova pediu: Quinta, 19h30 · Culto de ensino. O site acompanha.", referenciaTabela: "EstruturaAgendaPedidos", referenciaId: 5 },
      { regraChave: "CULTO_PEDIDO_RESPONDIDO", destinatarioMembroId: 9, categoria: "ESTRUTURA", titulo: "O pedido do culto de Vila Nova foi recusado",
        mensagem: "A Secretaria Geral recusou a mudança que Vila Nova pediu (Quinta, 19h30 · Culto de ensino): Já há culto nesse horário", referenciaTabela: "EstruturaAgendaPedidos", referenciaId: 5 }
    ]);
  });
  test("o do endereço continua com o texto e a regra dele", async () => {
    await avisos.pedidoRespondido(pool, endereco, true);
    expect(criarNotificacao.mock.calls[0][1]).toMatchObject({ regraChave: "ENDERECO_PEDIDO_RESPONDIDO", titulo: "O endereço de Vila Nova mudou", referenciaTabela: "EstruturaEnderecoPedidos", referenciaId: 6 });
  });
  test("quem é da Geral e responde o próprio pedido não recebe a resposta de si mesma; o aviso some do sino dos outros", async () => {
    await avisos.pedidoRespondido(pool, { ...culto, RespondidoPor: 9 }, true);
    expect(criarNotificacao).not.toHaveBeenCalled();
    expect(fecharam()).toHaveLength(1);
    await avisos.pedidoRespondido(pool, { ...culto, RespondidoPor: 1 }, true);
    expect(criarNotificacao).toHaveBeenCalledTimes(1);
  });
  test("o pedido sem autor (a ficha saiu) só some do sino da Geral", async () => {
    await avisos.pedidoRespondido(pool, { ...culto, PedidoPor: null }, true);
    expect(fecharam()).toHaveLength(1);
    expect(criarNotificacao).not.toHaveBeenCalled();
  });
  test("a falha de um lado não impede o outro nem derruba a resposta", async () => {
    bancoCai = true;
    await avisos.pedidoRespondido(pool, culto, true);
    expect(criarNotificacao).toHaveBeenCalledTimes(1);
    bancoCai = false;
    criarNotificacao.mockRejectedValueOnce(new Error("x"));
    await expect(avisos.pedidoRespondido(pool, culto, true)).resolves.toBeUndefined();
    expect(fecharam()).toHaveLength(1);
  });
});

test("tabela que não é de pedido não vira SQL", async () => {
  await expect(avisos.pedidoNovo(pool, visao, { tabela: "MembroReferencia", pedidoId: 1, congNome: "x", oQue: "y" })).rejects.toThrow(/tabela/);
});
