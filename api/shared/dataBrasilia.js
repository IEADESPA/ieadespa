// shared/dataBrasilia.js (Trava 6-B)
// "Hoje" no calendário de Brasília (UTC-3; sem horário de verão desde 2019).
// As Functions rodam em UTC: com `new Date().getDate()`, das 21h à meia-noite
// o servidor já está no dia seguinte — certificado que vale "até hoje"
// aparecia vencido 3 horas antes, menor de idade fazia aniversário à noite
// da véspera, a carência do fechamento trimestral andava um dia. Toda regra
// de data da FASE 6 passa a perguntar o dia aqui.
const DESLOCAMENTO_BRASILIA_MS = 3 * 3600 * 1000;

function hojeBrasilia(agora = new Date()) {
  return new Date(agora.getTime() - DESLOCAMENTO_BRASILIA_MS).toISOString().slice(0, 10);
}

// O mesmo "hoje" dentro da consulta (o relógio do banco também é UTC): a hora UTC menos 3 horas, cortada no dia.
const HOJE_BRASILIA_SQL = `CAST(DATEADD(HOUR, -${DESLOCAMENTO_BRASILIA_MS / 3600000}, SYSUTCDATETIME()) AS DATE)`;

// O fim do acesso (Lideranca.AtivoAte) vale até o dia, inclusive, no dia de Belém, o mesmo do login (shared/sessaoLideranca.js).
// Toda consulta que pergunta "o acesso ainda vale?" usa esta condição; nenhuma calcula o dia por conta própria (issue #157).
function acessoVigente(apelido) {
  const coluna = apelido ? `${apelido}.AtivoAte` : "AtivoAte";
  return `(${coluna} IS NULL OR ${coluna} >= ${HOJE_BRASILIA_SQL})`;
}

module.exports = { hojeBrasilia, HOJE_BRASILIA_SQL, acessoVigente };
