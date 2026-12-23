// FASE 10, Financeiro, parte 6 (02/12/2026): a regra pura do CAIXA ÚNICO (shared/finCaixa.js), tela r21 "r21-caixa" op. 1 (versão única, só da
// Tesouraria Geral, em 4 passos). Os passos 1 e 2 (a congregação traz, o caixa anota e dá o recibo) são o "Receber o repasse" do r27 (parte 5): o
// repasse aceito entra no livro do caixa. O caixa faz o passo 3 (a espécie vira Pix, com a foto do comprovante) e mostra o 4 (o fim do dia).
// Dados de mentira: o exemplo do próprio desenho (sexta, 20/11/2026: Vila Nova traz R$ 1.100,00 em espécie e R$ 1.900,00 em Pix).
const cx = require("../finCaixa");

const rep = (o) => ({ id: 7, em: "2026-11-20T18:42:00Z", congregacao: "Vila Nova", quem: "Rute Santos", recibo: "2026-1191", entregue: 110000, pix: 190000,
  especie: 310000, ...o });
const vir = (o) => ({ id: 3, em: "2026-11-20T19:20:00Z", como: "BANCO", valor: 110000, ...o });

describe("a hora de Brasília no livro", () => {
  test("15h42", () => expect(cx.horaBrasilia("2026-11-20T18:42:00Z")).toBe("15h42"));
  test("de madrugada em UTC é a noite da véspera", () => expect(cx.horaBrasilia("2026-11-21T01:05:00Z")).toBe("22h05"));
  test("sem data", () => expect(cx.horaBrasilia(null)).toBe(""));
});

describe("o dia de Brasília em UTC (o livro de hoje)", () => {
  test("começa às 03h00 UTC e vai até as 03h00 do dia seguinte", () => {
    expect(cx.diaEmUtc("2026-11-20")).toEqual({ de: "2026-11-20T03:00:00.000Z", ate: "2026-11-21T03:00:00.000Z" });
  });
  test("a virada do mês e do ano", () => {
    expect(cx.diaEmUtc("2026-12-31")).toEqual({ de: "2026-12-31T03:00:00.000Z", ate: "2027-01-01T03:00:00.000Z" });
  });
});

describe("as linhas do livro do caixa", () => {
  test("o repasse com espécie: quem trouxe, o recibo e o que ficou com a congregação (retido)", () => {
    expect(cx.linhaDoRepasse(rep({}))).toEqual({ tipo: "repasse", id: 7, em: "2026-11-20T18:42:00Z", hora: "15h42", congregacao: "Vila Nova", titulo: "Vila Nova · Rute Santos",
      sub: "recibo nº 2026-1191 · retido R$ 2.000,00", especie: 110000, pix: 190000 });
  });
  test("o repasse todo em Pix: \"repassou por Pix\", sem espécie", () => {
    expect(cx.linhaDoRepasse(rep({ congregacao: "Canaã", entregue: 0, pix: 98000, especie: 0, recibo: "2026-1192" }))).toMatchObject({
      titulo: "Canaã · repassou por Pix", sub: "recibo nº 2026-1192", especie: null, pix: 98000 });
  });
  test("o repasse todo em espécie: sem Pix", () => {
    expect(cx.linhaDoRepasse(rep({ pix: 0, especie: 110000 }))).toMatchObject({ sub: "recibo nº 2026-1191", especie: 110000, pix: null });
  });
  test("sem quem trouxe (o nome apagado): só a congregação", () => {
    expect(cx.linhaDoRepasse(rep({ quem: null })).titulo).toBe("Vila Nova");
  });
  test("a espécie virou Pix: a espécie desce e o Pix sobe", () => {
    expect(cx.linhaDaVirada(vir({}))).toEqual({ tipo: "virada", id: 3, em: "2026-11-20T19:20:00Z", hora: "16h20", titulo: "A espécie virou Pix",
      sub: "na conta geral", especie: -110000, pix: 110000 });
    expect(cx.linhaDaVirada(vir({ como: "PIX" })).sub).toBe("na conta geral");
  });
  test("a despesa paga em espécie (#137): a espécie desce; a congregação fica só no título (não é 'de onde veio' a espécie)", () => {
    const d = { id: 41, em: "2026-11-20T20:05:00Z", congregacao: "Vila Nova", tipo: "Luz", valor: 18000, repor: false };
    expect(cx.linhaDaDespesa(d)).toEqual({ tipo: "despesa", id: 41, em: "2026-11-20T20:05:00Z", hora: "17h05", titulo: "Despesa de Vila Nova · Luz",
      sub: "paga em espécie", especie: -18000, pix: null });
    expect(cx.linhaDaDespesa({ ...d, repor: true }).sub).toBe("reposta em espécie à congregação");
  });
  test("o livro com a despesa: em ordem de hora (o empate: o repasse, a virada, a despesa)", () => {
    const desp = (id, em) => ({ id, em, congregacao: "Canaã", tipo: "Água", valor: 9640, repor: true });
    const l = cx.livro([rep({ id: 1, em: "2026-11-20T14:20:00Z" })], [vir({ id: 9, em: "2026-11-20T15:05:00Z" })],
      [desp(5, "2026-11-20T14:20:00Z"), desp(6, "2026-11-20T13:00:00Z")]);
    expect(l.map((x) => `${x.tipo}${x.id}`)).toEqual(["despesa6", "repasse1", "despesa5", "virada9"]);
  });
  test("o livro em ordem de hora (o empate: o repasse antes)", () => {
    const l = cx.livro([rep({ id: 1, em: "2026-11-20T14:20:00Z" }), rep({ id: 2, em: "2026-11-20T19:10:00Z" })],
      [vir({ id: 9, em: "2026-11-20T15:05:00Z" }), vir({ id: 8, em: "2026-11-20T19:10:00Z" })]);
    expect(l.map((x) => `${x.tipo}${x.id}`)).toEqual(["repasse1", "virada9", "repasse2", "virada8"]);
  });
});

