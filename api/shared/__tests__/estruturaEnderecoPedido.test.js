// #222 (decisão dele, 22/12/2026): fora da Geral, o endereço da congregação só se SUGERE. As regras puras do pedido (shared/estruturaAgenda.js) e o 403 da
// camada do banco (shared/estruturaEnderecoPedidosDb.js), que vale mesmo se outra rota a chamar. O caminho no banco de verdade está no roteiro e2e-413.
const A = require("../estruturaAgenda");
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
  test("o pedido igual ao de hoje não muda nada (o telefone e o CEP comparados pelos números); senão, diz quais campos mudam", () => {
    const hoje = { endereco: "Rua Oito, 12", bairroId: 4, bairro: "Vila Nova", cep: "68515-000", telefone: "94 99000-0012" };
    const x = A.validarPedidoDeEndereco(corpo);
    expect(A.camposDoEndereco(hoje, x)).toEqual([]);
    expect(A.camposDoEndereco({ ...hoje, endereco: "Rua Sete, 410" }, x)).toEqual(["endereco"]);
    expect(A.camposDoEndereco({ ...hoje, bairroId: 5 }, x)).toEqual(["bairro"]);
    expect(A.camposDoEndereco({ ...hoje, bairroId: null }, x)).toEqual(["bairro"]);   // o bairro escrito à mão, de antes da lista
    expect(A.camposDoEndereco({ ...hoje, cep: null, telefone: null }, x)).toEqual(["cep", "telefone"]);
    expect(A.camposDoEndereco({ ...hoje, cep: null, telefone: "" }, { ...x, cep: null, telefone: null })).toEqual([]);
  });
});

describe("o pedido vale só para o que quem pediu mudou (o portão de 22/12)", () => {
  const antes = { endereco: "Rua do Monte, 2", bairroId: 4, bairro: "Vila Nova", cep: null, telefone: "(94) 99100-0801" };
  const soTelefone = { ...antes, telefone: "(94) 99100-0802" };
  test("a Geral corrigiu outro campo depois: ele fica como está hoje", () => {
    const hoje = { ...antes, endereco: "Avenida Corrigida, 500", cep: "68515-500" };
    expect(A.lerPedidoDeEndereco({ antes, hoje, pedido: soTelefone })).toEqual({ campos: ["telefone"], mudou: [], atendido: false,
      vale: { ...hoje, telefone: "(94) 99100-0802" } });
  });
  test("a Geral mudou o próprio campo pedido: a leitura diz qual", () => {
    const hoje = { ...antes, telefone: "(94) 99100-0999" };
    expect(A.lerPedidoDeEndereco({ antes, hoje, pedido: soTelefone })).toMatchObject({ campos: ["telefone"], mudou: ["telefone"], atendido: false });
  });
  test("a ficha já está como o pedido (mesmo com outro campo mudado): atendido; uma parte só, não", () => {
    const pedido = { ...antes, endereco: "Rua Nova, 7", telefone: "(94) 99100-0802" };
    expect(A.lerPedidoDeEndereco({ antes, hoje: { ...pedido, telefone: "94991000802", cep: "68515-700" }, pedido })).toMatchObject({ mudou: [], atendido: true });
    expect(A.lerPedidoDeEndereco({ antes, hoje: { ...antes, endereco: "Rua Nova, 7" }, pedido })).toMatchObject({ mudou: [], atendido: false });
  });
  test("o que a pessoa viu na tela: ausente vale; torto é erro, sem derrubar", () => {
    expect(A.validarVisto(undefined)).toEqual({ visto: null });
    expect(A.validarVisto({ endereco: "Rua Oito, 12", bairroId: 4, bairro: "Vila Nova", cep: null, telefone: null }).visto).toMatchObject({ bairroId: 4 });
    for (const lixo of [null, [], "x", 5, true, {}, { ...antes, endereco: { toString: 1 } }, { ...antes, bairroId: "4" }, { ...antes, cep: ["x"] }]) expect(A.validarVisto(lixo).erro).toBe("Pedido inválido.");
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
      const r = await pedidosDb.mudarEndereco(pool, v, 2, corpo);
      expect([r.erro.status, /Só a Secretaria Geral muda.*pedido/.test(r.erro.body.mensagem)]).toEqual([403, true]);
    }
  });
  test("a Geral não pede a si mesma: muda direto", async () => {
    const r = await pedidosDb.pedir(pool, visao("GLOBAL", "TODAS"), 2, corpo);
    expect(r.erro.status).toBe(400);
  });
  test("recusar pede o motivo; a resposta torta é 400, sem ir ao banco", async () => {
    const semBanco = { request: () => { throw new Error("foi ao banco"); } };
    for (const c of [{}, { aceitar: "sim" }, { aceitar: false }, { aceitar: false, motivo: "  " }, { aceitar: false, motivo: "x".repeat(501) }, { aceitar: true, visto: "x" }]) {
      expect((await pedidosDb.responder(semBanco, visao("GLOBAL", "TODAS"), 9, c)).erro.status).toBe(400);
    }
  });
});
