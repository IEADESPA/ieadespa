// shared/finSaldos.js (FASE 10, Financeiro, parte 7, 03/12/2026) — a REGRA PURA do SALDO DE CADA CONGREGAÇÃO NA GERAL (as consultas em
// shared/finSaldosDb.js, a rota FinSaldoCongregacoes). Tela aprovada: rodada 26, "r26-saldo-congregacoes", opção 1 (versão única), com o saldo
// de abertura da rodada 27 ("r27-saldos-abertura") como a 1ª linha.
//
// - Um extrato por congregação, como o de um banco, sem mês: entra o Pix na conta geral e a espécie entregue; quando um relatório fecha, de
//   qualquer mês, sai só a parte da Geral (o resto já é da congregação). A despesa dela paga pela Geral sairá daqui (parte 8: ainda sem linha, e a tela não a promete).
// - O Pix entra pelo dia em que foi lançado (o extrato da Cora ainda não entra no sistema): os Pix seguidos viram uma linha só, até o próximo
//   movimento de outro tipo. A espécie entra no dia em que a Geral aceitou o repasse (o recibo); o relatório, no dia do último repasse aceito.
// - "Com a congregação": a espécie lançada que ainda não foi entregue à Geral.
// - A conta geral e o caixa são a soma dos livros: o que é das congregações (a Geral não pode gastar) mais o que é da Geral (as aberturas dos
//   centros gerais e as partes da Geral dos relatórios fechados).
// Valores em centavos; dias "AAAA-MM-DD" (o dia de Brasília).
const L = require("./finLancamentos");

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const ORDEM = { abertura: 0, pix: 1, especie: 2, relatorio: 3 };
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const somarDias = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** "R$ 2.450,00" e "− R$ 320,00" (o saldo) */
const saldoTexto = (v) => `${v < 0 ? "− " : ""}R$ ${L.reais(Math.abs(v))}`;
/** "+ R$ 2.300,00", "− R$ 9.162,00" ou "R$ 0,00" (o que entrou ou saiu) */
const comSinal = (v) => (v > 0 ? `+ R$ ${L.reais(v)}` : v < 0 ? `− R$ ${L.reais(-v)}` : "R$ 0,00");

/** o dia da linha: "10/11", "01 a 09/11", "11 e 12/01" (dois dias seguidos), "28/11 a 02/12" */
function diaTexto(de, ate) {
  if (de === ate) return dm(de);
  const junto = somarDias(de, 1) === ate ? " e " : " a ";
  return de.slice(5, 7) === ate.slice(5, 7) ? `${de.slice(8, 10)}${junto}${dm(ate)}` : `${dm(de)}${junto}${dm(ate)}`;
}

/** o extrato de uma congregação: as linhas em ordem de dia (no mesmo dia: a abertura, o Pix, a espécie, o relatório) com o saldo depois de
 *  cada uma. abertura: { valor, dia } (só a que vale) ou null; pix: [{ dia, valor, n }] (um por dia); entregas: [{ id, dia, valor, recibo, quem }];
 *  relatorios: [{ id, dia, mes, parteGeral, provisorio }] */
function extrato({ abertura, pix, entregas, relatorios }) {
  /** o último acontecimento, sem juntar os dias de Pix (o último movimento da lista) */
  let ultimo = null;
  const eventos = [
    ...(abertura ? [{ tipo: "abertura", dia: abertura.dia, id: 0, x: abertura }] : []),
    ...pix.map((p, i) => ({ tipo: "pix", dia: p.dia, id: i, x: p })),
    ...entregas.map((e) => ({ tipo: "especie", dia: e.dia, id: e.id, x: e })),
    ...relatorios.map((r) => ({ tipo: "relatorio", dia: r.dia, id: r.id, x: r }))
  ].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : ORDEM[a.tipo] - ORDEM[b.tipo] || a.id - b.id));

  const linhas = [];
  let saldo = 0;
  for (const e of eventos) {
    const antes = linhas[linhas.length - 1];
    ultimo = e;
    if (e.tipo === "pix" && antes && antes.tipo === "pix") {
      antes.ate = e.dia;
      antes.n += e.x.n;
      antes.valor += e.x.valor;
      saldo += e.x.valor;
      antes.saldo = saldo;
      continue;
    }
    if (e.tipo === "abertura") {
      saldo += e.x.valor;
      linhas.push({ tipo: "abertura", de: e.dia, ate: e.dia, titulo: "Saldo de abertura", detalhe: "conferido pelo Conselho Fiscal",
        detalheLocal: "conferido pelo Conselho Fiscal", valor: e.x.valor, saldo });
    } else if (e.tipo === "pix") {
      saldo += e.x.valor;
      linhas.push({ tipo: "pix", de: e.dia, ate: e.dia, titulo: "Pix na conta geral", n: e.x.n, valor: e.x.valor, saldo });
    } else if (e.tipo === "especie") {
      saldo += e.x.valor;
      const recibo = `recibo ${e.x.recibo}`;
      linhas.push({ tipo: "especie", de: e.dia, ate: e.dia, titulo: "Espécie entregue", detalhe: recibo, detalheLocal: e.x.quem ? `${e.x.quem} · ${recibo}` : recibo,
        valor: e.x.valor, saldo });
    } else {
      saldo -= e.x.parteGeral;
      linhas.push({ tipo: "relatorio", de: e.dia, ate: e.dia, titulo: `Relatório de ${NOMES_MES[Number(e.x.mes.slice(5, 7)) - 1]}`,
        // provisório: fechou sem as despesas congregacionais, que entram com a parte 8 (FinRepasses.FechamentoProvisorio, o portão de 03/12, I5)
        detalhe: e.x.provisorio ? "parte da Geral, provisória" : "saiu só a parte da Geral",
        detalheLocal: e.x.provisorio ? "provisório: saiu a parte da Geral" : "fechado: saiu só a parte da Geral", valor: -e.x.parteGeral, saldo });
    }
  }
  for (const l of linhas) {
    l.dia = diaTexto(l.de, l.ate);
    if (l.tipo === "pix") {
      l.detalhe = `${l.n} ${l.n === 1 ? "Pix lançado" : "Pix lançados"}`;
      l.detalheLocal = l.detalhe;
      delete l.n;
    }
  }
  return { linhas, saldo, ultimo: ultimo ? { tipo: ultimo.tipo, dia: ultimo.dia, valor: ultimo.tipo === "relatorio" ? -ultimo.x.parteGeral : ultimo.x.valor } : null };
}

