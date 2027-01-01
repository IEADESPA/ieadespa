// FASE 10, Financeiro, a 2ª leva (18/12/2026), issue #137: a regra pura das DESPESAS DA CONGREGAÇÃO (shared/finDespesas.js). As regras são as da
// issue (os comentários de 10/12 e de 18/12) e o desenho r38 (o exemplo dele): a luz de Vila Nova, R$ 180,00, com R$ 150,00 no caixa. Dados de mentira.
const L = require("../finLancamentos");
const d = require("../finDespesas");
const saldos = require("../finSaldos");

const TIPOS = new Map([[1, { nome: "Luz", ativo: true }], [2, { nome: "Água", ativo: true }], [9, { nome: "Combustível", ativo: false }]]);
const HOJE = "2027-02-09";
const LUZ = { tipoId: 1, detalhe: " conta de janeiro ", valor: "180,00", dia: "2027-02-15", quemPaga: "GERAL", repete: true };
const cadastro = (dados, extra = {}) => d.validarCadastro(dados, { hoje: HOJE, tipos: TIPOS, ...extra });

describe("o mês da despesa: o da data, salvo o prazo do dia 5 do mês seguinte (r27)", () => {
  test("a luz que vence em 15/02, cadastrada em 09/02: fevereiro, no prazo", () => {
    expect(d.mesDaDespesa({ dia: "2027-02-15", hoje: "2027-02-09" })).toEqual({ mes: "2027-02-01", foraDoPrazo: false });
  });
  test("a de janeiro cadastrada até o dia 5 de fevereiro: janeiro (o dia 5 ainda vale)", () => {
    expect(d.mesDaDespesa({ dia: "2027-01-28", hoje: "2027-02-05" })).toEqual({ mes: "2027-01-01", foraDoPrazo: false });
  });
  test("a de janeiro cadastrada em 09/02 (o exemplo da r38): cai em fevereiro, com advertência", () => {
    expect(d.mesDaDespesa({ dia: "2027-01-28", hoje: "2027-02-09" })).toEqual({ mes: "2027-02-01", foraDoPrazo: true });
  });
  test("a de janeiro cadastrada em 06/03: o prazo de fevereiro também passou, cai em março", () => {
    expect(d.mesDaDespesa({ dia: "2027-01-28", hoje: "2027-03-06" })).toEqual({ mes: "2027-03-01", foraDoPrazo: true });
  });
  test("a que vence no mês que vem: o mês dela, no prazo", () => {
    expect(d.mesDaDespesa({ dia: "2027-03-10", hoje: "2027-02-09" })).toEqual({ mes: "2027-03-01", foraDoPrazo: false });
  });
  test("o mês já fechado pelo Conselho Fiscal não recebe: cai no seguinte, com advertência", () => {
    expect(d.mesDaDespesa({ dia: "2027-01-28", hoje: "2027-02-03", fechados: ["2027-01-01"] })).toEqual({ mes: "2027-02-01", foraDoPrazo: true });
  });
  test("o prazo de um mês é o dia 5 do seguinte", () => {
    expect(d.prazoDoMes("2027-01-01")).toBe("2027-02-05");
    expect(d.prazoDoMes("2027-12-01")).toBe("2028-01-05");
  });
});

