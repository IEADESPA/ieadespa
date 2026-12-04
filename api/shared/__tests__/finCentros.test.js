// FASE 10, Financeiro, os centros de custo dos departamentos e das secretarias (issue #86, aprovado por ele em 03/12/2026): a regra pura do LIVRO
// de cada centro geral (shared/finCentros.js). O dinheiro está todo nas contas da Geral; a Tesouraria Geral lança, na conta geral, as entradas (a
// oferta dos cultos deles, as mensalidades de quem apoia) e as saídas (com a foto da nota ou do recibo), e o livro separa quanto é de cada um.
// Fora do 60/40. Um erro se corrige com estorno, com o motivo. Telas: o r21-tesouro (o painel), o extrato do r27 (o livro) e o r21-caixa passo 3
// (o cartão de lançar). Dados de mentira.
const r = require("../finCentros");

const c = (reais) => Math.round(reais * 100);
const CENTROS = new Map([
  [21, { id: 21, tipo: "DEPARTAMENTO", ativo: true }], [25, { id: 25, tipo: "SECRETARIA", ativo: true }],
  [26, { id: 26, tipo: "SECRETARIA", ativo: false }], [1, { id: 1, tipo: "GERAL", ativo: true }], [40, { id: 40, tipo: "CONGREGACAO", ativo: true }]
]);
const HOJE = "2027-01-15";

describe("o dia do movimento", () => {
  test("sem dia é hoje; o mês de agora e o anterior valem", () => {
    expect(r.diaDoMovimento(undefined, HOJE)).toEqual({ ok: true, dia: HOJE });
    expect(r.diaDoMovimento("2027-01-02", HOJE)).toEqual({ ok: true, dia: "2027-01-02" });
    expect(r.diaDoMovimento("2027-01-28", "2027-02-03")).toEqual({ ok: true, dia: "2027-01-28" });
  });
  test("o que é de 2026 já está no saldo de abertura: a partir de 01/01/2027, nada antes dele", () => {
    expect(r.diaDoMovimento("2026-12-28", HOJE)).toEqual({ ok: false, mensagem: "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027." });
    expect(r.diaDoMovimento("2026-12-31", "2027-01-01")).toEqual({ ok: false, mensagem: "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027." });
  });
  // I1 do portão (03/12/2026): na PRODUÇÃO, nada antes de 01/01/2027, nem em dezembro (o código chega antes da virada e o de 2026 entraria duas
  // vezes: no livro e no saldo de abertura); na HOMOLOGAÇÃO, antes da virada, o de 2026 vale (para ele testar em dezembro)
  const NAO_2026 = { ok: false, mensagem: "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027." };
  test("na produção (o padrão), o que é de 2026 não vale nem em dezembro de 2026", () => {
    expect(r.diaDoMovimento("2026-12-03", "2026-12-03")).toEqual(NAO_2026);
    expect(r.diaDoMovimento(undefined, "2026-12-28")).toEqual(NAO_2026);
    expect(r.diaDoMovimento("2026-11-15", "2026-12-03", { homologacao: false })).toEqual(NAO_2026);
    expect(r.diaDoMovimento("2027-01-01", "2027-01-01")).toEqual({ ok: true, dia: "2027-01-01" });
  });
  test("na homologação, antes da virada, o de 2026 vale; depois dela, a regra é a mesma da produção", () => {
    const H = { homologacao: true };
    expect(r.diaDoMovimento("2026-11-15", "2026-12-03", H)).toEqual({ ok: true, dia: "2026-11-15" });
    expect(r.diaDoMovimento(undefined, "2026-12-03", H)).toEqual({ ok: true, dia: "2026-12-03" });
    expect(r.diaDoMovimento("2026-10-31", "2026-12-03", H)).toEqual({ ok: false, mensagem: "Só se lança no mês de agora ou no anterior (novembro)." });
    expect(r.diaDoMovimento("2026-12-31", "2027-01-05", H)).toEqual(NAO_2026);
  });
  test("a entrada e a saída levam o ambiente à regra do dia", () => {
    const C = new Map([[21, { id: 21, tipo: "DEPARTAMENTO", ativo: true }]]);
    const e = { centro: 21, categoria: "OFERTA_CULTO", valor: "300,00" };
    const sa = { centro: 21, valor: "120,00", descricao: "lanche", comprovante: true };
    expect(r.validarEntrada(e, { centros: C, hoje: "2026-12-03" })).toEqual(NAO_2026);
    expect(r.validarEntrada(e, { centros: C, hoje: "2026-12-03", homologacao: true }).ok).toBe(true);
    expect(r.validarSaida(sa, { centros: C, hoje: "2026-12-03" })).toEqual(NAO_2026);
    expect(r.validarSaida(sa, { centros: C, hoje: "2026-12-03", homologacao: true }).ok).toBe(true);
  });
  test("depois de hoje, dois meses atrás e a data quebrada não valem", () => {
    expect(r.diaDoMovimento("2027-01-16", HOJE)).toEqual({ ok: false, mensagem: "Depois de hoje: confira a data." });
    expect(r.diaDoMovimento("2027-01-31", "2027-03-10")).toEqual({ ok: false, mensagem: "Só se lança no mês de agora ou no anterior (fevereiro)." });
    for (const x of ["2027-02-30", "15/01/2027", "ontem", 20270115, {}]) expect(r.diaDoMovimento(x, HOJE)).toEqual({ ok: false, mensagem: "Confira o dia." });
  });
});

