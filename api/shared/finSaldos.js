// shared/finSaldos.js (FASE 10, Financeiro, parte 7, 03/12/2026) — a REGRA PURA do SALDO DE CADA CONGREGAÇÃO NA GERAL (as consultas em
// shared/finSaldosDb.js, a rota FinSaldoCongregacoes). Tela aprovada: rodada 26, "r26-saldo-congregacoes", opção 1 (versão única), com o saldo
// de abertura da rodada 27 ("r27-saldos-abertura") como a 1ª linha.
//
// - Um extrato por congregação, como o de um banco, sem mês: entra o Pix na conta geral e a espécie entregue; quando a Geral confere um repasse,
//   sai só a parte da Geral dele, os 60% do que ele trouxe (o resto já é da congregação). Decisão dele de 11/12/2026, com o rateio por repasse:
//   uma linha por repasse ("Parte da Geral · repasse 11 a 20/11"), no lugar da linha mensal "Relatório de <mês>" do desenho. A despesa dela paga
//   pela Geral sai daqui (a #137): a COMUM paga pela Geral, ou reposta à congregação que já tinha pagado, é uma linha no dia do pagamento, e o
//   caixa pode ficar negativo, "a recompor" (as decisões dele de 18/12/2026). A FIXA não mexe no caixa ao ser paga: sai do repasse que a cobre, antes
//   de dividir, numa linha própria no dia dele ("Despesas congregacionais · repasse 01 a 10/02"; a #217, 22/12/2026).
// - O Pix entra pelo dia em que foi lançado (o extrato da Cora ainda não entra no sistema): os Pix seguidos viram uma linha só, até o próximo
//   movimento de outro tipo. A espécie e a parte da Geral entram no dia em que a Geral aceitou o repasse (o recibo).
// - A entrada que a Geral lança à mão no caixa da congregação (#339, 31/12/2026): o saldo anterior ou outra. Soma no caixa e fica fora da folha, do
//   relatório do mês e da divisão 60/40. O estorno é a linha contrária, no dia dele, com o motivo.
// - "A entregar" (comEla; #354, a regra dele de 31/12/2026): a espécie lançada que nenhum recibo recebeu ainda. O que a congregação guardou num repasse
//   aceito fica fora das contas da igreja: é só a informação de quanto ficou, na linha da espécie dele, sem somar de um mês para o outro. A folha corrigida
//   depois do recibo (o mês reaberto, #159) acerta os dois números (especieDosRepasses, #367).
// - A conta geral e o caixa são a soma dos livros: o que é das congregações (a Geral não pode gastar) mais o que é da Geral (as aberturas dos
//   centros gerais e as partes da Geral dos repasses conferidos).
// Valores em centavos; dias "AAAA-MM-DD" (o dia de Brasília).
const L = require("./finLancamentos");
const { parteDoRepasse } = require("./finRateio");

const ORDEM = { abertura: 0, pix: 1, especie: 2, entrada: 3, fixa: 4, parte: 5, acerto: 6, despesa: 7 };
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

/** a parte da Geral de cada repasse conferido (decisão de 11/12/2026: os 60% saem do saldo da congregação quando a Geral confere o repasse), a
 *  MESMA conta do rateio (finRateio.parteDoRepasse): os 60% do que o mês trouxe até ele menos os 60% do que trouxe até o anterior. repasses: os
 *  aceitos de UMA congregação, em qualquer ordem ([{ id, mes, numero, trouxe, fixas }], centavos; as fixas saem antes de dividir, #217). Só o último repasse da congregação pode estar
 *  esperando a Geral (UX_FinRepasses_Esperando, a 207): os aceitos de um mês são os primeiros dele, e a soma do mês é a parte da Geral do
 *  relatório que fecha. Devolve Map id → centavos. */
