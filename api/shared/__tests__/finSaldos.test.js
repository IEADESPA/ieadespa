// FASE 10, Financeiro, parte 7 (03/12/2026): a regra pura do SALDO DE CADA CONGREGAÇÃO NA GERAL (shared/finSaldos.js), tela r26
// "r26-saldo-congregacoes" op. 1 (versão única): um extrato por congregação, sem mês. Entra o Pix e a espécie entregue; cada repasse conferido
// tira só a parte da Geral dele (decisão de 11/12/2026: uma linha por repasse, no lugar da linha mensal do relatório); o saldo de abertura (r27)
// é a 1ª linha. Dados de mentira: o exemplo do próprio desenho (Vila Nova, novembro de 2026).
const s = require("../finSaldos");

const c = (reais) => Math.round(reais * 100);
// o extrato de Vila Nova do r26 (sem a conta de luz, que é a despesa congregacional da parte 8), com o saldo de abertura do r27 no lugar do
// "Já era de Vila Nova"
const VILA_NOVA = {
  abertura: { valor: c(2450), dia: "2027-01-01" },
  pix: [["2027-01-02", 800, 3], ["2027-01-05", 1000, 5], ["2027-01-08", 340, 1], ["2027-01-11", 400, 2], ["2027-01-12", 210, 1]]
    .map(([dia, v, n]) => ({ dia, valor: c(v), n })),
  entregas: [{ id: 7, dia: "2027-01-10", valor: c(2980), recibo: "2027-0007", quem: "Rute Santos" }],
  partes: []
};

describe("o dia de cada linha do extrato", () => {
  test.each([
    ["2026-11-10", "2026-11-10", "10/11"], ["2026-11-01", "2026-11-09", "01 a 09/11"], ["2027-01-11", "2027-01-12", "11 e 12/01"],
    ["2026-11-28", "2026-12-02", "28/11 a 02/12"], ["2026-11-30", "2026-12-01", "30/11 e 01/12"]
  ])("%s a %s → %s", (de, ate, t) => expect(s.diaTexto(de, ate)).toBe(t));
});

