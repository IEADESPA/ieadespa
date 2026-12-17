// shared/estruturaCeiaRegra.js — a REGRA das ceias gerais (FASE 10, módulo 3, r36-agenda, 08/12/2026). As consultas em shared/estruturaAgendaDb.js; a
// rota em api/EstruturaAgenda (GET/POST regra-ceias); a rotina das 7h estende as datas (api/EstruturaRotina).
//
// A observação dele sobre a r36 aprovada: a ceia geral segue uma regra que a Geral configura — quantas por ano (a cada quantos meses, desde que mês), o dia
// da semana e a posição no mês. O padrão é o aprovado: 4 por ano, desde fevereiro, no sábado antes do último domingo, às 19h, na Sede.
//  - a regra GERA as datas (de hoje até o fim do ano que vem; a rotina estende): cada uma vira uma ceia geral comum, que a Geral MUDA ou TIRA uma a uma
//    sem mexer nas outras; a mudada e a tirada não voltam quando a regra estende as datas;
//  - trocar a regra recalcula só as FUTURAS: as datas que a regra antiga gerou e ninguém mudou saem (ficam guardadas, desmarcadas pela troca) e entram as
//    da regra nova; as passadas, as mudadas e as marcadas à mão ficam; o mês em que a Geral tirou uma data continua sem ceia geral;
//  - a ceia geral tira a ceia local do ÚLTIMO domingo que vem logo depois dela (até 6 dias depois, ou no mesmo dia): é o caso do sábado antes do último
//    domingo. Noutra posição (a 1ª sexta, o último sábado de um mês que acaba no sábado), a ceia local do último domingo continua.
// As datas são ISO (AAAA-MM-DD); as horas, "HH:MM".
const A = require("./estruturaAgenda");

