// "Minhas contribuições" (FASE 10, Financeiro, parte 11a, issue #134): os textos da TELA do membro (front/src/membros/minha-vida/contribuicoes.ts),
// como o desenho aprovado escreve (rodada 37, "r37-contribuicoes", opção 1: janeiro fechado, fevereiro aberto e a página do Pix). O servidor manda os
// recibos mês a mês (shared/finContribuicoes.js); a tela escreve o nome de cada um, a linha do recibo, a situação do mês, os números do alto e o Pix
// não confirmado. O arquivo .ts é carregado direto (o Node tira os tipos), com o emReais e o numeroPapel de meusDizimos.ts e a ida ao servidor simulada.
// Dados de mentira (a Márcia Alves, de Vila Nova, como no desenho).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "membros", "minha-vida");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_PIX = ["emReais", "numeroPapel"];
const NOMES = ["lerContribuicoes", "nomeDoMes", "NomeDoMes", "diaCurto", "rotuloDoRecibo", "notaDoRecibo", "linhaDoRecibo", "iconeDoRecibo", "rotuloDoMes", "situacaoDoMes",
  "rodapeDoMes", "periodoDoAno", "numerosDoAlto", "anosDosMeses", "mesInicial", "rotuloDoPix", "linhaDoPix", "fatosDoNaoConfirmado", "notaDoNaoConfirmado", "subtituloDaPagina",
  "subtituloDoPix", "avisoDoPix", "NOTA_ANTIGO", "NOTA_CULTO", "VAZIO_ANTES"];
