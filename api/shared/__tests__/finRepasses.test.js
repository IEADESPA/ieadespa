// FASE 10, Financeiro, parte 5 (02/12/2026): a regra pura do REPASSE (shared/finRepasses.js), tela r27-repasse op. 1 ("Receber o repasse e dar o
// recibo"). Dados de mentira: o exemplo do próprio desenho (Vila Nova repassa a cada 10 dias; novembro arrecadou R$ 16.520,00, as despesas
// congregacionais R$ 1.250,00, o líquido R$ 15.270,00 e a parte da Geral R$ 9.162,00).
const r = require("../finRepasses");

describe("a coluna \"Entrega\" dos lançamentos da área: o jeito do repasse (o r24; o portão de 03/12, M1)", () => {
  test("mais de um repasse no mês: parcial", () => {
    expect(r.entregaTexto({ nMes: 2, nAnterior: 0, ultimoDia: null })).toBe("Parcial");
    expect(r.entregaTexto({ nMes: 3, nAnterior: 1, ultimoDia: "2026-11-30" })).toBe("Parcial");
  });
  test("um só, o último do mês: mensal, com o dia", () => {
    expect(r.entregaTexto({ nMes: 1, nAnterior: 0, ultimoDia: "2026-11-30" })).toBe("Mensal · 30/11");
  });
  test("o 1º do mês, ainda sem o último: parcial", () => {
    expect(r.entregaTexto({ nMes: 1, nAnterior: 1, ultimoDia: null })).toBe("Parcial");
  });
  test("nenhum no mês: o jeito do mês anterior, sem dia", () => {
    expect(r.entregaTexto({ nMes: 0, nAnterior: 1, ultimoDia: null })).toBe("Mensal");
    expect(r.entregaTexto({ nMes: 0, nAnterior: 3, ultimoDia: null })).toBe("Parcial");
  });
  test("nenhum repasse ainda: nada", () => {
    expect(r.entregaTexto({ nMes: 0, nAnterior: 0, ultimoDia: null })).toBeNull();
  });
});

describe("o fechamento do mês, com as despesas congregacionais no sistema (#217): nenhum novo é provisório", () => {
  test("sem despesa fixa, a conta é a de antes (60% do arrecadado), só que não é mais provisória", () => {
    expect(r.fechamentoDoMes(1652000)).toEqual({ arrecadado: 1652000, despesas: 0, liquido: 1652000, parteGeral: 991200, provisorio: false });
  });
  // a decisão de 11/12/2026 (com o rateio por repasse): a parte da Geral de cada repasse sai do saldo da congregação quando a Geral o confere;
  // o último diz a parte do mês e a deste repasse (a dos outros já saiu)
  test("a mensagem do aceite diz a parte do mês e a deste repasse", () => {
    expect(r.mensagemDoAceite({ recibo: "2026-0002", mes: "2026-11-01", congregacao: "Vila Nova", fechamento: r.fechamentoDoMes(24000), parte: 6000 }))
      .toBe("Recibo 2026-0002. O relatório de novembro fechou: a parte da Geral do mês é R$ 144,00. Do saldo de Vila Nova saiu agora a parte da Geral "
        + "deste repasse, R$ 60,00.");
  });
  test("com despesa fixa no mês: a parte do mês e a deste repasse", () => {
    expect(r.mensagemDoAceite({ recibo: "2026-0002", mes: "2026-11-01", congregacao: "Vila Nova",
      fechamento: { ...r.fechamento({ arrecadado: 1652000, despesas: 125000 }), provisorio: false }, parte: 300000 }))
      .toBe("Recibo 2026-0002. O relatório de novembro fechou: a parte da Geral do mês é R$ 9.162,00. Do saldo de Vila Nova saiu agora a parte da Geral "
        + "deste repasse, R$ 3.000,00.");
  });
  test("não é o último: a espécie entra no saldo, e a parte da Geral do repasse sai dele", () => {
    expect(r.mensagemDoAceite({ recibo: "2026-0001", mes: "2026-11-01", congregacao: "Vila Nova", fechamento: null, parte: 60000 }))
      .toBe("Recibo 2026-0001: a espécie entrou no saldo de Vila Nova na Geral, e saiu dele a parte da Geral deste repasse, R$ 600,00.");
  });
  test("o repasse que não trouxe dízimo nem oferta (parte R$ 0,00): só a espécie", () => {
    expect(r.mensagemDoAceite({ recibo: "2026-0001", mes: "2026-11-01", congregacao: "Vila Nova", fechamento: null, parte: 0 }))
      .toBe("Recibo 2026-0001: a espécie entrou no saldo de Vila Nova na Geral.");
    expect(r.mensagemDoAceite({ recibo: "2026-0002", mes: "2026-11-01", congregacao: "Vila Nova", fechamento: r.fechamentoDoMes(24000), parte: 0 }))
      .toBe("Recibo 2026-0002. O relatório de novembro fechou: a parte da Geral do mês é R$ 144,00.");
  });
});

