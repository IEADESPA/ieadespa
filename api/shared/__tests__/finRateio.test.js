// FASE 10, Financeiro, parte 8 (issue #125): a regra pura do RATEIO (shared/finRateio.js). Tela aprovada: rodada 21, "r21-rateio", opção 1
// (versão única, "Gostei ... do rateio, já vai para cada um, seu próprio centro de custo"). O rateio divide só os 60% da Geral, repasse por repasse
// (ele, 10/12/2026: "O rateio é por repasse, não do mês"): Presidente 30%, Tesouro Geral 60%, Convenção 10%; o dízimo do pastor sai dos 30% do
// Presidente (10% deles) e vai para a Convenção. Os 40% da congregação ficam com ela. Corrige-se com estorno, com o motivo. Dados de mentira.
const r = require("../finRateio");

const c = (reais) => Math.round(reais * 100);

describe("os 60% da Geral de cada repasse (ele, 10/12/2026: o rateio é por repasse, não do mês)", () => {
  test("os 60% do que o repasse trouxe (os dízimos e as ofertas lançados no período dele)", () => {
    // o desenho (r21-rateio, a congregação): Vila Nova, 01 a 10/11 trouxe R$ 4.990,00 → R$ 2.994,00; 11 a 20/11 trouxe R$ 5.000,00 → R$ 3.000,00
    expect(r.parteDoRepasse({ antes: 0, trouxe: c(4990) })).toBe(c(2994));
    expect(r.parteDoRepasse({ antes: c(4990), trouxe: c(5000) })).toBe(c(3000));
    expect(r.parteDoRepasse({ antes: c(4990), trouxe: 0 })).toBe(0);
  });
  test("a soma dos repasses do mês é a parte da Geral do relatório que fecha, ao centavo (o arredondamento não sobra nem falta)", () => {
    const RP = require("../finRepasses");
    for (const trouxe of [[1, 1, 1], [5, 5, 5, 5], [333, 333, 334], [c(1000.01), c(0.03), c(2500.55), 7], [c(4990), c(5000)], [0, c(10), 0]]) {
      let antes = 0, soma = 0;
      for (const t of trouxe) { const p = r.parteDoRepasse({ antes, trouxe: t }); expect(p).toBeGreaterThanOrEqual(0); soma += p; antes += t; }
      expect(soma).toBe(RP.fechamentoDoMes(antes).parteGeral);
    }
  });
  test("o que não é centavo inteiro não se calcula", () => {
    for (const x of [-1, 1.5, NaN, "100", null]) {
      expect(() => r.parteDoRepasse({ antes: 0, trouxe: x })).toThrow();
      expect(() => r.parteDoRepasse({ antes: x, trouxe: 0 })).toThrow();
    }
  });
});

