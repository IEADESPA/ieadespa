// O relatório do mês fechado, a aba "Relatório do sistema" (FASE 10, Financeiro, parte 11b, issue #135; rodada 37, "r37-relatorio"): os textos da
// TELA (front/src/financeiro/relatorioSistema.ts), como o desenho escreve, na congregação, na área, na Geral e no Conselho Fiscal. O arquivo .ts é
// carregado direto (o Node tira os tipos, como em finFechamentoTela.test.js), com os textos comuns de lancamentos.ts. Dados de mentira: os do desenho.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "nomeDoMes", "NomeDoMes"];
const NOMES = ["tituloDoRelatorio", "subDoRelatorio", "passosDoRelatorio", "tituloDoDinheiro", "etiquetaDoDinheiro", "linhasDoDinheiro", "semDinheiroTexto",
  "linhaDoRepasse", "comoFechou", "rodapeDoRelatorio", "cabecaCelular", "reabrirDoRelatorio", "tituloDaLista", "subDaLista", "numerosDaLista",
  "etiquetaDaLinha", "subDaLinhaCelular", "nomeNaLinha", "avisoDaLista", "restoDaLista", "ordemDaLista", "marcaDoRefeito"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const porNumero = vm.runInNewContext(`${semTipos("../comum/ordem.ts")}\n;porNumero`);
  const js = semTipos("relatorioSistema.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, porNumero, ...lanc });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));

// o relatório de janeiro de 2027 de Vila Nova (o desenho)
const REL = {
  sucesso: true, hoje: "2027-02-22", mes: "2027-01", nivel: "local", lista: false, reabrir: null, vaiCom: null,
  congregacao: { id: 2, nome: "Vila Nova", area: "Área 2" },
  repasses: [{ numero: 1, de: "2027-01-01", ate: "2027-01-10", aceitoEm: "2027-01-11", recibo: "0512", valor: 584000 },
    { numero: 2, de: "2027-01-11", ate: "2027-01-20", aceitoEm: "2027-01-21", recibo: "0538", valor: 611000 },
    { numero: 3, de: "2027-01-21", ate: "2027-01-31", aceitoEm: "2027-02-01", recibo: "0571", valor: 497000 }],
  fechou: { dia: "2027-02-01", numero: 3, recibo: "0571" },
  dinheiro: { dizimos: 1538000, ofertaCulto: 126000, ofertaVoluntaria: 28000, nDizimos: 158, nCulto: 9, nVoluntaria: 14, nRepasses: 3, arrecadado: 1692000,
    despesas: 125000, liquido: 1567000, parteGeral: 940200, provisorio: false },
  folhas: { primeira: 70051, ultima: 70212, posterior: 3 },
  conselho: { estado: "fechado", fechadoEm: "2027-02-17", votos: ["Ana Lúcia Ramos", "Paulo Mendes"], prestacaoEm: "2027-02-18", notas: 41, travadas: 41 }
};
const ABERTO = { ...REL, conselho: { estado: "aberto", fechadoEm: null, votos: [], prestacaoEm: null, notas: 41, travadas: 38 } };
const SEM_FECHAR = { ...ABERTO, repasses: REL.repasses.slice(0, 2), fechou: null, dinheiro: null };

describe("o relatório de uma congregação (r37: a congregação e o Conselho Fiscal)", () => {
  test("o título e a linha de baixo: o mês, a congregação, quando o Conselho fechou e o dia de hoje", () => {
    expect(T.tituloDoRelatorio(REL)).toBe("Relatório de janeiro de 2027 · Vila Nova");
    expect(T.subDoRelatorio(REL, false)).toBe("Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria · 22/02/2027");
    expect(T.subDoRelatorio(REL, true)).toBe("Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria");
    expect(T.subDoRelatorio(ABERTO, false)).toBe("Janeiro ainda aberto: o Conselho Fiscal fecha o mês no voto final · 22/02/2027");
  });
  test("os 5 passos: aberto, os repasses, o relatório, as notas travadas e o mês fechado", () => {
    expect(json(T.passosDoRelatorio(REL))).toEqual([
      { titulo: "Aberto", sub: "01/01", estado: "ok" }, { titulo: "Repasses", sub: "3 mandados e aceitos", estado: "ok" },
      { titulo: "O relatório fechou", sub: "01/02, o 3º repasse", estado: "ok" }, { titulo: "Notas travadas", sub: "2 de 3 em cada", estado: "ok" },
      { titulo: "O mês fechado", sub: "Conselho, 17/02", estado: "ok" }]);
    expect(json(T.passosDoRelatorio(ABERTO)).slice(3)).toEqual([{ titulo: "Notas travadas", sub: "38 de 41 travadas", estado: "agora" },
      { titulo: "O mês fechado", sub: "no voto final", estado: "depois" }]);
    expect(json(T.passosDoRelatorio(SEM_FECHAR)).slice(1, 3)).toEqual([{ titulo: "Repasses", sub: "2 mandados e aceitos", estado: "ok" },
      { titulo: "O relatório fechou", sub: "no último repasse", estado: "agora" }]);
    expect(T.passosDoRelatorio({ ...SEM_FECHAR, repasses: [REL.repasses[0]] })[1].sub).toBe("1 mandado e aceito");
  });
  test("o dinheiro do mês: as linhas do desenho, com a parte da Geral em destaque e o resto da congregação", () => {
    expect(T.tituloDoDinheiro(REL, false)).toBe("O dinheiro de janeiro de 2027");
    expect(T.tituloDoDinheiro(REL, true)).toBe("O dinheiro de janeiro");
    expect(json(T.etiquetaDoDinheiro(REL))).toEqual({ texto: "fechado", tom: "verde", cadeado: true });
    expect(json(T.etiquetaDoDinheiro(ABERTO))).toEqual({ texto: "o Conselho ainda não fechou", tom: "ouro", cadeado: false });
    expect(json(T.linhasDoDinheiro(REL, false))).toEqual([
      { rotulo: "Dízimos", sub: "158 folhas lançadas no mês", valor: "R$ 15.380,00", tipo: "" },
      { rotulo: "Oferta de culto", sub: "9 lançamentos", valor: "R$ 1.260,00", tipo: "" },
      { rotulo: "Oferta voluntária", sub: "junto do dízimo, 14 folhas", valor: "R$ 280,00", tipo: "" },
      { rotulo: "Arrecadado em janeiro", sub: "nos 3 repasses", valor: "R$ 16.920,00", tipo: "soma" },
      { rotulo: "Despesas congregacionais", sub: "saem antes de dividir", valor: "– R$ 1.250,00", tipo: "" },
      { rotulo: "Líquido", sub: "", valor: "R$ 15.670,00", tipo: "soma" },
      { rotulo: "A parte da Geral (60% do líquido)", sub: "saiu do saldo de Vila Nova na Geral a cada repasse conferido", valor: "R$ 9.402,00", tipo: "geral" },
      { rotulo: "O resto, de Vila Nova", sub: "40% do líquido", valor: "R$ 6.268,00", tipo: "resto" }]);
    // no celular, sem as linhas de baixo
    expect(T.linhasDoDinheiro(REL, true).every((l) => l.sub === "")).toBe(true);
    // 1 lançamento, 1 folha; o fechamento provisório (as despesas ainda fora do sistema) e sem despesa
    const um = { ...REL, dinheiro: { ...REL.dinheiro, nCulto: 1, nVoluntaria: 1, nRepasses: 1, despesas: 0, provisorio: true } };
    const l = T.linhasDoDinheiro(um, false);
    expect(l[1].sub).toBe("1 lançamento");
    expect(l[2].sub).toBe("junto do dízimo, 1 folha");
    expect(l[3].sub).toBe("no repasse");
    expect(l[4]).toMatchObject({ sub: "ainda fora do sistema: o fechamento é provisório", valor: "R$ 0,00" });
    expect(T.linhasDoDinheiro(SEM_FECHAR, false)).toEqual([]);
  });
  test("o relatório que ainda não fechou, e o que vai com o mês seguinte", () => {
    expect(T.semDinheiroTexto(SEM_FECHAR)).toBe("O relatório de janeiro de Vila Nova ainda não fechou: os números aparecem quando a Geral aceitar o último repasse do mês.");
    expect(T.semDinheiroTexto({ ...SEM_FECHAR, vaiCom: "2027-02", conselho: REL.conselho })).toBe(
      "Vila Nova não fechou o relatório de janeiro: ele vai junto com o de fevereiro, “referente aos meses de janeiro e fevereiro”.");
  });
  test("os repasses do mês: o dia de cada um, quando a Geral aceitou e o recibo", () => {
    expect(json(T.linhaDoRepasse(REL.repasses[0]))).toEqual({ titulo: "1º repasse · 01 a 10/01", sub: "aceito em 11/01 · recibo 0512", valor: "R$ 5.840,00" });
    expect(T.linhaDoRepasse({ ...REL.repasses[2], recibo: null }).sub).toBe("aceito em 01/02");
  });
  test("como fechou: as folhas, o relatório, o Conselho Fiscal e a prestação de contas", () => {
    expect(json(T.comoFechou(REL))).toEqual([
      ["As folhas", "da 70.051 a 70.212 · 3 marcadas “mês posterior” somam em fevereiro"],
      ["O relatório fechou", "01/02, quando a Geral aceitou o 3º repasse (recibo 0571)"],
      ["O Conselho Fiscal", "41 notas de Vila Nova, todas travadas · o mês fechado em 17/02, com os votos de Ana Lúcia Ramos e Paulo Mendes"],
      ["A prestação de contas", "18/02/2027"]]);
    const um = { ...ABERTO, folhas: { primeira: 70051, ultima: 70212, posterior: 1 }, conselho: { ...ABERTO.conselho, notas: 1, travadas: 0 } };
    const c = T.comoFechou(um);
    expect(c[0][1]).toBe("da 70.051 a 70.212 · 1 marcada “mês posterior” soma em fevereiro");
    expect(c[2][1]).toBe("1 nota de Vila Nova, nenhuma travada ainda · o mês ainda aberto");
    expect(c[3][1]).toBe("ainda sem data");
    expect(T.comoFechou({ ...SEM_FECHAR, folhas: null })[0][1]).toBe("nenhuma folha lançada no mês");
    expect(T.comoFechou(SEM_FECHAR)[1][1]).toBe("ainda não: fecha quando a Geral aceitar o último repasse do mês");
    expect(T.comoFechou({ ...ABERTO, conselho: { ...ABERTO.conselho, travadas: 38 } })[2][1]).toBe("41 notas de Vila Nova, 38 travadas · o mês ainda aberto");
    expect(T.comoFechou({ ...REL, conselho: { ...REL.conselho, votos: ["Ana Lúcia Ramos", "Paulo Mendes", "Sérgio Lopes"] } })[2][1])
      .toBe("41 notas de Vila Nova, todas travadas · o mês fechado em 17/02, com os votos de Ana Lúcia Ramos, Paulo Mendes e Sérgio Lopes");
  });
  test("o rodapé e a cabeça do celular", () => {
    expect(T.rodapeDoRelatorio(REL, false)).toBe("Fechado, nada mais muda em janeiro: o que chegar depois cai em fevereiro. Reabrir, só a maioria do Conselho Fiscal com a autorização do Ministério.");
    expect(T.rodapeDoRelatorio(REL, true)).toBe("Fechado: nada mais muda em janeiro.");
    expect(T.rodapeDoRelatorio(ABERTO, false)).toBe("Janeiro ainda aberto: o relatório pode mudar até o Conselho Fiscal fechar o mês.");
    expect(json(T.cabecaCelular(REL))).toEqual({ titulo: "Vila Nova · janeiro de 2027", etiqueta: "fechado em 17/02", tom: "verde" });
    expect(json(T.cabecaCelular(ABERTO))).toEqual({ titulo: "Vila Nova · janeiro de 2027", etiqueta: "aberto", tom: "ouro" });
  });
  test("reabrir (só o Conselho Fiscal, no último mês fechado): o cartão, o botão e o texto do celular", () => {
    expect(T.reabrirDoRelatorio({ ...REL, nivel: "local" })).toBeNull();
    expect(T.reabrirDoRelatorio({ ...REL, nivel: "conselho", reabrir: { podePedir: false, pedido: false } })).toBeNull();
    expect(T.reabrirDoRelatorio({ ...ABERTO, nivel: "conselho", reabrir: { podePedir: true, pedido: false } })).toBeNull();
    expect(json(T.reabrirDoRelatorio({ ...REL, nivel: "conselho", reabrir: { podePedir: true, pedido: false } }))).toEqual({
      titulo: "Reabrir janeiro?", texto: "Só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data da reunião. Enquanto faltar uma das duas, janeiro continua fechado.",
      botao: "Pedir a reabertura de janeiro", celular: "Reabrir: a maioria do Conselho e a autorização do Ministério." });
    expect(T.reabrirDoRelatorio({ ...REL, nivel: "conselho", reabrir: { podePedir: false, pedido: true } }).botao).toBe("Ver o pedido de reabertura de janeiro");
  });
});

// a lista das congregações (a área e a Geral)
const item = (id, nome, area, valores, fechouEm, vaiCom = null) => ({ id, nome, area, arrecadado: valores ? valores[0] : null, liquido: valores ? valores[1] : null,
  parteGeral: valores ? valores[2] : null, fechouEm, vaiCom });
const AREA = {
  sucesso: true, hoje: "2027-02-22", mes: "2027-01", nivel: "area",
  itens: [item(2, "Vila Nova", "Área 2", [1692000, 1567000, 940200], "2027-02-01"), item(3, "Cidade Jardim", "Área 2", [1248000, 1188000, 712800], "2027-01-31"),
    item(7, "Nova Esperança", "Área 2", null, null, "2027-02")],
  numeros: { fechados: 11, total: 12, ultimoAceito: "2027-02-02", vaiCom: [{ nome: "Nova Esperança", area: "Área 2" }] },
  conselho: { estado: "fechado", fechadoEm: "2027-02-17", prestacaoEm: "2027-02-18" }
};
const GERAL = { ...AREA, nivel: "geral", numeros: { ...AREA.numeros, fechados: 44, total: 45 } };

describe("a lista das congregações (r37: a área e a Geral)", () => {
  test("o título e a linha de baixo", () => {
    expect(T.tituloDaLista(AREA, "Área 2")).toBe("Relatórios de janeiro de 2027 · Área 2");
    expect(T.tituloDaLista(GERAL, null)).toBe("Relatórios de janeiro de 2027 · as 45 congregações");
    expect(T.subDaLista(AREA)).toBe("a área acompanha · o mês fechado em 17/02/2027 pelo Conselho Fiscal, por maioria · 22/02/2027");
    expect(T.subDaLista(GERAL)).toBe("Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria · 22/02/2027");
    const aberto = { conselho: { estado: "aberto", fechadoEm: null, prestacaoEm: null } };
    expect(T.subDaLista({ ...AREA, ...aberto })).toBe("a área acompanha · janeiro ainda aberto no Conselho Fiscal · 22/02/2027");
    expect(T.subDaLista({ ...GERAL, ...aberto })).toBe("Janeiro ainda aberto no Conselho Fiscal · 22/02/2027");
  });
  test("os números: a área (3) e a Geral (4); no celular, 2", () => {
    expect(json(T.numerosDaLista(AREA, "Área 2", false))).toEqual([
      { rotulo: "Relatórios de janeiro fechados", valor: "11 de 12", sub: "na Área 2", tom: "" },
      { rotulo: "O Conselho fechou janeiro", valor: "17/02", sub: "por maioria", tom: "" },
      { rotulo: "Vai com fevereiro", valor: "1", sub: "Nova Esperança", tom: "verm" }]);
    expect(json(T.numerosDaLista(GERAL, null, false))).toEqual([
      { rotulo: "Relatórios de janeiro fechados", valor: "44 de 45", sub: "o último aceito em 02/02", tom: "" },
      { rotulo: "O mês fechado", valor: "17/02", sub: "pelo Conselho Fiscal", tom: "" },
      { rotulo: "A prestação de contas", valor: "18/02", sub: "de janeiro", tom: "" },
      { rotulo: "Vai com fevereiro", valor: "1", sub: "Nova Esperança, Área 2", tom: "verm" }]);
    expect(json(T.numerosDaLista(AREA, "Área 2", true))).toEqual([{ rotulo: "fechados", valor: "11 de 12", sub: "", tom: "" },
      { rotulo: "vai com fevereiro", valor: "1", sub: "", tom: "verm" }]);
    expect(json(T.numerosDaLista(GERAL, null, true))).toEqual([{ rotulo: "fechados", valor: "44 de 45", sub: "", tom: "" },
      { rotulo: "o mês fechado", valor: "17/02", sub: "", tom: "" }]);
    // ainda aberto, nenhum atrasado e nenhum aceito
    const vazio = { ...GERAL, numeros: { fechados: 0, total: 45, ultimoAceito: null, vaiCom: [] }, conselho: { estado: "aberto", fechadoEm: null, prestacaoEm: null } };
    expect(json(T.numerosDaLista(vazio, null, false)).map((x) => [x.valor, x.sub, x.tom])).toEqual([["0 de 45", "nenhum aceito ainda", ""],
      ["ainda não", "no voto final do Conselho Fiscal", ""], ["sem data", "de janeiro", ""], ["0", "nenhuma", ""]]);
    expect(T.numerosDaLista({ ...AREA, numeros: { ...AREA.numeros, vaiCom: [{ nome: "Betel" }, { nome: "Siloé" }] } }, "Área 2", false)[2].sub).toBe("Betel e Siloé");
  });
  test("cada linha: a etiqueta do relatório, o nome (a Geral com a área) e a linha de baixo do celular", () => {
    expect(json(T.etiquetaDaLinha(AREA.itens[0], false))).toEqual({ texto: "fechou em 01/02", tom: "verde" });
    expect(json(T.etiquetaDaLinha(AREA.itens[0], true))).toEqual({ texto: "01/02", tom: "verde" });
    expect(json(T.etiquetaDaLinha(AREA.itens[2], false))).toEqual({ texto: "vai com fevereiro", tom: "verm" });
    expect(json(T.etiquetaDaLinha(AREA.itens[2], true))).toEqual({ texto: "fevereiro", tom: "verm" });
    // #328: com o mês em curso ninguém está atrasado
    const emCurso = item(7, "Nova Esperança", "Área 2", null, null);
    expect(json(T.etiquetaDaLinha(emCurso, false))).toEqual({ texto: "ainda não fechou", tom: "azul" });
    expect(json(T.etiquetaDaLinha(emCurso, true))).toEqual({ texto: "em curso", tom: "azul" });
    expect(T.subDaLinhaCelular(emCurso, "2027-01")).toBe("ainda não fechou janeiro");
    expect(T.subDaLinhaCelular(AREA.itens[0], "2027-01")).toBe("parte da Geral R$ 9.402,00");
    expect(T.subDaLinhaCelular(AREA.itens[2], "2027-01")).toBe("não fechou janeiro");
    expect(T.nomeNaLinha(AREA.itens[0], "geral")).toBe("Vila Nova · Área 2");
    expect(T.nomeNaLinha(AREA.itens[0], "area")).toBe("Vila Nova");
  });
  test("o aviso de baixo: quem vai com o mês seguinte (a área) e de onde sai a parte da Geral (a Geral)", () => {
    expect(json(T.avisoDaLista(AREA))).toEqual({ tipo: "atencao", forte: "Nova Esperança não fechou o relatório de janeiro.",
      texto: "Ele vai junto com o de fevereiro, “referente aos meses de janeiro e fevereiro”." });
    expect(T.avisoDaLista({ ...AREA, numeros: { ...AREA.numeros, vaiCom: [{ nome: "Betel" }, { nome: "Siloé" }] } }).forte).toBe("Betel e Siloé não fecharam o relatório de janeiro.");
    expect(T.avisoDaLista({ ...AREA, numeros: { ...AREA.numeros, vaiCom: [{ nome: "Betel" }, { nome: "Siloé" }] } }).texto).toBe(
      "Eles vão junto com o de fevereiro, “referente aos meses de janeiro e fevereiro”.");
    expect(T.avisoDaLista({ ...AREA, numeros: { ...AREA.numeros, vaiCom: [] } })).toBeNull();
    expect(json(T.avisoDaLista(GERAL))).toEqual({ tipo: "info", forte: "",
      texto: "A parte da Geral de cada repasse sai do saldo da congregação quando a Geral o confere. O rateio divide só a parte da Geral." });
  });
  test("o resto da tabela e a ordem (pelo número de abertura, ou por área)", () => {
    expect(T.restoDaLista(6, "area", "Área 2")).toBe("+ 6 congregações da Área 2 · toque numa linha para abrir o relatório");
    expect(T.restoDaLista(39, "geral", null)).toBe("+ 39 congregações · a ordem é pelo número de abertura");
    expect(T.restoDaLista(1, "geral", null)).toBe("+ 1 congregação · a ordem é pelo número de abertura");
    const L = [item(1, "Cristo Rei", "Área 1", null, null), item(2, "Vila Nova", "Área 2", null, null), item(5, "Primavera", "Área 5", null, null),
      item(9, "Liberdade", "Área 4", null, null), item(11, "Esperança", "Área 11", null, null)];
    expect(T.ordemDaLista(L, "todas").map((x) => x.id)).toEqual([1, 2, 5, 9, 11]);
    expect(T.ordemDaLista(L, "area").map((x) => x.id)).toEqual([1, 2, 9, 5, 11]);
  });
});

// #159 (16/12/2026): o mês reaberto e fechado de novo, com uma folha corrigida pela Tesouraria Geral: o relatório refeito pelas folhas, com a marca
describe("#159: o relatório refeito depois da reabertura", () => {
  const REFEITO = { ...REL, dinheiro: { ...REL.dinheiro, dizimos: 1528000, arrecadado: 1682000, liquido: 1557000, parteGeral: 934200, refeitoEm: "2027-03-12" } };
  test("a marca: refeito no dia do novo fechamento, depois da reabertura; o relatório que não foi refeito não tem marca", () => {
    expect(T.marcaDoRefeito(REFEITO)).toBe("Refeito em 12/03/2027, depois da reabertura");
    expect(T.marcaDoRefeito(REL)).toBeNull();
    expect(T.marcaDoRefeito(SEM_FECHAR)).toBeNull();
  });
  test("o arrecadado diz que veio das folhas e a parte da Geral diz o acerto (o recibo de cada repasse não muda)", () => {
    const l = json(T.linhasDoDinheiro(REFEITO, false));
    expect(l[3]).toEqual({ rotulo: "Arrecadado em janeiro", sub: "refeito pelas folhas na reabertura", valor: "R$ 16.820,00", tipo: "soma" });
    expect(l[6]).toEqual({ rotulo: "A parte da Geral (60% do líquido)", sub: "saiu do saldo de Vila Nova na Geral nos repasses; a diferença, no acerto da reabertura",
      valor: "R$ 9.342,00", tipo: "geral" });
    expect(T.linhasDoDinheiro(REFEITO, true).every((x) => x.sub === "")).toBe(true);
  });
  test("na lista: a congregação refeita diz quando", () => {
    const x = { id: 2, nome: "Vila Nova", area: "Área 2", arrecadado: 490000, liquido: 490000, parteGeral: 294000, fechouEm: "2027-02-01", vaiCom: null, refeitoEm: "2027-03-12" };
    expect(json(T.etiquetaDaLinha(x, false))).toEqual({ texto: "fechou em 01/02 · refeito em 12/03", tom: "verde" });
    expect(json(T.etiquetaDaLinha(x, true))).toEqual({ texto: "01/02 · refeito", tom: "verde" });
  });
});
