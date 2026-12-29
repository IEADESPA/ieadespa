// A regra pura de "Para o contador" (parte 13, issue #129; tela aprovada r21 "r21-contador"; as respostas dele de 08/12/2026): os prazos, os 12
// meses do ano, o pacote, o livro diário, o resultado do período, o razão, os balancetes e o que falta de cada congregação. Valores em centavos.
const r = require("../finContador");

describe("os prazos da Receita e o ano pedido", () => {
  test("o último dia útil do mês (segunda a sexta)", () => {
    expect(r.ultimoDiaUtil(2027, 6)).toBe("2027-06-30");
    expect(r.ultimoDiaUtil(2027, 7)).toBe("2027-07-30");
    expect(r.ultimoDiaUtil(2028, 6)).toBe("2028-06-30");
    expect(r.ultimoDiaUtil(2028, 7)).toBe("2028-07-31");
    expect(r.ultimoDiaUtil(2028, 9)).toBe("2028-09-29");
  });
  test("o pacote vai em janeiro do ano seguinte; a ECD e a ECF, no último dia útil de junho e de julho", () => {
    expect(r.prazos(2027)).toEqual({ pacote: "2028-01", ecd: "2028-06-30", ecf: "2028-07-31" });
  });
  test("o ano pedido: de 2027 até o de hoje; vazio é o padrão (null); o resto é inválido (false)", () => {
    expect(r.anoPedido(undefined, "2027-11-20")).toBeNull();
    expect(r.anoPedido("", "2027-11-20")).toBeNull();
    expect(r.anoPedido("2027", "2027-11-20")).toBe(2027);
    expect(r.anoPedido("2028", "2027-11-20")).toBe(false);
    expect(r.anoPedido("2026", "2027-11-20")).toBe(false);
    expect(r.anoPedido("27", "2027-11-20")).toBe(false);
    expect(r.anoPedido(["2027"], "2027-11-20")).toBe(false);
    expect(r.anoPedido("2027", "2026-12-08")).toBe(2027);
  });
  test("o ano padrão é o do último mês fechado pelo Conselho Fiscal (em janeiro ainda se manda o ano que passou); sem nenhum, o de hoje", () => {
    expect(r.anoPadrao(new Set(["2027-11", "2027-12"]), "2028-01-20")).toBe(2027);
    expect(r.anoPadrao(new Set(["2027-12", "2028-01"]), "2028-02-20")).toBe(2028);
    expect(r.anoPadrao(new Set(), "2027-03-02")).toBe(2027);
    expect(r.anoPadrao(new Set(), "2026-12-08")).toBe(2027);
  });
});

describe("o ano numa linha", () => {
  const fechados = new Set(["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08", "2027-09", "2027-10"]);
  test("verde o fechado pelo Conselho; 'agora' o 1º que falta fechar; depois, os que não chegaram", () => {
    const m = r.mesesDoAno(2027, fechados, "2027-11-20");
    expect(m).toHaveLength(12);
    expect(m.slice(0, 10).every((x) => x.estado === "fechado")).toBe(true);
    expect(m[10]).toEqual({ mes: "2027-11", estado: "agora" });
    expect(m[11]).toEqual({ mes: "2027-12", estado: "depois" });
  });
  test("um mês passado que não fechou e outro depois dele: o 1º é 'agora', o outro 'aberto'", () => {
    const m = r.mesesDoAno(2027, new Set(["2027-01"]), "2027-03-05");
    expect(m.slice(0, 4).map((x) => x.estado)).toEqual(["fechado", "agora", "aberto", "depois"]);
  });
  test("até que mês o pacote está pronto: os meses fechados seguidos desde janeiro", () => {
    expect(r.ateMes(r.mesesDoAno(2027, fechados, "2027-11-20"))).toBe(10);
    expect(r.ateMes(r.mesesDoAno(2027, new Set(["2027-02"]), "2027-03-20"))).toBe(0);
    expect(r.ateMes(r.mesesDoAno(2027, new Set(), "2027-01-20"))).toBe(0);
  });
  test("o pacote: os 3 livros prontos até o mês; a base das demonstrações só com dezembro; extratos, comprovantes e patrimônio ainda não", () => {
    const p = r.situacaoDoPacote(10);
    expect(p.itens.map((x) => [x.chave, x.estado])).toEqual([["diario", "pronto"], ["razao", "pronto"], ["balancetes", "pronto"], ["base", "depois"],
      ["extratos", "ainda-nao"], ["comprovantes", "ainda-nao"], ["patrimonio", "ainda-nao"]]);
    expect(p.emDia).toBe(3);
    expect(r.situacaoDoPacote(12).itens[3].estado).toBe("pronto");
    expect(r.situacaoDoPacote(12).emDia).toBe(4);
    expect(r.situacaoDoPacote(0).itens.slice(0, 4).map((x) => x.estado)).toEqual(["nenhum", "nenhum", "nenhum", "depois"]);
    expect(r.situacaoDoPacote(0).emDia).toBe(0);
  });
});

