// O lote da gráfica e a chegada com os números pulados (#155; rodadas 27, "r27-lote-grafica", e 28, "r28-lote-chegada", aprovadas sem mudança): os
// textos e as contas da TELA (front/src/financeiro/lotes.ts), como o desenho escreve. O arquivo .ts é carregado direto (o Node tira os tipos, como em
// finRepassesTela.test.js), com a ida ao servidor simulada. As mensagens de recusa são as mesmas do servidor (shared/finBlocos.js): a tela avisa
// antes de salvar e o servidor confere de novo.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const regraServidor = require("../finBlocos");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES = ["blocoDe", "folhaDigitada", "conferirCadastro", "contaDoCadastro", "situacaoDoLote", "conferirFaixas", "trechosDaRegua", "avisoDosPulados",
  "cruzamentoDasFaixas", "proximaFolhaCom", "linhasDosBlocos", "linhasDaTrilha", "horaDaTrilha"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const numero = (n) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("pt-BR") : "0");
  const js = semTipos("lotes.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, numero });
}
const T = carregar();
const igual = (a, b) => expect(JSON.parse(JSON.stringify(a))).toEqual(b);

// como o servidor conta (LINHA_DO_LOTE): "criados" são os blocos que chegaram (os que vieram de verdade, r28); "esperando", os que existem e ainda não chegaram
const lote = (o) => ({ id: 3, serie: 2026, primeiraFolha: 70001, ultimaFolha: 80000, pedidos: 200, criados: 0, esperando: 200, pulados: 0, entregues: 0,
  menorFolha: 70001, maiorFolha: 80000, chegadas: 0, ...o });

describe("o número da folha e do bloco (a conta do desenho)", () => {
  test("o bloco sai da primeira folha: 80.001 → 1.600, 80.051 → 1.601, 70.051 → 1.401", () => {
    expect([T.blocoDe(80001), T.blocoDe(80051), T.blocoDe(70051), T.blocoDe(90000)]).toEqual([1600, 1601, 1401, 1799]);
  });
  test.each([["80.001", 80001], ["80001", 80001], [" 1 ", 1], ["1.000.001", 1000001]])("a folha digitada %s vale %s", (v, n) => expect(T.folhaDigitada(v)).toBe(n));
  test.each(["", "0", "abc", "80,001", "8.0001", "-5", "1e3", "1234567890"])("%s não é folha", (v) => expect(T.folhaDigitada(v)).toBeNull());
});

describe("cadastrar o lote (r27): os três campos e a conta que o sistema faz", () => {
  test("o lote de 2027 do desenho: 200 blocos da 80.001 → folhas 80.001 a 90.000, blocos 1.600 a 1.799", () => {
    const r = T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "80.001" }, []);
    igual(r, { aviso: "", lote: { serie: 2027, blocos: 200, primeiraFolha: 80001, ultimaFolha: 90000 } });
    igual(T.contaDoCadastro(r.lote), {
      folhas: 10000, faixaFolhas: "80.001 a 90.000", faixaBlocos: "1.600 a 1.799",
      primeiros: [{ numero: 1600, folhas: "80.001 a 80.050" }, { numero: 1601, folhas: "80.051 a 80.100" }, { numero: 1602, folhas: "80.101 a 80.150" }],
      meio: 196, ultimo: { numero: 1799, folhas: "89.951 a 90.000" }
    });
  });
  test("um lote pequeno mostra todos os blocos, sem o “um depois do outro”", () => {
    const c = T.contaDoCadastro({ serie: 2027, blocos: 2, primeiraFolha: 1, ultimaFolha: 100 });
    expect(c.primeiros).toHaveLength(2);
    expect([c.meio, c.ultimo]).toEqual([0, null]);
  });
  test("incompleto: sem aviso e sem lote; os avisos antes de salvar, com o texto do servidor", () => {
    igual(T.conferirCadastro({ ano: "2027", blocos: "", primeira: "80001" }, []), { aviso: "", lote: null });
    igual(T.conferirCadastro({ ano: "", blocos: "200", primeira: "80001" }, []), { aviso: "", lote: null });
    expect(T.conferirCadastro({ ano: "27", blocos: "200", primeira: "80001" }, []).aviso).toBe("O ano é a série do lote: por exemplo, 2027.");
    expect(T.conferirCadastro({ ano: "2027", blocos: "0", primeira: "80001" }, []).aviso).toBe("Quantos blocos: de 1 a 1.000 num lote.");
    expect(T.conferirCadastro({ ano: "2027", blocos: "1001", primeira: "80001" }, []).aviso).toBe("Quantos blocos: de 1 a 1.000 num lote.");
    expect(T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "abc" }, []).aviso).toBe("Confira o número da primeira folha.");
    const torta = T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "70000" }, []);
    expect(torta.aviso).toBe(regraServidor.blocosDoLote({ serie: 2027, primeiraFolha: 70000, totalFolhas: 10000 }).erro);
    expect(torta.lote).toBeNull();
  });
  test("a folha que repete a de outro lote avisa antes de salvar (o pedido e o que veio fora dele contam)", () => {
    const lotes = [lote({ serie: 2026, primeiraFolha: 60001, ultimaFolha: 70000, menorFolha: 60001, maiorFolha: 75000 })];
    const r = T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "70001" }, lotes);
    expect(r.aviso).toBe("As folhas 70.001 a 80.000 cruzam o lote 2026 (60.001 a 75.000): uma folha nunca repete de um lote para outro.");
    expect(r.lote).toBeNull();
    expect(T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "75001" }, lotes).aviso).toBe("");
  });
});

