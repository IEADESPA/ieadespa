// FASE 10, módulo 3 (Estrutura) — A DIRETORIA DE JANEIRO (r33-posse "janeiro", aprovada em 25/11/2026): as regras puras da tela "A diretoria de Vila Nova
// para 2027". Os dados de mentira são os do desenho (05/01/2027: o Pr. Abel renovado pela Geral, a Débora posta hoje esperando o aceite, o Marcos posto hoje
// e já aceito, os outros 3 vagos desde 01/01).
const { montarDiretoriaDoAno } = require("../estruturaDiretoriaDoAno");

const HOJE = "2027-01-05";
const LUGAR = { tipo: "CONGREGACAO", id: 7, nome: "Vila Nova", numero: 7 };
const ocupada = (cargoId, posicao, rotulo, mandatoId, membroId, nome) => ({ cargoId, posicao, rotulo, cobrado: true, vago: false, mandatoId, membroId, nome, ate: "2027-12-31" });
const vaga = (cargoId, posicao, rotulo, extra = {}) => ({ cargoId, posicao, rotulo, cobrado: true, vago: true, vagoDesde: "2027-01-01", quemSaiu: "Ivan", podePreencher: true, ...extra });
const DIRETORIA = {
  linhas: [
    ocupada(1, 1, "Dirigente", 501, 10, "Pr. Abel Nogueira"),
    vaga(2, 1, "Vice-dirigente"),
    ocupada(3, 1, "1º secretário", 503, 12, "Débora Lima"),
    vaga(3, 2, "2º secretário"),
    ocupada(4, 1, "1º tesoureiro", 505, 14, "Marcos Vieira"),
    vaga(4, 2, "2º tesoureiro")
  ],
  vagos: 3
};
const EXTRAS = new Map([
  [501, { postoEm: "2026-12-10T15:00:00Z", aceitoEm: "2026-12-18T14:00:00Z", temTermo: true, sexo: "M", renovado: true }],
  [503, { postoEm: "2027-01-05T12:40:00Z", aceitoEm: null, temTermo: true, sexo: "F", renovado: false }],
  [505, { postoEm: "2027-01-05T12:50:00Z", aceitoEm: "2027-01-05T13:02:00Z", temTermo: true, sexo: "M", renovado: false }]
]);
const montar = (extra = {}) => montarDiretoriaDoAno({ hoje: HOJE, lugar: LUGAR, diretoria: DIRETORIA, extras: EXTRAS, membroId: 10, ...extra });
const linha = (r, rotulo) => r.linhas.find((l) => l.rotulo === rotulo);

describe("a diretoria de janeiro, como no desenho", () => {
  test("o ano, o lugar, os números e a ordem da lista", () => {
    const r = montar();
    expect(r).toMatchObject({ ano: 2027, deAno: 2026, lugar: LUGAR, vagos: 3, total: 6 });
    expect(r.linhas.map((l) => l.rotulo)).toEqual(["Dirigente", "Vice-dirigente", "1º secretário", "2º secretário", "1º tesoureiro", "2º tesoureiro"]);
  });
  test("o dirigente renovado pela Geral, com o termo aceito em dezembro: valendo", () => {
    expect(linha(montar(), "Dirigente")).toMatchObject({ estado: "VALENDO", titulo: "Dirigente · Pr. Abel Nogueira", sub: "renovado pela Geral · aceito em 18/12",
      nome: "Pr. Abel Nogueira", mandatoId: 501 });
  });
  test("a secretária posta hoje, esperando o aceite dela: termo pendente", () => {
    expect(linha(montar(), "1º secretário")).toMatchObject({ estado: "TERMO", titulo: "1º secretário · Débora Lima", sub: "posta hoje · esperando o aceite dela" });
  });
  test("o tesoureiro posto hoje e que já aceitou: a hora do aceite em Brasília", () => {
    expect(linha(montar(), "1º tesoureiro")).toMatchObject({ estado: "VALENDO", titulo: "1º tesoureiro · Marcos Vieira", sub: "posto hoje · aceitou às 10h02" });
  });
  test("o vago: 'Vice-dirigente: vago', 'vago desde 01/01' (sem quem saiu), com o Preencher que o servidor marcou", () => {
    expect(linha(montar(), "Vice-dirigente")).toMatchObject({ estado: "VAGO", titulo: "Vice-dirigente: vago", sub: "vago desde 01/01", podePreencher: true,
      cargoId: 2, posicao: 1, vagoDesde: "2027-01-01" });
    const sem = montar({ diretoria: { linhas: [vaga(2, 1, "Vice-dirigente", { vagoDesde: null, podePreencher: false })], vagos: 1 } });
    expect(sem.linhas[0]).toMatchObject({ sub: "vago", podePreencher: false });
  });
  test("o aviso: 'você continua' só para quem a Geral renovou; o exemplo do tesoureiro vago", () => {
    expect(montar()).toMatchObject({ voceRenovado: true, tesoureiroVago: "2º tesoureiro" });
    expect(montar({ membroId: 12 }).voceRenovado).toBe(false);
    expect(montar({ membroId: null }).voceRenovado).toBe(false);
    const semTesoureiroVago = montar({ diretoria: { linhas: DIRETORIA.linhas.filter((l) => l.rotulo !== "2º tesoureiro"), vagos: 2 } });
    expect(semTesoureiroVago.tesoureiroVago).toBeNull();
  });
});

