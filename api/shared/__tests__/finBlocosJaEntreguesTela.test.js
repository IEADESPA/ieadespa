// #316: o que a TELA diz dos blocos que já estavam com as congregações (front/src/financeiro/jaEntregues.ts, blocos.ts e lotes.ts), carregada direto,
// sem os tipos, como em finLotesTela.test.js. Os avisos de antes de salvar são os do servidor (shared/finBlocos.js).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const regra = require("../finBlocos");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const numero = (n) => Number(n).toLocaleString("pt-BR");
const dataBr = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
const carregar = (arq, nomes, usa) => vm.runInNewContext(`${semTipos(arq)}\n;({ ${nomes.join(", ")} })`, { pedir: () => { throw new Error("sem servidor no teste"); }, qs: () => "", numero, dataBr, ...usa });
const B = carregar("blocos.ts", ["plural", "posicao", "tamanho", "textoFaixa", "linhaDoLivro", "recolhidasNoCelular", "caixaDaSaida", "USADA_ANTES"], {});
const L = carregar("lotes.ts", ["blocoDe", "folhaDigitada", "situacaoDoLote", "textoDoQuadro", "blocosNovos", "travaDaChegada", "trechosDaRegua", "linhasDosBlocos"], {});
const J = carregar("jaEntregues.ts", ["conferirRecibos", "linhasParaMandar", "comecoDoBloco"], { ...B, ...L });
const igual = (a, b) => expect(JSON.parse(JSON.stringify(a))).toEqual(b);
const linha = (recibo, proximo = "") => ({ recibo, proximo });

describe("as linhas: a faixa achada a partir de qualquer recibo", () => {
  test("o bloco inteiro, o começado e o último recibo", () => {
    igual(J.conferirRecibos([linha("60.180"), linha("3.001", "3.030"), linha("70150", "70150")]), [
      { faixa: { primeiraFolha: 60151, ultimaFolha: 60200 }, texto: "inteiro: os 50 em branco", erro: "" },
      { faixa: { primeiraFolha: 3001, ultimaFolha: 3050 }, texto: "começa no 3.030: 21 em branco, 29 usados antes do sistema", erro: "" },
      { faixa: { primeiraFolha: 70101, ultimaFolha: 70150 }, texto: "começa no 70.150: 1 em branco, 49 usados antes do sistema", erro: "" }
    ]);
    expect(J.comecoDoBloco({ primeiraFolha: 1, ultimaFolha: 50 }, 2)).toBe("começa no 2: 49 em branco, 1 usado antes do sistema");
  });
  test("a linha vazia não diz nada; o próximo pela metade espera a pessoa terminar de digitar", () => {
    igual(J.conferirRecibos([linha("")]), [{ faixa: null, texto: "", erro: "" }]);
    igual(J.conferirRecibos([linha("60.180", "601")])[0].erro, "");
  });
  test.each([
    ["o repetido", [linha("60.151"), linha(""), linha("60.200")], [{ recibo: 60151 }, { recibo: 60200 }], 2, (t) => t.replace("linha 2", "linha 1")],
    ["o próximo de outro bloco", [linha("60.151", "60.201")], [{ recibo: 60151, proximo: 60201 }], 0],
    ["o próximo antes do bloco", [linha("60.151", "60.150")], [{ recibo: 60151, proximo: 60150 }], 0],
    ["o recibo que não é número", [linha("abc")], [{ recibo: "abc" }], 0],
    ["o próximo que não é número", [linha("60.151", "x")], [{ recibo: 60151, proximo: "x" }], 0]
  ])("a recusa tem o texto do servidor: %s", (_n, tela, servidor, i) => {
    const t = J.conferirRecibos(tela)[i];
    expect(t.texto).toBe("");
    expect(t.erro).toBe(regra.blocosJaEntregues(servidor).erro);
  });
  test("vão ao servidor só as linhas preenchidas, com a posição de cada uma na tela", () => {
    igual(J.linhasParaMandar([linha(""), linha("60.151"), linha("3001", "3.030")]), { linhas: [{ recibo: 60151 }, { recibo: 3001, proximo: 3030 }], posicoes: [1, 2] });
  });
});