describe("o cadastro (a congregação ou a área por ela)", () => {
  test("a luz de Vila Nova: o tipo da lista, o detalhe sem os espaços, R$ 180,00 em centavos, o mês e a marca de repetir", () => {
    expect(cadastro(LUZ)).toEqual({ ok: true, tipoId: 1, detalhe: "conta de janeiro", valor: 18000, dia: "2027-02-15", mes: "2027-02-01",
      foraDoPrazo: false, quemPaga: "GERAL", repete: true });
  });
  test("o valor em número também vale; sem a marca, não repete", () => {
    const r = cadastro({ ...LUZ, valor: 50, repete: undefined, quemPaga: "CONGREGACAO", dia: "2027-02-08" });
    expect(r).toMatchObject({ ok: true, valor: 5000, repete: false, quemPaga: "CONGREGACAO" });
  });
  test("a de janeiro depois do dia 5: aceita, no mês seguinte, com advertência", () => {
    expect(cadastro({ ...LUZ, dia: "2027-01-28", quemPaga: "CONGREGACAO" })).toMatchObject({ ok: true, mes: "2027-02-01", foraDoPrazo: true });
  });
  test("o tipo: só um da lista que está ligado", () => {
    for (const tipoId of [9, 99, "1; DROP TABLE x", null, undefined, {}, [1], 1.5, -1]) {
      expect(cadastro({ ...LUZ, tipoId })).toEqual({ ok: false, mensagem: d.MSG.TIPO });
    }
    expect(cadastro({ ...LUZ, tipoId: "2" })).toMatchObject({ ok: true, tipoId: 2 });
  });
  test("o detalhe: obrigatório, texto, até 120 letras", () => {
    for (const detalhe of ["", "   ", null, undefined, 5, ["a"], { a: 1 }, "x".repeat(121), "linha\u0000nula"]) {
      expect(cadastro({ ...LUZ, detalhe })).toEqual({ ok: false, mensagem: d.MSG.DETALHE });
    }
    expect(cadastro({ ...LUZ, detalhe: "x".repeat(120) })).toMatchObject({ ok: true });
  });
  test("o valor: maior que zero, até 2 casas, nada de lixo", () => {
    for (const valor of [0, "0,00", -5, "-1", "abc", "1,234", 1.234, null, undefined, {}, [], "9999999999,00", Infinity, NaN]) {
      expect(cadastro({ ...LUZ, valor })).toEqual({ ok: false, mensagem: d.MSG.VALOR });
    }
  });
  test("a data: que exista; nunca de 2026 (já está no saldo de abertura); nem mais de um ano à frente", () => {
    for (const dia of ["2027-02-30", "15/02/2027", "", null, 20270215, "0001-01-01"]) {
      expect(cadastro({ ...LUZ, dia }).ok).toBe(false);
    }
    expect(cadastro({ ...LUZ, dia: "2026-12-20" })).toEqual({ ok: false, mensagem: d.MSG.NO_SALDO_DE_ABERTURA });
    expect(cadastro({ ...LUZ, dia: "2028-02-10" })).toEqual({ ok: false, mensagem: d.MSG.DIA_LONGE });
    expect(cadastro({ ...LUZ, dia: "2028-02-09" })).toMatchObject({ ok: true });
  });
  test("na homologação, antes da virada, a de 2026 vale (para ele testar em dezembro)", () => {
    expect(d.validarCadastro({ ...LUZ, dia: "2026-12-20" }, { hoje: "2026-12-18", tipos: TIPOS, homologacao: true })).toMatchObject({ ok: true, mes: "2026-12-01" });
    expect(d.validarCadastro({ ...LUZ, dia: "2026-12-20" }, { hoje: "2026-12-18", tipos: TIPOS })).toEqual({ ok: false, mensagem: d.MSG.NO_SALDO_DE_ABERTURA });
  });
  test("a congregação já pagou: o 'pago em' não passa de hoje", () => {
    expect(cadastro({ ...LUZ, quemPaga: "CONGREGACAO", dia: "2027-02-10" })).toEqual({ ok: false, mensagem: d.MSG.PAGO_DEPOIS_DE_HOJE });
    expect(cadastro({ ...LUZ, quemPaga: "CONGREGACAO", dia: HOJE })).toMatchObject({ ok: true });
  });
  test("quem paga: a Geral ou a congregação; a marca de repetir só sim ou não", () => {
    for (const quemPaga of ["geral", "AREA", "", null, 1]) expect(cadastro({ ...LUZ, quemPaga })).toEqual({ ok: false, mensagem: d.MSG.QUEM_PAGA });
    for (const repete of ["sim", 1, "true", {}]) expect(cadastro({ ...LUZ, repete })).toEqual({ ok: false, mensagem: d.MSG.REPETE });
  });
  test("o pedido quebrado não derruba a regra", () => {
    for (const dados of [null, undefined, [], "texto", 5]) expect(cadastro(dados).ok).toBe(false);
  });
});

