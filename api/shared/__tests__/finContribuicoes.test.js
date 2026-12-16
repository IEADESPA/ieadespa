// "Minhas contribuições" (FASE 10, Financeiro, parte 11a, issue #134): a REGRA PURA do servidor (shared/finContribuicoes.js). Tela aprovada: rodada
// 37, "r37-contribuicoes", opção 1 (o "Meus dízimos" da r22 cresce). O que a tesouraria lançou no nome do membro (o dízimo e a oferta voluntária,
// nunca a oferta de culto), mês a mês, desde 01/01/2027 (decisão de 08/12); o Pix informado esperando o recibo; o Pix ligado a um recibo; o Pix
// não confirmado, com o motivo. Valores em centavos. Dados de mentira (a Márcia Alves, de Vila Nova, como no desenho).
const C = require("../finContribuicoes");

// os recibos do desenho: janeiro (3) e fevereiro (2, um deles o dízimo de fevereiro entregue em 30/01)
const lanc = (id, dia, tipo, valor, extra = {}) => ({ id, dia, referente: "ESTE_MES", mesSoma: `${dia.slice(0, 7)}-01`, tipo, forma: "ESPECIE", valor, voluntaria: null,
  folha: 70000 + id, bloco: 1401, ...extra });
const DESENHO = [
  lanc(64, "2027-01-05", "DIZIMO", 30000, { voluntaria: 2000 }),
  lanc(131, "2027-01-15", "DIZIMO", 20000, { forma: "PIX", bloco: 1402 }),
  lanc(198, "2027-01-28", "DIZIMO", 16000, { bloco: 1403 }),
  lanc(205, "2027-01-30", "DIZIMO", 30000, { referente: "MES_POSTERIOR", mesSoma: "2027-02-01", bloco: 1404 }),
  lanc(251, "2027-02-10", "OFERTA_VOLUNTARIA", 4000, { bloco: 1405 })
];
const pix = (id, pixEm, situacao, extra = {}) => ({ id, valor: 20000, pixEm, situacao, folha: null, bloco: null, motivo: null, excluidoEm: null, ...extra });
const DIGITAIS = [
  pix(1, "2027-01-15T09:10", "LIGADO", { folha: 70131, bloco: 1402 }),
  pix(2, "2027-02-14T20:05", "INFORMADO"),
  pix(3, "2027-02-14T08:00", "EXCLUIDO", { motivo: "o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262", excluidoEm: "2027-02-16" })
];
const montar = (extra = {}) => C.montar({ hoje: "2027-02-22", lancamentos: DESENHO, digitais: DIGITAIS, fechamentos: {}, ...extra });

describe("o começo: 01/01/2027 (decisão de 08/12, docs/gestao/MUDANCAS.md)", () => {
  test("o início é 01/01/2027", () => {
    expect(C.INICIO).toBe("2027-01-01");
  });
  test("antes de 01/01/2027 a lista não começou: nenhum mês, nada no ano, nada esperando", () => {
    const r = C.montar({ hoje: "2026-12-08", lancamentos: [lanc(1, "2026-12-01", "DIZIMO", 10000), ...DESENHO], digitais: [pix(9, "2026-12-02T10:00", "INFORMADO"), ...DIGITAIS],
      fechamentos: {} });
    expect(r.comecou).toBe(false);
    expect(r.ano).toBe(2027);
    expect(r.meses).toEqual([]);
    expect(r.noAno).toEqual({ total: 0, recibos: 0, ate: null });
    expect(r.esperando).toBe(0);
    expect(r.naoConfirmados).toEqual([]);
  });
  test("o que foi entregue até 31/12/2026 fica de fora, mesmo o dízimo de janeiro adiantado em dezembro (ficou no sistema antigo)", () => {
    const r = montar({ lancamentos: [lanc(1, "2026-12-30", "DIZIMO", 10000, { referente: "MES_POSTERIOR", mesSoma: "2027-01-01" }), ...DESENHO] });
    expect(r.meses.flatMap((m) => m.recibos).map((x) => x.id)).not.toContain(1);
    expect(r.noAno.total).toBe(102000);
  });
  test("o Pix de antes de 01/01/2027 também fica de fora (esperando ou não confirmado)", () => {
    const r = montar({ digitais: [pix(8, "2026-12-31T23:59", "INFORMADO"), pix(7, "2026-12-20T10:00", "EXCLUIDO", { motivo: "x", excluidoEm: "2026-12-21" })] });
    expect(r.esperando).toBe(0);
    expect(r.naoConfirmados).toEqual([]);
  });
});