// a massa: 2 repasses de Vila Nova e 1 de Bela Vista; as despesas congregacionais de Vila Nova; uma entrada de UMADESPA, duas saídas (uma estornada
// depois) e o rateio para o Presidente (com um estorno do rateio)
const REPASSES = [
  { id: 11, mes: "2027-01", dia: "2027-01-21", congregacao: "Vila Nova", numero: 2, de: "2027-01-11", ate: "2027-01-20", recibo: "0538", dizimos: 550000, ofertas: 61000 },
  { id: 10, mes: "2027-01", dia: "2027-01-11", congregacao: "Vila Nova", numero: 1, de: "2027-01-01", ate: "2027-01-10", recibo: "0512", dizimos: 500000, ofertas: 84000 },
  { id: 12, mes: "2027-01", dia: "2027-02-01", congregacao: "Bela Vista", numero: 1, de: "2027-01-01", ate: "2027-01-31", recibo: "0571", dizimos: 1000000, ofertas: 95000 }
];
const DESPESAS = [{ dia: "2027-02-01", congregacao: "Vila Nova", mes: "2027-01", valor: 125000 }];
const MOV = [
  { id: 1, dia: "2027-01-01", tipo: "ABERTURA", valor: 1000000, descricao: "Saldo de abertura", centro: "Presidente", grupo: "tesouro", centroId: 1 },
  { id: 5, dia: "2027-01-15", tipo: "ENTRADA", categoria: "OFERTA_CULTO", valor: 30000, descricao: "Oferta do culto da mocidade", centro: "UMADESPA", grupo: "departamentos", centroId: 7 },
  { id: 6, dia: "2027-01-20", tipo: "SAIDA", valor: -45000, descricao: "Conta de luz da Sede", centro: "Tesouro Geral", grupo: "tesouro", centroId: 2 },
  { id: 7, dia: "2027-01-25", tipo: "SAIDA", valor: -20000, descricao: "Lanche do congresso", centro: "UMADESPA", grupo: "departamentos", centroId: 7 },
  { id: 8, dia: "2027-02-02", tipo: "RATEIO", valor: 300000, descricao: "Rateio de janeiro: 30% do Presidente", centro: "Presidente", grupo: "tesouro", centroId: 1 },
  { id: 9, dia: "2027-02-03", tipo: "ESTORNO", valor: 20000, descricao: "Lançada em dobro", centro: "UMADESPA", grupo: "departamentos", centroId: 7, estornoDe: "SAIDA" },
  { id: 13, dia: "2027-02-04", tipo: "ESTORNO", valor: -300000, descricao: "Rateio refeito", centro: "Presidente", grupo: "tesouro", centroId: 1, estornoDe: "RATEIO" }
];

