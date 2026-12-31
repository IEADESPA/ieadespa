// dados-fica.js — o dinheiro que fica com a congregação (issue #354), para a prova SO=fica e as fotos do desenho. Nomes e valores inventados.
// Vila Nova, tudo em espécie: em janeiro/2027 entraram 10.000,00 e ela entregou 8.000,00 (ficaram 2.000,00 com ela); em fevereiro entraram 9.000,00 e
// entregou 6.300,00 (ficaram 2.700,00). A Geral ficou com os 60% de tudo o que entrou (6.000,00 e 5.400,00) ; do que é da congregação na
// Geral (2.900,00) pagou em 04/03, com a nota, um conserto de 650,00. Em março já entraram 1.200,00, que ainda vão ser entregues. Hoje é segunda, 08/03/2027.
// O extrato e as contas saem da regra de verdade (api/shared). O que a issue muda no servidor está aqui por enquanto (MUDA_NO_SERVIDOR): quanto
// ficou na congregação na linha da espécie, o número da área e "a entregar" no lugar do acumulado.
"use strict";
const path = require("path");
const api = (nome) => require(path.join(__dirname, "..", "..", "api", "shared", nome));
const saldos = api("finSaldos.js"), repasses = api("finRepasses.js"), despesasRegra = api("finDespesas.js"), L = api("finLancamentos.js");
const { despesa, inteira } = require("./dados-despesas.js");

const c = (reais) => Math.round(reais * 100);
const HOJE = "2027-03-08", ACEITE = "2027-03-02";
const AGORA_FICA = { hoje: `${HOJE}T13:00:00Z`, aceite: `${ACEITE}T13:20:00Z` };
const AREA = { id: 2, nome: "Área 2" };

/** um mês inteiro num repasse só, em espécie: o que entrou, o que ela entregou, o dia do aceite e o recibo */
const mes = (n, dia, entrou, entregou, recibo) => ({ n, dia, entrou: c(entrou), entregou: c(entregou), recibo: repasses.numeroDoRecibo(2027, recibo) });
const JAN = mes(1, "2027-02-02", 10000, 8000, 12), FEV = mes(2, ACEITE, 9000, 6300, 41);
const CONGREGACOES = [
  { id: 2, nome: "Vila Nova", quem: "Rute Santos", meses: [JAN, FEV], aEntregar: 1200, conserto: 650, como: "uma vez no mês", rep: "1 de 1", sit: ["fechado em 02/03", "verde"] },
  { id: 3, nome: "Cidade Jardim", meses: [mes(2, "2027-03-01", 11040, 11040, 38)], aEntregar: 0, como: "uma vez no mês", rep: "1 de 1", sit: ["fechado em 01/03", "verde"] },
  { id: 5, nome: "Bela Vista", meses: [mes(2, "2027-03-03", 10020, 7720, 44)], aEntregar: 380, como: "toda semana", rep: "4 de 4", sit: ["fechado em 03/03", "verde"] },
  { id: 6, nome: "Jardim das Oliveiras", meses: [mes(1, "2027-02-04", 5000, 5000, 16)], aEntregar: 6480, como: "uma vez no mês", rep: "1 de 1", sit: ["esperando a Geral", "ouro"] },
  { id: 4, nome: "Monte Sião", meses: [mes(2, "2027-02-16", 3260, 2360, 29)], aEntregar: 1150, como: "a cada 15 dias", rep: "1 de 2", sit: ["falta o último", "azul"] },
  { id: 9, nome: "Boa Esperança", meses: [mes(1, "2027-02-05", 6000, 3000, 19)], aEntregar: 640, atrasado: true, como: "uma vez no mês", rep: "0 de 1", sit: ["atrasado", "verm"] }
];
const doMes = (x) => x.meses.filter((m) => m.n === 2);
const soma = (l, f) => l.reduce((t, x) => t + f(x), 0);

