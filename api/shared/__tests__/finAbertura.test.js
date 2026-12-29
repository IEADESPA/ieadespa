// FASE 10, Financeiro, parte 7 (03/12/2026): a regra pura dos SALDOS DE ABERTURA (shared/finAbertura.js), tela r27 "r27-saldos-abertura" op. 1
// (versão única): a Tesouraria Geral lança o que cada centro de custo tinha em 31/12/2026 (pode ser negativo), com o comprovante, e vale na
// hora (#313, 29/12/2026: sem o voto do Conselho Fiscal); o valor errado se corrige com estorno e o motivo. Dados de mentira (os do desenho).
const a = require("../finAbertura");

const c = (reais) => Math.round(reais * 100);
const CENTROS = new Map([[1, { id: 1, codigo: "GERAL_TESOURO", tipo: "GERAL", ativo: true }], [2, { id: 2, codigo: "GERAL_CONVENCAO", tipo: "GERAL", ativo: true }],
  [10, { id: 10, codigo: "CONG_10", tipo: "CONGREGACAO", ativo: true }], [11, { id: 11, codigo: "CONG_11", tipo: "CONGREGACAO", ativo: false }]]);
const ok = { centro: 10, valor: "2.450,00", sinal: "POSITIVO" };

describe("lançar um saldo de abertura (a Tesouraria Geral)", () => {
  const v = (d, o = {}) => a.validarLancamento(d, { centros: CENTROS, comAbertura: new Set(), ...o });
  test("positivo (tinha) e negativo (devia)", () => {
    expect(v(ok)).toEqual({ ok: true, centro: 10, valor: c(2450) });
    expect(v({ centro: 2, valor: "2.150,00", sinal: "NEGATIVO" })).toEqual({ ok: true, centro: 2, valor: -c(2150) });
  });
  test("zero vale (não tinha nada)", () => {
    expect(v({ ...ok, valor: "0,00" })).toEqual({ ok: true, centro: 10, valor: 0 });
    expect(v({ ...ok, valor: "0", sinal: "NEGATIVO" })).toEqual({ ok: true, centro: 10, valor: 0 });
  });
  test.each([[undefined], [null], ["abc"], [999], ["10"], [11], [1.5]])("o centro de custo %p não vale", (centro) => {
    expect(v({ ...ok, centro })).toEqual({ ok: false, mensagem: "Escolha o centro de custo." });
  });
  test.each([[""], ["-5,00"], ["2,455"], ["R$ 1.0.0"], [null], [{}]])("o valor %p não vale", (valor) => {
    expect(v({ ...ok, valor })).toEqual({ ok: false, mensagem: "Digite quanto tinha em 31/12/2026, como 2.450,00." });
  });
  test("o sinal é positivo ou negativo", () => {
    expect(v({ ...ok, sinal: "x" })).toEqual({ ok: false, mensagem: "Diga se o saldo é positivo (tinha) ou negativo (devia)." });
  });
  test("o centro que já tem o saldo lançado não ganha outro", () => {
    expect(v(ok, { comAbertura: new Set([10]) })).toEqual({ ok: false, conflito: true, mensagem: "Este centro de custo já tem o saldo de abertura lançado." });
  });
});

describe("estornar o saldo de abertura (#313: o valor errado se corrige sem apagar nada)", () => {
  const v = (d, situacao = "VALE") => a.validarEstorno(d, { saldo: situacao && { situacao } });
  test("o que vale, com o motivo", () => expect(v({ motivo: " o valor era de outra conta " })).toEqual({ ok: true, motivo: "o valor era de outra conta" }));
  test("sem o motivo, ou com mais de 300 letras, não", () => {
    for (const d of [{}, { motivo: "" }, { motivo: "  " }, { motivo: 5 }]) expect(v(d)).toEqual({ ok: false, mensagem: "Diga o motivo do estorno." });
    expect(v({ motivo: "x".repeat(301) })).toEqual({ ok: false, mensagem: "O motivo passa de 300 letras." });
  });
  test("o que não existe; e o que já não vale", () => {
    expect(v({ motivo: "x" }, null)).toEqual({ naoExiste: true });
    for (const s of ["ESTORNADO", "DEVOLVIDO", "CONSELHO"]) expect(v({ motivo: "x" }, s)).toEqual({ ok: false, conflito: true, mensagem: "Este saldo de abertura já não vale." });
  });
  test("o centro sem saldo pode receber um: nunca teve, foi devolvido (antes da #313) ou estornado", () => {
    expect([null, { situacao: "DEVOLVIDO" }, { situacao: "ESTORNADO" }, { situacao: "VALE" }, { situacao: "CONSELHO" }].map(a.semSaldo)).toEqual([true, true, true, false, false]);
  });
  test("o voto do Conselho Fiscal acabou", () => {
    for (const nome of ["validarVoto", "apurar", "MAIORIA", "votosDoCartao"]) expect(a[nome]).toBeUndefined();
  });
});

