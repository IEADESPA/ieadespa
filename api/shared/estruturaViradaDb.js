// shared/estruturaViradaDb.js — A VIRADA DO ANO DA GERAL (FASE 10, módulo 3; r33-posse "virada"): as consultas. As regras puras em
// shared/estruturaVirada.js; a rota em api/Estrutura (GET e POST estrutura/virada, POST estrutura/virada/{mandatoId}).
//
// ESCOPO: só a Secretaria Geral (a rota confere antes: regras.nivelDaVisao === "geral"); a Geral alcança todas as congregações e áreas.
// Nada de consulta dentro de laço (api/CLAUDE.md, regra 1): a tela lê os lugares e os mandatos de uma vez; o lote confere, grava os mandatos e os termos
// em poucas consultas, numa transação só (regra 7), com a trava dos lugares do ano que vem (dois "Mandar" ao mesmo tempo: o segundo espera e vê o primeiro).
const { sql } = require("./db");
const regras = require("./estrutura");
const regrasDaVirada = require("./estruturaVirada");
const db = require("./estruturaDb");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const anoDe = (hoje) => Number(String(hoje).slice(0, 4));
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } };
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const MUDOU = (ano) => recusa(409, `A lista mudou desde que você abriu. Veja a virada para ${ano} de novo.`);

// os dois cargos do executivo (o Dirigente da congregação e o Pastor de área)
async function cargosDoExecutivo(pool) {
  const r = await pool.request().input("dir", sql.NVarChar(60), regras.CARGO_DIRIGENTE).input("pastor", sql.NVarChar(60), regras.CARGO_PASTOR_DE_AREA)
    .query(`SELECT CargoId, Nome, Nivel FROM EstruturaCargos WHERE Ativo = 1 AND ((Nivel = N'CONGREGACAO' AND Nome = @dir) OR (Nivel = N'AREA' AND Nome = @pastor))`);
  const achar = (nivel) => (r.recordset.find((c) => c.Nivel === nivel) || {}).CargoId || null;
  return { dirigente: achar("CONGREGACAO"), pastor: achar("AREA") };
}

