// O rateio dos 60% da Geral (FASE 10, Financeiro, parte 8, issue #125): os textos da TELA (front/src/financeiro/rateio.ts), como o desenho
// aprovado escreve (rodada 21, "r21-rateio", opção 1: as duas páginas, a congregação e a área). O arquivo .ts é carregado direto (o Node tira os
// tipos, como em finDepartamentosTela.test.js), com os textos comuns de lancamentos.ts e saldos.ts e a ida ao servidor simulada. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "diaComSemana", "nomeDoMes", "NomeDoMes"];
const NOMES = ["periodosDoRateio", "subDaPaginaUm", "quandoConferido", "subDoCandidatoCelular", "marcadosTexto", "marcadosCelular", "botaoRatear", "vaiDividir",
  "textoDosParametros", "blocosDaDivisao", "subDaPaginaDois", "quantosRepasses", "tituloDaDivisao", "subDoTituloDaCongregacao", "avisoDoRateio", "QUARENTA",
  "colunasDaCongregacao", "celulasDaCongregacao", "linhaCelularDaCongregacao", "mesesVizinhos", "botaoEstornar", "voltaDoEstorno", "vazioDaCongregacao", "lerRateio"];
const chamadas = [];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = (url) => { chamadas.push(url); return Promise.resolve({ ok: false, status: 0, mensagem: "sem servidor no teste" }); };
  const qs = (o) => { const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== null); return p.length ? `?${p.map(([k, v]) => `${k}=${v}`).join("&")}` : ""; };
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const sald = vm.runInNewContext(`${semTipos("saldos.ts")}\n;({ dm })`, { pedir, qs, ...lanc });
  const js = semTipos("rateio.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc, ...sald });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));
const c = (reais) => Math.round(reais * 100);
const P = { presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 };
// o total do desenho (página 2): os 60% R$ 17.454,00
const TOTAL = { parteGeral: c(17454), presidente: c(4712.58), dizimoPastor: c(523.62), tesouro: c(10472.4), fundo: c(1745.4), convencao: c(2269.02) };

describe("a página 1: escolher o que vai ratear", () => {
  test("o período (hoje, a semana desde o domingo, o mês até hoje e outro), no notebook e no celular", () => {
    expect(json(T.periodosDoRateio("2026-11-20", false))).toEqual([
      { chave: "hoje", rotulo: "Hoje, 20/11", de: "2026-11-20", ate: "2026-11-20" },
      { chave: "semana", rotulo: "Esta semana", de: "2026-11-15", ate: "2026-11-20" },
      { chave: "mes", rotulo: "Novembro até hoje", de: "2026-11-01", ate: "2026-11-20" },
      { chave: "outro", rotulo: "Outro período", de: null, ate: null }]);
    expect(json(T.periodosDoRateio("2026-11-20", true)).map((x) => x.rotulo)).toEqual(["Hoje", "Semana", "Mês", "Outro"]);
    // o domingo é o começo da semana dele mesmo; a semana que começou no mês anterior
    expect(T.periodosDoRateio("2026-11-15", false)[1].de).toBe("2026-11-15");
    expect(T.periodosDoRateio("2027-01-02", false)[1].de).toBe("2026-12-27");
  });
  test("o subtítulo e o quando de cada repasse conferido", () => {
    expect(T.subDaPaginaUm("2026-11-20", "16h30")).toBe("sexta, 20/11/2026, às 16h30 · escolha o que vai ratear");
    expect(T.quandoConferido("2026-11-20T09:10")).toBe("sex 20/11, 09h10");
    expect(T.subDoCandidatoCelular({ periodo: "16 a 19/11", conferidoEm: "2026-11-20T09:10" })).toBe("16 a 19/11 · às 09h10");
  });
  test("os marcados, o botão e o cartão do que vai dividir", () => {
    expect(T.marcadosTexto(8, 8)).toBe("8 de 8 marcados");
    expect(T.marcadosTexto(1, 3)).toBe("1 de 3 marcado");
    expect(T.marcadosCelular(8)).toBe("8 marcados · os 60%");
    expect(T.marcadosCelular(1)).toBe("1 marcado · os 60%");
    expect(T.botaoRatear(8)).toBe("Ratear os 8 repasses");
    expect(T.botaoRatear(1)).toBe("Ratear o repasse");
    expect(T.botaoRatear(0)).toBe("Marque o que vai ratear");
    expect(T.vaiDividir(c(17454))).toBe("Vai dividir R$ 17.454,00");
    expect(T.textoDosParametros(P)).toBe("Presidente 30% · Tesouro Geral 60% · Convenção 10%. O dízimo do pastor sai dos 30% do Presidente e vai para a Convenção.");
  });
});

describe("a divisão dos 60% (as páginas 2, a congregação e a área)", () => {
  test("os 3 blocos do desenho no notebook: o rótulo com o %, o valor e a linha de baixo", () => {
    expect(json(T.blocosDaDivisao(TOTAL, P, false))).toEqual([
      { chave: "presidente", rotulo: "Presidente · 30%", valor: c(4712.58), sub: "R$ 5.236,20 − dízimo do pastor R$ 523,62" },
      { chave: "tesouro", rotulo: "Tesouro Geral · 60%", valor: c(10472.4), sub: "Sede administrativa" },
      { chave: "convencao", rotulo: "Convenção · 10%", valor: c(2269.02), sub: "R$ 1.745,40 + dízimo do pastor R$ 523,62" }]);
  });
  test("no celular: o rótulo curto e a linha de baixo do desenho", () => {
    expect(json(T.blocosDaDivisao(TOTAL, P, true)).map((x) => [x.rotulo, x.sub])).toEqual([
      ["Presidente", "30%, menos o dízimo do pastor"], ["Tesouro Geral", "60%"], ["Convenção", "10% + dízimo do pastor"]]);
  });
  test("o título da divisão em cada nível", () => {
    expect(T.tituloDaDivisao({ nivel: "geral" })).toBe("Os 60% da Geral");
    expect(T.tituloDaDivisao({ nivel: "local", nome: "Vila Nova", mes: "2026-11-01" })).toBe("Os 60% de Vila Nova em novembro");
    // a área vê o rateio de HOJE, como o desenho (a resposta dele de 11/12/2026: "igual ao desenho", sem o mês a mês com as setas)
    expect(T.tituloDaDivisao({ nivel: "area", nome: "Área 2", mes: "2026-11-01" })).toBe("Os 60% da Área 2 hoje");
    expect(T.tituloDaDivisao({ nivel: "area", nome: "Vila Nova", mes: "2026-11-01" })).toBe("Os 60% de Vila Nova hoje");
    expect(T.tituloDaDivisao({ nivel: "area", nome: null })).toBe("Os 60% das congregações hoje");
  });
  test("a lista vazia: a congregação no mês, a área hoje", () => {
    expect(T.vazioDaCongregacao("local", "2026-11-01")).toBe("Nenhum rateio dos 60% em novembro.");
    expect(T.vazioDaCongregacao("area", "2026-11-01")).toBe("Nenhum rateio dos 60% hoje.");
  });
});

describe("a página 2: o rateio feito", () => {
  const R = { rateio: { numero: "R-2026-0412", dia: "2026-11-20", feitoEm: "2026-11-20T16:32" }, ativas: 8, linhas: Array.from({ length: 8 }, () => ({ estornado: false })) };
  test("o subtítulo no notebook e no celular", () => {
    expect(T.subDaPaginaDois(R, false)).toBe("nº R-2026-0412 · sexta, 20/11/2026, às 16h32 · os 8 repasses");
    expect(T.subDaPaginaDois(R, true)).toBe("nº R-2026-0412 · 20/11, 16h32 · 8 repasses");
    const comEstorno = { ...R, ativas: 7, linhas: [...R.linhas.slice(1), { estornado: true }] };
    expect(T.subDaPaginaDois(comEstorno, false)).toBe("nº R-2026-0412 · sexta, 20/11/2026, às 16h32 · os 7 repasses · 1 estornado");
    expect(T.subDaPaginaDois({ ...R, ativas: 1, linhas: [{ estornado: false }, { estornado: true }, { estornado: true }] }, true))
      .toBe("nº R-2026-0412 · 20/11, 16h32 · 1 repasse · 2 estornados");
  });
  test("o total da tabela", () => {
    expect(T.quantosRepasses(8)).toBe("8 repasses");
    expect(T.quantosRepasses(1)).toBe("1 repasse");
  });
  test("o estorno: o botão e o que acontece", () => {
    expect(T.botaoEstornar(0)).toBe("Marque o que vai estornar");
    expect(T.botaoEstornar(1)).toBe("Estornar 1 linha com o motivo");
    expect(T.botaoEstornar(3)).toBe("Estornar as 3 linhas com o motivo");
    expect(T.voltaDoEstorno(1)).toBe("O repasse sai deste rateio e volta para a lista do que ratear.");
    expect(T.voltaDoEstorno(2)).toBe("Os 2 repasses saem deste rateio e voltam para a lista do que ratear.");
  });
  test("a ida ao servidor da página 2", () => {
    chamadas.length = 0;
    void T.lerRateio(12);
    expect(chamadas).toEqual(["/financeiro/rateio/ver?id=12"]);
  });
});

describe("a congregação e a área", () => {
  test("o subtítulo e o aviso de cada uma", () => {
    expect(T.subDoTituloDaCongregacao({ nivel: "local", nome: "Vila Nova" })).toBe("Vila Nova · para onde foram os seus 60%");
    expect(T.subDoTituloDaCongregacao({ nivel: "area", nome: "Área 2" })).toBe("Área 2 · para onde foram os 60% das congregações");
    expect(json(T.avisoDoRateio({ nivel: "local", nome: "Vila Nova" }))).toEqual({ forte: "O rateio é da Tesouraria Geral",
      resto: " e divide só os 60% que chegaram à Geral. Aqui você vê para onde foram os 60% de Vila Nova." });
    expect(json(T.avisoDoRateio({ nivel: "area", nome: "Área 2" }))).toEqual({ forte: "O rateio é da Tesouraria Geral",
      resto: " e divide só os 60% que chegam à Geral. A área vê os 60% das suas congregações e para onde foram." });
  });
  test("os 40% da congregação, em cada lugar", () => {
    expect(T.QUARENTA.pagina1).toBe("Só os 60% da Geral entram aqui.");
    expect(T.QUARENTA.pagina2).toBe("Por isso não aparece aqui.");
    expect(T.QUARENTA.celular).toBe("Não entra no rateio.");
    expect(T.QUARENTA.local("Vila Nova")).toBe("Os 40% de Vila Nova aparecem em Repasses, não aqui.");
    expect(T.QUARENTA.localCelular).toBe("Veja em Repasses.");
    expect(T.QUARENTA.area).toBe("Os 40% de cada congregação ficam no repasse dela.");
    expect(T.QUARENTA.areaCelular).toBe("Fica no repasse.");
  });
  test("as colunas e as células da tabela", () => {
    expect(json(T.colunasDaCongregacao("local"))).toEqual(["Repasse", "Conferido", "Rateio", "Os 60% da Geral"]);
    expect(json(T.colunasDaCongregacao("area"))).toEqual(["Congregação", "Período", "Rateio", "Os 60% da Geral"]);
    const x = { congregacao: "Vila Nova", periodo: "01 a 30/11", conferido: "2026-12-02", rateio: "R-2026-0412", rateioDia: "2026-12-03" };
    expect(json(T.celulasDaCongregacao(x, "local"))).toEqual(["01 a 30/11", "conferido 02/12", "R-2026-0412 · 03/12"]);
    expect(json(T.celulasDaCongregacao(x, "area"))).toEqual(["Vila Nova", "01 a 30/11", "R-2026-0412 · 03/12"]);
    expect(json(T.linhaCelularDaCongregacao(x, "local"))).toEqual({ titulo: "01 a 30/11", sub: "rateio R-2026-0412 · 03/12" });
    expect(json(T.linhaCelularDaCongregacao(x, "area"))).toEqual({ titulo: "Vila Nova", sub: "01 a 30/11 · rateio R-2026-0412 · 03/12" });
  });
  test("o mês de antes e o de depois (as setas), entre os meses que tiveram rateio", () => {
    const meses = ["2027-03-01", "2027-02-01", "2026-12-01"];
    expect(json(T.mesesVizinhos(meses, "2027-02-01"))).toEqual({ antes: "2026-12-01", depois: "2027-03-01" });
    expect(json(T.mesesVizinhos(meses, "2027-03-01"))).toEqual({ antes: "2027-02-01", depois: null });
    expect(json(T.mesesVizinhos(meses, "2026-12-01"))).toEqual({ antes: null, depois: "2027-02-01" });
    // o mês sem rateio (o de agora, quando nada foi rateado): o mais novo antes dele
    expect(json(T.mesesVizinhos(meses, "2027-04-01"))).toEqual({ antes: "2027-03-01", depois: null });
    expect(json(T.mesesVizinhos([], "2027-04-01"))).toEqual({ antes: null, depois: null });
  });
});

describe("o rateio por repasse (ele, 10/12/2026: \"O rateio é por repasse, não do mês\")", () => {
  const tela = fs.readFileSync(path.join(PASTA, "telas", "Rateio.svelte"), "utf8");
  test("sem a caixa \"Provisório\": cada repasse com os 60% dele, como o desenho", () => {
    expect(semTipos("rateio.ts")).not.toMatch(/PROVISORIO/);
    expect(tela).not.toMatch(/provis/i);
    const tipos = fs.readFileSync(path.join(PASTA, "tipos.ts"), "utf8").match(/interface (RepasseParaRatear|LinhaDoRateio|LinhaRateioDaCongregacao)\b[^}]*\}/g);
    expect(tipos).toHaveLength(3);
    expect(tipos.join()).not.toMatch(/provisorio/);
  });
  test("as setas do mês só na congregação: a área vê o de hoje, sem o mês a mês (ele, 11/12/2026)", () => {
    expect(tela).toContain("extra={lado === \"local\" ? setas : undefined}");
    expect(tela).toContain("{vazioDaCongregacao(lado, doLocal.mes)}");
    expect(tela).not.toMatch(/Nenhum rateio dos 60% em \{/);
  });
  test("cada repasse se marca pelo nome e pelo período (os dois de Delta no mesmo mês não se confundem no leitor de tela)", () => {
    expect(tela).toContain("aria-label={`Ratear ${x.congregacao}, ${x.periodo}`}");
    expect(tela).toContain("aria-label={`Estornar ${x.congregacao}, ${x.periodo}`}");
  });
});
