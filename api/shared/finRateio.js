// shared/finRateio.js (FASE 10, Financeiro, parte 8, issue #125, 04/12/2026) — a REGRA PURA do RATEIO (as consultas em shared/finRateioDb.js, a
// rota FinRateio, financeiro/rateio). Tela aprovada: rodada 21, "r21-rateio", opção 1 (versão única: "do rateio, já vai para cada um, seu
// próprio centro de custo e não precisa ficar lançando no centro de custo").
//
// - O rateio divide só os 60% da Geral, REPASSE POR REPASSE (ele, 10/12/2026: "O rateio é por repasse, não do mês"; o desenho mostra cada repasse
//   conferido): os 60% do que o repasse trouxe, assim que a Geral o confere. A soma dos repasses do mês é, ao centavo, a parte da Geral do relatório
//   que o último fecha (parteDoRepasse). Os 40% da congregação ficam com ela e não aparecem aqui.
// - Presidente 30%, Tesouro Geral 60%, Convenção 10% (os Parâmetros que ele deu em 19/11/2026). O dízimo do pastor é 10% dos 30% do Presidente e
//   vai para a Convenção: o Presidente fica com o que sobra; a Convenção tem as duas entradas, o fundo convencional e o dízimo do pastor.
// - Cada repasse se divide sozinho (o meio centavo sobe, como no fechamento do repasse); o centavo que sobra do arredondamento fica no Tesouro
//   Geral, e a soma das partes é sempre os 60% inteiros. O total de um rateio é a soma das linhas.
// - Lança sozinho no livro de cada centro de custo da Geral (FinMovimentosCentro, tipo RATEIO), um movimento por parte de cada repasse.
// - Não se desfaz nem se reabre: um erro se corrige com ESTORNO, com o motivo (o repasse estornado volta à lista do que ratear).
// Valores em centavos; dias "AAAA-MM-DD" (o dia de Brasília).
const L = require("./finLancamentos");
const RP = require("./finRepasses");

/** os Parâmetros (19/11/2026): os 60% da Geral em 3 centros; o dízimo do pastor em % dos 30% do Presidente */
const PERCENTUAIS = Object.freeze({ presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 });
const MAX_REPASSES = 500;
const MAX_MOTIVO = 300;
/** as partes de cada repasse e o centro de custo da Geral que recebe cada uma (o código da migração 200) */
const PARTES = Object.freeze([["PRESIDENTE", "GERAL_PRESIDENTE"], ["TESOURO", "GERAL_TESOURO"], ["FUNDO", "GERAL_CONVENCAO"], ["DIZIMO_PASTOR", "GERAL_CONVENCAO"]]);
const CAMPO_DA_PARTE = { PRESIDENTE: "presidente", TESOURO: "tesouro", FUNDO: "fundo", DIZIMO_PASTOR: "dizimoPastor" };

/** p% de x centavos, ao centavo mais perto (meio centavo sobe) */
const pct = (x, p) => Math.floor((x * p + 50) / 100);
const idValido = (v) => Number.isInteger(v) && v > 0 && v <= 2147483647;

const centavosInteiros = (v) => Number.isInteger(v) && v >= 0;
/** os 60% da Geral de um repasse (centavos): os 60% do que o mês somou até ele menos os 60% do que somou até o anterior (`antes`: o que os repasses
 *  anteriores do mesmo mês trouxeram; `trouxe`: os dízimos e as ofertas lançados no período dele), os dois já sem a despesa fixa que saiu antes de
 *  dividir (FinRepasses.Fixas, #217). Assim o arredondamento não sobra nem falta: a soma dos repasses do mês é a parte da Geral do relatório que
 *  fecha (RP.fechamentoDoMes). */
function parteDoRepasse({ antes, trouxe }) {
  if (!centavosInteiros(antes) || !centavosInteiros(trouxe)) throw new Error("o que os repasses trouxeram, em centavos inteiros");
  return RP.fechamentoDoMes(antes + trouxe).parteGeral - RP.fechamentoDoMes(antes).parteGeral;
}

/** a divisão dos 60% de um repasse (centavos): o Presidente (os 30% menos o dízimo do pastor), o dízimo do pastor, o Tesouro Geral (o resto, com
 *  o centavo do arredondamento), o fundo convencional (10%) e a Convenção (o fundo + o dízimo do pastor) */
