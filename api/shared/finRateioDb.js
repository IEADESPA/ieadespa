// shared/finRateioDb.js (FASE 10, Financeiro, parte 8, issue #125, 08/12/2026) — as CONSULTAS do RATEIO (migração 213; a regra pura em
// shared/finRateio.js; a rota FinRateio, financeiro/rateio). Tela aprovada: rodada 21, "r21-rateio", opção 1 (versão única, as duas páginas).
//
// - A página 1 (a Tesouraria Geral): cada repasse conferido no período e ainda não rateado, com os 60% dele (ele, 10/12/2026: "O rateio é por
//   repasse, não do mês"; regra.parteDoRepasse), o que não aparece e por quê, e o último rateio feito.
// - Ratear: uma vez por vez na Igreja inteira (a trava de aplicação "fin-rateio", a mesma do estorno), cada repasse dividido sozinho e lançado no
//   livro de cada centro de custo da Geral (Presidente, Tesouro Geral e Convenção: um movimento RATEIO por parte), num lote só (OPENJSON).
// - A página 2: o rateio feito, cada linha com a divisão dela (a estornada fica, riscada, com o motivo) e o último estorno da Igreja.
// - Estornar: as linhas marcadas, com o motivo: a linha sai do rateio (o índice único filtrado da 213 deixa o relatório ser rateado de novo) e cada
//   movimento dela no livro ganha o ESTORNO (o índice único do estorno, da 200). Nada se apaga.
// - A congregação e a área: para onde foram os 60% delas, num mês (as linhas que valem), só do escopo.
// Valores em centavos; dias "AAAA-MM-DD" (o dia de Brasília); instantes "AAAA-MM-DDTHH:MM" (a hora de Brasília).
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const { obterTrava } = require("./financeiroSeguro");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const L = require("./finLancamentos");
const RP = require("./finRepasses");
const regra = require("./finRateio");

const TRAVA = "fin-rateio";
const c = (v) => L.centavosDoBanco(v) || 0;
const dec = (centavos) => L.decimalDoBanco(centavos);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
/** o instante na hora de Brasília (UTC−3, sem horário de verão): "AAAA-MM-DDTHH:MM" */
const emBrasilia = (d) => (d ? new Date(new Date(d).getTime() - 3 * 3600000).toISOString().slice(0, 16) : null);
/** o começo do dia de Brasília, em UTC (03h00) */
const inicioDoDia = (dia) => new Date(`${dia}T03:00:00Z`);
const MUDOU = (mensagem) => ({ sucesso: false, conflito: true, mensagem });
const MSG_TRAVA = "Outro rateio está saindo agora. Tente de novo.";
const numeroDe = (x) => regra.numeroDoRateio(Number(x.Ano), Number(x.Numero));

// o repasse conferido que trouxe dinheiro e ainda não está num rateio que vale (r: FinRepasses); TROUXE e ANTES: o que ele e os anteriores do mesmo
// mês trouxeram (os dízimos e as ofertas lançados), de onde sai os 60% dele (regra.parteDoRepasse)
const TROUXE = `(r.Dizimos + r.OfertaCulto + r.OfertaVoluntaria)`;
const CONFERIDO = `r.Situacao = N'ACEITO' AND ${TROUXE} > 0`;
const ANTES = `ISNULL((SELECT SUM(a.Dizimos + a.OfertaCulto + a.OfertaVoluntaria) FROM FinRepasses a
      WHERE a.CongregacaoId = r.CongregacaoId AND a.Mes = r.Mes AND a.Numero < r.Numero), 0)`;
const sessentaDoRepasse = (x) => regra.parteDoRepasse({ antes: c(x.Antes), trouxe: c(x.Trouxe) });
const SEM_RATEIO = `NOT EXISTS (SELECT 1 FROM FinRateioRepasses x WHERE x.RepasseId = r.RepasseId AND x.EstornadoEm IS NULL)`;
const IDS = (p) => `(SELECT CAST(value AS INT) FROM OPENJSON(@${p}))`;