function partesDosRepasses(repasses) {
  const ordem = [...repasses].sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : a.numero - b.numero));
  const partes = new Map();
  let mes = null, antes = 0;
  for (const r of ordem) {
    if (r.mes !== mes) { mes = r.mes; antes = 0; }
    const sobrou = r.trouxe - (r.fixas || 0);
    partes.set(r.id, parteDoRepasse({ antes, trouxe: sobrou }));
    antes += sobrou;
  }
  return partes;
}

/** a espécie de cada repasse aceito de UMA congregação, com as folhas como estão hoje (#367; centavos). eventos: [{ repasse, em, especie, entregue }] (o
 *  aceite: a espécie das folhas no recibo e a contada) e [{ repasse, em, muda }] (a folha dele corrigida depois: quanto a espécie mudou, com o sinal).
 *  Devolve Map repasse → { ficou, aMais, falta }:
 *  - ficou: a que ela guardou. A correção para mais (ou de Pix para espécie) aumenta: esse dinheiro não chegou à Geral, a não ser o que ela já tinha
 *    trazido a mais nele;
 *  - aMais: a que ela trouxe além das folhas dele (do que tinha ficado antes). Um repasse nunca tem os dois;
 *  - falta: a que a Geral recebeu e as folhas já não dizem (a correção para menos, depois de tirar do que ficou no MESMO repasse). O guardado noutro
 *    repasse não a esconde; quem a acerta é um repasse aceito depois dela, em que ela entrega a menos */
function especieDosRepasses(eventos) {
  const mapa = new Map();
  const tirar = (x, campo, v) => { const t = Math.min(x[campo], v); x[campo] -= t; return v - t; };
  for (const e of [...eventos].sort((a, b) => a.em - b.em)) {
    if (e.muda === undefined) {
      let ficou = Math.max(0, e.especie - e.entregue);
      for (const x of mapa.values()) ficou = tirar(x, "falta", ficou);
      mapa.set(e.repasse, { ficou, aMais: Math.max(0, e.entregue - e.especie), falta: 0 });
      continue;
    }
    const x = mapa.get(e.repasse);
    if (e.muda > 0) x.ficou += tirar(x, "falta", e.muda);
    else x.falta += tirar(x, "ficou", -e.muda);
  }
  // o que ela trouxe a mais cobre a correção para mais do mesmo repasse; só no fim, para a correção desfeita voltar tudo como estava
  for (const x of mapa.values()) { const trazido = Math.min(x.ficou, x.aMais); x.ficou -= trazido; x.aMais -= trazido; }
  return mapa;
}

/** a espécie que a congregação ainda vai entregar (#354, centavos): a lançada sem recibo (semRecibo: fora de um repasse aceito), nunca mais do que ela tem
 *  (quem trouxe a mais do que tinha ficado antes tem menos). Negativa: a folha corrigida para menos que já tinha ido à Geral, o que falta acertar
 *  (#159). repasses: os de especieDosRepasses */
function aEntregar({ semRecibo, repasses = [] }) {
  const soma = (campo) => repasses.reduce((t, x) => t + x[campo], 0);
  return semRecibo + Math.min(0, soma("ficou") - soma("aMais")) - soma("falta");
}

/** o extrato de uma congregação: as linhas em ordem de dia (no mesmo dia: a abertura, o Pix, a espécie, a parte da Geral) com o saldo depois de
 *  cada uma. abertura: { valor, dia } (só a que vale) ou null; pix: [{ dia, valor, n }] (um por dia); entregas: [{ id, dia, valor, ficou, recibo, quem }]
 *  (ficou: a espécie que ela guardou naquele repasse, só informação, #354, com as folhas como estão hoje, #367);
 *  partes: [{ id, dia, de, ate, recibo, parteGeral, fixas }] (uma por repasse conferido; a de R$ 0,00 não faz linha; as fixas que ele cobriu, #217,
 *  fazem a linha delas); acertos (#159): [{ id, dia, mes,
 *  valor, volta }] (o acerto da reabertura: a diferença da parte da Geral que volta à congregação, +, ou sai dela, −, no dia do novo fechamento; a
 *  volta: a fixa que o mês refeito não cobre mais e passa para o próximo repasse);
 *  despesas (#137): [{ id, dia, valor, tipo, detalhe, quemPaga }] (a comum paga pela Geral ou reposta, no dia do pagamento);
 *  entradas (#339): [{ id, dia, titulo, detalhe, valor, estornado, estornavel, arquivo }] (a entrada da Geral e o estorno dela, com o sinal) */