describe("o relatório que fecha no último repasse do mês: sai só a parte da Geral (60% do líquido)", () => {
  test("o exemplo do desenho", () => {
    expect(r.fechamento({ arrecadado: 1652000, despesas: 125000 })).toEqual({ arrecadado: 1652000, despesas: 125000, liquido: 1527000, parteGeral: 916200 });
  });
  test("sem despesas congregacionais, o líquido é o arrecadado", () => {
    expect(r.fechamento({ arrecadado: 1104000, despesas: 0 })).toEqual({ arrecadado: 1104000, despesas: 0, liquido: 1104000, parteGeral: 662400 });
  });
  test("o centavo arredonda para o mais perto (meio centavo sobe)", () => {
    expect(r.fechamento({ arrecadado: 1001, despesas: 0 }).parteGeral).toBe(601);   // 600,6
    expect(r.fechamento({ arrecadado: 1004, despesas: 0 }).parteGeral).toBe(602);   // 602,4
    expect(r.fechamento({ arrecadado: 1, despesas: 0 }).parteGeral).toBe(1);        // 0,6
  });
  test("despesa maior que o arrecadado: nada é negativo", () => {
    expect(r.fechamento({ arrecadado: 50000, despesas: 80000 })).toEqual({ arrecadado: 50000, despesas: 80000, liquido: 0, parteGeral: 0 });
  });
  test("o mês sem nada lançado fecha em zero", () => {
    expect(r.fechamento({ arrecadado: 0, despesas: 0 })).toEqual({ arrecadado: 0, despesas: 0, liquido: 0, parteGeral: 0 });
  });
  test("a porcentagem é 60", () => expect(r.PARTE_DA_GERAL).toBe(60));
});

describe("o mês do repasse: o mais antigo ainda sem o relatório (todo mês tem de vir); senão o de agora", () => {
  test("em 03/12, com novembro aberto, o repasse é de novembro", () => {
    expect(r.mesDoRepasse({ hoje: "2026-12-03", primeiroAberto: "2026-11-01" })).toBe("2026-11-01");
  });
  test("com outubro ainda aberto (o I3 do portão de 03/12), o repasse é de outubro", () => {
    expect(r.mesDoRepasse({ hoje: "2026-12-03", primeiroAberto: "2026-10-01" })).toBe("2026-10-01");
  });
  test("sem mês aberto (ou sem nada no sistema), o repasse é de dezembro", () => {
    expect(r.mesDoRepasse({ hoje: "2026-12-03", primeiroAberto: null })).toBe("2026-12-01");
  });
  test("a virada do ano", () => {
    expect(r.mesDoRepasse({ hoje: "2027-01-04", primeiroAberto: "2026-12-01" })).toBe("2026-12-01");
    expect(r.mesDoRepasse({ hoje: "2027-01-04", primeiroAberto: null })).toBe("2027-01-01");
  });
});

describe("o período: o sistema continua de onde parou", () => {
  test("o 1º do mês começa no dia 1 e vai até hoje", () => {
    expect(r.periodo({ mes: "2026-11-01", hoje: "2026-11-10", ultimoAte: null })).toEqual({ de: "2026-11-01", ate: "2026-11-10" });
  });
  test("o seguinte começa no dia depois do anterior", () => {
    expect(r.periodo({ mes: "2026-11-01", hoje: "2026-11-20", ultimoAte: "2026-11-10" })).toEqual({ de: "2026-11-11", ate: "2026-11-20" });
  });
  test("o último de novembro mandado em 03/12 vai até o dia 30", () => {
    expect(r.periodo({ mes: "2026-11-01", hoje: "2026-12-03", ultimoAte: "2026-11-20" })).toEqual({ de: "2026-11-21", ate: "2026-11-30" });
  });
  test("dois repasses no mesmo dia: o segundo fica só naquele dia", () => {
    expect(r.periodo({ mes: "2026-11-01", hoje: "2026-11-10", ultimoAte: "2026-11-10" })).toEqual({ de: "2026-11-10", ate: "2026-11-10" });
  });
  test("o anterior que terminou no último dia do mês: o seguinte não passa do mês", () => {
    expect(r.periodo({ mes: "2026-11-01", hoje: "2026-12-02", ultimoAte: "2026-11-30" })).toEqual({ de: "2026-11-30", ate: "2026-11-30" });
  });
  test("como a tela escreve", () => {
    expect(r.periodoTexto("2026-11-21", "2026-11-30")).toBe("21 a 30/11");
    expect(r.periodoTexto("2026-11-01", "2026-11-10")).toBe("01 a 10/11");
    expect(r.periodoTexto("2026-11-10", "2026-11-10")).toBe("10/11");
    expect(r.ordinal(1)).toBe("1º");
    expect(r.ordinal(12)).toBe("12º");
  });
});

