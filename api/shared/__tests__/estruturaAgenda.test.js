// FASE 10, módulo 3 (Estrutura), F8 — as regras puras da agenda (r34-cultos, r35-agenda e a correção da ceia geral no SÁBADO, 26/11):
// o último domingo é regra (o 5º quando o mês tem 5, o 4º quando tem 4), o tipo de cada domingo, a ceia geral no sábado antes do último domingo (no
// domingo seguinte, o culto local comum, sem ceia local), o que cada igreja recebe (todas, só a Sede, só as congregações), as mudanças aceitas, os
// acrescentados, o texto do site e as mudanças do rascunho.
const A = require("../estruturaAgenda");

describe("as datas", () => {
  test("os domingos do mês e qual é cada um: o último é o 5º quando o mês tem 5 e o 4º quando tem 4", () => {
    expect(A.domingosDoMes(2026, 12)).toEqual(["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"]);
    expect(A.domingosDoMes(2027, 1)).toEqual(["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"]);
    expect(A.qualDomingo("2026-12-06")).toBe("1");
    expect(A.qualDomingo("2026-12-20")).toBe("3");
    expect(A.qualDomingo("2026-12-27")).toBe("ULTIMO");
    expect(A.qualDomingo("2027-01-24")).toBe("4");
    expect(A.qualDomingo("2027-01-31")).toBe("ULTIMO");
    expect(A.qualDomingo("2026-12-07")).toBeNull();
  });
  test("o dia da semana, o próximo domingo (a agenda mandada vale a partir dele) e a hora no jeito brasileiro", () => {
    expect(A.diaDaSemana("2026-12-05")).toBe(6);
    expect(A.diaDaSemana("2026-12-06")).toBe(0);
    expect(A.proximoDomingo("2026-12-02")).toBe("2026-12-06");
    expect(A.proximoDomingo("2026-12-05")).toBe("2026-12-06");
    expect(A.proximoDomingo("2026-12-06")).toBe("2026-12-13");
    expect(A.horaBr("19:30")).toBe("19h30");
    expect(A.horaBr("18:00")).toBe("18h");
    expect(A.horaBr("08:30")).toBe("8h30");
    expect(A.horaBr("08:30:00")).toBe("8h30");
    expect(A.rotuloQual("ULTIMO")).toBe("Último");
    expect(A.rotuloQual("4")).toBe("4º");
  });
});

// a agenda dos desenhos (nomes de mentira): a semana e os domingos (r35: 1º família, 2º missões, 3º evangelístico / Sede vitória, 4º louvor, último Santa Ceia)
const SEMANA = [
  { chave: "a", dia: 0, hora: "08:30", nome: "Escola Bíblica Dominical", paraQuem: "TODAS", porDomingo: false },
  { chave: "b", dia: 0, hora: "18:00", nome: "Culto de domingo", paraQuem: "TODAS", porDomingo: true },
  { chave: "c", dia: 2, hora: "19:30", nome: "Culto de oração", paraQuem: "CONG", porDomingo: false },
  { chave: "d", dia: 3, hora: "19:30", nome: "Culto de oração", paraQuem: "SEDE", porDomingo: false },
  { chave: "e", dia: 4, hora: "19:30", nome: "Culto de ensino", paraQuem: "TODAS", porDomingo: false },
  { chave: "f", dia: 6, hora: "19:30", nome: "Culto de doutrina", paraQuem: "SEDE", porDomingo: false }
];
const DOMINGOS = {
  1: { sede: "Culto da família", cong: "Culto da família" },
  2: { sede: "Culto de missões", cong: "Culto de missões" },
  3: { sede: "Culto da vitória", cong: "Culto evangelístico" },
  4: { sede: "Culto de louvor", cong: "Culto de louvor" },
  ULTIMO: { sede: "Santa Ceia (a ceia local)", cong: "Santa Ceia (a ceia local)", tardeHora: "15:00", tardeNome: "reunião do Ministério" }
};
const VERSAO = { versaoId: 1, valeDesde: "2026-11-01", cultos: SEMANA, domingos: DOMINGOS };

