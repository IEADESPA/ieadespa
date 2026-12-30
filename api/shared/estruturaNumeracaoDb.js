// shared/estruturaNumeracaoDb.js — a numeração das congregações no banco: quando uma é EXCLUÍDA, as que vêm depois descem um número, sem buraco e na hora
// (resposta do responsável de 30/12/2026, #333). FECHAR não mexe na numeração. A regra pura é R.renumeracao (shared/estruturaIgrejas.js); quem usa é a
// exclusão (shared/estruturaExclusaoDb.js).
// O número muda em todo lugar onde está escrito, junto: a coluna Numero (com o período do histórico), o começo do Nome ("13 - Peniel"), o nome do centro de
// custo e o do órgão da congregação, que são cópias do nome. O que já foi emitido (termos, avisos, trilha) fica com o nome da época.
const auth = require("./auth");
const { sql } = require("./db");
const R = require("./estruturaIgrejas");

// Num impasse com outro cadastro, quem perde é sempre a mudança da numeração (que responde "tente de novo"), nunca quem está gravando uma pessoa. O SET num
// lote com parâmetros vale só naquele lote: vai em cada comando que pode esperar
const CEDE = "SET DEADLOCK_PRIORITY LOW;\n";

// Quem GUARDA o número: a aberta e a fechada (decisão dele de 30/12/2026: fechar não mexe na numeração; a fechada continua com o número dela, e ninguém mais o
// usa). A excluída não guarda. A que fechou antes desta regra e já fez as outras descerem (RenumeradaEm) também não: outra já está com o número dela
const GUARDA_NUMERO = `(c.Ativa = 1 OR (c.ExcluidaEm IS NULL AND NOT EXISTS (SELECT 1 FROM EstruturaMudancas mu
      WHERE mu.CongregacaoId = c.CongregacaoId AND mu.Tipo = N'FECHAR' AND mu.RenumeradaEm IS NOT NULL)))`;

// `lista`: [{ id, nome, nomeNovo, numero, numeroNovo, periodo? }]; `ate`: o último dia do número antigo (o novo vale desde o dia seguinte)
async function gravarNumeros(rq, lista, ate) {
  if (!lista.length) return;
  const j = lista.map((x) => ({ id: x.id, antes: x.nome, nome: x.nomeNovo, para: x.numeroNovo, p: x.numeroNovo !== null && (x.periodo ?? x.numeroNovo !== x.numero) ? 1 : 0 }));
  await rq().input("j", sql.NVarChar(sql.MAX), JSON.stringify(j)).input("d", sql.Date, ate).query(`${CEDE}
    DECLARE @mov TABLE (CongregacaoId INT PRIMARY KEY, Antes NVARCHAR(150) NOT NULL, Nome NVARCHAR(150) NOT NULL, Para INT NULL, Periodo BIT NOT NULL);
    INSERT INTO @mov SELECT id, antes, nome, para, p FROM OPENJSON(@j) WITH (id INT, antes NVARCHAR(150), nome NVARCHAR(150), para INT, p BIT);
    -- o nome novo que ainda está numa que já saiu ("12 - Peniel", cadastrada duas vezes): o nome é único, e quem cede é a que não está aberta
    UPDATE c SET Nome = LEFT(c.Nome, 120) + N' (desativada, código ' + CONVERT(NVARCHAR(10), c.CongregacaoId) + N')'
    FROM Congregacoes c JOIN @mov mv ON mv.Nome = c.Nome WHERE c.Ativa = 0 AND NOT EXISTS (SELECT 1 FROM @mov x WHERE x.CongregacaoId = c.CongregacaoId);
    UPDATE c SET Numero = mv.Para, Nome = mv.Nome FROM Congregacoes c JOIN @mov mv ON mv.CongregacaoId = c.CongregacaoId;
    UPDATE cc SET Nome = mv.Nome FROM FinCentrosCusto cc JOIN @mov mv ON mv.CongregacaoId = cc.CongregacaoId WHERE cc.Tipo = 'CONGREGACAO';   -- ninguém dá outro nome a ele
    UPDATE o SET Nome = LEFT(o.Nome, LEN(o.Nome) - LEN(mv.Antes)) + mv.Nome FROM OrgaosLocais o JOIN @mov mv ON mv.CongregacaoId = o.ReferenciaId
    WHERE o.Nivel = 1 AND LEN(o.Nome) > LEN(mv.Antes) AND RIGHT(o.Nome, LEN(mv.Antes)) = mv.Antes;
    -- o número de cada época: o de antes vale até @d e o novo desde o dia seguinte; o período que começou depois de @d muda no lugar
    UPDATE p SET Numero = mv.Para FROM EstruturaNumeroPeriodos p JOIN @mov mv ON mv.CongregacaoId = p.CongregacaoId WHERE mv.Periodo = 1 AND p.Ate IS NULL AND p.Desde > @d;
    UPDATE p SET Ate = @d FROM EstruturaNumeroPeriodos p JOIN @mov mv ON mv.CongregacaoId = p.CongregacaoId WHERE mv.Periodo = 1 AND p.Ate IS NULL AND p.Desde <= @d;
    INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde)
    SELECT mv.CongregacaoId, mv.Para, DATEADD(DAY, 1, @d) FROM @mov mv
    WHERE mv.Periodo = 1 AND NOT EXISTS (SELECT 1 FROM EstruturaNumeroPeriodos p WHERE p.CongregacaoId = mv.CongregacaoId AND p.Ate IS NULL);`);
}

