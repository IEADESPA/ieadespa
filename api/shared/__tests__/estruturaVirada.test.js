// FASE 10, módulo 3 (Estrutura) — A VIRADA DO ANO DA GERAL (r33-posse "virada", aprovada em 25/11/2026): a Geral renova em lote só o executivo (os
// dirigentes e os pastores de área). Cada um vem marcado "continua em 2027"; quem a Geral desmarca "não continua · sai em 31/12", com o "Pôr o novo ›";
// "Mandar os N termos de 2027" faz o mandato do ano que vem e o termo de quem continua. As regras puras (shared/estruturaVirada.js); o banco e a rota
// no e2e-437 e no estruturaViradaRota.test.js. Só dados de mentira (os nomes do desenho).
const virada = require("../estruturaVirada");

const DIR = 1;      // o cargo Dirigente
const PASTOR = 11;  // o cargo Pastor de área
const HOJE = "2026-12-02";
let seq = 0;
const m = (escopoTipo, escopoId, cargoId, nome, extra = {}) => ({ mandatoId: ++seq, escopoTipo, escopoId, cargoId, posicao: 1, membroId: 1000 + seq, nome,
  cargoMinisterial: "PASTOR", inicio: "2026-01-01", fim: "2026-12-31", encerradoEm: null, naoContinua: false, termoAceito: false, ...extra });
const cong = (id, numero, nome, areaId, areaNome) => ({ id, numero, nome, areaId, areaNome });

// a Área 2 do desenho (as 4 primeiras) e a Área 3 com uma congregação
const AREAS = [{ id: 5, nome: "Área 2" }, { id: 6, nome: "Área 3" }];
const CONGS = [
  cong(2, 7, "Vila Nova", 5, "Área 2"), cong(3, 9, "Cidade Jardim", 5, "Área 2"), cong(4, 12, "Monte Sião", 5, "Área 2"), cong(5, 15, "Bela Vista", 5, "Área 2"),
  cong(6, 30, "Morada do Sol", 6, "Área 3")
];
function montar(mandatos, extra = {}) {
  return virada.montarVirada({ hoje: HOJE, congregacoes: CONGS, areas: AREAS, mandatos, cargos: { dirigente: DIR, pastor: PASTOR }, ...extra });
}