describe("a que repete todo mês: a próxima nasce no dia 1º com o último valor, uma de cada vez", () => {
  const ULTIMA = { serieId: 7, serieMes: "2027-02-01", repete: true, valor: 18000, dia: "2027-02-15", tipoId: 1, detalhe: "conta de janeiro", quemPaga: "GERAL" };
  test("em 01/03, a luz de março nasce com R$ 180,00 e o vencimento um mês depois", () => {
    expect(d.proximaDaSerie(ULTIMA, "2027-03-01")).toEqual({ serieId: 7, serieMes: "2027-03-01", valor: 18000, dia: "2027-03-15", tipoId: 1,
      detalhe: "conta de janeiro", quemPaga: "GERAL" });
  });
  test("antes do dia 1º do mês dela, não nasce", () => {
    expect(d.proximaDaSerie(ULTIMA, "2027-02-01")).toBeNull();
  });
  test("tirada a repetição, não nasce mais", () => {
    expect(d.proximaDaSerie({ ...ULTIMA, repete: false }, "2027-03-01")).toBeNull();
  });
  test("meses sem abrir o sistema: só a próxima (a de março); a de abril vem depois que a de março for mandada ou 'não houve'", () => {
    expect(d.proximaDaSerie(ULTIMA, "2027-06-01")).toMatchObject({ serieMes: "2027-03-01" });
  });
  test("o vencimento no dia 31 vira o último dia do mês curto", () => {
    expect(d.proximaDaSerie({ ...ULTIMA, serieMes: "2027-01-01", dia: "2027-01-31" }, "2027-02-01")).toMatchObject({ dia: "2027-02-28" });
  });
  test("conferir e mandar: o valor deste mês, o vencimento conferido e a marca; o tipo, o detalhe e quem paga vêm da série", () => {
    const proxima = d.proximaDaSerie(ULTIMA, "2027-03-01");
    expect(d.validarConferir({ valor: "184,30", dia: "2027-03-16", repete: true }, { proxima, hoje: "2027-03-02" })).toEqual({ ok: true,
      valor: 18430, dia: "2027-03-16", mes: "2027-03-01", foraDoPrazo: false, repete: true });
    expect(d.validarConferir({ valor: "0", dia: "2027-03-16" }, { proxima, hoje: "2027-03-02" })).toEqual({ ok: false, mensagem: d.MSG.VALOR });
    expect(d.validarConferir({ valor: "184,30", dia: "2027-03-16", repete: "x" }, { proxima, hoje: "2027-03-02" })).toEqual({ ok: false, mensagem: d.MSG.REPETE });
  });
});

describe("a Tesouraria Geral aceita: comum ou fixa; acima do valor do Presidente, vai a ele", () => {
  test("o jeito: comum ou fixa", () => {
    expect(d.validarAceite({ jeito: "COMUM" })).toEqual({ ok: true, jeito: "COMUM" });
    expect(d.validarAceite({ jeito: "FIXA" })).toEqual({ ok: true, jeito: "FIXA" });
    for (const jeito of ["comum", "", null, undefined, "AMBOS", 1]) expect(d.validarAceite({ jeito })).toEqual({ ok: false, mensagem: d.MSG.JEITO });
    expect(d.validarAceite(null)).toEqual({ ok: false, mensagem: d.MSG.JEITO });
  });
  test("acima do valor (estritamente): vai ao Presidente; igual ou abaixo, fica aceita", () => {
    expect(d.situacaoDoAceite(200001, 200000)).toBe("PRESIDENTE");
    expect(d.situacaoDoAceite(200000, 200000)).toBe("ACEITA");
    expect(d.situacaoDoAceite(18000, 200000)).toBe("ACEITA");
  });
  test("sem o valor ainda definido pelo Presidente, toda despesa vai a ele (nada grande passa sem ele)", () => {
    expect(d.situacaoDoAceite(5000, null)).toBe("PRESIDENTE");
  });
  test("o motivo de não aceitar ou não autorizar: obrigatório, até 300 letras", () => {
    expect(d.lerMotivo("  a nota é de outra congregação ")).toBe("a nota é de outra congregação");
    for (const m of ["", "   ", null, undefined, 3, ["x"], "x".repeat(301)]) expect(d.lerMotivo(m)).toBeNull();
  });
});