/** dentro da transação de quem tirou a congregação `id` da lista (ela já está com Ativa = 0): as que vêm depois descem. A lista fica travada até o fim: duas
 *  saídas ao mesmo tempo descem uma depois da outra. Devolve o que mudou (R.renumeracao) */
async function descerNumeracao(rq, id, ate) {
  const r = await rq().input("saiu", sql.Int, id).query(`${CEDE}
    SELECT c.CongregacaoId, c.Nome, c.Numero, c.Ativa FROM Congregacoes c WITH (UPDLOCK, HOLDLOCK)
    WHERE c.CongregacaoId = @saiu OR ${GUARDA_NUMERO}`);
  const fechadas = new Set(r.recordset.filter((c) => !c.Ativa).map((c) => c.CongregacaoId));   // descem também, mas a história do número delas acabou no fechamento
  const todas = r.recordset.map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: c.Numero === null ? null : Number(c.Numero) }));
  const saiu = todas.find((c) => c.id === id);
  if (!saiu) return [];
  const mudam = R.renumeracao(todas.filter((c) => c.id !== id), saiu).map((x) => (fechadas.has(x.id) ? { ...x, periodo: false } : x));
  await gravarNumeros(rq, mudam, ate);
  return mudam;
}

/** o bilhete da sessão leva os NOMES das congregações do alcance: quando elas saem ou mudam de nome, cai só a sessão de quem tem alguma delas no alcance (o
 *  cargo ou o acesso nela, na área dela ou acima; também o acesso recebido de outro por um tempo). A Geral, que alcança todas sem lista de nomes, e o membro
 *  sem cargo continuam trabalhando. `exceto`: a sessão de quem fez */
async function derrubarQuemAlcanca(rq, ids, { exceto } = {}) {
  const r = await rq().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).query(`
    WITH alvo AS (SELECT c.CongregacaoId, c.AreaId FROM OPENJSON(@ids) j JOIN Congregacoes c ON c.CongregacaoId = CAST(j.value AS INT)),
    alcances AS (
      SELECT MembroId, EscopoTipo, EscopoId FROM Lideranca
      UNION ALL SELECT MembroId, EscopoTipo, EscopoId FROM EstruturaMandatos WHERE EncerradoEm IS NULL
      UNION ALL SELECT d.DelegadoMembroId, l.EscopoTipo, l.EscopoId FROM DelegacoesAcesso d JOIN Lideranca l ON l.LiderancaId = d.LiderancaId WHERE d.Status = 'ATIVA')
    SELECT DISTINCT MembroId FROM alcances
    WHERE (EscopoTipo = 'CONGREGACAO' AND EscopoId IN (SELECT CongregacaoId FROM alvo)) OR (EscopoTipo = 'AREA' AND EscopoId IN (SELECT AreaId FROM alvo))
      OR EscopoTipo IN ('EXTENSAO', 'REGIAO', 'QUADRANTE', 'DISTRITO')`);
  return auth.revogarSessoesDosMembros({ request: rq }, sql, r.recordset.map((x) => x.MembroId), { exceto });
}
const mudouDeNome = (lista) => lista.filter((x) => x.nomeNovo !== x.nome).map((x) => x.id);

module.exports = { CEDE, GUARDA_NUMERO, gravarNumeros, descerNumeracao, derrubarQuemAlcanca, mudouDeNome };
