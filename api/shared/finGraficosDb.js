// shared/finGraficosDb.js (FASE 10, Financeiro, parte 12, issue #128, 08/12/2026) — as CONSULTAS de "Monte o seu gráfico" (a regra em
// shared/finGraficos.js; a rota FinGraficos, financeiro/graficos).
// - dados: os valores de cada congregação do escopo, mês a mês, nos 13 meses até o mês pedido: dos repasses aceitos (o mês do relatório) e, na
//   Igreja toda, do rateio sem estorno (os 3 centros da Geral). Só as linhas com algum valor.
// - guardados, guardar, apagar: os gráficos que a própria pessoa guardou (migração 214), no nível da tela.
// Valores em centavos; meses "AAAA-MM-01".
const { sql } = require("./db");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const L = require("./finLancamentos");
const lancamentos = require("./finLancamentosDb");
const regra = require("./finGraficos");

const c = (v) => L.centavosDoBanco(v) || 0;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/** os valores do escopo (`visao`: a visão da permissão; na Igreja toda, TODAS) nos 13 meses até `ate` */
async function dados(pool, { visao, nivel, ate }) {
  const meses = regra.janela(ate);
  const congregacoes = await lancamentos.congregacoesDoEscopo(pool, visao);
  if (!congregacoes.length) return { meses, congregacoes, linhas: [] };
  const ids = new Set(congregacoes.map((x) => x.id));
  const linhas = new Map();
  const linha = (cid, mes) => {
    const k = `${cid}|${mes}`;
    if (!linhas.has(k)) linhas.set(k, { congregacaoId: cid, mes, ...regra.valoresDoMes({}) });
    return linhas.get(k);
  };

  const p1 = pool.request().input("de", sql.Date, meses[0]).input("ate", sql.Date, ate);
  const cond = await condicaoSqlEscopoCongregacao(pool, visao, p1, "r.CongregacaoId");
  if (cond === "") return { meses, congregacoes: [], linhas: [] };
  const rep = (await p1.query(`
    SELECT r.CongregacaoId, r.Mes, SUM(r.Dizimos) AS Dizimos, SUM(r.OfertaCulto) AS OfertaCulto, SUM(r.OfertaVoluntaria) AS OfertaVoluntaria, SUM(r.Pix) AS Pix,
           SUM(ISNULL(r.Entregue, 0)) AS Entregue, SUM(CASE WHEN r.Ultimo = 1 THEN ISNULL(r.Despesas, 0) ELSE 0 END) AS Despesas
      FROM FinRepasses r
     WHERE r.Situacao = N'ACEITO' AND r.Mes BETWEEN @de AND @ate ${cond ? "AND " + cond : ""}
     GROUP BY r.CongregacaoId, r.Mes`)).recordset;
  // #159 (o I2 do portão): o mês refeito no novo fechamento de um mês reaberto conta pelo relatório refeito (o último acerto do mês); o que chegou
  // (o Pix e a espécie entregue) fica como foi; as despesas são as do relatório refeito (#217)
  const refeitos = (await pool.request().input("de", sql.Date, meses[0]).input("ate", sql.Date, ate).query(`
    SELECT x.CongregacaoId, x.Mes, x.Dizimos, x.OfertaCulto, x.OfertaVoluntaria, mr.Despesas
      FROM (SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.CongregacaoId, a.Mes ORDER BY a.AcertoId DESC) AS N FROM FinMesesAcertos a
             WHERE a.Mes BETWEEN @de AND @ate) x
      JOIN FinMesesRelatorios mr ON mr.FechamentoId = x.FechamentoId AND mr.CongregacaoId = x.CongregacaoId AND mr.Mes = x.Mes
     WHERE x.N = 1`)).recordset;
  const refeitoDe = new Map(refeitos.map((x) => [`${Number(x.CongregacaoId)}|${iso(x.Mes)}`, x]));
  for (const x of rep) {
    const cid = Number(x.CongregacaoId);
    if (!ids.has(cid)) continue;
    const f = refeitoDe.get(`${cid}|${iso(x.Mes)}`) || x;
    Object.assign(linha(cid, iso(x.Mes)), regra.valoresDoMes({ dizimos: c(f.Dizimos), ofertaCulto: c(f.OfertaCulto), ofertaVoluntaria: c(f.OfertaVoluntaria), pix: c(x.Pix),
      entregue: c(x.Entregue), despesas: c(f.Despesas) }));
  }

  if (nivel === "geral") {
    // #159: o acerto da reabertura (os movimentos ACERTO dos 3 centros, ligados à linha do acerto) conta no mês do relatório refeito
    const rat = (await pool.request().input("de", sql.Date, meses[0]).input("ate", sql.Date, ate).query(`
      SELECT y.CongregacaoId, y.Mes, SUM(y.Presidente) AS Presidente, SUM(y.Tesouro) AS Tesouro, SUM(y.Convencao) AS Convencao
        FROM (SELECT x.CongregacaoId, x.Mes, x.Presidente, x.Tesouro, x.Fundo + x.DizimoPastor AS Convencao
                FROM FinRateioRepasses x
               WHERE x.EstornadoEm IS NULL AND x.Mes BETWEEN @de AND @ate
              UNION ALL
              SELECT a.CongregacaoId, a.Mes,
                     CASE WHEN cc.Codigo = N'GERAL_PRESIDENTE' THEN m.Valor ELSE 0 END,
                     CASE WHEN cc.Codigo = N'GERAL_TESOURO' THEN m.Valor ELSE 0 END,
                     CASE WHEN cc.Codigo = N'GERAL_CONVENCAO' THEN m.Valor ELSE 0 END
                FROM FinMovimentosCentro m
                JOIN FinMesesAcertos a ON a.AcertoId = m.AcertoId
                JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
               WHERE m.Tipo = N'ACERTO' AND a.Mes BETWEEN @de AND @ate) y
       GROUP BY y.CongregacaoId, y.Mes`)).recordset;
    for (const x of rat) {
      const cid = Number(x.CongregacaoId);
      if (!ids.has(cid)) continue;
      Object.assign(linha(cid, iso(x.Mes)), { presidente: c(x.Presidente), tesouro: c(x.Tesouro), convencao: c(x.Convencao) });
    }
    for (const l of linhas.values()) for (const k of ["presidente", "tesouro", "convencao"]) if (l[k] === undefined) l[k] = 0;
  }
  const ordem = [...linhas.values()].sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : a.congregacaoId - b.congregacaoId));
  return { meses, congregacoes, linhas: ordem };
}