describe("em espécie, do caixa único da Geral (a resposta de 18/12/2026): só com a espécie que está lá", () => {
  test("a luz de R$ 180,00 com R$ 1.100,00 em espécie no caixa: paga; com R$ 180,00 exatos, também", () => {
    expect(d.especiePermite({ especie: 110000, valor: 18000 })).toEqual({ ok: true });
    expect(d.especiePermite({ especie: 18000, valor: 18000 })).toEqual({ ok: true });
  });
  test("com menos espécie que a conta (ou nenhuma): recusa, com o que há, e pede a conta geral", () => {
    expect(d.especiePermite({ especie: 15000, valor: 18000 })).toEqual({ ok: false,
      mensagem: "No caixa da Geral há R$ 150,00 em espécie: não dá para pagar R$ 180,00 em espécie. Pague pela conta geral (Pix)." });
    expect(d.especiePermite({ especie: 0, valor: 18000 })).toEqual({ ok: false,
      mensagem: "No caixa da Geral não há espécie: não dá para pagar R$ 180,00 em espécie. Pague pela conta geral (Pix)." });
  });
});

describe("o caixa da congregação: com saldo, paga a conta inteira; zerado ou negativo, a comum espera", () => {
  test("a luz de R$ 180,00 com R$ 150,00 no caixa: paga, e o caixa fica em −R$ 30,00, a recompor", () => {
    expect(d.caixaPermite({ jeito: "COMUM", caixa: 15000 })).toEqual({ ok: true });
    expect(d.contaDoCaixa({ caixa: 15000, valor: 18000 })).toEqual({ depois: -3000, aRecompor: 3000 });
  });
  test("o caixa cobre: sem nada a recompor", () => {
    expect(d.contaDoCaixa({ caixa: 15000, valor: 5000 })).toEqual({ depois: 10000, aRecompor: 0 });
  });
  test("o caixa zerado ou negativo: a comum não se paga nem se repõe", () => {
    expect(d.caixaPermite({ jeito: "COMUM", caixa: 0 })).toEqual({ ok: false, mensagem: d.MSG.CAIXA_ZERADO });
    expect(d.caixaPermite({ jeito: "COMUM", caixa: -3000 })).toEqual({ ok: false, mensagem: d.MSG.CAIXA_NEGATIVO });
  });
  test("a fixa sai do repasse, antes de dividir: o caixa não a segura", () => {
    expect(d.caixaPermite({ jeito: "FIXA", caixa: 0 })).toEqual({ ok: true });
    expect(d.caixaPermite({ jeito: "FIXA", caixa: -3000 })).toEqual({ ok: true });
  });
});

describe("o pagamento (a Geral paga) e a reposição (a congregação já pagou)", () => {
  const OPC = { hoje: "2027-02-12" };
  test("o dia (sem dia, hoje), de onde e nada depois de hoje nem de 2026", () => {
    expect(d.validarPagamento({ dia: "2027-02-12", de: "CONTA_GERAL" }, OPC)).toEqual({ ok: true, dia: "2027-02-12", de: "CONTA_GERAL" });
    expect(d.validarPagamento({ de: "ESPECIE" }, OPC)).toEqual({ ok: true, dia: "2027-02-12", de: "ESPECIE" });
    expect(d.validarPagamento({ dia: "2027-02-13", de: "CONTA_GERAL" }, OPC)).toEqual({ ok: false, mensagem: d.MSG.PAGO_DEPOIS_DE_HOJE });
    expect(d.validarPagamento({ dia: "2026-12-30", de: "CONTA_GERAL" }, OPC)).toEqual({ ok: false, mensagem: d.MSG.NO_SALDO_DE_ABERTURA });
    expect(d.validarPagamento({ dia: "2027-02-31", de: "CONTA_GERAL" }, OPC)).toEqual({ ok: false, mensagem: d.MSG.DIA });
    for (const de of ["conta", "", null, "PIX", 1]) expect(d.validarPagamento({ dia: "2027-02-12", de }, OPC)).toEqual({ ok: false, mensagem: d.MSG.DE_ONDE });
    expect(d.validarPagamento(null, OPC).ok).toBe(false);
  });
});