describe("a divisão dos 60% da Geral", () => {
  test("os números do desenho (r21-rateio, página 2): cada repasse dividido em Presidente, Tesouro Geral e Convenção", () => {
    // Cidade Jardim: os 60% R$ 2.160,00 → Presidente 583,20 (648,00 − 64,80), Tesouro Geral 1.296,00, Convenção 280,80 (216,00 + 64,80)
    expect(r.dividir(c(2160))).toEqual({ presidente: c(583.2), dizimoPastor: c(64.8), tesouro: c(1296), fundo: c(216), convencao: c(280.8) });
    // Congregação Sede: 5.916,00 → 1.597,32; 3.549,60; 769,08
    const sede = r.dividir(c(5916));
    expect([sede.presidente, sede.tesouro, sede.convencao]).toEqual([c(1597.32), c(3549.6), c(769.08)]);
    // Canaã: 588,00 → 158,76; 352,80; 76,44
    const canaa = r.dividir(c(588));
    expect([canaa.presidente, canaa.tesouro, canaa.convencao]).toEqual([c(158.76), c(352.8), c(76.44)]);
  });
  test("a soma das partes é sempre os 60% inteiros: o centavo que sobra do arredondamento fica no Tesouro Geral", () => {
    for (const g of [1, 2, 3, 7, 99, 101, 333, 1001, 12345, 99999, 123457, 1000001]) {
      const d = r.dividir(g);
      expect(d.presidente + d.dizimoPastor + d.tesouro + d.fundo).toBe(g);
      expect(d.convencao).toBe(d.fundo + d.dizimoPastor);
      for (const v of [d.presidente, d.dizimoPastor, d.tesouro, d.fundo]) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
    }
    // R$ 0,03: os 30% (0,009) arredondam para 0,01; o dízimo do pastor (0,001) para 0; os 10% (0,003) para 0; o Tesouro Geral fica com 0,02
    expect(r.dividir(3)).toEqual({ presidente: 1, dizimoPastor: 0, tesouro: 2, fundo: 0, convencao: 0 });
  });
  test("o meio centavo sobe, como no fechamento do repasse", () => {
    // 0,05 × 30% = 0,015 → 0,02; o dízimo do pastor: 10% de 0,02 = 0,002 → 0
    expect(r.dividir(5).presidente + r.dividir(5).dizimoPastor).toBe(2);
    // 1,05 × 10% = 0,105 → 0,11
    expect(r.dividir(105).fundo).toBe(11);
  });
  test("o zero e o que não é centavo inteiro não se dividem", () => {
    expect(r.dividir(0)).toEqual({ presidente: 0, dizimoPastor: 0, tesouro: 0, fundo: 0, convencao: 0 });
    for (const x of [-1, 1.5, NaN, "100", null, undefined]) expect(() => r.dividir(x)).toThrow();
  });
  test("o total de um rateio é a soma das linhas (não se divide o total de novo)", () => {
    const linhas = [c(2160), c(990), c(5916), c(2370), c(1440), c(990), c(3000), c(588)].map((g) => ({ parteGeral: g, ...r.dividir(g) }));
    const t = r.somar(linhas);
    expect(t.parteGeral).toBe(c(17454));
    expect(t.presidente + t.dizimoPastor + t.tesouro + t.fundo).toBe(c(17454));
    expect(t.convencao).toBe(t.fundo + t.dizimoPastor);
    // o desenho divide o total: Presidente 4.712,58, Tesouro Geral 10.472,40, Convenção 2.269,02; pela soma das linhas dá igual aqui
    expect([t.presidente, t.tesouro, t.convencao]).toEqual([c(4712.58), c(10472.4), c(2269.02)]);
    expect(r.somar([])).toEqual({ parteGeral: 0, presidente: 0, dizimoPastor: 0, tesouro: 0, fundo: 0, convencao: 0 });
  });
  test("os percentuais (os Parâmetros que ele deu em 19/11/2026)", () => {
    expect(r.PERCENTUAIS).toEqual({ presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 });
  });
  test("as partes de cada repasse viram os movimentos do livro de cada centro (o zero não vira movimento)", () => {
    expect(r.movimentosDaDivisao(r.dividir(c(2160)))).toEqual([
      { parte: "PRESIDENTE", centro: "GERAL_PRESIDENTE", valor: c(583.2) },
      { parte: "TESOURO", centro: "GERAL_TESOURO", valor: c(1296) },
      { parte: "FUNDO", centro: "GERAL_CONVENCAO", valor: c(216) },
      { parte: "DIZIMO_PASTOR", centro: "GERAL_CONVENCAO", valor: c(64.8) }
    ]);
    expect(r.movimentosDaDivisao(r.dividir(3))).toEqual([{ parte: "PRESIDENTE", centro: "GERAL_PRESIDENTE", valor: 1 }, { parte: "TESOURO", centro: "GERAL_TESOURO", valor: 2 }]);
  });
});

describe("ratear: o que a Tesouraria Geral marcou", () => {
  const CAND = new Map([[11, { id: 11 }], [12, { id: 12 }], [13, { id: 13 }]]);
  const v = (d) => r.validarRatear(d, { candidatos: CAND });
  test("os repasses marcados, cada um uma vez, na ordem", () => {
    expect(v({ repasses: [12, 11] })).toEqual({ ok: true, repasses: [12, 11] });
    expect(v({ repasses: [13] })).toEqual({ ok: true, repasses: [13] });
  });
  test("nada marcado, o que não é lista e o número quebrado são recusados", () => {
    expect(v({ repasses: [] })).toEqual({ ok: false, mensagem: "Marque o que vai ratear." });
    for (const x of [undefined, null, "11", 11, {}, [11, 11], [0], [-1], [1.5], ["11"], [2 ** 40]]) {
      const res = v({ repasses: x });
      expect(res.ok).toBe(false);
      expect(res.mensagem).toBeTruthy();
    }
    expect(v({ repasses: [11, 11] })).toEqual({ ok: false, mensagem: "O mesmo repasse veio duas vezes: confira a lista." });
  });
  test("o que já foi rateado (ou que não é um fechamento conferido) mudou: a tela confere a lista de novo", () => {
    expect(v({ repasses: [11, 99] })).toEqual({ ok: false, conflito: true, mensagem: "Um dos repasses marcados já foi rateado ou mudou. Confira a lista de novo." });
  });
  test("no máximo 500 de uma vez", () => {
    const muitos = new Map(Array.from({ length: 501 }, (_, i) => [i + 1, { id: i + 1 }]));
    expect(r.validarRatear({ repasses: [...muitos.keys()] }, { candidatos: muitos })).toEqual({ ok: false, mensagem: "No máximo 500 repasses num rateio." });
  });
});

