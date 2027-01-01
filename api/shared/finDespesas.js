// shared/finDespesas.js (FASE 10, Financeiro, a 2ª leva, 18/12/2026, issue #137) — a REGRA PURA das DESPESAS DA CONGREGAÇÃO (migração 219; as
// consultas em shared/finDespesasDb.js; a rota FinDespesas, financeiro/despesas). O desenho é a rodada 38 (aprovada por ele em 18/12/2026). Aqui
// a regra, sem banco. As regras são as da issue #137 (as decisões dele de 10/12 e de 18/12/2026) e do registro da fase 10 (19/11/2026):
//
// - Quem cadastra: a congregação (quem tem o Financeiro nela) ou a área, em nome de uma congregação dela. A Tesouraria Geral aceita (e marca se é
//   COMUM ou FIXA) ou não aceita, com o motivo; acima do valor do Presidente, ele autoriza (ou não, com o motivo); aceita, a Geral paga.
// - Os dois jeitos de pagar: a Geral paga o boleto, ou a congregação já pagou e a Geral repõe. Nos dois, o dinheiro é o da congregação.
// - A COMUM sai do CAIXA DA CONGREGAÇÃO (o saldo dela na Geral, o extrato de shared/finSaldos.js), antes do repasse. Com algum saldo, paga-se a
//   conta inteira e o caixa fica negativo, "a recompor" com o que entrar; com o caixa zerado ou negativo, a comum espera entrar dinheiro.
// - A FIXA (o aluguel, o lote) sai do repasse, antes de dividir os 60% e os 40% (#217, shared/finRepasses.js): o caixa não a segura.
// - A nota (ou o boleto) pode vir depois do cadastro; sem ela, "falta a nota". A COMUM só se paga (ou se repõe) com a nota, porque o dinheiro sai do caixa
//   da igreja (a regra dele de 31/12/2026, #354): a congregação anexa, ou a Geral anexa a que recebeu no pagamento. A da FIXA vem até o fechamento do mês
//   (o mês fecha assim mesmo, com advertência).
// - O mês: o da data, salvo o prazo do dia 5 do mês seguinte (r27): passou, cai no primeiro mês com o prazo aberto, com advertência.
// - "Repete todo mês": a do mês seguinte nasce no dia 1º com o último valor, para a congregação conferir e mandar (ou dizer "não houve").
// Valores em centavos; dias "AAAA-MM-DD".
const L = require("./finLancamentos");

const SITUACOES = Object.freeze(["ESPERA", "NAO_ACEITA", "PRESIDENTE", "NAO_AUTORIZADA", "ACEITA", "PAGA", "NAO_HOUVE"]);
const QUEM_PAGA = Object.freeze(["GERAL", "CONGREGACAO"]);
const JEITOS = Object.freeze(["COMUM", "FIXA"]);
const PAGO_DE = Object.freeze(["CONTA_GERAL", "ESPECIE"]);
const MAX_DETALHE = 120;
const MAX_MOTIVO = 300;
const MAX_TIPO = 40;
const MAX_EXEMPLO = 80;
/** o prazo das despesas de um mês: até o dia 5 do mês seguinte (a rodada 27) */
const DIA_DO_PRAZO = 5;
const CONTROLE = /[\u0000-\u001f\u007f]/;

