// shared/dataBrasilia.js (Trava 6-B)
// "Hoje" no calendário de Brasília (UTC-3; sem horário de verão desde 2019).
// As Functions rodam em UTC: com `new Date().getDate()`, das 21h à meia-noite
// o servidor já está no dia seguinte — certificado que vale "até hoje"
// aparecia vencido 3 horas antes, menor de idade fazia aniversário à noite
// da véspera, a carência do fechamento trimestral andava um dia. Toda regra
// de data da FASE 6 passa a perguntar o dia aqui.
// Desde a #161 (15/12/2026), também o dia e a hora de Belém de um instante
// gravado e o instante da hora que a tela manda: nenhum outro arquivo da api
// refaz a conta, nem o Financeiro (#167, 28/12/2026); a guarda, com maiúscula
// ou minúscula, está em __tests__/dataBrasilia.test.js.
const DESLOCAMENTO_BRASILIA_MS = 3 * 3600 * 1000;
const HORAS = DESLOCAMENTO_BRASILIA_MS / 3600000;

// O relógio de Belém de um instante (Date, milissegundos ou o texto do banco), como "AAAA-MM-DDTHH:MM:SS.sss"; vazio ou inválido: null.
function relogio(instante) {
  if (instante == null || instante === "") return null;
  const ms = instante instanceof Date ? instante.getTime() : new Date(instante).getTime();
  const belem = new Date(ms - DESLOCAMENTO_BRASILIA_MS);
  return isNaN(belem) ? null : belem.toISOString();
}

// O dia de Belém ("AAAA-MM-DD") de um instante gravado em UTC. O dia sem hora (de uma coluna DATE, "2026-10-04") já é o dia e volta igual.
function diaBrasilia(instante) {
  if (typeof instante === "string" && /^\d{4}-\d{2}-\d{2}$/.test(instante)) return instante;
  const s = relogio(instante);
  return s && s.slice(0, 10);
}

function hojeBrasilia(agora = new Date()) {
  return diaBrasilia(agora);
}

// "AAAA-MM-DDTHH:MM" no relógio de Belém (o formato do campo de data e hora da tela).
function minutoBrasilia(instante) {
  const s = relogio(instante);
  return s && s.slice(0, 16);
}

// O contrário: a data e a hora de Belém que a tela manda ("2026-10-04T21:00") viram o instante (Date). Fora do formato, ou dia e hora que não
// existem (30/02, 24h, 60 minutos): null.
function instanteDeBrasilia(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(texto)) return null;
  const instante = new Date(Date.parse(`${texto}:00Z`) + DESLOCAMENTO_BRASILIA_MS);
  return minutoBrasilia(instante) === texto ? instante : null;
}

// O relógio de Belém de uma coluna (ou expressão) gravada em UTC, dentro da consulta: para tirar o ano, o dia ou comparar.
const relogioBrasiliaSql = (coluna) => `DATEADD(HOUR, -${HORAS}, ${coluna})`;

// O mesmo "hoje" dentro da consulta (o relógio do banco também é UTC): a hora UTC menos 3 horas, cortada no dia.
const HOJE_BRASILIA_SQL = `CAST(${relogioBrasiliaSql("SYSUTCDATETIME()")} AS DATE)`;

// O dia de Belém de uma coluna gravada em UTC, dentro da consulta, como texto "AAAA-MM-DD".
const diaBrasiliaSql = (coluna) => `CONVERT(varchar(10), ${relogioBrasiliaSql(coluna)}, 120)`;

// O fim do acesso (Lideranca.AtivoAte) vale até o dia, inclusive, no dia de Belém, o mesmo do login (shared/sessaoLideranca.js).
// Toda consulta que pergunta "o acesso ainda vale?" usa esta condição; nenhuma calcula o dia por conta própria (issue #157). `hoje`: como em cadeiraComecou.
function acessoVigente(apelido, hoje = HOJE_BRASILIA_SQL) {
  const coluna = apelido ? `${apelido}.AtivoAte` : "AtivoAte";
  return `(${coluna} IS NULL OR ${coluna} >= ${hoje})`;
}

// A cadeira num órgão (Assentos) e a vaga numa comissão (ComissaoMembros) contam a partir do dia do início, inclusive, no dia de Belém (#295). `hoje`: a
// expressão do dia na consulta, para quem já o recebe por parâmetro. As conferências de antes de pôr alguém (o cargo ocupado, o acúmulo, o parentesco) não
// usam esta condição: quem já foi escolhido para começar depois também impede.
const cadeiraComecou = (apelido, hoje = HOJE_BRASILIA_SQL) => `(${apelido}.DataInicio IS NULL OR ${apelido}.DataInicio <= ${hoje})`;

module.exports = { hojeBrasilia, diaBrasilia, minutoBrasilia, instanteDeBrasilia, HOJE_BRASILIA_SQL, diaBrasiliaSql, relogioBrasiliaSql, acessoVigente, cadeiraComecou };