const FALTOU = "faltou: cobre com a espécie";
/** o último movimento, curto (a lista da Geral) e longo (a lista da área): a última linha do extrato; a de Pix, só o Pix do último dia */
function ultimoMovimento(l, u) {
  if (!l) return { curto: "nenhum movimento", longo: "—" };
  const d = dm(l.ate);
  if (l.tipo === "pix" && u && u.tipo === "pix") return { curto: `Pix em ${d}`, longo: `${d} · Pix: ${comSinal(u.valor)}` };
  if (l.tipo === "abertura") return { curto: `abertura em ${d}`, longo: `${d} · saldo de abertura: ${saldoTexto(l.valor)}` };
  if (l.tipo === "pix") return { curto: `Pix em ${d}`, longo: `${d} · Pix: ${comSinal(l.valor)}` };
  if (l.tipo === "especie") return { curto: `espécie em ${d}`, longo: `${d} · espécie entregue: ${comSinal(l.valor)}` };
  return { curto: `relatório em ${d}`, longo: `${d} · ${l.titulo.toLowerCase()}: ${comSinal(l.valor)}` };
}

/** a congregação na lista: o que é dela na Geral, a espécie com ela, a linha de baixo (o último movimento; faltou, em vermelho), o último
 *  movimento longo e a observação (faltou; o relatório atrasado em aberto) */
function itemDaLista({ id, nome, extrato: e, comEla, atrasado }) {
  const ultima = e.linhas[e.linhas.length - 1];
  const u = ultimoMovimento(ultima, e.ultimo);
  const falta = e.saldo < 0;
  return { id, nome, naGeral: e.saldo, comEla, sub: falta ? FALTOU : u.curto, falta, ultimo: u.longo,
    obs: falta ? FALTOU : atrasado ? "relatório atrasado em aberto" : "", ultimoDia: ultima ? ultima.ate : "" };
}
/** a lista: o movimento mais novo primeiro; as sem movimento no fim; o empate pelo nome */
function ordenarLista(itens) {
  return [...itens].sort((a, b) => (a.ultimoDia !== b.ultimoDia ? (a.ultimoDia < b.ultimoDia ? 1 : -1) : a.nome.localeCompare(b.nome, "pt-BR")));
}

/** os 3 números da Geral (o r26): a conta geral e o caixa (a soma dos dois), o que é das congregações e o que é da Geral */
function numerosDaGeral({ dasCongregacoes, nCongregacoes, daGeral, dosDepartamentos = 0 }) {
  const quantas = nCongregacoes === 1 ? "a única" : `as ${nCongregacoes}`;
  // issue #86: o dinheiro dos departamentos e das secretarias também está na conta geral; conta no total, à parte do que é da Geral, com o texto do
  // plano (M4 do portão, 03/12/2026). O livro deles negativo (gastaram mais do que tinham): a conta geral cobriu, e eles devem a ela
  const subConta = dosDepartamentos > 0 ? `${saldoTexto(dosDepartamentos)} é dos departamentos e secretarias: a Geral não pode gastar`
    : dosDepartamentos < 0 ? `os departamentos e secretarias devem ${saldoTexto(-dosDepartamentos)} à conta geral` : "a conta na Cora e o caixa da Geral";
  return [
    { valor: dasCongregacoes + daGeral + dosDepartamentos, rotulo: "Conta geral e caixa", sub: subConta, tom: "" },
    { valor: dasCongregacoes, rotulo: "É das congregações", sub: `${quantas} · a Geral não pode gastar`, tom: "" },
    { valor: daGeral, rotulo: "É da Geral", sub: "o que a Geral pode usar", tom: daGeral < 0 ? "verm" : "verde" }
  ];
}
/** os 3 números da área (o r26): o que é delas na Geral, a espécie com elas e o que falta cobrir. quantas: "As 12", "A única" */
function numerosDaArea(itens, quantas) {
  const soma = (f) => itens.reduce((t, x) => t + f(x), 0);
  const faltando = itens.filter((x) => x.naGeral < 0);
  const falta = faltando.reduce((t, x) => t + x.naGeral, 0);
  const sub = faltando.length === 0 ? "nenhuma congregação" : faltando.length === 1 ? `${faltando[0].nome} · cobre com a espécie`
    : `${faltando.length} congregações · cobrem com a espécie`;
  return [
    { valor: soma((x) => x.naGeral), rotulo: `É ${quantas === "A única" ? "da única" : `das ${quantas.replace(/^As /, "")}`}, na Geral`, sub: "o que cada uma tem lá", tom: "" },
    { valor: soma((x) => x.comEla), rotulo: "Com as congregações", sub: "espécie lançada e não entregue", tom: "" },
    { valor: falta, rotulo: "Falta cobrir", sub, tom: falta < 0 ? "verm" : "" }
  ];
}

module.exports = { NOMES_MES, diaTexto, extrato, itemDaLista, ordenarLista, numerosDaGeral, numerosDaArea, comSinal, saldoTexto, FALTOU };
