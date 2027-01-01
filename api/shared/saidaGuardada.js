// shared/saidaGuardada.js (FASE 10, Membros, missão B, #78, r29-guardado) — o que fica guardado de quem saiu do rol e quando cada leva do apagamento acontece
// (shared/apagamentoSaida.js): a ficha de uma pessoa e a lista do escopo. Só leitura: o apagamento é sozinho. Só entra quem tem a saída aberta (a carta nova ou o abandono aprovado e
// avisado à pessoa) e, depois de 1 ano, quem só tem o nome e a matrícula, que só a Geral alcança (a congregação também saiu da ficha). Os recibos da tesouraria aparecem só pelos anos,
// nunca pelos valores (decisão dele: só a tesouraria vê).
const { sql } = require("./db");
const { condicaoSqlEscopoPessoa } = require("./escopoRotas");
const { diaBrasiliaSql } = require("./dataBrasilia");
const { cartaVencida, prazosDoApagamento } = require("./saidaMembro");
const { ANOS_DOS_RECIBOS, nomeSaiDoReciboEm } = require("./apagamentoSaida");

const POR_PAGINA = 50, PAGINAS = 10000;
const DIA = (coluna) => `CONVERT(char(10), ${coluna}, 23)`;
// Dia: de quando se conta (a saída com carta; no abandono, a ciência da pessoa); SaiuEm: o dia em que saiu do rol
const ABERTAS = `(
    SELECT s.MembroId, s.SaidaId, s.DiaSaida AS Dia, s.DiaSaida AS SaiuEm, s.EtapaApagamento AS Etapa, s.Etapa1Em, s.Etapa2Em, N'CARTA' AS Como, 0 AS EsperaRecurso, CASE WHEN s.Conteudo IS NULL THEN 0 ELSE 1 END AS TemCarta
      FROM SaidasDoRol s WHERE s.VoltouEm IS NULL
    UNION ALL
    SELECT a.MembroId, NULL, a.CienciaEm, a.DataHomologacao, a.EtapaApagamento, a.Etapa1Em, a.Etapa2Em, N'ABANDONO',
           CASE WHEN a.RecursoInterposto = 1 AND ISNULL(a.ResultadoRecurso, N'') <> N'MANTIDO' THEN 1 ELSE 0 END, 0
      FROM ProcedimentosAbandono a WHERE a.Status = N'HOMOLOGADO' AND a.VoltouEm IS NULL AND a.DataHomologacao IS NOT NULL AND a.CienciaEm IS NOT NULL) x
  JOIN MembroReferencia m ON m.MembroId = x.MembroId AND m.Status = N'DESLIGADO'
  LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
  LEFT JOIN Areas ar ON ar.AreaId = c.AreaId
  LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId`;
const COLUNAS = `x.MembroId, m.Nome, m.Sexo, c.Nome AS Congregacao, ar.Nome AS Area, x.SaidaId, ${DIA("x.Dia")} AS Dia, ${DIA("x.SaiuEm")} AS SaiuEm, x.Etapa, ${diaBrasiliaSql("x.Etapa1Em")} AS Etapa1Em,
         ${diaBrasiliaSql("x.Etapa2Em")} AS Etapa2Em, x.Como, x.EsperaRecurso AS EsperaRecurso, x.TemCarta`;

/** as duas levas: o dia em que cada uma foi feita, ou o dia em que vence */
function levasDe(l) {
  const prazo = prazosDoApagamento(l.Dia), etapa = Number(l.Etapa);
  return { leva1: etapa >= 1 ? { feita: true, dia: l.Etapa1Em } : { feita: false, dia: prazo.trintaDias }, leva2: etapa >= 2 ? { feita: true, dia: l.Etapa2Em } : { feita: false, dia: prazo.umAno } };
}

