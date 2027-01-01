// O painel, o consolidado e o mês a mês dos departamentos na TELA (#194; front/src/departamentos/painel.ts e resultados.ts): os textos do desenho aprovado
// (r39) e o que ele pediu ao aprovar: o mês × o mês passado no centro, se cresceu ou caiu, a chamada à ação e o gráfico que cada um monta. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const C = require("../depConsolidado");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "departamentos");
const ler = (arquivo) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arquivo), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const emReais = (c) => `R$ ${Math.trunc(c / 100).toLocaleString("pt-BR")},${String(c % 100).padStart(2, "0")}`;
const MESES = ["janeiro", "fevereiro", "março", "abril"];
const mesLongo = (m) => MESES[Number(m.slice(5)) - 1], mesCurto = (m) => mesLongo(m).slice(0, 3);
const contexto = { emReais, mesLongo, mesCurto, Intl, Date };
const nomes = (arquivo) => [...fs.readFileSync(path.join(PASTA, arquivo), "utf8").matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]);
const R = vm.runInNewContext(`${ler("relatorio.ts")}\n;({ ${nomes("relatorio.ts").join(", ")} })`, contexto);
// cada arquivo no seu escopo, como no módulo de verdade
const abrir = (arquivo, mais) => vm.runInNewContext(`(() => { ${ler(arquivo)}\n;return { ${nomes(arquivo).join(", ")} }; })()`, { ...contexto, ...mais });
const P = abrir("painel.ts", R), T = abrir("resultados.ts", { ...R, ...P });
const json = (x) => JSON.parse(JSON.stringify(x));

describe("o painel do mês", () => {
  test("o prazo como se fala", () => {
    expect([P.Prazo("2027-03-09", "2027-03-10"), P.Prazo("2027-03-10", "2027-03-10"), P.Prazo("2027-03-05", "2027-03-10")]).toEqual(["Amanhã, 10/03", "Hoje, 10/03", "Quarta, 10/03"]);
    expect([9, 10, 5, 12].map((d) => P.quantoFalta(`2027-03-${String(d).padStart(2, "0")}`, "2027-03-10"))).toEqual(["falta 1 dia", "é o último dia", "faltam 5 dias", "já passou"]);
  });
  test("o que falta num rascunho, na ordem de preencher", () => {
    const r = (x) => P.faltaNoRascunho({ rascunho: { domingos: null, semAcoes: false, semFoto: false, ...x } });
    expect([r({ domingos: [3, 4], semFoto: true }), r({ semAcoes: true, semFoto: true }), r({ semFoto: true }), r({}), P.faltaNoRascunho({ rascunho: null })])
      .toEqual(["3 de 4 domingos", "faltam as ações", "falta o comprovante", "falta enviar", ""]);
  });
  test("a marca, quem reúne e os nomes na nota", () => {
    expect([P.marca("UMADESPA"), P.marca("Ação da Fé"), P.marca("Nova"), P.gente("UMADESPA"), P.gente("Nova")]).toEqual(["UMA", "AF", "NOV", "Jovens", "Pessoas"]);
    expect([P.quais(["UMADESPA", "EBD"]), P.quais(["a", "b", "c", "d"])]).toEqual(["UMADESPA e EBD", ""]);
  });
  test("o prazo de agora: o de quem está com a vez; passado o último, os prazos acabaram", () => {
    const limites = { local: "2027-03-10", area: "2027-03-15", geral: "2027-03-20", secretaria: "2027-03-25" }, p = (hoje, vezDe) => json(P.prazoDeAgora({ hoje, vezDe, limites }));
    expect(p("2027-03-09", "LOCAL")).toEqual({ limite: "2027-03-10", rotulo: "O prazo do local", valor: "Quarta, 10/03", nota: "falta 1 dia", frase: "o prazo é amanhã" });
    expect(p("2027-03-11", "AREA")).toEqual({ limite: "2027-03-15", rotulo: "O prazo da área", valor: "Segunda, 15/03", nota: "faltam 4 dias", frase: "o prazo da área é segunda, 15/03" });
    expect(p("2027-04-02", "SECRETARIA").frase).toBe("os prazos já passaram");
    expect(json(P.passosDoLimite({ limites, vezDe: "AREA", numeros: { de: 8, aceitos: 0 } })).slice(0, 2)).toEqual([{ rotulo: "O local preenche e envia", nota: "até 10/03", estado: "feito" }, { rotulo: "A área confere e pode corrigir", nota: "até 15/03", estado: "agora" }]);
  });
  test("o caminho do mês: quem mexe agora; o mês fechado", () => {
    const limites = { local: "2027-03-10", area: "2027-03-15", geral: "2027-03-20", secretaria: "2027-03-25" }, numeros = { de: 8, aceitos: 0 };
    const est = (p) => P.passosDoMes({ limites, vezDe: "LOCAL", numeros, ...p }).map((x) => x.estado).join(" ");
    expect(est({})).toBe("agora depois depois depois depois");
    expect(est({ vezDe: "GERAL" })).toBe("feito feito agora depois depois");
    expect(est({ vezDe: "SECRETARIA", numeros: { de: 8, aceitos: 8 } })).toBe("feito feito feito feito feito");
  });
});