describe("o extrato de uma congregação, sem mês (o r26 e o r27)", () => {
  test("o saldo de abertura é a 1ª linha; os Pix seguidos viram uma linha; a espécie entregue entra com o recibo", () => {
    const e = s.extrato(VILA_NOVA);
    expect(e.linhas.map((l) => [l.dia, l.titulo, l.detalhe, l.valor, l.saldo])).toEqual([
      ["01/01", "Saldo anterior", "lançado pela Tesouraria Geral", c(2450), c(2450)],
      ["02 a 08/01", "Pix na conta geral", "9 Pix lançados", c(2140), c(4590)],
      ["10/01", "Espécie entregue", "recibo 2027-0007", c(2980), c(7570)],
      ["11 e 12/01", "Pix na conta geral", "3 Pix lançados", c(610), c(8180)]
    ]);
    expect(e.saldo).toBe(c(8180));
    expect(e.linhas[2].detalheLocal).toBe("Rute Santos · recibo 2027-0007");
    expect(e.linhas[0].tipo).toBe("abertura");
  });
  test("cada repasse conferido tira só a parte da Geral dele, numa linha no dia do aceite (decisão de 11/12/2026)", () => {
    const e = s.extrato({ abertura: null, pix: [{ dia: "2026-11-09", valor: c(2660), n: 9 }],
      entregas: [{ id: 3, dia: "2026-11-21", valor: c(1110), recibo: "2026-1191", quem: "Rute Santos" }],
      partes: [{ id: 3, dia: "2026-11-21", de: "2026-11-11", ate: "2026-11-20", recibo: "2026-1191", parteGeral: c(600) },
        { id: 4, dia: "2026-11-23", de: "2026-11-21", ate: "2026-11-21", recibo: "2026-1192", parteGeral: c(90.5) }] });
    expect(e.linhas.map((l) => [l.dia, l.titulo, l.detalhe, l.valor, l.saldo])).toEqual([
      ["09/11", "Pix na conta geral", "9 Pix lançados", c(2660), c(2660)], ["21/11", "Espécie entregue", "recibo 2026-1191", c(1110), c(3770)],
      ["21/11", "Parte da Geral · repasse 11 a 20/11", "recibo nº 2026-1191", -c(600), c(3170)],
      ["23/11", "Parte da Geral · repasse 21/11", "recibo nº 2026-1192", -c(90.5), c(3079.5)]
    ]);
    expect(e.linhas[2]).toMatchObject({ tipo: "parte", detalheLocal: "recibo nº 2026-1191" });
    expect(e.saldo).toBe(c(3079.5));
    expect(e.ultimo).toEqual({ tipo: "parte", dia: "2026-11-23", valor: -c(90.5) });
  });
  test("a parte da Geral de R$ 0,00 (o repasse só de espécie, sem lançamento no período) não faz linha", () => {
    const e = s.extrato({ abertura: null, pix: [], entregas: [{ id: 9, dia: "2026-11-30", valor: c(500), recibo: "2026-0009", quem: null }],
      partes: [{ id: 9, dia: "2026-11-30", de: "2026-11-21", ate: "2026-11-30", recibo: "2026-0009", parteGeral: 0 }] });
    expect(e.linhas.map((l) => l.tipo)).toEqual(["especie"]);
  });
  test("no mesmo dia: o Pix, depois a espécie, depois a parte da Geral (o repasse entrega e a Geral confere)", () => {
    const e = s.extrato({ abertura: null, pix: [{ dia: "2026-11-30", valor: c(100), n: 1 }],
      entregas: [{ id: 9, dia: "2026-11-30", valor: c(500), recibo: "2026-0009", quem: null }],
      partes: [{ id: 9, dia: "2026-11-30", de: "2026-11-21", ate: "2026-11-30", recibo: "2026-0009", parteGeral: c(360) }] });
    expect(e.linhas.map((l) => l.tipo)).toEqual(["pix", "especie", "parte"]);
    expect(e.linhas[1].detalheLocal).toBe("recibo 2026-0009");
  });
  test("o Pix depois da espécie começa outra linha, mesmo que seja do mesmo mês", () => {
    const e = s.extrato({ abertura: null, pix: [{ dia: "2026-11-02", valor: c(10), n: 1 }, { dia: "2026-11-12", valor: c(20), n: 2 }],
      entregas: [{ id: 1, dia: "2026-11-10", valor: c(50), recibo: "2026-0001", quem: "Ana" }], partes: [] });
    expect(e.linhas.map((l) => `${l.dia} ${l.titulo}`)).toEqual(["02/11 Pix na conta geral", "10/11 Espécie entregue", "12/11 Pix na conta geral"]);
    expect(e.linhas[2].detalhe).toBe("2 Pix lançados");
  });
  test("um Pix só: \"1 Pix lançado\"", () => {
    expect(s.extrato({ abertura: null, pix: [{ dia: "2026-11-02", valor: c(10), n: 1 }], entregas: [], partes: [] }).linhas[0].detalhe).toBe("1 Pix lançado");
  });
  test("o saldo de abertura negativo (devia) começa o extrato no vermelho", () => {
    const e = s.extrato({ abertura: { valor: -c(380), dia: "2027-01-01" }, pix: [], entregas: [], partes: [] });
    expect(e.linhas).toHaveLength(1);
    expect(e.saldo).toBe(-c(380));
  });
  test("sem nada: o extrato vazio e o saldo zero", () => {
    expect(s.extrato({ abertura: null, pix: [], entregas: [], partes: [] })).toEqual({ linhas: [], saldo: 0, ultimo: null });
  });
});

