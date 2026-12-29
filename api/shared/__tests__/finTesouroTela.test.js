// A situação do tesouro (FASE 10, Financeiro, parte 9, issue #126): os textos da TELA (front/src/financeiro/tesouro.ts), como o desenho aprovado
// escreve (rodada 21, "r21-tesouro", opção 1: a Geral e o Conselho Fiscal veem o painel dos 3 centros de custo da Geral; a congregação e a área,
// o que os 60% delas levaram a cada centro). O arquivo .ts é carregado direto (o Node tira os tipos, como em finRateioTela.test.js), com os
// textos comuns de lancamentos.ts e saldos.ts e a ida ao servidor simulada. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "diaComSemana", "nomeDoMes", "NomeDoMes"];
const NOMES = ["lerPainelTesouro", "subDoTituloTesouro", "subDoTituloTesouroDaCongregacao", "avisoDoTesouro", "botaoDoRateio", "notaDoRateioDeHoje",
  "TITULO_DA_DIVISAO_DE_HOJE", "SEM_RATEIO_HOJE", "iconeDoCentroDoTesouro", "maisHoje", "linhaDaSaidaDoTesouro", "entradasDaConvencao", "notaDaConvencao",
  "NOTA_DOS_CENTROS", "NOTA_DAS_SAIDAS"];