// ---- os resultados: as somas são as do servidor (depConsolidado) ----
const linha = (d, c, x = {}) => ({ departamentoId: d, sigla: ["", "UCADESPA", "UMADESPA", "SEMIADESPA"][d], congregacaoId: c, congregacao: `Congregação ${c}`, areaId: c > 2 ? 2 : 1, area: c > 2 ? "Área 2" : "Área 1", emComunhao: 0, semComunhao: 0, congregados: 0,
  casas: 0, evangelizados: 0, integracao: 0, eventosLocal: 0, eventosArea: 0, eventosGeral: 0, total: 0, geral: 0, local: 0, presentes: 0, aulas: 0, ...x });
const DEPS = [{ id: 1, sigla: "UCADESPA", tipo: "DEPARTAMENTO" }, { id: 2, sigla: "UMADESPA", tipo: "DEPARTAMENTO" }, { id: 3, sigla: "SEMIADESPA", tipo: "SECRETARIA" }];
const CAMPOS = (casas, antes) => [{ nome: "casasVisitadas", rotulo: "Casas visitadas", grupo: "ACOES", tipo: "INTEIRO", agora: casas, antes }];
function consolidado(agora, antes, { departamentos = DEPS, congregacoes = [{ id: 1, nome: "Vila Nova", areaId: 1, area: "Área 1" }], contam = [], nivel = C.nivelDaVista(congregacoes) } = {}) {
  return { mes: "2027-02", mesAnterior: "2027-01", departamentos, congregacoes, de: departamentos.length * congregacoes.length, ...C.consolidar({ agora, antes, nivel }), contam };
}
const JAN = [linha(1, 1, { congregados: 26, casas: 6, eventosLocal: 2 }), linha(2, 1, { emComunhao: 31, congregados: 7, casas: 14, eventosLocal: 4, evangelizados: 9 }), linha(3, 1, { casas: 18, integracao: 3 })];
const FEV = [linha(1, 1, { congregados: 28, casas: 6, eventosLocal: 2 }), linha(2, 1, { emComunhao: 33, congregados: 7, casas: 8, eventosLocal: 5, evangelizados: 9 }), linha(3, 1, { casas: 16, integracao: 3 })];

describe("cresceu ou caiu: o mês × o mês passado", () => {
  const c = json(T.crescimento(consolidado(FEV, JAN)));
  test("cada número com o mês de antes; em quem mais caiu", () => {
    expect(c.movimentos.map((m) => [m.rotulo, m.agora, m.antes, m.foi])).toEqual([["Pessoas", 68, 64, "subiu"], ["Cultos realizados", 7, 6, "subiu"], ["Casas visitadas", 30, 38, "caiu"], ["Evangelizados", 9, 9, "igual"], ["Integração", 3, 3, "igual"]]);
    expect(c.movimentos[2].quem).toEqual({ id: 2, nome: "UMADESPA", agora: 8, antes: 14 });
    expect(c.movimentos[0].quem).toBe(null);
  });
  test("a frase e a chamada à ação", () => {
    expect(c.titulo).toBe("Fevereiro cresceu em 2 de 5 e caiu em 1");
    expect(c.chamada).toBe("A igreja tem que estar em constante crescimento: comece pelas casas visitadas da UMADESPA, de 14 para 8.");
    const subiu = T.crescimento(consolidado(FEV, FEV.map((x) => ({ ...x, casas: 0 }))));
    expect([subiu.titulo, subiu.chamada]).toEqual(["Fevereiro cresceu em 1 de 5 e não caiu em nenhum", "Continue assim: a igreja tem que estar em constante crescimento."]);
    const igual = T.crescimento(consolidado(FEV, FEV));
    expect([igual.titulo, igual.chamada]).toEqual(["Fevereiro ficou igual a janeiro", "A igreja tem que estar em constante crescimento: escolham juntos um número para crescer."]);
  });
  test("sem mês de antes não há comparação; com menos relatórios aceitos, ninguém diz que caiu", () => {
    const primeiro = T.crescimento(consolidado(FEV, []));
    expect([primeiro.titulo, primeiro.movimentos.length]).toEqual(["Fevereiro ainda não tem com o que comparar", 0]);
    const parcial = json(T.crescimento(consolidado(FEV.slice(0, 1), JAN)));
    expect([parcial.titulo, parcial.faltam]).toEqual(["Fevereiro ainda tem 1 relatório aceito; janeiro teve 3", 2]);
    expect(parcial.chamada).toBe("Os números sobem quando os outros 2 forem aceitos.");
    expect(parcial.movimentos.length).toBe(0);
    expect(T.crescimento(consolidado([], JAN)).titulo).toBe("Fevereiro ainda não tem relatório aceito");
  });
});