describe("as duas contas e o passo do dia", () => {
  const manha = [cx.linhaDoRepasse(rep({ id: 1, em: "2026-11-20T14:20:00Z", entregue: 180000, pix: 115000 })),
    cx.linhaDaVirada(vir({ id: 1, em: "2026-11-20T15:05:00Z", valor: 180000 }))];
  test("a espécie da manhã virou Pix: o caixa em zero, o Pix de hoje soma os dois", () => {
    expect(cx.contas({ especieNoCaixa: 0, linhas: manha })).toEqual({ especie: 0, pixHoje: 295000, pixDireto: 115000, especieVirou: 180000,
      recibos: 1, congregacoes: 1, viradas: 1, horasViradas: ["12h05"] });
  });
  test("as congregações do dia contam uma vez cada (a mesma pode repassar duas vezes)", () => {
    const l = [cx.linhaDoRepasse(rep({ id: 1 })), cx.linhaDoRepasse(rep({ id: 2 })), cx.linhaDoRepasse(rep({ id: 3, congregacao: "Canaã" }))];
    expect(cx.contas({ especieNoCaixa: 0, linhas: l })).toMatchObject({ recibos: 3, congregacoes: 2 });
  });
  test("o passo: com espécie no caixa, o 3 (a espécie vira Pix)", () => {
    expect(cx.passo({ especie: 110000, linhas: manha })).toBe(3);
  });
  test("o passo: sem espécie e com movimento, o 4 (o fim do dia)", () => {
    expect(cx.passo({ especie: 0, linhas: manha })).toBe(4);
  });
  test("o passo: o dia sem nada, o 1 (esperando a congregação trazer)", () => {
    expect(cx.passo({ especie: 0, linhas: [] })).toBe(1);
  });
  test("a espécie de outro dia ainda no caixa também pede o passo 3", () => {
    expect(cx.passo({ especie: 5000, linhas: [] })).toBe(3);
  });
});

describe("anotar que a espécie virou Pix", () => {
  const ok = { como: "BANCO", valor: 110000 };
  test("levou ao banco ou fez um Pix com ela: toda a espécie do caixa", () => {
    expect(cx.validarVirada(ok, { especie: 110000 })).toEqual({ ok: true, como: "BANCO", valor: 110000 });
    expect(cx.validarVirada({ ...ok, como: "PIX" }, { especie: 110000 })).toEqual({ ok: true, como: "PIX", valor: 110000 });
  });
  test.each([[undefined], [""], ["banco"], ["DINHEIRO"], [1], [null], [["BANCO"]]])("como %p não vale", (como) => {
    expect(cx.validarVirada({ ...ok, como }, { especie: 110000 })).toEqual({ ok: false,
      mensagem: "Escolha como a espécie virou Pix: levou ao banco ou fez um Pix com ela." });
  });
  test("sem espécie no caixa, nada a virar", () => {
    expect(cx.validarVirada(ok, { especie: 0 })).toEqual({ ok: false, mensagem: "Não há espécie no caixa para virar Pix." });
  });
  test("a espécie mudou desde que a tela abriu (outro repasse entrou): conflito, com o valor de agora", () => {
    expect(cx.validarVirada(ok, { especie: 160000 })).toEqual({ ok: false, conflito: true,
      mensagem: "A espécie do caixa mudou: agora são R$ 1.600,00. Confira e anote de novo." });
  });
  test.each([["110000"], [1100.5], [-110000], [null], [undefined], [Infinity]])("o valor %p da tela não vale (conflito: a tela lê de novo)", (valor) => {
    expect(cx.validarVirada({ ...ok, valor }, { especie: 110000 })).toMatchObject({ ok: false, conflito: true });
  });
});
