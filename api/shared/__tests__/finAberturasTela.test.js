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
const NOMES = ["conta", "subDoTituloAbertura", "quaisGerais", "restoDaGeral", "restoDaArea", "rotuloDoCentro", "subCelularDoCentro", "notaDoNegativo",
  "dividirArea", "numerosCelular", "subDaLinhaArea", "valorTexto", "lancandoAgora", "semSaldoDaGeral", "valorDigitado", "NOTA_DEPARTAMENTOS"];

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
  test("a linha de baixo do título, por nível", () => {
    expect(T.subDoTituloAbertura({ nivel: "geral", hoje: "2027-01-05", hora: "10h00", saldoEm: "31/12/2026" }))
      .toBe("o que cada centro de custo tinha em 31/12/2026 · vale assim que é lançado · terça, 05/01/2027, 10h00");
    expect(T.subDoTituloAbertura({ nivel: "conselho", hoje: "2027-01-05", hora: "19h00", saldoEm: "31/12/2026" }))
      .toBe("o que cada centro de custo tinha em 31/12/2026 · com o comprovante · terça, 05/01/2027, 19h00");
    expect(T.subDoTituloAbertura({ nivel: "area", hoje: "2027-01-12", hora: "11h00", saldoEm: "31/12/2026" }))
      .toBe("o que cada congregação tinha em 31/12/2026 · a área acompanha · terça, 12/01/2027");
  });
});

