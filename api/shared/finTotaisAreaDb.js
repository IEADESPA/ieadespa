// shared/finTotaisAreaDb.js (#330, 30/12/2026) — as SOMAS da tela "Totais da área" (a rota FinTotaisArea). O banco soma e só as somas saem daqui: nenhum nome, nenhum
// recibo, nenhuma despesa, nem quantas pessoas deram, nem a divisão entre dízimo e oferta.
// - Entrou: os dízimos e as ofertas lançados que somam no mês (a mesma conta do total da planilha da congregação).
// - Saiu: as despesas da congregação já pagas, no mês do relatório delas. O repasse não é saída: a parte da Geral não é gasto da congregação.
// - Para o pastor de área, cada mês conta para a área em que a congregação estava nele (VinculoCongregacaoArea; quando ela muda no meio do mês, a do fim do mês).
//   A que fechou, a que reabriu noutra área (#277) e a que mudou de área deixam os meses de antes na área de antes: o total de um mês passado não cai, e o
//   pastor novo não vê o dinheiro de quando ela não era dele. No mês em que não funcionava, ela só aparece se ainda teve movimento.
// Valores em centavos; meses "AAAA-MM-01".
const { sql } = require("./db");
const auth = require("./auth");
const L = require("./finLancamentos");
const { congregacoesDoEscopo } = require("./finLancamentosDb");
const { ordemPorNumero, numeroDe, porNumero } = require("./ordemCongregacoes");

// Os mandatos de área que dão os totais nesta sessão: Map(mandatoId -> areaId).
async function mandatosDeArea(pool, visao) {
  const ids = auth.concessoesDaVisao(visao).map((c) => Number(c.mandatoId)).filter(Boolean);
  if (!ids.length) return new Map();
  const r = await pool.request().input("mandatos", sql.NVarChar(sql.MAX), JSON.stringify(ids)).query(`
    SELECT MandatoId, EscopoId FROM EstruturaMandatos WHERE EscopoTipo = N'AREA' AND MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@mandatos))`);
  return new Map(r.recordset.map((m) => [Number(m.MandatoId), Number(m.EscopoId)]));
}

// As congregações que estão ou já estiveram nessas áreas; `daArea`: a área dela neste mês é uma delas. O período do mês é o último que começou até o fim do mês;
// antes do primeiro período, o primeiro; sem nenhum, a área da ficha. Funcionava: o período ainda valia depois do dia 1º.
async function daAreaNoMes(pool, areas, mes) {
  if (!areas.length) return [];
  return (await pool.request().input("areas", sql.NVarChar(sql.MAX), JSON.stringify(areas)).input("mes", sql.Date, mes).input("seg", sql.Date, L.mesSeguinte(mes)).query(`
    DECLARE @a TABLE (Id INT PRIMARY KEY);
    INSERT INTO @a SELECT DISTINCT CAST(value AS INT) FROM OPENJSON(@areas);
    SELECT c.CongregacaoId, c.Nome, c.Numero, a.Nome AS Area, CASE WHEN a.AreaId IN (SELECT Id FROM @a) THEN 1 ELSE 0 END AS DaArea,
      CASE WHEN v.DataInicio >= @seg THEN 0
           WHEN v.DataFim IS NOT NULL THEN CASE WHEN v.DataFim > @mes THEN 1 ELSE 0 END
           WHEN c.Ativa = 1 OR c.FechadaEm > @mes THEN 1 ELSE 0 END AS Funcionava
    FROM Congregacoes c
    OUTER APPLY (SELECT TOP 1 x.AreaId, x.DataInicio, x.DataFim FROM VinculoCongregacaoArea x WHERE x.CongregacaoId = c.CongregacaoId
      ORDER BY CASE WHEN x.DataInicio < @seg THEN x.DataInicio END DESC, x.DataInicio, x.VinculoId DESC) v
    JOIN Areas a ON a.AreaId = COALESCE(v.AreaId, c.AreaId)
    WHERE c.AreaId IN (SELECT Id FROM @a) OR EXISTS (SELECT 1 FROM VinculoCongregacaoArea x WHERE x.CongregacaoId = c.CongregacaoId AND x.AreaId IN (SELECT Id FROM @a))
    ORDER BY ${ordemPorNumero("c")}`)).recordset
    .map((c) => ({ id: Number(c.CongregacaoId), nome: c.Nome, numero: numeroDe({ numero: c.Numero, nome: c.Nome }), area: c.Area, daArea: !!c.DaArea, soComMovimento: !c.Funcionava }));
}

/** { area, desde, congregacoes: [{ nome, numero, entrou, saiu }], total: { entrou, saiu } }; area: null quando há mais de uma; desde: o 1º mês com movimento */
async function totais(pool, { visao, mes }) {
  // o cargo de área vê pela história da área; qualquer outro cargo que dê os totais, as congregações abertas do alcance dele
  const mandatos = await mandatosDeArea(pool, visao);
  const outros = auth.restringirVisao(visao, (c) => !mandatos.has(Number(c.mandatoId)));
  const historia = await daAreaNoMes(pool, [...new Set(mandatos.values())], mes);
  const todas = historia.filter((c) => c.daArea);
  for (const c of outros ? await congregacoesDoEscopo(pool, outros) : []) {
    const ja = todas.find((x) => x.id === c.id);
    if (ja) ja.soComMovimento = false; else todas.push(c);
  }
  todas.sort(porNumero);
  // o primeiro mês da lista de meses conta também as que já foram da área: o pastor volta até os meses em que ela era dele
  const ids = [...new Set([...todas, ...historia].map((c) => c.id))];
  if (!ids.length) return { area: null, desde: mes, congregacoes: [], total: { entrou: 0, saiu: 0 } };
  const [entradas, saidas, [inicio]] = (await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("mes", sql.Date, mes).query(`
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