const candidatoDaLinha = (x) => ({
  id: Number(x.RepasseId), congregacao: x.Congregacao, mes: iso(x.Mes), periodo: RP.periodoTexto(iso(x.De), iso(x.Ate)),
  conferidoEm: emBrasilia(x.AceitoEm), recibo: RP.numeroDoRecibo(Number(x.ReciboAno), Number(x.ReciboNumero)), parteGeral: sessentaDoRepasse(x)
});

/** a página 1: o período já conferido pela rota (regra.lerPeriodo) */
async function paginaUm(pool, { de, ate }) {
  const hoje = hojeBrasilia(), mes = regra.mesDoPeriodo(ate);
  const r = await pool.request().input("ini", sql.DateTime2, inicioDoDia(de)).input("fim", sql.DateTime2, inicioDoDia(somarDias(ate, 1)))
    .input("n", sql.Int, regra.MAX_REPASSES).input("mes", sql.Date, mes).query(`
    SELECT TOP (@n) r.RepasseId, cg.Nome AS Congregacao, r.Mes, r.De, r.Ate, r.AceitoEm, r.ReciboAno, r.ReciboNumero, ${TROUXE} AS Trouxe, ${ANTES} AS Antes
      FROM FinRepasses r JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId
      WHERE ${CONFERIDO} AND r.AceitoEm >= @ini AND r.AceitoEm < @fim AND ${SEM_RATEIO}
      ORDER BY r.AceitoEm, r.RepasseId;
    SELECT COUNT(*) AS N FROM FinRepasses r WHERE ${CONFERIDO} AND r.AceitoEm >= @ini AND r.AceitoEm < @fim AND ${SEM_RATEIO};
    SELECT DISTINCT cg.Nome FROM FinRepasses r JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId
      WHERE r.Situacao = N'MANDADO' ORDER BY cg.Nome;
    SELECT COUNT(*) AS N FROM Congregacoes cg
      WHERE cg.Ativa = 1
        AND EXISTS (SELECT 1 FROM FinLancamentos l WHERE l.CongregacaoId = cg.CongregacaoId AND l.MesSoma = @mes AND l.Valor IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM FinRepasses r WHERE r.CongregacaoId = cg.CongregacaoId AND r.Mes = @mes);
    SELECT TOP 1 RateioId FROM FinRateios ORDER BY RateioId DESC;`);
  const [linhas, [quantos], conferir, [semRepasse], [ultimo]] = r.recordsets;
  const repasses = linhas.map(candidatoDaLinha).filter((x) => x.parteGeral > 0);
  const n = Number(quantos && quantos.N) || 0;
  return {
    sucesso: true, hoje, de, ate, percentuais: regra.PERCENTUAIS, repasses, quantos: n, alem: Math.max(0, n - repasses.length),
    naoAparecem: regra.naoAparecem({ aConferir: conferir.map((x) => x.Nome), semRepasse: Number(semRepasse && semRepasse.N) || 0, mes }),
    ultimo: ultimo ? Number(ultimo.RateioId) : null
  };
}