const MSG = Object.freeze({
  TIPO: "Escolha o tipo na lista.",
  DETALHE: `Escreva o detalhe (até ${MAX_DETALHE} letras).`,
  VALOR: "Confira o valor: maior que zero, com até 2 casas.",
  DIA: "Confira a data.",
  DIA_LONGE: "Confira a data: mais de um ano à frente.",
  NO_SALDO_DE_ABERTURA: "O que é de 2026 não se lança aqui: cadastre a despesa a partir de 01/01/2027.",
  PAGO_DEPOIS_DE_HOJE: "O dia do pagamento é depois de hoje: confira a data.",
  QUEM_PAGA: "Diga quem paga: a Geral, ou a congregação já pagou.",
  REPETE: "Confira a marca “Repete todo mês”.",
  JEITO: "Marque se a despesa é comum ou fixa.",
  MOTIVO: `Escreva o motivo (até ${MAX_MOTIVO} letras).`,
  DE_ONDE: "Diga de onde saiu o dinheiro: a conta geral ou a espécie.",
  CAIXA_ZERADO: "O caixa da congregação está zerado: a despesa comum espera entrar dinheiro.",
  CAIXA_NEGATIVO: "O caixa da congregação está negativo, a recompor: a despesa comum espera entrar dinheiro.",
  JA_DECIDIDA: "A Tesouraria Geral já decidiu esta despesa.",
  NAO_ESTA_NO_PRESIDENTE: "Esta despesa não está esperando o Presidente.",
  NAO_ACEITA_AINDA: "A despesa ainda não foi aceita (ou espera o Presidente): não se paga.",
  JA_PAGA: "Esta despesa já foi paga.",
  QUEM_AUTORIZOU: "Quem autorizou esta despesa não anota o pagamento dela: outra pessoa da Tesouraria Geral anota.",
  ENCERRADA: "Esta despesa não foi aceita (ou não houve): não recebe mais nada.",
  ATO: "Este ato não existe.",
  TIPO_NOME: `Escreva o nome do tipo (até ${MAX_TIPO} letras).`,
  TIPO_EXEMPLO: `O exemplo do detalhe vai até ${MAX_EXEMPLO} letras.`,
  TIPO_REPETIDO: "Esse tipo já está na lista.",
  LIMITE: "Confira o valor: maior que zero, com até 2 casas."
});

const tem = (v) => v !== undefined && v !== null && v !== "";
/** a data mais à frente que se aceita: o mesmo dia do ano que vem (um engano de digitação, como 2072, não vira despesa) */
const umAnoDepois = (hoje) => `${Number(hoje.slice(0, 4)) + 1}${hoje.slice(4)}`;

/** o texto curto e limpo (sem os espaços das pontas, sem caractere de controle), ou null */
function texto(v, max) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= max && !CONTROLE.test(t) ? t : null;
}
/** o id da lista (número inteiro positivo, em número ou texto), ou null */
function id(v) {
  if (typeof v === "number") return Number.isInteger(v) && v > 0 && v <= 2147483647 ? v : null;
  if (typeof v === "string" && /^\d{1,10}$/.test(v)) return id(Number(v));
  return null;
}
/** a marca sim ou não (ausente = não), ou undefined quando é lixo */
function marca(v) {
  if (v === undefined || v === null) return false;
  return typeof v === "boolean" ? v : undefined;
}

/** o prazo das despesas do mês: o dia 5 do mês seguinte */
const prazoDoMes = (mes) => `${L.mesSeguinte(mes).slice(0, 8)}0${DIA_DO_PRAZO}`;

/** o mês do relatório em que a despesa entra: o da data, ou, passado o prazo (ou fechado pelo Conselho Fiscal), o primeiro mês ainda aberto */
function mesDaDespesa({ dia, hoje, fechados = [] }) {
  const fechado = new Set(fechados);
  const doDia = L.mesDe(dia);
  let mes = doDia;
  while (prazoDoMes(mes) < hoje || fechado.has(mes)) mes = L.mesSeguinte(mes);
  return { mes, foraDoPrazo: mes !== doDia };
}

/** a data da despesa: válida, nunca de 2026 (o saldo de abertura), nem mais de um ano à frente; a já paga, nunca depois de hoje */
function lerDia(dia, { hoje, homologacao = false, jaPago = false }) {
  if (!L.dataValida(dia)) return { ok: false, mensagem: MSG.DIA };
  if (L.jaNoSaldoDeAbertura(dia, hoje, { homologacao })) return { ok: false, mensagem: MSG.NO_SALDO_DE_ABERTURA };
  if (jaPago && dia > hoje) return { ok: false, mensagem: MSG.PAGO_DEPOIS_DE_HOJE };
  if (dia > umAnoDepois(hoje)) return { ok: false, mensagem: MSG.DIA_LONGE };
  return { ok: true, dia };
}

/** o cadastro: o tipo da lista (ligado), o detalhe, o valor, a data (vence em / pago em), quem paga e a marca de repetir. tipos: Map id → { ativo } */
function validarCadastro(dados, { hoje, tipos, homologacao = false, fechados = [] }) {
  const x = dados && typeof dados === "object" && !Array.isArray(dados) ? dados : {};
  const tipoId = id(x.tipoId);
  const tipo = tipoId && tipos && tipos.get(tipoId);
  if (!tipo || !tipo.ativo) return { ok: false, mensagem: MSG.TIPO };
  const detalhe = texto(x.detalhe, MAX_DETALHE);
  if (!detalhe) return { ok: false, mensagem: MSG.DETALHE };
  const valor = L.lerValor(x.valor);
  if (!valor) return { ok: false, mensagem: MSG.VALOR };
  if (!QUEM_PAGA.includes(x.quemPaga)) return { ok: false, mensagem: MSG.QUEM_PAGA };
  const repete = marca(x.repete);
  if (repete === undefined) return { ok: false, mensagem: MSG.REPETE };
  const d = lerDia(x.dia, { hoje, homologacao, jaPago: x.quemPaga === "CONGREGACAO" });
  if (!d.ok) return d;
  return { ok: true, tipoId, detalhe, valor, dia: d.dia, ...mesDaDespesa({ dia: d.dia, hoje, fechados }), quemPaga: x.quemPaga, repete };
}

