// #222 (decisão dele, 22/12/2026): fora da Geral, o endereço da congregação só se SUGERE. As regras puras do pedido (shared/estruturaAgenda.js) e o 403 da
// camada do banco (shared/estruturaAgendaDb.js), que vale mesmo se outra rota a chamar. O caminho no banco de verdade está no roteiro e2e-413.
const A = require("../estruturaAgenda");
const db = require("../estruturaAgendaDb");
const pedidosDb = require("../estruturaEnderecoPedidosDb");

const corpo = { endereco: " Rua Oito, 12 ", bairroId: 4, cep: "68515000", telefone: "94990000012", motivo: " Mudamos de casa " };

describe("o pedido de mudança do endereço", () => {
  test("a mesma conferência do endereço da Geral, mais o porquê", () => {
    expect(A.validarPedidoDeEndereco(corpo)).toEqual({ endereco: "Rua Oito, 12", bairroId: 4, cidade: null, estado: null, cep: "68515-000", telefone: "(94) 99000-0012",
      motivo: "Mudamos de casa" });
    for (const motivo of [undefined, null, "", "   ", 5, "x".repeat(501)]) expect(A.validarPedidoDeEndereco({ ...corpo, motivo }).erro).toMatch(/por quê/);
    expect(A.validarPedidoDeEndereco({ ...corpo, endereco: "" }).erro).toMatch(/endereço/);
    expect(A.validarPedidoDeEndereco({ ...corpo, bairroId: "4" }).erro).toMatch(/bairro/);
    expect(A.validarPedidoDeEndereco({ ...corpo, cep: "685" }).erro).toMatch(/CEP/);
    for (const lixo of [null, [], "x", 5]) expect(A.validarPedidoDeEndereco(lixo).erro).toBe("Pedido inválido.");
  });
  test("o pedido igual ao de hoje não muda nada (o telefone e o CEP comparados pelos números)", () => {
    const hoje = { Endereco: "Rua Oito, 12", BairroId: 4, Cep: "68515-000", Telefone: "94 99000-0012" };
    const x = A.validarPedidoDeEndereco(corpo);
    expect(A.mesmoEndereco(hoje, x)).toBe(true);
    expect(A.mesmoEndereco({ ...hoje, Endereco: "Rua Sete, 410" }, x)).toBe(false);
    expect(A.mesmoEndereco({ ...hoje, BairroId: 5 }, x)).toBe(false);
    expect(A.mesmoEndereco({ ...hoje, Cep: null }, x)).toBe(false);
    expect(A.mesmoEndereco({ ...hoje, Telefone: null }, x)).toBe(false);
    expect(A.mesmoEndereco({ Endereco: "Rua Oito, 12", BairroId: 4, Cep: null, Telefone: "" }, { ...x, cep: null, telefone: null })).toBe(true);
  });
});

describe("a camada do banco recusa sozinha", () => {
  // o banco de mentira só acha a congregação; qualquer outra consulta é erro do teste
  const pool = { request: () => { const r = { input: () => r, query: async (q) => {
    if (/UPDATE|INSERT/.test(q)) throw new Error("gravou sem ser a Geral");
    return { recordset: [{ CongregacaoId: 2, Nome: "Vila Nova", Numero: 7, Slug: "vila-nova" }] };
  } }; return r; } };
  const visao = (nivel, escopoCongregacoes) => ({ membroId: 9, nivel, escopoCongregacoes, permissoes: ["estrutura"] });
  test("mudarEndereco: quem não é a Geral recebe 403, com o texto que manda pedir", async () => {
    for (const v of [visao("CONGREGACAO", ["Vila Nova"]), visao("AREA", ["Vila Nova", "Monte Sião"]), visao("GLOBAL", ["Vila Nova"])]) {
      const r = await db.mudarEndereco(pool, v, 2, corpo);
      expect([r.erro.status, /Só a Secretaria Geral muda.*pedido/.test(r.erro.body.mensagem)]).toEqual([403, true]);
    }
  });
  test("a Geral não pede a si mesma: muda direto", async () => {
    const r = await pedidosDb.pedir(pool, visao("GLOBAL", "TODAS"), 2, corpo);
    expect(r.erro.status).toBe(400);
  });
  test("recusar pede o motivo; a resposta torta é 400, sem ir ao banco", async () => {
    const semBanco = { request: () => { throw new Error("foi ao banco"); } };
    for (const c of [{}, { aceitar: "sim" }, { aceitar: false }, { aceitar: false, motivo: "  " }, { aceitar: false, motivo: "x".repeat(501) }]) {
      expect((await pedidosDb.responder(semBanco, visao("GLOBAL", "TODAS"), 9, c)).erro.status).toBe(400);
    }
  });
});