/** ratear os repasses marcados: confere a forma antes e, com a trava, de novo contra o banco; o número do ano, as linhas e os movimentos */
async function ratear(pool, { dados, por }) {
  const pedidos = dados && Array.isArray(dados.repasses) ? dados.repasses : [];
  const forma = regra.validarRatear(dados, { candidatos: new Set(pedidos) });
  if (!forma.ok) return { sucesso: false, mensagem: forma.mensagem };
  const hoje = hojeBrasilia(), ano = Number(hoje.slice(0, 4));
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, TRAVA))) return MUDOU(MSG_TRAVA);
    const lidos = await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(forma.repasses)).query(`
      SELECT r.RepasseId, r.CongregacaoId, cg.Nome AS Congregacao, r.Mes, r.De, r.Ate, ${TROUXE} AS Trouxe, ${ANTES} AS Antes
        FROM FinRepasses r JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId
        WHERE r.RepasseId IN ${IDS("ids")} AND ${CONFERIDO} AND ${SEM_RATEIO}`);
    const candidatos = new Map(lidos.recordset.map((x) => ({ id: Number(x.RepasseId), congregacaoId: Number(x.CongregacaoId), congregacao: x.Congregacao,
      mes: iso(x.Mes), periodo: RP.periodoTexto(iso(x.De), iso(x.Ate)), parteGeral: sessentaDoRepasse(x) })).filter((x) => x.parteGeral > 0).map((x) => [x.id, x]));
    const v = regra.validarRatear(dados, { candidatos });
    if (!v.ok) return { sucesso: false, conflito: !!v.conflito, mensagem: v.mensagem };
    const centros = new Map((await pedir().query(`
      SELECT Codigo, CentroCustoId FROM FinCentrosCusto WHERE Tipo = 'GERAL' AND Codigo IN (N'GERAL_PRESIDENTE', N'GERAL_TESOURO', N'GERAL_CONVENCAO')`))
      .recordset.map((x) => [x.Codigo, Number(x.CentroCustoId)]));
    if (centros.size !== 3) throw new Error("os centros de custo da Geral (migração 200) faltam no banco");
    const n = Number((await pedir().input("ano", sql.Int, ano).query(`SELECT ISNULL(MAX(Numero), 0) + 1 AS N FROM FinRateios WHERE Ano = @ano`)).recordset[0].N);
    const numero = regra.numeroDoRateio(ano, n);
    const P = regra.PERCENTUAIS;
    const rid = Number((await pedir().input("ano", sql.Int, ano).input("n", sql.Int, n).input("dia", sql.Date, hoje).input("por", sql.Int, por)
      .input("pp", sql.Decimal(5, 2), P.presidente).input("pt", sql.Decimal(5, 2), P.tesouro).input("pc", sql.Decimal(5, 2), P.convencao)
      .input("pd", sql.Decimal(5, 2), P.dizimoPastor).query(`
        INSERT INTO FinRateios (Ano, Numero, Dia, FeitoPor, PctPresidente, PctTesouro, PctConvencao, PctDizimoPastor)
        OUTPUT INSERTED.RateioId VALUES (@ano, @n, @dia, @por, @pp, @pt, @pc, @pd)`)).recordset[0].RateioId);
    // as linhas, na ordem marcada, num lote só
    const linhas = v.repasses.map((id) => { const x = candidatos.get(id); return { ...x, ...regra.dividir(x.parteGeral) }; });
    const ins = await pedir().input("rid", sql.Int, rid).input("j", sql.NVarChar(sql.MAX), JSON.stringify(linhas.map((x) => ({
      r: x.id, c: x.congregacaoId, m: x.mes, g: dec(x.parteGeral), p: dec(x.presidente), d: dec(x.dizimoPastor), t: dec(x.tesouro), f: dec(x.fundo) })))).query(`
      INSERT INTO FinRateioRepasses (RateioId, RepasseId, CongregacaoId, Mes, ParteGeral, Presidente, DizimoPastor, Tesouro, Fundo)
      OUTPUT INSERTED.RateioRepasseId, INSERTED.RepasseId
      SELECT @rid, j.r, j.c, j.m, j.g, j.p, j.d, j.t, j.f FROM OPENJSON(@j) WITH (r INT '$.r', c INT '$.c', m DATE '$.m', g DECIMAL(14,2) '$.g',
        p DECIMAL(14,2) '$.p', d DECIMAL(14,2) '$.d', t DECIMAL(14,2) '$.t', f DECIMAL(14,2) '$.f') j`);
    const linhaDoRepasse = new Map(ins.recordset.map((x) => [Number(x.RepasseId), Number(x.RateioRepasseId)]));
    // cada parte de cada linha no livro do centro dela (a parte zero não vira movimento)
    const movs = linhas.flatMap((x) => regra.movimentosDaDivisao(x).map((m) => ({ cc: centros.get(m.centro), v: dec(m.valor), l: linhaDoRepasse.get(x.id), p: m.parte,
      d: regra.descricaoDoMovimento({ parte: m.parte, numero, congregacao: x.congregacao, periodo: x.periodo }).slice(0, 300) })));
    await pedir().input("j", sql.NVarChar(sql.MAX), JSON.stringify(movs)).input("dia", sql.Date, hoje).input("por", sql.Int, por).query(`
      INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor, RateioRepasseId, ParteRateio)
      SELECT j.cc, 'RATEIO', j.v, @dia, j.d, @por, j.l, j.p
        FROM OPENJSON(@j) WITH (cc INT '$.cc', v DECIMAL(14,2) '$.v', d NVARCHAR(300) '$.d', l INT '$.l', p NVARCHAR(13) '$.p') j`);
    const total = regra.somar(linhas);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinRateios", registroId: rid, acao: "FIN_RATEIO", usuarioId: por,
      dadosDepois: { numero, dia: hoje, repasses: v.repasses, total } });
    ok = true;
    return { sucesso: true, id: rid, numero, mensagem: regra.mensagemDoRateio({ numero, total: total.parteGeral, n: linhas.length }) };
  } finally {
    await fecharTransacao(t, ok);
  }
}