describe("a espécie (zero vale: o repasse todo em Pix)", () => {
  test.each([["1.110,00", 111000], ["0,00", 0], ["0", 0], [0, 0], [1110, 111000], ["R$ 3.100,00", 310000], [" 410,5 ", 41050]])("%p → %p", (v, c) => {
    expect(r.lerEspecie(v)).toBe(c);
  });
  test.each([[-1], ["-10,00"], ["abc"], [null], [undefined], [""], [[]], [{}], [1.234], [NaN], [Infinity], ["1,234"], [1e12]])("%p não vale", (v) => {
    expect(r.lerEspecie(v)).toBeNull();
  });
});

describe("mandar o repasse (a tesouraria da congregação)", () => {
  test("quanto vai levar e se é o último", () => {
    expect(r.validarMandar({ vaiLevar: "1.110,00", ultimo: true }, { comEla: 152000 })).toEqual({ ok: true, vaiLevar: 111000, ultimo: true });
    expect(r.validarMandar({ vaiLevar: "0,00", ultimo: false }, { comEla: 0 })).toEqual({ ok: true, vaiLevar: 0, ultimo: false });
  });
  test("tudo o que ela tem em espécie pode ir (o que ficou de antes também)", () => {
    expect(r.validarMandar({ vaiLevar: "1.930,00", ultimo: false }, { comEla: 193000 }).ok).toBe(true);
  });
  test("#159 (o M1 do portão): a espécie com ela negativa (a folha corrigida para menos já tinha ido à Geral) não trava o repasse sem espécie", () => {
    expect(r.validarMandar({ vaiLevar: "0,00", ultimo: false }, { comEla: -10001, congregacao: "Vila Nova" })).toEqual({ ok: true, vaiLevar: 0, ultimo: false });
    expect(r.validarMandar({ vaiLevar: "0,01", ultimo: false }, { comEla: -10001, congregacao: "Vila Nova" }))
      .toEqual({ ok: false, mensagem: "Em espécie, Vila Nova tem R$ 0,00 para levar: confira o valor." });
    expect(r.validarAceitar({ entregue: "0,00" }, { comEla: -10001, congregacao: "Vila Nova" })).toEqual({ ok: true, entregue: 0 });
    expect(r.validarAceitar({ entregue: "5,00" }, { comEla: -10001, congregacao: "Vila Nova" }))
      .toEqual({ ok: false, mensagem: "Vila Nova tem R$ 0,00 em espécie para entregar: confira o valor contado." });
  });
  test.each([
    [{ vaiLevar: "1.930,01", ultimo: false }, "Em espécie, Vila Nova tem R$ 1.930,00 para levar: confira o valor."],
    [{ vaiLevar: "abc", ultimo: false }, "Diga quanto vai levar em espécie (pode ser 0,00)."],
    [{ ultimo: false }, "Diga quanto vai levar em espécie (pode ser 0,00)."],
    [{ vaiLevar: "10,00" }, "Diga se é o último repasse do mês."],
    [{ vaiLevar: "10,00", ultimo: "sim" }, "Diga se é o último repasse do mês."],
    [null, "Diga quanto vai levar em espécie (pode ser 0,00)."],
    [[], "Diga quanto vai levar em espécie (pode ser 0,00)."]
  ])("%p → %p", (d, mensagem) => expect(r.validarMandar(d, { comEla: 193000, congregacao: "Vila Nova" })).toEqual({ ok: false, mensagem }));
});

describe("#354: o que ficou com a congregação antes pode ir, mas a recusa só fala do que falta entregar (nada do acumulado)", () => {
  const x = { comEla: 120000, teto: 590000, congregacao: "Vila Nova" };
  test("levar e entregar a mais, do que tinha ficado", () => {
    expect(r.validarMandar({ vaiLevar: "5.900,00", ultimo: false }, x)).toEqual({ ok: true, vaiLevar: 590000, ultimo: false });
    expect(r.validarAceitar({ entregue: "1.500,00" }, x)).toEqual({ ok: true, entregue: 150000 });
  });
  test("acima de tudo o que já foi lançado: a recusa", () => {
    expect(r.validarMandar({ vaiLevar: "5.900,01", ultimo: false }, x)).toEqual({ ok: false, mensagem: "Em espécie, Vila Nova tem R$ 1.200,00 para levar: confira o valor." });
    expect(r.validarAceitar({ entregue: "5.900,01" }, x)).toEqual({ ok: false, mensagem: "Vila Nova tem R$ 1.200,00 em espécie para entregar: confira o valor contado." });
  });
});

