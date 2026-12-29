// O fechamento do mês pelo Conselho Fiscal (FASE 10, Financeiro, parte 11b, issue #135; rodada 28, "r28-fechamento", com o "reabrir" da r27): os
// textos da TELA (front/src/financeiro/fechamento.ts), como o desenho escreve. O arquivo .ts é carregado direto (o Node tira os tipos, como em
// finAberturasTela.test.js), com os textos comuns de lancamentos.ts e a ida ao servidor simulada. Dados de mentira: os do desenho.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "diaComSemana", "nomeDoMes", "NomeDoMes", "centavos", "soValor", "folhaTxt", "mudouNaCorrecao", "NOME_TIPO", "NOME_FORMA"];
const NOMES = ["diaHora", "diaMes", "tituloDaAuditoria", "subDaAuditoria", "etiquetaDoMes", "numerosDoConselho", "filaDoConselho", "atalhoDaCorrecao", "fatosDaNota",
  "votosDaConferencia", "notaDaConferencia", "marcaDaNota", "anexoDaNota", "tituloNaTabela", "acaoDaLinha", "avisoDoLocal", "numerosDoLocalCelular",
  "travadaTexto", "problemaTexto", "numerosDaArea", "numerosDaAreaCelular", "subDaLinhaArea", "diferencaTexto", "subDoPedido", "fatosDoPedido", "etiquetaTravada", "conferirPedido",
  "tituloDaCorrecao", "subDaCorrecao", "votosDaCorrecao", "etiquetaDaCorrecao", "linhasDaTrilha", "PASSOS_FINAL", "estadoDoPassoFinal", "tituloDoFinal",
  "subDoFinal", "etiquetaDasTravadas", "votosDoFinal", "etiquetaDoVotoFinal", "prestacaoTexto", "avisoDoFinal", "notaSemVotoFinal", "tituloDaReabertura",
  "subDaReabertura", "passosDaReabertura", "votosDaReabertura", "etiquetaDaReabertura", "trilhaDaReabertura", "pedidoDaReabertura", "vistaInicial",
  "notaSemConferir", "tresTexto", "dataBr", "notasDaTabela", "botoesDaReabertura", "linhasDasCorrigidas", "fatosDaDespesa", "anexosDaDespesa", "avisoSemNota"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const js = semTipos("fechamento.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, Intl, ...lanc });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));

// os conselheiros do desenho (R27_CF) e as notas de novembro de 2026
const CONS = [{ id: 1, nome: "Ana Lúcia Ramos" }, { id: 2, nome: "Paulo Mendes" }, { id: 3, nome: "Sérgio Lopes" }];
const votos = (v) => CONS.map((c, i) => ({ id: c.id, nome: c.nome, eu: c.id === 2, voto: v[i] ? v[i][0] : null, em: v[i] ? v[i][1] : null }));
const nota = (o) => ({ id: "M1", tipo: "MOVIMENTO", tipoMovimento: "SAIDA", natureza: "despesa", dia: "2026-11-18", titulo: "Bela Vista · conserto do portão", valor: 68000,
  lancadaPor: { id: 9, nome: "Márcia Lopes", de: "tesouraria de Bela Vista" }, centro: "Bela Vista", categoria: null, congregacaoId: null, comprovante: true,
  arquivo: "recibo-portao-233.pdf", estornada: false, recibo: null, conta: true, estado: "conferencia", confere: 1, travadaEm: null, problema: null,
  votos: votos([["CONFERE", "2026-11-19T00:40:00.000Z"]]), correcao: null, correcoes: 0, possoConferir: true, possoResponder: false, possoPedirCorrecao: false, ...o });

// #218 (r38, "depois"): a despesa da congregação na fila do Conselho Fiscal
describe("a despesa da congregação", () => {
  const luz = { congregacao: "Vila Nova", tipo: "Luz", detalhe: "conta de janeiro", jeito: "COMUM", quemPaga: "GERAL", de: "CONTA_GERAL", nota: "boleto-luz-janeiro.jpg",
    aceita: { em: "2027-02-09T13:00:00.000Z", por: "João da Silva" }, caixa: { antes: 15000, depois: -3000 } };
  const d = (x = {}, o = {}) => nota({ id: "D5", tipo: "DESPESA", tipoMovimento: null, dia: "2027-02-12", titulo: "Vila Nova · Luz, conta de janeiro", valor: 18000, arquivo: "comprovante-pagamento-luz.jpg",
    congregacaoId: 2, esperaNota: false, despesa: { ...luz, ...x }, ...o });
  const semNota = d({ detalhe: "produtos de limpeza", nota: null }, { id: "D3", dia: "2027-02-10", possoConferir: false, esperaNota: true, confere: 0 });
  const fatos = (x, cel) => json(T.fatosDaDespesa(d(x), d(x).despesa, cel));
  test("o cartão, como o desenho escreve: a despesa, quem pagou, o dinheiro (com o caixa antes e depois) e quem aceitou", () => {
    expect(fatos({}, false)).toEqual([["A despesa", "Luz · conta de janeiro · comum"], ["Quem pagou", "a Tesouraria Geral, em 12/02 (Conta geral, Cora)"],
      ["O dinheiro", "R$ 180,00 do caixa de Vila Nova (tinha R$ 150,00)\no caixa ficou em −R$ 30,00, a recompor"], ["Aceita", "09/02, por João da Silva (Tesouraria Geral)"]]);
    expect(fatos({}, true)).toEqual([["A despesa", "Luz · conta de janeiro · comum"], ["Quem pagou", "a Geral, 12/02"],
      ["O dinheiro", "R$ 180,00 do caixa de Vila Nova\no caixa ficou em −R$ 30,00"], ["Aceita", "09/02, João da Silva"]]);
  });
  test("a reposta diz que a congregação pagou; a fixa sai antes de dividir, sem mexer no caixa", () => {
    expect(fatos({ quemPaga: "CONGREGACAO", de: "ESPECIE" }, false)[1][1]).toBe("Vila Nova, reposta pela Tesouraria Geral em 12/02 (espécie)");
    expect(fatos({ quemPaga: "CONGREGACAO" }, true)[1][1]).toBe("Vila Nova, reposta em 12/02");
    expect(fatos({ caixa: { antes: 20000, depois: 2000 } }, false)[2][1]).toBe("R$ 180,00 do caixa de Vila Nova (tinha R$ 200,00)\no caixa ficou em R$ 20,00");
    const fixa = fatos({ jeito: "FIXA", caixa: null }, false);
    expect([fixa[0][1], fixa[2][1]]).toEqual(["Luz · conta de janeiro · fixa", "R$ 180,00 pela Tesouraria Geral\nsai antes de dividir os 60% e 40%"]);
    expect(JSON.stringify(fixa)).not.toMatch(/descont/i);
  });
  test("os anexos: a nota e o comprovante; sem a nota, só o comprovante", () => {
    expect(json(T.anexosDaDespesa(d(), d().despesa))).toEqual([{ qual: "nota", nome: "boleto-luz-janeiro.jpg", sub: "a nota, mandada por Vila Nova" },
      { qual: "comprovante", nome: "comprovante-pagamento-luz.jpg", sub: "o comprovante, anexado pela Geral" }]);
    expect(json(T.anexosDaDespesa(semNota, semNota.despesa)).map((x) => x.qual)).toEqual(["comprovante"]);
  });
  test("a fila: a sem a nota fica nela, com a câmera, conta no número e não pode ser conferida", () => {
    const f = json(T.filaDoConselho({ notas: [d(), semNota, nota({ natureza: "entrada" })] }, "Despesas", 9));
    expect(f.total).toBe(2);
    expect(f.vistas.map((x) => [x.sub, x.icone, x.posso])).toEqual([["com a nota", "recibo", true], ["falta a nota: espera para conferir", "camera", false]]);
    expect(T.numerosDoConselho({ mes: "2027-02", notas: [d(), semNota], correcoesPedidas: [] })[2].valor).toBe("2");
    expect(T.notaSemConferir(semNota)).toBe("Falta a nota: a despesa só é conferida quando a nota chegar.");
    expect(T.marcaDaNota(semNota).tipo).toBe("semNota");
  });
  test("o aviso da despesa sem a nota: uma, várias, no celular e nenhuma", () => {
    expect(json(T.avisoSemNota({ notas: [d(), semNota] }, false))).toEqual({ forte: "A despesa sem a nota espera.",
      resto: "A de produtos de limpeza de Vila Nova fica na fila com “falta a nota” e só é conferida quando a nota chegar. Se não chegar até o fechamento, o mês fecha assim mesmo, com advertência." });
    expect(T.avisoSemNota({ notas: [semNota, semNota] }, false).resto).toMatch(/^As 2 sem a nota ficam na fila/);
    expect(T.avisoSemNota({ notas: [semNota] }, true).resto).toBe("Sem a nota, espera. No fechamento, o mês fecha com advertência.");
    expect(T.avisoSemNota({ notas: [d()] }, false)).toBeNull();
  });
  test("a sem a nota não segura o mês: fora da conta das travadas, e o conselheiro começa no fechamento final", () => {
    expect(json(T.etiquetaDasTravadas([d({}, { estado: "travada" }), semNota]))).toEqual({ texto: "Notas travadas: 1 de 1", tom: "verde" });
    expect(T.vistaInicial({ nivel: "conselho", notas: [semNota], estado: "aberto", correcoesPedidas: [], final: { acabou: true }, ultimoFechado: null })).toBe("final");
  });
});

describe("as datas", () => {
  test("o dia e a hora de Brasília ('18/11 21h40'), o dia e o mês, o dia completo", () => {
    expect(T.diaHora("2026-11-19T00:40:00.000Z")).toBe("18/11 21h40");
    expect(T.diaMes("2026-11-03")).toBe("03/11");
    expect(T.dataBr("2026-11-16")).toBe("16/11/2026");
    expect(T.diaHora(null)).toBe("");
  });
});

describe("o alto da auditoria", () => {
  test("o título de cada nível", () => {
    expect(T.tituloDaAuditoria({ nivel: "conselho", mes: "2026-11" })).toBe("Auditoria de novembro: nota por nota");
    expect(T.tituloDaAuditoria({ nivel: "geral", mes: "2026-11" })).toBe("Auditoria de novembro: nota por nota");
    expect(T.tituloDaAuditoria({ nivel: "local", mes: "2026-11", congregacao: "Vila Nova" })).toBe("Auditoria de novembro: as notas de Vila Nova");
    expect(T.tituloDaAuditoria({ nivel: "area", mes: "2026-11", area: "Área 2" })).toBe("Auditoria de novembro: Área 2");
    expect(T.tituloDaAuditoria({ nivel: "area", mes: "2026-11", area: null })).toBe("Auditoria de novembro: a sua área");
  });
  test("a linha de baixo: o conselho com a hora; a congregação e a área só com o dia", () => {
    expect(T.subDaAuditoria({ nivel: "conselho", hoje: "2026-11-19", hora: "20h10" })).toBe("o Conselho Fiscal confere cada nota logo que ela entra · quinta, 19/11/2026, 20h10");
    expect(T.subDaAuditoria({ nivel: "local", hoje: "2026-11-20", hora: "9h" })).toBe("o Conselho Fiscal confere cada nota logo que ela entra · sexta, 20/11/2026");
    expect(T.subDaAuditoria({ nivel: "area", hoje: "2026-11-20", hora: "9h" })).toBe("a área acompanha · sexta, 20/11/2026");
  });
  test("a etiqueta do mês", () => {
    expect(json(T.etiquetaDoMes("2026-11", "aberto"))).toEqual({ texto: "Novembro aberto", tom: "azul" });
    expect(json(T.etiquetaDoMes("2026-10", "fechado"))).toEqual({ texto: "Outubro fechado", tom: "verde" });
    expect(json(T.etiquetaDoMes("2026-10", "reaberto"))).toEqual({ texto: "Outubro reaberto", tom: "ouro" });
  });
  test("os 4 números do conselheiro", () => {
    const notas = [nota({ id: "M1" }), nota({ id: "M2", estado: "travada", possoConferir: false }), nota({ id: "M3", possoConferir: false }), nota({ id: "M4", estado: "problema", possoConferir: false })];
    const pedidos = [{ id: 7, possoVotar: true }];
    expect(json(T.numerosDoConselho({ mes: "2026-11", notas, correcoesPedidas: pedidos }))).toEqual([
      { valor: "4", rotulo: "Notas de novembro", sub: "entradas e despesas, até agora", tom: "" },
      { valor: "1", rotulo: "Travadas", sub: "2 de 3 conferiram", tom: "verde" },
      { valor: "1", rotulo: "Esperando você", sub: "das 2 em conferência", tom: "ouro" },
      { valor: "1", rotulo: "Pedido de correção", sub: "a Tesouraria Geral pediu", tom: "roxo" }]);
    expect(T.numerosDoConselho({ mes: "2026-11", notas, correcoesPedidas: [pedidos[0], { id: 8, possoVotar: false }] })[3].rotulo).toBe("Pedidos de correção");
  });
});

describe("a fila do conselheiro", () => {
  const notas = [nota({ id: "M1", dia: "2026-11-19", natureza: "entrada", titulo: "Cidade Jardim · 2º repasse: dízimos e ofertas", valor: 431000 }),
    nota({ id: "M2", dia: "2026-11-19", titulo: "Monte Sião · conta de água", valor: 14500, confere: 0 }), nota({ id: "M3", possoConferir: false }),
    ...[4, 5, 6, 7, 8, 9].map((i) => nota({ id: `M${i}`, dia: "2026-11-17" }))];
  test("as notas que esperam o meu voto, as mais novas primeiro (como o servidor manda); 6 à vista e o resto", () => {
    const f = T.filaDoConselho({ notas }, "Todas", 6);
    expect(f.total).toBe(8);
    expect(f.vistas.length).toBe(6);
    expect(f.resto).toBe("+ 2 notas · as mais novas primeiro");
    expect(json(f.vistas[0])).toEqual({ id: "M1", dia: "19/11", titulo: "Cidade Jardim · 2º repasse: dízimos e ofertas", sub: "entrada", valor: "R$ 4.310,00", confere: 1, icone: null, posso: true });
  });
  test("os filtros: Entradas e Despesas", () => {
    expect(T.filaDoConselho({ notas }, "Entradas", 6).vistas.map((x) => x.id)).toEqual(["M1"]);
    expect(T.filaDoConselho({ notas }, "Despesas", 6).total).toBe(7);
    expect(T.filaDoConselho({ notas: [] }, "Todas", 6).resto).toBe("");
    expect(T.filaDoConselho({ notas: notas.slice(0, 8) }, "Todas", 6).resto).toBe("+ 1 nota · as mais novas primeiro");
  });
  test("o atalho do pedido de correção que espera o meu voto", () => {
    expect(T.atalhoDaCorrecao({ titulo: "Sede administrativa · conta de luz" })).toBe("Pedido de correção: Sede administrativa · conta de luz ›");
  });
});

describe("a nota aberta para conferir", () => {
  test("os fatos: o notebook com 4 linhas; o celular, 3 e o nome curto", () => {
    expect(json(T.fatosDaNota(nota({ tipoMovimento: "ENTRADA", natureza: "entrada", categoria: "outra entrada" }), false))).toEqual([["Dia", "quarta, 18/11/2026"],
      ["Lançada por", "Márcia Lopes · tesouraria de Bela Vista"], ["Centro de custo", "Bela Vista"], ["Tipo de entrada", "outra entrada"]]);
    expect(json(T.fatosDaNota(nota({}), true))).toEqual([["Dia", "quarta, 18/11/2026"], ["Lançada por", "Márcia Lopes (Bela Vista)"], ["Centro de custo", "Bela Vista"]]);
    expect(json(T.fatosDaNota(nota({ tipo: "REPASSE", recibo: "0012", lancadaPor: { id: 9, nome: "Rute Santos", de: "tesouraria de Vila Nova" } }), false))[3])
      .toEqual(["Recibo da Geral", "nº 0012"]);
    expect(T.fatosDaNota(nota({}), false).length).toBe(3);
  });
  test("as 3 conferências: quem conferiu, a sua e quem falta", () => {
    expect(json(T.votosDaConferencia(nota({})))).toEqual([
      { id: 1, nome: "Ana Lúcia Ramos", estado: "sim", texto: "conferiu · 18/11 21h40" },
      { id: 2, nome: "Paulo Mendes (você)", estado: "voce", texto: "falta a sua" },
      { id: 3, nome: "Sérgio Lopes", estado: "falta", texto: "ainda não" }]);
    const p = T.votosDaConferencia(nota({ votos: votos([null, null, ["PROBLEMA", "2026-11-20T01:10:00.000Z"]]), possoConferir: false }));
    expect(json(p[2])).toEqual({ id: 3, nome: "Sérgio Lopes", estado: "nao", texto: "viu um problema · 19/11 22h10" });
    expect(p[1].estado).toBe("falta");
  });
  test("o texto de baixo do cartão e o '1 de 3'", () => {
    expect(T.notaDaConferencia(nota({}), false)).toBe("Com a sua conferência, são 2 de 3: a nota trava, e ninguém mais muda. Achou um problema? Escreva o que é: a tesouraria corrige antes de travar.");
    expect(T.notaDaConferencia(nota({}), true)).toBe("Com a sua conferência, são 2 de 3: a nota trava.");
    expect(T.notaDaConferencia(nota({ confere: 0 }), false)).toBe("Com a sua conferência, é 1 de 3: falta mais uma para travar. Achou um problema? Escreva o que é: a tesouraria corrige antes de travar.");
    expect(T.tresTexto(1)).toBe("1 de 3");
  });
  test("sem a conferência a dar, o porquê", () => {
    expect(T.notaSemConferir(nota({ estado: "travada", possoConferir: false }))).toBe("Travada: ninguém muda. Só pelo pedido de correção, que o Conselho Fiscal confere de novo.");
    expect(T.notaSemConferir(nota({ estado: "problema", possoConferir: false }))).toBe("Com problema: espera a tesouraria corrigir.");
    expect(T.notaSemConferir(nota({ possoConferir: false, votos: votos([null, ["CONFERE", "2026-11-19T00:40:00.000Z"]]) }))).toBe("Você já conferiu esta nota.");
    expect(T.notaSemConferir(nota({ possoConferir: false, lancadaPor: { id: 2, nome: "Paulo Mendes", de: "Tesouraria Geral" } }))).toBe("Você lançou esta nota: quem confere são os outros conselheiros.");
  });
  test("o comprovante: o nome do arquivo e o valor; o repasse não tem", () => {
    expect(json(T.anexoDaNota(nota({})))).toEqual({ nome: "recibo-portao-233.pdf", sub: "o comprovante da despesa · R$ 680,00" });
    expect(T.anexoDaNota(nota({ tipo: "REPASSE", comprovante: false, arquivo: null }))).toBeNull();
  });
});

describe("a tabela da congregação e da Geral", () => {
  test("a marca: travada, com problema, correção pedida ou as bolinhas", () => {
    expect(json(T.marcaDaNota(nota({ estado: "travada", confere: 2 })))).toEqual({ tipo: "travada", confere: 2 });
    expect(T.marcaDaNota(nota({ estado: "problema" })).tipo).toBe("problema");
    expect(T.marcaDaNota(nota({ estado: "travada", correcao: { id: 1, antes: 1, depois: 2, aceitas: 0 } })).tipo).toBe("correcao");
    expect(json(T.marcaDaNota(nota({ confere: 0 })))).toEqual({ tipo: "bolinhas", confere: 0 });
  });
  test("a ordem: a tabela do notebook do dia 1 em diante, a lista do celular das mais novas primeiro (o desenho)", () => {
    const L = [nota({ id: "R3", dia: "2026-11-20" }), nota({ id: "M7", dia: "2026-11-20" }), nota({ id: "R2", dia: "2026-11-10" }), nota({ id: "R1", dia: "2026-11-03" })];
    expect(T.notasDaTabela(L, false).map((n) => n.id)).toEqual(["R1", "R2", "M7", "R3"]);
    expect(T.notasDaTabela(L, true).map((n) => n.id)).toEqual(["R3", "M7", "R2", "R1"]);
    expect(L.map((n) => n.id)).toEqual(["R3", "M7", "R2", "R1"]);
  });
  test("o nome na tabela: a congregação tira o nome dela da frente", () => {
    expect(T.tituloNaTabela(nota({ tipo: "REPASSE", titulo: "Vila Nova · 1º repasse: dízimos e ofertas" }), "local")).toBe("1º repasse: dízimos e ofertas");
    expect(T.tituloNaTabela(nota({}), "geral")).toBe("Bela Vista · conserto do portão");
  });
  test("a ação da linha: corrigir o problema, pedir a correção da travada", () => {
    expect(T.acaoDaLinha(nota({ estado: "problema", possoResponder: true }))).toBe("Corrigir ›");
    expect(T.acaoDaLinha(nota({ estado: "travada", possoPedirCorrecao: true }))).toBe("Pedir correção");
    expect(T.acaoDaLinha(nota({ estado: "travada" }))).toBe("");
  });
  test("o aviso do alto: o mês aberto; e o mês fechado", () => {
    expect(json(T.avisoDoLocal({ mes: "2026-11", estado: "aberto", fechadoEm: null }, false))).toEqual({ forte: "Novembro continua aberto:", resto: "lance normalmente. A nota que 2 dos 3 conselheiros conferiram fica travada." });
    expect(json(T.avisoDoLocal({ mes: "2026-11", estado: "aberto", fechadoEm: null }, true))).toEqual({ forte: "", resto: "Novembro continua aberto: lance normalmente." });
    expect(json(T.avisoDoLocal({ mes: "2026-10", estado: "fechado", fechadoEm: "2026-11-10" }, false))).toEqual({ forte: "Outubro fechado pelo Conselho Fiscal em 10/11/2026:", resto: "nada mais muda nas notas dele." });
  });
  test("os números do celular, o problema e a nota travada", () => {
    const ns = [nota({ estado: "travada" }), nota({ estado: "travada" }), nota({ estado: "problema" }), nota({})];
    expect(json(T.numerosDoLocalCelular(ns))).toEqual([{ valor: "2 de 4", rotulo: "notas travadas", tom: "" }, { valor: "1", rotulo: "com problema", tom: "verm" }]);
    expect(json(T.problemaTexto(nota({ estado: "problema", problema: { membro: 3, nome: "Sérgio Lopes", motivo: "Falta a foto da conta.", em: "2026-11-20T01:10:00.000Z" } }))))
      .toEqual({ quem: "Sérgio Lopes, 19/11 22h10:", motivo: "“Falta a foto da conta.”" });
    expect(T.travadaTexto("geral")).toBe("Ninguém muda. Se tiver erro, abra a nota e peça a correção, com a justificativa: o Conselho Fiscal confere de novo, e a nota é corrigida sem estorno.");
    expect(T.travadaTexto("local")).toBe("Ninguém muda. Se o repasse travado tiver erro, avise a Tesouraria Geral: só o Conselho Fiscal, reabrindo o mês, muda o que já travou.");
  });
});

describe("a área", () => {
  const cs = [{ id: 1, nome: "Vila Nova", area: "Área 2", notas: 14, travadas: 11, conferencia: 2, problema: 1, correcoes: 0 },
    { id: 2, nome: "Cidade Jardim", area: "Área 2", notas: 9, travadas: 9, conferencia: 0, problema: 0, correcoes: 0 }];
  test("os 4 números e a linha do celular", () => {
    expect(json(T.numerosDaArea("2026-11", cs))).toEqual([
      { valor: "23", rotulo: "Notas da área em novembro", sub: "até agora", tom: "" }, { valor: "20", rotulo: "Travadas", sub: "2 de 3 conferiram", tom: "verde" },
      { valor: "2", rotulo: "Em conferência", sub: "esperando os conselheiros", tom: "" }, { valor: "1", rotulo: "Com problema", sub: "a congregação corrige", tom: "verm" }]);
    expect(json(T.numerosDaAreaCelular(cs))).toEqual([{ valor: "20 de 23", rotulo: "notas travadas", tom: "" }, { valor: "1", rotulo: "com problema", tom: "verm" }]);
    expect(T.subDaLinhaArea(cs[0])).toBe("11 de 14 travadas · 1 com problema");
    expect(T.subDaLinhaArea(cs[1])).toBe("9 de 9 travadas");
  });
});

describe("o pedido de correção (a Tesouraria Geral)", () => {
  const luz = nota({ id: "M9", titulo: "Sede administrativa · conta de luz", valor: 124860, dia: "2026-11-16", centro: "Sede administrativa", estado: "travada",
    travadaEm: "2026-11-20T00:15:00.000Z", lancadaPor: { id: 5, nome: "João da Silva", de: "Tesouraria Geral" },
    votos: votos([["CONFERE", "2026-11-18T23:02:00.000Z"], null, ["CONFERE", "2026-11-20T00:15:00.000Z"]]) });
  test("a diferença, a etiqueta da travada e a linha de baixo", () => {
    expect(T.diferencaTexto(124860, 128460)).toBe("diferença + R$ 36,00");
    expect(T.diferencaTexto(128460, 124860)).toBe("diferença − R$ 36,00");
    expect(T.diferencaTexto(124860, null)).toBe("");
    expect(T.etiquetaTravada(luz)).toBe("travada em 19/11");
    expect(T.subDoPedido({ mes: "2026-11", hoje: "2026-11-20", hora: "10h30" })).toBe("Fechamento do mês · novembro continua aberto · sexta, 20/11/2026, 10h30");
  });
  test("os fatos da nota como está (o celular, 2)", () => {
    expect(json(T.fatosDoPedido(luz, false))).toEqual([["Dia", "16/11/2026"], ["Lançada por", "João da Silva · Tesouraria Geral"], ["Centro de custo", "Sede administrativa"],
      ["Conferida por", "Ana Lúcia (18/11) e Sérgio (19/11)"]]);
    expect(T.fatosDoPedido(luz, true).length).toBe(2);
  });
  test("o pedido conferido antes de mandar", () => {
    expect(T.conferirPedido({ antes: 124860, valor: "1.284,60", justificativa: "Erro de digitação." })).toBe("");
    expect(T.conferirPedido({ antes: 124860, valor: "", justificativa: "x" })).toBe("Escreva o valor certo.");
    expect(T.conferirPedido({ antes: 124860, valor: "1.248,60", justificativa: "x" })).toBe("O valor certo é igual ao de agora.");
    expect(T.conferirPedido({ antes: 124860, valor: "1.284,60", justificativa: "  " })).toBe("Escreva a justificativa: o Conselho Fiscal confere com ela.");
  });
});

describe("o Conselho confere o pedido de correção", () => {
  const c = { id: 7, antes: 124860, depois: 128460, justificativa: "Erro de digitação.", pedidaPor: { id: 5, nome: "João da Silva" }, pedidaEm: "2026-11-20T13:32:00.000Z",
    situacao: "PEDIDA", possoVotar: true,
    votos: [{ id: 1, nome: "Ana Lúcia Ramos", eu: false, voto: "ACEITA", motivo: null, em: "2026-11-20T21:12:00.000Z" }, { id: 2, nome: "Paulo Mendes", eu: true, voto: null, motivo: null, em: null },
      { id: 3, nome: "Sérgio Lopes", eu: false, voto: null, motivo: null, em: null }] };
  test("o título, a linha de baixo e a etiqueta", () => {
    expect(T.tituloDaCorrecao("Sede administrativa · conta de luz")).toBe("Pedido de correção: Sede administrativa · conta de luz");
    expect(T.subDaCorrecao(c, { hoje: "2026-11-20", hora: "19h00" })).toBe("pedido por João da Silva (Tesouraria Geral) em 20/11, 10h32 · sexta, 20/11/2026, 19h00");
    expect(json(T.etiquetaDaCorrecao(c))).toEqual({ texto: "1 de 3 aceitou", tom: "ouro" });
    expect(json(T.etiquetaDaCorrecao({ ...c, situacao: "ACEITA" }))).toEqual({ texto: "aceita", tom: "verde" });
    expect(json(T.etiquetaDaCorrecao({ ...c, situacao: "RECUSADA" }))).toEqual({ texto: "não aceita", tom: "verm" });
  });
  test("os votos", () => {
    expect(json(T.votosDaCorrecao(c))).toEqual([{ id: 1, nome: "Ana Lúcia Ramos", estado: "sim", texto: "aceitou · 20/11 18h12" },
      { id: 2, nome: "Paulo Mendes (você)", estado: "voce", texto: "falta o seu" }, { id: 3, nome: "Sérgio Lopes", estado: "falta", texto: "ainda não" }]);
    expect(T.votosDaCorrecao({ ...c, votos: [{ ...c.votos[0], voto: "RECUSA", motivo: "Quero ver a conta." }] })[0].texto).toBe("não aceitou · 20/11 18h12");
  });
  test("a trilha: a hora, quem (em negrito) e o resto", () => {
    expect(json(T.linhasDaTrilha([{ em: "2026-11-16T12:20:00.000Z", quem: "João da Silva", texto: "João da Silva lançou: R$ 1.248,60" },
      { em: "2026-11-20T00:15:00.000Z", quem: "Sérgio Lopes", texto: "Sérgio Lopes conferiu. Travada (2 de 3)" }]))).toEqual([
      { quando: "16/11 09h20", quem: "João da Silva", resto: " lançou: R$ 1.248,60" }, { quando: "19/11 21h15", quem: "Sérgio Lopes", resto: " conferiu. Travada (2 de 3)" }]);
  });
});

describe("o fechamento final", () => {
  const final = { acabou: true, anteriorFechado: true, prestacaoEm: "2026-12-18", possoVotar: true, lista: { pronto: true, itens: [] },
    votos: [{ id: 1, nome: "Ana Lúcia Ramos", eu: false, voto: "FECHAR", motivo: null, em: "2026-12-17T21:40:00.000Z" }, { id: 2, nome: "Paulo Mendes", eu: true, voto: null, motivo: null, em: null },
      { id: 3, nome: "Sérgio Lopes", eu: false, voto: null, motivo: null, em: null }] };
  test("os 5 passos: o voto da maioria é agora; fechado, todos feitos", () => {
    expect(json(T.PASSOS_FINAL)).toEqual([["Notas entram", "conferidas ao vivo"], ["Travadas", "2 de 3 em cada nota"], ["Correções", "pedidas e conferidas"],
      ["Fechamento final", "o voto da maioria"], ["Fechado", "nada mais entra"]]);
    expect([0, 1, 2, 3, 4].map((i) => T.estadoDoPassoFinal(i, "aberto"))).toEqual(["ok", "ok", "ok", "agora", "depois"]);
    expect([0, 1, 2, 3, 4].map((i) => T.estadoDoPassoFinal(i, "fechado"))).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  });
  test("o título, a linha de baixo e as travadas", () => {
    expect(T.tituloDoFinal("2026-11")).toBe("Fechamento final: novembro de 2026");
    expect(T.subDoFinal({ hoje: "2026-12-17", hora: "19h30" })).toBe("com tudo conferido, perto da prestação de contas · quinta, 17/12/2026, 19h30");
    expect(json(T.etiquetaDasTravadas([nota({ estado: "travada" }), nota({ estado: "travada" })]))).toEqual({ texto: "Notas travadas: 2 de 2", tom: "verde" });
    expect(json(T.etiquetaDasTravadas([nota({ estado: "travada" }), nota({}), nota({ conta: false })]))).toEqual({ texto: "Notas travadas: 1 de 2", tom: "ouro" });
  });
  test("os votos, a etiqueta e a prestação de contas", () => {
    expect(json(T.votosDoFinal(final))).toEqual([{ id: 1, nome: "Ana Lúcia Ramos", estado: "sim", texto: "votou: fechar · 17/12 18h40" },
      { id: 2, nome: "Paulo Mendes (você)", estado: "voce", texto: "falta o seu voto" }, { id: 3, nome: "Sérgio Lopes", estado: "falta", texto: "ainda não votou" }]);
    expect(T.votosDoFinal({ ...final, votos: [{ ...final.votos[0], voto: "AINDA_NAO", motivo: "Quero ver o extrato." }] })[0].texto).toBe("ainda não: Quero ver o extrato.");
    expect(json(T.etiquetaDoVotoFinal(final, "aberto"))).toEqual({ texto: "Votando · 1 de 3", tom: "ouro" });
    expect(json(T.etiquetaDoVotoFinal(final, "fechado"))).toEqual({ texto: "Fechado", tom: "verde" });
    expect(T.prestacaoTexto("2026-12-18")).toBe("sexta, 18/12");
  });
  test("o aviso e o porquê de não votar", () => {
    expect(T.avisoDoFinal("2026-11", false)).toEqual({ forte: "Fechado, nada mais entra em novembro:", resto: "o que chegar depois cai em dezembro. Reabrir só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data." });
    expect(T.avisoDoFinal("2026-11", true)).toEqual({ forte: "Fechado, nada mais entra em novembro.", resto: "Reabrir só com a maioria e o Ministério." });
    expect(T.notaSemVotoFinal({ ...final, acabou: false, possoVotar: false }, { mes: "2026-11", estado: "aberto", souConselheiro: true })).toBe("O voto final é depois do fim de novembro.");
    expect(T.notaSemVotoFinal({ ...final, anteriorFechado: false, possoVotar: false }, { mes: "2026-11", estado: "aberto", souConselheiro: true })).toBe("Feche outubro antes de novembro.");
    expect(T.notaSemVotoFinal({ ...final, possoVotar: false }, { mes: "2026-11", estado: "fechado", souConselheiro: true })).toBe("Novembro está fechado: nada mais entra.");
    expect(T.notaSemVotoFinal({ ...final, possoVotar: false }, { mes: "2026-11", estado: "aberto", souConselheiro: false })).toBe("Quem vota são os 3 titulares do Conselho Fiscal.");
    expect(T.notaSemVotoFinal({ ...final, votos: [{ ...final.votos[1], voto: "FECHAR" }] }, { mes: "2026-11", estado: "aberto", souConselheiro: true })).toBe("Você votou pelo fechamento. Pode mudar o voto até o mês fechar.");
  });
  test("#159 (o I1 do portão): as folhas corrigidas no mês reaberto, e quem corrigiu não vota", () => {
    expect(T.notaSemVotoFinal({ ...final, possoVotar: false, corrigiNaReabertura: true }, { mes: "2026-11", estado: "aberto", souConselheiro: true }))
      .toBe("Você corrigiu folha de novembro na reabertura: o novo fechamento é votado pelos outros conselheiros.");
    // o N1 da reconferência (LGPD): o painel não traz quem deu (nem a ficha nem o nome), só que o nome mudou
    const lado = (valor, tipo = "DIZIMO") => ({ tipo, forma: "ESPECIE", valor, voluntaria: null });
    expect(json(T.linhasDasCorrigidas([
      { folha: 70054, congregacao: "Vila Nova", antes: lado(20000), depois: lado(10000), mudouQuem: false, motivo: "o valor não confere com a folha", por: "Rute Santos",
        em: "2027-03-12T13:05:00.000Z" },
      { folha: 70052, congregacao: "Vila Nova", antes: lado(100000, "OFERTA_CULTO"), depois: lado(100000), mudouQuem: false, motivo: "era dízimo", por: null,
        em: "2027-03-12T13:20:00.000Z" },
      { folha: 70053, congregacao: "Vila Nova", antes: lado(80000), depois: lado(70000), mudouQuem: true, motivo: "o nome e o valor", por: "Rute Santos",
        em: "2027-03-12T13:30:00.000Z" }
    ]))).toEqual([
      { titulo: "Folha 70.054 · Vila Nova", muda: "valor 200,00 → 100,00", quem: "Rute Santos · 12/03 10h05: “o valor não confere com a folha”" },
      { titulo: "Folha 70.052 · Vila Nova", muda: "tipo Oferta de culto → Dízimo", quem: "— · 12/03 10h20: “era dízimo”" },
      { titulo: "Folha 70.053 · Vila Nova", muda: "valor 800,00 → 700,00; o nome de quem deu", quem: "Rute Santos · 12/03 10h30: “o nome e o valor”" }
    ]);
    expect(json(T.linhasDasCorrigidas([]))).toEqual([]);
  });
});

describe("reabrir o mês fechado", () => {
  const r = { id: 4, motivo: "o relatório de outubro de Monte Sião somou o mesmo bloco duas vezes", pedidaPor: { id: 1, nome: "Ana Lúcia Ramos" }, pedidaEm: "2026-12-12T21:40:00.000Z",
    situacao: "PEDIDA", decididaEm: null, ministerio: null, ata: null, ministerioEm: null,
    votos: [{ membro: 1, nome: "Ana Lúcia Ramos", voto: "REABRIR", em: "2026-12-12T21:41:00.000Z" }, { membro: 3, nome: "Sérgio Lopes", voto: "REABRIR", em: "2026-12-12T23:55:00.000Z" }] };
  test("o título e a linha de baixo", () => {
    expect(T.tituloDaReabertura("2026-10")).toBe("Reabrir outubro de 2026");
    expect(T.subDaReabertura({ hoje: "2026-12-15", hora: "20h10" })).toBe("mês fechado só reabre com a maioria do Conselho Fiscal e a autorização do Ministério · terça, 15/12/2026, 20h10");
  });
  test("os dois passos: a maioria feita, o Ministério falta", () => {
    expect(json(T.passosDaReabertura(r, false))).toEqual([{ ok: true, texto: "A maioria do Conselho Fiscal votou pela reabertura (2 de 3)" },
      { ok: false, texto: "A autorização do Ministério registrada, com a data" }]);
    expect(T.passosDaReabertura(r, true)[0].texto).toBe("A maioria do Conselho Fiscal votou (2 de 3)");
    expect(T.passosDaReabertura({ ...r, votos: r.votos.slice(0, 1), ministerio: "2026-12-15" }, false).map((x) => x.ok)).toEqual([false, true]);
  });
  test("os votos e a etiqueta", () => {
    expect(json(T.votosDaReabertura(r, CONS, 2))).toEqual([{ id: 1, nome: "Ana Lúcia Ramos", estado: "sim", texto: "reabrir · 12/12" },
      { id: 2, nome: "Paulo Mendes (você)", estado: "voce", texto: "falta o seu voto" }, { id: 3, nome: "Sérgio Lopes", estado: "sim", texto: "reabrir · 12/12" }]);
    expect(json(T.etiquetaDaReabertura(r))).toEqual({ texto: "2 de 3 · maioria", tom: "verde" });
    expect(json(T.etiquetaDaReabertura({ ...r, votos: r.votos.slice(0, 1) }))).toEqual({ texto: "1 de 3", tom: "ouro" });
    // os botões do voto: no celular, só enquanto a maioria não chegou (o desenho do celular, com 2 de 3, não tem botão)
    expect(T.botoesDaReabertura(r, false)).toBe(true);
    expect(T.botoesDaReabertura(r, true)).toBe(false);
    expect(T.botoesDaReabertura({ ...r, votos: r.votos.slice(0, 1) }, true)).toBe(true);
  });
  test("o pedido e a trilha", () => {
    expect(json(T.pedidoDaReabertura(r))).toEqual({ quem: "Ana Lúcia Ramos", quando: "12/12, 18h40", motivo: "o relatório de outubro de Monte Sião somou o mesmo bloco duas vezes" });
    expect(json(T.trilhaDaReabertura({ mes: "2026-10", fechadoEm: "2026-11-11T00:30:00.000Z" }, r))).toEqual([
      { quando: "10/11 21h30", quem: "", resto: "Outubro fechado pelo Conselho Fiscal" },
      { quando: "12/12 18h40", quem: "Ana Lúcia Ramos", resto: " pediu a reabertura, com o motivo" },
      { quando: "12/12 18h41", quem: "Ana Lúcia Ramos", resto: " votou: reabrir" },
      { quando: "12/12 20h55", quem: "Sérgio Lopes", resto: " votou: reabrir. Maioria (2 de 3)" }]);
  });
});

describe("a vista que abre", () => {
  const base = { nivel: "conselho", estado: "aberto", notas: [], correcoesPedidas: [], final: { acabou: false } };
  test("o conselheiro: a auditoria; depois do fim do mês, o fechamento final; a reabertura pedida, a reabertura", () => {
    expect(T.vistaInicial(base)).toBe("auditoria");
    expect(T.vistaInicial({ ...base, final: { acabou: true } })).toBe("final");
    expect(T.vistaInicial({ ...base, final: { acabou: true }, notas: [nota({})] })).toBe("auditoria");
    expect(T.vistaInicial({ ...base, ultimoFechado: { mes: "2026-10", reabertura: { situacao: "PEDIDA" } } })).toBe("reabrir");
    expect(T.vistaInicial({ ...base, nivel: "geral", final: { acabou: true } })).toBe("auditoria");
  });
});