/** o livro de uma congregação, como finSaldosDb.livros; ate: só o que aconteceu antes deste dia */
function livroDe(x, ate = "9999") {
  const ms = x.meses.filter((m) => m.dia < ate);
  return { abertura: null, pix: [], entregas: ms.map((m) => ({ id: m.n, dia: m.dia, valor: m.entregou, recibo: m.recibo, quem: x.quem || "" })),
    partes: ms.map((m) => ({ id: m.n, dia: m.dia, de: `2027-0${m.n}-01`, ate: L.ultimoDia(`2027-0${m.n}-01`), recibo: m.recibo, fixas: 0, parteGeral: repasses.fechamentoDoMes(m.entrou).parteGeral })),
    despesas: x.conserto && (x.diaDoConserto || "2027-03-04") < ate ? [{ id: 1, dia: x.diaDoConserto || "2027-03-04", valor: c(x.conserto), tipo: "Manutenção", detalhe: "conserto do ventilador", quemPaga: "GERAL" }] : [] };
}
/** MUDA_NO_SERVIDOR: a linha da espécie entregue diz quanto ficou com a congregação naquele repasse */
function extratoDe(x) {
  const e = saldos.extrato(livroDe(x));
  return { ...e, linhas: e.linhas.map((l) => {
    const m = l.tipo === "especie" ? x.meses.find((y) => l.detalhe.includes(y.recibo)) : null;
    const ficou = m && m.entrou > m.entregou ? ` · ficou na congregação R$\u00a0${L.reais(m.entrou - m.entregou)}` : "";
    return { ...l, detalhe: l.detalhe + ficou, detalheLocal: l.detalheLocal + ficou };
  }) };
}
const congregacaoDe = (x, geral) => {
  const e = extratoDe(x);
  return { id: x.id, nome: x.nome, area: AREA.nome, naGeral: e.saldo, comEla: c(x.aEntregar), linhas: e.linhas, abertura: null, ...(geral ? { centro: { id: 5000 + x.id, ativo: true, anterior: null } } : {}) };
};
const seletor = CONGREGACOES.map((x) => ({ id: x.id, nome: x.nome, area: AREA.nome }));

function respostaDosSaldos(nivel, diaDoConserto) {
  return (u) => {
    const pedida = CONGREGACOES.find((x) => String(x.id) === u.searchParams.get("congregacao"));
    if (pedida) return { corpo: { sucesso: true, hoje: HOJE, congregacao: congregacaoDe(pedida, nivel === "geral") } };
    if (nivel === "local") {
      const x = { ...CONGREGACOES[0], diaDoConserto }, e = extratoDe(x);
      return { corpo: { sucesso: true, nivel, hoje: HOJE, congregacao: { ...congregacaoDe(x), despesas: { mes: "2027-03-01", caixa: despesasRegra.caixaDoExtrato(e),
        ...saldos.despesasNoMes(livroDe(x), [], "2027-03-01"), esperando: { n: 1, valor: c(480), tipo: "Luz" } } } } };
    }
    const lista = saldos.ordenarLista(CONGREGACOES.map((x) => saldos.itemDaLista({ id: x.id, nome: x.nome, extrato: extratoDe(x), comEla: c(x.aEntregar), atrasado: !!x.atrasado })));
    if (nivel === "area") {
      const numeros = saldos.numerosDaArea(lista, `As ${lista.length}`);
      numeros[1] = { ...numeros[1], rotulo: "A entregar à Geral", sub: "espécie lançada, ainda sem recibo" };   // MUDA_NO_SERVIDOR
      return { corpo: { sucesso: true, nivel, hoje: HOJE, quantas: `As ${lista.length}`, numeros, lista, congregacoes: seletor } };
    }
    return { corpo: { sucesso: true, nivel, hoje: HOJE, numeros: saldos.numerosDaGeral({ dasCongregacoes: soma(lista, (x) => x.naGeral), nCongregacoes: lista.length, daGeral: c(23180) }),
      areas: [{ ...AREA, quantas: lista.length }], area: AREA.id, lista, congregacoes: seletor } };
  };
}

/** a tabela da área em fevereiro; ficouNoMes é novo na resposta (MUDA_NO_SERVIDOR) */
const areaDosRepasses = { corpo: { sucesso: true, mes: "2027-02-01", hoje: HOJE, congregacoes: CONGREGACOES.map((x) => ({ id: x.id, nome: x.nome, comoRepassa: x.como, repasses: x.rep,
  situacao: { texto: x.sit[0], tom: x.sit[1] }, recebidoNoMes: soma(doMes(x), (m) => m.entregou), ficouNoMes: soma(doMes(x), (m) => m.entrou - m.entregou), comEla: c(x.aEntregar),
  aConferir: x.sit[1] === "ouro" })) } };

