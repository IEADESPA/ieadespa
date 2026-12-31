// #255 (22/12/2026): o cargo posto em dezembro para 01/01 aparece na diretoria, com quem entra e quando, sem dar o cargo antes da hora nem esconder quem está
// hoje. O relógio em 30/12, 31/12 e 01/01.
const e = require("../estrutura");
const painel = require("../estruturaPainel");
const vago = require("../estruturaVago");
const { montarDiretoriaDoAno } = require("../estruturaDiretoriaDoAno");
const { lerMandatos } = require("../estruturaDb");

const DIRIGENTE = { cargoId: 1, nome: "Dirigente", posicoes: 1, ordem: 1, cobrado: true };
const mandato = (o) => ({ mandatoId: 50, cargoId: 1, posicao: 1, escopoTipo: "CONGREGACAO", escopoId: 7, membroId: 10, nome: "Abel Teste", cargoMinisterial: "PASTOR",
  inicio: "2027-01-01", fim: "2027-12-31", encerradoEm: null, motivo: null, ...o });
const deHoje = mandato({ mandatoId: 40, membroId: 20, nome: "Bento Teste", cargoMinisterial: null, inicio: "2026-02-01", fim: "2026-12-31" });
const linha = (ms, hoje) => e.montarDiretoria([DIRIGENTE], ms, hoje).linhas[0];
const ANTES = ["2026-12-30", "2026-12-31"];

describe("a diretoria com o cargo já posto para o ano que vem", () => {
  test.each(ANTES)("em %s, o cargo sem ninguém hoje continua vago e diz quem começa e quando", (hoje) => {
    const l = linha([mandato()], hoje);
    expect(l).toMatchObject({ vago: true, proximo: { nome: "Pr. Abel Teste", inicio: "2027-01-01", texto: "Pr. Abel Teste começa em 01/01/2027" } });
    expect(l.membroId).toBeUndefined();
    expect(e.montarDiretoria([DIRIGENTE], [mandato()], hoje).vagos).toBe(1);
  });
  test.each(ANTES)("em %s, quem ocupa até 31/12 continua no cargo, com quem entra embaixo", (hoje) => {
    expect(linha([mandato(), deHoje], hoje)).toMatchObject({ vago: false, membroId: 20, nome: "Bento Teste", ate: "2026-12-31", proximo: { nome: "Pr. Abel Teste" } });
  });
  test.each(ANTES)("em %s, a mesma pessoa posta de novo: continua", (hoje) => {
    const l = linha([mandato({ membroId: 20, nome: "Bento Teste", cargoMinisterial: null }), deHoje], hoje);
    expect(l).toMatchObject({ vago: false, membroId: 20, proximo: { texto: "continua a partir de 01/01/2027" } });
  });
  test("em 01/01 quem foi posto está no cargo, e o texto sai", () => {
    const l = linha([mandato(), deHoje], "2027-01-01");
    expect(l).toMatchObject({ vago: false, membroId: 10, ate: "2027-12-31" });
    expect(l).not.toHaveProperty("proximo");
  });
  test("sem cargo posto para depois, a linha é a de sempre", () => {
    expect(linha([], "2026-12-30")).not.toHaveProperty("proximo");
    expect(linha([deHoje], "2026-12-30")).not.toHaveProperty("proximo");
  });
  test("o que foi desfeito antes de começar não aparece, nem como quem saiu", () => {
    const l = linha([mandato({ encerradoEm: "2026-12-29" })], "2026-12-30");
    expect(l).toMatchObject({ vago: true, vagoDesde: null, quemSaiu: null });
    expect(l).not.toHaveProperty("proximo");
  });
});

