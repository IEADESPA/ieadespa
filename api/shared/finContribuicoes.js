// shared/finContribuicoes.js (FASE 10, Financeiro, parte 11a, issue #134, 08/12/2026) — a REGRA PURA de "MINHAS CONTRIBUIÇÕES" (as consultas em
// shared/finContribuicoesDb.js, a rota MinhasContribuicoes, minhas-contribuicoes/{matricula}). Tela aprovada: rodada 37, "r37-contribuicoes",
// opção 1 (aprovada em 08/12/2026): o "Meus dízimos" da r22, na Minha vida, cresce.
//
// - O que a tesouraria lançou no nome do membro: o dízimo (com a oferta voluntária junto, quando houver) e a oferta voluntária. A oferta de culto não
//   tem nome e não aparece. A folha só com a marca do "mês posterior" (sem valor) também não.
// - Desde 01/01/2027 (decisão dele de 08/12, docs/gestao/MUDANCAS.md): conta o dia da entrega (o dia do recibo; o do Pix). O que foi entregue até
//   31/12/2026 ficou no sistema antigo, mesmo o dízimo de janeiro adiantado em dezembro.
// - Mês a mês, pelo mês em que o recibo SOMA (o dízimo de fevereiro entregue em 30/01 está em fevereiro), do mais novo ao mais velho: os meses com
//   recibo ou com Pix esperando, e sempre o mês de agora (aberto: a tesouraria ainda lança).
// - O Pix que o membro informou: LIGADO a um recibo já lançado, o recibo diz "o Pix que você informou" (conta uma vez só); ligado com a folha ainda não
//   lançada, já aparece como o recibo de papel (o número que a tesouraria escreveu), no mês do Pix; INFORMADO, "esperando o recibo da tesouraria", no
//   mês do Pix, fora do total; EXCLUIDO, "não confirmado", com o dia e o motivo (o membro também é avisado no sininho), fora dos meses.
// - O mês fechado: o dia do fechamento vem de fora (`fechamentos`, mês → dia); a parte 11b liga o fechamento do Conselho Fiscal.
// Valores em centavos; dias "AAAA-MM-DD" e meses "AAAA-MM".
const INICIO = "2027-01-01";
const TIPOS = new Set(["DIZIMO", "OFERTA_VOLUNTARIA"]);
const DIA = /^\d{4}-\d{2}-\d{2}$/;

const mesDoDia = (dia) => String(dia).slice(0, 7);
const centavos = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
const lista = (v) => (Array.isArray(v) ? v : []);

/** o recibo de um lançamento (ou null, se não é do membro para a lista) */
function reciboDoLancamento(l, ligadas) {
  if (!l || !TIPOS.has(l.tipo) || !(Number(l.valor) > 0) || !DIA.test(String(l.dia)) || l.dia < INICIO) return null;
  const dizimo = centavos(l.valor), voluntaria = l.tipo === "DIZIMO" ? centavos(l.voluntaria) : 0;
  const folha = Number(l.folha);
  return { id: l.id, dia: l.dia, referente: l.referente === "MES_POSTERIOR" ? "MES_POSTERIOR" : "ESTE_MES", mesSoma: mesDoDia(l.mesSoma || l.dia), tipo: l.tipo,
    forma: l.forma === "PIX" ? "PIX" : "ESPECIE", valor: dizimo + voluntaria, dizimo, voluntaria, folha, bloco: l.bloco === null || l.bloco === undefined ? null : Number(l.bloco),
    pixInformado: ligadas.has(folha) };
}

/** o Pix ligado cuja folha ainda não foi lançada: já é o recibo de papel, no mês do Pix */
function reciboDoPix(d) {
  const dia = String(d.pixEm).slice(0, 10), v = centavos(d.valor);
  return { id: `p${d.id}`, dia, referente: "ESTE_MES", mesSoma: mesDoDia(dia), tipo: "DIZIMO", forma: "PIX", valor: v, dizimo: v, voluntaria: 0, folha: Number(d.folha),
    bloco: d.bloco === null || d.bloco === undefined ? null : Number(d.bloco), pixInformado: true };
}