/** o repasse de fevereiro de Vila Nova em 02/03: "mandar" (a congregação) ou "receber" (a Geral, com ele esperando) */
function painelDoRepasse(quando) {
  const f = repasses.fechamentoDoMes(FEV.entrou);
  const conta = { dizimos: c(7900), ofertaCulto: c(820), ofertaVoluntaria: c(280), lancado: FEV.entrou, pix: 0, nPix: 0, especie: FEV.entrou, nFolhas: 46, primeiraFolha: 70201, ultimaFolha: 70246 };
  const r = { id: 41, numero: 1, mes: "2027-02-01", de: "2027-02-01", ate: "2027-02-28", periodo: "01 a 28/02", ...conta, vaiLevar: FEV.entregou, ultimo: true, situacao: "MANDADO", mandadoPor: "Rute Santos",
    mandadoEm: `${ACEITE}T12:10:00.000Z`, pelaGeral: false, entregue: null, recebido: null, recibo: null, aceitoPor: null, aceitoEm: null, fixas: 0, fechamento: null };
  const recebendo = quando === "receber";
  return { corpo: { sucesso: true, congregacao: { id: 2, nome: "Vila Nova", area: AREA.nome }, hoje: ACEITE, mes: "2027-02-01", podeMandar: true, podeReceber: recebendo, paraLigar: 0,
    naGeral: saldos.extrato(livroDe(CONGREGACOES[0], ACEITE)).saldo, comEla: FEV.entrou, comoRepassa: "uma vez no mês", repasses: recebendo ? [r] : [], fechado: false,
    esperando: recebendo ? { ...r, pixes: [], fechamento: f, parteGeral: f.parteGeral, reciboPrevisto: FEV.recibo } : null,
    proximo: recebendo ? null : { numero: 1, de: r.de, ate: r.ate, periodo: r.periodo, ...conta, seUltimo: f } } };
}

/** a fila da Geral: a luz de Vila Nova sem a nota (não se paga), a água com a nota e o aluguel, fixo, sem a nota (como hoje) */
const PAGAR = [
  { id: 501, congregacaoId: 2, congregacao: "Vila Nova", tipo: "Luz", detalhe: "conta de fevereiro", valor: 480, dia: "2027-03-15", criado: "2027-03-05", caixa: 2250, nota: false, jeito: "COMUM" },
  { id: 502, congregacaoId: 3, congregacao: "Cidade Jardim", tipo: "Água", detalhe: "conta de fevereiro", valor: 96.4, dia: "2027-03-04", criado: "2027-03-05", caixa: 4416, quemPaga: "CONGREGACAO", jeito: "COMUM" },
  { id: 503, congregacaoId: 5, congregacao: "Bela Vista", tipo: "Aluguel", detalhe: "salão de março", valor: 900, dia: "2027-03-10", criado: "2027-03-06", caixa: 1708, nota: false, jeito: "FIXA" }
].map((x) => ({ ...despesa({ ...x, situacao: "ACEITA" }), podePagar: true }));
const filaDaGeral = { corpo: { sucesso: true, limite: c(5000), aceitar: [], presidente: [], pagar: PAGAR, feitas: [], ehPresidente: false, minhas: null } };
const verDespesa = (u) => { const d = PAGAR.find((x) => String(x.id) === u.searchParams.get("id")); return d ? { corpo: { sucesso: true, despesa: inteira(d) } } : { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } }; };

const F = "/api/financeiro";
/** diaDoConserto: outro dia para o conserto (antes do repasse de fevereiro, para provar que a conta do caixa fecha) */
const respostasDaFica = (nivel, quando = "receber", diaDoConserto) => ({ [`${F}/saldo-congregacoes`]: respostaDosSaldos(nivel, diaDoConserto), [`${F}/repasses/area`]: areaDosRepasses, [`${F}/repasses`]: painelDoRepasse(quando),
  ...(nivel === "geral" ? { [`${F}/despesas/fila`]: filaDaGeral, [`${F}/despesas/ver`]: verDespesa } : {}) });

module.exports = { respostasDaFica, AGORA_FICA };