describe("os números e as listas", () => {
  test("os do alto: com pessoas ou só com ações; a diferença sobre janeiro", () => {
    const n = json(T.numerosDoAlto(consolidado(FEV, JAN)));
    expect(n.map((x) => [x.rotulo, x.valor, x.nota])).toEqual([["Pessoas", "68", "+4 sobre janeiro"], ["Em comunhão", "33", "+2 sobre janeiro"], ["Congregados", "35", "+2 sobre janeiro"], ["Cultos realizados", "7", "+1 sobre janeiro"],
      ["Casas visitadas", "30", "−8 sobre janeiro"], ["Integração", "3", "igual a janeiro"]]);
    expect(json(T.numerosDoAlto(consolidado(FEV, []))).map((x) => x.nota)[0]).toBe("sem janeiro para comparar");
    // com relatórios ainda por aceitar, "−30 sobre janeiro" enganaria: mostra só o de janeiro
    expect(json(T.numerosDoAlto(consolidado(FEV.slice(0, 1), JAN))).map((x) => x.nota)[0]).toBe("janeiro: 64");
    const so = consolidado([FEV[2]], [JAN[2]], { departamentos: [DEPS[2]] });
    expect(json(T.numerosDoAlto(so)).map((x) => x.rotulo)).toEqual(["Cultos realizados", "Casas visitadas", "Evangelizados", "Integração", "Idas a eventos"]);
  });
  test("as linhas da vista: a congregação e o campo por departamento; a área por congregação; um departamento só, pelo lugar", () => {
    const cs = [1, 2, 3].map((i) => ({ id: i, nome: `Congregação ${i}`, areaId: i > 2 ? 2 : 1, area: i > 2 ? "Área 2" : "Área 1" })), tudo = [1, 2, 3].map((i) => linha(2, i, { emComunhao: i }));
    expect(T.linhasDaVista(consolidado(FEV, JAN)).por).toBe("departamento");
    expect(T.linhasDaVista(consolidado(tudo, [], { congregacoes: cs })).por).toBe("departamento");
    expect(T.linhasDaVista(consolidado(tudo, [], { congregacoes: cs, departamentos: [DEPS[1]] })).por).toBe("area");
    expect(T.linhasDaVista(consolidado(tudo.slice(0, 2), [], { congregacoes: cs.slice(0, 2) })).por).toBe("congregacao");
  });
  test("a tabela das ações: o que o departamento não conta é um traço, não um zero", () => {
    const t = json(T.tabelaDasAcoes(consolidado(FEV, JAN, { contam: [{ departamento: 1, sigla: "UCADESPA", campos: CAMPOS(6, 6) }, { departamento: 2, sigla: "UMADESPA", campos: [] }] })));
    expect(t.find((x) => x.nome === "UCADESPA").valores).toEqual([2, 6, null, 0, 0]);
    expect(t.find((x) => x.nome === "UMADESPA").valores[1]).toBe(null);
  });
  test("as ações uma a uma juntam o mesmo nome dos vários departamentos, da maior queda à maior subida", () => {
    const campo = (rotulo, agora, antes, grupo = "ACOES") => ({ nome: rotulo, rotulo, grupo, tipo: "INTEIRO", agora, antes });
    const d = consolidado(FEV, JAN, { contam: [{ departamento: 1, sigla: "UCADESPA", campos: [campo("Orações normais", 4, 4), campo("Visitantes", 9, 1, "CONTAGEM")] }, { departamento: 2, sigla: "UMADESPA", campos: [campo("Orações normais", 4, 8), campo("Extras", 3, 1)] }] });
    expect(json(T.acoesUmaAUma(d))).toEqual([{ rotulo: "Orações normais", quem: "UCADESPA e UMADESPA", agora: 8, antes: 12 }, { rotulo: "Extras", quem: "UMADESPA", agora: 3, antes: 1 }]);
  });
  test("o que cada secretaria conta: o discipulado, os matriculados, as cestas; uma que ele criar depois mostra o primeiro número dela", () => {
    const campo = (nome, rotulo, agora, antes) => ({ nome, rotulo, grupo: "CONTAGEM", tipo: "INTEIRO", agora, antes });
    const deps = [{ id: 3, sigla: "SEMIADESPA", tipo: "SECRETARIA" }, { id: 4, sigla: "NOVA", tipo: "SECRETARIA" }, { id: 2, sigla: "UMADESPA", tipo: "DEPARTAMENTO" }];
    const d = consolidado(FEV, JAN, { departamentos: deps, contam: [{ departamento: 3, sigla: "SEMIADESPA", campos: [campo("bibliasDistribuidas", "Bíblias Distribuídas", 2, 1), campo("pessoasDiscipuladoI", "Pessoas no Discipulado I", 6, 5), campo("pessoasDiscipuladoII", "Pessoas no Discipulado II", 3, 3)] },
      { departamento: 4, sigla: "NOVA", campos: [campo("c_vigilias", "Vigílias", 7, null)] }, { departamento: 2, sigla: "UMADESPA", campos: [campo("c", "Congregados", 7, 7)] }] });
    expect(json(T.asSecretarias(d))).toEqual([{ id: 3, sigla: "SEMIADESPA", valor: "9 no discipulado", nota: "6 no I · 3 no II", mudou: "+1" }, { id: 4, sigla: "NOVA", valor: "7 vigílias", nota: "", mudou: "" }]);
  });
});