describe("os textos da tela", () => {
  test("a etiqueta e a linha de baixo de cada situação (a lista da Geral e a da área)", () => {
    expect(a.situacaoTexto({ situacao: "VALE", lancadoEm: "2027-01-03" })).toEqual({ etiqueta: "Vale", tom: "verde", detalhe: "lançado em 03/01" });
    expect(a.situacaoTexto({ situacao: "ESTORNADO", lancadoEm: "2027-01-03", estornadoEm: "2027-01-06", motivo: "valor de outra conta" }))
      .toEqual({ etiqueta: "Estornado", tom: "verm", detalhe: "estornado em 06/01: valor de outra conta" });
    expect(a.situacaoTexto({ situacao: "DEVOLVIDO", devolvidoEm: "2027-01-05", lancadoEm: "2027-01-03", motivo: "a planilha é de 2025" }))
      .toEqual({ etiqueta: "Devolvido", tom: "verm", detalhe: "devolvido em 05/01: a planilha é de 2025" });
    expect(a.situacaoTexto({ situacao: "CONSELHO", lancadoEm: "2027-01-03" })).toEqual({ etiqueta: "Ainda não vale", tom: "ouro", detalhe: "lançado em 03/01" });
    expect(a.situacaoTexto(null)).toEqual({ etiqueta: "Ainda não começou", tom: "cinza", detalhe: "" });
  });
  test("os números da área: o estornado e o devolvido voltam a faltar", () => {
    const L = [{ nome: "Vila Nova", situacao: "VALE" }, { nome: "Monte Sião", situacao: "VALE" }, { nome: "Jardim das Oliveiras", situacao: "ESTORNADO" },
      { nome: "Cidade Jardim", situacao: null }, { nome: "Bela Vista", situacao: "DEVOLVIDO" }];
    expect(a.numerosDaArea(L)).toEqual([
      { valor: "2 de 5", rotulo: "Já começaram no sistema", sub: "com o saldo de abertura lançado" },
      { valor: "3", rotulo: "Ainda não começaram", sub: "sem o saldo de abertura" }
    ]);
  });
});

describe("o comprovante e os textos do centro de custo (parte 7, pedaço B)", () => {
  test("o nome do arquivo que a Tesouraria anexou: sem a pasta, sem caractere de controle, até 120 letras", () => {
    expect(a.nomeDoArquivo("planilha-2026-vila-nova.pdf")).toBe("planilha-2026-vila-nova.pdf");
    expect(a.nomeDoArquivo("  C:\\Users\\tesouraria\\extrato da Cora.pdf ")).toBe("extrato da Cora.pdf");
    expect(a.nomeDoArquivo("/tmp/x/fechamento.png")).toBe("fechamento.png");
    expect(a.nomeDoArquivo("ex\u0000tra\u001fto.pdf")).toBe("extrato.pdf");
    expect(a.nomeDoArquivo("x".repeat(130) + ".pdf")).toHaveLength(120);
    for (const ruim of [undefined, null, "", "   ", "C:\\pasta\\", 42, {}]) expect(a.nomeDoArquivo(ruim)).toBeNull();
  });
});

describe("no sistema (a lista da área)", () => {
  test("começou no dia em que o saldo foi lançado ; o devolvido, o estornado e o que nunca foi lançado ainda não começaram", () => {
    expect(a.noSistemaTexto({ situacao: "VALE", lancadoEm: "2027-01-05" })).toBe("começou em 05/01");
    expect(a.noSistemaTexto({ situacao: "ESTORNADO", lancadoEm: "2027-01-11" })).toBe("ainda sem data");
    expect(a.noSistemaTexto({ situacao: "DEVOLVIDO", lancadoEm: "2027-01-11" })).toBe("ainda sem data");
    // a data em que vai começar não é guardada: o desenho diz "ainda sem data" (r27, a área)
    expect(a.noSistemaTexto(null)).toBe("ainda sem data");
  });
});

// #313 (29/12/2026): o departamento e a secretaria entram um por vez, como os outros centros (antes, só os 8 juntos, com um comprovante só)
describe("o saldo de abertura de um departamento ou de uma secretaria", () => {
  test("a mesma conferência dos outros centros; o grupo não se lança mais", () => {
    const centros = new Map([[22, { id: 22, codigo: "DEP_2", tipo: "DEPARTAMENTO", ativo: true }]]);
    expect(a.validarLancamento({ centro: 22, valor: "80,00", sinal: "NEGATIVO" }, { centros, comAbertura: new Set() })).toEqual({ ok: true, centro: 22, valor: -c(80) });
    expect(a.validarGrupo).toBeUndefined();
  });
});