describe("o que cada igreja recebe", () => {
  test("a congregação não recebe os cultos só da Sede; a Sede não recebe os só das congregações", () => {
    expect(A.cultosDaIgreja(VERSAO, false).map((c) => c.chave)).toEqual(["a", "b", "c", "e"]);
    expect(A.cultosDaIgreja(VERSAO, true).map((c) => c.chave)).toEqual(["a", "b", "d", "e", "f"]);
  });
  test("a versão que vale numa data: a última mandada com o 'vale desde' até aquela data", () => {
    const v = [{ versaoId: 1, valeDesde: "2026-11-01" }, { versaoId: 2, valeDesde: "2026-12-06" }, { versaoId: 3, valeDesde: "2026-12-06" }];
    expect(A.versaoNaData(v, "2026-12-02").versaoId).toBe(1);
    expect(A.versaoNaData(v, "2026-12-06").versaoId).toBe(3);
    expect(A.versaoNaData(v, "2026-10-01")).toBeNull();
    expect(A.versaoNaData([], "2026-12-06")).toBeNull();
  });
  test("as mudanças aceitas valem só para aquela igreja: a hora, o dia, não fazer aqui e o tipo de um domingo (a última aceita de cada tipo vence)", () => {
    const aceitos = [
      { pedidoId: 1, cultoChave: "e", oQue: "HORA", novaHora: "20:00", respondidoEm: "2026-11-28" },
      { pedidoId: 2, cultoChave: "e", oQue: "HORA", novaHora: "20:30", respondidoEm: "2026-11-29" },
      { pedidoId: 3, cultoChave: "c", oQue: "NAO_FAZER", respondidoEm: "2026-11-29" },
      { pedidoId: 4, cultoChave: "b", oQue: "TIPO_DOMINGO", domingo: "3", novoNome: "Culto de jovens", respondidoEm: "2026-11-30" },
      { pedidoId: 5, cultoChave: "a", oQue: "DIA", novoDia: 6, respondidoEm: "2026-11-30" }
    ];
    const c = A.aplicarMudancas(A.cultosDaIgreja(VERSAO, false), aceitos);
    const porChave = Object.fromEntries(c.map((x) => [x.chave, x]));
    expect(porChave.e).toMatchObject({ hora: "20:30", eraHora: "19:30", mudou: true });
    expect(porChave.c).toMatchObject({ naoFaz: true });
    expect(porChave.a).toMatchObject({ dia: 6, eraDia: 0 });
    expect(porChave.b.tipos).toEqual({ 3: "Culto de jovens" });
  });
});

describe("a próxima ceia geral que não tira a ceia local (a regra noutro dia, r36-agenda)", () => {
  const sexta = { ceiaId: 1, sabado: "2027-02-05", hora: "19:30", onde: "Na Sede", domingo: null };
  const sabado = { ceiaId: 2, sabado: "2027-02-27", hora: "19:00", onde: "Na Sede", domingo: "2027-02-28" };
  test("a primeira de hoje em diante, até o fim do cartão, antes do fim de semana da ceia geral", () => {
    expect(A.proximaCeiaAvulsa([sexta, sabado], "2027-02-01", "2027-04-30", null)).toEqual(sexta);
    expect(A.proximaCeiaAvulsa([sexta, sabado], "2027-02-01", "2027-04-30", { data: "2027-02-28", ceiaGeral: { sabado: "2027-02-27" } })).toEqual(sexta);
  });
  test("a que tira a ceia local já está no fim de semana; a que passou, a de depois do cartão e a depois do fim de semana: nenhuma", () => {
    expect(A.proximaCeiaAvulsa([sabado], "2027-02-01", "2027-04-30", null)).toBeNull();
    expect(A.proximaCeiaAvulsa([sexta], "2027-02-06", "2027-04-30", null)).toBeNull();
    expect(A.proximaCeiaAvulsa([sexta], "2027-01-01", "2027-01-31", null)).toBeNull();
    expect(A.proximaCeiaAvulsa([sexta], "2027-01-01", "2027-04-30", { data: "2027-01-31", ceiaGeral: { sabado: "2027-01-30" } })).toBeNull();
    expect(A.proximaCeiaAvulsa(undefined, "2027-01-01", "2027-04-30", null)).toBeNull();
  });
});

