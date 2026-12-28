// #238 — as listas da congregação perguntam quem tem o cargo à função única (shared/quemTemOCargo.js), que junta a Estrutura e o cadastro antigo. Aqui, cada
// leitor com a função simulada: o que ele pede e o que faz com a resposta. Contra o banco de verdade: e2e-238.
jest.mock("../quemTemOCargo", () => ({ quemTemOCargo: jest.fn(async () => []), dirigentesDeHoje: jest.fn(async () => new Map()) }));
jest.mock("../estruturaAgendaDb", () => ({ agendaDasIgrejas: jest.fn(async () => new Map()) }));
const cargos = require("../quemTemOCargo");
const { criarPoolFalso } = require("./testUtils");

const pessoa = (extra) => ({ tipo: "CONGREGACAO", lugarId: 7, lugar: "Vila Nova", membroId: 10, nome: "Lucas Moura", sexo: "M", cargoMinisterial: null, papel: "1º tesoureiro", permissoes: ["financeiro"], ...extra });
const responder = (...gente) => cargos.quemTemOCargo.mockResolvedValue(gente);
beforeEach(() => { jest.clearAllMocks(); cargos.quemTemOCargo.mockResolvedValue([]); cargos.dirigentesDeHoje.mockResolvedValue(new Map()); });

describe("o bloco (finBlocosDb)", () => {
  test("a lista do \"Entregue a\": quem tem cargo na congregação, com o cargo, em ordem de nome", async () => {
    responder(pessoa(), pessoa({ membroId: 11, nome: "Ana Prado", papel: "Dirigente" }));
    const { pool } = criarPoolFalso([[{ CongregacaoId: 7, Nome: "Vila Nova", Area: "Área 2" }]]);
    const r = await require("../finBlocosDb").paraSaida(pool, { congregacaoId: 7 });
    expect(r.pessoas).toEqual([{ membroId: 11, nome: "Ana Prado", papel: "Dirigente" }, { membroId: 10, nome: "Lucas Moura", papel: "1º tesoureiro" }]);
    expect(cargos.quemTemOCargo).toHaveBeenCalledWith(expect.anything(), { lugarId: 7 });
  });
});

describe("o pré-cadastro (preCadastroDb.origemDeQuemLanca)", () => {
  const { origemDeQuemLanca } = require("../preCadastroDb");
  const quem = { membroId: 10, permissoes: [], escopoCongregacoes: [] };
  const vilaNova = { congregacaoId: 7, nome: "Vila Nova" };
  test("quem tem cargo na congregação lança como liderança", async () => {
    responder(pessoa());
    expect(await origemDeQuemLanca(criarPoolFalso([[{ pode: 0 }]]).pool, quem, vilaNova)).toBe("LIDER");
    expect(cargos.quemTemOCargo).toHaveBeenCalledWith(expect.anything(), { lugarId: 7, membroId: 10 });
  });
  test("sem cargo: o professor da EBD da congregação lança; os outros, não", async () => {
    expect(await origemDeQuemLanca(criarPoolFalso([[{ pode: 1 }]]).pool, quem, vilaNova)).toBe("LIDER");
    expect(await origemDeQuemLanca(criarPoolFalso([[{ pode: 0 }]]).pool, quem, vilaNova)).toBeNull();
  });
});

test("o aviso de transferência vai a quem cuida do cadastro no destino (a permissão \"pessoas\"), e só a eles", async () => {
  responder(pessoa({ membroId: 12, papel: "1º secretário", permissoes: ["pessoas", "estrutura"] }), pessoa(), pessoa({ membroId: 13, permissoes: ["pessoas_ver"] }));
  const criar = jest.fn(async () => {});
  await require("../transferenciasDb").avisar(criarPoolFalso([[]]).pool, criar, "PEDIDO_PENDENTE", { destinoId: 7, destinoNome: "Vila Nova", origemNome: "Central", pessoaNome: "Rute", transferenciaId: 3 });
  expect(cargos.quemTemOCargo).toHaveBeenCalledWith(expect.anything(), { lugarId: 7 });
  expect(criar.mock.calls.map((c) => c[1].destinatarioMembroId)).toEqual([12]);
});

describe("o dirigente (a lista de congregações e o site)", () => {
  const auth = require("../auth");
  test("a lista de congregações: o nome do dirigente de cada uma; sem dirigente, vazio", async () => {
    cargos.dirigentesDeHoje.mockResolvedValue(new Map([[7, "Pr. Davi"]]));
    const { pool } = criarPoolFalso([[{ congregacaoId: 7, nome: "Vila Nova" }, { congregacaoId: 8, nome: "Liberdade" }]]);
    const banco = jest.spyOn(require("../db"), "getPool").mockResolvedValue(pool);
    const porta = jest.spyOn(auth, "exigirPermissao").mockReturnValue({ membroId: 1 });
    const context = {};
    await require("../../GestaoCongregacoes/index.js")(context, { method: "GET" });
    expect(context.res.body.map((c) => c.dirigenteAtual)).toEqual(["Pr. Davi", null]);
    banco.mockRestore(); porta.mockRestore();
  });
  test("o site: só o nome do dirigente, nada mais dele", async () => {
    cargos.dirigentesDeHoje.mockResolvedValue(new Map([[7, "Pr. Davi"]]));
    const { pool } = criarPoolFalso([[{ congregacaoId: 7, nome: "7 - Vila Nova", slug: "vila-nova", numero: 7 }, { congregacaoId: 8, nome: "Liberdade", slug: "liberdade", numero: 8 }]]);
    const lista = await require("../congregacoesPublicas").listar(pool, { hoje: "2027-02-03" });
    expect(lista).toEqual([{ congregacaoId: 7, nome: "Vila Nova", slug: "vila-nova", dirigenteAtual: "Pr. Davi", horarios: null }, { congregacaoId: 8, nome: "Liberdade", slug: "liberdade", dirigenteAtual: null, horarios: null }]);
  });
});
