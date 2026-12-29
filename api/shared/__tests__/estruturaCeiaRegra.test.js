// FASE 10, módulo 3 (Estrutura), r36-agenda (08/12/2026) — a REGRA das ceias gerais (a observação dele sobre a r36: quantas por ano / a cada quantos meses,
// o dia da semana e a posição no mês): o dia de cada mês, os meses do ciclo, as datas que a regra gera (a movida e a tirada não voltam; a troca de regra
// recalcula só as futuras), o domingo que fica sem a ceia local, a validação e a frase da regra.
const R = require("../estruturaCeiaRegra");

describe("o dia da ceia geral num mês", () => {
  test("o sábado antes do último domingo (o padrão aprovado): quando o mês acaba num sábado, é o da semana anterior", () => {
    expect(R.diaNoMes(2027, 2, 6, "ANTES_ULTIMO")).toBe("2027-02-27");
    expect(R.diaNoMes(2027, 5, 6, "ANTES_ULTIMO")).toBe("2027-05-29");
    expect(R.diaNoMes(2027, 8, 6, "ANTES_ULTIMO")).toBe("2027-08-28");
    expect(R.diaNoMes(2027, 11, 6, "ANTES_ULTIMO")).toBe("2027-11-27");
    expect(R.diaNoMes(2027, 7, 6, "ANTES_ULTIMO")).toBe("2027-07-24");
  });
  test("o 1º, o 2º, o 4º e o último daquele dia da semana", () => {
    expect(R.diaNoMes(2027, 2, 6, "PRIMEIRO")).toBe("2027-02-06");
    expect(R.diaNoMes(2027, 5, 6, "SEGUNDO")).toBe("2027-05-08");
    expect(R.diaNoMes(2027, 5, 6, "QUARTO")).toBe("2027-05-22");
    expect(R.diaNoMes(2027, 7, 6, "ULTIMO")).toBe("2027-07-31");
    expect(R.diaNoMes(2027, 2, 3, "PRIMEIRO")).toBe("2027-02-03");
    expect(R.diaNoMes(2027, 8, 0, "ANTES_ULTIMO")).toBe("2027-08-22");
  });
});

describe("os meses do ciclo", () => {
  const regra = { porAno: 4, mesInicial: 2 };
  test("4 por ano desde fevereiro: fevereiro, maio, agosto e novembro, passando o ano", () => {
    expect(R.mesesDoCiclo(regra, "2026-12-08", "2027-12-31")).toEqual(["2027-02-01", "2027-05-01", "2027-08-01", "2027-11-01"]);
    expect(R.mesesDoCiclo(regra, "2026-11-01", "2027-03-01")).toEqual(["2026-11-01", "2027-02-01"]);
  });
  test("todo mês, 2 por ano e 1 por ano", () => {
    expect(R.mesesDoCiclo({ porAno: 12, mesInicial: 1 }, "2027-01-15", "2027-04-01")).toEqual(["2027-01-01", "2027-02-01", "2027-03-01", "2027-04-01"]);
    expect(R.mesesDoCiclo({ porAno: 2, mesInicial: 3 }, "2027-01-01", "2028-12-31")).toEqual(["2027-03-01", "2027-09-01", "2028-03-01", "2028-09-01"]);
    expect(R.mesesDoCiclo({ porAno: 1, mesInicial: 12 }, "2027-01-01", "2028-12-31")).toEqual(["2027-12-01", "2028-12-01"]);
  });
});

