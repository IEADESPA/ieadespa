// #316: o que a TELA diz do bloco entregue pela metade (front/src/financeiro/blocos.ts), carregada direto, sem os tipos, como em finLotesTela.test.js.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const numero = (n) => Number(n).toLocaleString("pt-BR");
const dataBr = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
const carregar = (arq, nomes, usa) => vm.runInNewContext(`${semTipos(arq)}\n;({ ${nomes.join(", ")} })`, { pedir: () => { throw new Error("sem servidor no teste"); }, qs: () => "", numero, dataBr, ...usa });
const B = carregar("blocos.ts", ["plural", "posicao", "tamanho", "textoFaixa", "linhaDoLivro", "recolhidasNoCelular", "caixaDaSaida", "usadasAntes", "USADA_ANTES"], {});
const igual = (a, b) => expect(JSON.parse(JSON.stringify(a))).toEqual(b);

describe("as folhas, o livro e a saída", () => {
  test("o livro diz que saiu pela metade e onde o sistema começa", () => {
    const r = { tipo: "saida", bloco: 1203, congregacao: "Vila Nova", pessoa: "Rute Santos", levadoPelaArea: false, registradoPor: "João da Silva", pelaMetade: true,
      folhas: { primeiraFolha: 60180, ultimaFolha: 60200 }, blocoPrimeiraFolha: 60151 };
    igual(B.linhaDoLivro(r), { titulo: "Saída: bloco 60.151 a 60.200, pela metade, entregue a Rute Santos (Vila Nova)",
      detalhe: "começa no 60.180, 29 folhas já usadas antes do sistema · registrou João da Silva · Tesouraria Geral" });
    expect(B.linhaDoLivro({ ...r, pelaMetade: false }).titulo).toMatch(/^Saída: bloco 60\.151 a 60\.200, parcial/);
  });
  test("no celular, as usadas antes do sistema se recolhem como as com destino", () => {
    expect(B.recolhidasNoCelular([...Array(29).fill(B.USADA_ANTES), ...Array(21).fill(null)])).toBe(25);
  });
  test("a caixa da saída: o primeiro do bloco é o bloco inteiro; o do meio, pela metade, com quantas já foram usadas", () => {
    const bloco = { numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, situacao: "na-geral", chegouEm: "2026-12-01", livres: 50 };
    igual(B.caixaDaSaida({ bloco, volta: null }, 60151, false), { negrito: "Bloco 60.151 a 60.200", texto: " (veio sozinho) · chegou em 01/12/2026 · está na Tesouraria Geral", erro: false });
    igual(B.caixaDaSaida({ bloco, volta: null }, 60180, false),
      { negrito: "Bloco 60.151 a 60.200, pela metade", texto: ": começa no 60.180; 29 folhas já usadas antes do sistema · está na Tesouraria Geral", erro: false });
    expect(B.caixaDaSaida({ bloco, volta: null }, 60152, true).texto).toBe(": começa no 60.152; 1 folha já usada antes do sistema · na Tesouraria Geral");
    expect(B.caixaDaSaida({ bloco: { ...bloco, chegouEm: null }, volta: null }, 60180, false).texto).toBe("O bloco 60.151 a 60.200 ainda não chegou da gráfica: marque a chegada dele no lote.");
  });
});
