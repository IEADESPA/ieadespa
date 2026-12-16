// shared/finRelatorioMesDb.js (FASE 10, Financeiro, parte 11b, issue #135, 08/12/2026) — as CONSULTAS do RELATÓRIO DO MÊS FECHADO (a aba
// "Relatório do sistema" do Relatório do mês; a rota FinRelatorioMes). Tela aprovada: rodada 37, "r37-relatorio" (08/12/2026: a congregação, a
// área, a Geral e o Conselho Fiscal).
// - O relatório de UMA congregação num mês: o que entrou (os dízimos, a oferta de culto e a voluntária, com quantas folhas), o arrecadado nos
//   repasses, as despesas congregacionais (enquanto não entram no sistema, o fechamento é provisório e elas saem zero), o líquido, a parte da Geral
//   (60% do líquido; saiu do saldo da congregação na Geral quando a Geral aceitou o último repasse) e o resto; os repasses; como fechou (as folhas,
//   o relatório, o Conselho Fiscal com as notas e os votos, a prestação de contas).
// - A LISTA das congregações (a área, a Geral e o Conselho Fiscal): o arrecadado, o líquido, a parte da Geral e quando o relatório fechou; a que
//   não fechou vai com o mês seguinte (a regra 2 de 08/12).
// O mês, sem pedir: o último fechado pelo Conselho Fiscal; senão, o último com algum relatório fechado; senão, o de hoje.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const L = require("./finLancamentos");
const regra = require("./finFechamentoMes");
const { diaEHora } = require("./finAbertura");
const fechamento = require("./finFechamentoMesDb");

const c = (v) => L.centavosDoBanco(v) || 0;
const diaBr = (em) => (em ? diaEHora(em).dia : null);
const diaDe = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const mesSql = (mes) => `${mes}-01`;

/** o mês da tela: o pedido, ou o último fechado pelo Conselho, ou o último com relatório fechado, ou o de hoje */
async function mesPadrao(pedir, pedido, hoje = hojeBrasilia()) {
  if (pedido) return pedido;
  const rod = await fechamento.rodadas(pedir);
  const fechados = [...rod.entries()].filter(([, l]) => regra.estadoDoMes(l).estado === "fechado").map(([m]) => m).sort();
  if (fechados.length) return fechados.pop();
  const x = (await pedir().query(`SELECT TOP 1 CONVERT(char(7), Mes, 126) AS Mes FROM FinRepasses WHERE Ultimo = 1 AND Situacao = N'ACEITO' ORDER BY Mes DESC`)).recordset[0];
  return x ? x.Mes : regra.mesDe(hoje);
}

/** o fechamento do mês pelo Conselho Fiscal (a rodada que vale): o estado, o dia, os votos pelo fechamento, a prestação de contas */
async function doConselho(pedir, mes) {
  const rod = await fechamento.rodadas(pedir);
  const l = rod.get(mes) || [];
  const e = regra.estadoDoMes(l);
  const vigente = l.find((x) => x.id === e.fechamentoId) || null;
  let votos = [];
  if (e.estado === "fechado") {
    votos = (await pedir().input("f", sql.Int, e.fechamentoId).query(`
      SELECT p.Nome FROM FinMesesFechamentoVotos v JOIN MembroReferencia p ON p.MembroId = v.MembroId WHERE v.FechamentoId = @f AND v.Voto = N'FECHAR' ORDER BY v.Em`))
      .recordset.map((x) => x.Nome);
  }
  const fechados = new Set([...rod.entries()].filter(([, x]) => regra.estadoDoMes(x).estado === "fechado").map(([m]) => m));
  return { estado: e.estado, fechadoEm: diaBr(e.fechadoEm), votos, prestacaoEm: vigente ? vigente.prestacaoEm : null, fechamentoId: e.fechamentoId, fechados };
}