describe("os lotes (r27, “Os lotes”), com a chegada da r28", () => {
  test("esperando a gráfica: ouro, a chegada para marcar; nada para ver ainda", () => {
    igual(T.situacaoDoLote(lote({ serie: 2027, primeiraFolha: 80001, ultimaFolha: 90000 })), {
      titulo: "Lote 2027 · 200 blocos", etiqueta: "esperando a gráfica", tom: "ouro", folhas: "folhas 80.001 a 90.000 · blocos 1.600 a 1.799",
      linha: "0 chegaram · 0 entregues", chegada: true });
  });
  test("com pulados: vermelho (a cor dos pulados da r28)", () => {
    const s = T.situacaoDoLote(lote({ primeiraFolha: 60001, ultimaFolha: 70000, criados: 200, esperando: 0, pulados: 100, entregues: 6, chegadas: 1 }));
    expect([s.etiqueta, s.tom, s.linha, s.chegada]).toEqual(["100 pulados", "verm", "200 chegaram · 6 entregues", true]);
    expect(T.situacaoDoLote(lote({ pulados: 1, chegadas: 1, criados: 199, esperando: 0 })).etiqueta).toBe("1 pulado");
  });
  test("todos chegaram: verde, sem marcar a chegada", () => {
    const s = T.situacaoDoLote(lote({ serie: 2025, primeiraFolha: 60001, ultimaFolha: 70000, criados: 200, esperando: 0, entregues: 200, chegadas: 1 }));
    expect([s.etiqueta, s.tom, s.linha, s.chegada]).toEqual(["todos chegaram", "verde", "200 chegaram · 200 entregues", false]);
  });
});

