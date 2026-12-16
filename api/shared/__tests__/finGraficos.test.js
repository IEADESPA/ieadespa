// "Monte o seu gráfico" (FASE 10, Financeiro, parte 12, issue #128): a REGRA PURA do servidor (shared/finGraficos.js). Tela aprovada: rodada 20,
// "r20-relatorios", opção 3 (a aba "Meus gráficos" da Visão geral). Os números de cada nível, como o desenho escreve; os valores de um mês de uma
// congregação a partir dos repasses aceitos; a janela de 13 meses; o mês pedido; a montagem guardada (os números, o jeito, o período e por quem),
// conferida antes de gravar e ao ler; o nome do gráfico guardado. Valores em centavos. Dados de mentira.
const G = require("../finGraficos");

const chaves = (nivel) => G.numerosDo(nivel).map((n) => n.chave);
const rotulos = (nivel) => G.numerosDo(nivel).map((n) => n.rotulo);

describe("os números de cada nível (o desenho: \"1. Os números (em reais)\")", () => {
  test("a Geral: o Tesouro Geral, o Presidente, a Convenção, o retido, o arrecadado e o que chegou", () => {
    expect(rotulos("geral")).toEqual(["Tesouro Geral", "Presidente", "Convenção", "Retido nas congregações", "Arrecadado", "Chegou à Geral"]);
    expect(chaves("geral")).toEqual(["tesouro", "presidente", "convencao", "retido", "arrecadado", "chegou"]);
  });
  test("a área: o arrecadado, o que chegou, o retido, as despesas, os dízimos e as ofertas", () => {
    expect(rotulos("area")).toEqual(["Arrecadado", "Chegou à Geral", "Retido nas congregações", "Despesas congregacionais", "Dízimos", "Ofertas"]);
    expect(chaves("area")).toEqual(["arrecadado", "chegou", "retido", "despesas", "dizimos", "ofertas"]);
  });
  test("a congregação: \"Entregue à Geral\" e \"Retido na congregação\"", () => {
    expect(rotulos("local")).toEqual(["Arrecadado", "Entregue à Geral", "Retido na congregação", "Despesas congregacionais", "Dízimos", "Ofertas"]);
    expect(chaves("local")).toEqual(chaves("area"));
  });
  test("os marcados de saída (o desenho): os 3 centros na Geral; o arrecadado, o que chegou e as despesas na área e na congregação", () => {
    expect(G.PADRAO).toEqual({ geral: ["tesouro", "presidente", "convencao"], area: ["arrecadado", "chegou", "despesas"], local: ["arrecadado", "chegou", "despesas"] });
  });
  test("o \"por\" de cada nível: a Geral por área e por congregação; a área por congregação; a congregação, só o total", () => {
    expect(G.POR).toEqual({ geral: ["total", "area", "congregacao"], area: ["total", "congregacao"], local: ["total"] });
    expect(G.numerosDo("outro")).toEqual([]);
  });
});

describe("quem vê o quê (o nível da tela)", () => {
  test("a Tesouraria Geral e o Conselho Fiscal veem a Igreja toda; a área, a área; a congregação, a dela", () => {
    expect(G.nivelDaVisao({ daGeral: true, conselho: false, nivel: "GLOBAL" })).toBe("geral");
    expect(G.nivelDaVisao({ daGeral: false, conselho: true, nivel: "CONGREGACAO" })).toBe("geral");
    expect(G.nivelDaVisao({ daGeral: false, conselho: false, nivel: "AREA" })).toBe("area");
    expect(G.nivelDaVisao({ daGeral: false, conselho: false, nivel: "CONGREGACAO" })).toBe("local");
    expect(G.nivelDaVisao({ daGeral: false, conselho: false, nivel: undefined })).toBe("local");
  });
});

describe("os valores de um mês de uma congregação (os repasses aceitos)", () => {
  test("o arrecadado é o dízimo e as ofertas; o que chegou à Geral é o Pix e a espécie entregue; o retido é a diferença", () => {
    expect(G.valoresDoMes({ dizimos: 1729000, ofertaCulto: 31000, ofertaVoluntaria: 18000, pix: 900000, entregue: 678000, despesas: 125000 }))
      .toEqual({ arrecadado: 1778000, dizimos: 1729000, ofertas: 49000, chegou: 1578000, retido: 200000, despesas: 125000 });
  });
  test("a espécie de um mês antes entregue agora não deixa o retido negativo; o que falta vira zero", () => {
    expect(G.valoresDoMes({ dizimos: 100000, ofertaCulto: 0, ofertaVoluntaria: 0, pix: 50000, entregue: 80000, despesas: 0 }).retido).toBe(0);
    expect(G.valoresDoMes({})).toEqual({ arrecadado: 0, dizimos: 0, ofertas: 0, chegou: 0, retido: 0, despesas: 0 });
  });
});

