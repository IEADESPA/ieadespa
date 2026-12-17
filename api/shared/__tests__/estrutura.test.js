// FASE 10, módulo 3 (Estrutura), fatia 1 — as regras puras da ficha da congregação e da área (shared/estrutura.js): o nível de quem vê, o rótulo do
// cargo (1º e 2º), o fim do mandato (31/12 ou a data marcada), a diretoria com o vago e quem saiu, e a situação de cada congregação na lista da área.
const e = require("../estrutura");

describe("o nível de quem vê (local, área ou Geral)", () => {
  test("a Geral: papel GLOBAL com escopo TODAS na mesma concessão", () => {
    expect(e.nivelDaVisao({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" })).toBe("geral");
  });
  test("o pastor de área e os níveis acima da área (dormindo) contam como área", () => {
    expect(e.nivelDaVisao({ nivel: "AREA", escopoCongregacoes: ["A", "B"] })).toBe("area");
    expect(e.nivelDaVisao({ nivel: "REGIAO", escopoCongregacoes: ["A"] })).toBe("area");
  });
  test("a congregação e o ponto de culto são o local; um papel GLOBAL com escopo de uma congregação também (não é a Geral)", () => {
    expect(e.nivelDaVisao({ nivel: "CONGREGACAO", escopoCongregacoes: ["A"] })).toBe("local");
    expect(e.nivelDaVisao({ nivel: "EXTENSAO", escopoCongregacoes: ["A"] })).toBe("local");
    expect(e.nivelDaVisao({ nivel: "GLOBAL", escopoCongregacoes: ["A"] })).toBe("local");
  });
  test("com várias concessões, vale a mais larga (uma não alarga a outra no escopo, só decide a tela de entrada)", () => {
    const visao = { _daVisao: [{ nivel: "CONGREGACAO", escopoCongregacoes: ["A"] }, { nivel: "AREA", escopoCongregacoes: ["B", "C"] }] };
    expect(e.nivelDaVisao(visao)).toBe("area");
  });
  test("sem visão: null", () => {
    expect(e.nivelDaVisao(null)).toBeNull();
  });
});

describe("o rótulo do cargo", () => {
  test("o cargo de uma posição fica com o nome", () => {
    expect(e.rotuloDoCargo({ nome: "Dirigente", posicoes: 1 }, 1)).toBe("Dirigente");
  });
  test("o de duas posições ganha o 1º e o 2º, como no desenho", () => {
    expect(e.rotuloDoCargo({ nome: "Secretário", posicoes: 2 }, 1)).toBe("1º secretário");
    expect(e.rotuloDoCargo({ nome: "Tesoureiro", posicoes: 2 }, 2)).toBe("2º tesoureiro");
  });
});

describe("o fim do mandato", () => {
  test("todo cargo vence em 31/12 do ano do início", () => {
    expect(e.fimDoMandato("2026-03-10")).toBe("2026-12-31");
  });
  test("a data marcada vale quando é antes de 31/12; depois, fica 31/12", () => {
    expect(e.fimDoMandato("2026-03-10", "2026-06-30")).toBe("2026-06-30");
    expect(e.fimDoMandato("2026-03-10", "2027-02-01")).toBe("2026-12-31");
  });
  test("a data marcada antes do início é recusada (null)", () => {
    expect(e.fimDoMandato("2026-03-10", "2026-03-09")).toBeNull();
  });
  test("data inválida: null", () => {
    expect(e.fimDoMandato("2026-02-30")).toBeNull();
    expect(e.fimDoMandato("ontem")).toBeNull();
  });
});

describe("a diretoria (a lista fixa com quem está e o vago)", () => {
  const cargos = [
    { cargoId: 1, nome: "Dirigente", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 3, nome: "Secretário", posicoes: 2, ordem: 30, cobrado: true },
    { cargoId: 4, nome: "Tesoureiro", posicoes: 2, ordem: 40, cobrado: true }
  ];
  const hoje = "2026-12-02";
  const mandatos = [
    { cargoId: 1, posicao: 1, membroId: 10, nome: "Abel Nogueira", inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: null, motivo: null },
    { cargoId: 3, posicao: 1, membroId: 11, nome: "Débora Lima", inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: null, motivo: null },
    { cargoId: 3, posicao: 2, membroId: 12, nome: "Paulo Mendes", inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: null, motivo: null },
    { cargoId: 4, posicao: 1, membroId: 13, nome: "Carlos Dias", inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: "2026-11-25", motivo: "SAIDA_DO_ROL" },
    { cargoId: 4, posicao: 2, membroId: 14, nome: "Sueli Rocha", inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: null, motivo: null }
  ];
  const d = e.montarDiretoria(cargos, mandatos, hoje);
  test("uma linha por cargo e posição, na ordem da lista", () => {
    expect(d.linhas.map((l) => l.rotulo)).toEqual(["Dirigente", "1º secretário", "2º secretário", "1º tesoureiro", "2º tesoureiro"]);
  });
  test("quem está, com o fim do mandato", () => {
    expect(d.linhas[0]).toMatchObject({ vago: false, membroId: 10, nome: "Abel Nogueira", ate: "2026-12-31" });
  });
  test("o vago diz desde quando e quem saiu (só o primeiro nome)", () => {
    expect(d.linhas[3]).toMatchObject({ vago: true, vagoDesde: "2026-11-25", quemSaiu: "Carlos" });
    expect(d.vagos).toBe(1);
  });
  test("o mandato vencido fica vago sozinho, desde o dia seguinte ao fim", () => {
    const vencido = [{ cargoId: 1, posicao: 1, membroId: 10, nome: "Abel Nogueira", inicio: "2025-01-05", fim: "2025-12-31", encerradoEm: null, motivo: null }];
    const v = e.montarDiretoria(cargos.slice(0, 1), vencido, "2026-01-10");
    expect(v.linhas[0]).toMatchObject({ vago: true, vagoDesde: "2026-01-01", quemSaiu: "Abel" });
  });
  test("o mandato que ainda não começou (o do ano seguinte) não ocupa o cargo hoje", () => {
    const futuro = [{ cargoId: 1, posicao: 1, membroId: 10, nome: "Abel Nogueira", inicio: "2027-01-01", fim: "2027-12-31", encerradoEm: null, motivo: null }];
    expect(e.montarDiretoria(cargos.slice(0, 1), futuro, hoje).linhas[0].vago).toBe(true);
  });
  test("o cargo que nunca teve ninguém: vago, sem data e sem nome", () => {
    const v = e.montarDiretoria(cargos.slice(0, 1), [], hoje);
    expect(v.linhas[0]).toMatchObject({ vago: true, vagoDesde: null, quemSaiu: null });
  });
  test("o cargo que não é cobrado não conta como vago", () => {
    const v = e.montarDiretoria([{ cargoId: 9, nome: "Outro", posicoes: 1, ordem: 1, cobrado: false }], [], hoje);
    expect(v.vagos).toBe(0);
  });
});

describe("a situação de cada congregação (a lista da área)", () => {
  const hoje = "2026-12-02";
  test("sem dirigente vem primeiro, com a data", () => {
    expect(e.situacaoDaCongregacao({ semDirigenteDesde: "2026-11-02", vagos: ["Dirigente"], conferidoEm: "2026-10-01" }, hoje))
      .toEqual({ texto: "sem dirigente desde 02/11", tom: "verm" });
  });
  test("sem dirigente e sem data (nunca teve): só 'sem dirigente'", () => {
    expect(e.situacaoDaCongregacao({ semDirigenteDesde: null, semDirigente: true, vagos: ["Dirigente"] }, hoje)).toEqual({ texto: "sem dirigente", tom: "verm" });
  });
  test("os dados sem conferir há mais de 6 meses", () => {
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: "2026-04-01" }, hoje)).toEqual({ texto: "sem conferir há 8 meses", tom: "ouro" });
  });
  test("com 6 meses, a conferência venceu: 'conferido há 6 meses' (vem antes do cargo vago, como na Vila Nova do desenho)", () => {
    expect(e.situacaoDaCongregacao({ vagos: ["1º tesoureiro"], conferidoEm: "2026-05-14" }, hoje)).toEqual({ texto: "conferido há 6 meses", tom: "ouro" });
  });
  test("nunca conferidos", () => {
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: null }, hoje)).toEqual({ texto: "dados sem conferir", tom: "ouro" });
  });
  test("o cargo vago pelo nome (um ou os dois do mesmo cargo)", () => {
    expect(e.situacaoDaCongregacao({ vagos: ["2º secretário"], conferidoEm: "2026-10-01" }, hoje)).toEqual({ texto: "secretário vago", tom: "ouro" });
    expect(e.situacaoDaCongregacao({ vagos: ["1º tesoureiro", "2º tesoureiro"], conferidoEm: "2026-10-01" }, hoje)).toEqual({ texto: "tesoureiros vagos", tom: "ouro" });
    expect(e.situacaoDaCongregacao({ vagos: ["Vice-dirigente", "1º tesoureiro"], conferidoEm: "2026-10-01" }, hoje)).toEqual({ texto: "2 cargos vagos", tom: "ouro" });
  });
  test("o termo de posse pendente (r32, Cidade Jardim): depois dos vagos, antes do em dia", () => {
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: "2026-10-01", termosPendentes: 1 }, hoje)).toEqual({ texto: "termo pendente", tom: "ouro" });
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: "2026-10-01", termosPendentes: 3 }, hoje)).toEqual({ texto: "3 termos pendentes", tom: "ouro" });
    expect(e.situacaoDaCongregacao({ vagos: ["2º secretário"], conferidoEm: "2026-10-01", termosPendentes: 2 }, hoje)).toEqual({ texto: "secretário vago", tom: "ouro" });
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: "2026-04-01", termosPendentes: 2 }, hoje)).toEqual({ texto: "sem conferir há 8 meses", tom: "ouro" });
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: "2026-10-01", termosPendentes: 0 }, hoje)).toEqual({ texto: "em dia", tom: "verde" });
  });
  test("tudo certo: em dia", () => {
    expect(e.situacaoDaCongregacao({ vagos: [], conferidoEm: "2026-10-01" }, hoje)).toEqual({ texto: "em dia", tom: "verde" });
  });
});