describe("a congregação na lista (o r26: a Geral e a área)", () => {
  const ext = (o) => s.extrato({ abertura: null, pix: [], entregas: [], partes: [], ...o });
  test("o último movimento: a parte da Geral de um repasse", () => {
    const i = s.itemDaLista({ id: 1, nome: "Vila Nova", extrato: ext({ pix: [{ dia: "2026-11-21", valor: c(20000), n: 9 }],
      partes: [{ id: 3, dia: "2026-12-03", de: "2026-11-21", ate: "2026-11-30", recibo: "2026-0461", parteGeral: c(9162) }] }), comEla: c(410), atrasado: false });
    expect(i).toEqual({ id: 1, nome: "Vila Nova", naGeral: c(20000) - c(9162), comEla: c(410), sub: "parte da Geral em 03/12", falta: false,
      ultimo: "03/12 · parte da Geral: − R$ 9.162,00", obs: "", ultimoDia: "2026-12-03" });
  });
  test("o Pix, a espécie e a abertura", () => {
    expect(s.itemDaLista({ id: 2, nome: "Monte Sião", extrato: ext({ pix: [{ dia: "2026-11-27", valor: c(100), n: 1 }, { dia: "2026-11-28", valor: c(200), n: 1 }] }),
      comEla: c(1150), atrasado: false })).toMatchObject({ sub: "Pix em 28/11", ultimo: "28/11 · Pix: + R$ 200,00" });
    // o último movimento é o Pix do ÚLTIMO dia (o r26: Monte Sião tem R$ 1.200,00 na Geral e "28/11 · Pix: + R$ 300,00"), não a linha do extrato
    // que junta os dias seguidos de Pix
    expect(s.itemDaLista({ id: 2, nome: "Monte Sião", extrato: ext({ pix: [{ dia: "2026-11-05", valor: c(900), n: 3 }, { dia: "2026-11-28", valor: c(300), n: 1 }] }),
      comEla: c(1150), atrasado: false })).toMatchObject({ naGeral: c(1200), sub: "Pix em 28/11", ultimo: "28/11 · Pix: + R$ 300,00", ultimoDia: "2026-11-28" });
    expect(s.itemDaLista({ id: 3, nome: "Canaã", extrato: ext({ entregas: [{ id: 1, dia: "2026-11-10", valor: c(3400), recibo: "2026-0412", quem: "Ana" }] }),
      comEla: 0, atrasado: false })).toMatchObject({ sub: "espécie em 10/11", ultimo: "10/11 · espécie entregue: + R$ 3.400,00" });
    expect(s.itemDaLista({ id: 4, nome: "Betel", extrato: ext({ abertura: { valor: -c(380), dia: "2027-01-01" } }), comEla: 0, atrasado: false }))
      .toMatchObject({ sub: "faltou: cobre com a espécie", falta: true, ultimo: "01/01 · saldo anterior: − R$ 380,00", obs: "faltou: cobre com a espécie" });
  });
  test("faltou (o saldo negativo): a linha de baixo e a observação dizem para cobrir com a espécie", () => {
    const i = s.itemDaLista({ id: 5, nome: "Bela Vista", extrato: ext({ pix: [{ dia: "2026-11-20", valor: c(100), n: 1 }],
      partes: [{ id: 4, dia: "2026-12-02", de: "2026-11-21", ate: "2026-11-30", recibo: "2026-0441", parteGeral: c(420) }] }), comEla: c(380), atrasado: true });
    expect(i).toMatchObject({ naGeral: -c(320), sub: "faltou: cobre com a espécie", falta: true, obs: "faltou: cobre com a espécie" });
  });
  test("o relatório atrasado em aberto (sem faltar)", () => {
    expect(s.itemDaLista({ id: 6, nome: "Boa Esperança", extrato: ext({ pix: [{ dia: "2026-12-01", valor: c(850), n: 2 }] }), comEla: c(640), atrasado: true }).obs)
      .toBe("relatório atrasado em aberto");
  });
  test("sem movimento nenhum", () => {
    expect(s.itemDaLista({ id: 7, nome: "Peniel", extrato: ext({}), comEla: 0, atrasado: false }))
      .toMatchObject({ naGeral: 0, sub: "nenhum movimento", ultimo: "—", obs: "", ultimoDia: "" });
  });
  test("a lista: o movimento mais novo primeiro; sem movimento, no fim; no empate, a ordem do servidor (o número, #332)", () => {
    const it = (nome, ultimoDia) => ({ nome, ultimoDia });
    expect(s.ordenarLista([it("Peniel", ""), it("Canaã", "2026-11-10"), it("Betel", ""), it("Vila Nova", "2026-12-03"), it("Bela Vista", "2026-12-03")])
      .map((x) => x.nome)).toEqual(["Vila Nova", "Bela Vista", "Canaã", "Peniel", "Betel"]);
  });
});