describe("o livro diário (regime de caixa, sem nome de membro)", () => {
  const d = r.diario({ repasses: REPASSES, despesas: DESPESAS, movimentos: MOV });
  test("por dia: os repasses, as despesas congregacionais e os movimentos da Geral; o saldo de abertura não entra", () => {
    expect(d.map((x) => [x.dia, x.tipo])).toEqual([
      ["2027-01-11", "Repasse"], ["2027-01-15", "Entrada"], ["2027-01-20", "Saída"], ["2027-01-21", "Repasse"], ["2027-01-25", "Saída"],
      ["2027-02-01", "Repasse"], ["2027-02-01", "Despesas congregacionais"], ["2027-02-02", "Rateio"], ["2027-02-03", "Estorno de saída"],
      ["2027-02-04", "Estorno de rateio"]]);
  });
  test("cada coluna: a entrada, a saída e o que só muda de centro (o rateio); o estorno com o sinal contrário na coluna do original", () => {
    expect(d[0]).toEqual({ dia: "2027-01-11", tipo: "Repasse", historico: "Repasse nº 1 de Vila Nova (01/01 a 10/01), recibo 0512", onde: "Vila Nova",
      entrada: 584000, saida: 0, entreCentros: 0 });
    expect(d[2]).toMatchObject({ historico: "Conta de luz da Sede", onde: "Tesouro Geral", entrada: 0, saida: 45000, entreCentros: 0 });
    expect(d[6]).toMatchObject({ historico: "Despesas congregacionais de Vila Nova (janeiro de 2027)", onde: "Vila Nova", saida: 125000 });
    expect(d[7]).toMatchObject({ entrada: 0, saida: 0, entreCentros: 300000 });
    expect(d[8]).toMatchObject({ historico: "Lançada em dobro", saida: -20000 });
    expect(d[9]).toMatchObject({ entreCentros: -300000 });
  });
});

describe("o resultado do período", () => {
  const res = r.resultado({ repasses: REPASSES, despesas: DESPESAS, movimentos: MOV });
  test("as receitas: os dízimos, as ofertas e o que entrou nos departamentos; as despesas: as das congregações e as saídas por centro", () => {
    expect(res.receitas).toEqual([{ rotulo: "Dízimos", valor: 2050000 }, { rotulo: "Oferta de culto e oferta voluntária", valor: 240000 },
      { rotulo: "Departamentos e secretarias", valor: 30000 }]);
    // a saída de UMADESPA foi estornada: não sobra despesa dos departamentos
    expect(res.despesas).toEqual([{ rotulo: "Despesas das congregações", valor: 125000 }, { rotulo: "Tesouro Geral", valor: 45000 }]);
    expect(res.totalReceitas).toBe(2320000);
    expect(res.totalDespesas).toBe(170000);
    expect(res.superavit).toBe(2150000);
  });
  test("sem nada, as linhas fixas em zero", () => {
    const z = r.resultado({ repasses: [], despesas: [], movimentos: [] });
    expect(z.receitas).toEqual([{ rotulo: "Dízimos", valor: 0 }, { rotulo: "Oferta de culto e oferta voluntária", valor: 0 }]);
    expect(z.despesas).toEqual([{ rotulo: "Despesas das congregações", valor: 0 }]);
    expect(z.superavit).toBe(0);
  });
});