describe("a chegada (r28): as faixas que vieram de verdade", () => {
  const caso = [{ de: "60.001", ate: "65.000" }, { de: "70001", ate: "75000" }];
  test("o caso real: duas faixas em ordem; a linha vazia não conta", () => {
    igual(T.conferirFaixas([...caso, { de: "", ate: "" }]), { erro: "", faixas: [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }] });
    igual(T.conferirFaixas([{ de: "", ate: "" }]), { erro: "", faixas: [] });
  });
  test("os avisos são os do servidor (antes de salvar)", () => {
    const servidor = (fx) => regraServidor.faixasDaChegada(fx).erro;
    expect(T.conferirFaixas([{ de: "70000", ate: "75000" }]).erro).toBe(servidor([{ primeiraFolha: 70000, ultimaFolha: 75000 }]));
    expect(T.conferirFaixas([{ de: "60001", ate: "64999" }]).erro).toBe(servidor([{ primeiraFolha: 60001, ultimaFolha: 64999 }]));
    expect(T.conferirFaixas([{ de: "65001", ate: "60000" }]).erro).toBe(servidor([{ primeiraFolha: 65001, ultimaFolha: 60000 }]));
    expect(T.conferirFaixas([{ de: "60001", ate: "65000" }, { de: "64951", ate: "66000" }]).erro)
      .toBe(servidor([{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 64951, ultimaFolha: 66000 }]));
    expect(T.conferirFaixas([{ de: "60001", ate: "" }]).erro).toBe(servidor([{ primeiraFolha: 60001, ultimaFolha: "" }]));
    expect(T.conferirFaixas([{ de: "51", ate: "50100" }]).erro).toBe(servidor([{ primeiraFolha: 51, ultimaFolha: 50100 }]));
  });
  test("nada vem preenchido (I1 do portão; a r28: “digite o que veio”): a faixa começa vazia e o botão só liga com o que se digitou", () => {
    const tela = fs.readFileSync(path.join(PASTA, "telas", "blocos", "LoteChegada.svelte"), "utf8");
    expect(tela).toMatch(/let linhas = \$state<LinhaFaixa\[\]>\(\[\{ de: "", ate: "" \}\]\);/);
    // a leitura do lote não mexe nas faixas (antes, ela punha o pedido inteiro ou o 1º trecho pulado): só digitar e "+ outra faixa" mudam
    expect(tela.match(/linhas = /g)).toHaveLength(3);
    expect(tela).not.toMatch(/faixaInicial/);
    expect(fs.readFileSync(path.join(PASTA, "lotes.ts"), "utf8")).not.toMatch(/faixaInicial/);
    // sem faixa, nada para confirmar: a régua e o botão dependem só do que se digitou
    igual(T.conferirFaixas([{ de: "", ate: "" }]), { erro: "", faixas: [] });
  });
  test("a régua do caso real: veio (verde), pulados (vermelho) e veio fora do pedido (azul)", () => {
    const pedido = { primeiraFolha: 60001, ultimaFolha: 70000 };
    igual(T.trechosDaRegua(pedido, [{ primeiraFolha: 70001, ultimaFolha: 75000 }, { primeiraFolha: 60001, ultimaFolha: 65000 }]), [
      { tipo: "veio", primeiraFolha: 60001, ultimaFolha: 65000 }, { tipo: "pulado", primeiraFolha: 65001, ultimaFolha: 70000 }, { tipo: "fora", primeiraFolha: 70001, ultimaFolha: 75000 }]);
    // tudo veio: um trecho só; o que veio colado ao que já tinha chegado se junta
    igual(T.trechosDaRegua(pedido, [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 65001, ultimaFolha: 70000 }]), [{ tipo: "veio", primeiraFolha: 60001, ultimaFolha: 70000 }]);
    // nada ainda: o pedido inteiro pulado; o que veio antes do pedido também é fora
    igual(T.trechosDaRegua(pedido, []), [{ tipo: "pulado", primeiraFolha: 60001, ultimaFolha: 70000 }]);
    igual(T.trechosDaRegua(pedido, [{ primeiraFolha: 59001, ultimaFolha: 62000 }]), [
      { tipo: "fora", primeiraFolha: 59001, ultimaFolha: 60000 }, { tipo: "veio", primeiraFolha: 60001, ultimaFolha: 62000 }, { tipo: "pulado", primeiraFolha: 62001, ultimaFolha: 70000 }]);
  });
  test("o aviso dos pulados, como o desenho escreve (notebook e celular)", () => {
    const trechos = T.trechosDaRegua({ primeiraFolha: 60001, ultimaFolha: 70000 }, [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }]);
    igual(T.avisoDosPulados(trechos), {
      titulo: "Pulados: da 65.001 à 70.000.",
      texto: "5.000 folhas, os blocos 1.300 a 1.399: estavam no pedido e não vieram. Esses blocos não são criados, e nenhuma folha deles é aceita num lançamento.",
      textoCelular: "Os blocos 1.300 a 1.399 não são criados.", blocos: "1.300 a 1.399", folhas: 5000
    });
    expect(T.avisoDosPulados([{ tipo: "veio", primeiraFolha: 1, ultimaFolha: 50 }])).toBeNull();
    const dois = T.avisoDosPulados([{ tipo: "pulado", primeiraFolha: 1, ultimaFolha: 50 }, { tipo: "veio", primeiraFolha: 51, ultimaFolha: 100 }, { tipo: "pulado", primeiraFolha: 101, ultimaFolha: 200 }]);
    expect([dois.titulo, dois.blocos, dois.textoCelular]).toEqual(["Pulados: da 1 à 50 e da 101 à 200.", "0 e 2 a 3", "Os blocos 0 e 2 a 3 não são criados."]);
  });
  test("o que a faixa cruza: o bloco que já chegou neste lote e o pedido de outro lote", () => {
    const ilhas = [{ primeiraFolha: 60001, ultimaFolha: 65000, chegou: true }, { primeiraFolha: 65001, ultimaFolha: 70000, chegou: false }];
    const lotes = [lote({ id: 3, primeiraFolha: 60001, ultimaFolha: 70000 }), lote({ id: 4, serie: 2027, primeiraFolha: 75001, ultimaFolha: 85000 })];
    expect(T.cruzamentoDasFaixas([{ primeiraFolha: 64951, ultimaFolha: 70000 }], 3, ilhas, lotes)).toBe("O bloco 1.299 já tinha chegado: confira as faixas.");
    expect(T.cruzamentoDasFaixas([{ primeiraFolha: 65001, ultimaFolha: 70000 }, { primeiraFolha: 70001, ultimaFolha: 76000 }], 3, ilhas, lotes))
      .toBe("As folhas 70.001 a 76.000 cruzam o lote da série 2027: uma folha nunca repete de um lote para outro.");
    expect(T.cruzamentoDasFaixas([{ primeiraFolha: 65001, ultimaFolha: 75000 }], 3, ilhas, lotes)).toBe("");
  });
  test("o próximo lote começa depois da maior folha, contando o que veio fora do pedido", () => {
    expect(T.proximaFolhaCom(70001, [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }])).toBe(75001);
    expect(T.proximaFolhaCom(90001, [{ primeiraFolha: 60001, ultimaFolha: 65000 }])).toBe(90001);
  });
});