describe("a lista da Tesouraria Geral", () => {
  const g = (nome) => ({ nome });
  test("os gerais no cabeçalho, com o artigo", () => {
    expect(T.quaisGerais([g("Tesouro Geral"), g("Convenção")])).toBe("o Tesouro Geral e a Convenção");
    expect(T.quaisGerais([g("Tesouro Geral"), g("Convenção"), g("Presidente")])).toBe("o Tesouro Geral, a Convenção e o Presidente");
    expect(T.quaisGerais([g("Tesouro Geral")])).toBe("o Tesouro Geral");
  });
  test("as que ainda não têm saldo, numa linha", () => {
    expect(T.restoDaGeral(42)).toBe("+ 42 congregações sem saldo de abertura");
    expect(T.restoDaGeral(1)).toBe("+ 1 congregação sem saldo de abertura");
    expect(T.restoDaGeral(0)).toBe("");
  });
  test("o centro de custo no formulário e a linha de baixo no celular", () => {
    expect(T.rotuloDoCentro({ nome: "Vila Nova", tipo: "CONGREGACAO" })).toBe("Congregação Vila Nova");
    expect(T.rotuloDoCentro({ nome: "Tesouro Geral", tipo: "GERAL" })).toBe("Tesouro Geral");
    expect(T.subCelularDoCentro({ etiqueta: "Vale" })).toBe("Vale · com comprovante");
    expect(T.subCelularDoCentro({ etiqueta: "Estornado" })).toBe("Estornado · com comprovante");
    expect(T.subCelularDoCentro(null)).toBe("Sem saldo de abertura");
  });
  test("a nota do negativo: \"como o da Convenção\" quando há um negativo na tela", () => {
    const linha = (nome, tipo, valor) => ({ nome, tipo, saldo: valor === null ? null : { valor, situacao: "VALE" } });
    expect(T.notaDoNegativo([linha("Tesouro Geral", "GERAL", 4832000), linha("Convenção", "GERAL", -215000)])).toBe("O negativo aparece em vermelho, como o da Convenção.");
    expect(T.notaDoNegativo([linha("Monte Sião", "CONGREGACAO", -38000)])).toBe("O negativo aparece em vermelho, como o de Monte Sião.");
    expect(T.notaDoNegativo([linha("Presidente", "GERAL", -100)])).toBe("O negativo aparece em vermelho, como o do Presidente.");
    expect(T.notaDoNegativo([linha("Tesouro Geral", "GERAL", 100), linha("Vila Nova", "CONGREGACAO", null)])).toBe("O negativo aparece em vermelho.");
    // o estornado já não vale: não é exemplo
    expect(T.notaDoNegativo([{ nome: "Convenção", tipo: "GERAL", saldo: { valor: -100, situacao: "ESTORNADO" } }])).toBe("O negativo aparece em vermelho.");
  });
  test("a linha \"Lançando agora\": a congregação escolhida ainda sem saldo, com o valor digitado", () => {
    const opcoes = [{ centro: 7, nome: "Vila Nova", tipo: "CONGREGACAO" }, { centro: 1, nome: "Presidente", tipo: "GERAL" }];
    expect(json(T.lancandoAgora({ centro: 7, valor: "2.450,00", sinal: "POSITIVO" }, opcoes, []))).toEqual({ centro: 7, nome: "Vila Nova", valor: 245000 });
    expect(json(T.lancandoAgora({ centro: 7, valor: "2.450,00", sinal: "NEGATIVO" }, opcoes, []))).toEqual({ centro: 7, nome: "Vila Nova", valor: -245000 });
    expect(json(T.lancandoAgora({ centro: 7, valor: "", sinal: "POSITIVO" }, opcoes, []))).toEqual({ centro: 7, nome: "Vila Nova", valor: null });
    // um geral não entra na lista das congregações; a congregação devolvida já está na lista (a linha dela muda, não dobra)
    expect(T.lancandoAgora({ centro: 1, valor: "1,00", sinal: "POSITIVO" }, opcoes, [])).toBe(null);
    expect(T.lancandoAgora({ centro: 7, valor: "1,00", sinal: "POSITIVO" }, opcoes, [{ centro: 7 }])).toBe(null);
    expect(T.lancandoAgora({ centro: null, valor: "1,00", sinal: "POSITIVO" }, opcoes, [])).toBe(null);
  });
  test("as que ainda não têm saldo completam a lista até 3 linhas (como o desenho), na ordem do servidor (o número, #332); o resto fica na linha de baixo", () => {
    const op = (centro, nome, tipo = "CONGREGACAO") => ({ centro, nome, tipo });
    const g = { faltam: 45, congregacoes: [], opcoes: [op(1, "Tesouro Geral", "GERAL"), op(12, "Vila Nova"), op(13, "Cidade Jardim"), op(14, "Bela Vista"), op(15, "Boa Esperança")] };
    const BV = { centro: 14, nome: "Bela Vista" }, BE = { centro: 15, nome: "Boa Esperança" }, CJ = { centro: 13, nome: "Cidade Jardim" }, VN = { centro: 12, nome: "Vila Nova" };
    // Vila Nova lançando agora: mais 2, na ordem do servidor (um geral nunca entra); o resto é 45 - 1 - 2
    expect(json(T.semSaldoDaGeral(g, 12))).toEqual({ vistas: [CJ, BV], resto: 42 });
    // nada escolhido no formulário: 3
    expect(json(T.semSaldoDaGeral(g, null))).toEqual({ vistas: [VN, CJ, BV], resto: 42 });
    // a devolvida já está na lista (não aparece de novo) e ocupa uma das 3
    expect(json(T.semSaldoDaGeral({ ...g, faltam: 44, congregacoes: [{ centro: 13 }] }, null))).toEqual({ vistas: [VN, BV], resto: 42 });
    // 3 ou mais já têm saldo: nenhuma das outras na lista
    expect(json(T.semSaldoDaGeral({ ...g, faltam: 42, congregacoes: [{ centro: 20 }, { centro: 21 }, { centro: 22 }] }, null))).toEqual({ vistas: [], resto: 42 });
  });
});

describe("o saldo que conta", () => {
  test("nem o devolvido nem o estornado: ficam só com a etiqueta, sem o valor", () => {
    expect([null, "VALE", "CONSELHO", "DEVOLVIDO", "ESTORNADO"].map((situacao) => T.conta(situacao && { situacao }))).toEqual([false, true, true, false, false]);
  });
  test("o valor: o traço quando não há", () => {
    expect([T.valorTexto(245000), T.valorTexto(-38000), T.valorTexto(0), T.valorTexto(null)]).toEqual(["R$ 2.450,00", "− R$ 380,00", "R$ 0,00", "—"]);
  });
});

