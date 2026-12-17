// Para o contador (FASE 10, Financeiro, parte 13, issue #129; rodada 21, "r21-contador", com as respostas dele de 08/12/2026): os textos da TELA
// e a planilha do pacote (front/src/financeiro/contador.ts), na Tesouraria Geral (o ano numa linha e o resumo), na área e na congregação. O arquivo
// .ts é carregado direto (o Node tira os tipos, como em finRelatorioSistemaTela.test.js), com os textos comuns de lancamentos.ts. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "nomeDoMes", "NomeDoMes"];
const NOMES = ["subDoAno", "tituloDoAno", "marcosDoAno", "barraDoMes", "ITENS_DO_PACOTE", "subDoPacote", "etiquetaDoPacote", "textoDoEscritorio", "linhasDoAnoPassado",
  "botaoMandar", "subDoResumo", "ABAS_DO_RESUMO", "abaAindaNao", "subDaDemonstracao", "tituloDoResultadoCelular", "totalDoResultado", "AVISO_DO_RESUMO",
  "avisoDasCongregacoes", "tituloDaFalta", "linhasDaCongregacao", "linhaDaArea", "ordemDaArea", "notaDaArea", "planilhaDoPacote", "nomeDaPlanilha", "mandadoTexto", "notaDosRefeitos"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const js = semTipos("contador.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));

const MESES = (n) => Array.from({ length: 12 }, (_, i) => ({ mes: `2027-${String(i + 1).padStart(2, "0")}`, estado: i < n ? "fechado" : i === n ? "agora" : i === n + 1 ? "aberto" : "depois" }));
const PACOTE = (ate) => ({ itens: [["diario", ate ? "pronto" : "nenhum"], ["razao", ate ? "pronto" : "nenhum"], ["balancetes", ate ? "pronto" : "nenhum"],
  ["base", ate === 12 ? "pronto" : "depois"], ["extratos", "ainda-nao"], ["comprovantes", "ainda-nao"], ["patrimonio", "ainda-nao"]].map(([chave, estado]) => ({ chave, estado })),
emDia: ate ? (ate === 12 ? 4 : 3) : 0 });
const ANO = { hoje: "2027-11-24", ano: 2027, anos: [2027], meses: MESES(10), ateMes: 10, fechados: 10, prazos: { pacote: "2028-01", ecd: "2028-06-30", ecf: "2028-07-31" } };
const GERAL = { ...ANO, nivel: "geral", pacote: PACOTE(10), escritorio: { escritorio: "Escritório Contábil Boa Fé", contador: "Ricardo Lemos" }, entregas: {},
  anoPassado: { ano: 2026, entregas: { ECD: { dia: "2027-06-26", por: "João da Silva" } } } };
const RESULTADO = { receitas: [{ rotulo: "Dízimos", valor: 7964200 }, { rotulo: "Oferta de culto e oferta voluntária", valor: 159800 }],
  despesas: [{ rotulo: "Despesas das congregações", valor: 2981400 }, { rotulo: "Tesouro Geral", valor: 742300 }], totalReceitas: 8124000, totalDespesas: 3723700, superavit: 4400300 };
const RESUMO = { ...ANO, mesesDoPacote: MESES(10).slice(0, 10).map((x) => x.mes), pacote: PACOTE(10), escritorio: GERAL.escritorio, resultado: RESULTADO };

describe("a Tesouraria Geral: o ano numa linha (r21-contador, perfil ano)", () => {
  test("o título e a linha de baixo: o ano e quantos meses o Conselho Fiscal fechou", () => {
    expect(T.subDoAno(ANO)).toBe("o ano de 2027 · 10 de 12 meses fechados pelo Conselho Fiscal");
    expect(T.subDoAno({ ...ANO, fechados: 1 }, "Vila Nova")).toBe("Vila Nova · o ano de 2027 · 1 de 12 meses fechados pelo Conselho Fiscal");
    expect(T.tituloDoAno(ANO)).toBe("O ano de 2027 e a entrega");
  });
  test("os 12 meses: o fechado tem o visto; o rótulo curto e o que se lê", () => {
    expect(json(T.barraDoMes({ mes: "2027-01", estado: "fechado" }))).toEqual({ curto: "jan", leitura: "janeiro: fechado pelo Conselho Fiscal", visto: true });
    expect(json(T.barraDoMes({ mes: "2027-11", estado: "agora" }))).toEqual({ curto: "nov", leitura: "novembro: o próximo a fechar", visto: false });
    expect(T.barraDoMes({ mes: "2027-12", estado: "depois" }).leitura).toBe("dezembro: ainda não começou");
    expect(T.barraDoMes({ mes: "2027-10", estado: "aberto" }).leitura).toBe("outubro: ainda aberto");
  });
  test("os 3 marcos: o pacote em janeiro, a ECD e a ECF com o prazo do ano seguinte (no celular, sem a linha de baixo)", () => {
    expect(json(T.marcosDoAno(GERAL, false))).toEqual([
      { dia: "janeiro de 2028", titulo: "A Igreja manda o pacote", sub: "depois que o Conselho Fiscal fechar dezembro", tom: "forte" },
      { dia: "até 30/06/2028", titulo: "O contador envia a ECD", sub: "obrigatória: receitas acima de R$ 4,8 milhões", tom: "azul" },
      { dia: "até 31/07/2028", titulo: "O contador envia a ECF", sub: "toda igreja entrega, mesmo imune", tom: "azul" }]);
    expect(T.marcosDoAno(GERAL, true).map((x) => x.sub)).toEqual(["", "", ""]);
  });
  test("o pacote mandado durante o ano e a ECD anotada aparecem no marco", () => {
    const g = { ...GERAL, entregas: { PACOTE: { dia: "2027-11-20", por: "João da Silva", ateMes: 10 }, ECD: { dia: "2028-06-26", por: "João da Silva" } } };
    const m = T.marcosDoAno(g, false);
    expect(m[0].sub).toBe("mandado em 20/11/2027 por João da Silva, até outubro");
    expect(m[1].sub).toBe("enviada em 26/06/2028");
    expect(T.mandadoTexto(g.entregas.PACOTE)).toBe("mandado em 20/11/2027 por João da Silva, até outubro");
  });
  test("o pacote do ano: o que está pronto até o mês, o que sai depois de dezembro e o que ainda não está no sistema", () => {
    expect(T.ITENS_DO_PACOTE.map((x) => x.rotulo)).toEqual(["Livro diário", "Livro razão", "Balancetes", "Base das demonstrações", "Extratos conciliados", "Comprovantes", "Patrimônio"]);
    expect(T.ITENS_DO_PACOTE.map((x) => x.icone)).toEqual(["livro", "pasta", "planilha", "grafico", "banco", "doc", "casas"]);
    expect(T.subDoPacote(GERAL)).toBe("3 de 7 em dia até outubro");
    expect(T.subDoPacote({ ...GERAL, ateMes: 0, pacote: PACOTE(0) })).toBe("nenhum mês fechado ainda");
    const et = (chave, estado, ate, cel) => json(T.etiquetaDoPacote({ chave, estado }, { ano: 2027, ateMes: ate }, cel));
    expect(et("diario", "pronto", 10, false)).toEqual({ texto: "pronto até outubro", tom: "verde" });
    expect(et("diario", "pronto", 10, true)).toEqual({ texto: "10 de 12", tom: "verde" });
    expect(et("diario", "nenhum", 0, false)).toEqual({ texto: "nenhum mês fechado", tom: "" });
    expect(et("base", "depois", 10, false)).toEqual({ texto: "sai depois de dezembro", tom: "azul" });
    expect(et("base", "depois", 10, true)).toEqual({ texto: "em janeiro", tom: "azul" });
    expect(et("base", "pronto", 12, false)).toEqual({ texto: "pronto: o ano inteiro", tom: "verde" });
    expect(et("extratos", "ainda-nao", 10, false)).toEqual({ texto: "ainda não no sistema", tom: "" });
    expect(et("patrimonio", "ainda-nao", 10, true)).toEqual({ texto: "ainda não", tom: "" });
  });
  test("o escritório: o cadastrado, com o contador; sem nenhum, o convite para cadastrar", () => {
    expect(json(T.textoDoEscritorio(GERAL.escritorio))).toEqual({ titulo: "Escritório Contábil Boa Fé · Ricardo Lemos",
      sub: "contador anual · recebe o pacote quando a Igreja manda e envia à Receita", etiqueta: "Atualizado todo mês", cadastrado: true });
    expect(T.textoDoEscritorio({ escritorio: "Escritório Contábil Boa Fé", contador: null }).titulo).toBe("Escritório Contábil Boa Fé");
    expect(json(T.textoDoEscritorio(null))).toEqual({ titulo: "Cadastre o escritório de contabilidade", sub: "quem recebe o pacote e envia à Receita", etiqueta: "Cadastrar",
      cadastrado: false });
  });
  test("o ano passado: o que foi entregue, com o dia; a ECD, a ECF e as demonstrações a Geral anota; o pacote de 2026 foi fora do sistema", () => {
    expect(json(T.linhasDoAnoPassado(GERAL.anoPassado))).toEqual([
      { item: "PACOTE", rotulo: "Pacote mandado ao contador", texto: "fora do sistema", feito: false, anotavel: false },
      { item: "ECD", rotulo: "ECD enviada pelo contador", texto: "26/06/2027", feito: true, anotavel: false },
      { item: "ECF", rotulo: "ECF enviada pelo contador", texto: "Anotar", feito: false, anotavel: true },
      { item: "DEMONSTRACOES", rotulo: "Demonstrações de 2026", texto: "Anotar", feito: false, anotavel: true }]);
    const l = T.linhasDoAnoPassado({ ano: 2027, entregas: { PACOTE: { dia: "2028-01-20", por: "João", ateMes: 12 }, DEMONSTRACOES: { dia: "2028-04-12", por: "João" } } });
    expect(l[0].texto).toBe("20/01/2028");
    expect(l[3].texto).toBe("aprovadas em 12/04/2028");
    expect(T.linhasDoAnoPassado({ ano: 2027, entregas: {} })[0].texto).toBe("não foi mandado");
  });
  test("o botão de mandar: até o último mês fechado; sem nenhum, espera janeiro", () => {
    expect(json(T.botaoMandar(GERAL))).toEqual({ texto: "Mandar o pacote (até outubro)", nota: "abre o resumo para conferir antes de mandar", ativo: true });
    expect(json(T.botaoMandar({ ...GERAL, ateMes: 0 }))).toEqual({ texto: "Mandar o pacote", nota: "abre quando o Conselho Fiscal fechar janeiro", ativo: false });
  });
  test("#159 (o M4 do portão): o pacote já mandado que mudou num mês refeito depois do envio pede para mandar de novo", () => {
    expect(json(T.botaoMandar({ ...GERAL, mudouDepoisDoEnvio: [{ mes: "2026-01", dia: "2026-03-12" }] }))).toEqual({ texto: "Mandar o pacote (até outubro)",
      nota: "Janeiro mudou depois do envio (refeito em 12/03/2026): mande o pacote de novo.", ativo: true });
    expect(T.botaoMandar({ ...GERAL, mudouDepoisDoEnvio: [{ mes: "2026-01", dia: "2026-03-12" }, { mes: "2026-02", dia: "2026-03-20" }] }).nota)
      .toBe("Janeiro e fevereiro mudaram depois do envio (refeitos na reabertura): mande o pacote de novo.");
    expect(T.botaoMandar({ ...GERAL, mudouDepoisDoEnvio: [] }).nota).toBe("abre o resumo para conferir antes de mandar");
  });
});

describe("a Tesouraria Geral: o resumo que abre ao mandar (perfil resumo)", () => {
  test("a linha de baixo do título: o ano, até que mês e o escritório", () => {
    expect(T.subDoResumo(RESUMO)).toBe("confira antes de mandar · 2027 até outubro (10 de 12 meses) · Escritório Contábil Boa Fé");
    expect(T.subDoResumo({ ...RESUMO, ateMes: 1, escritorio: null })).toBe("confira antes de mandar · 2027 até janeiro (1 de 12 meses) · sem escritório cadastrado");
  });
  test("as abas das demonstrações: só o resultado está no sistema; as outras dizem que ainda não", () => {
    expect(T.ABAS_DO_RESUMO).toEqual(["Balanço patrimonial", "Resultado do período", "Mutações do patrimônio social", "Fluxos de caixa", "Notas"]);
    expect(T.abaAindaNao("Fluxos de caixa")).toBe("Fluxos de caixa: ainda não no sistema. O contador monta as demonstrações com o pacote, no formato da norma das entidades sem fins lucrativos (ITG 2002).");
  });
  test("o período da prévia e o título no celular", () => {
    expect(T.subDaDemonstracao(RESUMO)).toBe("prévia · janeiro a outubro de 2027 · superávit ou déficit");
    expect(T.subDaDemonstracao({ ...RESUMO, mesesDoPacote: ["2027-01"] })).toBe("prévia · janeiro de 2027 · superávit ou déficit");
    expect(T.tituloDoResultadoCelular(RESUMO)).toBe("Resultado: jan a out de 2027");
    expect(T.tituloDoResultadoCelular({ ...RESUMO, mesesDoPacote: ["2027-01"] })).toBe("Resultado: janeiro de 2027");
  });
  test("o total: superávit ou déficit do período", () => {
    expect(json(T.totalDoResultado(RESULTADO))).toEqual({ rotulo: "Superávit do período", valor: "R$ 44.003,00" });
    expect(json(T.totalDoResultado({ ...RESULTADO, superavit: -12345 }))).toEqual({ rotulo: "Déficit do período", valor: "R$ 123,45" });
  });
  test("o aviso do que fica fora do pacote", () => {
    expect(T.AVISO_DO_RESUMO.forte).toBe("Fica fora do pacote o que ainda não está no sistema:");
    expect(T.AVISO_DO_RESUMO.texto).toMatch(/os gastos das congregações com os 40% delas, os extratos, os comprovantes e o patrimônio/);
  });
});

describe("a congregação e a área: o que falta no ano (perfis local e área)", () => {
  const VN = { id: 2, nome: "Vila Nova", area: "Área 2", repasses: 31, relatorios: 9, ate: "2027-10",
    pendentes: [{ mes: "2027-08", vaiCom: "2027-09" }, { mes: "2027-10", vaiCom: null }] };
  const EM_DIA = { id: 5, nome: "Betel", area: "Área 2", repasses: 10, relatorios: 10, ate: "2027-10", pendentes: [] };
  test("o aviso do alto e o título do cartão", () => {
    expect(json(T.avisoDasCongregacoes("local", "Vila Nova"))).toEqual({ forte: "O contador é anual e quem manda o pacote é a Tesouraria Geral.",
      texto: "Aqui está só o que falta de Vila Nova no ano. Nada precisa ser redigitado." });
    expect(T.avisoDasCongregacoes("area", null).texto).toBe("A área vê o que falta de cada congregação para o ano ficar completo.");
    expect(T.tituloDaFalta(2027, "local", "Vila Nova")).toBe("2027: o que falta de Vila Nova");
    expect(T.tituloDaFalta(2027, "area", "Área 2")).toBe("2027: o que falta na Área 2");
    expect(T.tituloDaFalta(2027, "area", null)).toBe("2027: o que falta na área");
  });
  test("a congregação: cada relatório que falta, os repasses e o que ainda não está no sistema (sem dado inventado)", () => {
    expect(json(T.linhasDaCongregacao(VN, 2027))).toEqual([
      { icone: "alerta", titulo: "O relatório de agosto", sub: "não fechou: vai junto com o de setembro" },
      { icone: "alerta", titulo: "O relatório de outubro", sub: "o mês acabou sem o relatório fechado" },
      { icone: "check", titulo: "Os 31 repasses de 2027", sub: "aceitos pela Tesouraria Geral" },
      { icone: "calendario", titulo: "As notas das despesas, o extrato e os bens de Vila Nova", sub: "ainda não no sistema" }]);
    expect(json(T.linhasDaCongregacao(EM_DIA, 2027)).slice(0, 2)).toEqual([
      { icone: "check", titulo: "Os relatórios de 2027", sub: "todos fechados até outubro" },
      { icone: "check", titulo: "Os 10 repasses de 2027", sub: "aceitos pela Tesouraria Geral" }]);
    const novo = T.linhasDaCongregacao({ ...EM_DIA, repasses: 0, relatorios: 0, ate: null }, 2027);
    expect(json(novo).map((x) => x.titulo)).toEqual(["Os relatórios de 2027", "As notas das despesas, o extrato e os bens de Betel"]);
    expect(novo[0].sub).toBe("nenhum mês de 2027 acabou ainda");
    expect(T.linhasDaCongregacao({ ...EM_DIA, repasses: 1 }, 2027)[1].titulo).toBe("1 repasse de 2027");
  });
  test("a área: cada congregação com o que falta; as que faltam primeiro", () => {
    expect(json(T.linhaDaArea(VN))).toEqual({ pend: true, titulo: "Vila Nova", sub: "2 relatórios sem fechar: agosto e outubro" });
    expect(json(T.linhaDaArea({ ...VN, pendentes: [VN.pendentes[1]] }))).toEqual({ pend: true, titulo: "Vila Nova", sub: "o relatório de outubro sem fechar" });
    expect(json(T.linhaDaArea(EM_DIA))).toEqual({ pend: false, titulo: "Betel", sub: "tudo pronto até outubro" });
    expect(T.linhaDaArea({ ...EM_DIA, ate: null }).sub).toBe("nenhum mês acabou ainda");
    expect(T.ordemDaArea([EM_DIA, VN, { ...EM_DIA, id: 9, nome: "Canaã" }]).map((x) => x.nome)).toEqual(["Vila Nova", "Betel", "Canaã"]);
    expect(T.notaDaArea).toBe("As notas das despesas, os extratos e os bens das congregações ainda não estão no sistema.");
  });
});

describe("a planilha do pacote (o regime de caixa, sem nome de membro)", () => {
  const P = { ...RESUMO, ateMes: 1, mesesDoPacote: ["2027-01"], hoje: "2027-02-20",
    diario: [{ dia: "2027-01-11", tipo: "Repasse", historico: "Repasse nº 1 de Vila Nova (01/01 a 10/01), recibo 0512", onde: "Vila Nova", entrada: 584000, saida: 0, entreCentros: 0 },
      { dia: "2027-01-20", tipo: "Saída", historico: "Conta de luz da Sede", onde: "Tesouro Geral", entrada: 0, saida: 4550, entreCentros: 0 }],
    razao: [{ centro: "Tesouro Geral", saldoInicial: 0, saldoFinal: 95450, linhas: [{ dia: "2027-01-01", tipo: "Saldo de abertura", historico: "Saldo de abertura", valor: 100000, saldo: 100000 },
      { dia: "2027-01-20", tipo: "Saída", historico: "Conta de luz da Sede", valor: -4550, saldo: 95450 }] }],
    balancetes: [{ mes: "2027-01", resultado: RESULTADO, saldos: [{ centro: "Tesouro Geral", saldo: 95450 }] }] };
  test("o nome do arquivo: o ano e até que mês", () => {
    expect(T.nomeDaPlanilha(P)).toBe("pacote-do-contador-2027-ate-janeiro.xlsx");
  });
  test("as 5 abas: o pacote, o resultado, o diário, o razão e os balancetes; o dinheiro em reais (número), as datas dd/mm/aaaa", () => {
    const abas = json(T.planilhaDoPacote(P));
    expect(abas.map((a) => a.nome)).toEqual(["O pacote", "Resultado do período", "Livro diário", "Livro razão", "Balancetes"]);
    const capa = abas[0].linhas;
    expect(capa[0][0]).toBe("O pacote do contador · 2027");
    expect(capa).toContainEqual(["Meses", "janeiro de 2027 (fechado pelo Conselho Fiscal)"]);
    expect(capa).toContainEqual(["Regime", "de caixa: o que a Tesouraria Geral recebeu e pagou"]);
    expect(capa).toContainEqual(["Escritório", "Escritório Contábil Boa Fé · Ricardo Lemos"]);
    expect(capa).toContainEqual(["Gerado em", "20/02/2027"]);
    expect(capa).toContainEqual(["Extratos conciliados", "ainda não no sistema"]);
    const res = abas[1].linhas;
    expect(res).toContainEqual(["Dízimos", 79642]);
    expect(res).toContainEqual(["Total das receitas", 81240]);
    expect(res).toContainEqual(["Superávit do período", 44003]);
    const di = abas[2].linhas;
    expect(di[0]).toEqual(["Dia", "Tipo", "Histórico", "Onde", "Entrada (R$)", "Saída (R$)", "Entre centros (R$)"]);
    expect(di[1]).toEqual(["11/01/2027", "Repasse", "Repasse nº 1 de Vila Nova (01/01 a 10/01), recibo 0512", "Vila Nova", 5840, 0, 0]);
    expect(di[2][5]).toBe(45.5);
    const rz = abas[3].linhas;
    expect(rz).toContainEqual(["Tesouro Geral", "", "Saldo antes do ano", "", 0]);
    expect(rz).toContainEqual(["01/01/2027", "Saldo de abertura", "Saldo de abertura", 1000, 1000]);
    expect(rz).toContainEqual(["", "", "Saldo final", "", 954.5]);
    const bal = abas[4].linhas;
    expect(bal).toContainEqual(["Balancete de janeiro de 2027"]);
    expect(bal).toContainEqual(["Tesouro Geral", 954.5]);
    expect(abas.every((a) => Array.isArray(a.larguras) && a.larguras.length > 0)).toBe(true);
  });
});

// #159 (16/12/2026): o mês refeito no novo fechamento de um mês reaberto: a marca na capa e no balancete do mês
describe("#159: a planilha do pacote com o mês refeito depois da reabertura", () => {
  const P = { ...RESUMO, ateMes: 1, mesesDoPacote: ["2027-01"], hoje: "2027-03-20", diario: [], razao: [],
    balancetes: [{ mes: "2027-01", resultado: RESULTADO, saldos: [] }], refeitos: [{ mes: "2027-01", dia: "2027-03-12" }] };
  test("a capa diz o mês refeito e o balancete dele leva a marca", () => {
    const abas = json(T.planilhaDoPacote(P));
    expect(abas[0].linhas).toContainEqual(["Refeitos na reabertura", "janeiro (refeito em 12/03/2027, depois da reabertura)"]);
    expect(abas[4].linhas).toContainEqual(["Balancete de janeiro de 2027 · Refeito em 12/03/2027, depois da reabertura"]);
  });
  test("sem mês refeito, nada muda", () => {
    const abas = json(T.planilhaDoPacote({ ...P, refeitos: [] }));
    expect(abas[0].linhas.some((l) => l[0] === "Refeitos na reabertura")).toBe(false);
    expect(abas[4].linhas).toContainEqual(["Balancete de janeiro de 2027"]);
  });
});

describe("#159: o resumo diz o mês refeito depois da reabertura", () => {
  test("a nota debaixo do resultado: cada mês refeito, com o dia; sem nenhum, nada", () => {
    expect(T.notaDosRefeitos({ refeitos: [{ mes: "2027-01", dia: "2027-03-12" }] })).toBe("Janeiro refeito em 12/03/2027, depois da reabertura.");
    expect(T.notaDosRefeitos({ refeitos: [{ mes: "2027-01", dia: "2027-03-12" }, { mes: "2027-02", dia: "2027-04-02" }] }))
      .toBe("Janeiro refeito em 12/03/2027 e fevereiro refeito em 02/04/2027, depois da reabertura.");
    expect(T.notaDosRefeitos({ refeitos: [] })).toBeNull();
    expect(T.notaDosRefeitos({})).toBeNull();
  });
});