describe("os recibos no nome do membro, mês a mês (o desenho: \"2027, mês a mês\" e \"Os recibos de janeiro\")", () => {
  test("os meses do mais novo ao mais velho, com os recibos e o total de cada um (fevereiro R$ 340,00; janeiro R$ 680,00)", () => {
    const r = montar();
    expect(r.meses.map((m) => [m.mes, m.recibos.length, m.total])).toEqual([["2027-02", 2, 34000], ["2027-01", 3, 68000]]);
  });
  test("o mês do recibo é o mês em que soma: o dízimo de fevereiro entregue em 30/01 está em fevereiro", () => {
    const fev = montar().meses[0];
    expect(fev.recibos[0]).toMatchObject({ id: 205, dia: "2027-01-30", referente: "MES_POSTERIOR", mesSoma: "2027-02", valor: 30000 });
  });
  test("o valor do recibo é o dízimo mais a oferta voluntária junto", () => {
    const jan = montar().meses[1];
    expect(jan.recibos[0]).toMatchObject({ id: 64, tipo: "DIZIMO", valor: 32000, dizimo: 30000, voluntaria: 2000, folha: 70064, bloco: 1401 });
  });
  test("os recibos de um mês na ordem do dia (e da folha, no mesmo dia)", () => {
    const r = montar({ lancamentos: [lanc(30, "2027-01-20", "DIZIMO", 1000), lanc(10, "2027-01-20", "DIZIMO", 1000), lanc(5, "2027-01-03", "DIZIMO", 1000)], digitais: [] });
    expect(r.meses.find((m) => m.mes === "2027-01").recibos.map((x) => x.folha)).toEqual([70005, 70010, 70030]);
  });
  test("a oferta de culto (sem nome) e a folha sem valor (só a marca do mês posterior) não aparecem", () => {
    const r = montar({ lancamentos: [lanc(1, "2027-01-04", "OFERTA_CULTO", 5000), { ...lanc(2, "2027-01-04", null, null), referente: "MES_POSTERIOR" }, ...DESENHO] });
    expect(r.meses.flatMap((m) => m.recibos).map((x) => x.id)).toEqual([205, 251, 64, 131, 198]);
  });
  test("o mês de agora aparece mesmo sem recibo (aberto: a tesouraria ainda lança)", () => {
    const r = montar({ hoje: "2027-03-02" });
    expect(r.meses[0]).toMatchObject({ mes: "2027-03", recibos: [], pix: [], total: 0, fechadoEm: null });
    expect(r.meses.map((m) => m.mes)).toEqual(["2027-03", "2027-02", "2027-01"]);
  });
  test("o mês sem nada no meio não aparece (só os que têm recibo ou Pix, e o de agora)", () => {
    const r = montar({ hoje: "2027-04-10", lancamentos: [lanc(1, "2027-01-04", "DIZIMO", 5000)], digitais: [] });
    expect(r.meses.map((m) => m.mes)).toEqual(["2027-04", "2027-01"]);
  });
  test("o dízimo adiantado para o mês que vem já aparece no mês dele, mesmo depois do mês de agora", () => {
    const r = montar({ hoje: "2027-02-27", lancamentos: [lanc(1, "2027-02-27", "DIZIMO", 5000, { referente: "MES_POSTERIOR", mesSoma: "2027-03-01" })], digitais: [] });
    expect(r.meses.map((m) => m.mes)).toEqual(["2027-03", "2027-02"]);
  });
});