describe("os outros jeitos da linha", () => {
  test("o dirigente posto (não renovado) noutro dia, e o aceite noutro dia", () => {
    const extras = new Map(EXTRAS).set(501, { postoEm: "2026-12-20T15:00:00Z", aceitoEm: "2026-12-21T11:00:00Z", temTermo: true, sexo: "M", renovado: false });
    expect(linha(montar({ extras }), "Dirigente").sub).toBe("posto em 20/12 · aceito em 21/12");
  });
  test("'renovado pela Geral' é só do executivo: a secretária que estava em 2026 e foi posta de novo é 'posta'", () => {
    const extras = new Map(EXTRAS).set(503, { postoEm: "2027-01-01T12:00:00Z", aceitoEm: null, temTermo: true, sexo: "F", renovado: true });
    expect(linha(montar({ extras }), "1º secretário").sub).toBe("posta em 01/01 · esperando o aceite dela");
    expect(montar({ extras, membroId: 12 }).voceRenovado).toBe(false);
  });
  test("o pastor de área renovado (a diretoria da área)", () => {
    const r = montarDiretoriaDoAno({ hoje: HOJE, lugar: { tipo: "AREA", id: 2, nome: "Área 2", numero: null }, membroId: 30,
      diretoria: { linhas: [ocupada(9, 1, "Pastor de área", 601, 30, "Pr. Davi Teixeira"), vaga(10, 1, "Secretário da área")], vagos: 1 },
      extras: new Map([[601, { postoEm: "2026-12-10T15:00:00Z", aceitoEm: null, temTermo: true, sexo: "M", renovado: true }]]) });
    expect(r.linhas[0]).toMatchObject({ estado: "TERMO", sub: "renovado pela Geral · esperando o aceite dele" });
    expect(r).toMatchObject({ voceRenovado: true, vagos: 1, total: 2, tesoureiroVago: null });
  });
  test("o mandato sem termo (de antes do termo de posse): valendo, só com quem pôs", () => {
    const extras = new Map(EXTRAS).set(505, { postoEm: "2026-03-02T12:00:00Z", aceitoEm: null, temTermo: false, sexo: "M", renovado: false });
    expect(linha(montar({ extras }), "1º tesoureiro")).toMatchObject({ estado: "VALENDO", sub: "posto em 02/03" });
  });
  test("o dia em Brasília: posto às 23h30 do dia 5 (02h30 do dia 6 no relógio do banco) é 'hoje'", () => {
    const extras = new Map(EXTRAS).set(505, { postoEm: "2027-01-06T02:30:00Z", aceitoEm: "2027-01-06T02:45:00Z", temTermo: true, sexo: "M", renovado: false });
    expect(linha(montar({ extras }), "1º tesoureiro").sub).toBe("posto hoje · aceitou às 23h45");
  });
  test("sem a informação do mandato (o mandato sumiu entre as duas leituras): a linha fica com o nome, sem inventar", () => {
    const r = montar({ extras: new Map() });
    expect(linha(r, "Dirigente")).toMatchObject({ estado: "VALENDO", titulo: "Dirigente · Pr. Abel Nogueira", sub: "" });
    expect(r.voceRenovado).toBe(false);
  });
  test("o vago que não é cobrado não conta nos vagos (o mesmo número da ficha)", () => {
    const linhas = [...DIRETORIA.linhas, { ...vaga(8, 1, "Auxiliar"), cobrado: false }];
    expect(montar({ diretoria: { linhas, vagos: 3 } })).toMatchObject({ vagos: 3, total: 7 });
  });
});
