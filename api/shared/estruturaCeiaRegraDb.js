// shared/estruturaCeiaRegraDb.js — as consultas da REGRA das ceias gerais (FASE 10, módulo 3, r36-agenda com a observação dele de 08/12/2026). As regras
// puras em shared/estruturaCeiaRegra.js; a rota em api/EstruturaAgenda (POST regra-ceias, só a Geral; a regra vem junto da agenda padrão); a rotina das 7h
// estende as datas (api/EstruturaRotina).
//
// A regra gera as datas até o fim do ano que vem. Trocar a regra recalcula só as futuras: as que a antiga gerou e ninguém mudou saem (Ativa = 0,
// TrocadaPelaRegra), entram as da nova; as passadas, as mudadas e as marcadas à mão ficam. Quem grava a regra, a rotina que estende e quem marca ou muda
// uma data à mão passam pela MESMA trava (sp_getapplock da transação, `travarCeias`): um espera o outro, a rotina nunca gera datas de uma regra que
// acabou de sair e nenhum mês ganha duas ceias gerais. Toda gravação com a trilha.
const { sql } = require("./db");
const R = require("./estruturaCeiaRegra");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const fimDoAnoQueVem = (hoje) => `${Number(hoje.slice(0, 4)) + 1}-12-31`;
const SELECT_REGRA = `SELECT TOP 1 RegraId, PorAno, MesInicial, DiaSemana, Posicao, CONVERT(varchar(5), Hora, 108) AS Hora, Onde, ValeDesde FROM EstruturaCeiaRegras`;
const mapear = (r) => ({ regraId: r.RegraId, porAno: Number(r.PorAno), mesInicial: Number(r.MesInicial), diaSemana: Number(r.DiaSemana), posicao: r.Posicao,
  hora: r.Hora, onde: r.Onde, valeDesde: iso(r.ValeDesde) });

// a trava única das ceias gerais (dentro da transação); false: ocupada por mais de 20 s
async function travarCeias(t) {
  const r = await new sql.Request(t).query(`DECLARE @r INT; EXEC @r = sp_getapplock @Resource = N'ieadespa-ceias-gerais', @LockMode = N'Exclusive',
    @LockOwner = N'Transaction', @LockTimeout = 20000; SELECT @r AS r`);
  return Number(r.recordset[0].r) >= 0;
}
const OCUPADO = "As ceias gerais estão sendo gravadas agora. Tente de novo em instantes.";

async function naTransacao(pool, fn) {
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  try {
    await new sql.Request(t).query("SET XACT_ABORT ON");
    const r = await fn(t);
    if (r && r.erro) { fechou = true; try { await t.rollback(); } catch (_) { /* já encerrada */ } return r; }
    await t.commit();
    fechou = true;
    return r;
  } catch (e) {
    if (!fechou) { try { await t.rollback(); } catch (_) { /* já encerrada pelo servidor */ } }
    throw e;
  }
}

/** a regra que vale (ou null: a Geral ainda não gravou nenhuma) */
async function lerRegra(pool) {
  const r = (await pool.request().query(`${SELECT_REGRA} WHERE Atual = 1`)).recordset[0];
  return r ? mapear(r) : null;
}
/** a regra para a tela: a que vale, ou o padrão aprovado (salva: false), com a frase */
function regraParaTela(regra) {
  const r = regra ? { ...regra, salva: true } : { ...R.PADRAO, regraId: null, valeDesde: null, salva: false };
  return { ...r, texto: R.descreverRegra(r) };
}

// as ceias gerais depois de hoje, ativas ou não (o que a regra não pode recriar), dentro da transação
async function lerExistentes(t, hoje) {
  const r = await new sql.Request(t).input("hoje", sql.Date, hoje)
    .query(`SELECT RegraId, Mes, Sabado, Ativa, TrocadaPelaRegra FROM EstruturaCeiasGerais WHERE Sabado > @hoje`);
  return r.recordset.map((c) => ({ regraId: c.RegraId === null ? null : Number(c.RegraId), mes: iso(c.Mes), sabado: iso(c.Sabado), ativa: !!c.Ativa,
    trocada: c.TrocadaPelaRegra !== null && c.TrocadaPelaRegra !== undefined }));
}
// as datas novas da regra, de uma vez
async function inserirGeradas(t, regra, novas, por) {
  if (!novas.length) return;
  await new sql.Request(t).input("lista", sql.NVarChar(sql.MAX), JSON.stringify(novas)).input("hora", sql.VarChar(5), regra.hora)
    .input("onde", sql.NVarChar(80), regra.onde).input("regra", sql.Int, regra.regraId).input("por", sql.Int, por)
    .query(`INSERT INTO EstruturaCeiasGerais (Sabado, Hora, Onde, CriadaPor, RegraId, Mes)
      SELECT j.sabado, CAST(@hora AS TIME(0)), @onde, @por, @regra, j.mes FROM OPENJSON(@lista) WITH (sabado DATE '$.sabado', mes DATE '$.mes') j`);
}

