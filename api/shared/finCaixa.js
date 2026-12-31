// shared/finCaixa.js (FASE 10, Financeiro, parte 6, 02/12/2026) — a REGRA PURA do CAIXA ÚNICO (migração 208; consultas em shared/finCaixaDb.js,
// rota FinCaixa). Tela aprovada: rodada 21, "r21-caixa", opção 1 (versão única, só da Tesouraria Geral, em 4 passos):
//  1. a congregação traz o repasse; 2. o caixa anota a espécie e o Pix e dá o recibo — os dois são o "Receber o repasse" do r27 (parte 5): o repasse
//     aceito entra no livro do caixa com a espécie entregue e o Pix;
//  3. a espécie vira Pix: a Tesouraria leva ao banco ou faz um Pix com ela, e anota com a foto do comprovante (a espécie desce, o Pix sobe);
//  4. o fim do dia: quanto ainda está em espécie (o ideal é zero) e quanto está no banco.
// A despesa da congregação paga (ou reposta) em espécie pela Tesouraria Geral também sai do caixa (#137, a resposta de 18/12/2026): a linha "Despesa
// de Vila Nova · Luz" no livro do dia, com a espécie que desceu.
// A espécie no caixa não tem dia: o que não virou Pix ontem continua lá. "Hoje" é o dia de Brasília. Valores em centavos.
const L = require("./finLancamentos");

const DESLOCAMENTO_BRASILIA_MS = 3 * 3600 * 1000;
const COMO = { BANCO: "levada ao banco", PIX: "um Pix feito com ela" };

/** "15h42" (Brasília) de um instante em UTC */
function horaBrasilia(em) {
  if (!em) return "";
  const d = new Date(new Date(em).getTime() - DESLOCAMENTO_BRASILIA_MS);
  return `${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
/** o dia de Brasília ("2026-11-20") como o intervalo em UTC [de, ate) */
function diaEmUtc(dia) {
  const de = new Date(`${dia}T00:00:00.000Z`).getTime() + DESLOCAMENTO_BRASILIA_MS;
  return { de: new Date(de).toISOString(), ate: new Date(de + 24 * 3600 * 1000).toISOString() };
}

/** o repasse aceito no livro: quem trouxe (ou "repassou por Pix"), o recibo, o retido (a espécie lançada que ficou com a congregação) */
function linhaDoRepasse(r) {
  const retido = r.especie - r.entregue;
  return { tipo: "repasse", id: r.id, em: r.em, hora: horaBrasilia(r.em), congregacao: r.congregacao,
    titulo: r.entregue === 0 && r.pix > 0 ? `${r.congregacao} · repassou por Pix` : r.quem ? `${r.congregacao} · ${r.quem}` : r.congregacao,
    sub: `recibo nº ${r.recibo}${retido > 0 ? ` · retido R$ ${L.reais(retido)}` : ""}`, especie: r.entregue || null, pix: r.pix || null };
}
/** a espécie que virou Pix: a espécie desce e o Pix sobe, o mesmo valor. O sub é o do desenho ("na conta geral · comprovante"; o link do
 *  comprovante a tela põe): o "como" (banco ou Pix) fica guardado na virada, mas não entra na linha, que cortaria o link no notebook */
function linhaDaVirada(v) {
  return { tipo: "virada", id: v.id, em: v.em, hora: horaBrasilia(v.em), titulo: "A espécie virou Pix", sub: "na conta geral",
    especie: -v.valor, pix: v.valor };
}
/** a despesa da congregação paga (ou reposta) em espécie pela Tesouraria Geral (#137, a resposta de 18/12/2026): a espécie sai do caixa único. A
 *  congregação vai só no título: a linha não é "de onde veio" a espécie do caixa */
function linhaDaDespesa(d) {
  return { tipo: "despesa", id: d.id, em: d.em, hora: horaBrasilia(d.em), titulo: `Despesa de ${d.congregacao} · ${d.tipo}`,
    sub: d.repor ? "reposta em espécie à congregação" : "paga em espécie", especie: -d.valor, pix: null };
}
/** o livro do dia, em ordem de hora (no mesmo instante: o repasse, a virada, a despesa) */
function livro(repasses, viradas, despesas = []) {
  const linhas = [...repasses.map(linhaDoRepasse), ...viradas.map(linhaDaVirada), ...despesas.map(linhaDaDespesa)];
  const ordem = (x) => (x.tipo === "repasse" ? 0 : x.tipo === "virada" ? 1 : 2);
  return linhas.sort((a, b) => new Date(a.em).getTime() - new Date(b.em).getTime() || ordem(a) - ordem(b) || a.id - b.id);
}

/** as duas contas: a espécie no caixa (de qualquer dia) e o Pix na conta geral hoje (o Pix dos repasses e a espécie que virou Pix) */
function contas({ especieNoCaixa, linhas }) {
  const reps = linhas.filter((x) => x.tipo === "repasse");
  const virs = linhas.filter((x) => x.tipo === "virada");
  const pixDireto = reps.reduce((t, x) => t + (x.pix || 0), 0);
  const especieVirou = virs.reduce((t, x) => t + x.pix, 0);
  return { especie: especieNoCaixa, pixHoje: pixDireto + especieVirou, pixDireto, especieVirou, recibos: reps.length,
    congregacoes: new Set(reps.map((x) => x.congregacao)).size, viradas: virs.length,
    horasViradas: virs.map((x) => x.hora) };
}
/** o passo do dia: com espécie no caixa, o 3 (ela vira Pix); sem nada hoje, o 1 (esperando trazerem); senão, o 4 (o fim do dia) */
function passo({ especie, linhas }) {
  if (especie > 0) return 3;
  return linhas.length ? 4 : 1;
}

/** anotar que a espécie virou Pix: como (BANCO ou PIX) e o valor que a tela mostrou, que tem de ser toda a espécie do caixa agora */
function validarVirada(dados, { especie }) {
  const como = typeof dados.como === "string" && Object.prototype.hasOwnProperty.call(COMO, dados.como) ? dados.como : null;
  if (!como) return { ok: false, mensagem: "Escolha como a espécie virou Pix: levou ao banco ou fez um Pix com ela." };
  if (especie <= 0) return { ok: false, mensagem: "Não há espécie no caixa para virar Pix." };
  if (dados.valor !== especie) return { ok: false, conflito: true, mensagem: `A espécie do caixa mudou: agora são R$ ${L.reais(especie)}. Confira e anote de novo.` };
  return { ok: true, como, valor: especie };
}

module.exports = { horaBrasilia, diaEmUtc, linhaDoRepasse, linhaDaVirada, linhaDaDespesa, livro, contas, passo, validarVirada };