function extrato({ abertura, pix, entregas, partes, acertos = [], despesas = [], entradas = [] }) {
  /** o último acontecimento, sem juntar os dias de Pix (o último movimento da lista) */
  let ultimo = null;
  const eventos = [
    ...(abertura ? [{ tipo: "abertura", dia: abertura.dia, id: 0, x: abertura }] : []),
    ...pix.map((p, i) => ({ tipo: "pix", dia: p.dia, id: i, x: p })),
    ...entregas.map((e) => ({ tipo: "especie", dia: e.dia, id: e.id, x: e })),
    ...entradas.map((m) => ({ tipo: "entrada", dia: m.dia, id: m.id, x: m })),
    ...partes.filter((p) => p.fixas > 0).map((p) => ({ tipo: "fixa", dia: p.dia, id: p.id, x: { valor: -p.fixas, detalhe: "saem antes de dividir",
      titulo: `Despesas congregacionais · repasse ${diaTexto(p.de, p.ate)}` } })),
    ...acertos.filter((a) => a.volta > 0).map((a) => ({ tipo: "fixa", dia: a.dia, id: a.id, x: { valor: a.volta, detalhe: "passam para o próximo repasse",
      titulo: `Despesas congregacionais · acerto de ${L.nomeDoMes(a.mes)}` } })),
    ...partes.filter((p) => p.parteGeral > 0).map((p) => ({ tipo: "parte", dia: p.dia, id: p.id, x: p })),
    ...acertos.filter((a) => a.valor !== 0).map((a) => ({ tipo: "acerto", dia: a.dia, id: a.id, x: a })),
    ...despesas.map((d) => ({ tipo: "despesa", dia: d.dia, id: d.id, x: d }))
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
      linhas.push({ tipo: "abertura", de: e.dia, ate: e.dia, titulo: "Saldo anterior", detalhe: "lançado pela Tesouraria Geral",
        detalheLocal: "lançado pela Tesouraria Geral", valor: e.x.valor, saldo });
    } else if (e.tipo === "pix") {
      saldo += e.x.valor;
      linhas.push({ tipo: "pix", de: e.dia, ate: e.dia, titulo: "Pix na conta geral", n: e.x.n, valor: e.x.valor, saldo });
    } else if (e.tipo === "especie") {
      saldo += e.x.valor;
      const recibo = `recibo ${e.x.recibo}${e.x.ficou > 0 ? ` · ficou na congregação R$\u00a0${L.reais(e.x.ficou)}` : ""}`;
      linhas.push({ tipo: "especie", de: e.dia, ate: e.dia, titulo: "Espécie entregue", detalhe: recibo, detalheLocal: e.x.quem ? `${e.x.quem} · ${recibo}` : recibo,
        valor: e.x.valor, saldo });
    } else if (e.tipo === "entrada") {
      saldo += e.x.valor;
      const { id, titulo, valor, estornado, estornavel, arquivo } = e.x;
      const detalhe = e.x.detalhe || "lançado pela Tesouraria Geral";
      linhas.push({ tipo: "entrada", de: e.dia, ate: e.dia, titulo, detalhe, detalheLocal: detalhe, valor, saldo, movimento: { id, estornado, estornavel, arquivo } });
    } else if (e.tipo === "despesa") {
      saldo -= e.x.valor;
      const quem = e.x.quemPaga === "CONGREGACAO" ? "reposta à congregação" : "a Geral pagou";
      linhas.push({ tipo: "despesa", de: e.dia, ate: e.dia, titulo: `${e.x.tipo} · ${e.x.detalhe}`, detalhe: quem, detalheLocal: quem, valor: -e.x.valor, saldo,
        despesa: { id: e.x.id, tipo: e.x.tipo, quemPaga: e.x.quemPaga } });
    } else if (e.tipo === "fixa") {
      saldo += e.x.valor;
      linhas.push({ tipo: "fixa", de: e.dia, ate: e.dia, titulo: e.x.titulo, detalhe: e.x.detalhe, detalheLocal: e.x.detalhe, valor: e.x.valor, saldo });
    } else if (e.tipo === "acerto") {
      saldo += e.x.valor;
      linhas.push({ tipo: "acerto", de: e.dia, ate: e.dia, titulo: `Acerto da reabertura de ${L.nomeDoMes(e.x.mes)}`,
        detalhe: "o relatório refeito", detalheLocal: "o relatório refeito", valor: e.x.valor, saldo });
    } else {
      saldo -= e.x.parteGeral;
      const recibo = `recibo nº ${e.x.recibo}`;
      linhas.push({ tipo: "parte", de: e.dia, ate: e.dia, titulo: `Parte da Geral · repasse ${diaTexto(e.x.de, e.x.ate)}`, detalhe: recibo,
        detalheLocal: recibo, valor: -e.x.parteGeral, saldo });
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
  const valorDo = (u) => (u.tipo === "parte" ? -u.x.parteGeral : u.tipo === "despesa" ? -u.x.valor : u.x.valor);
  return { linhas, saldo, ultimo: ultimo ? { tipo: ultimo.tipo, dia: ultimo.dia, valor: valorDo(ultimo) } : null };
}

/** as despesas do mês no caixa da congregação (#137, a tela r38 "O caixa em fevereiro: as despesas"): quanto o caixa tinha no dia 1º e, na ordem do
 *  dia, cada despesa paga no mês com o caixa de verdade depois dela. A comum sai do caixa (as do livro); a fixa não mexe nele ao ser paga (sai do repasse que a cobre, #217). fixas: [{ id, dia,
 *  valor, tipo, detalhe, quemPaga, mes }] (só as pagas no mês). mes: o dia 1º dele */
function despesasNoMes(livro, fixas, mes) {
  // o saldo de abertura é o que havia na virada: conta já no dia 1º de janeiro
  const saldoAte = (serve) => extrato({ ...livro, abertura: livro.abertura && livro.abertura.dia <= mes ? livro.abertura : null,
    ...Object.fromEntries(["pix", "entregas", "partes", "acertos", "despesas", "entradas"].map((k) => [k, (livro[k] || []).filter((x) => serve(x.dia))])) }).saldo;
  const comuns = extrato(livro).linhas.filter((l) => l.tipo === "despesa" && l.de.slice(0, 7) === mes.slice(0, 7))
    .map((l) => ({ ...livro.despesas.find((d) => d.id === l.despesa.id), jeito: "COMUM", fica: l.saldo }));
  const semMexer = fixas.map((f) => ({ ...f, jeito: "FIXA", fica: saldoAte((dia) => dia <= f.dia) }));
  return { inicio: saldoAte((dia) => dia < mes), linhas: [...comuns, ...semMexer].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)) };
}