/** POST regra-ceias (a Geral): grava a regra nova e recalcula as datas futuras */
async function salvarRegra(pool, visao, corpo, hoje) {
  const x = R.validarRegra(corpo);
  if (x.erro) return recusa(400, x.erro);
  const por = visao.membroId || null;
  try {
    return await naTransacao(pool, async (t) => {
      if (!(await travarCeias(t))) return recusa(409, OCUPADO);
      const antes = (await new sql.Request(t).query(`${SELECT_REGRA} WHERE Atual = 1`)).recordset[0];
      await new sql.Request(t).query(`UPDATE EstruturaCeiaRegras SET Atual = 0 WHERE Atual = 1`);
      const nova = (await new sql.Request(t).input("porAno", sql.TinyInt, x.dados.porAno).input("mes", sql.TinyInt, x.dados.mesInicial)
        .input("dia", sql.TinyInt, x.dados.diaSemana).input("pos", sql.NVarChar(12), x.dados.posicao).input("hora", sql.VarChar(5), x.dados.hora)
        .input("onde", sql.NVarChar(80), x.dados.onde).input("desde", sql.Date, hoje).input("por", sql.Int, por)
        .query(`INSERT INTO EstruturaCeiaRegras (PorAno, MesInicial, DiaSemana, Posicao, Hora, Onde, ValeDesde, CriadaPor) OUTPUT INSERTED.RegraId
          VALUES (@porAno, @mes, @dia, @pos, CAST(@hora AS TIME(0)), @onde, @desde, @por)`)).recordset[0].RegraId;
      // as futuras que uma regra gerou e ninguém mudou saem (ficam guardadas, desmarcadas pela troca)
      const sairam = (await new sql.Request(t).input("hoje", sql.Date, hoje).input("nova", sql.Int, nova).input("por", sql.Int, por)
        .query(`UPDATE EstruturaCeiasGerais SET Ativa = 0, DesmarcadaEm = SYSUTCDATETIME(), DesmarcadaPor = @por, TrocadaPelaRegra = @nova
          OUTPUT DELETED.CeiaId WHERE Ativa = 1 AND RegraId IS NOT NULL AND MovidaEm IS NULL AND Sabado > @hoje`)).recordset.length;
      const regra = { regraId: nova, ...x.dados };
      const novas = R.gerarCeias(regra, await lerExistentes(t, hoje), hoje, fimDoAnoQueVem(hoje));
      await inserirGeradas(t, regra, novas, por);
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaCeiaRegras", registroId: nova, acao: "INSERT", usuarioId: por,
        dadosAntes: antes ? mapear(antes) : null, dadosDepois: { ...x.dados, sairam, entraram: novas.map((n) => n.sabado) } });
      return { status: 201, body: { sucesso: true, regra: regraParaTela({ ...regra, valeDesde: hoje }), entraram: novas.length, sairam } };
    });
  } catch (e) {
    // a guarda do índice da regra que vale (a trava acima já põe uma troca depois da outra)
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, "A regra acabou de ser mudada por outra pessoa. Abra de novo e confira.");
    throw e;
  }
}

/** a rotina das 7h: as datas da regra que vale, até o fim do ano que vem (no começo de cada ano, entra o ano seguinte). Sem regra, nada. */
async function garantirCeias(pool, hoje) {
  return naTransacao(pool, async (t) => {
    if (!(await travarCeias(t))) throw new Error("a trava das ceias gerais ficou ocupada");
    const r = (await new sql.Request(t).query(`${SELECT_REGRA} WHERE Atual = 1`)).recordset[0];
    if (!r) return { geradas: 0 };
    const regra = mapear(r);
    const novas = R.gerarCeias(regra, await lerExistentes(t, hoje), hoje, fimDoAnoQueVem(hoje));
    await inserirGeradas(t, regra, novas, null);
    if (novas.length) {
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaCeiasGerais", registroId: regra.regraId, acao: "INSERT", usuarioId: null,
        dadosDepois: { pelaRegra: regra.regraId, entraram: novas.map((n) => n.sabado) } });
    }
    return { geradas: novas.length };
  });
}

module.exports = { lerRegra, regraParaTela, salvarRegra, garantirCeias, travarCeias, OCUPADO };
