// O caixa único (FASE 10, Financeiro, parte 6; rodada 21, "r21-caixa", opção 1): os textos da TELA (front/src/financeiro/caixa.ts), como o desenho
// escreve. O arquivo .ts é carregado direto (o Node tira os tipos, como em finRepassesTela.test.js), com os textos comuns de lancamentos.ts e a ida
// ao servidor simulada. Dados de mentira: o exemplo do próprio desenho (sexta, 20/11/2026).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais"];
const NOMES = ["PASSOS", "estadoDoPasso", "sinal", "deOnde", "subDoTitulo", "textosDasContas", "horasTexto", "destaque"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const js = semTipos("caixa.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc });
}
const T = carregar();

// o instante em UTC de uma hora de Brasília do dia do desenho (sexta, 20/11/2026): "15h42" → "2026-11-20T18:42:00.000Z"
const em = (hora) => { const [h, m] = hora.split("h").map(Number); return new Date(Date.UTC(2026, 10, 20, h + 3, m)).toISOString(); };
const rep = (id, congregacao, especie, pix, hora = "15h42") => ({ tipo: "repasse", id, em: em(hora), hora, congregacao, titulo: `${congregacao} · x`, sub: "", especie, pix });
const vir = (id, valor, hora = "16h20") => ({ tipo: "virada", id, em: em(hora), hora, titulo: "A espécie virou Pix", sub: "", especie: -valor, pix: valor });
const contas = (o) => ({ especie: 0, pixHoje: 0, pixDireto: 0, especieVirou: 0, recibos: 0, congregacoes: 0, viradas: 0, horasViradas: [], ...o });

describe("os 4 passos do alto", () => {
  test("os nomes do desenho", () => expect([...T.PASSOS]).toEqual(["Traz", "Anota e recibo", "A espécie vira Pix", "O fim do dia"]));
  test("no passo 3: os dois primeiros feitos, o 3 agora, o 4 depois", () => {
    expect([0, 1, 2, 3].map((i) => T.estadoDoPasso(i, 3))).toEqual(["ok", "ok", "agora", "depois"]);
    expect([0, 1, 2, 3].map((i) => T.estadoDoPasso(i, 1))).toEqual(["agora", "depois", "depois", "depois"]);
  });
});

describe("as colunas do livro", () => {
  test.each([[180000, "+ 1.800,00"], [-1186000, "− 11.860,00"], [0, "—"], [null, "—"]])("%p → %s", (c, t) => expect(T.sinal(c)).toBe(t));
});

describe("de onde veio a espécie do caixa (o cartão de virar Pix)", () => {
  test("o repasse de Vila Nova depois da última virada", () => {
    expect(T.deOnde([rep(1, "Bela Vista", 180000, 115000), vir(1, 180000, "12h05"), rep(2, "Betel", 0, 240000), rep(3, "Vila Nova", 110000, 190000)], 110000))
      .toBe("R$ 1.100,00 de Vila Nova");
  });
  test("duas congregações (a só Pix não conta)", () => {
    expect(T.deOnde([rep(1, "Bela Vista", 180000, 0), rep(2, "Canaã", null, 98000), rep(3, "Vila Nova", 110000, 0)], 290000)).toBe("R$ 2.900,00 de Bela Vista e Vila Nova");
  });
  test("a espécie de outro dia: só o valor", () => expect(T.deOnde([], 5000)).toBe("R$ 50,00"));
});

describe("os textos do alto", () => {
  test("o título no passo 3, no 4 e no dia sem nada", () => {
    expect(T.subDoTitulo({ passo: 3, contas: contas({ especie: 110000 }), livro: [] })).toBe("R$ 1.100,00 em espécie para virar Pix");
    expect(T.subDoTitulo({ passo: 4, contas: contas({}), livro: [] })).toBe("o fim do dia");
    expect(T.subDoTitulo({ passo: 1, contas: contas({}), livro: [] })).toBe("nenhum movimento hoje");
  });
  test("as contas no fim do dia (o p4 do desenho)", () => {
    expect(T.textosDasContas({ passo: 4, contas: contas({ recibos: 8 }), livro: [] })).toEqual({ especieRot: "Espécie no fim do dia", especieSub: "o ideal: zero",
      pixRot: "No banco: Pix na conta geral", pixSub: "os 8 repasses de hoje" });
    expect(T.textosDasContas({ passo: 4, contas: contas({ recibos: 1 }), livro: [] }).pixSub).toBe("o repasse de hoje");
  });
  test("as contas com espécie no caixa (o p2 do desenho)", () => {
    const livro = [rep(1, "Bela Vista", 180000, 115000), vir(1, 180000), rep(2, "Vila Nova", 110000, 190000)];
    expect(T.textosDasContas({ passo: 3, contas: contas({ especie: 110000, congregacoes: 2, viradas: 1 }), livro })).toEqual({ especieRot: "Espécie no caixa",
      especieSub: "+ R$ 1.100,00 de Vila Nova", pixRot: "Pix na conta geral hoje", pixSub: "2 congregações e 1 vez que a espécie virou Pix" });
  });
  test("a espécie de outro dia e o dia sem nada", () => {
    expect(T.textosDasContas({ passo: 3, contas: contas({ especie: 5000 }), livro: [] })).toMatchObject({ especieSub: "de outro dia: ainda não virou Pix", pixSub: "nada hoje ainda" });
    expect(T.textosDasContas({ passo: 1, contas: contas({}), livro: [] })).toMatchObject({ especieSub: "o ideal: zero", pixSub: "nada hoje ainda" });
    expect(T.textosDasContas({ passo: 3, contas: contas({ especie: 5000, congregacoes: 1, viradas: 2 }), livro: [] }).pixSub).toBe("1 congregação e 2 vezes que a espécie virou Pix");
  });
  test("as horas em que a espécie virou Pix", () => {
    expect(T.horasTexto(["12h05", "16h20"])).toBe("(12h05 e 16h20)");
    expect(T.horasTexto(["12h05"])).toBe("(12h05)");
    expect(T.horasTexto([])).toBe("");
  });
});

// o que acabou de acontecer (há 10 minutos ou menos, contados do "agora" do servidor): a linha mais nova do livro fica destacada e a conta do Pix diz
// o que entrou (o r21-caixa: no p2, 15h42, "+ R$ 1.900,00 de Vila Nova"; no p3, 16h20, "+ R$ 1.100,00 da espécie · + R$ 980,00 de Canaã"; no p1 e no
// p4, nada destacado)
describe("o que acabou de acontecer", () => {
  const manha = [rep(1, "Bela Vista", 180000, 115000, "11h20"), vir(1, 1186000, "12h05"), rep(2, "Peniel", null, 165000, "14h30")];
  test("a linha mais nova destacada quando aconteceu agora (o p2: Vila Nova às 15h42)", () => {
    expect(T.destaque({ agora: em("15h42"), livro: [...manha, rep(7, "Vila Nova", 110000, 190000, "15h42")] })).toBe("repasse-7");
  });
  test("a espécie que acabou de virar Pix (o p3) e o limite de 10 minutos", () => {
    const livro = [...manha, rep(7, "Vila Nova", 110000, 190000, "15h42"), vir(2, 110000, "16h20")];
    expect(T.destaque({ agora: em("16h20"), livro })).toBe("virada-2");
    expect(T.destaque({ agora: em("16h30"), livro })).toBe("virada-2");
    expect(T.destaque({ agora: em("16h31"), livro })).toBe(null);
  });
  test("nada destacado: o p1 (15h40, o último às 14h30), o p4 (18h00) e o dia sem nada", () => {
    expect(T.destaque({ agora: em("15h40"), livro: manha })).toBe(null);
    expect(T.destaque({ agora: em("18h00"), livro: [...manha, vir(2, 110000, "16h20")] })).toBe(null);
    expect(T.destaque({ agora: em("15h40"), livro: [] })).toBe(null);
    expect(T.destaque({ agora: "", livro: manha })).toBe(null);
  });
  test("a conta do Pix diz o Pix que acabou de entrar (o p2)", () => {
    const livro = [...manha, rep(7, "Vila Nova", 110000, 190000, "15h42")];
    expect(T.textosDasContas({ agora: em("15h42"), passo: 3, contas: contas({ especie: 110000, congregacoes: 3, viradas: 1 }), livro }))
      .toMatchObject({ especieSub: "+ R$ 1.100,00 de Vila Nova", pixSub: "+ R$ 1.900,00 de Vila Nova" });
  });
  test("a espécie que virou Pix e o Pix de outra congregação, o mais novo primeiro (o p3)", () => {
    const livro = [...manha, rep(7, "Vila Nova", 110000, 190000, "15h42"), rep(8, "Canaã", null, 98000, "16h10"), vir(2, 110000, "16h20"),
      rep(9, "Betânia", 5000, 0, "16h20")];
    expect(T.textosDasContas({ agora: em("16h20"), passo: 3, contas: contas({ especie: 5000, congregacoes: 5, viradas: 2 }), livro }).pixSub)
      .toBe("+ R$ 1.100,00 da espécie · + R$ 980,00 de Canaã");
  });
  test("o que foi há mais de 10 minutos não entra: a conta volta a contar o dia", () => {
    const livro = [...manha, rep(7, "Vila Nova", 110000, 190000, "15h42"), rep(8, "Canaã", null, 98000, "16h08")];
    expect(T.textosDasContas({ agora: em("16h19"), passo: 3, contas: contas({ especie: 110000, congregacoes: 4, viradas: 1 }), livro }).pixSub)
      .toBe("4 congregações e 1 vez que a espécie virou Pix");
  });
  test("no fim do dia (o passo 4) a conta do Pix é a do dia, mesmo logo depois de virar", () => {
    const livro = [...manha, vir(2, 110000, "16h20")];
    expect(T.textosDasContas({ agora: em("16h20"), passo: 4, contas: contas({ recibos: 2 }), livro }).pixSub).toBe("os 2 repasses de hoje");
  });
});