/** os gráficos que a pessoa guardou neste nível, do mais velho ao mais novo (o guardado que não se lê mais some) */
async function guardados(pool, membroId, nivel) {
  if (!membroId) return [];
  const r = (await pool.request().input("m", sql.Int, membroId).input("nv", sql.NVarChar(6), nivel).query(`
    SELECT GraficoId, Nome, Config FROM FinGraficosGuardados WHERE MembroId = @m AND Nivel = @nv ORDER BY CriadoEm, GraficoId`)).recordset;
  return r.map((x) => ({ id: Number(x.GraficoId), nome: x.Nome, montagem: regra.doGuardado(x.Config, nivel) })).filter((x) => x.montagem);
}

/** guardar: { nome, montagem } → o gráfico novo e a lista; até 8 por pessoa, sem repetir o nome (a conta e a gravação no mesmo lote, com a trava) */
async function guardar(pool, { membroId, nivel, dados: corpo }) {
  if (!membroId) return { sucesso: false, mensagem: "Só quem tem cadastro de membro guarda gráficos." };
  const nome = regra.lerNome(corpo && corpo.nome);
  if (!nome) return { sucesso: false, mensagem: `Dê um nome ao gráfico (até ${regra.MAX_NOME} letras).` };
  const m = regra.lerMontagem(corpo && corpo.montagem, nivel);
  if (!m.ok) return { sucesso: false, mensagem: m.mensagem };
  const r = (await pool.request().input("m", sql.Int, membroId).input("nv", sql.NVarChar(6), nivel).input("nome", sql.NVarChar(regra.MAX_NOME), nome)
    .input("cfg", sql.NVarChar(regra.MAX_CONFIG), regra.paraGuardar(m.montagem)).input("max", sql.Int, regra.MAX_GUARDADOS).query(`
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @quantos INT = (SELECT COUNT(*) FROM dbo.FinGraficosGuardados WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m AND Nivel = @nv);
    IF @quantos >= @max
    BEGIN
        COMMIT TRANSACTION;
        SELECT N'CHEIO' AS Situacao, CAST(NULL AS INT) AS GraficoId;
    END
    ELSE IF EXISTS (SELECT 1 FROM dbo.FinGraficosGuardados WHERE MembroId = @m AND Nivel = @nv AND Nome = @nome)
    BEGIN
        COMMIT TRANSACTION;
        SELECT N'REPETIDO' AS Situacao, CAST(NULL AS INT) AS GraficoId;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.FinGraficosGuardados (MembroId, Nivel, Nome, Config) VALUES (@m, @nv, @nome, @cfg);
        DECLARE @id INT = CAST(SCOPE_IDENTITY() AS INT);
        COMMIT TRANSACTION;
        SELECT N'OK' AS Situacao, @id AS GraficoId;
    END`)).recordset[0];
  if (r.Situacao === "CHEIO") return { sucesso: false, mensagem: `Você já tem ${regra.MAX_GUARDADOS} gráficos guardados: apague um antes de guardar outro.` };
  if (r.Situacao === "REPETIDO") return { sucesso: false, mensagem: `Você já tem um gráfico chamado "${nome}". Dê outro nome.` };
  return { sucesso: true, guardado: { id: Number(r.GraficoId), nome, montagem: m.montagem }, guardados: await guardados(pool, membroId, nivel),
    mensagem: `"${nome}" está em Meus gráficos.` };
}

/** apagar um gráfico da própria pessoa (o de outra pessoa ou o que não existe: o mesmo "não encontrado") */
async function apagar(pool, { membroId, nivel, id }) {
  if (!membroId || !id) return { naoExiste: true };
  const r = await pool.request().input("id", sql.Int, id).input("m", sql.Int, membroId).input("nv", sql.NVarChar(6), nivel)
    .query(`DELETE FROM FinGraficosGuardados WHERE GraficoId = @id AND MembroId = @m AND Nivel = @nv`);
  if (!r.rowsAffected[0]) return { naoExiste: true };
  return { sucesso: true, guardados: await guardados(pool, membroId, nivel), mensagem: "O gráfico saiu de Meus gráficos." };
}

module.exports = { dados, guardados, guardar, apagar };