describe("as folhas, o livro e a saída", () => {
  test("o livro diz os recibos, com quem e onde o sistema começa", () => {
    const r = { tipo: "saida", bloco: 1203, congregacao: "Vila Nova", pessoa: "Rute Santos", levadoPelaArea: false, registradoPor: "João da Silva", jaEstava: true,
      folhas: { primeiraFolha: 60180, ultimaFolha: 60200 }, blocoPrimeiraFolha: 60151 };
    igual(B.linhaDoLivro(r), { titulo: "Já estava na congregação: bloco 60.151 a 60.200, com Rute Santos (Vila Nova)", detalhe: "começa no 60.180, 29 usados antes do sistema · registrou João da Silva" });
    expect(B.linhaDoLivro({ ...r, folhas: { primeiraFolha: 60151, ultimaFolha: 60200 } }).detalhe).toBe("registrou João da Silva");
    expect(B.linhaDoLivro({ ...r, jaEstava: false }).titulo).toMatch(/^Saída: bloco 1\.203, parcial/);
  });
  test("no celular, as usadas antes do sistema se recolhem como as com destino", () => {
    expect(B.recolhidasNoCelular([...Array(29).fill(B.USADA_ANTES), ...Array(21).fill(null)])).toBe(25);
  });
  test("a caixa da saída destaca a faixa das folhas, com o número do bloco ao lado", () => {
    const bloco = { numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, situacao: "na-geral", chegouEm: "2026-12-01", livres: 50 };
    igual(B.caixaDaSaida({ bloco, volta: null }, false), { negrito: "Folhas 60.151 a 60.200", texto: " (bloco 1.203, veio sozinho) · chegou em 01/12/2026 · está na Tesouraria Geral", erro: false });
  });
});

describe("o lote novo que cerca blocos que já estavam com as congregações", () => {
  const ja = [{ numero: 1201, primeiraFolha: 60051, ultimaFolha: 60100, situacao: "entregue", congregacao: "Vila Nova" }];
  const lote = (o) => ({ id: 3, serie: 2027, primeiraFolha: 60001, ultimaFolha: 60200, pedidos: 4, criados: 0, esperando: 3, pulados: 0, entregues: 0, menorFolha: 60001, maiorFolha: 60200,
    chegadas: 0, cadastro: "2027-01-05", jaEstavam: 1, ...o });
  const tudo = [{ primeiraFolha: 60001, ultimaFolha: 60200 }];
  test("a chegada da faixa inteira passa, e o que já estava não chega de novo", () => {
    expect(L.travaDaChegada(lote({}), tudo, ja)).toBe("");
    igual(L.blocosNovos(tudo, ja), [60001, 60101, 60151]);
    expect(L.travaDaChegada(lote({}), [{ primeiraFolha: 60001, ultimaFolha: 60250 }], ja)).toBe("O pedido do lote foi de 4 blocos; com estas faixas, chegariam 5: confira as faixas.");
    expect(L.travaDaChegada(lote({}), [{ primeiraFolha: 60051, ultimaFolha: 60100 }], ja)).toBe("Os blocos destas faixas já estavam com as congregações: não há bloco novo para marcar.");
  });
  test("na lista dos lotes: chegou tudo, nada a marcar, e o que já estava dito à parte", () => {
    const s = L.situacaoDoLote(lote({ criados: 3, esperando: 0, chegadas: 1 }));
    expect([s.etiqueta, s.linha, s.chegada]).toEqual(["todos chegaram", "3 chegaram · 0 entregues · 1 já estava numa congregação", false]);
  });
  test("na lista dos blocos, o que já estava aparece com onde está, e não como pulado", () => {
    const pedido = { primeiraFolha: 60001, ultimaFolha: 60200 };
    const t = L.trechosDaRegua(pedido, [{ primeiraFolha: 60001, ultimaFolha: 60050 }, ...ja]);
    igual(t.map((x) => x.tipo), ["veio", "pulado"]);
    igual(L.linhasDosBlocos(t, ja).filter((x) => x.tipo === "bloco").map((x) => x.onde), ["na Tesouraria Geral", "Vila Nova"]);
  });
  test("o quadro da lista dos blocos conta os que já estavam", () => {
    const q = { serie: 2027, primeiraFolha: 60001, ultimaFolha: 60200, blocos: 4, folhas: 200, folhasChegaram: 0, blocosChegaram: 0, folhasFaltam: 150, pulados: 0, jaEstavam: 1 };
    expect(L.textoDoQuadro(q)).toBe("Primeira folha 60.001 → o sistema numera os 4 blocos. Ainda não chegou nenhuma folha; faltam 150; 1 já estava numa congregação.");
    expect(L.textoDoQuadro({ ...q, folhasChegaram: 150, blocosChegaram: 3, folhasFaltam: 0 })).toBe("Primeira folha 60.001 → o sistema numera os 4 blocos. Chegaram 150 folhas (3 blocos); 1 já estava numa congregação.");
  });
});