describe("os números do alto", () => {
  test("a Geral: a conta inteira, o que é das congregações e o que é da Geral (o r26)", () => {
    expect(s.numerosDaGeral({ dasCongregacoes: c(112870), nCongregacoes: 48, daGeral: c(73670) })).toEqual([
      { valor: c(186540), rotulo: "Conta geral e caixa", sub: "a conta na Cora e o caixa da Geral", tom: "" },
      { valor: c(112870), rotulo: "É das congregações", sub: "as 48 · a Geral não pode gastar", tom: "" },
      { valor: c(73670), rotulo: "É da Geral", sub: "o que a Geral pode usar", tom: "verde" }
    ]);
    expect(s.numerosDaGeral({ dasCongregacoes: 0, nCongregacoes: 1, daGeral: -c(10) })[1].sub).toBe("a única · a Geral não pode gastar");
    expect(s.numerosDaGeral({ dasCongregacoes: 0, nCongregacoes: 1, daGeral: -c(10) })[2].tom).toBe("verm");
  });
  test("a issue #86: o dinheiro dos departamentos e das secretarias está na conta geral, à parte (a Geral não gasta)", () => {
    const n = s.numerosDaGeral({ dasCongregacoes: c(112870), nCongregacoes: 48, daGeral: c(73670), dosDepartamentos: c(17100.5) });
    expect(n[0]).toEqual({ valor: c(186540) + c(17100.5), rotulo: "Conta geral e caixa", sub: "R$ 17.100,50 é dos departamentos e secretarias: a Geral não pode gastar", tom: "" });   // o texto do plano (M4 do portão)
    expect(n[1].valor).toBe(c(112870));
    expect(n[2]).toEqual({ valor: c(73670), rotulo: "É da Geral", sub: "o que a Geral pode usar", tom: "verde" });
    expect(s.numerosDaGeral({ dasCongregacoes: c(1), nCongregacoes: 1, daGeral: c(1), dosDepartamentos: 0 })[0].sub).toBe("a conta na Cora e o caixa da Geral");
    expect(s.numerosDaGeral({ dasCongregacoes: c(1), nCongregacoes: 1, daGeral: c(1), dosDepartamentos: -c(50) })[0])
      .toEqual({ valor: c(2) - c(50), rotulo: "Conta geral e caixa", sub: "os departamentos e secretarias devem R$ 50,00 à conta geral", tom: "" });   // o livro deles negativo: gastaram mais do que tinham
  });
  test("a área: o que é das congregações, a espécie com elas e o que falta cobrir (o r26)", () => {
    const itens = [{ nome: "Vila Nova", naGeral: c(9298), comEla: c(410) }, { nome: "Bela Vista", naGeral: -c(320), comEla: c(380) },
      { nome: "Canaã", naGeral: c(32682), comEla: c(1910) }];
    expect(s.numerosDaArea(itens, "As 12")).toEqual([
      { valor: c(41660), rotulo: "É das 12, na Geral", sub: "o que cada uma tem lá", tom: "" },
      { valor: c(2700), rotulo: "A entregar à Geral", sub: "espécie lançada, ainda sem recibo", tom: "" },
      { valor: -c(320), rotulo: "Falta cobrir", sub: "Bela Vista · cobre com a espécie", tom: "verm" }
    ]);
  });
  test("a área: duas faltando e nenhuma faltando", () => {
    expect(s.numerosDaArea([{ nome: "A", naGeral: -c(1), comEla: 0 }, { nome: "B", naGeral: -c(2), comEla: 0 }], "As 2")[2])
      .toEqual({ valor: -c(3), rotulo: "Falta cobrir", sub: "2 congregações · cobrem com a espécie", tom: "verm" });
    expect(s.numerosDaArea([{ nome: "A", naGeral: c(1), comEla: 0 }], "A única")[2]).toEqual({ valor: 0, rotulo: "Falta cobrir", sub: "nenhuma congregação", tom: "" });
    expect(s.numerosDaArea([{ nome: "A", naGeral: c(1), comEla: 0 }], "A única")[0].rotulo).toBe("É da única, na Geral");
  });
});

describe("o valor com o sinal, como o extrato escreve", () => {
  test.each([[c(2300), "+ R$ 2.300,00"], [-c(9162), "− R$ 9.162,00"], [0, "R$ 0,00"]])("%p → %s", (v, t) => expect(s.comSinal(v)).toBe(t));
  test.each([[c(2450), "R$ 2.450,00"], [-c(320), "− R$ 320,00"]])("o saldo %p → %s", (v, t) => expect(s.saldoTexto(v)).toBe(t));
});