describe("cada ato na situação certa", () => {
  test("aceitar e não aceitar: só a que espera a Geral", () => {
    expect(d.podeNaSituacao("aceitar", "ESPERA")).toEqual({ ok: true });
    for (const s of ["ACEITA", "PAGA", "PRESIDENTE", "NAO_ACEITA", "NAO_AUTORIZADA", "NAO_HOUVE"]) {
      expect(d.podeNaSituacao("aceitar", s)).toEqual({ ok: false, mensagem: d.MSG.JA_DECIDIDA });
      expect(d.podeNaSituacao("naoAceitar", s)).toEqual({ ok: false, mensagem: d.MSG.JA_DECIDIDA });
    }
  });
  test("autorizar e não autorizar: só a que está no Presidente", () => {
    expect(d.podeNaSituacao("autorizar", "PRESIDENTE")).toEqual({ ok: true });
    expect(d.podeNaSituacao("naoAutorizar", "PRESIDENTE")).toEqual({ ok: true });
    expect(d.podeNaSituacao("autorizar", "ACEITA")).toEqual({ ok: false, mensagem: d.MSG.NAO_ESTA_NO_PRESIDENTE });
  });
  test("pagar: só a aceita (e autorizada, quando foi ao Presidente)", () => {
    expect(d.podeNaSituacao("pagar", "ACEITA")).toEqual({ ok: true });
    expect(d.podeNaSituacao("pagar", "PRESIDENTE")).toEqual({ ok: false, mensagem: d.MSG.NAO_ACEITA_AINDA });
    expect(d.podeNaSituacao("pagar", "ESPERA")).toEqual({ ok: false, mensagem: d.MSG.NAO_ACEITA_AINDA });
    expect(d.podeNaSituacao("pagar", "PAGA")).toEqual({ ok: false, mensagem: d.MSG.JA_PAGA });
  });
  test("quem autorizou não anota o pagamento da mesma despesa; outra pessoa, sim (a regra dele de 22/12/2026)", () => {
    expect(d.podePagar({ situacao: "ACEITA", autorizadaPor: 70001, por: 70001 })).toEqual({ ok: false,
      mensagem: "Quem autorizou esta despesa não anota o pagamento dela: outra pessoa da Tesouraria Geral anota." });
    expect(d.podePagar({ situacao: "ACEITA", autorizadaPor: 70001, por: 60001 })).toEqual({ ok: true });
    // a que não foi ao Presidente não tem quem autorizou: qualquer um da Tesouraria Geral paga
    expect(d.podePagar({ situacao: "ACEITA", autorizadaPor: null, por: 70001 })).toEqual({ ok: true });
    // a situação vem antes: a já paga diz que já foi paga
    expect(d.podePagar({ situacao: "PAGA", autorizadaPor: 70001, por: 70001 })).toEqual({ ok: false, mensagem: d.MSG.JA_PAGA });
  });
  test("anexar a nota: a que está andando ou já paga; nunca a recusada nem a que não houve", () => {
    for (const s of ["ESPERA", "PRESIDENTE", "ACEITA", "PAGA"]) expect(d.podeNaSituacao("anexarNota", s)).toEqual({ ok: true });
    for (const s of ["NAO_ACEITA", "NAO_AUTORIZADA", "NAO_HOUVE"]) expect(d.podeNaSituacao("anexarNota", s)).toEqual({ ok: false, mensagem: d.MSG.ENCERRADA });
  });
  test("um ato que não existe nunca passa", () => {
    expect(d.podeNaSituacao("apagar", "ESPERA").ok).toBe(false);
    expect(d.podeNaSituacao("__proto__", "ESPERA").ok).toBe(false);
  });
});

