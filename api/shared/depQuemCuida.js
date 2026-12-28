// shared/depQuemCuida.js (#194, 28/12/2026) — QUEM CUIDA DOS RELATÓRIOS DOS DEPARTAMENTOS NUMA CONGREGAÇÃO, pelo cargo posto na Estrutura: o líder local do
// departamento e o dirigente (e quem mais a Geral ligar em "Perfis de acesso"). Serve aos avisos e ao nome do líder no painel; o acesso em si é o de
// shared/acessoPeloCargo.js, e o cargo que conta aqui é o mesmo que dá o acesso hoje (quemTemOCargo.DONOS). Num banco sem a 508, ninguém.
const { sql } = require("./db");
const { DONOS } = require("./quemTemOCargo");

const CONSULTA = `WITH donos AS (${DONOS})
  SELECT DISTINCT d.EscopoId, d.MembroId, m.Nome, c.DepartamentoId
  FROM donos d JOIN EstruturaMandatos x ON x.MandatoId = d.MandatoId JOIN EstruturaCargos c ON c.CargoId = ISNULL(x.PerfilCargoId, x.CargoId)
  JOIN MembroReferencia m ON m.MembroId = d.MembroId
  WHERE d.EscopoTipo = N'CONGREGACAO' AND d.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@congs))
    AND EXISTS (SELECT 1 FROM EstruturaPerfis p WHERE p.CargoId = c.CargoId AND p.Modulo = N'deptos')
  ORDER BY m.Nome`;
const SO_COM_A_508 = `IF COL_LENGTH(N'dbo.EstruturaCargos', N'DepartamentoId') IS NOT NULL
  EXEC sp_executesql N'${CONSULTA.replace(/'/g, "''")}', N'@congs NVARCHAR(MAX)', @congs = @congs`;

/** [{ congregacaoId, membroId, nome, departamentoId }]; `departamentoId` null: cuida dos 8 (o dirigente). `pedido`: um pedido novo do pool ou da transação */
async function donosDosRelatorios(pedido, congregacaoIds) {
  if (!congregacaoIds.length) return [];
  const r = await pedido.input("congs", sql.NVarChar(sql.MAX), JSON.stringify(congregacaoIds)).query(SO_COM_A_508);
  return ((r && r.recordset) || []).map((x) => ({ congregacaoId: Number(x.EscopoId), membroId: Number(x.MembroId), nome: x.Nome, departamentoId: Number(x.DepartamentoId) || null }));
}

module.exports = { donosDosRelatorios };
