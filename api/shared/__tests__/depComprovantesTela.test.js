// A conferência dos comprovantes dos departamentos na TELA da Tesouraria Geral (#194; front/src/financeiro/comprovantesDeptos.ts): os textos do desenho
// aprovado (r39-dinheiro). Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const FONTE = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro", "comprovantesDeptos.ts");
const texto = fs.readFileSync(FONTE, "utf8");
const codigo = stripTypeScriptTypes(texto.replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const emReais = (c) => `R$ ${Math.trunc(c / 100).toLocaleString("pt-BR")},${String(c % 100).padStart(2, "0")}`;
const T = vm.runInNewContext(`${codigo}\n;({ ${[...texto.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]).join(", ")} })`, {
  emReais, mesLongo: (m) => ["janeiro", "fevereiro", "março"][Number(m.slice(5)) - 1], dia: (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`, quando: (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}, às 10h`, NIVEL: { LOCAL: "líder local", AREA: "a área" } });
const json = (x) => JSON.parse(JSON.stringify(x));

const foto = (id, x = {}) => ({ id, situacao: "PENDENTE", valor: null, valorVisto: null, motivo: null, arquivo: "pix.jpg", tipoDoArquivo: "image/jpeg", enviadoEm: "2027-03-05T22:00:00Z", conferidoEm: null, conferidoPor: null, esperado: 5000, ...x });
const parte = (x = {}) => ({ mes: "2027-02", destino: "GERAL", departamento: { id: 2, nome: "União da Mocidade", sigla: "UMADESPA" }, congregacao: { id: 12, nome: "Vila Nova" }, total: 20000, parte: 5000, conta: "25% de R$ 200,00",
  enviado: { em: "2027-03-09T22:00:00Z", por: "Lucas Moreira", nivel: "LOCAL" }, limiteDoLocal: "2027-03-10", situacao: "PENDENTE", comprovantes: [foto(1)], ...x });
const local = (x = {}) => parte({ destino: "LOCAL", parte: 15000, conta: "R$ 200,00 − R$ 50,00 da Geral", comprovantes: [foto(2, { esperado: 15000 })], ...x });

describe("os comprovantes dos departamentos na Tesouraria Geral", () => {
  test("a linha da lista: a conta, ou o local na conta da igreja, e o dia da foto; o mês só quando é outro", () => {
    expect([T.subDaLinha(parte(), "2027-02"), T.subDaLinha(local(), "2027-02"), T.subDaLinha(parte(), "2027-03")])
      .toEqual(["25% de R$ 200,00 · foto de 05/03", "o local, na conta da igreja · foto de 05/03", "25% de R$ 200,00 · foto de 05/03 · fevereiro"]);
  });
  test("o cartão aberto: de quem é, a conta, quem enviou e o que lança sozinho", () => {
    expect([T.tituloDaParte(parte(), false), T.tituloDaParte(local(), false), T.tituloDaParte(parte(), true)]).toEqual(["UMADESPA · Vila Nova · para a Geral", "UMADESPA · Vila Nova · o local, na conta", "Vila Nova · para a Geral"]);
    expect([T.contaTexto(parte()), T.contaTexto(local())]).toEqual(["R$ 50,00: 25% de R$ 200,00, a regra da UMADESPA", "R$ 150,00: R$ 200,00 − R$ 50,00 da Geral"]);
    expect(T.enviadoTexto(parte())).toBe("09/03, por Lucas Moreira, líder local");
    expect([T.lancamento(parte()), T.lancamento(local())].map(json)).toEqual([{ centro: "UMADESPA (Geral)", resto: "repasse de Vila Nova, fevereiro", valor: 5000 }, { centro: "UMADESPA · Vila Nova (local)", resto: "o saldo do local, fevereiro", valor: 15000 }]);
  });
  test("completado com outra foto, só entra o que ainda espera", () => {
    const p = parte({ parte: 8000, comprovantes: [foto(1, { situacao: "CONFERIDO", valor: 7000 }), foto(3, { esperado: 1000 })] });
    expect(T.lancamento(p).valor).toBe(1000);
    expect(json(T.esperam(p).map((k) => k.id))).toEqual([3]);
  });
  test("o aviso do que não bate: a quem vai e até quando o local corrige", () => {
    const p = parte({ congregacao: { id: 16, nome: "Monte Sião" } });
    expect(T.avisoDoNaoBate(p, "2027-03-08")).toBe("O aviso vai ao líder local, ao dirigente de Monte Sião, ao líder geral da UMADESPA e à Secretaria Geral. Até 10/03, o local corrige o relatório.");
    expect(T.avisoDoNaoBate(p, "2027-03-11")).toMatch(/O prazo do local já passou: quem confere o relatório corrige\.$/);
  });
  test("as três abas e os lançados do mês, o mais novo primeiro", () => {
    const naoBate = parte({ situacao: "NAO_BATE", comprovantes: [foto(9, { situacao: "NAO_BATE", valorVisto: 4000 })] });
    const lancado = parte({ situacao: "CONFERIDO", comprovantes: [foto(4, { situacao: "CONFERIDO", valor: 4000, conferidoEm: "2027-03-08T10:00:00Z", conferidoPor: "João da Silva" }), foto(5, { situacao: "CONFERIDO", valor: 1000, conferidoEm: "2027-03-11T10:00:00Z", conferidoPor: "João da Silva" })] });
    const d = { hoje: "2027-03-11", mes: "2027-02", fila: [parte(), local(), naoBate, parte({ mes: "2027-01" })], lancados: [lancado], numeros: { esperam: 3, naoBatem: 1, lancados: 2, nosGerais: 5000, nosLocais: 0 } };
    expect(json(T.daAba(d, "conferir", null).map((p) => T.chaveDa(p)))).toEqual(["2/12/GERAL/2027-02", "2/12/LOCAL/2027-02", "2/12/GERAL/2027-01"]);
    expect(T.daAba(d, "nao-bate", null).length).toBe(1);
    expect(T.daAba(d, "conferir", 3).length).toBe(0);
    const l = T.linhasLancadas(d, null);
    expect(json(l.map((x) => [x.quando, x.centro, x.deOnde, x.valor, x.quem]))).toEqual([["11/03", "UMADESPA (Geral)", "repasse de Vila Nova", 1000, "João da Silva"], ["08/03", "UMADESPA (Geral)", "repasse de Vila Nova", 4000, "João da Silva"]]);
    // 2 lançados e 3 do mês ainda na fila (o de janeiro não conta)
    expect(json(T.numerosDoMes(d, null))).toEqual([{ rotulo: "Conferidos", valor: "2 de 5", nota: "de fevereiro" }, { rotulo: "Lançados", valor: "R$ 50,00", nota: "R$ 50,00 na Geral, o resto nos locais" }, { rotulo: "Não bateu", valor: "1", nota: "Vila Nova", tom: "verm" }, { rotulo: "Para conferir", valor: "3", nota: "de todos os meses" }]);
  });
});