describe("depois de confirmar (r28, “os blocos que vieram”)", () => {
  const trechos = [{ tipo: "veio", primeiraFolha: 60001, ultimaFolha: 65000 }, { tipo: "pulado", primeiraFolha: 65001, ultimaFolha: 70000 },
    { tipo: "fora", primeiraFolha: 70001, ultimaFolha: 75000 }];
  const borda = [1200, 1201, 1298, 1299, 1400, 1401, 1498, 1499].map((n) => ({ numero: n, primeiraFolha: n * 50 + 1, ultimaFolha: n * 50 + 50, situacao: "na-geral", congregacao: null }));
  test("a lista do desenho: 98 antes, os dois junto do pulo, o pulo em vermelho, os dois depois e 98 depois", () => {
    igual(T.linhasDosBlocos(trechos, borda), [
      { tipo: "mais", texto: "+ 98 blocos antes (1.200 a 1.297)" },
      { tipo: "bloco", numero: 1298, folhas: "64.901 a 64.950", onde: "na Tesouraria Geral" },
      { tipo: "bloco", numero: 1299, folhas: "64.951 a 65.000", onde: "na Tesouraria Geral" },
      { tipo: "pulo", titulo: "Pulados pela gráfica: blocos 1.300 a 1.399", texto: "folhas 65.001 a 70.000 · não existem" },
      { tipo: "bloco", numero: 1400, folhas: "70.001 a 70.050", onde: "na Tesouraria Geral" },
      { tipo: "bloco", numero: 1401, folhas: "70.051 a 70.100", onde: "na Tesouraria Geral" },
      { tipo: "mais", texto: "+ 98 blocos depois (1.402 a 1.499)" }
    ]);
  });
  test("sem pulo: uma linha só; o bloco que saiu mostra com quem está", () => {
    igual(T.linhasDosBlocos([{ tipo: "veio", primeiraFolha: 80001, ultimaFolha: 90000 }], []), [{ tipo: "mais", texto: "200 blocos, do 1.600 ao 1.799" }]);
    const b = [{ numero: 1, primeiraFolha: 51, ultimaFolha: 100, situacao: "entregue", congregacao: "Vila Nova" }, { numero: 3, primeiraFolha: 151, ultimaFolha: 200, situacao: "devolvido", congregacao: "Vila Nova" }];
    const l = T.linhasDosBlocos([{ tipo: "veio", primeiraFolha: 51, ultimaFolha: 100 }, { tipo: "pulado", primeiraFolha: 101, ultimaFolha: 150 }, { tipo: "veio", primeiraFolha: 151, ultimaFolha: 200 }], b);
    expect(l.filter((x) => x.tipo === "bloco").map((x) => x.onde)).toEqual(["Vila Nova", "devolvido"]);
    expect(l.filter((x) => x.tipo === "mais")).toEqual([]);
  });
  test("a trilha do lote: quem cadastrou, quem confirmou a chegada e os pulados (a hora de Belém)", () => {
    expect(T.horaDaTrilha("2026-01-10T12:05:00Z")).toBe("10/01 09h05");
    const trilha = [{ tipo: "cadastro", quantidade: 200, quando: "2026-01-10T12:05:00Z", por: "João da Silva", faixas: null },
      { tipo: "chegada", quantidade: 200, quando: "2026-02-05T13:20:00Z", por: "João da Silva", faixas: "60.001 a 65.000 e 70.001 a 75.000" },
      { tipo: "chegada", quantidade: 5, quando: "2026-02-06T13:20:00Z", por: "", faixas: null }];
    igual(T.linhasDaTrilha(trilha, { primeiraFolha: 60001, ultimaFolha: 70000 }, trechos), [
      { quando: "10/01 09h05", quem: "João da Silva", texto: " cadastrou o lote: 200 blocos, folhas 60.001 a 70.000" },
      { quando: "05/02 10h20", quem: "João da Silva", texto: " confirmou a chegada: 60.001 a 65.000 e 70.001 a 75.000" },
      { quando: "06/02 10h20", quem: "", texto: "Chegaram 5 blocos, em ordem" },
      { quando: "06/02 10h20", quem: "", texto: "Pulados: 65.001 a 70.000 (blocos 1.300 a 1.399), não criados" }
    ]);
  });
});
