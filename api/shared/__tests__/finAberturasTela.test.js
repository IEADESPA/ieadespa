// Os saldos de abertura (FASE 10, Financeiro, parte 7; rodada 27, "r27-saldos-abertura", opção 1): os textos da TELA
// (front/src/financeiro/aberturas.ts), como o desenho escreve. O arquivo .ts é carregado direto (o Node tira os tipos, como em finSaldosTela.test.js),
// com os textos comuns de lancamentos.ts e saldos.ts e a ida ao servidor simulada. Dados de mentira: os do desenho.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "diaComSemana", "centavos", "soValor"];
const NOMES = ["PASSOS_ABERTURA", "estadoDoPassoAbertura", "subDoTituloAbertura", "quaisGerais", "restoDaGeral", "restoDaArea", "pilulaDoCartao",
  "quantosParaConferir", "rotuloDoCentro", "subCelularDoCentro", "notaDoNegativo", "tipoDoArquivo", "dividirArea", "numerosCelular", "subDaLinhaArea",
  "valorTexto", "lancandoAgora", "naoComecadasDaGeral",
  "valorDigitado", "NOTA_DEPARTAMENTOS", "rotuloDoValorDoCartao", "notaSemVoto"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const sald = vm.runInNewContext(`${semTipos("saldos.ts")}\n;({ saldoTexto })`, { pedir, qs, ...lanc });
  const js = semTipos("aberturas.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc, ...sald });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));

describe("o alto da tela", () => {
  test("os 3 passos: a Geral está no 1º; o Conselho Fiscal, no 2º (o 1º feito)", () => {
    expect(json(T.PASSOS_ABERTURA)).toEqual([["A Tesouraria Geral lança", "com o comprovante anexado"], ["O Conselho Fiscal confere", "e confirma, pela maioria"],
      ["Vale", "entra no tesouro ou no extrato"]]);
    expect([0, 1, 2].map((i) => T.estadoDoPassoAbertura(i, "geral"))).toEqual(["agora", "depois", "depois"]);
    expect([0, 1, 2].map((i) => T.estadoDoPassoAbertura(i, "conselho"))).toEqual(["ok", "agora", "depois"]);
  });
  test("a linha de baixo do título, por nível", () => {
    expect(T.subDoTituloAbertura({ nivel: "geral", hoje: "2027-01-05", hora: "10h00", saldoEm: "31/12/2026" }))
      .toBe("o que cada centro de custo tinha em 31/12/2026 · só vale depois que o Conselho Fiscal confirma · terça, 05/01/2027, 10h00");
    expect(T.subDoTituloAbertura({ nivel: "conselho", hoje: "2027-01-05", hora: "19h00", saldoEm: "31/12/2026" }))
      .toBe("conferir com o comprovante e confirmar · terça, 05/01/2027, 19h00");
    expect(T.subDoTituloAbertura({ nivel: "area", hoje: "2027-01-12", hora: "11h00", saldoEm: "31/12/2026" }))
      .toBe("as congregações começam no sistema aos poucos · a área acompanha · terça, 12/01/2027");
  });
  test("quantos esperam o Conselho Fiscal", () => {
    expect([T.quantosParaConferir(2), T.quantosParaConferir(1)]).toEqual([{ pilula: "2 para conferir", cab: "2 saldos" }, { pilula: "1 para conferir", cab: "1 saldo" }]);
  });
});

describe("a lista da Tesouraria Geral", () => {
  const g = (nome) => ({ nome });
  test("os gerais no cabeçalho, com o artigo", () => {
    expect(T.quaisGerais([g("Tesouro Geral"), g("Convenção")])).toBe("o Tesouro Geral e a Convenção");
    expect(T.quaisGerais([g("Tesouro Geral"), g("Convenção"), g("Presidente")])).toBe("o Tesouro Geral, a Convenção e o Presidente");
    expect(T.quaisGerais([g("Tesouro Geral")])).toBe("o Tesouro Geral");
  });
  test("as que ainda não começaram, numa linha", () => {
    expect(T.restoDaGeral(42)).toBe("+ 42 congregações que ainda não começaram no sistema");
    expect(T.restoDaGeral(1)).toBe("+ 1 congregação que ainda não começou no sistema");
    expect(T.restoDaGeral(0)).toBe("");
  });
  test("o centro de custo no formulário e a linha de baixo no celular", () => {
    expect(T.rotuloDoCentro({ nome: "Vila Nova", tipo: "CONGREGACAO" })).toBe("Congregação Vila Nova");
    expect(T.rotuloDoCentro({ nome: "Tesouro Geral", tipo: "GERAL" })).toBe("Tesouro Geral");
    expect(T.subCelularDoCentro({ etiqueta: "Vale" })).toBe("Vale · com comprovante");
    expect(T.subCelularDoCentro({ etiqueta: "Conselho Fiscal: 1 de 3" })).toBe("Conselho Fiscal: 1 de 3 · com comprovante");
    expect(T.subCelularDoCentro(null)).toBe("Ainda não começou");
  });
  test("a nota do negativo: \"como o da Convenção\" quando há um negativo na tela", () => {
    const linha = (nome, tipo, valor) => ({ nome, tipo, saldo: valor === null ? null : { valor, situacao: "CONSELHO" } });
    expect(T.notaDoNegativo([linha("Tesouro Geral", "GERAL", 4832000), linha("Convenção", "GERAL", -215000)])).toBe("O negativo aparece em vermelho, como o da Convenção.");
    expect(T.notaDoNegativo([linha("Monte Sião", "CONGREGACAO", -38000)])).toBe("O negativo aparece em vermelho, como o de Monte Sião.");
    expect(T.notaDoNegativo([linha("Presidente", "GERAL", -100)])).toBe("O negativo aparece em vermelho, como o do Presidente.");
    expect(T.notaDoNegativo([linha("Tesouro Geral", "GERAL", 100), linha("Vila Nova", "CONGREGACAO", null)])).toBe("O negativo aparece em vermelho.");
  });
  test("a linha \"Lançando agora\": a congregação escolhida que ainda não começou, com o valor digitado", () => {
    const opcoes = [{ centro: 7, nome: "Vila Nova", tipo: "CONGREGACAO" }, { centro: 1, nome: "Presidente", tipo: "GERAL" }];
    expect(json(T.lancandoAgora({ centro: 7, valor: "2.450,00", sinal: "POSITIVO" }, opcoes, []))).toEqual({ centro: 7, nome: "Vila Nova", valor: 245000 });
    expect(json(T.lancandoAgora({ centro: 7, valor: "2.450,00", sinal: "NEGATIVO" }, opcoes, []))).toEqual({ centro: 7, nome: "Vila Nova", valor: -245000 });
    expect(json(T.lancandoAgora({ centro: 7, valor: "", sinal: "POSITIVO" }, opcoes, []))).toEqual({ centro: 7, nome: "Vila Nova", valor: null });
    // um geral não entra na lista das congregações; a congregação devolvida já está na lista (a linha dela muda, não dobra)
    expect(T.lancandoAgora({ centro: 1, valor: "1,00", sinal: "POSITIVO" }, opcoes, [])).toBe(null);
    expect(T.lancandoAgora({ centro: 7, valor: "1,00", sinal: "POSITIVO" }, opcoes, [{ centro: 7 }])).toBe(null);
    expect(T.lancandoAgora({ centro: null, valor: "1,00", sinal: "POSITIVO" }, opcoes, [])).toBe(null);
  });
  test("as que ainda não começaram completam a lista até 3 linhas (como o desenho), pelo nome; o resto fica na linha de baixo", () => {
    const op = (centro, nome, tipo = "CONGREGACAO") => ({ centro, nome, tipo });
    const g = { faltam: 45, congregacoes: [], opcoes: [op(1, "Tesouro Geral", "GERAL"), op(12, "Vila Nova"), op(13, "Cidade Jardim"), op(14, "Bela Vista"), op(15, "Boa Esperança")] };
    const BV = { centro: 14, nome: "Bela Vista" }, BE = { centro: 15, nome: "Boa Esperança" }, CJ = { centro: 13, nome: "Cidade Jardim" };
    // Vila Nova lançando agora: mais 2, pelo nome (um geral nunca entra); o resto é 45 - 1 - 2
    expect(json(T.naoComecadasDaGeral(g, 12))).toEqual({ vistas: [BV, BE], resto: 42 });
    // nada escolhido no formulário: 3
    expect(json(T.naoComecadasDaGeral(g, null))).toEqual({ vistas: [BV, BE, CJ], resto: 42 });
    // a devolvida já está na lista (não aparece de novo) e ocupa uma das 3
    expect(json(T.naoComecadasDaGeral({ ...g, faltam: 44, congregacoes: [{ centro: 13 }] }, null))).toEqual({ vistas: [BV, BE], resto: 42 });
    // 3 ou mais já começaram: nenhuma das outras na lista
    expect(json(T.naoComecadasDaGeral({ ...g, faltam: 42, congregacoes: [{ centro: 20 }, { centro: 21 }, { centro: 22 }] }, null))).toEqual({ vistas: [], resto: 42 });
  });
});

describe("o cartão do Conselho Fiscal", () => {
  test("a pílula: quantos confirmaram e com quantos vale", () => {
    expect(T.pilulaDoCartao(1, 2, 3)).toBe("1 de 3 · vale com 2");
    expect(T.pilulaDoCartao(0, 2, 3)).toBe("0 de 3 · vale com 2");
  });
  test("o tipo do comprovante pela extensão", () => {
    expect(["planilha-2026.pdf", "extrato.JPG", "foto.jpeg", "x.png", "y.webp", "sem-extensao"].map(T.tipoDoArquivo)).toEqual(["PDF", "JPG", "JPG", "PNG", "WEBP", ""]);
  });
  test("o valor: o traço quando não há", () => {
    expect([T.valorTexto(245000), T.valorTexto(-38000), T.valorTexto(0), T.valorTexto(null)]).toEqual(["R$ 2.450,00", "− R$ 380,00", "R$ 0,00", "—"]);
  });
});

describe("a área acompanha", () => {
  const x = (id, situacao) => ({ id, nome: `C${id}`, situacao, noSistema: situacao ? "começou em 05/01" : "ainda sem data", etiqueta: situacao ? "Vale" : "Ainda não começou" });
  test("6 à vista: as que começaram (e as devolvidas) sempre; o resto numa linha", () => {
    const l = [x(1, "VALE"), x(2, "VALE"), x(3, "CONSELHO"), x(4, null), x(5, null), x(6, null), x(7, null), x(8, "DEVOLVIDO"), x(9, null)];
    const r = T.dividirArea(l);
    expect(r.vistas.map((y) => y.id)).toEqual([1, 2, 3, 4, 5, 8]);
    expect(r.resto).toBe(3);
    expect(T.dividirArea(l.slice(0, 4))).toEqual({ vistas: l.slice(0, 4), resto: 0 });
  });
  test("o texto do resto, como o desenho", () => {
    expect(T.restoDaArea(6, "Área 2")).toBe("+ 6 congregações da Área 2 que ainda não começaram");
    expect(T.restoDaArea(1, null)).toBe("+ 1 congregação que ainda não começou");
  });
  test("no celular: os 3 números curtos e a linha de baixo", () => {
    const numeros = [{ valor: "3 de 12", rotulo: "Já começaram no sistema", sub: "" }, { valor: "1", rotulo: "No Conselho Fiscal", sub: "" }, { valor: "9", rotulo: "Ainda não começaram", sub: "" }];
    expect(json(T.numerosCelular(numeros))).toEqual([{ rotulo: "começaram", valor: "3 de 12" }, { rotulo: "no Conselho Fiscal", valor: "1" }, { rotulo: "não começaram", valor: "9" }]);
    expect(T.subDaLinhaArea({ noSistema: "começou em 11/01", etiqueta: "Conselho Fiscal: 1 de 3" })).toBe("começou em 11/01 · Conselho Fiscal: 1 de 3");
  });
});

// #313 (29/12/2026): os departamentos e as secretarias, um por vez, no mesmo formulário dos outros centros. Dados de mentira.
describe("os departamentos e as secretarias", () => {
  const TELA = fs.readFileSync(path.join(PASTA, "telas", "Aberturas.svelte"), "utf8");
  test("no formulário, pelo nome; a lista das congregações não muda", () => {
    const uniao = { centro: 22, nome: "União de Mocidade", tipo: "DEPARTAMENTO" };
    expect(T.rotuloDoCentro(uniao)).toBe("União de Mocidade");
    expect(T.lancandoAgora({ centro: 22, valor: "10,00", sinal: "POSITIVO" }, [uniao], [])).toBe(null);
    expect(json(T.naoComecadasDaGeral({ faltam: 0, congregacoes: [], opcoes: [uniao] }, null))).toEqual({ vistas: [], resto: 0 });
    expect(T.NOTA_DEPARTAMENTOS).toBe("um por vez, cada um com o seu comprovante");
  });
  test("o valor digitado, com o sinal: o zero vale (não tinha nada); o que não dá para ler, não", () => {
    expect(["0", "0,00", "2.450,00", "12,5", "", "abc", "-3"].map((v) => T.valorDigitado(v, "POSITIVO"))).toEqual([0, 0, 245000, 1250, null, null, null]);
    expect(["0,00", "350,00", ""].map((v) => T.valorDigitado(v, "NEGATIVO"))).toEqual([0, -35000, null]);
  });
  test("a tela não lança em grupo e nenhum texto dá prazo para os saldos", () => {
    const TEXTOS = TELA + fs.readFileSync(path.join(PASTA, "aberturas.ts"), "utf8");
    expect(TEXTOS).not.toMatch(/GRUPO|lancar-grupo|livresDoGrupo|num lançamento só/);
    expect(TEXTOS).not.toMatch(/\bprazo\b|até (o dia|janeiro|fevereiro)/i);
  });
});

describe("o grupo lançado antes da #313 (o Conselho Fiscal ainda o confere junto)", () => {
  test("o cartão do Conselho Fiscal: o rótulo do valor e a nota de quem não vota", () => {
    expect(T.rotuloDoValorDoCartao({ grupo: true, itens: [{}, {}, {}] }, "31/12/2026")).toBe("A soma dos 3 em 31/12/2026");
    expect(T.rotuloDoValorDoCartao({}, "31/12/2026")).toBe("Saldo em 31/12/2026");
    expect([T.notaSemVoto({ jaConferiu: true, souConselheiro: true, grupo: false }), T.notaSemVoto({ jaConferiu: true, souConselheiro: true, grupo: true }),
      T.notaSemVoto({ jaConferiu: false, souConselheiro: false, grupo: true }), T.notaSemVoto({ jaConferiu: false, souConselheiro: true, grupo: false }),
      T.notaSemVoto({ jaConferiu: false, souConselheiro: true, grupo: true })])
      .toEqual(["Você já conferiu este saldo.", "Você já conferiu este grupo.", "Só os titulares do Conselho Fiscal conferem o saldo de abertura.",
        "Quem lançou o saldo não confere o próprio lançamento.", "Quem lançou o grupo não confere o próprio lançamento."]);
  });
});