const FALTOU = "faltou: cobre com a espécie";
/** o último movimento, curto (a lista da Geral) e longo (a lista da área): a última linha do extrato; a de Pix, só o Pix do último dia */
function ultimoMovimento(l, u) {
  if (!l) return { curto: "nenhum movimento", longo: "—" };
  const d = dm(l.ate);
  if (l.tipo === "pix" && u && u.tipo === "pix") return { curto: `Pix em ${d}`, longo: `${d} · Pix: ${comSinal(u.valor)}` };
  if (l.tipo === "abertura") return { curto: `saldo anterior em ${d}`, longo: `${d} · saldo anterior: ${saldoTexto(l.valor)}` };
  if (l.tipo === "pix") return { curto: `Pix em ${d}`, longo: `${d} · Pix: ${comSinal(l.valor)}` };
  if (l.tipo === "especie") return { curto: `espécie em ${d}`, longo: `${d} · espécie entregue: ${comSinal(l.valor)}` };
  if (l.tipo === "entrada") return { curto: `${l.titulo.toLowerCase()} em ${d}`, longo: `${d} · ${l.titulo.toLowerCase()}: ${comSinal(l.valor)}` };
  if (l.tipo === "acerto") return { curto: `acerto em ${d}`, longo: `${d} · acerto da reabertura: ${comSinal(l.valor)}` };
  if (l.tipo === "fixa") return { curto: `despesas congregacionais em ${d}`, longo: `${d} · despesas congregacionais: ${comSinal(l.valor)}` };
  if (l.tipo === "despesa") return { curto: `despesa em ${d}`, longo: `${d} · despesa: ${comSinal(l.valor)}` };
  return { curto: `parte da Geral em ${d}`, longo: `${d} · parte da Geral: ${comSinal(l.valor)}` };
}