function dividir(g) {
  if (!Number.isInteger(g) || g < 0) throw new Error("os 60% em centavos inteiros");
  const doPresidente = pct(g, PERCENTUAIS.presidente);
  const dizimoPastor = pct(doPresidente, PERCENTUAIS.dizimoPastor);
  const fundo = pct(g, PERCENTUAIS.convencao);
  return { presidente: doPresidente - dizimoPastor, dizimoPastor, tesouro: g - doPresidente - fundo, fundo, convencao: fundo + dizimoPastor };
}

/** o total de um rateio (ou de um mês): a soma das linhas */
function somar(linhas) {
  const t = { parteGeral: 0, presidente: 0, dizimoPastor: 0, tesouro: 0, fundo: 0, convencao: 0 };
  for (const x of linhas) for (const k of Object.keys(t)) t[k] += x[k] || 0;
  return t;
}

/** os movimentos do livro de cada centro que a divisão de um repasse lança (a parte zero não vira movimento: o livro não aceita valor zero) */
function movimentosDaDivisao(d) {
  return PARTES.map(([parte, centro]) => ({ parte, centro, valor: d[CAMPO_DA_PARTE[parte]] })).filter((m) => m.valor > 0);
}

/** o acerto da reabertura (#159): a diferença da parte da Geral (centavos, com o sinal: negativa, a Geral devolve à congregação) sai dos 3 centros
 *  da Geral (ou entra neles) na proporção do rateio, um movimento por centro (a Convenção leva o fundo e o dízimo do pastor juntos; o zero, nada) */
function movimentosDoAcerto(diferenca) {
  const d = dividir(Math.abs(diferenca)), sinal = Math.sign(diferenca);
  return [["GERAL_PRESIDENTE", d.presidente], ["GERAL_TESOURO", d.tesouro], ["GERAL_CONVENCAO", d.convencao]]
    .filter(([, v]) => v > 0).map(([centro, v]) => ({ centro, valor: sinal * v }));
}

/** ratear: os repasses marcados (os conferidos e ainda não rateados; `candidatos`: Map id → linha, lidos com a trava) */
function validarRatear(d, { candidatos }) {
  const ids = d && d.repasses;
  if (!Array.isArray(ids)) return { ok: false, mensagem: "Marque o que vai ratear." };
  if (ids.length === 0) return { ok: false, mensagem: "Marque o que vai ratear." };
  if (ids.length > MAX_REPASSES) return { ok: false, mensagem: `No máximo ${MAX_REPASSES} repasses num rateio.` };
  if (!ids.every(idValido)) return { ok: false, mensagem: "Confira a lista: um dos repasses não é um número." };
  if (new Set(ids).size !== ids.length) return { ok: false, mensagem: "O mesmo repasse veio duas vezes: confira a lista." };
  if (!ids.every((id) => candidatos.has(id))) return { ok: false, conflito: true, mensagem: "Um dos repasses marcados já foi rateado ou mudou. Confira a lista de novo." };
  return { ok: true, repasses: ids };
}

/** estornar linhas de um rateio, com o motivo (`linhas`: Map id → { estornado } das linhas DESTE rateio, lidas com a trava) */
function validarEstorno(d, { linhas }) {
  const ids = d && d.linhas;
  if (!Array.isArray(ids) || !ids.every(idValido)) return { ok: false, mensagem: "Marque o que vai estornar." };
  if (ids.length === 0) return { ok: false, mensagem: "Marque o que vai estornar." };
  if (new Set(ids).size !== ids.length) return { ok: false, mensagem: "A mesma linha veio duas vezes: confira o rateio." };
  if (!ids.every((id) => linhas.has(id))) return { naoExiste: true };
  const motivo = typeof d.motivo === "string" ? d.motivo.trim() : "";
  if (!motivo) return { ok: false, mensagem: "Diga o motivo do estorno." };
  if (motivo.length > MAX_MOTIVO) return { ok: false, mensagem: `O motivo passa de ${MAX_MOTIVO} letras.` };
  if (ids.some((id) => linhas.get(id).estornado)) return { ok: false, conflito: true, mensagem: "Uma das linhas já foi estornada. Confira o rateio de novo." };
  return { ok: true, linhas: ids, motivo };
}

