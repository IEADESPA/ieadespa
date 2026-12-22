// A regra do dinheiro dos relatórios dos departamentos (#194; r39 aprovada em 18/12/2026): é só conta. Os exemplos são os do desenho.
const D = require("../depDinheiro");

const UMA = { mensalidade: 1000, tipo: "PERCENTUAL", percentual: 2500, valorPorContribuinte: null };

describe("a conta do mês", () => {
  test("UMADESPA de Vila Nova: 14 × R$ 10,00 + R$ 60,00 = R$ 200,00; 25% = R$ 50,00 para a Geral; R$ 150,00 no local", () => {
    expect(D.contaDoMes({ entradas: 6000, contribuintes: 14, regra: UMA })).toEqual({ mensalidades: 14000, total: 20000, geral: 5000, local: 15000, semRegra: false });
  });
  test("por contribuinte: R$ 5,00 de cada um dos 14 vai para a Geral", () => {
    expect(D.contaDoMes({ entradas: 0, contribuintes: 14, regra: { mensalidade: 1000, tipo: "POR_CONTRIBUINTE", valorPorContribuinte: 500 } }))
      .toEqual({ mensalidades: 14000, total: 14000, geral: 7000, local: 7000, semRegra: false });
  });
  test("tudo fica no local (a EBD)", () => {
    expect(D.contaDoMes({ entradas: 12345, contribuintes: 0, regra: { mensalidade: 0, tipo: "TUDO_NO_LOCAL" } })).toMatchObject({ geral: 0, local: 12345 });
  });
  test("a Geral mais o local é sempre o total, em qualquer centavo e porcentagem", () => {
    for (const entradas of [1, 2, 3, 99, 101, 3333, 1000001]) for (const percentual of [1, 3333, 5000, 6667, 10000]) {
      const x = D.contaDoMes({ entradas, contribuintes: 0, regra: { mensalidade: 0, tipo: "PERCENTUAL", percentual } });
      expect(x.geral + x.local).toBe(entradas);
      expect(Number.isInteger(x.geral)).toBe(true);
      expect(x.local).toBeGreaterThanOrEqual(0);
    }
  });
  test("sem a regra cadastrada: com dinheiro não há divisão (não se inventa); sem dinheiro, tudo é zero", () => {
    expect(D.contaDoMes({ entradas: 500, contribuintes: 0, regra: null })).toEqual({ mensalidades: 0, total: 500, geral: null, local: null, semRegra: true });
    expect(D.contaDoMes({ entradas: 0, contribuintes: 3, regra: null })).toMatchObject({ total: 0, geral: null, semRegra: true });
    expect(D.contaDoMes({ entradas: 0, contribuintes: 0, regra: null })).toEqual({ mensalidades: 0, total: 0, geral: 0, local: 0, semRegra: false });
  });
});