describe("lançar uma entrada (a Tesouraria Geral)", () => {
  const ok = { centro: 21, categoria: "OFERTA_CULTO", valor: "300,00", dia: "2027-01-10", descricao: " culto de jovens " };
  const v = (d) => r.validarEntrada(d, { centros: CENTROS, hoje: HOJE });
  test("a oferta do culto deles, as mensalidades e outra entrada", () => {
    expect(v(ok)).toEqual({ ok: true, centro: 21, dia: "2027-01-10", categoria: "OFERTA_CULTO", valor: c(300), descricao: "culto de jovens" });
    expect(v({ ...ok, centro: 25, categoria: "MENSALIDADES", valor: "1.240,50", descricao: "" }))
      .toEqual({ ok: true, centro: 25, dia: "2027-01-10", categoria: "MENSALIDADES", valor: c(1240.5), descricao: null });
    expect(v({ ...ok, categoria: "OUTRA", descricao: "venda da cantina do congresso" }).ok).toBe(true);
  });
  test.each([[undefined], ["21"], [1], [40], [26], [99], [1.5]])("o centro %p não recebe (só os departamentos e as secretarias ativos)", (centro) => {
    expect(v({ ...ok, centro })).toEqual({ ok: false, mensagem: "Escolha o departamento ou a secretaria." });
  });
  test("o tipo da entrada", () => {
    for (const categoria of [undefined, "DIZIMO", "oferta_culto", 3]) {
      expect(v({ ...ok, categoria })).toEqual({ ok: false, mensagem: "Escolha o tipo da entrada: oferta de culto, mensalidades ou outra." });
    }
  });
  test.each([[""], ["0,00"], ["-5,00"], ["2,455"], [null], [{}]])("o valor %p não vale", (valor) => {
    expect(v({ ...ok, valor })).toEqual({ ok: false, mensagem: "Digite o valor da entrada, como 300,00." });
  });
  test("outra entrada diz de onde veio; a descrição tem até 300 letras", () => {
    expect(v({ ...ok, categoria: "OUTRA", descricao: "  " })).toEqual({ ok: false, mensagem: "Diga de onde veio a entrada." });
    expect(v({ ...ok, descricao: "x".repeat(301) })).toEqual({ ok: false, mensagem: "A descrição passa de 300 letras." });
    expect(v({ ...ok, descricao: 42 })).toEqual({ ok: false, mensagem: "A descrição passa de 300 letras." });
  });
  test("o dia vale como no movimento", () => {
    expect(v({ ...ok, dia: "2027-01-20" })).toEqual({ ok: false, mensagem: "Depois de hoje: confira a data." });
  });
});