describe("estornar: corrigir com estorno, com o motivo", () => {
  const LINHAS = new Map([[5, { id: 5, estornado: false }], [6, { id: 6, estornado: false }], [7, { id: 7, estornado: true }]]);
  const v = (d) => r.validarEstorno(d, { linhas: LINHAS });
  test("as linhas escolhidas do rateio e o motivo", () => {
    expect(v({ linhas: [6, 5], motivo: "  Peniel: R$ 90,00 digitados a mais " })).toEqual({ ok: true, linhas: [6, 5], motivo: "Peniel: R$ 90,00 digitados a mais" });
  });
  test("sem motivo, sem linha e a linha de outro rateio não passam", () => {
    expect(v({ linhas: [5], motivo: "  " })).toEqual({ ok: false, mensagem: "Diga o motivo do estorno." });
    expect(v({ linhas: [5] })).toEqual({ ok: false, mensagem: "Diga o motivo do estorno." });
    expect(v({ linhas: [], motivo: "x" })).toEqual({ ok: false, mensagem: "Marque o que vai estornar." });
    expect(v({ linhas: [5, 5], motivo: "x" }).ok).toBe(false);
    expect(v({ linhas: [99], motivo: "x" })).toEqual({ naoExiste: true });
    expect(v({ linhas: "5", motivo: "x" }).ok).toBe(false);
    expect(v({ linhas: [5], motivo: "x".repeat(301) })).toEqual({ ok: false, mensagem: "O motivo passa de 300 letras." });
  });
  test("a linha já estornada não se estorna de novo", () => {
    expect(v({ linhas: [5, 7], motivo: "x" })).toEqual({ ok: false, conflito: true, mensagem: "Uma das linhas já foi estornada. Confira o rateio de novo." });
  });
});

describe("o período da página 1 (os repasses conferidos no período e ainda não rateados)", () => {
  const HOJE = "2027-02-05";
  test("sem período: hoje", () => {
    expect(r.lerPeriodo({}, HOJE)).toEqual({ ok: true, de: HOJE, ate: HOJE });
  });
  test("de e até, dentro de um ano, nunca depois de hoje", () => {
    expect(r.lerPeriodo({ de: "2027-01-31", ate: "2027-02-05" }, HOJE)).toEqual({ ok: true, de: "2027-01-31", ate: "2027-02-05" });
    expect(r.lerPeriodo({ de: "2027-02-01" }, HOJE)).toEqual({ ok: true, de: "2027-02-01", ate: HOJE });
    expect(r.lerPeriodo({ de: "2027-02-06", ate: "2027-02-06" }, HOJE)).toEqual({ ok: false, mensagem: "Depois de hoje: confira o período." });
    expect(r.lerPeriodo({ de: "2027-02-04", ate: "2027-02-01" }, HOJE)).toEqual({ ok: false, mensagem: "O começo vem depois do fim: confira o período." });
    expect(r.lerPeriodo({ de: "2026-01-01", ate: "2027-02-05" }, HOJE)).toEqual({ ok: false, mensagem: "No máximo um ano de cada vez." });
    for (const x of ["2027-02-30", "05/02/2027", "ontem", "2027-2-5"]) expect(r.lerPeriodo({ de: x }, HOJE)).toEqual({ ok: false, mensagem: "Confira o período." });
  });
});

describe("os textos", () => {
  test("o número do rateio, por ano", () => {
    expect(r.numeroDoRateio(2027, 1)).toBe("R-2027-0001");
    expect(r.numeroDoRateio(2026, 412)).toBe("R-2026-0412");
    expect(r.numeroDoRateio(2027, 12345)).toBe("R-2027-12345");
  });
  test("a descrição do movimento no livro do centro: o rateio, a congregação e o período do repasse", () => {
    expect(r.descricaoDoMovimento({ parte: "PRESIDENTE", numero: "R-2027-0003", congregacao: "Vila Nova", periodo: "11 a 20/01" }))
      .toBe("Rateio R-2027-0003 · Vila Nova, 11 a 20/01");
    expect(r.descricaoDoMovimento({ parte: "DIZIMO_PASTOR", numero: "R-2027-0003", congregacao: "Vila Nova", periodo: "11 a 20/01" }))
      .toBe("Dízimo do pastor · rateio R-2027-0003 · Vila Nova, 11 a 20/01");
    expect(r.descricaoDoMovimento({ parte: "FUNDO", numero: "R-2027-0003", congregacao: "Vila Nova", periodo: "11 a 20/01" }))
      .toBe("Fundo convencional · rateio R-2027-0003 · Vila Nova, 11 a 20/01");
  });
  test("o que não aparece na página 1: os repasses a conferir e as congregações que ainda não mandaram repasse no mês", () => {
    expect(r.naoAparecem({ aConferir: ["Monte Hermon"], semRepasse: 22, mes: "2027-01-01" }))
      .toBe("Monte Hermon (repasse a conferir), as 22 que ainda não mandaram repasse de janeiro e os departamentos e secretarias (caixas próprios).");
    expect(r.naoAparecem({ aConferir: [], semRepasse: 1, mes: "2027-01-01" }))
      .toBe("a 1 que ainda não mandou repasse de janeiro e os departamentos e secretarias (caixas próprios).");
    expect(r.naoAparecem({ aConferir: ["Betel", "Peniel"], semRepasse: 0, mes: "2027-01-01" }))
      .toBe("Betel e Peniel (repasses a conferir) e os departamentos e secretarias (caixas próprios).");
    expect(r.naoAparecem({ aConferir: ["A", "B", "C", "D", "E"], semRepasse: 0, mes: "2027-01-01" }))
      .toBe("A, B, C e mais 2 (repasses a conferir) e os departamentos e secretarias (caixas próprios).");
    expect(r.naoAparecem({ aConferir: [], semRepasse: 0, mes: "2027-01-01" })).toBe("os departamentos e secretarias (caixas próprios).");
  });
});