/** o relatório de uma congregação num mês (a congregação já conferida no escopo pela rota) */
async function relatorio(pool, { congregacaoId, mes: mesPedido, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const cg = (await pedir().input("c", sql.Int, congregacaoId).query(`
    SELECT c.CongregacaoId, c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @c AND c.Ativa = 1`)).recordset[0];
  if (!cg) return { naoExiste: true };
  const mes = await mesPadrao(pedir, mesPedido, hoje);
  const reps = (await pedir().input("c", sql.Int, congregacaoId).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT RepasseId, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, PrimeiraFolha, UltimaFolha, Ultimo, AceitoEm, ReciboNumero,
           Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio
    FROM FinRepasses WHERE CongregacaoId = @c AND Mes = @ini AND Situacao = N'ACEITO' ORDER BY Numero`)).recordset;
  const ultimo = reps.find((x) => x.Ultimo === true || Number(x.Ultimo) === 1) || null;
  const conta = (await pedir().input("c", sql.Int, congregacaoId).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT SUM(CASE WHEN l.Tipo = N'DIZIMO' THEN 1 ELSE 0 END) AS NDizimos, SUM(CASE WHEN l.Tipo = N'OFERTA_CULTO' THEN 1 ELSE 0 END) AS NCulto,
           SUM(CASE WHEN l.Tipo = N'OFERTA_VOLUNTARIA' OR l.Voluntaria > 0 THEN 1 ELSE 0 END) AS NVoluntaria,
           -- as folhas do mês marcadas "mês posterior" (somam no mês seguinte, noutro repasse)
           (SELECT COUNT(*) FROM FinLancamentos p WHERE p.CongregacaoId = @c AND p.Referente = N'MES_POSTERIOR' AND p.Dia >= @ini AND p.Dia < DATEADD(MONTH, 1, @ini)) AS NPosterior
    FROM FinLancamentos l JOIN FinRepasses r ON r.RepasseId = l.RepasseId WHERE r.CongregacaoId = @c AND r.Mes = @ini AND r.Situacao = N'ACEITO'`)).recordset[0] || {};
  const soma = (k) => reps.reduce((a, x) => a + c(x[k]), 0);
  const primeiras = reps.map((x) => x.PrimeiraFolha).filter((x) => x !== null).map(Number);
  const ultimas = reps.map((x) => x.UltimaFolha).filter((x) => x !== null).map(Number);
  const cons = await doConselho(pedir, mes);
  const notas = await fechamento.lerNotas(pedir, { mes, fechados: cons.fechados, congregacoes: new Set([congregacaoId]), movimentos: false });
  // o relatório que não fechou num mês já fechado pelo Conselho vai com o mês seguinte
  const retrato = (await pedir().input("c", sql.Int, congregacaoId).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT TOP 1 CONVERT(char(7), f.Mes, 126) AS Mes FROM FinMesesRelatorios mr JOIN FinMesesFechamento f ON f.FechamentoId = mr.FechamentoId AND f.ReabertoEm IS NULL
    WHERE mr.CongregacaoId = @c AND mr.Mes = @ini`)).recordset[0];
  const vaiCom = retrato && retrato.Mes !== mes ? retrato.Mes : !ultimo && cons.estado === "fechado" ? regra.proximoMes(mes) : null;
  // #159: o relatório refeito pelas folhas no novo fechamento de um mês reaberto (o último acerto e o retrato dele); o recibo de cada repasse não muda
  const refeito = (await pedir().input("c", sql.Int, congregacaoId).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT TOP 1 a.Dizimos, a.OfertaCulto, a.OfertaVoluntaria, CONVERT(char(10), a.Dia, 126) AS Dia, mr.Arrecadado, mr.Despesas, mr.Liquido, mr.ParteGeral
    FROM FinMesesAcertos a JOIN FinMesesRelatorios mr ON mr.FechamentoId = a.FechamentoId AND mr.CongregacaoId = a.CongregacaoId AND mr.Mes = a.Mes
    WHERE a.CongregacaoId = @c AND a.Mes = @ini ORDER BY a.AcertoId DESC`)).recordset[0] || null;
  const fonte = refeito || ultimo;
  return {
    sucesso: true, hoje, mes, congregacao: { id: Number(cg.CongregacaoId), nome: cg.Nome, area: cg.Area || null },
    repasses: reps.map((x) => ({ numero: Number(x.Numero), de: diaDe(x.De), ate: diaDe(x.Ate), aceitoEm: diaBr(x.AceitoEm),
      recibo: x.ReciboNumero ? String(x.ReciboNumero).padStart(4, "0") : null, valor: c(x.Dizimos) + c(x.OfertaCulto) + c(x.OfertaVoluntaria) })),
    fechou: ultimo ? { dia: diaBr(ultimo.AceitoEm), numero: Number(ultimo.Numero), recibo: ultimo.ReciboNumero ? String(ultimo.ReciboNumero).padStart(4, "0") : null } : null,
    dinheiro: ultimo ? {
      dizimos: refeito ? c(refeito.Dizimos) : soma("Dizimos"), ofertaCulto: refeito ? c(refeito.OfertaCulto) : soma("OfertaCulto"),
      ofertaVoluntaria: refeito ? c(refeito.OfertaVoluntaria) : soma("OfertaVoluntaria"),
      nDizimos: Number(conta.NDizimos) || 0, nCulto: Number(conta.NCulto) || 0, nVoluntaria: Number(conta.NVoluntaria) || 0, nRepasses: reps.length,
      arrecadado: c(fonte.Arrecadado), despesas: c(fonte.Despesas), liquido: c(fonte.Liquido), parteGeral: c(fonte.ParteGeral),
      provisorio: ultimo.FechamentoProvisorio === true || Number(ultimo.FechamentoProvisorio) === 1, refeitoEm: refeito ? refeito.Dia : null } : null,
    folhas: primeiras.length ? { primeira: Math.min(...primeiras), ultima: Math.max(...ultimas), posterior: Number(conta.NPosterior) || 0 } : null,
    conselho: { estado: cons.estado, fechadoEm: cons.fechadoEm, votos: cons.votos, prestacaoEm: cons.prestacaoEm,
      notas: notas.length, travadas: notas.filter((n) => n.estado === "travada").length },
    vaiCom
  };
}