const porDiaEFolha = (a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.folha - b.folha);

/**
 * Monta "Minhas contribuições".
 * @param {{hoje: string, lancamentos?: object[], digitais?: object[], fechamentos?: Record<string, string>}} dados
 *   hoje: o dia de agora em Brasília; lancamentos: os do membro (id, dia, referente, mesSoma, tipo, forma, valor, voluntaria, folha, bloco);
 *   digitais: os Pix dele (id, valor, pixEm, situacao, folha, bloco, motivo, excluidoEm); fechamentos: mês → o dia em que fechou.
 */
function montar({ hoje, lancamentos, digitais, fechamentos } = {}) {
  if (!DIA.test(String(hoje))) throw new Error("hoje inválido");
  const fechados = fechamentos && typeof fechamentos === "object" ? fechamentos : {};
  const comecou = hoje >= INICIO;
  const agora = mesDoDia(hoje);
  const ano = Math.max(Number(hoje.slice(0, 4)), Number(INICIO.slice(0, 4)));
  // antes de 01/01/2027 a lista não começou: nada aparece (nem o que viesse com data adiantada)
  const pixDoPeriodo = comecou ? lista(digitais).filter((d) => d && DIA.test(String(d.pixEm).slice(0, 10)) && String(d.pixEm).slice(0, 10) >= INICIO) : [];

  const ligadas = new Set(pixDoPeriodo.filter((d) => d.situacao === "LIGADO" && d.folha !== null && d.folha !== undefined).map((d) => Number(d.folha)));
  const recibos = comecou ? lista(lancamentos).map((l) => reciboDoLancamento(l, ligadas)).filter(Boolean) : [];
  const lancadas = new Set(recibos.map((r) => r.folha));
  for (const d of pixDoPeriodo) if (d.situacao === "LIGADO" && ligadas.has(Number(d.folha)) && !lancadas.has(Number(d.folha))) recibos.push(reciboDoPix(d));
  const esperando = pixDoPeriodo.filter((d) => d.situacao === "INFORMADO");

  const meses = new Map();
  const doMes = (mes) => {
    if (!meses.has(mes)) meses.set(mes, { mes, fechadoEm: DIA.test(String(fechados[mes])) ? fechados[mes] : null, total: 0, recibos: [], pix: [] });
    return meses.get(mes);
  };
  if (comecou) doMes(agora);
  for (const r of recibos) { const m = doMes(r.mesSoma); m.recibos.push(r); m.total += r.valor; }
  for (const d of esperando) doMes(mesDoDia(d.pixEm)).pix.push({ id: d.id, valor: centavos(d.valor), pixEm: String(d.pixEm).slice(0, 16) });
  for (const m of meses.values()) { m.recibos.sort(porDiaEFolha); m.pix.sort((a, b) => (a.pixEm < b.pixEm ? -1 : a.pixEm > b.pixEm ? 1 : 0)); }

  const doAno = recibos.filter((r) => Number(r.mesSoma.slice(0, 4)) === ano);
  const naoConfirmados = pixDoPeriodo.filter((d) => d.situacao === "EXCLUIDO")
    .map((d) => ({ id: d.id, valor: centavos(d.valor), pixEm: String(d.pixEm).slice(0, 16), excluidoEm: DIA.test(String(d.excluidoEm)) ? d.excluidoEm : null, motivo: d.motivo || null }))
    .sort((a, b) => (a.pixEm < b.pixEm ? 1 : a.pixEm > b.pixEm ? -1 : 0));
  return {
    inicio: INICIO, hoje, comecou, ano,
    noAno: comecou ? { total: doAno.reduce((s, r) => s + r.valor, 0), recibos: doAno.length, ate: Number(agora.slice(0, 4)) === ano ? agora : `${ano}-12` } : { total: 0, recibos: 0, ate: null },
    esperando: esperando.length,
    meses: [...meses.values()].sort((a, b) => (a.mes < b.mes ? 1 : -1)),
    naoConfirmados
  };
}

module.exports = { INICIO, montar };