describe("a parte da Geral de cada repasse conferido (decisão de 11/12/2026): a mesma conta do rateio", () => {
  const RR = require("../finRateio");
  test("o 1º repasse do mês leva os 60% do que trouxe; o seguinte, os 60% do mês até ele menos os do anterior (o centavo não sobra nem falta)", () => {
    const p = s.partesDosRepasses([{ id: 2, mes: "2026-11-01", numero: 2, trouxe: c(999.99) }, { id: 1, mes: "2026-11-01", numero: 1, trouxe: c(1000.01) }]);
    expect([p.get(1), p.get(2)]).toEqual([c(600.01), c(599.99)]);
    expect(p.get(1) + p.get(2)).toBe(Math.floor((c(2000) * 60 + 50) / 100));
    expect(p.get(2)).toBe(RR.parteDoRepasse({ antes: c(1000.01), trouxe: c(999.99) }));
  });
  test("cada mês começa do zero; o repasse que não trouxe nada fica com R$ 0,00", () => {
    const p = s.partesDosRepasses([{ id: 1, mes: "2026-10-01", numero: 1, trouxe: c(10.01) }, { id: 2, mes: "2026-11-01", numero: 1, trouxe: c(10.01) },
      { id: 3, mes: "2026-11-01", numero: 2, trouxe: 0 }]);
    expect([p.get(1), p.get(2), p.get(3)]).toEqual([c(6.01), c(6.01), 0]);
  });
  test("sem repasse: nada", () => expect(s.partesDosRepasses([]).size).toBe(0));
});

// #159 (16/12/2026): a diferença da parte da Geral volta ao saldo da congregação numa linha de acerto, no dia do novo fechamento
describe("#159: a linha de acerto da reabertura no extrato", () => {
  test("a parte da Geral que caiu volta à congregação (+), no dia do novo fechamento, depois das outras linhas do dia", () => {
    const e = s.extrato({ abertura: null, pix: [{ dia: "2027-02-20", valor: c(100), n: 1 }], entregas: [], partes: [],
      acertos: [{ id: 3, dia: "2027-02-20", mes: "2027-01", valor: c(60) }] });
    expect(e.linhas.map((l) => l.tipo)).toEqual(["pix", "acerto"]);
    expect(e.linhas[1]).toMatchObject({ titulo: "Acerto da reabertura de janeiro", detalhe: "o relatório refeito", valor: c(60), saldo: c(160), dia: "20/02" });
    expect(e.ultimo).toEqual({ tipo: "acerto", dia: "2027-02-20", valor: c(60) });
    expect(s.itemDaLista({ id: 1, nome: "Vila Nova", extrato: e, comEla: 0, atrasado: false }).ultimo).toBe("20/02 · acerto da reabertura: + R$ 60,00");
  });
  test("a parte que subiu sai da congregação (−); o acerto de R$ 0,00 não faz linha", () => {
    const e = s.extrato({ abertura: null, pix: [], entregas: [], partes: [],
      acertos: [{ id: 4, dia: "2027-02-20", mes: "2027-01", valor: -c(30) }, { id: 5, dia: "2027-02-20", mes: "2027-01", valor: 0 }] });
    expect(e.linhas.map((l) => [l.tipo, l.valor])).toEqual([["acerto", -c(30)]]);
    expect(e.saldo).toBe(-c(30));
  });
});