const linhaDoRateio = (x) => {
  const d = { parteGeral: c(x.ParteGeral), presidente: c(x.Presidente), dizimoPastor: c(x.DizimoPastor), tesouro: c(x.Tesouro), fundo: c(x.Fundo) };
  return {
    id: Number(x.RateioRepasseId), repasse: Number(x.RepasseId), congregacao: x.Congregacao, mes: iso(x.Mes), periodo: RP.periodoTexto(iso(x.De), iso(x.Ate)),
    recibo: RP.numeroDoRecibo(Number(x.ReciboAno), Number(x.ReciboNumero)), ...d, convencao: d.fundo + d.dizimoPastor,
    estornado: !!x.EstornadoEm, estornadoEm: emBrasilia(x.EstornadoEm), estornadoPor: x.EstornadoPorNome || null, motivo: x.MotivoEstorno || null
  };
};

/** a página 2: um rateio (ou o mesmo "não existe") */
async function ver(pool, id) {
  const r = await pool.request().input("id", sql.Int, id).query(`
    SELECT ra.RateioId, ra.Ano, ra.Numero, ra.Dia, ra.FeitoEm, ra.PctPresidente, ra.PctTesouro, ra.PctConvencao, ra.PctDizimoPastor, m.Nome AS FeitoPorNome
      FROM FinRateios ra LEFT JOIN MembroReferencia m ON m.MembroId = ra.FeitoPor WHERE ra.RateioId = @id;
    SELECT x.RateioRepasseId, x.RepasseId, cg.Nome AS Congregacao, x.Mes, x.ParteGeral, x.Presidente, x.DizimoPastor, x.Tesouro, x.Fundo,
           x.EstornadoEm, x.MotivoEstorno, e.Nome AS EstornadoPorNome, r.De, r.Ate, r.ReciboAno, r.ReciboNumero
      FROM FinRateioRepasses x JOIN Congregacoes cg ON cg.CongregacaoId = x.CongregacaoId JOIN FinRepasses r ON r.RepasseId = x.RepasseId
      LEFT JOIN MembroReferencia e ON e.MembroId = x.EstornadoPor
      WHERE x.RateioId = @id ORDER BY x.RateioRepasseId;
    SELECT TOP 1 x.RateioId, x.EstornadoEm, x.MotivoEstorno, cg.Nome AS Congregacao, e.Nome AS Quem
      FROM FinRateioRepasses x JOIN Congregacoes cg ON cg.CongregacaoId = x.CongregacaoId LEFT JOIN MembroReferencia e ON e.MembroId = x.EstornadoPor
      WHERE x.EstornadoEm IS NOT NULL ORDER BY x.EstornadoEm DESC, x.RateioRepasseId DESC;`);
  const [[ra], linhasDb, [ue]] = r.recordsets;
  if (!ra) return { naoExiste: true };
  const linhas = linhasDb.map(linhaDoRateio);
  const ativas = linhas.filter((x) => !x.estornado);
  return {
    sucesso: true, hoje: hojeBrasilia(),
    rateio: { id: Number(ra.RateioId), numero: numeroDe(ra), dia: iso(ra.Dia), feitoEm: emBrasilia(ra.FeitoEm), feitoPor: ra.FeitoPorNome || null,
      percentuais: { presidente: Number(ra.PctPresidente), tesouro: Number(ra.PctTesouro), convencao: Number(ra.PctConvencao), dizimoPastor: Number(ra.PctDizimoPastor) } },
    total: regra.somar(ativas), ativas: ativas.length, linhas,
    ultimoEstorno: ue ? { rateio: Number(ue.RateioId), texto: regra.ultimoEstornoTexto({ dia: emBrasilia(ue.EstornadoEm).slice(0, 10), congregacao: ue.Congregacao,
      motivo: ue.MotivoEstorno, quem: ue.Quem || null }) } : null
  };
}