describe("a regra que a Secretaria Geral cadastra", () => {
  const ok = (d) => D.lerRegra(d);
  test("as três formas", () => {
    expect(ok({ tipo: "PERCENTUAL", percentual: "25", mensalidade: "10,00" })).toEqual({ ok: true, regra: UMA });
    expect(ok({ tipo: "PERCENTUAL", percentual: "33,33" }).regra).toMatchObject({ mensalidade: 0, percentual: 3333 });
    expect(ok({ tipo: "POR_CONTRIBUINTE", valorPorContribuinte: "5,00", mensalidade: "10,00" }).regra).toEqual({ mensalidade: 1000, tipo: "POR_CONTRIBUINTE", percentual: null, valorPorContribuinte: 500 });
    expect(ok({ tipo: "TUDO_NO_LOCAL" }).regra).toEqual({ mensalidade: 0, tipo: "TUDO_NO_LOCAL", percentual: null, valorPorContribuinte: null });
  });
  test.each([
    [{}], [{ tipo: "toString" }], [{ tipo: "PERCENTUAL" }], [{ tipo: "PERCENTUAL", percentual: "0" }], [{ tipo: "PERCENTUAL", percentual: "100,01" }],
    [{ tipo: "PERCENTUAL", percentual: "25,123" }], [{ tipo: "PERCENTUAL", percentual: "-5" }], [{ tipo: "PERCENTUAL", percentual: ["25"] }],
    [{ tipo: "PERCENTUAL", percentual: "25", mensalidade: "-1" }], [{ tipo: "POR_CONTRIBUINTE", mensalidade: "10,00" }],
    [{ tipo: "POR_CONTRIBUINTE", valorPorContribuinte: "10,01", mensalidade: "10,00" }], [{ tipo: "POR_CONTRIBUINTE", valorPorContribuinte: "5,00" }]
  ])("recusa %j com uma mensagem", (d) => {
    const r = ok(d);
    expect(r.ok).toBe(false);
    expect(r.mensagem.length).toBeGreaterThan(10);
  });
  test("por extenso, como a tela mostra", () => {
    expect(D.textoDaRegra(UMA)).toBe("25% do total");
    expect(D.textoDaRegra({ tipo: "PERCENTUAL", percentual: 3333 })).toBe("33,33% do total");
    expect(D.textoDaRegra({ tipo: "POR_CONTRIBUINTE", valorPorContribuinte: 500 })).toBe("R$ 5,00 por contribuinte");
    expect(D.textoDaRegra({ tipo: "TUDO_NO_LOCAL" })).toBe("tudo fica no local");
    expect(D.textoDaRegra(null)).toBe(null);
  });
  test("a conta de cada parte, por extenso (a Tesouraria Geral confere por ela)", () => {
    const c = (destino, geral, regra, contribuintes = 0) => D.textoDaConta(destino, { total: 20000, geral, contribuintes, regra });
    expect(c("GERAL", 5000, { tipo: "PERCENTUAL", percentual: 2500 })).toBe("25% de R$ 200,00");
    expect(c("GERAL", 6000, { tipo: "POR_CONTRIBUINTE", valorPorContribuinte: 500 }, 12)).toBe("12 × R$ 5,00");
    expect(c("LOCAL", 5000, { tipo: "PERCENTUAL", percentual: 2500 })).toBe("R$ 200,00 − R$ 50,00 da Geral");
    expect(c("LOCAL", 0, { tipo: "TUDO_NO_LOCAL" })).toBe("R$ 200,00: tudo fica no local");
    expect(c("GERAL", 5000, null)).toBe("");
  });
});

describe("os comprovantes de uma parte", () => {
  const p = (x) => ({ id: 1, valor: null, situacao: "PENDENTE", valorVisto: null, ...x });
  test("a situação da parte", () => {
    expect(D.situacaoDaParte(0, [])).toBe("NAO_PRECISA");
    expect(D.situacaoDaParte(5000, [])).toBe("FALTA");
    expect(D.situacaoDaParte(5000, [p()])).toBe("PENDENTE");
    expect(D.situacaoDaParte(5000, [p({ situacao: "NAO_BATE", valorVisto: 4000 })])).toBe("NAO_BATE");
    expect(D.situacaoDaParte(5000, [p({ situacao: "CONFERIDO", valor: 5000 })])).toBe("CONFERIDO");
    // conferido só vale pela conta de agora
    expect(D.situacaoDaParte(6000, [p({ situacao: "CONFERIDO", valor: 5000 })])).toBe("FALTA");
  });
  test("um comprovante só vale a parte inteira", () => {
    expect(D.valoresParaLancar(5000, [p()])).toEqual({ ok: true, itens: [{ id: 1, valor: 5000 }] });
  });
  test("Monte Sião: a conta deu R$ 80,00 e o Pix foi de R$ 70,00; o que falta são R$ 10,00", () => {
    expect(D.valoresParaLancar(8000, [p({ valor: 7000 })]).ok).toBe(false);
    expect(D.valoresParaLancar(8000, [p({ valor: 7000 }), p({ id: 2 })])).toEqual({ ok: true, itens: [{ id: 1, valor: 7000 }, { id: 2, valor: 1000 }] });
  });
  test("não lança a mais: o conhecido maior que a parte, ou o que falta igual a zero", () => {
    expect(D.valoresParaLancar(7000, [p({ valor: 8000 })]).ok).toBe(false);
    expect(D.valoresParaLancar(7000, [p({ valor: 7000 }), p({ id: 2 })]).ok).toBe(false);
    expect(D.valoresParaLancar(7000, []).ok).toBe(false);
    expect(D.valoresParaLancar(7000, [p({ situacao: "NAO_BATE", valorVisto: 6000 })]).ok).toBe(false);
  });
});