describe("falta a nota (até o fechamento; o mês fecha assim mesmo, com advertência)", () => {
  test("andando ou paga, sem a nota: falta", () => {
    for (const situacao of ["ESPERA", "PRESIDENTE", "ACEITA", "PAGA"]) expect(d.faltaNota({ situacao, temNota: false })).toBe(true);
  });
  test("com a nota, ou recusada, ou não houve: não falta", () => {
    expect(d.faltaNota({ situacao: "PAGA", temNota: true })).toBe(false);
    for (const situacao of ["NAO_ACEITA", "NAO_AUTORIZADA", "NAO_HOUVE"]) expect(d.faltaNota({ situacao, temNota: false })).toBe(false);
  });
});

describe("o texto da situação (as etiquetas do desenho)", () => {
  test("cada situação", () => {
    expect(d.situacaoTexto({ situacao: "ESPERA" })).toBe("esperando a Geral");
    expect(d.situacaoTexto({ situacao: "PRESIDENTE" })).toBe("no Presidente");
    expect(d.situacaoTexto({ situacao: "ACEITA", quemPaga: "GERAL", jeito: "COMUM" }, { caixa: 100 })).toBe("aceita · a Geral paga");
    expect(d.situacaoTexto({ situacao: "ACEITA", quemPaga: "CONGREGACAO", jeito: "COMUM" }, { caixa: 100 })).toBe("aceita · a Geral repõe");
    expect(d.situacaoTexto({ situacao: "ACEITA", quemPaga: "GERAL", jeito: "COMUM" }, { caixa: 0 })).toBe("caixa zerado: espera dinheiro");
    expect(d.situacaoTexto({ situacao: "ACEITA", quemPaga: "GERAL", jeito: "COMUM" }, { caixa: -3000 })).toBe("caixa negativo: espera dinheiro");
    expect(d.situacaoTexto({ situacao: "ACEITA", quemPaga: "GERAL", jeito: "FIXA" }, { caixa: -3000 })).toBe("aceita · a Geral paga");
    expect(d.situacaoTexto({ situacao: "PAGA", quemPaga: "GERAL" })).toBe("paga pela Geral");
    expect(d.situacaoTexto({ situacao: "PAGA", quemPaga: "CONGREGACAO" })).toBe("reposta");
    expect(d.situacaoTexto({ situacao: "NAO_ACEITA" })).toBe("não aceita");
    expect(d.situacaoTexto({ situacao: "NAO_AUTORIZADA" })).toBe("não autorizada");
    expect(d.situacaoTexto({ situacao: "NAO_HOUVE" })).toBe("não houve este mês");
  });
});

describe("o caixa na tela das despesas (o desenho r38): a paga inteira e a linha da última despesa", () => {
  // Vila Nova: tinha R$ 150,00; a luz de R$ 180,00, paga inteira pela Geral, deixou o caixa em −R$ 30,00; a limpeza reposta antes cabia no caixa
  const LINHAS = [
    { tipo: "pix", valor: 20000, saldo: 20000 },
    { tipo: "despesa", valor: -5000, saldo: 15000, despesa: { id: 104, tipo: "Limpeza", quemPaga: "CONGREGACAO" } },
    { tipo: "despesa", valor: -18000, saldo: -3000, despesa: { id: 105, tipo: "Luz", quemPaga: "GERAL" } }
  ];
  test("paga inteira: a despesa que deixou o caixa negativo (a Geral pagou a conta toda, além do caixa)", () => {
    expect([...d.pagasInteiras(LINHAS)]).toEqual([105]);
    expect([...d.pagasInteiras([])]).toEqual([]);
  });
  test("a linha do cartão do caixa: o tipo, quem pagou e se foi inteira", () => {
    expect(d.tituloNoCaixa(LINHAS[2])).toBe("A luz, paga inteira pela Geral");
    expect(d.tituloNoCaixa(LINHAS[1])).toBe("A limpeza, reposta pela Geral");
    expect(d.tituloNoCaixa({ tipo: "despesa", valor: -9000, saldo: -1000, despesa: { id: 9, tipo: "Gás", quemPaga: "CONGREGACAO" } })).toBe("O gás, reposto inteiro pela Geral");
    // o tipo novo da Tesouraria Geral e "Outras": sem o artigo (o sistema não adivinha o gênero)
    for (const tipo of ["Combustível", "Outras", "constructor"]) expect(d.tituloNoCaixa({ tipo: "despesa", valor: -9000, saldo: 0, despesa: { id: 9, tipo, quemPaga: "GERAL" } })).toBe(`${tipo}, paga pela Geral`);
  });
});

