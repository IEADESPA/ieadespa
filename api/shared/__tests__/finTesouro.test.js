// FASE 10, Financeiro, parte 9 (issue #126): a regra pura do TESOURO (shared/finTesouro.js). Os 3 centros de custo da Geral (o Presidente, a
// prebenda; o Tesouro Geral, a Sede administrativa; a Convenção) recebem o que o rateio divide dos 60% e pagam as saídas, cada uma com a foto da
// nota ou do recibo, no livro de cada centro (o mesmo livro dos departamentos, issue #86). Nenhuma entrada à mão: o que entra é o rateio, e a
// linha do rateio se corrige no próprio rateio. Tela aprovada: rodada 21, "r21-tesouro", opção 1. Dados de mentira.
const t = require("../finTesouro");
const C = require("../finCentros");

const c = (reais) => Math.round(reais * 100);
const HOJE = "2027-01-15";
const CENTROS = new Map([
  [1, { id: 1, tipo: "GERAL", codigo: "GERAL_PRESIDENTE", ativo: true }], [2, { id: 2, tipo: "GERAL", codigo: "GERAL_TESOURO", ativo: true }],
  [3, { id: 3, tipo: "GERAL", codigo: "GERAL_CONVENCAO", ativo: true }], [21, { id: 21, tipo: "DEPARTAMENTO", ativo: true }]
]);

describe("os 3 centros do tesouro", () => {
  test("os códigos, na ordem do desenho", () => {
    expect(t.CODIGOS).toEqual(["GERAL_PRESIDENTE", "GERAL_TESOURO", "GERAL_CONVENCAO"]);
  });
  test("o nome e a linha de baixo de cada um (o r21-tesouro)", () => {
    expect(t.nomeDoCentro({ codigo: "GERAL_PRESIDENTE", ativo: true })).toEqual({ nome: "Presidente (prebenda)", sub: "30%, menos o dízimo do pastor" });
    expect(t.nomeDoCentro({ codigo: "GERAL_TESOURO", ativo: true })).toEqual({ nome: "Tesouro Geral (Sede administrativa)", sub: "60%" });
    expect(t.nomeDoCentro({ codigo: "GERAL_CONVENCAO", ativo: true })).toEqual({ nome: "Convenção", sub: "10% + dízimo do pastor" });
    expect(t.nomeDoCentro({ codigo: "GERAL_TESOURO", ativo: false })).toEqual({ nome: "Tesouro Geral (Sede administrativa)", sub: "60% · fechado" });
  });
  test("o nome curto e com o artigo (\"do Presidente\", \"da Convenção\")", () => {
    expect(t.CODIGOS.map(t.curto)).toEqual(["Presidente", "Tesouro Geral", "Convenção"]);
    expect(t.CODIGOS.map(t.doCentro)).toEqual(["do Presidente", "do Tesouro Geral", "da Convenção"]);
  });
  test("a Convenção, no painel: o fundo e o dízimo de hoje; sem rateio hoje, os percentuais", () => {
    expect(t.subDaConvencao({ fundo: c(1745.40), dizimoPastor: c(523.62) })).toBe("fundo convencional R$ 1.745,40 + dízimo do pastor R$ 523,62 hoje");
    expect(t.subDaConvencao({ fundo: 0, dizimoPastor: 0 })).toBe("10% + dízimo do pastor");
  });
});

describe("a saída do tesouro", () => {
  const v = (d, hoje = HOJE) => t.validarSaida(d, { centros: CENTROS, hoje });
  const SAIDA = { centro: 2, valor: "780,00", descricao: "Energia da Sede administrativa", dia: "2027-01-15" };
  test("um dos 3 centros, o valor, o que foi pago e o dia: sai com o sinal de menos", () => {
    expect(v(SAIDA)).toEqual({ ok: true, centro: 2, dia: "2027-01-15", valor: -c(780), descricao: "Energia da Sede administrativa" });
    expect(v({ ...SAIDA, centro: 1, descricao: "prebenda de janeiro" }).ok).toBe(true);
    expect(v({ ...SAIDA, centro: 3, descricao: "fundo convencional de dezembro" }).ok).toBe(true);
  });
  test("o centro de um departamento não é do tesouro (e o do tesouro não é dos departamentos)", () => {
    expect(v({ ...SAIDA, centro: 21 })).toEqual({ ok: false, mensagem: "Escolha o centro de custo da Geral." });
    expect(v({ ...SAIDA, centro: 99 })).toEqual({ ok: false, mensagem: "Escolha o centro de custo da Geral." });
    expect(C.validarSaida({ ...SAIDA, centro: 2 }, { centros: CENTROS, hoje: HOJE })).toEqual({ ok: false, mensagem: "Escolha o departamento ou a secretaria." });
  });
  test("o centro fechado não recebe saída", () => {
    const fechado = new Map(CENTROS);
    fechado.set(2, { ...CENTROS.get(2), ativo: false });
    expect(t.validarSaida(SAIDA, { centros: fechado, hoje: HOJE })).toEqual({ ok: false, mensagem: "Escolha o centro de custo da Geral." });
  });
  test("as mesmas recusas da saída dos departamentos: o valor, o que foi pago, o dia", () => {
    expect(v({ ...SAIDA, valor: "0" })).toEqual({ ok: false, mensagem: "Digite o valor da saída, como 120,00." });
    expect(v({ ...SAIDA, descricao: "   " })).toEqual({ ok: false, mensagem: "Diga o que foi pago (a nota ou o recibo)." });
    expect(v({ ...SAIDA, dia: "2027-01-16" })).toEqual({ ok: false, mensagem: "Depois de hoje: confira a data." });
  });
});