/** a ficha de quem saiu (a pessoa já conferida no escopo de quem olha), ou null: não saiu, voltou ou é de antes da saída nova */
async function lerGuardado(pool, { membroId, hoje }) {
  const RECIBOS = `(SELECT MIN(y.Ano) AS AnoDe, MAX(y.Ano) AS AnoAte FROM (${ANOS_DOS_RECIBOS("@m")}) y) d`;
  const r = await pool.request().input("m", sql.Int, membroId).query(`
    IF EXISTS (SELECT 1 FROM ApagamentoDoRol WHERE MembroId = @m AND ApagadoEm IS NOT NULL)
      SELECT 1 AS Apagada, m.MembroId, m.Nome, d.AnoDe, d.AnoAte FROM MembroReferencia m OUTER APPLY ${RECIBOS} WHERE m.MembroId = @m AND m.Status IN (N'DESLIGADO', N'FALECIDO')
    ELSE
      SELECT TOP 1 0 AS Apagada, ${COLUNAS}, (SELECT COUNT(*) FROM SaidasDoRol f WHERE f.JuntoComSaidaId = x.SaidaId) AS Filhos, d.AnoDe, d.AnoAte
        FROM ${ABERTAS} OUTER APPLY ${RECIBOS}
       WHERE x.MembroId = @m ORDER BY x.Dia DESC`);
  const l = (r.recordset || [])[0];
  if (!l) return null;
  const tesouraria = (fichaSaiEm) => (l.AnoDe ? { de: Number(l.AnoDe), ate: Number(l.AnoAte), nomeSaiEm: nomeSaiDoReciboEm(l.AnoAte, fichaSaiEm) } : null);
  if (Number(l.Apagada) === 1) return { etapa: 2, pessoa: { membroId: l.MembroId, nome: l.Nome }, tesouraria: tesouraria(null) };
  return {
    pessoa: { membroId: l.MembroId, nome: l.Nome, sexo: l.Sexo ? String(l.Sexo).trim() : null }, congregacao: l.Congregacao || null, area: l.Area || null,
    saiuEm: l.SaiuEm, como: l.Como, filhos: Number(l.Filhos) || 0, etapa: Number(l.Etapa), esperaRecurso: Number(l.EsperaRecurso) === 1, ...levasDe(l),
    cartaId: Number(l.TemCarta) === 1 && !cartaVencida(l.Dia, hoje) ? l.SaidaId : null, tesouraria: tesouraria(prazosDoApagamento(l.Dia).umAno)
  };
}

const paginaValida = (texto) => { const n = /^\d{1,6}$/.test(String(texto || "")) ? Number(texto) : 1; return n >= 1 && n <= PAGINAS ? n : 1; };
/** quem saiu, do escopo de quem olha, da saída mais nova para a mais antiga: { itens, total, pagina, porPagina } */
async function lerGuardados(pool, visao, { pagina }) {
  const p = paginaValida(pagina);
  const pedido = pool.request().input("pula", sql.Int, (p - 1) * POR_PAGINA);
  const escopo = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "e.Nome");
  const linhas = escopo === "" ? [] : (await pedido.query(`
    SELECT ${COLUNAS}, COUNT(*) OVER () AS Total FROM ${ABERTAS}${escopo ? `\n     WHERE ${escopo}` : ""}
     ORDER BY x.SaiuEm DESC, m.Nome, x.MembroId OFFSET @pula ROWS FETCH NEXT ${POR_PAGINA} ROWS ONLY`)).recordset || [];
  return {
    itens: linhas.map((l) => ({ membroId: l.MembroId, nome: l.Nome, congregacao: l.Congregacao || null, area: l.Area || null, saiuEm: l.SaiuEm, esperaRecurso: Number(l.EsperaRecurso) === 1, ...levasDe(l) })),
    total: linhas.length ? Number(linhas[0].Total) : 0, pagina: p, porPagina: POR_PAGINA
  };
}

module.exports = { lerGuardado, lerGuardados };