describe("o razão por centro de custo e os balancetes", () => {
  const centros = [{ id: 1, nome: "Presidente" }, { id: 2, nome: "Tesouro Geral" }, { id: 7, nome: "UMADESPA" }, { id: 9, nome: "Convenção" }];
  test("cada centro: o saldo de antes do ano, o saldo de abertura primeiro, as linhas com o saldo e o saldo final; o centro sem nada não entra", () => {
    const z = r.razao({ centros, movimentos: MOV, saldosAntes: new Map([[9, 0], [2, 5000]]) });
    expect(z.map((x) => x.centro)).toEqual(["Presidente", "Tesouro Geral", "UMADESPA"]);
    expect(z[0]).toEqual({ centro: "Presidente", saldoInicial: 0, saldoFinal: 1000000, linhas: [
      { dia: "2027-01-01", tipo: "Saldo de abertura", historico: "Saldo de abertura", valor: 1000000, saldo: 1000000 },
      { dia: "2027-02-02", tipo: "Rateio", historico: "Rateio de janeiro: 30% do Presidente", valor: 300000, saldo: 1300000 },
      { dia: "2027-02-04", tipo: "Estorno de rateio", historico: "Rateio refeito", valor: -300000, saldo: 1000000 }] });
    expect(z[1]).toMatchObject({ saldoInicial: 5000, saldoFinal: -40000 });
  });
  test("#313: o saldo de abertura estornado e o certo ficam juntos no alto do razão e valem desde janeiro; o estorno não é receita nem despesa", () => {
    const x = { centro: "Presidente", grupo: "tesouro", centroId: 1 };
    const corrigido = [...MOV, { ...x, id: 20, dia: "2027-02-05", tipo: "ESTORNO", valor: -1000000, descricao: "valor de outra conta", estornoDe: "ABERTURA" },
      { ...x, id: 21, dia: "2027-01-01", tipo: "ABERTURA", valor: 700000, descricao: "Saldo de abertura" }];
    const z = r.razao({ centros, movimentos: corrigido, saldosAntes: new Map() })[0];
    expect(z.linhas.slice(0, 3).map((l) => [l.tipo, l.saldo])).toEqual([["Saldo de abertura", 1000000], ["Estorno de saldo de abertura", 0], ["Saldo de abertura", 700000]]);
    const de = (movimentos) => r.balancetes({ meses: ["2027-01", "2027-02"], repasses: REPASSES, despesas: DESPESAS, movimentos, centros, saldosAntes: new Map() });
    expect(de(corrigido).map((b) => b.resultado)).toEqual(de(MOV).map((b) => b.resultado));
    expect(de(corrigido).map((b) => b.saldos[0].saldo)).toEqual([700000, 700000]);
    const dias = (movimentos) => r.diario({ repasses: REPASSES, despesas: DESPESAS, movimentos });
    expect(dias(corrigido)).toEqual(dias(MOV));
  });
  test("um balancete por mês: as receitas e as despesas do mês e o saldo de cada centro no fim do mês", () => {
    const b = r.balancetes({ meses: ["2027-01", "2027-02"], repasses: REPASSES, despesas: DESPESAS, movimentos: MOV, centros, saldosAntes: new Map() });
    expect(b.map((x) => x.mes)).toEqual(["2027-01", "2027-02"]);
    // o repasse de Bela Vista foi aceito em 01/02, mas é de janeiro (o mês do relatório): entra no balancete de janeiro
    expect(b[0].resultado.totalReceitas).toBe(2320000);
    expect(b[0].resultado.despesas).toEqual([{ rotulo: "Despesas das congregações", valor: 125000 }, { rotulo: "Tesouro Geral", valor: 45000 },
      { rotulo: "Departamentos e secretarias", valor: 20000 }]);
    expect(b[1].resultado.despesas).toEqual([{ rotulo: "Despesas das congregações", valor: 0 }, { rotulo: "Departamentos e secretarias", valor: -20000 }]);
    expect(b[0].saldos).toEqual([{ centro: "Presidente", saldo: 1000000 }, { centro: "Tesouro Geral", saldo: -45000 }, { centro: "UMADESPA", saldo: 10000 }]);
    expect(b[1].saldos).toEqual([{ centro: "Presidente", saldo: 1000000 }, { centro: "Tesouro Geral", saldo: -45000 }, { centro: "UMADESPA", saldo: 30000 }]);
  });
});