describe("lançar uma saída (a Geral lança e aprova)", () => {
  const ok = { centro: 25, valor: "120,00", dia: "2027-01-12", descricao: "passagem do missionário · nota 4.512" };
  const v = (d) => r.validarSaida(d, { centros: CENTROS, hoje: HOJE });
  test("o valor sai com o sinal de menos", () => {
    expect(v(ok)).toEqual({ ok: true, centro: 25, dia: "2027-01-12", valor: -c(120), descricao: "passagem do missionário · nota 4.512" });
  });
  test("o que foi pago é obrigatório", () => {
    expect(v({ ...ok, descricao: " " })).toEqual({ ok: false, mensagem: "Diga o que foi pago (a nota ou o recibo)." });
    expect(v({ ...ok, descricao: undefined })).toEqual({ ok: false, mensagem: "Diga o que foi pago (a nota ou o recibo)." });
    expect(v({ ...ok, descricao: "x".repeat(301) })).toEqual({ ok: false, mensagem: "A descrição passa de 300 letras." });
  });
  test("o valor e o centro", () => {
    expect(v({ ...ok, valor: "0" })).toEqual({ ok: false, mensagem: "Digite o valor da saída, como 120,00." });
    expect(v({ ...ok, centro: 1 })).toEqual({ ok: false, mensagem: "Escolha o departamento ou a secretaria." });
  });
});

describe("estornar (o erro se corrige com o movimento contrário, com o motivo)", () => {
  const ENTRADA = { id: 7, tipo: "ENTRADA", valor: c(300), estornado: false };
  const v = (d, movimento = ENTRADA) => r.validarEstorno(d, { movimento });
  test("a entrada e a saída se estornam com o motivo", () => {
    expect(v({ motivo: " lançada em dobro " })).toEqual({ ok: true, valor: -c(300), motivo: "lançada em dobro" });
    expect(v({ motivo: "nota de outro mês" }, { id: 8, tipo: "SAIDA", valor: -c(120), estornado: false })).toEqual({ ok: true, valor: c(120), motivo: "nota de outro mês" });
  });
  test("o motivo é obrigatório e tem até 300 letras", () => {
    expect(v({ motivo: "" })).toEqual({ ok: false, mensagem: "Diga o motivo do estorno." });
    expect(v({})).toEqual({ ok: false, mensagem: "Diga o motivo do estorno." });
    expect(v({ motivo: "x".repeat(301) })).toEqual({ ok: false, mensagem: "O motivo passa de 300 letras." });
  });
  test("o que não existe, o que já foi estornado e o que não é entrada nem saída", () => {
    expect(v({ motivo: "x" }, null)).toEqual({ naoExiste: true });
    expect(v({ motivo: "x" }, { ...ENTRADA, estornado: true })).toEqual({ ok: false, conflito: true, mensagem: "Este movimento já foi estornado." });
    expect(v({ motivo: "x" }, { id: 9, tipo: "ABERTURA", valor: c(50), estornado: false }))
      .toEqual({ ok: false, mensagem: "Só se estorna aqui uma entrada ou uma saída." });
    expect(v({ motivo: "x" }, { id: 10, tipo: "ESTORNO", valor: -c(50), estornado: false }))
      .toEqual({ ok: false, mensagem: "Só se estorna aqui uma entrada ou uma saída." });
  });
});