const chamadas = [];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = (url) => { chamadas.push(url); return Promise.resolve({ ok: false, status: 0, mensagem: "sem servidor no teste" }); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const sald = vm.runInNewContext(`${semTipos("saldos.ts")}\n;({ dm })`, { pedir, qs, ...lanc });
  const dep = vm.runInNewContext(`${semTipos("departamentos.ts")}\n;({ valorComSinal })`, { pedir, qs, ...lanc, ...sald });
  const js = semTipos("tesouro.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc, ...sald, ...dep });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));
const c = (reais) => Math.round(reais * 100);
const P = { presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 };

describe("a Geral e o Conselho Fiscal: o painel", () => {
  test("pede o painel ao servidor", () => {
    chamadas.length = 0;
    void T.lerPainelTesouro();
    expect(chamadas).toEqual(["/financeiro/tesouro"]);
  });
  test("o subtítulo: o dia, a hora e de que centros se fala", () => {
    expect(T.subDoTituloTesouro("2026-11-20", "16h40")).toBe("sexta, 20/11/2026, às 16h40 · os centros de custo da Geral");
  });
  test("o botão do alto: o rateio de hoje; sem rateio hoje, fazer o rateio", () => {
    expect([T.botaoDoRateio(true), T.botaoDoRateio(false)]).toEqual(["Ver o rateio de hoje", "Fazer o rateio"]);
  });
  test("o cartão \"O rateio de hoje\": o número (e quantos mais houve hoje), o título da divisão e o vazio", () => {
    expect(T.notaDoRateioDeHoje({ numero: "R-2026-0412", quantos: 1 })).toBe("nº R-2026-0412");
    expect(T.notaDoRateioDeHoje({ numero: "R-2026-0414", quantos: 3 })).toBe("nº R-2026-0414 e mais 2");
    expect(T.TITULO_DA_DIVISAO_DE_HOJE).toBe("Entrou: os 60% da Geral");
    expect(T.SEM_RATEIO_HOJE).toBe("Nenhum rateio hoje: o que entra nos centros de custo vem do rateio dos 60%.");
  });
  test("as notas dos quadros", () => {
    expect([T.NOTA_DAS_SAIDAS, T.NOTA_DOS_CENTROS]).toEqual(["de cada centro de custo", "o saldo e o que entrou hoje"]);
    expect(T.notaDaConvencao("2026-11-01")).toBe("hoje e em novembro");
  });
  test("o ícone de cada centro (o Presidente, o Tesouro Geral, a Convenção), para os 3 códigos do servidor", () => {
    expect(require("../finTesouro").CODIGOS.map((x) => T.iconeDoCentroDoTesouro(x))).toEqual(["pessoa", "banco", "igreja"]);
    expect(T.iconeDoCentroDoTesouro("OUTRO")).toBe("pessoa");
  });
  test("o que entrou hoje, ao lado do nome", () => {
    expect(T.maisHoje(c(4712.58))).toBe("+ R$ 4.712,58 hoje");
  });
  test("cada saída de hoje: o que foi pago, o centro e o valor (a estornada fica riscada)", () => {
    expect(json(T.linhaDaSaidaDoTesouro({ id: 1, codigo: "GERAL_TESOURO", centro: "Tesouro Geral", valor: -c(780), descricao: "Energia da Sede administrativa", estornado: false })))
      .toEqual({ titulo: "Energia da Sede administrativa", sub: "Tesouro Geral", valor: "− 780,00", estornado: false });
    expect(json(T.linhaDaSaidaDoTesouro({ id: 2, codigo: "GERAL_CONVENCAO", centro: "Convenção", valor: -c(50), descricao: "tarifa", estornado: true })))
      .toEqual({ titulo: "tarifa", sub: "Convenção · estornada", valor: "− 50,00", estornado: true });
  });
  test("a Convenção: as duas entradas, o que entrou hoje e no mês", () => {
    const conv = { fundo: { hoje: c(1745.4), mes: c(4312.4) }, dizimoPastor: { hoje: c(523.62), mes: c(1293.72) } };
    expect(json(T.entradasDaConvencao(conv, P))).toEqual([
      { chave: "fundo", rotulo: "Fundo convencional", sub: "10% dos 60% da Geral, pelo rateio", hoje: c(1745.4), mes: c(4312.4) },
      { chave: "dizimo", rotulo: "Dízimo do pastor", sub: "10% dos 30% do Presidente", hoje: c(523.62), mes: c(1293.72) }
    ]);
    expect(json(T.entradasDaConvencao(conv, { presidente: 25, tesouro: 60, convencao: 15, dizimoPastor: 12 })).map((x) => x.sub))
      .toEqual(["15% dos 60% da Geral, pelo rateio", "12% dos 25% do Presidente"]);
  });
});

describe("a congregação e a área: o que os 60% delas levaram a cada centro", () => {
  test("o subtítulo", () => {
    expect(T.subDoTituloTesouroDaCongregacao({ nivel: "local", nome: "Vila Nova" })).toBe("Vila Nova · os centros de custo da Geral");
    expect(T.subDoTituloTesouroDaCongregacao({ nivel: "area", nome: "Área 2" })).toBe("Área 2 · os centros de custo da Geral");
    expect(T.subDoTituloTesouroDaCongregacao({ nivel: "local", nome: null })).toBe("A sua congregação · os centros de custo da Geral");
    expect(T.subDoTituloTesouroDaCongregacao({ nivel: "area", nome: null })).toBe("A área · os centros de custo da Geral");
  });
  test("o aviso, no mês que aparece", () => {
    expect(json(T.avisoDoTesouro({ nivel: "local", nome: "Vila Nova", mes: "2026-11-01" }))).toEqual({
      forte: "O tesouro mostra os centros de custo da Tesouraria Geral.",
      resto: " Aqui você vê o que os 60% de Vila Nova levaram a cada um em novembro. Os 40% de Vila Nova são o repasse à congregação: estão em Repasses."
    });
    expect(json(T.avisoDoTesouro({ nivel: "area", nome: "Área 2", mes: "2026-10-01" }))).toEqual({
      forte: "O tesouro mostra os centros de custo da Tesouraria Geral.",
      resto: " Aqui a área vê o que os 60% das suas congregações levaram a cada centro de custo em outubro."
    });
    expect(T.avisoDoTesouro({ nivel: "local", nome: null, mes: "2026-11-01" }).resto)
      .toBe(" Aqui você vê o que os 60% da sua congregação levaram a cada um em novembro. Os 40% da sua congregação são o repasse a ela: estão em Repasses.");
  });
});