describe("as mensagens e o último estorno", () => {
  test("a mensagem do rateio feito", () => {
    expect(r.mensagemDoRateio({ numero: "R-2027-0003", total: c(17454), n: 8 }))
      .toBe("Rateio R-2027-0003 feito: os 60% de 8 repasses, R$ 17.454,00, foram para o Presidente, o Tesouro Geral e a Convenção.");
    expect(r.mensagemDoRateio({ numero: "R-2027-0004", total: c(588), n: 1 }))
      .toBe("Rateio R-2027-0004 feito: os 60% de 1 repasse, R$ 588,00, foram para o Presidente, o Tesouro Geral e a Convenção.");
  });
  test("a mensagem do estorno", () => {
    expect(r.mensagemDoEstorno({ numero: "R-2027-0003", n: 1 }))
      .toBe("Estornada 1 linha do rateio R-2027-0003, com o motivo. O repasse volta para a lista do que ratear.");
    expect(r.mensagemDoEstorno({ numero: "R-2027-0003", n: 3 }))
      .toBe("Estornadas 3 linhas do rateio R-2027-0003, com o motivo. Os repasses voltam para a lista do que ratear.");
  });
  test("o último estorno (a caixa da página 2): o dia, a congregação, o motivo e quem", () => {
    expect(r.ultimoEstornoTexto({ dia: "2027-01-12", congregacao: "Peniel", motivo: "R$ 90,00 digitados a mais", quem: "Tesoureiro de Teste" }))
      .toBe("12/01, Peniel · R$ 90,00 digitados a mais · Tesoureiro de Teste, com o motivo");
    expect(r.ultimoEstornoTexto({ dia: "2027-01-12", congregacao: "Peniel", motivo: "x", quem: null })).toBe("12/01, Peniel · x");
  });
  test("o mês do 'Não aparecem': o do fim do período (os repasses dele vão chegando)", () => {
    expect(r.mesDoPeriodo("2027-02-10")).toBe("2027-02-01");
    expect(r.mesDoPeriodo("2027-01-01")).toBe("2027-01-01");
  });
});

// #159 (16/12/2026): o acerto da reabertura sai dos 3 centros da Geral (ou entra neles) na proporção do rateio, no dia do novo fechamento
describe("#159: o acerto da reabertura nos 3 centros da Geral", () => {
  test("a parte da Geral que caiu R$ 60,00 (o exemplo do plano): Presidente − 16,20, Tesouro Geral − 36,00, Convenção − 7,80", () => {
    expect(r.movimentosDoAcerto(-c(60))).toEqual([
      { centro: "GERAL_PRESIDENTE", valor: -c(16.2) }, { centro: "GERAL_TESOURO", valor: -c(36) }, { centro: "GERAL_CONVENCAO", valor: -c(7.8) }]);
  });
  test("a parte que subiu entra nos centros; o centavo do arredondamento fica no Tesouro Geral; sem diferença, nada", () => {
    expect(r.movimentosDoAcerto(c(60))).toEqual([
      { centro: "GERAL_PRESIDENTE", valor: c(16.2) }, { centro: "GERAL_TESOURO", valor: c(36) }, { centro: "GERAL_CONVENCAO", valor: c(7.8) }]);
    expect(r.movimentosDoAcerto(-1)).toEqual([{ centro: "GERAL_TESOURO", valor: -1 }]);
    expect(r.movimentosDoAcerto(0)).toEqual([]);
    for (const d of [-123457, -3, 7, 99999]) expect(r.movimentosDoAcerto(d).reduce((t, m) => t + m.valor, 0)).toBe(d);
  });
});
