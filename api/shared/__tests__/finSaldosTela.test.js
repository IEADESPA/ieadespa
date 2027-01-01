// O saldo de cada congregação na Geral (FASE 10, Financeiro, parte 7; rodada 26, "r26-saldo-congregacoes", opção 1, com o saldo de abertura da
// rodada 27 como a 1ª linha): os textos da TELA (front/src/financeiro/saldos.ts), como o desenho escreve. O arquivo .ts é carregado direto (o Node
// tira os tipos, como em finCaixaTela.test.js), com os textos comuns de lancamentos.ts e a ida ao servidor simulada. Dados de mentira: os do desenho.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "diaComSemana"];
const NOMES = ["valorDaLinha", "tomDaLinha", "destaqueDaLinha", "saldoTexto", "subDaLista", "linhaDeBaixo", "subDoTitulo", "linhasDoCartao", "dm", "dividirLista", "textoDoResto", "comElaTexto", "chaveDaLinha", "contaDoCaixa", "comSinal"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const js = semTipos("saldos.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc });
}
const T = carregar();

const linha = (tipo, valor, o = {}) => ({ tipo, de: "2027-01-02", ate: "2027-01-08", dia: "02 a 08/01", titulo: "", detalhe: "9 Pix lançados", detalheLocal: "9 Pix lançados", valor, saldo: 0, ...o });

describe("as despesas no caixa: a conta do cartão fecha sempre (#354)", () => {
  const d = (dia, valor, fica, jeito = "COMUM") => ({ id: Number(dia.slice(8)), dia, valor, fica, jeito, tipo: "Luz", detalhe: "x", quemPaga: "GERAL" });
  const conta = (inicio, linhas, saldo) => T.contaDoCaixa({ inicio, linhas, caixa: { saldo } }).map((l) => (l.despesa ? `despesa ${l.despesa.id}: ${l.fica}` : `entrou ${l.valor}: ${l.fica}`));
  test("o que entrou entre o dia 1º e a despesa ganha a linha própria: 2.000 + 900 − 650 = 2.250", () => {
    expect(conta(200000, [d("2027-03-04", 65000, 225000)], 225000)).toEqual(["entrou 90000: 290000", "despesa 4: 225000"]);
  });
  test("sem nada no meio, só as despesas; a fixa não mexe no caixa", () => {
    expect(conta(714000, [d("2027-02-03", 694000, 20000), d("2027-02-05", 90000, 20000, "FIXA"), d("2027-02-10", 5000, 15000)], 15000)).toEqual(["despesa 3: 20000", "despesa 5: 20000", "despesa 10: 15000"]);
  });
  test("o que veio depois da última, a mais ou a menos, e o mês sem despesa também fecham no caixa de hoje", () => {
    expect(conta(100000, [d("2027-03-04", 30000, 70000)], 50000)).toEqual(["despesa 4: 70000", "entrou -20000: 50000"]);
    expect(conta(245000, [], 818000)).toEqual(["entrou 573000: 818000"]);
    expect(conta(245000, [], 245000)).toEqual([]);
  });
  test("o sinal escrito", () => { expect([T.comSinal(90000), T.comSinal(-20000)]).toEqual(["+ R$ 900,00", "− R$ 200,00"]); });
});

describe("as linhas do extrato", () => {
  test("o que entrou ou saiu: o saldo de abertura sem sinal; o Pix e a espécie com +; a parte da Geral com −; o zero, um traço", () => {
    expect(T.valorDaLinha(linha("abertura", 245000))).toBe("2.450,00");
    expect(T.valorDaLinha(linha("abertura", -32000))).toBe("− 320,00");
    expect(T.valorDaLinha(linha("pix", 214000))).toBe("+ 2.140,00");
    expect(T.valorDaLinha(linha("parte", -916200))).toBe("− 9.162,00");
    expect(T.valorDaLinha(linha("parte", 0))).toBe("—");
  });
  test("a cor: entra em verde, sai em vermelho, o saldo de abertura positivo sem cor", () => {
    expect([T.tomDaLinha(linha("pix", 1)), T.tomDaLinha(linha("parte", -1)), T.tomDaLinha(linha("abertura", 1)), T.tomDaLinha(linha("abertura", -1)),
      T.tomDaLinha(linha("parte", 0))]).toEqual(["entra", "sai", "", "sai", ""]);
  });
  test("a linha em destaque: a parte da Geral de cada repasse (no lugar do relatório que fechou do r26; decisão de 11/12/2026) e o saldo de abertura (o r27)", () => {
    expect([T.destaqueDaLinha(linha("parte", -1)), T.destaqueDaLinha(linha("abertura", 1)), T.destaqueDaLinha(linha("pix", 1)), T.destaqueDaLinha(linha("relatorio", -1))])
      .toEqual(["rel", "abr", "", ""]);
  });
  test("#159: a linha do acerto da reabertura fica em destaque como a parte da Geral, com o sinal e a cor de quem entra ou sai", () => {
    const acerto = linha("acerto", 6000, { dia: "20/02", titulo: "Acerto da reabertura de janeiro", detalhe: "o relatório refeito", detalheLocal: "o relatório refeito" });
    expect([T.destaqueDaLinha(acerto), T.valorDaLinha(acerto), T.tomDaLinha(acerto)]).toEqual(["rel", "+ 60,00", "entra"]);
    expect([T.valorDaLinha({ ...acerto, valor: -3000 }), T.tomDaLinha({ ...acerto, valor: -3000 })]).toEqual(["− 30,00", "sai"]);
    expect(T.linhaDeBaixo(acerto, "geral")).toBe("20/02 · o relatório refeito");
  });
  test("a tela: a ajuda diz que a parte da Geral sai quando a Geral confere o repasse (não mais quando o relatório fecha); a linha tem chave própria", () => {
    const tela = fs.readFileSync(path.join(PASTA, "telas", "Saldos.svelte"), "utf8");
    expect(tela).not.toMatch(/relatório fecha|Relatório fechado: sai/);
    expect(tela).toContain("Quando a Geral confere um repasse, sai só a parte da Geral dele: o resto já é da congregação.");
    expect(tela).toContain("quando a Geral confere um repasse, sai só a parte da Geral.");
    expect(tela).toContain("Repasse conferido: sai só a parte da Geral; o resto é da congregação.");
    // dois repasses aceitos no mesmo dia têm duas linhas "Espécie entregue" no mesmo dia: a chave leva o recibo (o detalhe)
    expect(tela.split("{#each e.linhas as l (chaveDaLinha(l))}").length - 1).toBe(3);
    const especie = (recibo) => T.chaveDaLinha(linha("especie", 1, { titulo: "Espécie entregue", detalhe: `recibo ${recibo}` }));
    expect(especie("2027-0001")).not.toBe(especie("2027-0002"));
    // #339: duas entradas iguais no mesmo dia (o segundo saldo anterior não é travado) têm o número do movimento
    const entrada = (id) => T.chaveDaLinha(linha("entrada", 85000, { titulo: "Saldo anterior", movimento: { id, estornado: false, estornavel: true, arquivo: null } }));
    expect([entrada(70), entrada(71)]).toEqual(["m70", "m71"]);
  });
  test("a linha de baixo: o dia e o que foi (a Geral e o celular); a congregação no notebook só o que foi (o dia tem coluna)", () => {
    expect(T.linhaDeBaixo(linha("pix", 1), "geral")).toBe("02 a 08/01 · 9 Pix lançados");
    expect(T.linhaDeBaixo(linha("especie", 1, { dia: "10/01", detalhe: "recibo 2027-0007", detalheLocal: "Rute Santos · recibo 2027-0007" }), "local"))
      .toBe("10/01 · Rute Santos · recibo 2027-0007");
    expect(T.linhaDeBaixo(linha("especie", 1, { dia: "10/01", detalhe: "recibo 2027-0007", detalheLocal: "Rute Santos · recibo 2027-0007" }), "tabela"))
      .toBe("Rute Santos · recibo 2027-0007");
  });
});

describe("os textos da lista e do alto", () => {
  test("o saldo: R$ e o sinal na frente", () => {
    expect(T.saldoTexto(929800)).toBe("R$ 9.298,00");
    expect(T.saldoTexto(-32000)).toBe("− R$ 320,00");
    expect(T.saldoTexto(0)).toBe("R$ 0,00");
  });
  test("a linha de baixo da lista no celular: a entregar; quando falta, o faltou", () => {
    expect(T.subDaLista({ falta: false, comEla: 41000, sub: "relatório em 03/12" })).toBe("a entregar 410,00");
    expect(T.subDaLista({ falta: true, comEla: 38000, sub: "faltou: cobre com a espécie" })).toBe("faltou: cobre com a espécie");
    // #159 (o M1 do portão): a folha corrigida para menos que já tinha ido à Geral deixa a espécie com ela negativa: é o que falta acertar
    expect(T.subDaLista({ falta: false, comEla: -10001, sub: "relatório em 03/12" })).toBe("falta acertar 100,01");
  });
  test("#159 (o M1 do portão): a espécie com a congregação; a negativa é o que falta acertar", () => {
    expect(T.comElaTexto(41000)).toBe("R$ 410,00");
    expect(T.comElaTexto(0)).toBe("R$ 0,00");
    expect(T.comElaTexto(-10001)).toBe("falta acertar R$ 100,01");
  });
  test("a linha de baixo do título, por nível", () => {
    expect(T.subDoTitulo({ nivel: "geral", hoje: "2026-12-03", hora: "10h40" })).toBe("como um extrato de banco, sem mês · quinta, 03/12/2026, 10h40");
    expect(T.subDoTitulo({ nivel: "area", hoje: "2026-12-03", area: "Área 2" })).toBe("Área 2 · como um extrato, sem mês · quinta, 03/12/2026");
    expect(T.subDoTitulo({ nivel: "area", hoje: "2026-12-03", area: null })).toBe("como um extrato, sem mês · quinta, 03/12/2026");
    expect(T.subDoTitulo({ nivel: "local", hoje: "2027-01-12", hora: "11h00", comAbertura: true })).toBe("o extrato começa no saldo anterior · terça, 12/01/2027, 11h00");
    // antes do saldo de abertura (o r26): como a Geral
    expect(T.subDoTitulo({ nivel: "local", hoje: "2026-12-03", hora: "11h00", comAbertura: false })).toBe("como um extrato de banco, sem mês · quinta, 03/12/2026, 11h00");
  });
});

describe("a lista: 6 à vista e o resto numa linha (o r26: \"+ 6 congregações da Área 2, com R$ 14.302,00 na Geral e nenhuma espécie a entregar\")", () => {
  const item = (id, o = {}) => ({ id, nome: `C${id}`, naGeral: 100000, comEla: 0, falta: false, obs: "", ...o });
  test("até 6, todas à vista e nada no resto", () => {
    const l = [1, 2, 3, 4, 5, 6].map((i) => item(i));
    expect(T.dividirLista(l)).toEqual({ vistas: l, resto: null });
  });
  test("mais de 6: as 6 primeiras (a ordem do servidor) e o resto somado", () => {
    const l = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => item(i, { naGeral: i * 1000 }));
    const r = T.dividirLista(l);
    expect(r.vistas.map((x) => x.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.resto).toEqual({ n: 2, naGeral: 15000, comEla: 0 });
  });
  test("a que precisa de atenção nunca fica escondida: o que falta, o relatório atrasado e a espécie parada entram, na ordem do servidor", () => {
    const l = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => item(i, i === 7 ? { naGeral: -32000, falta: true } : i === 8 ? { obs: "relatório atrasado em aberto" } : i === 9 ? { comEla: 5000 } : {}));
    const r = T.dividirLista(l);
    expect(r.vistas.map((x) => x.id)).toEqual([1, 2, 3, 7, 8, 9]);
    expect(r.resto).toEqual({ n: 3, naGeral: 300000, comEla: 0 });
  });
  test("mais de 6 precisando: todas elas à vista", () => {
    const l = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => item(i, i === 8 ? {} : { comEla: 100 }));
    const r = T.dividirLista(l);
    expect(r.vistas.map((x) => x.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(r.resto).toEqual({ n: 1, naGeral: 100000, comEla: 0 });
  });
  test("o texto do resto, como o desenho", () => {
    expect(T.textoDoResto({ n: 6, naGeral: 1430200, comEla: 0 }, "Área 2")).toBe("+ 6 congregações da Área 2, com R$ 14.302,00 na Geral e nenhuma espécie a entregar");
    expect(T.textoDoResto({ n: 1, naGeral: -5000, comEla: 0 }, "Área 1")).toBe("+ 1 congregação da Área 1, com − R$ 50,00 na Geral e nenhuma espécie a entregar");
    expect(T.textoDoResto({ n: 2, naGeral: 0, comEla: 0 }, null)).toBe("+ 2 congregações, com R$ 0,00 na Geral e nenhuma espécie a entregar");
  });
});

describe("o cartão do saldo de abertura (o r27, a tela da congregação)", () => {
  const base = { valor: 245000, arquivo: "planilha-2026-vila-nova.pdf", lancadoEm: "2027-01-05", devolvidoEm: null, estornadoEm: null };
  const VALE = [["Quanto tinha em 31/12/2026", "R$ 2.450,00"], ["Lançado pela Tesouraria Geral", "05/01"], ["O comprovante", "planilha-2026-vila-nova.pdf"]];
  test("o que vale: quanto tinha, quando foi lançado e o comprovante", () => expect(T.linhasDoCartao(base)).toEqual(VALE));
  test("o estornado e o devolvido (antes da #313) dizem quando", () => {
    expect(T.linhasDoCartao({ ...base, estornadoEm: "2027-01-08" })).toEqual([...VALE, ["Estornado pela Tesouraria Geral", "08/01"]]);
    expect(T.linhasDoCartao({ ...base, devolvidoEm: "2027-01-06" })).toEqual([...VALE, ["Devolvido à Tesouraria Geral", "06/01"]]);
  });
  test("o que ainda não começou: nada a mostrar", () => expect(T.linhasDoCartao(null)).toEqual([]));
});