describe("o estorno no tesouro", () => {
  const e = (movimento, motivo = "lançada em dobro") => t.validarEstorno({ motivo }, { movimento });
  test("a saída se estorna uma vez, com o motivo (o valor contrário)", () => {
    expect(e({ id: 9, tipo: "SAIDA", valor: -c(780), estornado: false })).toEqual({ ok: true, valor: c(780), motivo: "lançada em dobro" });
    expect(e({ id: 9, tipo: "SAIDA", valor: -c(780), estornado: true })).toEqual({ ok: false, conflito: true, mensagem: "Este movimento já foi estornado." });
    expect(e({ id: 9, tipo: "SAIDA", valor: -c(780), estornado: false }, " ")).toEqual({ ok: false, mensagem: "Diga o motivo do estorno." });
  });
  test("a linha do rateio se corrige no rateio; o saldo de abertura e o estorno não se estornam aqui", () => {
    expect(e({ id: 7, tipo: "RATEIO", valor: c(4712.58), estornado: false })).toEqual({ ok: false, mensagem: "A linha do rateio se corrige no próprio rateio (Corrigir com estorno)." });
    expect(e({ id: 6, tipo: "ABERTURA", valor: c(1000), estornado: false })).toEqual({ ok: false, mensagem: "Só se estorna aqui uma entrada ou uma saída." });
    expect(e(null)).toEqual({ naoExiste: true });
  });
});

describe("a linha do rateio no livro de cada centro", () => {
  test("o título é a descrição do movimento; a linha de baixo diz de onde veio", () => {
    expect(C.linhaDoLivro({ tipo: "RATEIO", descricao: "Rateio R-2027-0001 · Vila Nova, dezembro" })).toEqual({ titulo: "Rateio R-2027-0001 · Vila Nova, dezembro", sub: "pelo rateio dos 60%" });
    expect(C.linhaDoLivro({ tipo: "RATEIO", descricao: null })).toEqual({ titulo: "Rateio", sub: "pelo rateio dos 60%" });
  });
});

// #159 (16/12/2026): o acerto da reabertura nos 3 centros da Geral (o novo fechamento de um mês reaberto)
describe("#159: a linha do acerto da reabertura no livro de cada centro", () => {
  test("o título é a descrição (o mês e a congregação); a linha de baixo diz de onde veio", () => {
    expect(C.linhaDoLivro({ tipo: "ACERTO", descricao: "Acerto da reabertura de janeiro · Vila Nova" }))
      .toEqual({ titulo: "Acerto da reabertura de janeiro · Vila Nova", sub: "o relatório refeito, na proporção do rateio" });
    expect(C.linhaDoLivro({ tipo: "ACERTO", descricao: null })).toEqual({ titulo: "Acerto da reabertura", sub: "o relatório refeito, na proporção do rateio" });
  });
  test("ela não se estorna pelo livro: vem do fechamento do mês reaberto", () => {
    expect(t.validarEstorno({ motivo: "x" }, { movimento: { id: 8, tipo: "ACERTO", valor: -c(36), estornado: false } }))
      .toEqual({ ok: false, mensagem: "A linha do acerto vem do novo fechamento do mês reaberto: ela não se corrige pelo livro." });
  });
});

describe("os 3 números do alto (o r21-tesouro)", () => {
  test("o que está nos centros agora, o que entrou hoje pelo rateio e o que saiu hoje", () => {
    expect(t.numerosDoTesouro({ saldo: c(295616.74), entrouHoje: c(17454), repassesHoje: 8, saiuHoje: c(1280), saidasHoje: ["GERAL_TESOURO", "GERAL_TESOURO"] })).toEqual([
      { valor: c(295616.74), rotulo: "Nos centros de custo da Geral", sub: "agora", tom: "verde" },
      { valor: c(17454), rotulo: "Entrou hoje pelo rateio", sub: "os 60% de 8 repasses", tom: "azul" },
      { valor: c(1280), rotulo: "Saiu hoje", sub: "2 saídas do Tesouro Geral", tom: "ouro" }
    ]);
  });
  test("um repasse, uma saída, saídas de centros diferentes, nada hoje e o saldo negativo", () => {
    const n = (x) => t.numerosDoTesouro({ saldo: c(10), entrouHoje: 0, repassesHoje: 0, saiuHoje: 0, saidasHoje: [], ...x });
    expect(n({ repassesHoje: 1, entrouHoje: c(588) })[1].sub).toBe("os 60% de 1 repasse");
    expect(n({ saidasHoje: ["GERAL_CONVENCAO"], saiuHoje: c(50) })[2].sub).toBe("1 saída da Convenção");
    expect(n({ saidasHoje: ["GERAL_PRESIDENTE", "GERAL_TESOURO"], saiuHoje: c(50) })[2].sub).toBe("2 saídas dos centros da Geral");
    expect(n({})[1].sub).toBe("nenhum rateio hoje");
    expect(n({})[2].sub).toBe("nenhuma saída hoje");
    expect(n({ saldo: -c(10) })[0].tom).toBe("verm");
  });
});