/** a lista das congregações num mês (a área, a Geral, o Conselho Fiscal): congregacoes = [{ id, nome, area }] */
async function lista(pool, { congregacoes, mes: mesPedido, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const mes = await mesPadrao(pedir, mesPedido, hoje);
  const ids = congregacoes.map((x) => x.id);
  const [fech, refeitos] = (await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT CongregacaoId, Arrecadado, Liquido, ParteGeral, AceitoEm FROM FinRepasses
    WHERE Mes = @ini AND Ultimo = 1 AND Situacao = N'ACEITO' AND CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids));
    -- #159: o relatório refeito no novo fechamento de um mês reaberto (o último acerto de cada congregação e o retrato dele)
    SELECT x.CongregacaoId, CONVERT(char(10), x.Dia, 126) AS Dia, mr.Arrecadado, mr.Liquido, mr.ParteGeral
    FROM (SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.CongregacaoId ORDER BY a.AcertoId DESC) AS N FROM FinMesesAcertos a
          WHERE a.Mes = @ini AND a.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))) x
    JOIN FinMesesRelatorios mr ON mr.FechamentoId = x.FechamentoId AND mr.CongregacaoId = x.CongregacaoId AND mr.Mes = x.Mes
    WHERE x.N = 1;`)).recordsets;
  const refeitoDe = new Map(refeitos.map((x) => [Number(x.CongregacaoId), x]));
  const porId = new Map(fech.map((x) => [Number(x.CongregacaoId), refeitoDe.has(Number(x.CongregacaoId))
    ? { ...x, ...refeitoDe.get(Number(x.CongregacaoId)), AceitoEm: x.AceitoEm } : x]));
  const cons = await doConselho(pedir, mes);
  const proximo = regra.proximoMes(mes);
  const itens = congregacoes.map((x) => {
    const f = porId.get(x.id);
    return { id: x.id, nome: x.nome, area: x.area || null, arrecadado: f ? c(f.Arrecadado) : null, liquido: f ? c(f.Liquido) : null,
      parteGeral: f ? c(f.ParteGeral) : null, fechouEm: f ? diaBr(f.AceitoEm) : null, vaiCom: f ? null : proximo, refeitoEm: f && f.Dia ? f.Dia : null };
  });
  const aceitos = itens.map((x) => x.fechouEm).filter(Boolean).sort();
  return {
    sucesso: true, hoje, mes, itens,
    numeros: { fechados: aceitos.length, total: itens.length, ultimoAceito: aceitos.length ? aceitos[aceitos.length - 1] : null,
      vaiCom: itens.filter((x) => !x.fechouEm).map((x) => ({ nome: x.nome, area: x.area })) },
    conselho: { estado: cons.estado, fechadoEm: cons.fechadoEm, prestacaoEm: cons.prestacaoEm }
  };
}

/** o Conselho Fiscal: o mês é o último fechado (o único que reabre)? E o pedido de reabertura que espera */
async function reabrirDoConselho(pool, mes) {
  const pedir = () => pool.request();
  const rod = await fechamento.rodadas(pedir);
  const fechados = [...rod.entries()].filter(([, l]) => regra.estadoDoMes(l).estado === "fechado").map(([m]) => m).sort();
  const ultimo = fechados.pop() || null;
  if (ultimo !== mes) return { podePedir: false, pedido: false };
  const e = regra.estadoDoMes(rod.get(mes));
  const pend = (await pedir().input("f", sql.Int, e.fechamentoId).query(`SELECT COUNT(*) AS N FROM FinMesesReaberturas WHERE FechamentoId = @f AND Situacao = N'PEDIDA'`)).recordset[0];
  return { podePedir: Number(pend.N) === 0, pedido: Number(pend.N) > 0 };
}

module.exports = { mesPadrao, relatorio, lista, reabrirDoConselho };