describe("o caixa da congregação com as despesas do mês (o desenho r38, \"O caixa em fevereiro: as despesas\")", () => {
  // o do desenho: o caixa em 01/02 era R$ 7.140,00; a reforma, os produtos e a luz saem dele; o aluguel é fixa e não mexe
  const LIVRO = { abertura: { valor: 700000, dia: "2026-12-31" }, pix: [{ dia: "2027-01-31", valor: 14000, n: 1 }, { dia: "2027-02-11", valor: 1000, n: 1 }],
    entregas: [], partes: [], acertos: [],
    despesas: [{ id: 7, dia: "2027-02-03", valor: 694000, tipo: "Manutenção", detalhe: "reforma do banheiro", quemPaga: "GERAL" },
      { id: 8, dia: "2027-02-10", valor: 5000, tipo: "Limpeza", detalhe: "produtos", quemPaga: "CONGREGACAO" },
      { id: 9, dia: "2027-02-12", valor: 18000, tipo: "Luz", detalhe: "conta de janeiro", quemPaga: "GERAL" }] };
  const ALUGUEL = { id: 6, dia: "2027-02-05", valor: 90000, tipo: "Aluguel", detalhe: "salão de fevereiro", quemPaga: "GERAL", mes: "2027-02-01" };
  test("quanto tinha no dia 1º, cada despesa com o caixa de verdade depois dela, e a fixa sem mexer no caixa", () => {
    const r = saldos.despesasNoMes(LIVRO, [ALUGUEL], "2027-02-01");
    expect(r.inicio).toBe(714000);
    expect(r.linhas.map((l) => [l.id, l.dia, l.jeito, l.fica])).toEqual([[7, "2027-02-03", "COMUM", 20000], [6, "2027-02-05", "FIXA", 20000],
      [8, "2027-02-10", "COMUM", 15000], [9, "2027-02-12", "COMUM", -2000]]);
    expect(r.linhas[1]).toEqual({ ...ALUGUEL, jeito: "FIXA", fica: 20000 });
  });
  test("o Pix de dois meses seguidos não se mistura no dia 1º; a despesa de outro mês não entra; no mesmo dia, a fixa vem depois", () => {
    const r = saldos.despesasNoMes({ ...LIVRO, despesas: [...LIVRO.despesas, { id: 3, dia: "2027-01-20", valor: 100, tipo: "Gás", detalhe: "botijão", quemPaga: "GERAL" }] },
      [{ ...ALUGUEL, dia: "2027-02-03" }], "2027-02-01");
    expect(r.inicio).toBe(713900);
    expect(r.linhas.map((l) => l.id)).toEqual([7, 6, 8, 9]);
    expect(saldos.despesasNoMes({ ...LIVRO, despesas: [] }, [], "2027-02-01")).toEqual({ inicio: 714000, linhas: [] });
  });
  test("em janeiro, o saldo de abertura (lançado no dia 1º) já é o que o caixa tinha no dia 1º", () => {
    const janeiro = { ...LIVRO, abertura: { valor: 245000, dia: "2027-01-01" }, pix: [{ dia: "2027-01-01", valor: 100, n: 1 }], despesas: [] };
    expect(saldos.despesasNoMes(janeiro, [], "2027-01-01")).toEqual({ inicio: 245000, linhas: [] });
  });
  test("o cartão do caixa: o saldo, quanto recompor e a última despesa que saiu dele", () => {
    expect(d.caixaDoExtrato(saldos.extrato(LIVRO))).toEqual({ saldo: -2000, aRecompor: 2000,
      ultimaDespesa: { dia: "2027-02-12", titulo: "A luz, paga inteira pela Geral", valor: 18000, antes: 16000, depois: -2000 } });
    expect(d.caixaDoExtrato(saldos.extrato({ ...LIVRO, despesas: [] }))).toEqual({ saldo: 715000, aRecompor: 0, ultimaDespesa: null });
  });
});