const chamadas = [];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = (url, opcoes) => { chamadas.push(opcoes ? [url, JSON.parse(JSON.stringify(opcoes))] : url); return Promise.resolve({ ok: false, status: 0, mensagem: "sem servidor" }); };
  const doPix = vm.runInNewContext(`${semTipos("meusDizimos.ts")}\n;({ ${NOMES_PIX.join(", ")} })`, { pedir, Intl, Date });
  const js = semTipos("contribuicoes.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, ...doPix });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));

const rec = (extra) => ({ id: 1, dia: "2027-01-05", referente: "ESTE_MES", mesSoma: "2027-01", tipo: "DIZIMO", forma: "ESPECIE", valor: 32000, dizimo: 30000, voluntaria: 2000,
  folha: 70064, bloco: 1401, pixInformado: false, ...extra });
const JAN = { mes: "2027-01", fechadoEm: "2027-02-17", total: 68000, recibos: [rec(), rec({ id: 2, dia: "2027-01-15", forma: "PIX", valor: 20000, dizimo: 20000, voluntaria: 0, folha: 70131, bloco: 1402, pixInformado: true }),
  rec({ id: 3, dia: "2027-01-28", valor: 16000, dizimo: 16000, voluntaria: 0, folha: 70198, bloco: 1403 })], pix: [] };
const FEV = { mes: "2027-02", fechadoEm: null, total: 34000, recibos: [rec({ id: 4, dia: "2027-01-30", referente: "MES_POSTERIOR", mesSoma: "2027-02", valor: 30000, dizimo: 30000, voluntaria: 0, folha: 70205, bloco: 1404 }),
  rec({ id: 5, dia: "2027-02-10", tipo: "OFERTA_VOLUNTARIA", valor: 4000, dizimo: 4000, voluntaria: 0, folha: 70251, bloco: 1405 })], pix: [{ id: 9, valor: 20000, pixEm: "2027-02-14T20:05" }] };
const RESPOSTA = { sucesso: true, inicio: "2027-01-01", hoje: "2027-02-22", comecou: true, ano: 2027, noAno: { total: 102000, recibos: 5, ate: "2027-02" }, esperando: 1,
  meses: [FEV, JAN], naoConfirmados: [], congregacao: "Vila Nova", sexo: "F", conta: "Conta geral da Igreja (Pix pelo CNPJ)" };

describe("a ida ao servidor", () => {
  test("a rota do membro, com a matrícula escapada", async () => {
    chamadas.length = 0;
    await T.lerContribuicoes("700/501");
    expect(chamadas).toEqual(["/minhas-contribuicoes/700%2F501"]);
  });
});

describe("os recibos (o desenho: \"Os recibos de janeiro\" e \"Os recibos de fevereiro\")", () => {
  test("o nome de cada recibo, como no desenho", () => {
    expect(T.rotuloDoRecibo(JAN.recibos[0])).toBe("Dízimo e oferta voluntária");
    expect(T.rotuloDoRecibo(JAN.recibos[1])).toBe("Dízimo por Pix");
    expect(T.rotuloDoRecibo(JAN.recibos[2])).toBe("Dízimo");
    expect(T.rotuloDoRecibo(FEV.recibos[0])).toBe("Dízimo de fevereiro, entregue em janeiro");
    expect(T.rotuloDoRecibo(FEV.recibos[1])).toBe("Oferta voluntária");
  });
  test("os outros casos seguem a mesma conta (por Pix; do mês que vem)", () => {
    expect(T.rotuloDoRecibo(rec({ forma: "PIX" }))).toBe("Dízimo e oferta voluntária por Pix");
    expect(T.rotuloDoRecibo(rec({ tipo: "OFERTA_VOLUNTARIA", voluntaria: 0, referente: "MES_POSTERIOR", dia: "2027-12-30", mesSoma: "2028-01" })))
      .toBe("Oferta voluntária de janeiro, entregue em dezembro");
  });
  test("a linha: o dia, o número do recibo e o bloco; a nota só no notebook", () => {
    expect(T.linhaDoRecibo(JAN.recibos[0], false)).toBe("05/01 · recibo nº 70.064 · bloco 1.401");
    expect(T.linhaDoRecibo(JAN.recibos[1], false)).toBe("15/01 · recibo nº 70.131 · bloco 1.402 · o Pix que você informou, ligado a este recibo");
    expect(T.linhaDoRecibo(JAN.recibos[1], true)).toBe("15/01 · recibo nº 70.131 · bloco 1.402");
    expect(T.linhaDoRecibo(FEV.recibos[0], false)).toBe("30/01 · recibo nº 70.205 · bloco 1.404 · mês posterior: soma em fevereiro");
    expect(T.linhaDoRecibo(rec({ bloco: null }), false)).toBe("05/01 · recibo nº 70.064");
  });
  test("a nota junta o Pix e o mês posterior quando são os dois", () => {
    expect(T.notaDoRecibo(rec({ pixInformado: true, referente: "MES_POSTERIOR", mesSoma: "2027-02" }))).toBe("o Pix que você informou, ligado a este recibo · mês posterior: soma em fevereiro");
    expect(T.notaDoRecibo(rec())).toBe("");
  });
  test("o ícone: o celular para o Pix, o recibo para o resto", () => {
    expect([T.iconeDoRecibo(JAN.recibos[0]), T.iconeDoRecibo(JAN.recibos[1])]).toEqual(["recibo", "celular"]);
  });
  test("o Pix esperando: \"Dízimo por Pix · R$ 200,00\" e \"14/02 · você informou · esperando o recibo da tesouraria\"", () => {
    expect(T.rotuloDoPix(FEV.pix[0])).toBe("Dízimo por Pix · R$ 200,00");
    expect(T.linhaDoPix(FEV.pix[0])).toBe("14/02 · você informou · esperando o recibo da tesouraria");
  });
});

describe("os meses (o desenho: \"2027, mês a mês\")", () => {
  test("o nome do mês e a conta dos recibos", () => {
    expect(T.rotuloDoMes(FEV)).toBe("Fevereiro · 2 recibos");
    expect(T.rotuloDoMes(JAN)).toBe("Janeiro · 3 recibos");
    expect(T.rotuloDoMes({ ...FEV, recibos: [FEV.recibos[0]] })).toBe("Fevereiro · 1 recibo");
    expect(T.rotuloDoMes({ ...FEV, mes: "2027-03", recibos: [] })).toBe("Março · nenhum recibo");
  });
  test("aberto e fechado, como no desenho", () => {
    expect(T.situacaoDoMes(FEV)).toBe("aberto · a tesouraria ainda lança");
    expect(T.situacaoDoMes(JAN)).toBe("fechado pelo Conselho Fiscal em 17/02");
  });
  test("o pé do quadro dos recibos", () => {
    expect(T.rodapeDoMes(JAN, "Vila Nova")).toBe("Janeiro está fechado: estes recibos não mudam mais.");
    expect(T.rodapeDoMes(FEV, "Vila Nova")).toBe("Fevereiro ainda está aberto: se faltar um recibo, fale com a tesouraria de Vila Nova.");
    expect(T.rodapeDoMes(FEV, null)).toBe("Fevereiro ainda está aberto: se faltar um recibo, fale com a tesouraria.");
  });
  test("os meses em quadros por ano, do mais novo ao mais velho", () => {
    const DEZ27 = { ...JAN, mes: "2027-12" }, JAN28 = { ...JAN, mes: "2028-01" };
    expect(json(T.anosDosMeses([JAN28, DEZ27, FEV, JAN]).map((a) => [a.ano, a.meses.map((m) => m.mes)]))).toEqual([[2028, ["2028-01"]], [2027, ["2027-12", "2027-02", "2027-01"]]]);
    expect(json(T.anosDosMeses([]))).toEqual([]);
  });
  test("o mês que abre: o mais novo; sem meses, nenhum", () => {
    expect(T.mesInicial(RESPOSTA)).toBe("2027-02");
    expect(T.mesInicial({ ...RESPOSTA, meses: [] })).toBe(null);
  });
});

describe("os números do alto e os títulos", () => {
  test("Em 2027 R$ 1.020,00 janeiro e fevereiro; Recibos 5 no seu nome; Pix esperando 1 o recibo da tesouraria (o celular, só os 2 primeiros)", () => {
    expect(json(T.numerosDoAlto(RESPOSTA, false))).toEqual([{ valor: "R$ 1.020,00", rotulo: "Em 2027", sub: "janeiro e fevereiro" }, { valor: "5", rotulo: "Recibos", sub: "no seu nome" },
      { valor: "1", rotulo: "Pix esperando", sub: "o recibo da tesouraria" }]);
    expect(json(T.numerosDoAlto(RESPOSTA, true)).map((n) => n.rotulo)).toEqual(["Em 2027", "Recibos"]);
  });
  test("o período do ano: um mês, dois, de janeiro a; antes de começar", () => {
    expect(T.periodoDoAno({ ...RESPOSTA, noAno: { ...RESPOSTA.noAno, ate: "2027-01" } })).toBe("janeiro");
    expect(T.periodoDoAno(RESPOSTA)).toBe("janeiro e fevereiro");
    expect(T.periodoDoAno({ ...RESPOSTA, noAno: { ...RESPOSTA.noAno, ate: "2027-06" } })).toBe("de janeiro a junho");
    expect(T.periodoDoAno({ ...RESPOSTA, comecou: false, noAno: { total: 0, recibos: 0, ate: null } })).toBe("começa em 01/01/2027");
  });
  test("o subtítulo da página e o da página do Pix (com o dia de hoje)", () => {
    expect(T.subtituloDaPagina("2027-02-22")).toBe("o que a tesouraria lançou no seu nome · só você vê · 22/02/2027");
    expect(T.subtituloDoPix("2027-02-22")).toBe("a tesouraria escreve o recibo de papel no bloco · 22/02/2027");
  });
  test("as notas do desenho", () => {
    expect(T.NOTA_ANTIGO).toBe("Até 31/12/2026, as contribuições ficaram no sistema antigo.");
    expect(T.NOTA_CULTO).toBe("A oferta de culto não tem nome: não aparece aqui. Aparecem o dízimo e a oferta voluntária lançados no seu nome.");
    expect(T.VAZIO_ANTES).toBe("A lista começa em 01/01/2027: o que a tesouraria lançar no seu nome a partir daí aparece aqui.");
  });
});

describe("a página do Pix (o r22 sem mudança e o Pix não confirmado)", () => {
  test("o aviso azul, no notebook e no celular", () => {
    expect(T.avisoDoPix(false)).toBe("O normal é entregar à tesouraria. Mesmo pelo Pix, ela escreve o recibo de papel no bloco, e você vê o número aqui.");
    expect(T.avisoDoPix(true)).toBe("O normal é entregar à tesouraria. Pelo Pix, ela escreve o recibo no bloco, e o número aparece aqui.");
  });
  test("os fatos do Pix não confirmado: o Pix, a tesouraria e o motivo", () => {
    const n = { id: 3, valor: 20000, pixEm: "2027-02-14T08:00", excluidoEm: "2027-02-16", motivo: "o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262" };
    expect(json(T.fatosDoNaoConfirmado(n))).toEqual([["O Pix", "14/02, R$ 200,00"], ["A tesouraria", "não confirmou em 16/02"], ["O motivo", "o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262"]]);
    expect(json(T.fatosDoNaoConfirmado({ ...n, excluidoEm: null, motivo: null }))).toEqual([["O Pix", "14/02, R$ 200,00"], ["A tesouraria", "não confirmou"], ["O motivo", "não informado"]]);
  });
  test("a nota: avisada no sininho (o sexo do cadastro) e a tesouraria da congregação", () => {
    expect(T.notaDoNaoConfirmado("F", "Vila Nova")).toBe("Você também foi avisada no sininho. Não concorda? Fale com a tesouraria de Vila Nova.");
    expect(T.notaDoNaoConfirmado("M", "Vila Nova")).toBe("Você também foi avisado no sininho. Não concorda? Fale com a tesouraria de Vila Nova.");
    expect(T.notaDoNaoConfirmado(null, null)).toBe("Você também foi avisado(a) no sininho. Não concorda? Fale com a tesouraria.");
  });
  test("o dia curto", () => {
    expect([T.diaCurto("2027-01-05"), T.diaCurto("2027-02-14T20:05")]).toEqual(["05/01", "14/02"]);
    expect([T.nomeDoMes("2027-03"), T.NomeDoMes("2027-03")]).toEqual(["março", "Março"]);
  });
});