describe("aceitar (a Tesouraria Geral conta a espécie na hora)", () => {
  test("o contado", () => {
    expect(r.validarAceitar({ entregue: "1.110,00" }, { comEla: 152000, congregacao: "Vila Nova" })).toEqual({ ok: true, entregue: 111000 });
    expect(r.validarAceitar({ entregue: 0 }, { comEla: 0, congregacao: "Vila Nova" })).toEqual({ ok: true, entregue: 0 });
  });
  test.each([
    [{ entregue: "1.520,01" }, "Vila Nova tem R$ 1.520,00 em espécie para entregar: confira o valor contado."],
    [{ entregue: "-1" }, "Digite quanto foi entregue em espécie, contado agora (pode ser 0,00)."],
    [{}, "Digite quanto foi entregue em espécie, contado agora (pode ser 0,00)."],
    ["x", "Digite quanto foi entregue em espécie, contado agora (pode ser 0,00)."]
  ])("%p → %p", (d, mensagem) => expect(r.validarAceitar(d, { comEla: 152000, congregacao: "Vila Nova" })).toEqual({ ok: false, mensagem }));
});

describe("o recibo do repasse: o número do ano e o código do QR", () => {
  test("o número com 4 algarismos", () => {
    expect(r.numeroDoRecibo(2026, 438)).toBe("2026-0438");
    expect(r.numeroDoRecibo(2026, 12345)).toBe("2026-12345");
  });
  test("o código: 8 letras e números sem os que se confundem, em dois grupos", () => {
    const c = r.codigoDoRecibo(Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(c).toBe("2345-6789");
    expect(r.codigoDoRecibo(Buffer.from([30, 31, 61, 255, 100, 200, 17, 9]))).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    for (let i = 0; i < 50; i++) expect(r.codigoDoRecibo()).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  });
});

describe("a área acompanha: como cada congregação repassa e a situação do relatório", () => {
  test.each([[1, "uma vez no mês"], [2, "a cada 15 dias"], [3, "a cada 10 dias"], [4, "toda semana"], [6, "toda semana"], [0, null]])("%p repasses no mês anterior → %p", (n, t) => {
    expect(r.comoRepassa(n)).toBe(t);
  });
  test("fechado, esperando a Geral, falta o último, atrasado e nenhum ainda", () => {
    const hoje = "2026-12-03";
    expect(r.situacaoDoRelatorio({ mes: "2026-11-01", hoje, fechadoEm: "2026-12-03", esperando: false, aceitos: 3 })).toEqual({ texto: "fechado em 03/12", tom: "verde" });
    expect(r.situacaoDoRelatorio({ mes: "2026-11-01", hoje, fechadoEm: null, esperando: true, aceitos: 0 })).toEqual({ texto: "esperando a Geral", tom: "ouro" });
    expect(r.situacaoDoRelatorio({ mes: "2026-11-01", hoje, fechadoEm: null, esperando: false, aceitos: 1 })).toEqual({ texto: "falta o último", tom: "azul" });
    expect(r.situacaoDoRelatorio({ mes: "2026-11-01", hoje, fechadoEm: null, esperando: false, aceitos: 0 })).toEqual({ texto: "atrasado", tom: "verm" });
    expect(r.situacaoDoRelatorio({ mes: "2026-12-01", hoje, fechadoEm: null, esperando: false, aceitos: 0 })).toEqual({ texto: "nenhum repasse ainda", tom: "neutro" });
  });
  test("quantos repasses: N de N quando fechou; N de E pelo jeito do mês anterior; só N sem saber", () => {
    expect(r.contagemTexto({ feitos: 3, fechado: true, anteriores: 3 })).toBe("3 de 3");
    expect(r.contagemTexto({ feitos: 1, fechado: false, anteriores: 2 })).toBe("1 de 2");
    expect(r.contagemTexto({ feitos: 0, fechado: false, anteriores: 1 })).toBe("0 de 1");
    expect(r.contagemTexto({ feitos: 3, fechado: false, anteriores: 2 })).toBe("3");
    expect(r.contagemTexto({ feitos: 2, fechado: false, anteriores: 0 })).toBe("2");
  });
});
