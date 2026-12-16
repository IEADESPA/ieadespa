// A folha do mural (FASE 10, Financeiro, parte 10, issue #127): os textos da TELA (front/src/financeiro/mural.ts), como o desenho aprovado escreve
// (rodada 26, "r26-folha-mural", opção 1: o "Relatório do mês", aba "Folha do mural"; as folhas como saem da impressora e, ao lado ou embaixo, o
// que vai em cada uma). O arquivo .ts é carregado direto (o Node tira os tipos, como em finTesouroTela.test.js), com os textos comuns de
// lancamentos.ts e a ida ao servidor simulada. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "nomeDoMes"];
const NOMES = ["lerMural", "subDoTituloMural", "botaoDeImprimir", "ABAS_DO_RELATORIO", "abasDasFolhas", "seloDaFolha", "fechoDaFolha", "subDoCartao", "notasDoMural",
  "vazioDoMural", "LEGENDA", "temLegenda"];
const chamadas = [];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = (url) => { chamadas.push(url); return Promise.resolve({ ok: false, status: 0, mensagem: "sem servidor no teste" }); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const js = semTipos("mural.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));
const texto = (partes) => partes.map((p) => p.texto).join("");
const fortes = (partes) => partes.filter((p) => p.forte).map((p) => p.texto);

describe("o alto da tela", () => {
  test("pede o mural ao servidor (a congregação escolhida, quando há)", () => {
    chamadas.length = 0;
    void T.lerMural(null);
    void T.lerMural(42);
    expect(chamadas).toEqual(["/financeiro/mural", "/financeiro/mural?congregacaoId=42"]);
  });
  test("o subtítulo: \"a folha do mural de novembro · Vila Nova\" (sem mês fechado, sem o mês)", () => {
    expect(T.subDoTituloMural({ mes: "2026-11-01", congregacao: "Vila Nova" })).toBe("a folha do mural de novembro · Vila Nova");
    expect(T.subDoTituloMural({ mes: null, congregacao: "Boa Esperança" })).toBe("a folha do mural · Boa Esperança");
  });
  test("o botão dourado: \"Imprimir as 3 folhas\" ou \"Imprimir a folha\"", () => {
    expect([T.botaoDeImprimir(3), T.botaoDeImprimir(2), T.botaoDeImprimir(1)]).toEqual(["Imprimir as 3 folhas", "Imprimir as 2 folhas", "Imprimir a folha"]);
  });
  test("as abas do relatório do mês (no celular, os nomes curtos)", () => {
    expect(json(T.ABAS_DO_RELATORIO)).toEqual([
      { chave: "sistema", rotulo: "Relatório do sistema", curto: "Sistema" }, { chave: "mural", rotulo: "Folha do mural", curto: "Mural" },
      { chave: "parametros", rotulo: "Parâmetros da congregação", curto: "Parâmetros" }
    ]);
  });
  test("no celular, uma folha por vez: a última diz que tem as contas", () => {
    expect(json(T.abasDasFolhas(1))).toEqual(["Folha 1 (tudo)"]);
    expect(json(T.abasDasFolhas(2))).toEqual(["Folha 1", "Folha 2 (contas)"]);
    expect(json(T.abasDasFolhas(3))).toEqual(["Folha 1", "Folha 2", "Folha 3 (contas)"]);
  });
  test("antes do fechamento: o aviso de quando a folha sai", () => {
    expect(T.vazioDoMural("Vila Nova")).toBe("Vila Nova ainda não tem mês fechado. A folha do mural sai quando a Tesouraria Geral aceitar o último repasse do mês.");
  });
});

describe("o pé de cada folha", () => {
  const folha = (n, quantas, primeira, ultima) => ({ n, codigo: `V3NB-K7NV-${n}`, quantas, primeira, ultima, linhas: [] });
  test("a folha que não é a última: \"Folha 1 de 3 · 50 linhas, de 70.063 a 70.112\", o endereço e o código, e onde estão as contas", () => {
    const p = T.seloDaFolha({ folha: folha(1, 50, "70.063", "70.112"), total: 3, endereco: "app.ieadespa.org.br/conferir-financeiro.html" });
    expect(texto(p)).toBe("Folha 1 de 3 · 50 linhas, de 70.063 a 70.112. Esta folha é verdadeira? Aponte a câmera ou abra app.ieadespa.org.br/conferir-financeiro.html e digite "
      + "V3NB-K7NV-1. As contas e as assinaturas estão na folha 3.");
    expect(json(fortes(p))).toEqual(["Folha 1 de 3", "app.ieadespa.org.br/conferir-financeiro.html", "V3NB-K7NV-1"]);
    expect(texto(T.seloDaFolha({ folha: folha(2, 1, "70.113", "70.113"), total: 3, endereco: "x" }))).toMatch(/^Folha 2 de 3 · 1 linha, a 70\.113\. /);
  });
  test("a última: \"Folha 3 de 3, a última.\" e o convite a conferir; com uma folha só, \"Folha 1 de 1.\"", () => {
    const p = T.fechoDaFolha({ folha: folha(3, 2, "70.163", "70.164"), total: 3, endereco: "app.ieadespa.org.br/conferir-financeiro.html" });
    expect(texto(p)).toBe("Folha 3 de 3, a última. Este relatório é verdadeiro? Aponte a câmera do celular para o código. Ou abra app.ieadespa.org.br/conferir-financeiro.html "
      + "e digite V3NB-K7NV-3.");
    expect(json(fortes(p))).toEqual(["Folha 3 de 3, a última.", "app.ieadespa.org.br/conferir-financeiro.html", "V3NB-K7NV-3"]);
    expect(texto(T.fechoDaFolha({ folha: folha(1, 12, "69.913", "69.924"), total: 1, endereco: "x" }))).toMatch(/^Folha 1 de 1\. Este relatório é verdadeiro\?/);
  });
});

describe("o que vai em cada folha (o cartão \"Antes de imprimir\" e o quadro de baixo)", () => {
  test("o subtítulo do cartão: \"dezembro · 2 folhas · retrato\"", () => {
    expect([T.subDoCartao({ mes: "2026-12-01", total: 2 }), T.subDoCartao({ mes: "2026-11-01", total: 1 })]).toEqual(["dezembro · 2 folhas · retrato", "novembro · 1 folha · retrato"]);
  });
  test("a legenda: as duas tarjas", () => {
    expect(json(T.LEGENDA)).toEqual([{ marca: "posterior", rotulo: "referente ao mês posterior" }, { marca: "anterior", rotulo: "referente ao mês anterior" }]);
  });
  test("a legenda só aparece quando o mês tem folha de outro mês (o desenho: Boa Esperança, sem nenhuma, fica sem ela)", () => {
    const vazio = { veio: [], posterior: [], anterior: [] };
    expect([T.temLegenda(vazio), T.temLegenda({ ...vazio, veio: ["70.161"] }), T.temLegenda({ ...vazio, posterior: ["70.161"] }), T.temLegenda({ ...vazio, anterior: ["70.065"] })])
      .toEqual([false, true, true, true]);
  });
  const base = { congregacao: "Vila Nova", primeira: "70.063", ultima: "70.164" };
  test("Vila Nova, novembro (3 folhas, o quadro de baixo): contínua, a de dezembro, as de outubro, as contas e o QR com as assinaturas juntos", () => {
    const n = T.notasDoMural({ ...base, mes: "2026-11-01", total: 3, marcas: { veio: ["70.063", "70.064"], posterior: ["70.161", "70.162"], anterior: ["70.065"] } });
    expect(json(n)).toEqual([
      { icone: "livro", texto: "Contínua: 70.063 a 70.164, 50 nomes por folha, sem cortar" },
      { icone: "seta", texto: "A 70.161 e a 70.162 (dezembro): só a linha “referente ao mês posterior”, sem nome e sem valor" },
      { icone: "calendario", texto: "A 70.063 e a 70.064 têm o nome, como as outras linhas; a 70.065 tem a tarja" },
      { icone: "banco", texto: "As contas: 60% para a Geral e 40% para o centro de custo de Vila Nova; o retido não entra no relatório" },
      { icone: "qr", texto: "Cada folha com o seu QR e o “folha 1 de 3”; assinam o Tesoureiro Geral, a tesouraria local e o dirigente" }
    ]);
  });
  test("Vila Nova, dezembro (2 folhas, o cartão): começa na marcada, as marcadas com o nome, as de novembro só com a tarja", () => {
    const n = T.notasDoMural({ congregacao: "Vila Nova", primeira: "70.161", ultima: "70.224", mes: "2026-12-01", total: 2,
      marcas: { veio: ["70.161", "70.162"], posterior: [], anterior: ["70.163", "70.164"] } });
    expect(json(n)).toEqual([
      { icone: "livro", texto: "Começa na 70.161, a 1ª folha marcada “mês posterior” em novembro" },
      { icone: "seta", texto: "A 70.161 e a 70.162 têm o nome, como as outras linhas, e somam aqui" },
      { icone: "calendario", texto: "A 70.163 e a 70.164 somaram em novembro: só a tarja “referente ao mês anterior”" },
      { icone: "banco", texto: "As contas: 60% para a Geral e 40% para o centro de custo de Vila Nova; o retido não entra no relatório" },
      { icone: "qr", texto: "Cada folha tem o seu QR, o seu código e o “folha 1 de 2”" },
      { icone: "lapis", texto: "Assinam o Tesoureiro Geral, a tesouraria local e o dirigente" }
    ]);
  });
  test("um mês sem folha de outro mês e com uma folha só: contínua, as contas e \"Uma folha\"", () => {
    const n = T.notasDoMural({ congregacao: "Boa Esperança", primeira: "69.913", ultima: "69.924", mes: "2026-11-01", total: 1, marcas: { veio: [], posterior: [], anterior: [] } });
    expect(json(n)).toEqual([
      { icone: "livro", texto: "Contínua: 69.913 a 69.924, 50 nomes por folha, sem cortar" },
      { icone: "banco", texto: "As contas: 60% para a Geral e 40% para o centro de custo de Boa Esperança; o retido não entra no relatório" },
      { icone: "qr", texto: "Uma folha: a lista, as contas, as 3 assinaturas e o QR" }
    ]);
  });
  test("uma só de outro mês (o singular) e muitas (a faixa); sem nenhuma folha no mês", () => {
    const um = T.notasDoMural({ ...base, mes: "2026-11-01", total: 2, marcas: { veio: [], posterior: ["70.164"], anterior: ["70.063"] } });
    expect(um[1].texto).toBe("A 70.164 (dezembro): só a linha “referente ao mês posterior”, sem nome e sem valor");
    expect(um[2].texto).toBe("A 70.063 somou em outubro: só a tarja “referente ao mês anterior”");
    const muitas = T.notasDoMural({ ...base, mes: "2026-01-01", total: 2, marcas: { veio: [], posterior: ["70.160", "70.161", "70.162", "70.163"], anterior: [] } });
    expect(muitas[1].texto).toBe("As 4 folhas da 70.160 à 70.163 (fevereiro): só a linha “referente ao mês posterior”, sem nome e sem valor");
    const nada = T.notasDoMural({ congregacao: "Vila Nova", primeira: null, ultima: null, mes: "2026-11-01", total: 1, marcas: { veio: [], posterior: [], anterior: [] } });
    expect(nada[0]).toEqual({ icone: "livro", texto: "Nenhuma folha neste mês: só as contas" });
  });
});