describe("o mês e a janela de 13 meses", () => {
  const hoje = "2026-12-08";
  test("sem mês, o mês de hoje; o mês pedido (AAAA-MM) vira o dia 1", () => {
    expect(G.mesPedido(undefined, hoje)).toBe("2026-12-01");
    expect(G.mesPedido("", hoje)).toBe("2026-12-01");
    expect(G.mesPedido("2026-10", hoje)).toBe("2026-10-01");
  });
  test("o mês que não existe, o do futuro, o de antes de 2020 e o lixo: inválido", () => {
    for (const v of ["2026-13", "2027-01", "2019-12", "2026-1", "out", "2026-10-01", "'; DROP TABLE x; --", ["2026-10"], 202610]) expect(G.mesPedido(v, hoje)).toBe(false);
  });
  test("a janela: os 13 meses até o pedido (o mesmo mês do ano anterior entra)", () => {
    const j = G.janela("2026-10-01");
    expect(j).toHaveLength(13);
    expect([j[0], j[1], j[12]]).toEqual(["2025-10-01", "2025-11-01", "2026-10-01"]);
    expect(G.janela("2027-01-01").slice(-2)).toEqual(["2026-12-01", "2027-01-01"]);
  });
});

describe("a montagem guardada (os números, o jeito, o período e por quem)", () => {
  const boa = { numeros: ["tesouro", "presidente", "convencao"], jeito: "barras", periodo: "6meses", por: "total" };
  test("a montagem certa volta limpa (só os 4 campos)", () => {
    expect(G.lerMontagem({ ...boa, extra: "<b>x</b>" }, "geral")).toEqual({ ok: true, montagem: boa });
    expect(G.lerMontagem({ numeros: ["retido"], jeito: "faixas", periodo: "ano", por: "area" }, "geral").ok).toBe(true);
    expect(G.lerMontagem({ numeros: ["dizimos", "ofertas"], jeito: "linhas", periodo: "mes", por: "congregacao" }, "area").ok).toBe(true);
  });
  test("número de outro nível, repetido, nenhum ou mais de 4: recusa", () => {
    expect(G.lerMontagem({ ...boa, numeros: ["tesouro"] }, "local")).toEqual({ ok: false, mensagem: "Escolha de 1 a 4 números da lista." });
    expect(G.lerMontagem({ ...boa, numeros: ["tesouro", "tesouro"] }, "geral").ok).toBe(false);
    expect(G.lerMontagem({ ...boa, numeros: [] }, "geral").ok).toBe(false);
    expect(G.lerMontagem({ ...boa, numeros: ["tesouro", "presidente", "convencao", "retido", "arrecadado"] }, "geral").ok).toBe(false);
    expect(G.lerMontagem({ ...boa, numeros: "tesouro" }, "geral").ok).toBe(false);
  });
  test("o jeito, o período e o \"por\" fora da lista (e o \"por área\" na congregação): recusa", () => {
    expect(G.lerMontagem({ ...boa, jeito: "pizza" }, "geral")).toEqual({ ok: false, mensagem: "Escolha o jeito: barras, linhas ou faixas." });
    expect(G.lerMontagem({ ...boa, periodo: "10anos" }, "geral")).toEqual({ ok: false, mensagem: "Escolha o período: mês, 6 meses ou ano." });
    expect(G.lerMontagem({ numeros: ["arrecadado"], jeito: "barras", periodo: "mes", por: "area" }, "local")).toEqual({ ok: false, mensagem: "Escolha por quem ver o gráfico." });
    expect(G.lerMontagem({ numeros: ["arrecadado"], jeito: "barras", periodo: "mes", por: "area" }, "area").ok).toBe(false);
    expect(G.lerMontagem(null, "geral").ok).toBe(false);
    expect(G.lerMontagem(["x"], "geral").ok).toBe(false);
  });
  test("o que vai para o banco e o que volta dele (o guardado estragado ou de outro nível some da lista)", () => {
    const texto = G.paraGuardar(boa);
    expect(JSON.parse(texto)).toEqual(boa);
    expect(texto.length).toBeLessThanOrEqual(G.MAX_CONFIG);
    expect(G.doGuardado(texto, "geral")).toEqual(boa);
    expect(G.doGuardado(texto, "local")).toBeNull();
    expect(G.doGuardado("{estragado", "geral")).toBeNull();
    expect(G.doGuardado(null, "geral")).toBeNull();
  });
});

describe("o nome do gráfico guardado", () => {
  test("de 1 a 40 letras, sem espaço sobrando; vazio, longo ou com caractere de controle: recusa", () => {
    expect(G.lerNome("  Os 60% da Geral  ")).toBe("Os 60% da Geral");
    expect(G.lerNome("Retido   por área")).toBe("Retido por área");
    expect(G.lerNome("")).toBeNull();
    expect(G.lerNome("   ")).toBeNull();
    expect(G.lerNome("x".repeat(41))).toBeNull();
    expect(G.lerNome("a\u0000b")).toBeNull();
    expect(G.lerNome(42)).toBeNull();
  });
  test("o caractere invisível que vira o texto de trás para a frente (bidi): recusa", () => {
    for (const v of ["\u202eevil", "a\u202ab", "x\u2066y", "x\u2069", "\u200fnome", "a\u2028b"]) expect(G.lerNome(v)).toBeNull();
    expect(G.lerNome("Dízimos × Ofertas — 2026")).toBe("Dízimos × Ofertas — 2026");
    expect(G.MAX_GUARDADOS).toBe(8);
  });
});