const POR_ANO = [1, 2, 3, 4, 6, 12];
const POSICOES = ["PRIMEIRO", "SEGUNDO", "TERCEIRO", "QUARTO", "ULTIMO", "ANTES_ULTIMO"];
const PADRAO = Object.freeze({ porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO", hora: "19:00", onde: "Na Sede" });
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const NOMES = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const INVISIVEL = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const LIMITE_ONDE = 80;

const doisDigitos = (n) => String(n).padStart(2, "0");
const isoDe = (ano, mes, dia) => `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** o dia da ceia geral num mês: o 1º..4º ou o último `diaSemana` (0 = domingo … 6 = sábado), ou o último antes do último domingo */
function diaNoMes(ano, mes, diaSemana, posicao) {
  if (posicao === "ULTIMO" || posicao === "ANTES_ULTIMO") {
    const fim = isoDe(ano, mes, ultimoDia(ano, mes));
    const ultimo = A.somaDias(fim, -((A.diaDaSemana(fim) - diaSemana + 7) % 7));
    if (posicao === "ULTIMO") return ultimo;
    const ultimoDomingo = A.somaDias(fim, -A.diaDaSemana(fim));
    return A.somaDias(ultimoDomingo, -((7 - diaSemana) % 7 || 7));
  }
  const primeiro = isoDe(ano, mes, 1);
  return A.somaDias(primeiro, ((diaSemana - A.diaDaSemana(primeiro) + 7) % 7) + 7 * POSICOES.indexOf(posicao));
}

/** os meses do ciclo (o 1º dia de cada um) entre o mês de `de` e o de `ate`: desde `mesInicial`, a cada 12/porAno meses */
function mesesDoCiclo({ porAno, mesInicial }, de, ate) {
  const passo = 12 / porAno;
  const lista = [];
  let ano = Number(de.slice(0, 4)), mes = Number(de.slice(5, 7));
  const fim = Number(ate.slice(0, 4)) * 12 + Number(ate.slice(5, 7));
  for (let guarda = 0; ano * 12 + mes <= fim && guarda < 600; guarda++) {
    if ((((mes - mesInicial) % passo) + passo) % passo === 0) lista.push(isoDe(ano, mes, 1));
    mes += 1;
    if (mes > 12) { mes = 1; ano += 1; }
  }
  return lista;
}

/**
 * as datas que a regra ainda tem de marcar, depois de hoje até `ate`: [{ mes, sabado }] (o campo `sabado` é o dia da ceia, o nome que a tabela guarda).
 * `existentes`: as ceias gerais de hoje em diante, ativas ou não: { regraId, mes, sabado, ativa, trocada (desmarcada pela troca de regra) }. Pula o mês
 *  - que já tem uma data desta regra (a mudada e a tirada não voltam);
 *  - que tem uma ceia geral ativa (a marcada à mão, a mudada de outra regra), ou cuja data foi mudada para outro mês e continua ativa;
 *  - em que a Geral tirou uma data que uma regra gerou (fica sem ceia geral).
 */
function gerarCeias(regra, existentes, hoje, ate) {
  const doMes = (iso) => `${iso.slice(0, 7)}-01`;
  const ocupados = new Set();
  for (const c of existentes) {
    if (c.regraId === regra.regraId && c.mes) ocupados.add(c.mes);
    if (c.ativa) { ocupados.add(doMes(c.sabado)); if (c.mes) ocupados.add(c.mes); } // a mudada para outro mês vale pelo mês dela também
    if (!c.ativa && c.regraId !== null && c.regraId !== undefined && !c.trocada) ocupados.add(c.mes || doMes(c.sabado));
  }
  return mesesDoCiclo(regra, hoje, ate).filter((m) => !ocupados.has(m))
    .map((m) => ({ mes: m, sabado: diaNoMes(Number(m.slice(0, 4)), Number(m.slice(5, 7)), regra.diaSemana, regra.posicao) }))
    .filter((x) => x.sabado > hoje && x.sabado <= ate);
}

/** o domingo que fica sem a ceia local: o último domingo do mês, se vem logo depois da ceia geral (até 6 dias depois, ou no mesmo dia); senão, null */
function domingoSemCeiaLocal(dia) {
  if (!A.dataValida(dia)) return null;
  const domingo = A.somaDias(dia, (7 - A.diaDaSemana(dia)) % 7);
  return A.qualDomingo(domingo) === "ULTIMO" ? domingo : null;
}

const objeto = (b) => b && typeof b === "object" && !Array.isArray(b);
/** a regra que a Geral manda: { porAno, mesInicial, diaSemana, posicao, hora, onde } → { dados } ou { erro } */
function validarRegra(b) {
  if (!objeto(b)) return { erro: "Pedido inválido." };
  if (!POR_ANO.includes(b.porAno)) return { erro: "Escolha quantas ceias gerais por ano." };
  if (!Number.isInteger(b.mesInicial) || b.mesInicial < 1 || b.mesInicial > 12) return { erro: "Escolha o mês da primeira." };
  if (!Number.isInteger(b.diaSemana) || b.diaSemana < 0 || b.diaSemana > 6) return { erro: "Escolha o dia da semana." };
  if (!POSICOES.includes(b.posicao)) return { erro: "Escolha qual daquele dia, no mês." };
  if (!A.horaValida(b.hora)) return { erro: "Escolha a hora (ex.: 19:00)." };
  const onde = typeof b.onde === "string" ? b.onde.trim() : "";
  if (!onde || onde.length > LIMITE_ONDE || INVISIVEL.test(onde)) return { erro: "Diga onde é a ceia geral." };
  return { dados: { porAno: b.porAno, mesInicial: b.mesInicial, diaSemana: b.diaSemana, posicao: b.posicao, hora: b.hora, onde } };
}

/** "sábado", "quarta-feira" */
const nomeDoDia = (iso) => NOMES[A.diaDaSemana(iso)];

/** a frase da regra: "4 por ano, a cada 3 meses, desde fevereiro · no sábado antes do último domingo · às 19h, na Sede" */
function descreverRegra(r) {
  const freq = r.porAno === 12 ? "todo mês" : r.porAno === 1 ? `1 por ano, em ${MESES[r.mesInicial - 1]}`
    : `${r.porAno} por ano, a cada ${12 / r.porAno} meses, desde ${MESES[r.mesInicial - 1]}`;
  const dia = NOMES[r.diaSemana];
  const fem = r.diaSemana >= 1 && r.diaSemana <= 5;
  const no = fem ? "na" : "no";
  const ordinal = { PRIMEIRO: 1, SEGUNDO: 2, TERCEIRO: 3, QUARTO: 4 }[r.posicao];
  const pos = ordinal ? `${no} ${ordinal}${fem ? "ª" : "º"} ${dia}` : r.posicao === "ULTIMO" ? `${no} ${fem ? "última" : "último"} ${dia}` : `${no} ${dia} antes do último domingo`;
  const onde = String(r.onde || "").replace(/^\S/, (l) => l.toLowerCase());
  return `${freq} · ${pos} · às ${A.horaBr(r.hora)}, ${onde}`;
}

module.exports = { POR_ANO, POSICOES, PADRAO, MESES, diaNoMes, mesesDoCiclo, gerarCeias, domingoSemCeiaLocal, validarRegra, nomeDoDia, descreverRegra };