const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const RX_DIA = /^\d{4}-\d{2}-\d{2}$/;
/** o período da página 1 (de e até; sem nada: hoje), nunca depois de hoje e no máximo um ano */
function lerPeriodo(q, hoje) {
  const de = q && q.de ? q.de : hoje;
  const ate = q && q.ate ? q.ate : hoje;
  if (!RX_DIA.test(de) || !RX_DIA.test(ate) || !L.dataValida(de) || !L.dataValida(ate)) return { ok: false, mensagem: "Confira o período." };
  if (de > ate) return { ok: false, mensagem: "O começo vem depois do fim: confira o período." };
  if (ate > hoje) return { ok: false, mensagem: "Depois de hoje: confira o período." };
  if (somarDias(de, 366) <= ate) return { ok: false, mensagem: "No máximo um ano de cada vez." };
  return { ok: true, de, ate };
}

/** "R-2027-0001": o número do rateio, por ano */
const numeroDoRateio = (ano, n) => `R-${ano}-${String(n).padStart(4, "0")}`;

/** a descrição do movimento no livro do centro: o rateio, a congregação e o período do repasse */
function descricaoDoMovimento({ parte, numero, congregacao, periodo }) {
  const base = `${congregacao}, ${periodo}`;
  if (parte === "DIZIMO_PASTOR") return `Dízimo do pastor · rateio ${numero} · ${base}`;
  if (parte === "FUNDO") return `Fundo convencional · rateio ${numero} · ${base}`;
  return `Rateio ${numero} · ${base}`;
}

/** o "Não aparecem" da página 1: os repasses a conferir, as congregações que ainda não mandaram repasse no mês e os departamentos e secretarias */
function naoAparecem({ aConferir, semRepasse, mes }) {
  const partes = [];
  if (aConferir.length) {
    const nomes = aConferir.length > 4 ? `${aConferir.slice(0, 3).join(", ")} e mais ${aConferir.length - 3}`
      : aConferir.length === 1 ? aConferir[0] : `${aConferir.slice(0, -1).join(", ")} e ${aConferir[aConferir.length - 1]}`;
    partes.push(`${nomes} (${aConferir.length === 1 ? "repasse a conferir" : "repasses a conferir"})`);
  }
  if (semRepasse > 0) partes.push(semRepasse === 1 ? `a 1 que ainda não mandou repasse de ${L.nomeDoMes(mes)}` : `as ${semRepasse} que ainda não mandaram repasse de ${L.nomeDoMes(mes)}`);
  const deptos = "os departamentos e secretarias (caixas próprios)";
  return partes.length ? `${partes.join(", ")} e ${deptos}.` : `${deptos}.`;
}

const dmTexto = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** a mensagem do rateio feito */
const mensagemDoRateio = ({ numero, total, n }) =>
  `Rateio ${numero} feito: os 60% de ${n} ${n === 1 ? "repasse" : "repasses"}, R$ ${L.reais(total)}, foram para o Presidente, o Tesouro Geral e a Convenção.`;
/** a mensagem do estorno (as linhas estornadas voltam para a lista do que ratear) */
const mensagemDoEstorno = ({ numero, n }) => (n === 1
  ? `Estornada 1 linha do rateio ${numero}, com o motivo. O repasse volta para a lista do que ratear.`
  : `Estornadas ${n} linhas do rateio ${numero}, com o motivo. Os repasses voltam para a lista do que ratear.`);
/** a caixa "Último estorno" da página 2: o dia, a congregação, o motivo e quem estornou */
const ultimoEstornoTexto = ({ dia, congregacao, motivo, quem }) => `${dmTexto(dia)}, ${congregacao} · ${motivo}${quem ? ` · ${quem}, com o motivo` : ""}`;
/** o mês do "Não aparecem": o do fim do período (os repasses dele vão chegando) */
const mesDoPeriodo = (ate) => L.mesDe(ate);

module.exports = { PERCENTUAIS, PARTES, MAX_REPASSES, MAX_MOTIVO, parteDoRepasse, dividir, somar, movimentosDaDivisao, movimentosDoAcerto, validarRatear, validarEstorno, lerPeriodo, numeroDoRateio,
  descricaoDoMovimento, naoAparecem, mensagemDoRateio, mensagemDoEstorno, ultimoEstornoTexto, mesDoPeriodo };