describe("#137: a despesa comum paga (ou reposta) sai do caixa da congregação", () => {
  // a luz de Vila Nova (r38): R$ 180,00 com R$ 150,00 no caixa; a Geral paga a conta inteira e o caixa fica em −R$ 30,00, a recompor
  const LUZ = { id: 21, dia: "2027-02-12", valor: c(180), tipo: "Luz", detalhe: "conta de janeiro", quemPaga: "GERAL" };
  test("a luz paga pela Geral: uma linha no dia do pagamento, depois das outras do dia; o caixa fica negativo", () => {
    const e = s.extrato({ abertura: null, pix: [{ dia: "2027-02-12", valor: c(150), n: 2 }], entregas: [], partes: [], despesas: [LUZ] });
    expect(e.linhas.map((l) => l.tipo)).toEqual(["pix", "despesa"]);
    expect(e.linhas[1]).toMatchObject({ titulo: "Luz · conta de janeiro", detalhe: "a Geral pagou", detalheLocal: "a Geral pagou", valor: -c(180),
      saldo: -c(30), dia: "12/02" });
    // a despesa da linha (a tela das despesas diz "paga inteira" e "A luz, paga inteira pela Geral" a partir dela)
    expect(e.linhas[1].despesa).toEqual({ id: 21, tipo: "Luz", quemPaga: "GERAL" });
    expect(e.saldo).toBe(-c(30));
    expect(e.ultimo).toEqual({ tipo: "despesa", dia: "2027-02-12", valor: -c(180) });
    expect(s.itemDaLista({ id: 1, nome: "Vila Nova", extrato: e, comEla: 0, atrasado: false })).toMatchObject({ naGeral: -c(30), falta: true,
      ultimo: "12/02 · despesa: − R$ 180,00" });
  });
  test("a que a congregação já pagou: reposta a ela", () => {
    const e = s.extrato({ abertura: { valor: c(200), dia: "2027-01-01" }, pix: [], entregas: [], partes: [],
      despesas: [{ id: 22, dia: "2027-02-10", valor: c(50), tipo: "Limpeza", detalhe: "produtos de limpeza", quemPaga: "CONGREGACAO" }] });
    expect(e.linhas[1]).toMatchObject({ tipo: "despesa", titulo: "Limpeza · produtos de limpeza", detalhe: "reposta à congregação", valor: -c(50), saldo: c(150) });
  });
  test("sem despesa (a chamada de antes, sem a lista): o extrato não muda", () => {
    const e = s.extrato({ abertura: null, pix: [{ dia: "2027-02-12", valor: c(150), n: 2 }], entregas: [], partes: [] });
    expect(e.saldo).toBe(c(150));
  });
});