/** o mesmo dia no mês seguinte (o dia 31 vira o último dia do mês curto) */
function diaUmMesDepois(dia) {
  const mes = L.mesSeguinte(L.mesDe(dia));
  const fim = L.ultimoDia(mes);
  const quer = `${mes.slice(0, 8)}${dia.slice(8, 10)}`;
  return quer > fim ? fim : quer;
}

/** a próxima de uma série que repete: só a do mês seguinte ao da última, a partir do dia 1º dele, com o último valor e o vencimento um mês depois.
 *  Uma de cada vez: a outra vem depois que esta for mandada (ou "não houve"). ultima: { serieId, serieMes, repete, valor, dia, tipoId, detalhe,
 *  quemPaga }; null quando não há */
function proximaDaSerie(ultima, mesAgora) {
  if (!ultima || !ultima.repete) return null;
  const serieMes = L.mesSeguinte(ultima.serieMes);
  if (serieMes > mesAgora) return null;
  return { serieId: ultima.serieId, serieMes, valor: ultima.valor, dia: diaUmMesDepois(ultima.dia), tipoId: ultima.tipoId, detalhe: ultima.detalhe,
    quemPaga: ultima.quemPaga };
}

/** conferir e mandar a que nasceu: o valor deste mês, a data conferida e a marca (desligada, a repetição para nesta); o resto vem da série */
function validarConferir(dados, { proxima, hoje, homologacao = false, fechados = [] }) {
  const x = dados && typeof dados === "object" && !Array.isArray(dados) ? dados : {};
  const valor = L.lerValor(x.valor);
  if (!valor) return { ok: false, mensagem: MSG.VALOR };
  const repete = x.repete === undefined ? true : marca(x.repete);
  if (repete === undefined) return { ok: false, mensagem: MSG.REPETE };
  const d = lerDia(tem(x.dia) ? x.dia : proxima.dia, { hoje, homologacao, jaPago: proxima.quemPaga === "CONGREGACAO" });
  if (!d.ok) return d;
  return { ok: true, valor, dia: d.dia, ...mesDaDespesa({ dia: d.dia, hoje, fechados }), repete };
}

/** o aceite: a Tesouraria Geral marca se é comum ou fixa */
function validarAceite(dados) {
  const jeito = dados && typeof dados === "object" ? dados.jeito : undefined;
  return JEITOS.includes(jeito) ? { ok: true, jeito } : { ok: false, mensagem: MSG.JEITO };
}
/** acima do valor do Presidente (estritamente), a despesa vai a ele; sem o valor definido, toda vai (nada passa sem ele) */
const vaiAoPresidente = (valor, limite) => limite === null || limite === undefined || valor > limite;
const situacaoDoAceite = (valor, limite) => (vaiAoPresidente(valor, limite) ? "PRESIDENTE" : "ACEITA");
/** o motivo de não aceitar ou de não autorizar (obrigatório), ou null */
const lerMotivo = (v) => texto(v, MAX_MOTIVO);