describe("os tipos (a lista da Tesouraria Geral) e o valor do Presidente", () => {
  test("o tipo novo: o nome (até 40) e o exemplo (até 80, opcional); o nome que já existe não entra", () => {
    expect(d.validarTipoNovo({ nome: " Dedetização ", exemplo: " a visita do mês " }, { nomes: ["Luz", "Água"] }))
      .toEqual({ ok: true, nome: "Dedetização", exemplo: "a visita do mês" });
    expect(d.validarTipoNovo({ nome: "Gás" }, { nomes: [] })).toEqual({ ok: true, nome: "Gás", exemplo: null });
    expect(d.validarTipoNovo({ nome: " luz " }, { nomes: ["Luz"] })).toEqual({ ok: false, mensagem: d.MSG.TIPO_REPETIDO });
    for (const nome of ["", " ", null, 5, "x".repeat(41)]) expect(d.validarTipoNovo({ nome }, { nomes: [] })).toEqual({ ok: false, mensagem: d.MSG.TIPO_NOME });
    expect(d.validarTipoNovo({ nome: "Gás", exemplo: "x".repeat(81) }, { nomes: [] })).toEqual({ ok: false, mensagem: d.MSG.TIPO_EXEMPLO });
    expect(d.validarTipoNovo({ nome: "Gás", exemplo: 5 }, { nomes: [] })).toEqual({ ok: false, mensagem: d.MSG.TIPO_EXEMPLO });
  });
  test("o valor do Presidente: maior que zero", () => {
    expect(d.validarLimite({ valor: "2.000,00" })).toEqual({ ok: true, valor: 200000 });
    for (const valor of ["0", -1, "abc", null]) expect(d.validarLimite({ valor })).toEqual({ ok: false, mensagem: d.MSG.LIMITE });
  });
});

test("o dinheiro sai em reais do jeito da casa (L.reais)", () => {
  expect(L.reais(-3000)).toBe("-30,00");
});

describe("#354: a comum só se paga com a nota, porque o dinheiro sai do caixa da igreja", () => {
  const D = require("../finDespesas");
  const SEM = "Falta a nota: o dinheiro sai do caixa da igreja, e sem ela a Geral não";
  test("sem a nota: a comum é recusada, a paga e a reposta", () => {
    expect(D.notaPermite({ jeito: "COMUM", quemPaga: "GERAL", temNota: false })).toEqual({ ok: false, mensagem: `${SEM} paga. Anexe a nota aqui ou espere a congregação anexar.` });
    expect(D.notaPermite({ jeito: "COMUM", quemPaga: "CONGREGACAO", temNota: false })).toEqual({ ok: false, mensagem: `${SEM} repõe. Anexe a nota aqui ou espere a congregação anexar.` });
  });
  test("com a nota, e a fixa (a nota dela vem até o fechamento)", () => {
    expect(D.notaPermite({ jeito: "COMUM", quemPaga: "GERAL", temNota: true })).toEqual({ ok: true });
    expect(D.notaPermite({ jeito: "FIXA", quemPaga: "GERAL", temNota: false })).toEqual({ ok: true });
  });
});