describe("o dinheiro que fica com a congregação (#354): fora das contas, sem somar de um mês para o outro", () => {
  // o aceite (a espécie das folhas e a contada) e a folha corrigida depois dele, um por instante, na ordem em que se escrevem
  let em = 0;
  const aceite = (repasse, especie, entregue) => ({ repasse, em: em += 1, especie: c(especie), entregue: c(entregue) });
  const corrigida = (repasse, muda) => ({ repasse, em: em += 1, muda: c(muda) });
  const repasses = (...eventos) => [...s.especieDosRepasses(eventos).values()];
  test("a entregar: só a espécie que nenhum recibo recebeu; o que ficou num repasse aceito não volta", () => {
    // janeiro 10.000 e entregou 8.000; fevereiro 9.000 e entregou 6.300; março 1.200, ainda sem repasse (antes, o sistema dizia 5.900,00)
    const dois = repasses(aceite(1, 10000, 8000), aceite(2, 9000, 6300));
    expect(dois.map((x) => x.ficou)).toEqual([c(2000), c(2700)]);
    expect(s.aEntregar({ semRecibo: c(1200), repasses: dois })).toBe(c(1200));
    expect(s.aEntregar({ semRecibo: 0, repasses: dois })).toBe(0);
  });
  test("a entregar: quem entregou a mais (do que tinha ficado, ou da folha que ainda não foi em repasse) e quem entregou tudo", () => {
    expect(s.aEntregar({ semRecibo: 0, repasses: repasses(aceite(1, 10000, 8000), aceite(2, 9000, 10000)) })).toBe(0);
    expect(s.aEntregar({ semRecibo: c(300), repasses: repasses(aceite(1, 1000, 1200)) })).toBe(c(100));
    expect(s.aEntregar({ semRecibo: 0, repasses: repasses(aceite(1, 1000, 1000)) })).toBe(0);
    expect(s.aEntregar({ semRecibo: c(70) })).toBe(c(70));
  });
  test("a entregar: a folha corrigida para menos depois de entregue é o que falta acertar (#159)", () => {
    const r = repasses(aceite(1, 5000, 5000), corrigida(1, -100));
    expect(s.aEntregar({ semRecibo: 0, repasses: r })).toBe(-c(100));
    expect(s.aEntregar({ semRecibo: c(300), repasses: r })).toBe(c(200));
  });
  describe("a folha corrigida depois do recibo (#367)", () => {
    const conta = (semRecibo, ...eventos) => { const r = repasses(...eventos); return [r.map((x) => x.ficou / 100), s.aEntregar({ semRecibo: c(semRecibo), repasses: r }) / 100]; };
    test("para mais, e de Pix para espécie: a diferença ficou com a congregação", () => {
      expect(conta(0, aceite(1, 1000, 0), corrigida(1, 200))).toEqual([[1200], 0]);
      expect(conta(0, aceite(1, 800, 800), corrigida(1, 500))).toEqual([[500], 0]);
    });
    test("para menos: sai do que ficou naquele repasse; o que já tinha ido à Geral é o que falta acertar", () => {
      expect(conta(0, aceite(1, 1000, 0), corrigida(1, -300))).toEqual([[700], 0]);
      expect(conta(0, aceite(1, 1000, 800), corrigida(1, -300))).toEqual([[0], -100]);
    });
    test("o guardado noutro repasse não esconde o que falta acertar", () => {
      expect(conta(0, aceite(1, 1000, 0), aceite(2, 800, 800), corrigida(2, -100))).toEqual([[1000, 0], -100]);
      expect(conta(300, aceite(1, 1000, 0), aceite(2, 800, 800), corrigida(2, -100))).toEqual([[1000, 0], 200]);
    });
    test("o repasse seguinte, entregue a menos, acerta; acertado, não volta com outra correção", () => {
      const ate = [aceite(1, 1000, 0), aceite(2, 800, 800), corrigida(2, -100), aceite(3, 300, 200)];
      expect(conta(0, ...ate)).toEqual([[1000, 0, 0], 0]);
      expect(conta(0, ...ate, corrigida(2, -50))).toEqual([[1000, 0, 0], -50]);
      expect(conta(0, aceite(2, 800, 800), corrigida(2, -100), aceite(3, 300, 250))).toEqual([[0, 0], -50]);
    });
    test("a correção desfeita volta tudo como estava, também no repasse em que ela trouxe a mais", () => {
      expect(conta(0, aceite(1, 800, 800), corrigida(1, -100), corrigida(1, 100))).toEqual([[0], 0]);
      expect(conta(0, aceite(1, 1000, 0), aceite(2, 500, 700), corrigida(2, 100), corrigida(2, -100))).toEqual([[1000, 0], 0]);
    });
    test("no repasse em que ela trouxe a mais, a correção para mais só diz \"ficou\" no que passar do que foi trazido", () => {
      // a folha de 1.000 digitada como 800, com os 1.000 trazidos: corrigida, não ficou nada
      expect(conta(0, aceite(1, 800, 1000), corrigida(1, 200))).toEqual([[0], 0]);
      expect(conta(0, aceite(1, 800, 1000), corrigida(1, 100))).toEqual([[0], -100]);
      expect(conta(0, aceite(1, 800, 1000), corrigida(1, 500))).toEqual([[300], 0]);
      // o que ela trouxe a mais era do guardado noutro repasse, e a correção se desfaz
      expect(conta(0, aceite(1, 1000, 0), aceite(2, 800, 1000), corrigida(2, 200))).toEqual([[1000, 0], 0]);
      expect(conta(0, aceite(1, 1000, 0), aceite(2, 800, 1000), corrigida(2, 200), corrigida(2, -200))).toEqual([[1000, 0], 0]);
      expect(conta(0, aceite(1, 800, 1000), corrigida(1, 200), corrigida(1, -300))).toEqual([[0], -300]);
    });
    test("a ordem é a do dia, não a da lista", () => {
      const [a, b, d] = [aceite(1, 800, 800), corrigida(1, -100), aceite(2, 300, 200)];
      const r = s.especieDosRepasses([d, b, a]);
      expect([r.get(1), r.get(2)]).toEqual([{ ficou: 0, aMais: 0, falta: 0 }, { ficou: 0, aMais: 0, falta: 0 }]);
    });
  });
  test("o extrato diz quanto ficou em cada repasse, e o saldo não muda", () => {
    const entregas = [{ id: 1, dia: "2027-02-02", valor: c(8000), ficou: c(2000), recibo: "2027-0012", quem: "Rute Santos" },
      { id: 2, dia: "2027-03-02", valor: c(6300), ficou: 0, recibo: "2027-0041", quem: "" }];
    const e = s.extrato({ pix: [], entregas, partes: [] });
    expect(e.linhas.map((l) => [l.detalhe, l.detalheLocal, l.saldo])).toEqual([
      ["recibo 2027-0012 · ficou na congregação R$\u00a02.000,00", "Rute Santos · recibo 2027-0012 · ficou na congregação R$\u00a02.000,00", c(8000)],
      ["recibo 2027-0041", "recibo 2027-0041", c(14300)]]);
  });
});