describe("o nome com o título da função eclesiástica", () => {
  test("Pr., Pb., Ev. e Dc.; o resto sem título", () => {
    expect(e.nomeComTitulo("Abel Nogueira", "PASTOR")).toBe("Pr. Abel Nogueira");
    expect(e.nomeComTitulo("Ivan Castro", "PRESBITERO")).toBe("Pb. Ivan Castro");
    expect(e.nomeComTitulo("Marcos Pinto", "EVANGELISTA")).toBe("Ev. Marcos Pinto");
    expect(e.nomeComTitulo("Otávio Lima", "DIACONO")).toBe("Dc. Otávio Lima");
    expect(e.nomeComTitulo("Débora Lima", null)).toBe("Débora Lima");
    expect(e.nomeComTitulo("Rui", "MISSIONARIO")).toBe("Rui");
  });
  test("na diretoria, quem está ganha o título; quem saiu, só o primeiro nome", () => {
    const d = e.montarDiretoria([{ cargoId: 1, nome: "Dirigente", posicoes: 1, ordem: 1, cobrado: true }],
      [{ cargoId: 1, posicao: 1, membroId: 1, nome: "Abel Nogueira", cargoMinisterial: "PASTOR", inicio: "2026-01-01", fim: "2026-12-31", encerradoEm: null }], "2026-12-02");
    expect(d.linhas[0].nome).toBe("Pr. Abel Nogueira");
  });
});

describe("meses entre duas datas e a data curta", () => {
  test("conta os meses cheios", () => {
    expect(e.mesesEntre("2026-04-01", "2026-12-02")).toBe(8);
    expect(e.mesesEntre("2026-06-03", "2026-12-02")).toBe(5);
  });
  test("dd/mm", () => {
    expect(e.dataCurta("2026-11-02")).toBe("02/11");
  });
});