describe("os domingos de uma igreja", () => {
  const base = { versoes: [VERSAO], ceias: [], mudancas: [] };
  test("o culto das 18h de cada domingo: o tipo do domingo; no último, a Santa Ceia e a reunião do Ministério à tarde", () => {
    const d = A.domingosDaIgreja({ ...base, ehSede: false }, "2026-12-01", "2026-12-31");
    expect(d.map((x) => [x.data, x.qual, x.nome])).toEqual([
      ["2026-12-06", "1", "Culto da família"], ["2026-12-13", "2", "Culto de missões"], ["2026-12-20", "3", "Culto evangelístico"], ["2026-12-27", "ULTIMO", "Santa Ceia (a ceia local)"]
    ]);
    expect(d[3]).toMatchObject({ tarde: { hora: "15:00", nome: "reunião do Ministério" } });
    expect(A.domingosDaIgreja({ ...base, ehSede: true }, "2026-12-20", "2026-12-20")[0].nome).toBe("Culto da vitória");
  });
  test("o 4º com tipo próprio só nos meses de 5 domingos", () => {
    const jan = A.domingosDaIgreja({ ...base, ehSede: false }, "2027-01-01", "2027-01-31");
    expect(jan.map((x) => x.nome)).toEqual(["Culto da família", "Culto de missões", "Culto evangelístico", "Culto de louvor", "Santa Ceia (a ceia local)"]);
  });
  test("a ceia geral no SÁBADO: no domingo seguinte (o último), o culto local comum, sem ceia local; a reunião do Ministério continua", () => {
    const ceias = [{ ceiaId: 9, sabado: "2027-02-27", hora: "19:00", onde: "Na Sede" }];
    const fev = A.domingosDaIgreja({ ...base, ceias, ehSede: false }, "2027-02-01", "2027-02-28");
    const ultimo = fev[3];
    expect(ultimo).toMatchObject({ data: "2027-02-28", qual: "ULTIMO", nome: "Culto local (o culto alternativo)", alternativo: true,
      ceiaGeral: { sabado: "2027-02-27", hora: "19:00", onde: "Na Sede" }, tarde: { hora: "15:00", nome: "reunião do Ministério" } });
    // a Sede também não faz a ceia local
    expect(A.domingosDaIgreja({ ...base, ceias, ehSede: true }, "2027-02-28", "2027-02-28")[0].alternativo).toBe(true);
  });
  test("a ceia geral noutro dia (a regra configurável): tira a ceia local do último domingo que vem até 6 dias depois; noutra semana, a ceia local continua", () => {
    const quarta = A.domingosDaIgreja({ ...base, ceias: [{ ceiaId: 3, sabado: "2027-02-24", hora: "19:00", onde: "Na Sede" }], ehSede: false }, "2027-02-28", "2027-02-28");
    expect(quarta[0]).toMatchObject({ alternativo: true, ceiaGeral: { sabado: "2027-02-24" } });
    const julho = A.domingosDaIgreja({ ...base, ceias: [{ ceiaId: 4, sabado: "2027-07-31", hora: "19:00", onde: "Na Sede" }], ehSede: false }, "2027-07-25", "2027-08-01");
    expect(julho.map((x) => [x.data, x.alternativo])).toEqual([["2027-07-25", false], ["2027-08-01", false]]);
    const primeiro = A.domingosDaIgreja({ ...base, ceias: [{ ceiaId: 5, sabado: "2027-02-06", hora: "19:00", onde: "Na Sede" }], ehSede: false }, "2027-02-07", "2027-02-07");
    expect(primeiro[0]).toMatchObject({ nome: "Culto da família", alternativo: false });
  });
  test("o tipo de um domingo pedido pela congregação e aceito pela Geral vale só ali; sem agenda mandada, nada", () => {
    const mudancas = [{ pedidoId: 4, cultoChave: "b", oQue: "TIPO_DOMINGO", domingo: "3", novoNome: "Culto de jovens", respondidoEm: "2026-11-30" }];
    expect(A.domingosDaIgreja({ ...base, mudancas, ehSede: false }, "2026-12-20", "2026-12-20")[0]).toMatchObject({ nome: "Culto de jovens", mudado: true });
    expect(A.domingosDaIgreja({ versoes: [], ceias: [], mudancas: [], ehSede: false }, "2026-12-01", "2026-12-31")).toEqual([]);
  });
});

describe("a ceia geral", () => {
  test("num dia de hoje em diante (a regra configurável: qualquer dia da semana), até 2 anos, com a hora e o lugar", () => {
    expect(A.validarCeia({ sabado: "2027-02-27", hora: "19:00", onde: "Na Sede" }, "2026-12-02")).toEqual({ sabado: "2027-02-27", hora: "19:00", onde: "Na Sede" });
    expect(A.validarCeia({ sabado: "2027-02-26", hora: "19:00", onde: "Na Sede" }, "2026-12-02")).toEqual({ sabado: "2027-02-26", hora: "19:00", onde: "Na Sede" });
    expect(A.validarCeia({ sabado: "2027-02-20", hora: "19:00", onde: "Na Sede" }, "2026-12-02").sabado).toBe("2027-02-20");
    expect(A.validarCeia({ sabado: "2027-02-30", hora: "19:00", onde: "Na Sede" }, "2026-12-02").erro).toMatch(/dia/);
    expect(A.validarCeia({ sabado: "2029-01-06", hora: "19:00", onde: "Na Sede" }, "2026-12-02").erro).toMatch(/2 anos/);
    expect(A.validarCeia({ sabado: "2026-11-28", hora: "19:00", onde: "Na Sede" }, "2026-12-02").erro).toMatch(/passou/);
    expect(A.validarCeia({ sabado: "2027-02-27", hora: "25:00", onde: "Na Sede" }, "2026-12-02").erro).toMatch(/hora/);
    expect(A.validarCeia({ sabado: "2027-02-27", hora: "19:00", onde: "" }, "2026-12-02").erro).toMatch(/onde/i);
    expect(A.validarCeia(null, "2026-12-02").erro).toBeTruthy();
  });
});