/** estornar linhas de um rateio, com o motivo: a linha sai do rateio e cada movimento dela no livro ganha o estorno, hoje */
async function estornar(pool, { rateioId, dados, por }) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, TRAVA))) return MUDOU(MSG_TRAVA);
    const ra = (await pedir().input("id", sql.Int, rateioId).query(`SELECT RateioId, Ano, Numero FROM FinRateios WHERE RateioId = @id`)).recordset[0];
    if (!ra) return { naoExiste: true };
    const lidas = await pedir().input("id", sql.Int, rateioId).query(`
      SELECT RateioRepasseId, EstornadoEm FROM FinRateioRepasses WITH (UPDLOCK, HOLDLOCK) WHERE RateioId = @id`);
    const linhas = new Map(lidas.recordset.map((x) => [Number(x.RateioRepasseId), { estornado: !!x.EstornadoEm }]));
    const v = regra.validarEstorno(dados, { linhas });
    if (v.naoExiste) return { naoExiste: true };
    if (!v.ok) return { sucesso: false, conflito: !!v.conflito, mensagem: v.mensagem };
    const hoje = hojeBrasilia(), numero = numeroDe(ra), ids = JSON.stringify(v.linhas);
    const u = await pedir().input("id", sql.Int, rateioId).input("ids", sql.NVarChar(sql.MAX), ids).input("por", sql.Int, por)
      .input("motivo", sql.NVarChar(300), v.motivo).query(`
        UPDATE FinRateioRepasses SET EstornadoEm = SYSUTCDATETIME(), EstornadoPor = @por, MotivoEstorno = @motivo
        WHERE RateioId = @id AND EstornadoEm IS NULL AND RateioRepasseId IN ${IDS("ids")}`);
    if (u.rowsAffected[0] !== v.linhas.length) return MUDOU("Uma das linhas já foi estornada. Confira o rateio de novo.");
    const m = await pedir().input("ids", sql.NVarChar(sql.MAX), ids).input("dia", sql.Date, hoje).input("por", sql.Int, por)
      .input("motivo", sql.NVarChar(300), v.motivo).query(`
        INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, EstornoDeId, CriadoPor)
        SELECT m.CentroCustoId, 'ESTORNO', -m.Valor, @dia, @motivo, m.MovimentoId, @por FROM FinMovimentosCentro m
          WHERE m.Tipo = 'RATEIO' AND m.RateioRepasseId IN ${IDS("ids")}
            AND NOT EXISTS (SELECT 1 FROM FinMovimentosCentro e WHERE e.EstornoDeId = m.MovimentoId)`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinRateioRepasses", registroId: rateioId, acao: "FIN_RATEIO_ESTORNO", usuarioId: por,
      dadosDepois: { rateio: numero, linhas: v.linhas, movimentos: m.rowsAffected[0], motivo: v.motivo } });
    ok = true;
    return { sucesso: true, mensagem: regra.mensagemDoEstorno({ numero, n: v.linhas.length }) };
  } finally {
    await fecharTransacao(t, ok);
  }
}