describe("a virada para 2027: as linhas", () => {
  test("quem está no cargo até 31/12 vem marcado: continua em 2027 (a marca se tira)", () => {
    const v = montar([m("CONGREGACAO", 2, DIR, "Abel Nogueira")]);
    expect([v.ano, v.deAno]).toEqual([2027, 2026]);
    const l = v.areas[0].linhas[0];
    expect(l).toMatchObject({ titulo: "7 · Vila Nova", sub: "Pr. Abel Nogueira · continua em 2027", estado: "A_MANDAR", marcada: true, podeMarcar: true, porONovo: null });
    expect(l.mandatoId).toBe(seq);
  });
  test("quem a Geral desmarcou: não continua · sai em 31/12, com o Pôr o novo (o Dirigente de 2027, a partir de 01/01)", () => {
    const v = montar([m("CONGREGACAO", 5, DIR, "Sérgio Alves", { cargoMinisterial: "PRESBITERO", naoContinua: true })]);
    const l = v.areas[0].linhas.find((x) => x.lugarId === 5);
    expect(l).toMatchObject({ titulo: "15 · Bela Vista", sub: "Pb. Sérgio Alves não continua · sai em 31/12", estado: "NAO_CONTINUA", marcada: false, podeMarcar: true });
    expect(l.porONovo).toEqual({ cargoId: DIR, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 5, rotulo: "Dirigente", lugarNome: "Bela Vista", vagoDesde: null, inicio: "2027-01-01" });
  });
  test("o termo de 2027 já mandado: continua, sem a marca para tirar; o aceite aparece", () => {
    const atual = m("CONGREGACAO", 2, DIR, "Abel Nogueira");
    const prox = { ...m("CONGREGACAO", 2, DIR, "Abel Nogueira"), membroId: atual.membroId, inicio: "2027-01-01", fim: "2027-12-31" };
    let l = montar([atual, prox]).areas[0].linhas[0];
    expect(l).toMatchObject({ sub: "Pr. Abel Nogueira · continua em 2027 · termo mandado", estado: "MANDADO", marcada: true, podeMarcar: false, porONovo: null });
    l = montar([atual, { ...prox, termoAceito: true }]).areas[0].linhas[0];
    expect(l.sub).toBe("Pr. Abel Nogueira · continua em 2027 · termo aceito");
  });
  test("o novo de 2027 já posto (outra pessoa): sem marca e sem o Pôr o novo", () => {
    const atual = m("CONGREGACAO", 5, DIR, "Sérgio Alves", { cargoMinisterial: "PRESBITERO", naoContinua: true });
    const novo = m("CONGREGACAO", 5, DIR, "Hélio Martins", { cargoMinisterial: "EVANGELISTA", inicio: "2027-01-01", fim: "2027-12-31" });
    const l = montar([atual, novo]).areas[0].linhas.find((x) => x.lugarId === 5);
    expect(l).toMatchObject({ sub: "Pb. Sérgio Alves sai em 31/12 · o novo: Ev. Hélio Martins", estado: "NOVO_POSTO", marcada: false, podeMarcar: false, porONovo: null });
  });
  test("sem dirigente: o Pôr o novo; com o novo já posto, a partir de 01/01", () => {
    let l = montar([]).areas[0].linhas.find((x) => x.lugarId === 4);
    expect(l).toMatchObject({ titulo: "12 · Monte Sião", sub: "sem dirigente", estado: "SEM_NINGUEM", marcada: false, podeMarcar: false, mandatoId: null });
    expect(l.porONovo).toMatchObject({ lugarId: 4, lugarNome: "Monte Sião", inicio: "2027-01-01" });
    l = montar([m("CONGREGACAO", 4, DIR, "Rui Andrade", { cargoMinisterial: "PRESBITERO", inicio: "2027-01-01", fim: "2027-12-31" })]).areas[0].linhas.find((x) => x.lugarId === 4);
    expect(l).toMatchObject({ sub: "o novo: Pb. Rui Andrade · a partir de 01/01", estado: "NOVO_POSTO", porONovo: null });
  });
  test("o mandato que não vai até 31/12, o fechado, o de outro cargo e o de 2º não contam como o dirigente que vence na virada", () => {
    const ms = [
      m("CONGREGACAO", 2, DIR, "Abel Nogueira", { fim: "2026-06-30" }),
      m("CONGREGACAO", 3, DIR, "Marcos Pinto", { encerradoEm: "2026-11-02" }),
      m("CONGREGACAO", 4, 2, "Ivan Castro"),
      m("CONGREGACAO", 5, DIR, "Sérgio Alves", { posicao: 2 })
    ];
    expect(montar(ms).areas[0].linhas.map((x) => x.estado)).toEqual(["SEM_NINGUEM", "SEM_NINGUEM", "SEM_NINGUEM", "SEM_NINGUEM"]);
  });
  test("a ordem: pelas áreas e, dentro, pelo número; a congregação sem área fica no fim, em \"Sem área\"", () => {
    const v = montar([], { congregacoes: [...CONGS, cong(9, null, "Recanto", null, null)] });
    expect(v.areas.map((a) => a.nome)).toEqual(["Área 2", "Área 3", "Sem área"]);
    expect(v.areas[0].linhas.map((x) => x.titulo)).toEqual(["7 · Vila Nova", "9 · Cidade Jardim", "12 · Monte Sião", "15 · Bela Vista"]);
    expect(v.areas[2]).toMatchObject({ id: null, linhas: [{ titulo: "Recanto" }] });
  });
});

