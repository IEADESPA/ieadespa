// shared/distritoIntervencao.js — a trava do território na intervenção (Trava 9-A; Regimento, Art. 126-P, II): durante a intervenção num Distrito, nenhuma
// unidade entra nele nem sai. O catálogo (api/GestaoCatalogos) confere a região e o quadrante; a Estrutura, a congregação que muda de área (#233).
const { sql } = require("./db");
const { ordemPorNumero } = require("./ordemCongregacoes");

const TERRITORIO_PARADO = "O território de um Distrito sob intervenção não muda até o Pastor Presidente encerrar a intervenção (Regimento, Art. 126-P, II).";

// o nome de uma das congregações que, indo para `areaId` (null: a área nova, ainda sem região), entraria num Distrito sob intervenção ou sairia dele; ou null.
// O HOLDLOCK faz a intervenção decretada na mesma hora esperar esta transação (`rq` é o pedido dela).
async function congregacaoPresa(rq, congregacaoIds, areaId) {
  const r = await rq().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(congregacaoIds)).input("area", sql.Int, areaId).query(`
    SELECT TOP 1 c.Nome FROM Congregacoes c
    LEFT JOIN Areas a ON a.AreaId = c.AreaId LEFT JOIN Regioes r ON r.RegiaoId = a.RegiaoId LEFT JOIN Quadrantes de ON de.QuadranteId = r.QuadranteId
    LEFT JOIN Areas an ON an.AreaId = @area LEFT JOIN Regioes rn ON rn.RegiaoId = an.RegiaoId LEFT JOIN Quadrantes para ON para.QuadranteId = rn.QuadranteId
    JOIN DistritoIntervencoes i WITH (HOLDLOCK) ON i.EncerradaEm IS NULL AND i.DistritoId IN (de.DistritoId, para.DistritoId)
    WHERE c.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND ISNULL(de.DistritoId, 0) <> ISNULL(para.DistritoId, 0)
    ORDER BY ${ordemPorNumero("c")}`);
  return r.recordset[0] ? r.recordset[0].Nome : null;
}

module.exports = { TERRITORIO_PARADO, congregacaoPresa };