// GET estrutura/virada: as congregações e as áreas ativas, e os mandatos abertos de dirigente e de pastor de área deste ano e do que vem (com o aceite do
// termo do ano que vem: "termo mandado" / "termo aceito")
async function virada(pool, hoje) {
  const deAno = anoDe(hoje);
  const cargos = await cargosDoExecutivo(pool);
  const [congs, areas, ms] = await Promise.all([
    pool.request().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1`),
    pool.request().query(`SELECT AreaId, Nome FROM Areas WHERE Ativa = 1`),
    pool.request().input("dir", sql.Int, cargos.dirigente).input("pastor", sql.Int, cargos.pastor).input("de", sql.SmallInt, deAno).input("ate", sql.SmallInt, deAno + 1)
      .query(`SELECT em.MandatoId, em.EscopoTipo, em.EscopoId, em.CargoId, em.Posicao, em.MembroId, p.Nome, p.CargoMinisterial,
                CONVERT(char(10), em.Inicio, 23) AS Inicio, CONVERT(char(10), em.Fim, 23) AS Fim, em.NaoContinua,
                (SELECT TOP 1 CASE WHEN t.AceitoEm IS NULL THEN 0 ELSE 1 END FROM EstruturaTermos t WHERE t.MandatoId = em.MandatoId ORDER BY t.TermoId DESC) AS TermoAceito
              FROM EstruturaMandatos em JOIN MembroReferencia p ON p.MembroId = em.MembroId
              WHERE em.CargoId IN (@dir, @pastor) AND em.Posicao = 1 AND em.Ano BETWEEN @de AND @ate AND em.EncerradoEm IS NULL AND em.PerfilCargoId IS NULL`)
  ]);
  return regrasDaVirada.montarVirada({
    hoje, cargos,
    congregacoes: congs.recordset.map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: c.Numero == null ? null : Number(c.Numero), areaId: c.AreaId || null,
      areaNome: c.AreaNome || null })),
    areas: areas.recordset.map((a) => ({ id: a.AreaId, nome: a.Nome })),
    mandatos: ms.recordset.map((x) => ({ mandatoId: x.MandatoId, escopoTipo: x.EscopoTipo, escopoId: x.EscopoId, cargoId: x.CargoId, posicao: Number(x.Posicao),
      membroId: x.MembroId, nome: x.Nome, cargoMinisterial: x.CargoMinisterial || null, inicio: x.Inicio, fim: x.Fim, encerradoEm: null, naoContinua: !!x.NaoContinua,
      termoAceito: Number(x.TermoAceito) === 1 }))
  });
}

// o mandato de agora que pode ir para a virada: aberto, deste ano, até 31/12, de dirigente ou de pastor de área (o 1º), na lista (não o acesso sem cargo)
const DA_VIRADA = `em.CargoId IN (@dir, @pastor) AND em.Posicao = 1 AND em.EncerradoEm IS NULL AND em.Ano = @deAno AND em.Fim = @fimDoAno AND em.PerfilCargoId IS NULL`;
const comCargos = (rq, cargos, deAno) => rq.input("dir", sql.Int, cargos.dirigente).input("pastor", sql.Int, cargos.pastor).input("deAno", sql.SmallInt, deAno)
  .input("fimDoAno", sql.Date, `${deAno}-12-31`).input("ano", sql.SmallInt, deAno + 1);
// os lugares do ano que vem já ocupados: o mesmo cargo no mesmo lugar, ou a mesma pessoa noutro cargo da lista no mesmo lugar (a regra do "Dar a posse")
const OCUPADO_NO_ANO_QUE_VEM = (alias) => `EXISTS (SELECT 1 FROM EstruturaMandatos x JOIN EstruturaCargos xc ON xc.CargoId = x.CargoId AND xc.Ativo = 1
    WHERE x.Ano = @ano AND x.EncerradoEm IS NULL AND x.EscopoTipo = ${alias}.EscopoTipo AND x.EscopoId = ${alias}.EscopoId
      AND ((x.CargoId = ${alias}.CargoId AND x.Posicao = ${alias}.Posicao) OR x.MembroId = ${alias}.MembroId))`;

async function emTransacao(pool, fazer) {
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  try {
    const r = await fazer(t);
    if (r && r.erro) { fechou = true; await t.rollback(); return r; }
    await t.commit();
    fechou = true;
    return r;
  } catch (e) {
    if (!fechou) { try { await t.rollback(); } catch (_) { /* a transação já pode ter sido encerrada pelo servidor */ } }
    throw e;
  }
}

// POST estrutura/virada/{mandatoId} { continua }: a marca de quem não continua. Só a linha que ainda está na virada (sem o mandato do ano que vem: depois do
// termo mandado, a marca não muda mais).
async function marcar(pool, visao, mandatoId, continua, hoje) {
  const deAno = anoDe(hoje);
  const cargos = await cargosDoExecutivo(pool);
  return emTransacao(pool, async (t) => {
    const m = (await comCargos(new sql.Request(t), cargos, deAno).input("id", sql.Int, mandatoId).query(`
      SELECT em.MandatoId, em.NaoContinua, CASE WHEN ${OCUPADO_NO_ANO_QUE_VEM("em")} THEN 1 ELSE 0 END AS Ocupado
      FROM EstruturaMandatos em WITH (UPDLOCK, HOLDLOCK) WHERE em.MandatoId = @id AND ${DA_VIRADA}`)).recordset[0];
    if (!m) return NAO_ACHOU;
    if (m.Ocupado) return recusa(409, `Para ${deAno + 1}, este cargo já está resolvido. Veja a virada de novo.`);
    const nao = !continua;
    if (!!m.NaoContinua !== nao) {
      await new sql.Request(t).input("id", sql.Int, mandatoId).input("nao", sql.Bit, nao).query(`UPDATE EstruturaMandatos SET NaoContinua = @nao WHERE MandatoId = @id`);
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: mandatoId, acao: "UPDATE", usuarioId: visao.membroId || null,
        dadosAntes: { naoContinua: !!m.NaoContinua }, dadosDepois: { naoContinua: nao, virada: deAno + 1 } });
    }
    return { status: 200, body: { sucesso: true, mandatoId, continua } };
  });
}

// POST estrutura/virada { ano, mandatos }: "Mandar os N termos de AAAA". Cada mandato da lista tem de continuar na virada (aberto, até 31/12, marcado) e o
// lugar do ano que vem tem de estar livre; senão, nada é gravado (a lista mudou). Grava o mandato do ano que vem (01/01 a 31/12, posto pela Geral) e o termo
// de posse dele (pendente; o acesso do ano que vem vale com o aceite, a partir de 01/01: shared/acessoPeloCargo.js).
async function mandar(pool, visao, pedido, hoje) {
  const deAno = anoDe(hoje);
  const ano = pedido.ano;
  const cargos = await cargosDoExecutivo(pool);
  try {
    return await emTransacao(pool, async (t) => {
      const ids = JSON.stringify(pedido.mandatos);
      const rq = () => comCargos(new sql.Request(t), cargos, deAno).input("ids", sql.NVarChar(sql.MAX), ids);
      // a trava: os mandatos da lista e os lugares do ano que vem (o segundo "Mandar" espera o primeiro e vê os mandatos novos)
      const atuais = (await rq().query(`
        SELECT em.MandatoId, em.CargoId, em.EscopoTipo, em.EscopoId, em.MembroId, em.NaoContinua, p.SituacaoMembro, p.Status
        FROM EstruturaMandatos em WITH (UPDLOCK, HOLDLOCK) JOIN MembroReferencia p ON p.MembroId = em.MembroId
        WHERE em.MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND ${DA_VIRADA}`)).recordset;
      const ocupados = (await rq().query(`
        SELECT TOP 1 x.MandatoId FROM EstruturaMandatos x WITH (UPDLOCK, HOLDLOCK)
        JOIN EstruturaMandatos s ON s.MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))
        JOIN EstruturaCargos xc ON xc.CargoId = x.CargoId AND xc.Ativo = 1
        WHERE x.Ano = @ano AND x.EncerradoEm IS NULL AND x.EscopoTipo = s.EscopoTipo AND x.EscopoId = s.EscopoId
          AND ((x.CargoId = s.CargoId AND x.Posicao = s.Posicao) OR x.MembroId = s.MembroId)`)).recordset;
      const lugares = new Set(atuais.map((x) => `${x.CargoId}:${x.EscopoTipo}:${x.EscopoId}`));
      const valem = atuais.length === pedido.mandatos.length && lugares.size === atuais.length
        && atuais.every((x) => !x.NaoContinua && x.SituacaoMembro === "EM_COMUNHAO" && !["DESLIGADO", "FALECIDO"].includes(x.Status));
      if (!valem || ocupados.length) return MUDOU(ano);
      if (atuais.some((x) => regras.poeASiMesmo(visao, x.MembroId))) {
        return recusa(403, "Ninguém põe a si mesmo num cargo, e o seu nome está na lista. Peça a outra pessoa da Geral que mande os termos.");
      }
      const novos = (await rq().input("ini", sql.Date, `${ano}-01-01`).input("fim", sql.Date, `${ano}-12-31`).input("por", sql.Int, visao.membroId || null).query(`
        INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor)
        OUTPUT INSERTED.MandatoId, INSERTED.CargoId, INSERTED.EscopoTipo, INSERTED.EscopoId
        SELECT s.CargoId, 1, s.EscopoTipo, s.EscopoId, s.MembroId, @ini, @fim, @por
        FROM EstruturaMandatos s WHERE s.MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`)).recordset;
      const termos = await db.criarTermosNaTransacao(t, novos.map((x) => x.MandatoId));
      const deQual = new Map(atuais.map((x) => [`${x.CargoId}:${x.EscopoTipo}:${x.EscopoId}`, x.MandatoId]));
      const lote = novos.map((x) => ({ de: deQual.get(`${x.CargoId}:${x.EscopoTipo}:${x.EscopoId}`), mandatoId: x.MandatoId, termoId: termos.get(x.MandatoId) ?? null }));
      // registroId 0 = vários registros (a convenção da trilha para o lote: ImportarPessoas, as cadernetas); cada mandato novo vai no "lote"
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: 0, acao: "INSERT", usuarioId: visao.membroId || null,
        dadosDepois: { virada: ano, inicio: `${ano}-01-01`, fim: `${ano}-12-31`, lote } });
      const dirigentes = novos.filter((x) => x.CargoId === cargos.dirigente).length;
      return { status: 201, body: { sucesso: true, ano, mandados: novos.length, dirigentes, pastores: novos.length - dirigentes } };
    });
  } catch (e) {
    // a chave única do mandato aberto (o mesmo cargo, lugar e começo): outro "Mandar" ou "Pôr o novo" entrou antes
    if (e && (e.number === 2601 || e.number === 2627)) return MUDOU(ano);
    throw e;
  }
}

module.exports = { virada, marcar, mandar, cargosDoExecutivo };