describe("a virada para 2027: os pastores de área", () => {
  test("a linha da área, com o pastor; o Pôr o novo leva ao Pastor de área", () => {
    const v = montar([m("AREA", 5, PASTOR, "Davi Teixeira"), m("AREA", 6, PASTOR, "Natan Ribeiro", { naoContinua: true })]);
    expect(v.pastores.linhas[0]).toMatchObject({ titulo: "Área 2", sub: "Pr. Davi Teixeira · continua em 2027", estado: "A_MANDAR", lugarTipo: "AREA" });
    expect(v.pastores.linhas[1].porONovo).toEqual({ cargoId: PASTOR, posicao: 1, lugarTipo: "AREA", lugarId: 6, rotulo: "Pastor de área", lugarNome: "Área 3",
      vagoDesde: null, inicio: "2027-01-01" });
    expect(v.pastores).toMatchObject({ continuam: 1, total: 2 });
  });
});

describe("a virada para 2027: os números e o lote", () => {
  test("continuam (os mandados e os marcados), para pôr o novo (os desmarcados e os sem ninguém), os dias e o que vai no lote", () => {
    const abel = m("CONGREGACAO", 2, DIR, "Abel Nogueira");
    const ms = [
      abel, { ...m("CONGREGACAO", 2, DIR, "Abel Nogueira"), membroId: abel.membroId, inicio: "2027-01-01", fim: "2027-12-31" },   // mandado
      m("CONGREGACAO", 3, DIR, "Marcos Pinto"),                                       // a mandar
      m("CONGREGACAO", 5, DIR, "Sérgio Alves", { naoContinua: true }),               // não continua
      m("CONGREGACAO", 6, DIR, "Rogério Dias"),                                       // a mandar (Área 3); Monte Sião sem ninguém
      m("AREA", 5, PASTOR, "Davi Teixeira"), m("AREA", 6, PASTOR, "Natan Ribeiro", { naoContinua: true })
    ];
    const v = montar(ms);
    expect(v.numeros).toEqual({ dirigentes: { continuam: 3, total: 5 }, pastores: { continuam: 1, total: 2 }, paraPor: 3,
      aMandar: { total: 3, dirigentes: 2, pastores: 1 }, dias: 29 });
    expect(v.areas.map((a) => [a.nome, a.continuam, a.total])).toEqual([["Área 2", 2, 4], ["Área 3", 1, 1]]);
  });
});

describe("os pedidos (o lixo para antes do banco)", () => {
  test("Mandar: o ano é o que vem e a lista são os mandatos de agora, sem repetir", () => {
    expect(virada.validarMandar({ ano: 2027, mandatos: [5, 9] }, HOJE)).toEqual({ ano: 2027, mandatos: [5, 9] });
    for (const corpo of [undefined, null, [], "x", {}, { ano: 2026, mandatos: [5] }, { ano: 2028, mandatos: [5] }, { ano: "2027", mandatos: [5] },
      { ano: 2027 }, { ano: 2027, mandatos: [] }, { ano: 2027, mandatos: "5" }, { ano: 2027, mandatos: [5, 5] }, { ano: 2027, mandatos: [0] },
      { ano: 2027, mandatos: ["5"] }, { ano: 2027, mandatos: [2.5] }, { ano: 2027, mandatos: [-1] }, { ano: 2027, mandatos: [2147483648] },
      { ano: 2027, mandatos: Array.from({ length: 1001 }, (_, i) => i + 1) }]) {
      expect([JSON.stringify(corpo), typeof virada.validarMandar(corpo, HOJE).erro]).toEqual([JSON.stringify(corpo), "string"]);
    }
  });
  test("a marca: só continua verdadeiro ou falso", () => {
    expect(virada.validarMarca({ continua: false })).toEqual({ continua: false });
    expect(virada.validarMarca({ continua: true })).toEqual({ continua: true });
    for (const corpo of [undefined, null, [], {}, { continua: "false" }, { continua: 0 }, { continua: null }]) {
      expect(typeof virada.validarMarca(corpo).erro).toBe("string");
    }
  });
});