describe("os textos da tela", () => {
  test("cada linha do livro", () => {
    expect(r.linhaDoLivro({ tipo: "ABERTURA" })).toEqual({ titulo: "Saldo de abertura", sub: "conferido pelo Conselho Fiscal" });   // como o extrato do r27
    expect(r.linhaDoLivro({ tipo: "ENTRADA", categoria: "OFERTA_CULTO", descricao: "culto de jovens" })).toEqual({ titulo: "Oferta de culto", sub: "culto de jovens" });
    expect(r.linhaDoLivro({ tipo: "ENTRADA", categoria: "MENSALIDADES", descricao: null })).toEqual({ titulo: "Mensalidades", sub: "" });
    expect(r.linhaDoLivro({ tipo: "SAIDA", descricao: "passagem do missionário" })).toEqual({ titulo: "passagem do missionário", sub: "saída · com o comprovante" });
    expect(r.linhaDoLivro({ tipo: "ESTORNO", descricao: "lançada em dobro" })).toEqual({ titulo: "Estorno", sub: "lançada em dobro" });
  });
  test("o nome e a linha de baixo de cada centro", () => {
    expect(r.nomeDoCentro({ nome: "Missões", sigla: "SEMIADESPA", tipo: "SECRETARIA" })).toEqual({ nome: "Missões", sub: "SEMIADESPA · secretaria" });
    expect(r.nomeDoCentro({ nome: "União de Mocidade", sigla: "UMADESPA", tipo: "DEPARTAMENTO" })).toEqual({ nome: "União de Mocidade", sub: "UMADESPA · departamento" });
    // o código do catálogo não aparece na tela (M6 do portão): a Ação Social é a "Ação da Fé"; o código desconhecido com "_" some
    expect(r.nomeDoCentro({ nome: "Ação Social", sigla: "ACAO_DA_FE", tipo: "SECRETARIA" })).toEqual({ nome: "Ação Social", sub: "Ação da Fé · secretaria" });
    expect(r.nomeDoCentro({ nome: "Secretaria Nova", sigla: "SEC_NOVA", tipo: "SECRETARIA" })).toEqual({ nome: "Secretaria Nova", sub: "secretaria" });
    expect(r.nomeDoCentro({ nome: "Sem sigla", sigla: null, tipo: "DEPARTAMENTO" })).toEqual({ nome: "Sem sigla", sub: "departamento" });
    // o centro fechado (M2 e M3 do portão: saiu do catálogo ou foi fechado com saldo): continua no painel, marcado
    expect(r.nomeDoCentro({ nome: "Missões", sigla: "SEMIADESPA", tipo: "SECRETARIA", ativo: false })).toEqual({ nome: "Missões", sub: "SEMIADESPA · secretaria · fechado" });
    expect(r.nomeDoCentro({ nome: "Missões", sigla: "SEMIADESPA", tipo: "SECRETARIA", ativo: true })).toEqual({ nome: "Missões", sub: "SEMIADESPA · secretaria" });
  });
  test("os 3 números do painel (o r21-tesouro, no mês)", () => {
    expect(r.numerosDoPainel({ saldo: c(5320), entrou: c(1540), saiu: c(120), nEntradas: 3, nSaidas: 1, mes: "2027-01-01" })).toEqual([
      { valor: c(5320), rotulo: "Nos departamentos e secretarias", sub: "na conta geral, agora", tom: "verde" },
      { valor: c(1540), rotulo: "Entrou em janeiro", sub: "3 entradas", tom: "azul" },
      { valor: c(120), rotulo: "Saiu em janeiro", sub: "1 saída", tom: "ouro" }
    ]);
    const z = r.numerosDoPainel({ saldo: -c(80), entrou: 0, saiu: 0, nEntradas: 0, nSaidas: 0, mes: "2026-12-01" });
    expect(z[0].tom).toBe("verm");
    expect(z[1]).toEqual({ valor: 0, rotulo: "Entrou em dezembro", sub: "nenhuma entrada", tom: "azul" });
    expect(z[2].sub).toBe("nenhuma saída");
  });
  test("as categorias da entrada, na ordem do formulário", () => {
    expect(r.CATEGORIAS).toEqual([["OFERTA_CULTO", "Oferta de culto"], ["MENSALIDADES", "Mensalidades"], ["OUTRA", "Outra entrada"]]);
  });
});
