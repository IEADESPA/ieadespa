// FASE 10, módulo 3 (Estrutura), F10c (08/12/2026) — os termos guardados (r35-guardados): a situação de cada termo de qualquer ano, o resumo de um ano,
// os filtros da Geral (o ano, a situação e o nome, sem acento) e a validação do pedido.
const G = require("../estruturaTermosGuardados");

const HOJE = "2026-12-08";
const t = (x) => ({ aceito: true, encerradoEm: null, motivo: null, fim: "2026-12-31", sexo: "M", ...x });

describe("a situação de um termo guardado", () => {
  test("o mandato aberto: valendo (aceito) ou esperando o aceite", () => {
    expect(G.situacaoGuardada(t({}), HOJE)).toEqual({ chave: "VALENDO", texto: "valendo", tom: "verde", data: "2026-12-31", curto: "valendo" });
    expect(G.situacaoGuardada(t({ aceito: false }), HOJE)).toMatchObject({ chave: "ESPERANDO", texto: "esperando o aceite", tom: "ouro" });
  });
  test("o que acabou no fim do ano, no prazo, ou antes pelo motivo do fim", () => {
    expect(G.situacaoGuardada(t({ fim: "2025-12-31" }), HOJE)).toMatchObject({ chave: "ENCERRADO", texto: "encerrado no fim do ano", tom: "azul", data: "2025-12-31" });
    expect(G.situacaoGuardada(t({ fim: "2026-03-31" }), HOJE)).toMatchObject({ chave: "ENCERRADO", texto: "encerrado no prazo", data: "2026-03-31" });
    expect(G.situacaoGuardada(t({ encerradoEm: "2026-04-30", motivo: "TROCA" }), HOJE)).toMatchObject({ texto: "encerrado: outro foi posto", data: "2026-04-30", curto: "trocado" });
    expect(G.situacaoGuardada(t({ encerradoEm: "2026-02-28", motivo: "FECHAMENTO" }), HOJE)).toMatchObject({ texto: "encerrado: igreja fechada", curto: "igreja fechada" });
    expect(G.situacaoGuardada(t({ encerradoEm: "2026-05-02", motivo: "SAIDA_DO_ROL" }), HOJE).texto).toBe("encerrado: saiu do rol");
    expect(G.situacaoGuardada(t({ encerradoEm: "2026-12-31", motivo: "VENCIDO" }), HOJE).texto).toBe("encerrado no fim do ano");
  });
  test("a disciplina não aparece (dado sensível): \"encerrado antes do fim\"", () => {
    expect(G.situacaoGuardada(t({ encerradoEm: "2026-06-01", motivo: "DISCIPLINA" }), HOJE).texto).toBe("encerrado antes do fim");
  });
  test("o que acabou sem o aceite: não aceito (por ele ou por ela), em vermelho; o posto por engano: desfeito", () => {
    expect(G.situacaoGuardada(t({ aceito: false, encerradoEm: "2026-02-10", motivo: "TROCA" }), HOJE)).toMatchObject({ chave: "NAO_ACEITO", texto: "não aceito por ele", tom: "verm", data: "2026-02-10" });
    expect(G.situacaoGuardada(t({ aceito: false, fim: "2025-12-31", sexo: "F" }), HOJE).texto).toBe("não aceito por ela");
    expect(G.situacaoGuardada(t({ aceito: false, encerradoEm: "2026-01-20", motivo: "ERRO" }), HOJE)).toMatchObject({ chave: "ENCERRADO", texto: "desfeito: posto por engano" });
  });
  test("a etiqueta da tabela: a situação e o dia (\"encerrado no fim do ano · 31/12\"); o que vale, sem o dia", () => {
    expect(G.etiqueta(G.situacaoGuardada(t({ fim: "2025-12-31" }), HOJE))).toBe("encerrado no fim do ano · 31/12");
    expect(G.etiqueta(G.situacaoGuardada(t({}), HOJE))).toBe("valendo");
    expect(G.etiqueta(G.situacaoGuardada(t({ aceito: false }), HOJE))).toBe("esperando o aceite");
  });
  test("guardado até: 5 anos depois do ano em que acabou", () => {
    expect(G.GUARDA_ANOS).toBe(5);
    expect(G.guardadoAte("2027-12-31")).toBe(2032);
  });
  // o portão de 15/12 (I-5): "Depois dos 5 anos, o termo se apaga" (r35-guardados). O que acabou antes do limite já passou do "guardados até": o de 2027
  // fica até o último dia de 2032 e se apaga em 01/01/2033.
  test("o limite da guarda: acabou antes de 1º de janeiro de 5 anos atrás, se apaga", () => {
    expect(G.limiteDaGuarda("2033-01-01")).toBe("2028-01-01");
    expect(G.limiteDaGuarda("2032-12-31")).toBe("2027-01-01");
    expect("2027-12-31" < G.limiteDaGuarda("2032-12-31")).toBe(false);
    expect("2027-12-31" < G.limiteDaGuarda("2033-01-01")).toBe(true);
  });
});