describe("a área acompanha", () => {
  const x = (id, situacao) => ({ id, nome: `C${id}`, situacao, noSistema: situacao ? "lançado em 05/01" : "ainda não", etiqueta: situacao ? "Vale" : "Sem saldo de abertura" });
  test("6 à vista: as que têm saldo lançado sempre; o resto numa linha", () => {
    const l = [x(1, "VALE"), x(2, "VALE"), x(3, "ESTORNADO"), x(4, null), x(5, null), x(6, null), x(7, null), x(8, "DEVOLVIDO"), x(9, null)];
    const r = T.dividirArea(l);
    expect(r.vistas.map((y) => y.id)).toEqual([1, 2, 3, 4, 5, 8]);
    expect(r.resto).toBe(3);
    expect(T.dividirArea(l.slice(0, 4))).toEqual({ vistas: l.slice(0, 4), resto: 0 });
  });
  test("o texto do resto, como o desenho", () => {
    expect(T.restoDaArea(6, "Área 2")).toBe("+ 6 congregações da Área 2 sem saldo de abertura");
    expect(T.restoDaArea(1, null)).toBe("+ 1 congregação sem saldo de abertura");
  });
  test("no celular: os 2 números curtos e a linha de baixo", () => {
    const numeros = [{ valor: "3 de 12", rotulo: "Com saldo de abertura", sub: "" }, { valor: "9", rotulo: "Sem saldo de abertura", sub: "" }];
    expect(json(T.numerosCelular(numeros))).toEqual([{ rotulo: "com saldo", valor: "3 de 12" }, { rotulo: "sem saldo", valor: "9" }]);
    expect(T.subDaLinhaArea({ noSistema: "lançado em 11/01", etiqueta: "Vale" })).toBe("lançado em 11/01 · Vale");
    expect(T.subDaLinhaArea({ noSistema: "ainda não", etiqueta: "Sem saldo de abertura" })).toBe("Sem saldo de abertura");
  });
});

// #313 (29/12/2026): os departamentos e as secretarias, um por vez, no mesmo formulário dos outros centros. Dados de mentira.
describe("os departamentos e as secretarias", () => {
  const TELA = fs.readFileSync(path.join(PASTA, "telas", "Aberturas.svelte"), "utf8");
  test("no formulário, pelo nome; a lista das congregações não muda", () => {
    const uniao = { centro: 22, nome: "União de Mocidade", tipo: "DEPARTAMENTO" };
    expect(T.rotuloDoCentro(uniao)).toBe("União de Mocidade");
    expect(T.lancandoAgora({ centro: 22, valor: "10,00", sinal: "POSITIVO" }, [uniao], [])).toBe(null);
    expect(json(T.semSaldoDaGeral({ faltam: 0, congregacoes: [], opcoes: [uniao] }, null))).toEqual({ vistas: [], resto: 0 });
    expect(T.NOTA_DEPARTAMENTOS).toBe("um por vez, cada um com o seu comprovante");
  });
  test("o valor digitado, com o sinal: o zero vale (não tinha nada); o que não dá para ler, não", () => {
    expect(["0", "0,00", "2.450,00", "12,5", "", "abc", "-3"].map((v) => T.valorDigitado(v, "POSITIVO"))).toEqual([0, 0, 245000, 1250, null, null, null]);
    expect(["0,00", "350,00", ""].map((v) => T.valorDigitado(v, "NEGATIVO"))).toEqual([0, -35000, null]);
  });
  test("não há voto na tela: o saldo vale na hora e o valor errado se estorna", () => {
    const TEXTOS = TELA + fs.readFileSync(path.join(PASTA, "aberturas.ts"), "utf8");
    expect(TEXTOS).not.toMatch(/votar|Confere: confirmo|mandar ao Conselho Fiscal|\d de 3/);
    expect(TELA).toContain("Estornar com o motivo");
  });
  test("a tela não lança em grupo e nenhum texto dá prazo para os saldos", () => {
    const TEXTOS = TELA + fs.readFileSync(path.join(PASTA, "aberturas.ts"), "utf8");
    expect(TEXTOS).not.toMatch(/GRUPO|lancar-grupo|livresDoGrupo|num lançamento só/);
    expect(TEXTOS).not.toMatch(/\bprazo\b|até (o dia|janeiro|fevereiro)/i);
  });
});