describe("as datas que a regra gera", () => {
  const regra = { regraId: 5, porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO" };
  const HOJE = "2026-12-08";
  test("do zero: as 4 do ano que vem", () => {
    expect(R.gerarCeias(regra, [], HOJE, "2027-12-31")).toEqual([
      { mes: "2027-02-01", sabado: "2027-02-27" }, { mes: "2027-05-01", sabado: "2027-05-29" },
      { mes: "2027-08-01", sabado: "2027-08-28" }, { mes: "2027-11-01", sabado: "2027-11-27" }]);
  });
  test("a que já existe (movida ou tirada) não volta; o mês com uma ceia ativa (marcada à mão) fica como está", () => {
    const existentes = [
      { regraId: 5, mes: "2027-02-01", sabado: "2027-02-20", ativa: true, trocada: false },   // movida uma semana antes
      { regraId: 5, mes: "2027-05-01", sabado: "2027-05-29", ativa: false, trocada: false },  // tirada
      { regraId: null, mes: null, sabado: "2027-08-07", ativa: true, trocada: false }         // marcada à mão em agosto
    ];
    expect(R.gerarCeias(regra, existentes, HOJE, "2027-12-31")).toEqual([{ mes: "2027-11-01", sabado: "2027-11-27" }]);
  });
  test("a regra nova: a data que você tirou fica tirada; a que a troca de regra desmarcou dá lugar à nova; o dia que já passou não entra", () => {
    const nova = { regraId: 6, porAno: 6, mesInicial: 1, diaSemana: 6, posicao: "ULTIMO" };
    const existentes = [
      { regraId: 5, mes: "2027-05-01", sabado: "2027-05-29", ativa: false, trocada: false },  // tirada à mão
      { regraId: 5, mes: "2027-03-01", sabado: "2027-03-27", ativa: false, trocada: true }    // desmarcada pela troca
    ];
    expect(R.gerarCeias(nova, existentes, "2027-01-30", "2027-07-31").map((x) => x.sabado)).toEqual(["2027-03-27", "2027-07-31"]);
  });
  test("a data mudada para outro mês continua valendo pelo mês dela: a regra nova não marca outra ceia geral naquele mês", () => {
    const nova = { regraId: 6, porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "PRIMEIRO" };
    const existentes = [{ regraId: 5, mes: "2027-02-01", sabado: "2027-03-13", ativa: true, trocada: false }]; // a de fevereiro, mudada para março
    expect(R.gerarCeias(nova, existentes, HOJE, "2027-05-31").map((x) => x.sabado)).toEqual(["2027-05-01"]);
  });
});

describe("o domingo sem a ceia local", () => {
  test("o último domingo logo depois da ceia geral (até 6 dias depois, ou no mesmo dia)", () => {
    expect(R.domingoSemCeiaLocal("2027-02-27")).toBe("2027-02-28");
    expect(R.domingoSemCeiaLocal("2027-02-24")).toBe("2027-02-28");
    expect(R.domingoSemCeiaLocal("2027-02-28")).toBe("2027-02-28");
  });
  test("se o domingo seguinte não é o último do mês, a ceia local continua (null)", () => {
    expect(R.domingoSemCeiaLocal("2027-07-31")).toBeNull();
    expect(R.domingoSemCeiaLocal("2027-02-06")).toBeNull();
  });
});

describe("a validação da regra", () => {
  const boa = { porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO", hora: "19:00", onde: " Na Sede " };
  test("a regra certa passa (o lugar sem espaços nas pontas)", () => {
    expect(R.validarRegra(boa)).toEqual({ dados: { porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO", hora: "19:00", onde: "Na Sede" } });
  });
  test.each([
    [{ porAno: 5 }], [{ porAno: "4" }], [{ mesInicial: 0 }], [{ mesInicial: 13 }], [{ diaSemana: 7 }], [{ diaSemana: -1 }], [{ posicao: "QUINTO" }],
    [{ hora: "25:00" }], [{ hora: "19h" }], [{ onde: "" }], [{ onde: "x".repeat(81) }], [{ onde: "Sede\u202E" }]
  ])("lixo: erro (%j)", (troca) => {
    expect(R.validarRegra({ ...boa, ...troca }).erro).toEqual(expect.any(String));
  });
  test("sem corpo ou com uma lista: erro", () => {
    expect(R.validarRegra(null).erro).toBe("Pedido inválido.");
    expect(R.validarRegra([boa]).erro).toBe("Pedido inválido.");
  });
});

describe("a frase da regra", () => {
  test("o padrão aprovado e as outras", () => {
    expect(R.descreverRegra(R.PADRAO)).toBe("4 por ano, a cada 3 meses, desde fevereiro · no sábado antes do último domingo · às 19h, na Sede");
    expect(R.descreverRegra({ ...R.PADRAO, porAno: 12, posicao: "ULTIMO" })).toBe("todo mês · no último sábado · às 19h, na Sede");
    expect(R.descreverRegra({ ...R.PADRAO, porAno: 1, mesInicial: 12, diaSemana: 5, posicao: "PRIMEIRO", hora: "19:30" }))
      .toBe("1 por ano, em dezembro · na 1ª sexta-feira · às 19h30, na Sede");
    expect(R.nomeDoDia("2027-02-27")).toBe("sábado");
    expect(R.nomeDoDia("2027-02-24")).toBe("quarta-feira");
  });
});