describe("o que se grava (lixo não passa)", () => {
  test("o culto do padrão: o dia, a hora, o nome e para quem; o 'tipo muda a cada domingo' só no domingo", () => {
    expect(A.validarCulto({ dia: 3, hora: "19:00", nome: " Culto de oração ", paraQuem: "SEDE" })).toEqual({ dia: 3, hora: "19:00", nome: "Culto de oração", paraQuem: "SEDE", porDomingo: false });
    expect(A.validarCulto({ dia: 7, hora: "19:00", nome: "x", paraQuem: "SEDE" }).erro).toMatch(/dia/);
    expect(A.validarCulto({ dia: 3, hora: "7pm", nome: "x", paraQuem: "SEDE" }).erro).toMatch(/hora/);
    expect(A.validarCulto({ dia: 3, hora: "19:00", nome: "", paraQuem: "SEDE" }).erro).toMatch(/nome/);
    expect(A.validarCulto({ dia: 3, hora: "19:00", nome: "x".repeat(81), paraQuem: "SEDE" }).erro).toMatch(/nome/);
    expect(A.validarCulto({ dia: 3, hora: "19:00", nome: "x", paraQuem: "TODOS" }).erro).toMatch(/para quem/);
    expect(A.validarCulto({ dia: 3, hora: "19:00", nome: "x", paraQuem: "TODAS", porDomingo: true }).erro).toMatch(/domingo/);
    expect(A.validarCulto("lixo").erro).toBeTruthy();
  });
  test("os tipos dos domingos: os cinco, o nome na Sede e nas congregações; a tarde só no último", () => {
    const ok = A.validarDomingos({ domingos: [{ qual: "1", sede: "A", cong: "A" }, { qual: "ULTIMO", sede: "Santa Ceia", cong: "Santa Ceia", tardeHora: "15:00", tardeNome: "reunião do Ministério" }] });
    expect(ok.domingos).toHaveLength(2);
    expect(A.validarDomingos({ domingos: [{ qual: "5", sede: "A", cong: "A" }] }).erro).toBeTruthy();
    expect(A.validarDomingos({ domingos: [{ qual: "1", sede: "A", cong: "A", tardeHora: "15:00", tardeNome: "x" }] }).erro).toMatch(/último/);
    expect(A.validarDomingos({ domingos: [{ qual: "1", sede: "A", cong: "A" }, { qual: "1", sede: "B", cong: "B" }] }).erro).toBeTruthy();
    expect(A.validarDomingos({ domingos: [] }).erro).toBeTruthy();
  });
  test("o pedido de mudança: o que mudar, o valor novo e o porquê", () => {
    const culto = { chave: "e", dia: 4, hora: "19:30", nome: "Culto de ensino", porDomingo: false };
    expect(A.validarPedido({ oQue: "HORA", novaHora: "20:00", motivo: "Os irmãos saem do turno às 19h." }, culto)).toMatchObject({ oQue: "HORA", novaHora: "20:00" });
    expect(A.validarPedido({ oQue: "HORA", novaHora: "19:30", motivo: "x" }, culto).erro).toMatch(/mesma/);
    expect(A.validarPedido({ oQue: "DIA", novoDia: 4, motivo: "x" }, culto).erro).toMatch(/mesmo/);
    expect(A.validarPedido({ oQue: "TIPO_DOMINGO", domingo: "3", novoNome: "Jovens", motivo: "x" }, culto).erro).toMatch(/domingo/);
    expect(A.validarPedido({ oQue: "NAO_FAZER", motivo: "" }, culto).erro).toMatch(/por quê/i);
    expect(A.validarPedido({ oQue: "OUTRA", motivo: "x" }, culto).erro).toBeTruthy();
    const domingo = { chave: "b", dia: 0, hora: "18:00", nome: "Culto de domingo", porDomingo: true };
    expect(A.validarPedido({ oQue: "TIPO_DOMINGO", domingo: "4", novoNome: "Culto de jovens", motivo: "Os jovens dirigem." }, domingo)).toMatchObject({ domingo: "4", novoNome: "Culto de jovens" });
  });
  test("o culto acrescentado: o dia, a hora, o nome e quando repete", () => {
    expect(A.validarAcrescentado({ dia: 5, hora: "15:00", nome: "Círculo de oração", repete: "SEMANA" })).toEqual({ dia: 5, hora: "15:00", nome: "Círculo de oração", repete: "SEMANA" });
    expect(A.validarAcrescentado({ dia: 5, hora: "15:00", nome: "x", repete: "TODO_DIA" }).erro).toMatch(/repete/);
  });
  test("o resumo do pedido (a etiqueta e a linha da Geral)", () => {
    expect(A.resumoDoPedido({ oQue: "HORA", novaHora: "20:00" })).toBe("passar para as 20h");
    expect(A.resumoDoPedido({ oQue: "DIA", novoDia: 3 })).toBe("passar para quarta");
    expect(A.resumoDoPedido({ oQue: "TIPO_DOMINGO", domingo: "4", novoNome: "Culto de jovens" })).toBe("fazer o Culto de jovens no 4º domingo");
    expect(A.resumoDoPedido({ oQue: "NAO_FAZER" })).toBe("não fazer aqui");
    expect(A.etiquetaDoPedido({ oQue: "HORA", novaHora: "20:00" })).toBe("pedido: 20h");
    expect(A.textoDoRepete("1_3", 6)).toBe("1º e 3º sábados");
    expect(A.textoDoRepete("SEMANA", 5)).toBe("toda semana");
    expect(A.textoDoRepete("ULTIMO", 0)).toBe("último domingo do mês");
  });
});

