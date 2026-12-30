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
  "cruzamentoDasFaixas", "proximaFolhaCom", "linhasDosBlocos", "linhasDaTrilha", "horaDaTrilha", "travaDaChegada", "erroDaData", "textoDoQuadro"];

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
  menorFolha: 70001, maiorFolha: 80000, chegadas: 0, cadastro: "2026-01-10", jaEstavam: 0, ...o });

describe("o número da folha e do bloco (a conta do desenho)", () => {
  test("o bloco sai da primeira folha: 80.001 → 1.600, 80.051 → 1.601, 70.051 → 1.401", () => {
    expect([T.blocoDe(80001), T.blocoDe(80051), T.blocoDe(70051), T.blocoDe(90000)]).toEqual([1600, 1601, 1401, 1799]);
  });
  test.each([["80.001", 80001], ["80001", 80001], [" 1 ", 1], ["1.000.001", 1000001]])("a folha digitada %s vale %s", (v, n) => expect(T.folhaDigitada(v)).toBe(n));
  test.each(["", "0", "abc", "80,001", "8.0001", "-5", "1e3", "1234567890", "060001", "060.001", " 080001"])("%s não é folha", (v) => expect(T.folhaDigitada(v)).toBeNull());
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
    // o bloco 0 não existe (m5 do portão): o mesmo texto do servidor
    expect(T.conferirCadastro({ ano: "2027", blocos: "1", primeira: "1" }, []).aviso).toBe(regraServidor.blocosDoLote({ serie: 2027, primeiraFolha: 1, totalFolhas: 50 }).erro);
  });
  test("a folha que repete a de outro lote avisa antes de salvar (o pedido e o que veio fora dele contam)", () => {
    const lotes = [lote({ serie: 2026, primeiraFolha: 60001, ultimaFolha: 70000, menorFolha: 60001, maiorFolha: 75000 })];
    const r = T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "70001" }, lotes);
    // o texto do servidor (m2 do portão: o servidor também conta o que veio fora do pedido)
    expect(r.aviso).toBe("As folhas 70.001 a 80.000 cruzam o lote da série 2026 (60.001 a 75.000).");
    expect(r.lote).toBeNull();
    expect(T.conferirCadastro({ ano: "2027", blocos: "200", primeira: "75001" }, lotes).aviso).toBe("");
  });
});

describe("os lotes (r27, “Os lotes”), com a chegada da r28", () => {
  test("esperando a gráfica: ouro, a chegada para marcar; nada para desfazer", () => {
    igual(T.situacaoDoLote(lote({ serie: 2027, primeiraFolha: 80001, ultimaFolha: 90000 })), {
      titulo: "Lote 2027 · 200 blocos", etiqueta: "esperando a gráfica", tom: "ouro", folhas: "folhas 80.001 a 90.000 · blocos 1.600 a 1.799",
      linha: "0 chegaram · 0 entregues", chegada: true, desfazer: false, blocos: false });
  });
  test("com pulados: vermelho (a cor dos pulados da r28); o caso real já recebeu os 200 do pedido: nada mais chega (o I1 do portão)", () => {
    const s = T.situacaoDoLote(lote({ primeiraFolha: 60001, ultimaFolha: 70000, criados: 200, esperando: 0, pulados: 100, entregues: 6, chegadas: 1 }));
    expect([s.etiqueta, s.tom, s.linha, s.chegada, s.desfazer]).toEqual(["100 pulados", "verm", "200 chegaram · 6 entregues", false, false]);
    expect(T.situacaoDoLote(lote({ pulados: 1, chegadas: 1, criados: 199, esperando: 0 })).etiqueta).toBe("1 pulado");
    // só a 1ª caixa chegou (100, sem nada fora do pedido): ainda cabe o que a gráfica mandar logo depois do pedido
    expect(T.situacaoDoLote(lote({ primeiraFolha: 60001, ultimaFolha: 70000, criados: 100, esperando: 0, pulados: 100, chegadas: 1 })).chegada).toBe(true);
  });
  test("desfazer a chegada (decisão dele de 11/12/2026): só com a chegada marcada e nenhum bloco entregue", () => {
    expect(T.situacaoDoLote(lote({ primeiraFolha: 60001, ultimaFolha: 70000, criados: 200, esperando: 0, pulados: 100, entregues: 0, chegadas: 1 })).desfazer).toBe(true);
    expect(T.situacaoDoLote(lote({ criados: 200, esperando: 0, entregues: 1, chegadas: 1 })).desfazer).toBe(false);
    expect(T.situacaoDoLote(lote({})).desfazer).toBe(false);
  });
  test("\"Os blocos ›\" (#163, 15/12/2026; o m4 o tinha tirado): nos lotes que já tiveram chegada, o caminho dos blocos e da trilha", () => {
    expect(T.situacaoDoLote(lote({ criados: 200, esperando: 0, pulados: 100, chegadas: 1 })).blocos).toBe(true);
    expect(T.situacaoDoLote(lote({})).blocos).toBe(false);
  });
  test("todos chegaram: verde, sem marcar a chegada", () => {
    const s = T.situacaoDoLote(lote({ serie: 2025, primeiraFolha: 60001, ultimaFolha: 70000, criados: 200, esperando: 0, entregues: 200, chegadas: 1 }));
    expect([s.etiqueta, s.tom, s.linha, s.chegada, s.desfazer]).toEqual(["todos chegaram", "verde", "200 chegaram · 200 entregues", false, false]);
  });
});