describe("as outras telas dizem o mesmo", () => {
  const concessoes = [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Teste"] }];
  const VICE = { cargoId: 2, nome: "Vice-dirigente", posicoes: 1, ordem: 2, cobrado: true };
  const lugares = (hoje) => {
    const mandatos = [mandato()];
    return { tipo: "CONGREGACAO", id: 7, nome: "Vila Teste", numero: 7, areaNome: null, temArea: false, cargos: [DIRIGENTE], mandatos: [],
      diretoria: { linhas: e.montarDiretoria([DIRIGENTE], mandatos, hoje).linhas.map((l) => ({ ...l, podePreencher: true })) } };
  };
  test.each(ANTES)("os cargos vagos, em %s", (hoje) => {
    const r = vago.listaDeVagos({ lugares: [lugares(hoje)], comCausa: false, hoje, alvoDe: () => ({}) });
    expect(r.linhas).toHaveLength(1);
    expect(r.linhas[0].depois).toBe("Pr. Abel Teste começa em 01/01/2027");
  });
  test("o painel, com o começo de hoje no \"Pôr\" (o de 01/01 já é de alguém)", () => {
    const hoje = "2026-12-30";
    const p = painel.montarPainel({ hoje, nivel: "local", concessoes, cargos: { CONGREGACAO: [DIRIGENTE, VICE], AREA: [], GERAL: [] }, mandatos: [mandato({ cargoId: 2 })],
      congregacoes: [{ id: 7, nome: "Vila Teste", numero: 7, areaId: null, areaNome: null, conferidoEm: "2026-12-01" }], areas: [] });
    const a = p.precisa.find((x) => x.chave === "vago:C:7:2:1");
    expect(a.depois).toBe("Pr. Abel Teste começa em 01/01/2027");
    expect(a.acao.alvo.jaPosto).toBe(true);
    const dir = p.precisa.find((x) => x.chave === "vago:C:7:1:1");
    expect(dir).not.toHaveProperty("depois");
  });
  // #325 (o ensaio de 30/12): na Geral o cargo dá o acesso sem termo. Quem já foi posto aparece no aviso, e a tela recebe quem é e quando começa
  test("o painel da Geral: o cargo já posto não é \"vago\" em vermelho, e o \"Preencher\" leva quem começa", () => {
    const TG = { cargoId: 9, nome: "Tesoureiro Geral", posicoes: 1, ordem: 1, cobrado: true }, SG = { cargoId: 8, nome: "Secretário Geral", posicoes: 1, ordem: 2, cobrado: true };
    const p = painel.montarPainel({ hoje: "2026-12-30", nivel: "geral", concessoes: [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] }],
      cargos: { CONGREGACAO: [], AREA: [], GERAL: [TG, SG] }, mandatos: [mandato({ cargoId: 9, escopoTipo: "GLOBAL", escopoId: null })], congregacoes: [], areas: [] });
    const a = p.precisa.find((x) => x.chave === "vago:G:9:1");
    expect(a).toMatchObject({ titulo: "Tesoureiro Geral: já posto", tom: "ouro", sub: "vago até lá", depois: "Pr. Abel Teste começa em 01/01/2027" });
    expect(a.acao.alvo).toMatchObject({ jaPosto: true, proximo: { texto: "Pr. Abel Teste começa em 01/01/2027", inicio: "2027-01-01" } });
    const outro = p.precisa.find((x) => x.chave === "vago:G:8:1");
    expect(outro).toMatchObject({ titulo: "Secretário Geral vago", tom: "verm" });
    expect(outro.acao.alvo).not.toHaveProperty("proximo");
  });
  test("a diretoria do ano", () => {
    const diretoria = e.montarDiretoria([DIRIGENTE], [mandato()], "2026-12-30");
    const d = montarDiretoriaDoAno({ hoje: "2026-12-30", lugar: { tipo: "CONGREGACAO", id: 7, nome: "Vila Teste", numero: 7 }, diretoria });
    expect(d.linhas[0]).toMatchObject({ estado: "VAGO", proximo: { nome: "Pr. Abel Teste" } });
    expect(d.vagos).toBe(1);
  });
});

test("a ficha lê também os mandatos do ano que vem", async () => {
  const pedidos = {};
  const rq = { input: (n, _t, v) => { pedidos[n] = v; return rq; }, query: async () => ({ recordset: [] }) };
  await lerMandatos({ request: () => rq }, "CONGREGACAO", [7], "2026-12-30");
  expect([pedidos.anoDe, pedidos.anoAte]).toEqual([2025, 2027]);
});