describe("o rascunho", () => {
  test("as mudanças do rascunho em frases (o aviso amarelo da agenda padrão)", () => {
    const rasc = { cultos: SEMANA.map((c) => (c.chave === "d" ? { ...c, hora: "19:00" } : c)).filter((c) => c.chave !== "f")
      .concat([{ chave: "g", dia: 5, hora: "19:30", nome: "Culto de jovens", paraQuem: "TODAS", porDomingo: false }]), domingos: { ...DOMINGOS, 4: { sede: "Culto de louvor", cong: "Culto de jovens" } } };
    const m = A.mudancasDoRascunho(rasc, VERSAO);
    expect(m.map((x) => x.texto)).toEqual([
      "o Culto de oração de quarta, só da Sede, passa das 19h30 para as 19h",
      "sai o Culto de doutrina de sábado, só da Sede",
      "entra o Culto de jovens, sexta, 19h30, em todas as igrejas",
      "o 4º domingo, nas congregações, passa a ser Culto de jovens"
    ]);
    expect(m[0]).toMatchObject({ chave: "d", era: "19h30" });
    expect(A.mudancasDoRascunho({ cultos: SEMANA, domingos: DOMINGOS }, VERSAO)).toEqual([]);
    // a primeira agenda (nada mandado ainda): tudo é novo
    expect(A.mudancasDoRascunho({ cultos: SEMANA.slice(0, 1), domingos: {} }, null).map((x) => x.texto)).toEqual(["entra a Escola Bíblica Dominical, domingo, 8h30, em todas as igrejas"]);
  });
});