describe("o resumo de um ano (a congregação, \"Por ano\")", () => {
  test("conta cada situação, na ordem: valendo, esperando, fim do ano, trocado, não aceito…", () => {
    const s = (x) => G.situacaoGuardada(t(x), HOJE);
    expect(G.resumoDoAno([s({ fim: "2025-12-31" }), s({ fim: "2025-12-31" }), s({ encerradoEm: "2025-04-30", motivo: "TROCA" }),
      s({ aceito: false, encerradoEm: "2025-02-10", motivo: "TROCA" }), s({ fim: "2025-03-31" })])).toBe("2 no fim do ano · 1 trocado · 1 não aceito · 1 no prazo");
    expect(G.resumoDoAno([s({}), s({}), s({ aceito: false })])).toBe("2 valendo · 1 esperando o aceite");
    expect(G.resumoDoAno([])).toBe("nenhum termo");
  });
});

describe("os filtros da Geral", () => {
  const L = [
    { ano: 2026, pessoa: "Débora Lima", situacao: { chave: "VALENDO" } },
    { ano: 2025, pessoa: "Marcos Vieira", situacao: { chave: "ENCERRADO" } },
    { ano: 2025, pessoa: "Paulo Mendes", situacao: { chave: "NAO_ACEITO" } },
    { ano: 2026, pessoa: "Pb. José Araújo", situacao: { chave: "ESPERANDO" } }
  ];
  test("pelo ano, pela situação e pelo nome (sem acento, sem maiúscula)", () => {
    expect(G.filtrar(L, {}).length).toBe(4);
    expect(G.filtrar(L, { ano: 2025 }).map((x) => x.pessoa)).toEqual(["Marcos Vieira", "Paulo Mendes"]);
    expect(G.filtrar(L, { situacao: "VALENDO" }).map((x) => x.pessoa)).toEqual(["Débora Lima"]);
    expect(G.filtrar(L, { situacao: "ENCERRADOS" }).map((x) => x.pessoa)).toEqual(["Marcos Vieira"]);
    expect(G.filtrar(L, { situacao: "NAO_ACEITOS" }).map((x) => x.pessoa)).toEqual(["Paulo Mendes"]);
    expect(G.filtrar(L, { q: "debora" }).map((x) => x.pessoa)).toEqual(["Débora Lima"]);
    expect(G.filtrar(L, { q: "  JOSE  araujo " }).map((x) => x.pessoa)).toEqual(["Pb. José Araújo"]);
  });
});

describe("o pedido (a rota)", () => {
  test("vazio: tudo; os valores certos passam", () => {
    expect(G.validarPedido({})).toEqual({ ok: true, dados: { ano: null, situacao: null, q: "", pagina: 1, congregacaoId: null } });
    expect(G.validarPedido({ ano: "2025", situacao: "NAO_ACEITOS", q: " Débora ", pagina: "2", congregacaoId: "17" }))
      .toEqual({ ok: true, dados: { ano: 2025, situacao: "NAO_ACEITOS", q: "Débora", pagina: 2, congregacaoId: 17 } });
  });
  test.each([
    [{ ano: "abc" }], [{ ano: "1999" }], [{ ano: "2026.5" }], [{ situacao: "TODOS" }], [{ situacao: ["VALENDO"] }], [{ q: "x".repeat(81) }],
    [{ q: "a\u0000b" }], [{ q: "a\u202Eb" }], [{ pagina: "0" }], [{ pagina: "1001" }], [{ pagina: "1e1" }], [{ congregacaoId: "0" }], [{ congregacaoId: "-3" }],
    [{ congregacaoId: "abc" }], [{ congregacaoId: "99999999999" }]
  ])("lixo: 400 (%j)", (q) => {
    expect(G.validarPedido(q).ok).toBe(false);
  });
});
