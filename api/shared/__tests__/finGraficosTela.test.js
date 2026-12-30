// "Monte o seu gráfico" (FASE 10, Financeiro, parte 12, issue #128): as contas e os textos da TELA (front/src/financeiro/graficos.ts), como o desenho
// aprovado escreve (rodada 20, "r20-relatorios", opção 3: a aba "Meus gráficos" da Visão geral). O servidor manda os valores de cada congregação,
// mês a mês; a tela soma pelo período, pelo agrupamento (mês, trimestre, ano) e por quem (a Igreja toda, a área, a congregação), e desenha. O
// arquivo .ts é carregado direto (o Node tira os tipos), com os textos comuns de lancamentos.ts e a ida ao servidor simulada. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "nomeDoMes", "NomeDoMes"];
const NOMES = ["lerGraficos", "guardarGrafico", "apagarGrafico", "ABAS_DA_VISAO", "JEITOS", "PERIODOS", "AGRUPAMENTOS", "opcoesDoPor", "subtituloDaVisao", "mesDoBotao",
  "mesesParaEscolher", "montagemInicial", "marcarNumero", "podeMarcar", "trocarPor", "mesmaMontagem", "baldesDoGrafico", "montarGrafico", "escalaDoGrafico",
  "desenhoDoGrafico", "tabelaDoGrafico", "nomeSugerido", "CORES", "VAZIO_DO_GRAFICO"];