describe("o texto do site (o que o site de cada igreja mostra, a mesma fonte)", () => {
  test("o próximo domingo e o seguinte, e os outros cultos da semana com os acrescentados", () => {
    const t = A.textoDoSite({ versoes: [VERSAO], ceias: [], mudancas: [], ehSede: false,
      acrescentados: [{ dia: 6, hora: "19:30", nome: "Jovens", repete: "1_3" }] }, "2026-12-02");
    expect(t).toBe("Domingo, 06/12, às 18h: Culto da família · depois, 13/12: Culto de missões\n"
      + "Domingo, 8h30: Escola Bíblica Dominical · Terça, 19h30: Culto de oração · Quinta, 19h30: Culto de ensino · Sábado, 19h30: Jovens");
  });
  test("o fim de semana da ceia geral: o sábado na Sede e o domingo com culto, sem ceia local", () => {
    const t = A.textoDoSite({ versoes: [VERSAO], ceias: [{ sabado: "2027-02-27", hora: "19:00", onde: "Na Sede" }], mudancas: [], ehSede: false, acrescentados: [], nome: "Vila Nova" }, "2027-02-22");
    expect(t.split("\n")[0]).toBe("Sábado, 27/02, às 19h: Ceia geral, na Sede · Domingo, 28/02, às 18h: culto em Vila Nova (não há ceia local)");
    const sexta = A.textoDoSite({ versoes: [VERSAO], ceias: [{ sabado: "2027-02-26", hora: "19:30", onde: "Na Sede" }], mudancas: [], ehSede: false, acrescentados: [], nome: "Vila Nova" }, "2027-02-22");
    expect(sexta.split("\n")[0]).toBe("Sexta, 26/02, às 19h30: Ceia geral, na Sede · Domingo, 28/02, às 18h: culto em Vila Nova (não há ceia local)");
  });
  test("a ceia geral fora da semana do último domingo (outra regra): entra no texto, e o domingo continua como é", () => {
    const t = A.textoDoSite({ versoes: [VERSAO], ceias: [{ sabado: "2027-02-05", hora: "19:30", onde: "Na Sede" }], mudancas: [], ehSede: false, acrescentados: [], nome: "Vila Nova" }, "2027-02-01");
    expect(t.split("\n").slice(0, 2)).toEqual(["Sexta, 05/02, às 19h30: Ceia geral, na Sede", "Domingo, 07/02, às 18h: Culto da família · depois, 14/02: Culto de missões"]);
    const depois = A.textoDoSite({ versoes: [VERSAO], ceias: [{ sabado: "2027-02-05", hora: "19:30", onde: "Na Sede" }], mudancas: [], ehSede: false, acrescentados: [], nome: "Vila Nova" }, "2027-02-06");
    expect(depois).not.toMatch(/Ceia geral/);
  });
  test("o que não acontece ali sai do texto; sem agenda mandada, null (o site continua com o texto antigo)", () => {
    const mudancas = [{ pedidoId: 3, cultoChave: "c", oQue: "NAO_FAZER", respondidoEm: "2026-11-29" }];
    expect(A.textoDoSite({ versoes: [VERSAO], ceias: [], mudancas, ehSede: false, acrescentados: [] }, "2026-12-02")).not.toMatch(/Terça/);
    expect(A.textoDoSite({ versoes: [], ceias: [], mudancas: [], ehSede: false, acrescentados: [] }, "2026-12-02")).toBeNull();
  });
});

describe("o site e a ficha de todas as igrejas de uma vez (F2: a mesma fonte, sem uma consulta por igreja)", () => {
  const igrejas = [{ id: 1, nome: "Sede", ehSede: true }, { id: 7, nome: "Vila Nova", ehSede: false }, { id: 9, nome: "Cidade Jardim", ehSede: false }];
  const dados = {
    versoes: [VERSAO], ceias: [], igrejas,
    mudancas: [{ pedidoId: 3, congregacaoId: 9, cultoChave: "c", oQue: "NAO_FAZER", respondidoEm: "2026-11-29" }],
    acrescentados: [{ congregacaoId: 7, dia: 6, hora: "19:30", nome: "Jovens", repete: "1_3" }],
    pontos: [{ congregacaoId: 1, bairro: "Centro", dia: 2, hora: "19:30" }]
  };
  test("cada igreja com o seu texto: o que é dela no padrão, as mudanças dela, os acrescentados e os pontos dela", () => {
    const t = A.textosDasIgrejas(dados, "2026-12-02");
    expect(t.get(1)).toMatch(/Quarta, 19h30: Culto de oração/);
    expect(t.get(1)).toMatch(/Sábado, 19h30: Culto de doutrina/);
    expect(t.get(1)).toMatch(/^Pontos de culto: Centro, terça, às 19h30$/m);
    expect(t.get(1)).not.toMatch(/Terça, 19h30/);
    expect(t.get(7)).toMatch(/Terça, 19h30: Culto de oração/);
    expect(t.get(7)).toMatch(/Sábado, 19h30: Jovens/);
    expect(t.get(7)).not.toMatch(/Pontos de culto/);
    expect(t.get(9)).not.toMatch(/Terça/);
    expect(t.get(9)).not.toMatch(/Jovens/);
  });
  test("sem agenda mandada, todas sem texto (o site continua com o texto antigo de cada uma)", () => {
    const t = A.textosDasIgrejas({ ...dados, versoes: [] }, "2026-12-02");
    expect([...t.values()]).toEqual([null, null, null]);
  });
  test("as linhas dos cultos da ficha (r32): o dia, a hora e o nome; o culto de domingo com o tipo do próximo domingo; o acrescentado com a repetição", () => {
    const ctx = { versoes: [VERSAO], ceias: [], mudancas: [], ehSede: false, acrescentados: [{ dia: 6, hora: "19:30", nome: "Jovens", repete: "1_3" }] };
    expect(A.cultosDaFicha(ctx, "2026-12-02")).toEqual([
      { dia: 0, hora: "08:30", nome: "Escola Bíblica Dominical" },
      { dia: 0, hora: "18:00", nome: "Culto da família" },
      { dia: 2, hora: "19:30", nome: "Culto de oração" },
      { dia: 4, hora: "19:30", nome: "Culto de ensino" },
      { dia: 6, hora: "19:30", nome: "Jovens · 1º e 3º sábados" }
    ]);
    expect(A.cultosDaFicha({ ...ctx, versoes: [] }, "2026-12-02")).toEqual([]);
  });
});

