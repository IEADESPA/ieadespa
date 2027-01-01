// O consolidado dos relatórios aceitos (#194; r39-consolidado e as observações da aprovação de 18/12/2026).
const C = require("../depConsolidado");
const linha = (x) => ({ mes: "2027-02", departamentoId: 2, sigla: "UMADESPA", departamento: "UMADESPA", congregacaoId: 1, congregacao: "Vila Nova", areaId: 2, area: "Área 2",
  emComunhao: 31, semComunhao: 2, congregados: 7, casas: 12, evangelizados: 9, integracao: 3, eventosLocal: 2, eventosArea: 1, eventosGeral: 1, presentes: 0, aulas: 0, total: 20000, geral: 5000, local: 15000, ...x });

test("as pessoas são a soma das três situações; os cultos são os eventos locais, cada um de uma congregação só", () => {
  const L = [linha(), linha({ congregacaoId: 2, congregacao: "Monte Sião", eventosLocal: 4, eventosArea: 0, eventosGeral: 0 })];
  expect(C.somar(L)).toMatchObject({ relatorios: 2, pessoas: 80, emComunhao: 62, semComunhao: 4, congregados: 14, cultos: 6, casas: 24, evangelizados: 18, integracao: 6, total: 40000, geral: 10000, local: 30000 });
  expect(C.somar([])).toMatchObject({ relatorios: 0, pessoas: 0, cultos: 0, idasArea: 0, idasGeral: 0 });
});
test("o mesmo evento da área informado por 5 congregações nunca vira 5 cultos: são 5 idas ao evento", () => {
  const L = [1, 2, 3, 4, 5].map((n) => linha({ congregacaoId: n, congregacao: `Congregação ${n}`, eventosLocal: 0, eventosArea: 1, eventosGeral: 1 }));
  const c = C.consolidar({ agora: L, antes: [], nivel: "area" });
  expect(c.agora).toMatchObject({ cultos: 0, idasArea: 5, idasGeral: 5 });
  expect(c.porCongregacao[0].agora).toMatchObject({ cultos: 0, idasArea: 1 });
});
test("as partes somam o total, e cada uma vem com o mês anterior ao lado", () => {
  const agora = [linha(), linha({ departamentoId: 3, sigla: "USADESPA", emComunhao: 10 }), linha({ congregacaoId: 2, congregacao: "Monte Sião", areaId: 1, area: "Área 1" })];
  const antes = [linha({ mes: "2027-01", emComunhao: 30 })];
  const c = C.consolidar({ agora, antes, nivel: "geral" });
  for (const k of ["porDepartamento", "porCongregacao", "porArea"]) expect(c[k].reduce((s, x) => s + x.agora.pessoas, 0)).toBe(c.agora.pessoas);
  expect(c.porDepartamento.map((x) => x.nome)).toEqual(["UMADESPA", "USADESPA"]);
  expect(c.porDepartamento[0].antes.emComunhao).toBe(30);
  // sem relatório aceito no mês anterior é "sem dado", nunca zero
  expect(c.porDepartamento[1].antes).toBe(null);
  expect(c.porArea.find((x) => x.nome === "Área 1").congregacoes).toBe(1);
  expect(C.consolidar({ agora, antes: [], nivel: "geral" }).antes).toBe(null);
});
test("o nível da vista: uma congregação, uma área ou o campo", () => {
  expect(C.nivelDaVista([{ id: 1, areaId: 2 }])).toBe("congregacao");
  expect(C.nivelDaVista([{ id: 1, areaId: 2 }, { id: 2, areaId: 2 }])).toBe("area");
  expect(C.nivelDaVista([{ id: 1, areaId: 2 }, { id: 2, areaId: 1 }])).toBe("geral");
  expect(C.nivelDaVista([{ id: 1, areaId: 0 }, { id: 2, areaId: 0 }])).toBe("geral");
});
test("a EBD: a média de presentes por aula, congregação por congregação", () => {
  expect(C.somar([linha({ presentes: 185, aulas: 3 }), linha({ presentes: 40, aulas: 4 }), linha({ presentes: 0, aulas: 0 })]).presentesEmMedia).toBe(72);
});