describe("o que a Geral cadastra e anota", () => {
  test("o escritório: o nome (2 a 120 letras) e, se quiser, o contador", () => {
    expect(r.validarEscritorio({ escritorio: "  Escritório Contábil Boa Fé ", contador: "" })).toEqual({ ok: true, escritorio: "Escritório Contábil Boa Fé", contador: null });
    expect(r.validarEscritorio({ escritorio: "Boa Fé", contador: " Ricardo Lemos " })).toEqual({ ok: true, escritorio: "Boa Fé", contador: "Ricardo Lemos" });
    expect(r.validarEscritorio({ escritorio: "B" }).ok).toBe(false);
    expect(r.validarEscritorio({ escritorio: "x".repeat(121) }).ok).toBe(false);
    expect(r.validarEscritorio({ escritorio: "Boa Fé", contador: "R" }).ok).toBe(false);
    expect(r.validarEscritorio({ escritorio: 12 }).ok).toBe(false);
    expect(r.validarEscritorio({ escritorio: "Boa\u0000Fé" }).ok).toBe(false);
  });
  test("anotar a ECD, a ECF ou as demonstrações: o ano (de 2026 até o de hoje) e o dia (do ano até hoje, no máximo 2 anos depois)", () => {
    expect(r.validarAnotacao({ ano: 2027, item: "ECD", dia: "2028-06-26" }, "2028-07-01")).toEqual({ ok: true, ano: 2027, item: "ECD", dia: "2028-06-26" });
    expect(r.validarAnotacao({ ano: 2026, item: "DEMONSTRACOES", dia: "2027-04-20" }, "2027-05-01").ok).toBe(true);
    expect(r.validarAnotacao({ ano: 2027, item: "PACOTE", dia: "2028-01-20" }, "2028-02-01").ok).toBe(false);
    expect(r.validarAnotacao({ ano: 2027, item: "ECD", dia: "2028-07-02" }, "2028-07-01").ok).toBe(false);
    expect(r.validarAnotacao({ ano: 2027, item: "ECD", dia: "2026-12-31" }, "2028-07-01").ok).toBe(false);
    expect(r.validarAnotacao({ ano: 2025, item: "ECD", dia: "2026-06-30" }, "2027-07-01").ok).toBe(false);
    expect(r.validarAnotacao({ ano: "2027", item: "ECF", dia: "2028-07-20" }, "2028-08-01").ok).toBe(false);
    expect(r.validarAnotacao({ ano: 2027, item: "ECF", dia: "2028-02-30" }, "2028-08-01").ok).toBe(false);
  });
});

describe("mandar o pacote: o ano que ainda se anota (A6 do portão de 09/12)", () => {
  test("o pacote de um ano se anota até 2 anos depois dele; depois, recusa com a explicação (e nunca um erro do banco)", () => {
    expect(r.validarMandar(2027, "2027-03-10")).toEqual({ ok: true });
    expect(r.validarMandar(2027, "2029-12-31")).toEqual({ ok: true });
    const v = r.validarMandar(2027, "2030-01-02");
    expect(v.ok).toBe(false);
    expect(v.mensagem).toMatch(/2029/);
  });
});

describe("o que vai no pacote: só o repasse que o Conselho Fiscal já fechou (A7 do portão de 09/12)", () => {
  const jan = new Set(["2027-01"]), janFev = new Set(["2027-01", "2027-02"]);
  test("o do mês fechado, retratado no fechamento dele: vai", () => {
    expect(r.repasseNoPacote({ mes: "2027-01", retratoMes: "2027-01" }, jan)).toBe(true);
  });
  test("o atrasado de janeiro (ou o da congregação que não fechou) é conferido em fevereiro: só vai quando fevereiro fechar", () => {
    expect(r.repasseNoPacote({ mes: "2027-01", retratoMes: null }, jan)).toBe(false);
    // fevereiro fechou e a congregação ainda não fechou janeiro (sem retrato): vai com março
    expect(r.repasseNoPacote({ mes: "2027-01", retratoMes: null }, janFev)).toBe(false);
    expect(r.repasseNoPacote({ mes: "2027-01", retratoMes: "2027-02" }, jan)).toBe(false);
    expect(r.repasseNoPacote({ mes: "2027-01", retratoMes: "2027-02" }, janFev)).toBe(true);
  });
  test("o do mês ainda aberto: não vai", () => {
    expect(r.repasseNoPacote({ mes: "2027-02", retratoMes: null }, jan)).toBe(false);
  });
});