test("no fim de semana da ceia geral, o domingo da Sede diz \"culto na Sede\"", () => {
  const t = A.textoDoSite({ versoes: [VERSAO], ceias: [{ sabado: "2027-02-27", hora: "19:00", onde: "Na Sede" }], mudancas: [], ehSede: true, acrescentados: [], nome: "Sede" }, "2027-02-22");
  expect(t.split("\n")[0]).toMatch(/: culto na Sede \(não há ceia local\)$/);
});

describe("o endereço e o contato da congregação (F2 e r37-endereco; o que vai para a ficha e para o site)", () => {
  test("o que é válido fica arrumado: o bairro da lista (o id), o CEP com o traço, a UF em maiúscula, o telefone no jeito brasileiro; o vazio fica sem valor", () => {
    expect(A.validarEndereco({ endereco: " Rua Sete, 410 ", bairroId: 12, cidade: "Parauapebas", estado: "pa", cep: "68515000", telefone: "94991000707" }))
      .toEqual({ endereco: "Rua Sete, 410", bairroId: 12, cidade: "Parauapebas", estado: "PA", cep: "68515-000", telefone: "(94) 99100-0707" });
    expect(A.validarEndereco({ endereco: "Rua Sete, 410", bairroId: 12, cidade: " ", estado: "", cep: "", telefone: "" }))
      .toEqual({ endereco: "Rua Sete, 410", bairroId: 12, cidade: null, estado: null, cep: null, telefone: null });
    expect(A.validarEndereco({ endereco: "Rua Sete, 410", bairroId: 12, cep: "68515-000", telefone: "(94) 3346-0000" })).toMatchObject({ cep: "68515-000", telefone: "(94) 3346-0000" });
  });
  test("o bairro é obrigatório e vem da lista (o número do bairro; o texto escrito não vale mais)", () => {
    expect(A.validarEndereco({ endereco: "Rua Sete, 410" }).erro).toMatch(/bairro da lista/i);
    for (const bairroId of ["Vila Nova", "12", 0, -1, 1.5, 2 ** 40, null, [12], {}]) {
      expect([bairroId, A.validarEndereco({ endereco: "Rua Sete, 410", bairroId }).erro]).toEqual([bairroId, expect.stringMatching(/bairro da lista/i)]);
    }
  });
  test("lixo não passa (e diz o que falta)", () => {
    const lixo = [null, [], "Rua Sete", {}, { endereco: "" }, { endereco: "x".repeat(301) }, { endereco: "Rua", estado: "PAR" }, { endereco: "Rua", estado: "P1" },
      { endereco: "Rua", cep: "123" }, { endereco: "Rua", telefone: "123" }, { endereco: "Rua", telefone: "9499100070799" },
      { endereco: "Rua", cidade: "x".repeat(151) }, { endereco: 410 }];
    for (const b of lixo) expect([b, typeof A.validarEndereco({ bairroId: 12, ...(b && typeof b === "object" && !Array.isArray(b) ? b : {}) }).erro, typeof A.validarEndereco(b).erro])
      .toEqual([b, "string", "string"]);
  });
  test("o site mostra o endereço para todos: caractere de controle e o que inverte o texto não passam (no endereço e na cidade)", () => {
    for (const endereco of ["Rua\u0000Sete", "a\u0000b", "Rua\u0007 7", "Rua\u202Eevil", "Rua\u2066x", "Rua\u200FSete"]) {
      expect([endereco, A.validarEndereco({ endereco, bairroId: 12 }).erro]).toEqual([endereco, "O endereço tem um caractere que não vale. Escreva de novo."]);
      expect([endereco, typeof A.validarEndereco({ endereco: "Rua Sete", bairroId: 12, cidade: endereco }).erro]).toEqual([endereco, "string"]);
    }
    expect(A.validarEndereco({ endereco: "Rua O'Neil, 7 — fundos · nº 12", bairroId: 12 }).endereco).toBe("Rua O'Neil, 7 — fundos · nº 12");
  });
});