const chamadas = [];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = (url, opcoes) => { chamadas.push(opcoes ? [url, JSON.parse(JSON.stringify(opcoes))] : url); return Promise.resolve({ ok: false, status: 0, mensagem: "sem servidor" }); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const porNumero = vm.runInNewContext(`${semTipos("../comum/ordem.ts")}\n;porNumero`);
  const js = semTipos("graficos.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, porNumero, ...lanc });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));

// os 13 meses até outubro de 2026 e 3 congregações de mentira em 2 áreas
const MESES = ["2025-10-01", "2025-11-01", "2025-12-01", "2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01", "2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01",
  "2026-09-01", "2026-10-01"];
const CONGS = [{ id: 1, nome: "Vila Nova", area: "Área 2" }, { id: 2, nome: "Bela Vista", area: "Área 2" }, { id: 3, nome: "Jardim", area: "Área 5" }];
const NUMEROS_GERAL = [["tesouro", "Tesouro Geral"], ["presidente", "Presidente"], ["convencao", "Convenção"], ["retido", "Retido nas congregações"], ["arrecadado", "Arrecadado"],
  ["chegou", "Chegou à Geral"]].map(([chave, rotulo]) => ({ chave, rotulo }));
const NUMEROS_LOCAL = [["arrecadado", "Arrecadado"], ["chegou", "Entregue à Geral"], ["retido", "Retido na congregação"], ["despesas", "Despesas congregacionais"],
  ["dizimos", "Dízimos"], ["ofertas", "Ofertas"]].map(([chave, rotulo]) => ({ chave, rotulo }));
const linha = (congregacaoId, mes, v) => ({ congregacaoId, mes, arrecadado: v, dizimos: v - 1000, ofertas: 1000, chegou: v - 2000, retido: 2000, despesas: 500,
  tesouro: Math.round(v * 0.3), presidente: Math.round(v * 0.15), convencao: Math.round(v * 0.06) });
const RESP = {
  nivel: "geral", rotulo: "Igreja toda", ate: "2026-10-01", meses: MESES, numeros: NUMEROS_GERAL, padrao: ["tesouro", "presidente", "convencao"], por: ["total", "area", "congregacao"],
  congregacoes: CONGS,
  linhas: [linha(1, "2026-10-01", 1000000), linha(2, "2026-10-01", 500000), linha(3, "2026-10-01", 200000), linha(1, "2026-09-01", 900000), linha(3, "2026-05-01", 100000),
    linha(1, "2025-10-01", 700000)],
  guardados: [], maxGuardados: 8
};
const M = (x = {}) => ({ numeros: ["tesouro", "presidente", "convencao"], jeito: "barras", periodo: "6meses", por: "total", ...x });

describe("o pedido ao servidor", () => {
  test("lê os gráficos (o mês escolhido, quando há), guarda e apaga", () => {
    chamadas.length = 0;
    void T.lerGraficos(null);
    void T.lerGraficos("2026-10");
    void T.guardarGrafico("Os 60% da Geral", M());
    void T.apagarGrafico(7);
    expect(chamadas).toEqual(["/financeiro/graficos", "/financeiro/graficos?ate=2026-10",
      ["/financeiro/graficos/guardar", { metodo: "POST", corpo: { nome: "Os 60% da Geral", montagem: M() } }], ["/financeiro/graficos/apagar", { metodo: "POST", corpo: { id: 7 } }]]);
  });
});

describe("o alto da tela e o quadro de montar (os textos do desenho)", () => {
  test("as abas da Visão geral: \"Meus gráficos\" é a terceira", () => {
    expect(json(T.ABAS_DA_VISAO).map((a) => a.rotulo)).toEqual(["Para onde vai o dinheiro", "Tendências", "Meus gráficos"]);
  });
  test("o jeito, o período e o agrupamento do alto", () => {
    expect(json(T.JEITOS).map((x) => x.rotulo)).toEqual(["Barras", "Linhas", "Faixas"]);
    expect(json(T.PERIODOS).map((x) => [x.chave, x.rotulo])).toEqual([["mes", "Mês"], ["6meses", "6 meses"], ["ano", "Ano"]]);
    expect(json(T.AGRUPAMENTOS).map((x) => x.rotulo)).toEqual(["Mês", "Trimestre", "Ano"]);
  });
  test("o \"4. Por\": a Geral, Igreja toda, Área, Congregação; a área, o nome dela e Congregação; a congregação não tem", () => {
    expect(json(T.opcoesDoPor("geral", "Igreja toda", ["total", "area", "congregacao"])).map((x) => x.rotulo)).toEqual(["Igreja toda", "Área", "Congregação"]);
    expect(json(T.opcoesDoPor("area", "Área 2", ["total", "congregacao"]))).toEqual([{ chave: "total", rotulo: "Área 2" }, { chave: "congregacao", rotulo: "Congregação" }]);
    expect(json(T.opcoesDoPor("local", "Vila Nova", ["total"]))).toEqual([]);
  });
  test("o subtítulo e o mês do botão", () => {
    expect(T.subtituloDaVisao("Igreja toda", "2026-10-01")).toBe("Igreja toda · os últimos 13 meses, até outubro de 2026 · você escolhe os números");
    expect(T.mesDoBotao("2026-10-01", false)).toBe("Outubro de 2026");
    expect(T.mesDoBotao("2026-10-01", true)).toBe("Outubro");
  });
  test("os meses para escolher: do de hoje para trás, 24 meses", () => {
    const l = json(T.mesesParaEscolher("2026-12-01"));
    expect(l).toHaveLength(24);
    expect(l[0]).toEqual({ valor: "2026-12", rotulo: "Dezembro de 2026" });
    expect(l[23]).toEqual({ valor: "2025-01", rotulo: "Janeiro de 2025" });
  });
});

describe("marcar os números", () => {
  test("a montagem de saída: os marcados do desenho, barras, 6 meses, a Igreja toda", () => {
    expect(json(T.montagemInicial(RESP))).toEqual(M());
  });
  test("na Igreja toda: marca e desmarca, até 4; o último não sai", () => {
    let m = T.marcarNumero(M(), "retido");
    expect(json(m.numeros)).toEqual(["tesouro", "presidente", "convencao", "retido"]);
    expect(T.podeMarcar(m, "arrecadado")).toBe(false);
    expect(json(T.marcarNumero(m, "arrecadado").numeros)).toEqual(json(m.numeros));
    m = T.marcarNumero(m, "presidente");
    expect(json(m.numeros)).toEqual(["tesouro", "convencao", "retido"]);
    expect(T.podeMarcar(m, "arrecadado")).toBe(true);
    const um = M({ numeros: ["tesouro"] });
    expect(json(T.marcarNumero(um, "tesouro").numeros)).toEqual(["tesouro"]);
  });
  test("por área ou congregação: um número de cada vez (marcar troca)", () => {
    const m = T.trocarPor(M(), "area");
    expect(json(m)).toEqual(M({ numeros: ["tesouro"], por: "area" }));
    expect(json(T.marcarNumero(m, "retido").numeros)).toEqual(["retido"]);
    expect(T.podeMarcar(m, "retido")).toBe(true);
    expect(json(T.trocarPor(m, "total").numeros)).toEqual(["tesouro"]);
  });
  test("a mesma montagem (o gráfico guardado que está na tela)", () => {
    expect(T.mesmaMontagem(M(), M())).toBe(true);
    expect(T.mesmaMontagem(M(), M({ jeito: "linhas" }))).toBe(false);
    expect(T.mesmaMontagem(M(), M({ numeros: ["presidente", "tesouro", "convencao"] }))).toBe(false);
  });
});

describe("os baldes (o período e o agrupamento)", () => {
  test("6 meses por mês: \"mai\" a \"out/26\" (o ano no último)", () => {
    const b = json(T.baldesDoGrafico(MESES, "6meses", "mes"));
    expect(b.map((x) => x.curto)).toEqual(["mai", "jun", "jul", "ago", "set", "out/26"]);
    expect(b[0]).toEqual({ chave: "2026-05-01", curto: "mai", longo: "maio de 2026", meses: ["2026-05-01"] });
  });
  test("o ano (13 meses): \"out/25\", \"nov\", \"dez\", \"jan/26\" ... \"out/26\"; o mês: só \"out/26\"", () => {
    expect(json(T.baldesDoGrafico(MESES, "ano", "mes")).map((x) => x.curto)).toEqual(["out/25", "nov", "dez", "jan/26", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out/26"]);
    expect(json(T.baldesDoGrafico(MESES, "mes", "mes")).map((x) => x.curto)).toEqual(["out/26"]);
  });
  test("por trimestre: os trimestres do calendário, o pedaço com os meses dele", () => {
    const b = json(T.baldesDoGrafico(MESES, "6meses", "trimestre"));
    expect(b.map((x) => x.curto)).toEqual(["2º tri", "3º tri", "4º tri/26"]);
    expect(b.map((x) => x.longo)).toEqual(["2º trimestre de 2026 (maio e junho)", "3º trimestre de 2026", "4º trimestre de 2026 (só outubro)"]);
    expect(b[1].meses).toEqual(["2026-07-01", "2026-08-01", "2026-09-01"]);
    expect(json(T.baldesDoGrafico(MESES, "ano", "trimestre")).map((x) => x.curto)).toEqual(["4º tri/25", "1º tri/26", "2º tri", "3º tri", "4º tri/26"]);
  });
  test("por ano: os anos do calendário", () => {
    const b = json(T.baldesDoGrafico(MESES, "ano", "ano"));
    expect(b.map((x) => [x.curto, x.longo])).toEqual([["2025", "2025 (outubro a dezembro)"], ["2026", "2026 (janeiro a outubro)"]]);
  });
});

describe("o gráfico montado", () => {
  test("a Igreja toda, 6 meses, por mês: uma série por número, somando as congregações; o título e o intervalo", () => {
    const g = json(T.montarGrafico(RESP, M(), "mes", null));
    expect(g.titulo).toBe("Tesouro Geral × Presidente × Convenção");
    expect(g.intervalo).toBe("maio a outubro de 2026 · em reais");
    expect(g.series.map((s) => s.nome)).toEqual(["Tesouro Geral", "Presidente", "Convenção"]);
    expect(g.series[0].valores).toEqual([30000, 0, 0, 0, 270000, 510000]);
    expect(g.series[0].ultimo).toBe(510000);
    expect(g.vazio).toBe(false);
  });
  test("o ano atravessa o ano: \"outubro de 2025 a outubro de 2026\"; o de 13 meses atrás entra", () => {
    const g = json(T.montarGrafico(RESP, M({ periodo: "ano", numeros: ["arrecadado"] }), "mes", null));
    expect(g.intervalo).toBe("outubro de 2025 a outubro de 2026 · em reais");
    expect(g.series[0].valores[0]).toBe(700000);
    expect(json(T.montarGrafico(RESP, M({ periodo: "mes" }), "mes", null)).intervalo).toBe("outubro de 2026 · em reais");
  });
  test("por trimestre: o trimestre soma os meses dele", () => {
    const g = json(T.montarGrafico(RESP, M({ numeros: ["arrecadado"] }), "trimestre", null));
    expect(g.series[0].valores).toEqual([100000, 900000, 1700000]);
  });
  test("por área: um número, uma série por área (a maior primeiro)", () => {
    const g = json(T.montarGrafico(RESP, M({ numeros: ["arrecadado"], por: "area" }), "mes", null));
    expect(g.titulo).toBe("Arrecadado por área");
    expect(g.series.map((s) => [s.nome, s.ultimo])).toEqual([["Área 2", 1500000], ["Área 5", 200000]]);
  });
  test("por congregação, com mais de 4: as 3 maiores e \"As outras\"", () => {
    const congs = [...CONGS, { id: 4, nome: "Cidade Nova", area: "Área 5" }, { id: 5, nome: "Marambaia", area: null }];
    const r = { ...RESP, congregacoes: congs, linhas: [...RESP.linhas, linha(4, "2026-10-01", 50000), linha(5, "2026-10-01", 40000)] };
    const g = json(T.montarGrafico(r, M({ numeros: ["arrecadado"], por: "congregacao" }), "mes", null));
    expect(g.titulo).toBe("Arrecadado por congregação");
    expect(g.series.map((s) => [s.nome, s.ultimo])).toEqual([["Vila Nova", 1000000], ["Bela Vista", 500000], ["Jardim", 200000], ["As outras", 90000]]);
    const ga = json(T.montarGrafico(r, M({ numeros: ["arrecadado"], por: "area" }), "mes", null));
    expect(ga.series.map((s) => s.nome)).toEqual(["Área 2", "Área 5", "Sem área"]);
  });
  test("a congregação escolhida no seletor da área: só as linhas dela", () => {
    const g = json(T.montarGrafico(RESP, M({ numeros: ["arrecadado"] }), "mes", 2));
    expect(g.series[0].valores).toEqual([0, 0, 0, 0, 0, 500000]);
  });
  test("os rótulos de cada nível (a congregação: \"Entregue à Geral\")", () => {
    const r = { ...RESP, nivel: "local", rotulo: "Vila Nova", numeros: NUMEROS_LOCAL, padrao: ["arrecadado", "chegou", "despesas"], por: ["total"] };
    expect(json(T.montarGrafico(r, M({ numeros: ["arrecadado", "chegou", "despesas"] }), "mes", null)).titulo).toBe("Arrecadado × Entregue à Geral × Despesas congregacionais");
  });
  test("sem nenhum valor no período: vazio", () => {
    const r = { ...RESP, linhas: [] };
    const g = json(T.montarGrafico(r, M(), "mes", null));
    expect(g.vazio).toBe(true);
    expect(T.VAZIO_DO_GRAFICO).toMatch(/repasses aceitos/);
  });
});

describe("a escala, o desenho e a tabela", () => {
  test("as 4 marcas: 25%, 50%, 75% e o maior valor, em mil (o desenho: 279 mil, 209 mil, 139 mil, 70 mil)", () => {
    expect(json(T.escalaDoGrafico(27856800).marcas.map((m) => m.rotulo))).toEqual(["70 mil", "139 mil", "209 mil", "279 mil"]);
    expect(json(T.escalaDoGrafico(250000).marcas.map((m) => m.rotulo))).toEqual(["625", "1.250", "1.875", "2.500"]);
    expect(json(T.escalaDoGrafico(0).marcas)).toEqual([]);
  });
  test("as barras: uma por número em cada mês, com a ponta redonda; o rótulo do mês embaixo", () => {
    const g = T.montarGrafico(RESP, M(), "mes", null);
    const d = json(T.desenhoDoGrafico(g, "barras", { largura: 580, altura: 300, celular: false }));
    expect(d.grade).toHaveLength(4);
    expect(d.eixoX.map((x) => x.rotulo)).toEqual(["mai", "jun", "jul", "ago", "set", "out/26"]);
    expect(d.barras.filter((b) => b.serie === 0)).toHaveLength(3);
    expect(d.barras.every((b) => /^M[\d.]+ 276V[\d.]+q0 -[\d.]+ [\d.]+ -[\d.]+h[\d.]+q[\d.]+ 0 [\d.]+ [\d.]+V276Z$/.test(b.d))).toBe(true);
    expect(d.linhas).toEqual([]);
  });
  test("as linhas e as faixas: uma linha por número; a faixa fecha na base", () => {
    const g = T.montarGrafico(RESP, M(), "mes", null);
    const l = json(T.desenhoDoGrafico(g, "linhas", { largura: 580, altura: 300, celular: false }));
    expect(l.linhas).toHaveLength(3);
    expect(l.linhas[0].pontos.split(" ")).toHaveLength(6);
    expect(l.faixas).toEqual([]);
    const f = json(T.desenhoDoGrafico(g, "faixas", { largura: 580, altura: 300, celular: false }));
    expect(f.faixas).toHaveLength(3);
    expect(f.faixas[0].d.endsWith("Z")).toBe(true);
  });
  test("no celular, com 13 meses, um rótulo sim, um não (o último sempre)", () => {
    const g = T.montarGrafico(RESP, M({ periodo: "ano" }), "mes", null);
    const d = json(T.desenhoDoGrafico(g, "barras", { largura: 320, altura: 190, celular: true }));
    expect(d.eixoX.map((x) => x.rotulo)).toEqual(["out/25", "dez", "fev", "abr", "jun", "ago", "out/26"]);
  });
  test("a tabela: o mês e um valor por série", () => {
    const g = T.montarGrafico(RESP, M({ numeros: ["arrecadado", "chegou"] }), "mes", null);
    const t = json(T.tabelaDoGrafico(g, "mes"));
    expect(t.cabecalho).toEqual(["Mês", "Arrecadado", "Chegou à Geral"]);
    expect(t.linhas[5]).toEqual(["outubro de 2026", "R$ 17.000,00", "R$ 16.940,00"]);
  });
  test("o nome sugerido para guardar: o título, até 40 letras", () => {
    expect(T.nomeSugerido("Os 60% da Geral")).toBe("Os 60% da Geral");
    const n = T.nomeSugerido("Arrecadado × Entregue à Geral × Despesas congregacionais");
    expect(n.length).toBeLessThanOrEqual(40);
    expect(n.endsWith("…")).toBe(true);
  });
  test("as 4 cores do desenho, no claro e no escuro", () => {
    expect(json(T.CORES)).toEqual({ claro: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100"], escuro: ["#3987e5", "#d95926", "#199e70", "#c98500"] });
  });
});
