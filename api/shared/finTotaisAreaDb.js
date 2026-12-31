// shared/finTotaisAreaDb.js (#330, 30/12/2026) — as SOMAS da tela "Totais da área" (a rota FinTotaisArea). O banco soma e só as somas saem daqui: nenhum nome, nenhum
// recibo, nenhuma despesa, nem quantas pessoas deram, nem a divisão entre dízimo e oferta.
// - Entrou: os dízimos e as ofertas lançados que somam no mês (a mesma conta do total da planilha da congregação).
// - Saiu: as despesas da congregação já pagas, no mês do relatório delas. O repasse não é saída: a parte da Geral não é gasto da congregação.
// - A congregação que fechou continua nos meses em que funcionava (e no mês em que ainda teve movimento): o total da área de um mês passado não cai.
// Valores em centavos; meses "AAAA-MM-01".
const { sql } = require("./db");
const auth = require("./auth");
const L = require("./finLancamentos");
const { congregacoesDoEscopo } = require("./finLancamentosDb");
const { ordemPorNumero, numeroDe, porNumero } = require("./ordemCongregacoes");

// As fechadas da área do cargo que dá os totais. O alcance da sessão só tem as abertas: a área vem do mandato, e a da congregação é a última em que ela esteve.
async function fechadasDaArea(pool, visao, mes) {
  const mandatos = auth.concessoesDaVisao(visao).map((c) => Number(c.mandatoId)).filter(Boolean);
  if (!mandatos.length) return [];
  return (await pool.request().input("mandatos", sql.NVarChar(sql.MAX), JSON.stringify(mandatos)).input("mes", sql.Date, mes).query(`
    SELECT c.CongregacaoId, c.Nome, c.Numero, a.Nome AS Area, CASE WHEN c.FechadaEm > @mes THEN 1 ELSE 0 END AS Funcionava
    FROM Congregacoes c
    OUTER APPLY (SELECT TOP 1 v.AreaId FROM VinculoCongregacaoArea v WHERE v.CongregacaoId = c.CongregacaoId ORDER BY v.DataInicio DESC, v.VinculoId DESC) v
    JOIN Areas a ON a.AreaId = COALESCE(v.AreaId, c.AreaId)
    WHERE c.Ativa = 0 AND a.AreaId IN (SELECT m.EscopoId FROM EstruturaMandatos m WHERE m.EscopoTipo = N'AREA' AND m.MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@mandatos)))
    ORDER BY ${ordemPorNumero("c")}`)).recordset
    .map((c) => ({ id: Number(c.CongregacaoId), nome: c.Nome, numero: numeroDe({ numero: c.Numero, nome: c.Nome }), area: c.Area, soComMovimento: !c.Funcionava }));
}

/** { area, desde, congregacoes: [{ nome, numero, entrou, saiu }], total: { entrou, saiu } }; area: null quando há mais de uma; desde: o 1º mês com movimento */
async function totais(pool, { visao, mes }) {
  const todas = [...await congregacoesDoEscopo(pool, visao), ...await fechadasDaArea(pool, visao, mes)].sort(porNumero);
  if (!todas.length) return { area: null, desde: mes, congregacoes: [], total: { entrou: 0, saiu: 0 } };
  const [entradas, saidas, [inicio]] = (await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(todas.map((c) => c.id))).input("mes", sql.Date, mes).query(`
    DECLARE @c TABLE (Id INT PRIMARY KEY);
    INSERT INTO @c SELECT CAST(value AS INT) FROM OPENJSON(@ids);
    SELECT CongregacaoId, SUM(Valor + ISNULL(Voluntaria, 0)) AS Valor FROM FinLancamentos WHERE MesSoma = @mes AND CongregacaoId IN (SELECT Id FROM @c) GROUP BY CongregacaoId;
    SELECT CongregacaoId, SUM(Valor) AS Valor FROM FinDespesas WHERE Mes = @mes AND Situacao = N'PAGA' AND CongregacaoId IN (SELECT Id FROM @c) GROUP BY CongregacaoId;
    SELECT MIN(x.Mes) AS Desde FROM (SELECT MIN(MesSoma) AS Mes FROM FinLancamentos WHERE CongregacaoId IN (SELECT Id FROM @c)
      UNION ALL SELECT MIN(Mes) FROM FinDespesas WHERE Situacao = N'PAGA' AND CongregacaoId IN (SELECT Id FROM @c)) x;`)).recordsets;
  const porId = (linhas) => new Map(linhas.map((x) => [Number(x.CongregacaoId), L.centavosDoBanco(x.Valor) || 0]));
  const entrou = porId(entradas), saiu = porId(saidas);
  const congregacoes = todas.filter((c) => !c.soComMovimento || entrou.has(c.id) || saiu.has(c.id));
  const lista = congregacoes.map((c) => ({ nome: c.nome, numero: c.numero, entrou: entrou.get(c.id) || 0, saiu: saiu.get(c.id) || 0 }));
  const areas = new Set(congregacoes.map((c) => c.area));
  const soma = (campo) => lista.reduce((a, c) => a + c[campo], 0);
  const primeiro = inicio.Desde ? new Date(inicio.Desde).toISOString().slice(0, 10) : mes;
  const desde = primeiro < L.DIA_DA_ABERTURA ? L.DIA_DA_ABERTURA : primeiro;
  return { area: areas.size === 1 ? congregacoes[0].area : null, desde: desde < mes ? desde : mes, congregacoes: lista, total: { entrou: soma("entrou"), saiu: soma("saiu") } };
}

module.exports = { totais };