/** o caixa segura a comum: com saldo, paga a conta inteira; zerado ou negativo, espera. A fixa não passa pelo caixa */
function caixaPermite({ jeito, caixa }) {
  if (jeito === "FIXA" || caixa > 0) return { ok: true };
  return { ok: false, mensagem: caixa === 0 ? MSG.CAIXA_ZERADO : MSG.CAIXA_NEGATIVO };
}
/** a comum só sai do caixa da igreja com a nota (#354). temNota: a guardada ou a que a Geral anexa no pagamento */
function notaPermite({ jeito, quemPaga, temNota }) {
  if (jeito === "FIXA" || temNota) return { ok: true };
  return { ok: false, mensagem: `Falta a nota: o dinheiro sai do caixa da igreja, e sem ela a Geral não ${quemPaga === "CONGREGACAO" ? "repõe" : "paga"}. Anexe a nota aqui ou espere a congregação anexar.` };
}
/** em espécie, do caixa único da Geral (a resposta de 18/12/2026): só com a espécie que está lá agora (centavos) */
function especiePermite({ especie, valor }) {
  if (especie >= valor) return { ok: true };
  const ha = especie > 0 ? `há R$ ${L.reais(especie)} em espécie` : "não há espécie";
  return { ok: false, mensagem: `No caixa da Geral ${ha}: não dá para pagar R$ ${L.reais(valor)} em espécie. Pague pela conta geral (Pix).` };
}
/** como fica o caixa depois da comum paga inteira: o saldo e o que fica a recompor */
const contaDoCaixa = ({ caixa, valor }) => ({ depois: caixa - valor, aRecompor: Math.max(0, valor - caixa) });

/** o pagamento (a Geral pagou o boleto) ou a reposição (a congregação já tinha pagado): o dia (sem dia, hoje) e de onde saiu o dinheiro */
function validarPagamento(dados, { hoje, homologacao = false }) {
  const x = dados && typeof dados === "object" && !Array.isArray(dados) ? dados : {};
  const dia = tem(x.dia) ? x.dia : hoje;
  if (!L.dataValida(dia)) return { ok: false, mensagem: MSG.DIA };
  if (L.jaNoSaldoDeAbertura(dia, hoje, { homologacao })) return { ok: false, mensagem: MSG.NO_SALDO_DE_ABERTURA };
  if (dia > hoje) return { ok: false, mensagem: MSG.PAGO_DEPOIS_DE_HOJE };
  if (!PAGO_DE.includes(x.de)) return { ok: false, mensagem: MSG.DE_ONDE };
  return { ok: true, dia, de: x.de };
}

/** em que situação cada ato vale, e a recusa de cada uma */
const ATOS = Object.freeze({
  aceitar: { vale: ["ESPERA"], recusa: () => MSG.JA_DECIDIDA },
  naoAceitar: { vale: ["ESPERA"], recusa: () => MSG.JA_DECIDIDA },
  autorizar: { vale: ["PRESIDENTE"], recusa: () => MSG.NAO_ESTA_NO_PRESIDENTE },
  naoAutorizar: { vale: ["PRESIDENTE"], recusa: () => MSG.NAO_ESTA_NO_PRESIDENTE },
  pagar: { vale: ["ACEITA"], recusa: (s) => (s === "PAGA" ? MSG.JA_PAGA : ["NAO_ACEITA", "NAO_AUTORIZADA", "NAO_HOUVE"].includes(s) ? MSG.ENCERRADA : MSG.NAO_ACEITA_AINDA) },
  anexarNota: { vale: ["ESPERA", "PRESIDENTE", "ACEITA", "PAGA"], recusa: () => MSG.ENCERRADA }
});
function podeNaSituacao(ato, situacao) {
  const a = Object.prototype.hasOwnProperty.call(ATOS, ato) ? ATOS[ato] : null;
  if (!a) return { ok: false, mensagem: MSG.ATO };
  return a.vale.includes(situacao) ? { ok: true } : { ok: false, mensagem: a.recusa(situacao) };
}
/** pagar ou repor: a situação e, na que foi ao Presidente, outra pessoa que não a que autorizou (a regra dele de 22/12/2026) */
function podePagar({ situacao, autorizadaPor, por }) {
  const p = podeNaSituacao("pagar", situacao);
  return p.ok && autorizadaPor && autorizadaPor === por ? { ok: false, mensagem: MSG.QUEM_AUTORIZOU } : p;
}

/** falta a nota: a despesa andando ou paga, sem a nota (a recusada e a que não houve não pedem nota) */
const faltaNota = ({ situacao, temNota }) => !temNota && ATOS.anexarNota.vale.includes(situacao);

/** a etiqueta da situação (o desenho r38): a aceita comum com o caixa zerado ou negativo espera dinheiro */
function situacaoTexto({ situacao, quemPaga, jeito }, { caixa = 0 } = {}) {
  switch (situacao) {
    case "ESPERA": return "esperando a Geral";
    case "PRESIDENTE": return "no Presidente";
    case "ACEITA":
      if (jeito === "COMUM" && caixa <= 0) return caixa === 0 ? "caixa zerado: espera dinheiro" : "caixa negativo: espera dinheiro";
      return quemPaga === "CONGREGACAO" ? "aceita · a Geral repõe" : "aceita · a Geral paga";
    case "PAGA": return quemPaga === "CONGREGACAO" ? "reposta" : "paga pela Geral";
    case "NAO_ACEITA": return "não aceita";
    case "NAO_AUTORIZADA": return "não autorizada";
    case "NAO_HOUVE": return "não houve este mês";
    default: return "";
  }
}