/** a congregação e a área: para onde foram os 60%. A congregação, num mês (sem mês: o último que teve rateio; sem nenhum, o de agora), uma linha
 *  por repasse, o mais novo primeiro. A área (`hoje`), o rateio feito HOJE, como o desenho (ele, 11/12/2026: "igual ao desenho", sem o mês a mês),
 *  na ordem em que a Geral conferiu; o mês é o de agora e não há meses para as setas. `congregacaoId`: a área que escolheu uma (a rota já conferiu
 *  que está no escopo). Só as linhas que valem. */
async function daCongregacoes(pool, usuario, { mes = null, congregacaoId = null, hoje: soHoje = false } = {}) {
  const hoje = hojeBrasilia(), agora = L.mesDe(hoje);
  const pedido = pool.request().input("pedido", sql.Date, mes).input("agora", sql.Date, agora).input("hoje", sql.Date, hoje);
  const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "x.CongregacaoId");
  if (cond === "") return { sucesso: true, hoje, mes: soHoje ? agora : (mes || agora), meses: [], total: regra.somar([]), linhas: [] };
  if (congregacaoId) pedido.input("cong", sql.Int, congregacaoId);
  const onde = ["x.EstornadoEm IS NULL", cond, congregacaoId ? "x.CongregacaoId = @cong" : null].filter(Boolean).join(" AND ");
  const LINHAS = `SELECT x.RateioRepasseId, cg.Nome AS Congregacao, x.Mes, x.ParteGeral, x.Presidente, x.DizimoPastor, x.Tesouro, x.Fundo, r.De, r.Ate,
           r.AceitoEm, ra.Ano, ra.Numero, ra.Dia
      FROM FinRateioRepasses x JOIN Congregacoes cg ON cg.CongregacaoId = x.CongregacaoId JOIN FinRepasses r ON r.RepasseId = x.RepasseId
      JOIN FinRateios ra ON ra.RateioId = x.RateioId`;
  const r = await pedido.query(soHoje
    ? `${LINHAS} WHERE ra.Dia = @hoje AND ${onde} ORDER BY r.AceitoEm, x.RateioRepasseId;`
    : `DECLARE @m DATE = COALESCE(@pedido, (SELECT MAX(x.Mes) FROM FinRateioRepasses x WHERE ${onde}), @agora);
    SELECT @m AS Mes;
    SELECT DISTINCT TOP 24 x.Mes FROM FinRateioRepasses x WHERE ${onde} ORDER BY x.Mes DESC;
    ${LINHAS} WHERE ${onde} AND x.Mes = @m ORDER BY cg.Nome, r.Numero DESC;`);
  const linhas = (soHoje ? r.recordset : r.recordsets[2]).map((x) => {
    const d = { parteGeral: c(x.ParteGeral), presidente: c(x.Presidente), dizimoPastor: c(x.DizimoPastor), tesouro: c(x.Tesouro), fundo: c(x.Fundo) };
    return { id: Number(x.RateioRepasseId), congregacao: x.Congregacao, periodo: RP.periodoTexto(iso(x.De), iso(x.Ate)),
      conferido: (emBrasilia(x.AceitoEm) || "").slice(0, 10) || null, rateio: numeroDe(x), rateioDia: iso(x.Dia), ...d, convencao: d.fundo + d.dizimoPastor };
  });
  return { sucesso: true, hoje, mes: soHoje ? agora : iso(r.recordsets[0][0].Mes), meses: soHoje ? [] : r.recordsets[1].map((x) => iso(x.Mes)),
    total: regra.somar(linhas), linhas };
}

module.exports = { paginaUm, ratear, ver, estornar, daCongregacoes, emBrasilia };