describe("o quadro do lote na lista dos blocos (r17; m1 do portão): o pedido, o que chegou e os pulados", () => {
  const q = (o) => ({ id: 3, serie: 2026, primeiraFolha: 60001, ultimaFolha: 70000, folhasPorBloco: 50, blocos: 200, folhas: 10000, folhasChegaram: 0, blocosChegaram: 0,
    folhasFaltam: 10000, pulados: 0, jaEstavam: 0, ...o });
  test("como o desenho escreve: nada chegou, uma parte e tudo", () => {
    expect(T.textoDoQuadro(q({}))).toBe("Primeira folha 60.001 → o sistema numera os 200 blocos. Ainda não chegou nenhuma folha; faltam 10.000.");
    expect(T.textoDoQuadro(q({ folhasChegaram: 5000, blocosChegaram: 100, folhasFaltam: 5000 }))).toBe("Primeira folha 60.001 → o sistema numera os 200 blocos. Chegaram 5.000 folhas (100 blocos); faltam 5.000.");
    expect(T.textoDoQuadro(q({ folhasChegaram: 10000, blocosChegaram: 200, folhasFaltam: 0 }))).toBe("Primeira folha 60.001 → o sistema numera os 200 blocos. Chegaram as 10.000 folhas.");
  });
  test("o caso real da r28 (5.000 folhas puladas e 5.000 fora do pedido): não diz que chegaram as 10.000 do pedido", () => {
    expect(T.textoDoQuadro(q({ folhasChegaram: 10000, blocosChegaram: 200, folhasFaltam: 0, pulados: 100 })))
      .toBe("Primeira folha 60.001 → o sistema numera os 200 blocos. Chegaram 10.000 folhas (200 blocos); a gráfica pulou 100 blocos.");
    expect(T.textoDoQuadro(q({ folhasChegaram: 9950, blocosChegaram: 199, folhasFaltam: 0, pulados: 1 })))
      .toBe("Primeira folha 60.001 → o sistema numera os 200 blocos. Chegaram 9.950 folhas (199 blocos); a gráfica pulou 1 bloco.");
    expect(T.textoDoQuadro(null)).toBe("");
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
    // m5 do portão: o bloco 0 e o zero à esquerda
    expect(T.conferirFaixas([{ de: "1", ate: "50" }]).erro).toBe(servidor([{ primeiraFolha: 1, ultimaFolha: 50 }]));
    expect(T.conferirFaixas([{ de: "060001", ate: "65000" }]).erro).toBe(servidor([{ primeiraFolha: "060001", ultimaFolha: "65000" }]));
    expect(T.conferirFaixas([{ de: "60001", ate: "065.000" }]).erro).toBe(servidor([{ primeiraFolha: "60001", ultimaFolha: "065.000" }]));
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
  test("a trava do pedido (decisão dele de 11/12/2026), com o texto do servidor: antes, acima da quantidade e longe do pedido", () => {
    const fresco = lote({ primeiraFolha: 60001, ultimaFolha: 70000 });
    const servidor = (fx, antes = { chegaram: 0, chegaramNoPedido: 0 }) => {
      const v = regraServidor.faixasDaChegada(fx);
      return regraServidor.travaDoPedido({ pedido: { primeiraFolha: 60001, ultimaFolha: 70000 }, faixas: v.faixas, blocos: v.blocos, ...antes });
    };
    for (const fx of [
      [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }],
      [{ primeiraFolha: 60001, ultimaFolha: 70000 }, { primeiraFolha: 900001, ultimaFolha: 900050 }],
      [{ primeiraFolha: 60001, ultimaFolha: 110000 }],
      [{ primeiraFolha: 59001, ultimaFolha: 65000 }],
      [{ primeiraFolha: 600001, ultimaFolha: 610000 }],
      [{ primeiraFolha: 60001, ultimaFolha: 69950 }, { primeiraFolha: 900001, ultimaFolha: 900050 }]
    ]) expect(T.travaDaChegada(fresco, fx)).toBe(servidor(fx));
    expect(T.travaDaChegada(fresco, [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }])).toBe("");
    // depois da chegada do caso real: o que já chegou conta (dentro e fora do pedido)
    const chegou = lote({ primeiraFolha: 60001, ultimaFolha: 70000, criados: 100, esperando: 0, pulados: 100, chegadas: 1 });
    expect(T.travaDaChegada(chegou, [{ primeiraFolha: 70001, ultimaFolha: 75000 }])).toBe("");
    expect(T.travaDaChegada(chegou, [{ primeiraFolha: 75001, ultimaFolha: 75050 }])).toBe(servidor([{ primeiraFolha: 75001, ultimaFolha: 75050 }], { chegaram: 100, chegaramNoPedido: 100 }));
  });
  test("a 2ª remessa (o I3 da reconferência, a nota (2) da r28): os pulados da 1ª chegada entram depois, enquanto o lote não passa do pedido", () => {
    // o lote 2027 (80.001 a 90.000): a 1ª remessa trouxe 80.001 a 85.000; os 100 de depois foram pulados e agora chegam
    const metade = lote({ serie: 2027, primeiraFolha: 80001, ultimaFolha: 90000, criados: 100, esperando: 0, pulados: 100, entregues: 1, chegadas: 1 });
    const segunda = [{ primeiraFolha: 85001, ultimaFolha: 90000 }];
    const v = regraServidor.faixasDaChegada(segunda);
    expect(T.travaDaChegada(metade, segunda)).toBe("");
    expect(regraServidor.travaDoPedido({ pedido: { primeiraFolha: 80001, ultimaFolha: 90000 }, faixas: v.faixas, blocos: v.blocos, chegaram: 100, chegaramNoPedido: 100 })).toBe("");
    // no caso real da r28, os 100 de fora já ocuparam o lugar dos pulados: se os pulados viessem também, o lote passaria do pedido (o texto do servidor)
    const chegou = lote({ primeiraFolha: 60001, ultimaFolha: 70000, criados: 200, esperando: 0, pulados: 100, chegadas: 1 });
    expect(T.travaDaChegada(chegou, [{ primeiraFolha: 65001, ultimaFolha: 70000 }]))
      .toBe("O pedido do lote foi de 200 blocos; com estas faixas, chegariam 300: confira as faixas.");
    // antes de qualquer chegada, os blocos do pedido esperam a gráfica: entram
    expect(T.travaDaChegada(lote({ primeiraFolha: 60001, ultimaFolha: 70000 }), [{ primeiraFolha: 65001, ultimaFolha: 70000 }])).toBe("");
  });
  test("a data da chegada: vazia, depois de hoje e antes do cadastro do lote (o dia do cadastro vale)", () => {
    expect(T.erroDaData("", "2026-01-10", "2026-02-05")).toBe("Informe quando chegaram.");
    expect(T.erroDaData("2026-02-06", "2026-01-10", "2026-02-05")).toBe("Depois de hoje: confira a data.");
    expect(T.erroDaData("2026-01-09", "2026-01-10", "2026-02-05")).toBe("A chegada não pode ser antes do cadastro do lote (10/01/2026).");
    expect(T.erroDaData("2026-01-10", "2026-01-10", "2026-02-05")).toBe("");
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
  test("a trilha mostra a chegada desfeita (o m8 da reconferência): quem desfez, quando e as faixas que saíram; a chegada de antes da r28 sem faixas", () => {
    const trilha = [{ tipo: "cadastro", quantidade: 100, quando: "2026-01-10T12:05:00Z", por: "João da Silva", faixas: null },
      { tipo: "desfeita", quantidade: 75, quando: "2026-02-05T14:00:00Z", por: "João da Silva", faixas: "100.001 a 102.500 e 106.251 a 107.500" },
      { tipo: "desfeita", quantidade: 5, quando: "2026-02-05T14:30:00Z", por: "Rute Santos", faixas: null },
      { tipo: "chegada", quantidade: 100, quando: "2026-02-05T15:00:00Z", por: "João da Silva", faixas: "100.001 a 105.000" }];
    igual(T.linhasDaTrilha(trilha, { primeiraFolha: 100001, ultimaFolha: 105000 }, [{ tipo: "veio", primeiraFolha: 100001, ultimaFolha: 105000 }]), [
      { quando: "10/01 09h05", quem: "João da Silva", texto: " cadastrou o lote: 100 blocos, folhas 100.001 a 105.000" },
      { quando: "05/02 11h00", quem: "João da Silva", texto: " desfez a chegada: 100.001 a 102.500 e 106.251 a 107.500" },
      { quando: "05/02 11h30", quem: "Rute Santos", texto: " desfez a chegada de 5 blocos" },
      { quando: "05/02 12h00", quem: "João da Silva", texto: " confirmou a chegada: 100.001 a 105.000" }
    ]);
  });
});