describe("o Pix que o membro informou", () => {
  test("ligado a um recibo já lançado: o recibo diz \"o Pix que você informou\" (e não se conta duas vezes)", () => {
    const jan = montar().meses[1];
    expect(jan.recibos.map((x) => [x.id, x.pixInformado])).toEqual([[64, false], [131, true], [198, false]]);
    expect(jan.total).toBe(68000);
  });
  test("ligado, com a folha ainda não lançada: já aparece como o recibo de papel (o número que a tesouraria escreveu), no mês do Pix", () => {
    const r = montar({ lancamentos: [], digitais: [pix(1, "2027-01-15T09:10", "LIGADO", { folha: 70131, bloco: 1402 })] });
    const jan = r.meses.find((m) => m.mes === "2027-01");
    expect(jan.recibos).toEqual([{ id: "p1", dia: "2027-01-15", referente: "ESTE_MES", mesSoma: "2027-01", tipo: "DIZIMO", forma: "PIX", valor: 20000, dizimo: 20000,
      voluntaria: 0, folha: 70131, bloco: 1402, pixInformado: true }]);
    expect(jan.total).toBe(20000);
  });
  test("esperando o recibo: no mês do Pix, fora do total e da conta dos recibos; o número de Pix esperando", () => {
    const r = montar();
    expect(r.meses[0].pix).toEqual([{ id: 2, valor: 20000, pixEm: "2027-02-14T20:05" }]);
    expect(r.meses[0].total).toBe(34000);
    expect(r.esperando).toBe(1);
  });
  test("o Pix esperando de um mês sem recibo faz o mês aparecer", () => {
    const r = montar({ hoje: "2027-03-02", lancamentos: [], digitais: [pix(5, "2027-01-20T10:00", "INFORMADO")] });
    expect(r.meses.map((m) => [m.mes, m.pix.length])).toEqual([["2027-03", 0], ["2027-01", 1]]);
  });
  test("não confirmado: com o dia em que a tesouraria não confirmou e o motivo, do mais novo ao mais velho; não entra nos meses", () => {
    const r = montar({ digitais: [...DIGITAIS, pix(4, "2027-01-03T10:00", "EXCLUIDO", { valor: 5000, motivo: "não achado no extrato", excluidoEm: "2027-01-05" })] });
    expect(r.naoConfirmados).toEqual([
      { id: 3, valor: 20000, pixEm: "2027-02-14T08:00", excluidoEm: "2027-02-16", motivo: "o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262" },
      { id: 4, valor: 5000, pixEm: "2027-01-03T10:00", excluidoEm: "2027-01-05", motivo: "não achado no extrato" }
    ]);
    expect(r.meses.flatMap((m) => m.pix).map((x) => x.id)).toEqual([2]);
  });
});

describe("os números do alto (\"Em 2027\", \"Recibos\", \"Pix esperando\")", () => {
  test("o total do ano, os recibos do ano e o último mês do período (o de agora)", () => {
    expect(montar().noAno).toEqual({ total: 102000, recibos: 5, ate: "2027-02" });
    expect(montar().ano).toBe(2027);
  });
  test("na virada do ano, o ano novo: só o que soma nele", () => {
    const r = montar({ hoje: "2028-01-10", lancamentos: [...DESENHO, lanc(900, "2028-01-04", "DIZIMO", 7000)] });
    expect(r.ano).toBe(2028);
    expect(r.noAno).toEqual({ total: 7000, recibos: 1, ate: "2028-01" });
    expect(r.meses.map((m) => m.mes)).toEqual(["2028-01", "2027-02", "2027-01"]);
  });
});

describe("o mês fechado (a parte 11b liga o fechamento do Conselho Fiscal)", () => {
  test("o mês com o fechamento traz o dia; o outro fica aberto", () => {
    const r = montar({ fechamentos: { "2027-01": "2027-02-17" } });
    expect(r.meses.map((m) => [m.mes, m.fechadoEm])).toEqual([["2027-02", null], ["2027-01", "2027-02-17"]]);
  });
  test("o fechamento de um mês sem nada do membro não cria o mês", () => {
    const r = montar({ fechamentos: { "2026-12": "2027-01-15", "2027-01": "2027-02-17" } });
    expect(r.meses.map((m) => m.mes)).toEqual(["2027-02", "2027-01"]);
  });
});

describe("o que vem torto do banco não quebra a conta", () => {
  test("listas ausentes valem como vazias", () => {
    const r = C.montar({ hoje: "2027-02-22" });
    expect(r.meses.map((m) => m.mes)).toEqual(["2027-02"]);
    expect(r.esperando).toBe(0);
  });
  test("o hoje que não é data cai fora (sem lista)", () => {
    expect(() => C.montar({ hoje: "ontem" })).toThrow();
  });
});