/** as despesas pagas inteiras: as que deixaram o caixa negativo (a Geral pagou a conta toda, além do caixa). linhas: as do extrato do caixa */
const pagasInteiras = (linhas) => new Set(linhas.filter((l) => l.tipo === "despesa" && l.despesa && l.saldo < 0).map((l) => l.despesa.id));

/** o artigo dos tipos de partida; o tipo novo da Tesouraria Geral e "Outras" ficam sem ele (o sistema não adivinha o gênero) */
const ARTIGO = Object.freeze({ Luz: "A", Água: "A", Aluguel: "O", "Internet e telefone": "A", Gás: "O", Limpeza: "A", Manutenção: "A", "Material de escritório": "O",
  "Som e instrumentos": "O" });
/** a linha da última despesa no cartão do caixa (o desenho: "A luz, paga inteira pela Geral"; "O gás, reposto pela Geral"; "Combustível, paga pela Geral") */
function tituloNoCaixa(l) {
  const { tipo, quemPaga } = l.despesa;
  const artigo = Object.prototype.hasOwnProperty.call(ARTIGO, tipo) ? ARTIGO[tipo] : "";
  const fim = artigo === "O" ? "o" : "a";
  return `${artigo ? `${artigo} ${tipo.toLowerCase()}` : tipo}, ${quemPaga === "CONGREGACAO" ? "repost" : "pag"}${fim}${l.saldo < 0 ? ` inteir${fim}` : ""} pela Geral`;
}

/** o cartão "O caixa de Vila Nova": o saldo, quanto falta recompor e a última despesa que saiu dele. ext: o extrato do caixa (shared/finSaldos.js) */
function caixaDoExtrato(ext) {
  const ultima = [...ext.linhas].reverse().find((l) => l.tipo === "despesa");
  return { saldo: ext.saldo, aRecompor: ext.saldo < 0 ? -ext.saldo : 0,
    ultimaDespesa: ultima ? { dia: ultima.de, titulo: tituloNoCaixa(ultima), valor: -ultima.valor, antes: ultima.saldo - ultima.valor, depois: ultima.saldo } : null };
}

/** o tipo novo da lista: o nome (único, sem diferença de maiúsculas) e o exemplo do detalhe (opcional) */
function validarTipoNovo(dados, { nomes = [] }) {
  const x = dados && typeof dados === "object" && !Array.isArray(dados) ? dados : {};
  const nome = texto(x.nome, MAX_TIPO);
  if (!nome) return { ok: false, mensagem: MSG.TIPO_NOME };
  let exemplo = null;
  if (tem(x.exemplo)) {
    exemplo = texto(x.exemplo, MAX_EXEMPLO);
    if (!exemplo) return { ok: false, mensagem: MSG.TIPO_EXEMPLO };
  }
  const igual = (a) => a.toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR");
  if (nomes.some((n) => typeof n === "string" && igual(n.trim()))) return { ok: false, mensagem: MSG.TIPO_REPETIDO };
  return { ok: true, nome, exemplo };
}

/** o valor que leva a despesa ao Presidente (só ele muda) */
function validarLimite(dados) {
  const valor = L.lerValor(dados && typeof dados === "object" ? dados.valor : undefined);
  return valor ? { ok: true, valor } : { ok: false, mensagem: MSG.LIMITE };
}

module.exports = {
  SITUACOES, QUEM_PAGA, JEITOS, PAGO_DE, MAX_DETALHE, MAX_MOTIVO, MAX_TIPO, MAX_EXEMPLO, DIA_DO_PRAZO, MSG,
  prazoDoMes, mesDaDespesa, validarCadastro, proximaDaSerie, validarConferir, validarAceite, vaiAoPresidente, situacaoDoAceite, lerMotivo, podePagar,
  caixaPermite, notaPermite, especiePermite, contaDoCaixa, validarPagamento, podeNaSituacao, faltaNota, situacaoTexto, pagasInteiras, tituloNoCaixa, caixaDoExtrato, validarTipoNovo, validarLimite
};