// #159 (16/12/2026): o mês reaberto e fechado de novo, com folhas corrigidas pela Tesouraria Geral: o relatório refeito e o acerto da parte da Geral
describe("#159: o acerto da reabertura no pacote do contador", () => {
  // a folha de R$ 200,00 que era R$ 100,00 (12/03) e, na 2ª reabertura, a oferta de culto que era dízimo (20/03); a correção que não mudou nada
  // nos dízimos nem nas ofertas (a forma) não faz linha, mas o mês continua refeito
  const LINHAS = [
    { id: 1, congregacaoId: 2, congregacao: "Vila Nova", mes: "2027-01", dia: "2027-03-12", dizimos: 1040000, ofertas: 145000, dizimosRecibo: 1050000, ofertasRecibo: 145000 },
    { id: 3, congregacaoId: 2, congregacao: "Vila Nova", mes: "2027-01", dia: "2027-03-20", dizimos: 1050000, ofertas: 135000, dizimosRecibo: 1050000, ofertasRecibo: 145000 },
    { id: 2, congregacaoId: 5, congregacao: "Bela Vista", mes: "2027-01", dia: "2027-03-12", dizimos: 1000000, ofertas: 95000, dizimosRecibo: 1000000, ofertasRecibo: 95000 }];
  const A = r.acertosDoPacote(LINHAS);
  test("cada acerto diz o que mudou desde o fechamento anterior (o 1º, desde o recibo); o que não mudou nada não faz linha", () => {
    expect(A.acertos).toEqual([
      { id: 1, dia: "2027-03-12", mes: "2027-01", congregacao: "Vila Nova", dizimos: -10000, ofertas: 0 },
      { id: 3, dia: "2027-03-20", mes: "2027-01", congregacao: "Vila Nova", dizimos: 10000, ofertas: -10000 }]);
  });
  test("os meses refeitos: o dia do último novo fechamento de cada mês (também o da correção que não mudou nada)", () => {
    expect(A.refeitos).toEqual([{ mes: "2027-01", dia: "2027-03-20" }]);
  });
  test("o diário: a linha do acerto na entrada (para menos, negativa) e o ACERTO dos centros entre centros", () => {
    const mov = [{ id: 20, dia: "2027-03-12", tipo: "ACERTO", valor: -1620, descricao: "Acerto da reabertura de janeiro · Vila Nova", centro: "Presidente", grupo: "tesouro", centroId: 1 }];
    const d = r.diario({ repasses: [], despesas: [], movimentos: mov, acertos: A.acertos });
    expect(d).toEqual([
      { dia: "2027-03-12", tipo: "Acerto da reabertura", historico: "Acerto da reabertura: o relatório de janeiro de 2027 de Vila Nova refeito pelas folhas",
        onde: "Vila Nova", entrada: -10000, saida: 0, entreCentros: 0 },
      { dia: "2027-03-12", tipo: "Acerto da reabertura", historico: "Acerto da reabertura de janeiro · Vila Nova", onde: "Presidente", entrada: 0, saida: 0, entreCentros: -1620 },
      { dia: "2027-03-20", tipo: "Acerto da reabertura", historico: "Acerto da reabertura: o relatório de janeiro de 2027 de Vila Nova refeito pelas folhas",
        onde: "Vila Nova", entrada: 0, saida: 0, entreCentros: 0 }]);
  });
  test("o resultado e o balancete do mês do relatório: os dízimos e as ofertas refeitos", () => {
    const res = r.resultado({ repasses: REPASSES, despesas: [], movimentos: [], acertos: A.acertos });
    expect(res.receitas.slice(0, 2)).toEqual([{ rotulo: "Dízimos", valor: 2050000 }, { rotulo: "Oferta de culto e oferta voluntária", valor: 230000 }]);
    const b = r.balancetes({ meses: ["2027-01", "2027-02"], repasses: REPASSES, despesas: [], movimentos: [], centros: [], saldosAntes: new Map(), acertos: A.acertos });
    expect(b[0].resultado.receitas[1]).toEqual({ rotulo: "Oferta de culto e oferta voluntária", valor: 230000 });
    expect(b[1].resultado.receitas[1]).toEqual({ rotulo: "Oferta de culto e oferta voluntária", valor: 0 });
  });
});
