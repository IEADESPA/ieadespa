// permissaoJuntar.js — a conferência da permissão do banco que o JUNTAR FICHAS pede (#110, antes da importação dos membros).
//
// Juntar desliga por um instante a proteção do histórico das tabelas com gatilho (DISABLE TRIGGER, api/shared/juntarFichasDb.js) e o desfazer devolve as
// linhas arquivadas com o número de antes (SET IDENTITY_INSERT). O banco pede, para os dois, o ALTER na tabela (ou ser o dono dela). No LocalDB o usuário
// do teste é dono de tudo, e nenhum teste acusa a falta; no Azure ninguém tinha provado. Esta leitura prova sem mudar nada: pergunta ao banco a permissão
// EFETIVA de quem está conectado (HAS_PERMS_BY_NAME), no esquema e em cada tabela (afasta uma negação posta numa tabela só).
//
// Quem usa: api/scripts/conferir-permissao-juntar.js (a tarefa manual do GitHub, .github/workflows/sistema-permissao-juntar.yml) e o roteiro
// tools/e2e-localdb/e2e-110-permissao-juntar.js. O registro das Actions de um repositório público é público: a consulta não pede o nome do usuário, do
// banco nem do servidor, e o relatório imprime só números e o veredito.
"use strict";

const CONSULTA = `SELECT
  HAS_PERMS_BY_NAME(N'dbo', N'SCHEMA', N'ALTER') AS alterNoEsquema,
  (SELECT COUNT(*) FROM sys.tables t WHERE t.schema_id = SCHEMA_ID(N'dbo') AND t.is_ms_shipped = 0) AS tabelas,
  (SELECT COUNT(*) FROM sys.tables t WHERE t.schema_id = SCHEMA_ID(N'dbo') AND t.is_ms_shipped = 0
     AND HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(t.schema_id)) + N'.' + QUOTENAME(t.name), N'OBJECT', N'ALTER') = 0) AS tabelasSemAlter,
  (SELECT COUNT(DISTINCT tr.parent_id) FROM sys.triggers tr JOIN sys.tables t ON t.object_id = tr.parent_id
     WHERE t.schema_id = SCHEMA_ID(N'dbo') AND t.is_ms_shipped = 0) AS tabelasComGatilho,
  (SELECT COUNT(*) FROM sys.tables t WHERE t.schema_id = SCHEMA_ID(N'dbo') AND t.is_ms_shipped = 0
     AND OBJECTPROPERTY(t.object_id, N'TableHasIdentity') = 1) AS tabelasComNumeroAutomatico`;

const inteiro = (v) => (typeof v === "number" && Number.isInteger(v) ? v : null);

/** O veredito da linha que a CONSULTA devolve. Só diz "ok" com os três números certos: o ALTER no esquema, nenhuma tabela sem ALTER e alguma tabela vista. */
function veredito(linha) {
  const l = linha || {};
  const alter = inteiro(l.alterNoEsquema), semAlter = inteiro(l.tabelasSemAlter), tabelas = inteiro(l.tabelas);
  if (alter === null || semAlter === null || tabelas === null || tabelas <= 0) return { ok: false, codigo: "SEM_RESPOSTA" };
  if (alter !== 1) return { ok: false, codigo: "FALTA_ALTER_NO_ESQUEMA" };
  if (semAlter !== 0) return { ok: false, codigo: "FALTA_ALTER_EM_TABELA" };
  return { ok: true, codigo: "PERMISSAO_OK" };
}

const AMBIENTES = new Set(["homologacao", "producao", "localdb"]);
const numero = (v) => (inteiro(v) === null ? "?" : String(v));

/** As linhas que se imprimem: o ambiente (só se for um dos conhecidos), os números e, por último, o veredito. Nenhum outro campo da linha sai. */
function linhasDoRelatorio(linha, ambiente) {
  const l = linha || {};
  const v = veredito(l);
  return [
    `ambiente: ${AMBIENTES.has(ambiente) ? ambiente : "?"}`,
    `alter_no_esquema: ${numero(l.alterNoEsquema)}`,
    `tabelas: ${numero(l.tabelas)}`,
    `tabelas_sem_alter: ${numero(l.tabelasSemAlter)}`,
    `tabelas_com_gatilho: ${numero(l.tabelasComGatilho)}`,
    `tabelas_com_numero_automatico: ${numero(l.tabelasComNumeroAutomatico)}`,
    v.ok ? "PERMISSAO OK" : `FALTA O ALTER (${v.codigo})`
  ];
}

/** O motivo de uma falha de conexão ou de consulta, só com o código: a mensagem do driver traz o nome do servidor, o IP do runner e o do usuário. */
function motivoDaFalha(e) {
  const codigo = e && typeof e.code === "string" && /^[A-Z_]{3,20}$/.test(e.code) ? e.code : null;
  // o mssql embrulha o erro do tedious: o número do SQL pode vir no próprio erro ou no originalError
  const numeroSql = e && Number.isInteger(e.number) ? e.number : e && e.originalError && Number.isInteger(e.originalError.number) ? e.originalError.number : null;
  const partes = [codigo, numeroSql].filter((x) => x !== null);
  if (!partes.length) return "sem código";
  const dica = numeroSql === 40615 ? " (o firewall do banco recusou o IP do runner: dispare de novo)"
    : numeroSql === 40613 ? " (o banco estava pausado e não acordou a tempo: dispare de novo)" : "";
  return partes.join(" ") + dica;
}

/** Lê a linha da CONSULTA com o pool (ou a transação) de quem está conectado. Só lê. */
async function ler(conexao) {
  const r = await conexao.request().query(CONSULTA);
  return (r.recordset && r.recordset[0]) || null;
}

module.exports = { CONSULTA, ler, veredito, linhasDoRelatorio, motivoDaFalha };
