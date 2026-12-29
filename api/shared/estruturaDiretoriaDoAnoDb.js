// shared/estruturaDiretoriaDoAnoDb.js — A DIRETORIA DE JANEIRO (FASE 10, módulo 3; r33-posse "janeiro"): a leitura no banco. As regras puras estão em
// shared/estruturaDiretoriaDoAno.js; a rota em api/Estrutura (GET estrutura/diretoria-do-ano/{id}, ?tipo=area para a diretoria da área).
//
// A lista é a mesma da ficha (os cargos da lista fixa, os mandatos deste ano e do anterior, o "Preencher ›" só para quem põe aquele cargo: shared/estrutura.js);
// por cima, uma consulta só (OPENJSON, sem consulta dentro de laço) traz, de cada mandato de quem está: quando foi posto, o aceite do termo, o sexo (posto/posta)
// e se a mesma pessoa tinha o mesmo cargo no ano anterior até 31/12 e este começou em 01/01 (o "renovado pela Geral" da virada, só do executivo).
const { sql } = require("./db");
const auth = require("./auth");
const regras = require("./estrutura");
const db = require("./estruturaDb");
const regrasDoAno = require("./estruturaDiretoriaDoAno");

const quandoIso = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);

// o lugar e o alcance: null quando não existe ou está fora do escopo de quem vê (a rota responde o mesmo 404)
async function lerLugar(pool, visao, tipo, id) {
  if (tipo === "AREA") {
    const a = (await pool.request().input("id", sql.Int, id).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @id`)).recordset[0];
    if (!a) return null;
    const congs = await db.lerCongregacoesDaArea(pool, id);
    if (!db.areaNoEscopo(visao, congs)) return null;
    return { lugar: { tipo, id: a.AreaId, nome: a.Nome, numero: null }, nomes: congs.map((c) => c.Nome) };
  }
  const c = (await pool.request().input("id", sql.Int, id).query(`SELECT CongregacaoId, Nome, Numero FROM Congregacoes WHERE CongregacaoId = @id`)).recordset[0];
  if (!c || !auth.estaNoEscopo(visao, c.Nome)) return null;
  return { lugar: { tipo, id: c.CongregacaoId, nome: c.Nome, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero) }, nomes: [c.Nome] };
}

async function lerExtras(pool, mandatoIds) {
  if (!mandatoIds.length) return new Map();
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(mandatoIds)).query(`
    SELECT em.MandatoId, em.PostoEm, m.Sexo, t.AceitoEm, CASE WHEN t.TermoId IS NULL THEN 0 ELSE 1 END AS TemTermo,
           CASE WHEN em.Inicio = DATEFROMPARTS(em.Ano, 1, 1) AND EXISTS (
                  SELECT 1 FROM EstruturaMandatos p
                  WHERE p.CargoId = em.CargoId AND p.Posicao = em.Posicao AND p.EscopoTipo = em.EscopoTipo AND p.EscopoId = em.EscopoId
                    AND p.MembroId = em.MembroId AND p.Ano = em.Ano - 1 AND p.Fim = DATEFROMPARTS(em.Ano - 1, 12, 31))
                THEN 1 ELSE 0 END AS Renovado
    FROM EstruturaMandatos em
    JOIN MembroReferencia m ON m.MembroId = em.MembroId
    OUTER APPLY (SELECT TOP 1 x.TermoId, x.AceitoEm FROM EstruturaTermos x WHERE x.MandatoId = em.MandatoId ORDER BY x.TermoId DESC) t
    WHERE em.MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`);
  return new Map(r.recordset.map((x) => [x.MandatoId, { postoEm: quandoIso(x.PostoEm), aceitoEm: quandoIso(x.AceitoEm), temTermo: !!x.TemTermo,
    sexo: x.Sexo || null, renovado: !!x.Renovado }]));
}

// `tipo`: "CONGREGACAO" | "AREA"; `id`: o número do lugar (já conferido pela rota)
async function diretoriaDoAno(pool, visao, tipo, id, hoje) {
  const achado = await lerLugar(pool, visao, tipo, id);
  if (!achado) return null;
  const [cargos, mandatos] = await Promise.all([db.lerCargos(pool, tipo), db.lerMandatos(pool, tipo, [id], hoje)]);
  const diretoria = regras.marcarQuemPreenche(regras.montarDiretoria(cargos, mandatos, hoje), cargos, auth.concessoesDaVisao(visao), tipo, achado.nomes);
  const extras = await lerExtras(pool, diretoria.linhas.filter((l) => !l.vago && l.mandatoId).map((l) => l.mandatoId));
  return regrasDoAno.montarDiretoriaDoAno({ hoje, lugar: achado.lugar, diretoria, extras, membroId: visao.membroId });
}

module.exports = { diretoriaDoAno };