/** a congregação na lista: o que é dela na Geral, a espécie que ela ainda vai entregar, a linha de baixo (o último movimento; faltou, em vermelho), o último
 *  movimento longo e a observação (faltou; o relatório atrasado em aberto) */
function itemDaLista({ id, nome, extrato: e, comEla, atrasado }) {
  const ultima = e.linhas[e.linhas.length - 1];
  const u = ultimoMovimento(ultima, e.ultimo);
  const falta = e.saldo < 0;
  return { id, nome, naGeral: e.saldo, comEla, sub: falta ? FALTOU : u.curto, falta, ultimo: u.longo,
    obs: falta ? FALTOU : atrasado ? "relatório atrasado em aberto" : "", ultimoDia: ultima ? ultima.ate : "" };
}
/** a lista: o movimento mais novo primeiro; as sem movimento no fim; o empate na ordem em que vieram (a do número, #332) */
function ordenarLista(itens) {
  return [...itens].sort((a, b) => (a.ultimoDia !== b.ultimoDia ? (a.ultimoDia < b.ultimoDia ? 1 : -1) : 0));
}

/** a fixa nos 3 números da Geral (#217, centavos): a paga saiu da conta geral, adiantada pela Geral; a coberta por um repasse saiu do que é das
 *  congregações. Entre o pagamento e o repasse que a cobre, o "É da Geral" desce; coberta, ele volta */
const fixasNaConta = ({ pagas, cobertas }) => ({ daGeral: cobertas - pagas, dasCongregacoes: cobertas ? -cobertas : 0 });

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
/** os 3 números da área (o r26): o que é delas na Geral, a espécie que falta entregar e o que falta cobrir. quantas: "As 12", "A única" */
function numerosDaArea(itens, quantas) {
  const soma = (f) => itens.reduce((t, x) => t + f(x), 0);
  const faltando = itens.filter((x) => x.naGeral < 0);
  const falta = faltando.reduce((t, x) => t + x.naGeral, 0);
  const sub = faltando.length === 0 ? "nenhuma congregação" : faltando.length === 1 ? `${faltando[0].nome} · cobre com a espécie`
    : `${faltando.length} congregações · cobrem com a espécie`;
  return [
    { valor: soma((x) => x.naGeral), rotulo: `É ${quantas === "A única" ? "da única" : `das ${quantas.replace(/^As /, "")}`}, na Geral`, sub: "o que cada uma tem lá", tom: "" },
    { valor: soma((x) => x.comEla), rotulo: "A entregar à Geral", sub: "espécie lançada, ainda sem recibo", tom: "" },
    { valor: falta, rotulo: "Falta cobrir", sub, tom: falta < 0 ? "verm" : "" }
  ];
}

module.exports = { diaTexto, partesDosRepasses, especieDosRepasses, aEntregar, extrato, despesasNoMes, itemDaLista, ordenarLista, fixasNaConta, numerosDaGeral, numerosDaArea, comSinal, saldoTexto, FALTOU };