describe("o link do Google Maps da igreja (r37-endereco: só a Geral põe; o lugar sai do link)", () => {
  test("o link completo: o pino exato (!3d…!4d…) vale mais que o centro da tela (@lat,lng); o lugar vem arredondado", () => {
    const link = "https://www.google.com/maps/place/Igreja/@-6.0700000,-49.9000000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-6.0675123!4d-49.9034567";
    expect(A.validarLinkDoMapa(link)).toEqual({ mapsUrl: link, lat: -6.067512, lng: -49.903457 });
    expect(A.validarLinkDoMapa(" https://www.google.com.br/maps/@-6.0675,-49.9034,18z ")).toEqual({ mapsUrl: "https://www.google.com.br/maps/@-6.0675,-49.9034,18z", lat: -6.0675, lng: -49.9034 });
    expect(A.validarLinkDoMapa("https://maps.google.com/?q=-6.0675,-49.9034")).toMatchObject({ lat: -6.0675, lng: -49.9034 });
    expect(A.validarLinkDoMapa("https://www.google.com/maps/search/?api=1&query=-6.0675,-49.9034")).toMatchObject({ lat: -6.0675, lng: -49.9034 });
  });
  test("o link curto não traz o lugar: a mensagem diz o que fazer", () => {
    expect(A.validarLinkDoMapa("https://maps.app.goo.gl/AbCdEf123").erro).toMatch(/link curto/i);
    expect(A.validarLinkDoMapa("https://goo.gl/maps/AbCdEf123").erro).toMatch(/link curto/i);
  });
  test("só o Google Maps, com https: outro endereço, sem o lugar, ou lixo, não passa", () => {
    const ruins = ["", "   ", null, undefined, 5, {}, [], "-6.0675, -49.9034", "http://www.google.com/maps/@-6.0675,-49.9034,17z",
      "https://www.google.com.evil.com/maps/@-6.0675,-49.9034,17z", "https://evil.com/?https://www.google.com/maps/@-6.0675,-49.9034",
      "https://www.google.com/search?q=-6.0675,-49.9034", "javascript:alert(1)//https://www.google.com/maps/@-6.0675,-49.9034",
      "https://www.google.com/maps/place/Igreja", "https://www.google.com/maps/@0,0,17z", "https://www.google.com/maps/@-96.1,-49.9,17z",
      "https://www.google.com/maps/@-6.0675,-49.9034,17z" + "x".repeat(600), "https://www.google.com/maps/@-6.0675,-49.9034,17z\u0000"];
    for (const l of ruins) expect([l, typeof A.validarLinkDoMapa(l).erro]).toEqual([l, "string"]);
  });
});

describe("quem mudou o endereço (r37-endereco: a Geral vê o que mudou, de quê para quê)", () => {
  const antes = { endereco: "Rua Sete, 410", bairro: "Vila Nova", bairroId: 4, cidade: "Parauapebas", estado: "PA", cep: "68515-000", telefone: "(94) 3346-1020", mapsUrl: null };
  test("uma mudança: o campo, de quê para quê", () => {
    expect(A.oQueMudouNoEndereco(antes, { ...antes, telefone: "(94) 99100-0707" })).toBe("o telefone, de (94) 3346-1020 para (94) 99100-0707");
  });
  test("o bairro escrito que passa a ser o da lista, com o mesmo nome: \"o bairro, da lista\"", () => {
    expect(A.oQueMudouNoEndereco({ ...antes, bairroId: null }, antes)).toBe("o bairro, da lista");
    expect(A.oQueMudouNoEndereco(antes, { ...antes, bairro: "Altamira", bairroId: 9 })).toBe("o bairro, de Vila Nova para Altamira");
  });
  test("o que não havia e o que saiu; o link do mapa sem o endereço inteiro", () => {
    expect(A.oQueMudouNoEndereco({ ...antes, telefone: null }, antes)).toBe("o telefone: (94) 3346-1020");
    expect(A.oQueMudouNoEndereco(antes, { ...antes, cep: null })).toBe("o CEP, apagado");
    expect(A.oQueMudouNoEndereco(antes, { ...antes, mapsUrl: "https://www.google.com/maps/@-6.0675,-49.9034,17z" })).toBe("o link do mapa");
  });
  test("várias de uma vez, na ordem do formulário; nada mudou: null (não entra na lista)", () => {
    expect(A.oQueMudouNoEndereco(antes, { ...antes, endereco: "Rua Oito, 12", cep: "68515-100" }))
      .toBe("o endereço, de Rua Sete, 410 para Rua Oito, 12; o CEP, de 68515-000 para 68515-100");
    expect(A.oQueMudouNoEndereco(antes, { ...antes })).toBeNull();
    expect(A.oQueMudouNoEndereco(null, antes)).toBe("o endereço: Rua Sete, 410; o bairro: Vila Nova; o CEP: 68515-000; o telefone: (94) 3346-1020; a cidade: Parauapebas; o estado: PA");
  });
});