describe("o gráfico que cada um monta", () => {
  const d = consolidado(FEV, JAN);
  test("só o que dá para escolher; o guardado que não serve volta ao comum", () => {
    expect(json(T.opcoesDoPor(d))).toEqual(["departamento", "mes"]);
    expect(json(T.acertar(T.lerMontagem("lixo"), d))).toEqual({ medida: "cultos", por: "departamento", jeito: "barras", comparar: true });
    expect(json(T.acertar(T.lerMontagem(JSON.stringify({ medida: "casas", por: "area", jeito: "linha", comparar: false })), d))).toEqual({ medida: "casas", por: "departamento", jeito: "barras", comparar: false });
    expect(json(T.acertar({ medida: "casas", por: "mes", jeito: "linha", comparar: true }, d)).jeito).toBe("linha");
  });
  test("os pontos: do maior ao menor, com o mês de antes; no mês a mês, na ordem do tempo", () => {
    expect(json(T.pontosDoGrafico({ medida: "casas", por: "departamento", jeito: "barras", comparar: true }, d, null))).toEqual([{ nome: "SEMIADESPA", agora: 16, antes: 18 }, { nome: "UMADESPA", agora: 8, antes: 14 }, { nome: "UCADESPA", agora: 6, antes: 6 }]);
    const meses = { meses: [{ mes: "2027-01", casas: 38 }, { mes: "2027-02", casas: 30 }] };
    expect(json(T.pontosDoGrafico({ medida: "casas", por: "mes", jeito: "linha", comparar: true }, d, meses))).toEqual([{ nome: "jan", agora: 38, antes: null }, { nome: "fev", agora: 30, antes: null }]);
  });
  test("as marcas da grade são números redondos que cobrem o maior", () => {
    expect([T.marcas(71), T.marcas(3), T.marcas(0), T.marcas(580000)].map(json)).toEqual([[0, 40, 80], [0, 2, 4], [0, 1, 2], [0, 400000, 800000]]);
  });
});

describe("o mês a mês", () => {
  const m = (mes, relatorios, x = {}) => ({ mes, relatorios, pessoas: 10, casas: 1, cultos: 2, integracao: 3, geral: 110000, local: 330000, ...x });
  test("o mês com menos aceitos é avisado", () => {
    expect(T.notaDosMeses([m("2027-01", 45), m("2027-02", 44)], 45)).toBe("Fevereiro: 44 de 45 aceitos (conta em fevereiro quando for aceito).");
    expect(T.notaDosMeses([m("2027-01", 45), m("2027-02", 43)], 45)).toBe("Fevereiro: 43 de 45 aceitos (contam em fevereiro quando forem aceitos).");
    expect(T.notaDosMeses([m("2027-01", 45)], 45)).toBe("");
  });
  test("a tabela e a planilha: o dinheiro em reais, como número", () => {
    const linhas = json(T.linhasDosMeses([m("2027-01", 45), m("2027-02", 44)], "Jovens"));
    expect(linhas.map((l) => l.rotulo)).toEqual(["Relatórios aceitos", "Jovens", "Casas visitadas", "Cultos realizados", "Integração", "Para a Geral", "No local"]);
    expect(json(T.planilhaDosMeses([m("2027-01", 45)], "Jovens", "UMADESPA · a Igreja toda")).slice(0, 5)).toEqual([["Mês a mês · UMADESPA · a Igreja toda"], [], ["", "jan/2027"], ["Relatórios aceitos", 45], ["Jovens", 10]]);
    expect(json(T.planilhaDosMeses([m("2027-01", 45)], "Jovens", "x")).at(-1)).toEqual(["No local (R$)", 3300]);
  });
});
