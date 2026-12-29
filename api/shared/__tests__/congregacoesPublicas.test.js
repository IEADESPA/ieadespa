// F2 (FASE 10, Estrutura) — a lista de congregações do site (api/CongregacoesPublico e o hash da agenda pública) lê os horários da AGENDA (a mesma fonte
// da tela dos cultos e da ficha); sem agenda mandada para a igreja, o texto antigo dela continua; se a agenda falhar, o site não cai (o texto antigo).
jest.mock("../estruturaAgendaDb", () => ({ agendaDasIgrejas: jest.fn() }));
jest.mock("../quemTemOCargo", () => ({ dirigentesDeHoje: jest.fn(async () => new Map()) }));   // o dirigente (#238): cargosNasListas.test.js
const { criarPoolFalso } = require("./testUtils");
const agendaDb = require("../estruturaAgendaDb");
const publicas = require("../congregacoesPublicas");

const linha = (extra) => ({ congregacaoId: 1, nome: "Sede", slug: "sede", numero: 1, endereco: "Rua Um, 1", bairro: "Centro", cidade: "Parauapebas", estado: "PA", cep: null,
  notaEndereco: null, horarios: "texto antigo da Sede", mapsUrl: null, lat: null, lng: null, googleMapsPlaceQuery: null, fundacaoAno: null, ...extra });

beforeEach(() => jest.clearAllMocks());

test("os horários vêm da agenda; a igreja sem agenda mandada fica com o texto antigo; o número do catálogo sai do nome e não vai para o site", async () => {
  agendaDb.agendaDasIgrejas.mockResolvedValue(new Map([[1, { texto: "Domingo, 06/12, às 18h: Culto da família", cultos: [] }], [7, { texto: null, cultos: [] }]]));
  const { pool } = criarPoolFalso([[linha(), linha({ congregacaoId: 7, nome: "7 - Vila Nova", slug: "vila-nova", numero: 7, horarios: "texto antigo de Vila Nova" })]]);
  const lista = await publicas.listar(pool, { hoje: "2026-12-02" });
  expect(lista.map((c) => [c.nome, c.horarios])).toEqual([["Sede", "Domingo, 06/12, às 18h: Culto da família"], ["Vila Nova", "texto antigo de Vila Nova"]]);
  expect(lista[0]).not.toHaveProperty("numero");
  expect(agendaDb.agendaDasIgrejas).toHaveBeenCalledTimes(1);
  expect(agendaDb.agendaDasIgrejas.mock.calls[0][1]).toEqual([{ id: 1, nome: "Sede", ehSede: true }, { id: 7, nome: "7 - Vila Nova", ehSede: false }]);
});

test("a agenda fora do ar (ou a migração ainda não rodou): o site continua com o texto antigo, sem cair", async () => {
  agendaDb.agendaDasIgrejas.mockRejectedValue(new Error("Invalid object name 'EstruturaAgendaVersoes'"));
  const erro = jest.spyOn(console, "error").mockImplementation(() => {});
  const { pool } = criarPoolFalso([[linha()]]);
  const lista = await publicas.listar(pool, { hoje: "2026-12-02" });
  expect(lista[0].horarios).toBe("texto antigo da Sede");
  expect(erro).toHaveBeenCalled();
  erro.mockRestore();
});

test("a consulta do dirigente falhou: o site continua, só sem o nome do dirigente (portão do PR #252)", async () => {
  agendaDb.agendaDasIgrejas.mockResolvedValue(new Map());
  require("../quemTemOCargo").dirigentesDeHoje.mockRejectedValueOnce(new Error("Timeout"));
  const erro = jest.spyOn(console, "error").mockImplementation(() => {});
  const { pool } = criarPoolFalso([[linha()]]);
  const lista = await publicas.listar(pool, { hoje: "2026-12-02" });
  expect(lista).toHaveLength(1);
  expect(lista[0]).toMatchObject({ nome: "Sede", dirigenteAtual: null, horarios: "texto antigo da Sede" });
  expect(erro).toHaveBeenCalled();
  erro.mockRestore();
});

test("uma por slug: a mesma regra; o slug que não existe, null", async () => {
  agendaDb.agendaDasIgrejas.mockResolvedValue(new Map([[7, { texto: "Domingo, 06/12, às 18h: Culto da família", cultos: [] }]]));
  const um = criarPoolFalso([[linha({ congregacaoId: 7, nome: "7 - Vila Nova", slug: "vila-nova", numero: 7 })]]);
  const c = await publicas.porSlug(um.pool, "vila-nova", { hoje: "2026-12-02" });
  expect(c).toMatchObject({ nome: "Vila Nova", horarios: "Domingo, 06/12, às 18h: Culto da família" });
  expect(um.chamadas[0].inputs.slug).toBe("vila-nova");
  const nenhum = criarPoolFalso([[]]);
  expect(await publicas.porSlug(nenhum.pool, "nao-existe", { hoje: "2026-12-02" })).toBeNull();
});
