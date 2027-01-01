// shared/finFechamentoMesDb.js (FASE 10, Financeiro, parte 11b, issue #135, 08/12/2026) — as CONSULTAS do FECHAMENTO DO MÊS PELO CONSELHO FISCAL
// (migração 215; a regra pura em shared/finFechamentoMes.js, a rota FinFechamento). Telas aprovadas: rodada 28, "r28-fechamento", com o "reabrir"
// da r27, e rodada 37, "r37-relatorio".
// - O PAINEL de cada nível, no mês da auditoria (o mais velho ainda aberto, desde janeiro de 2027; ou o pedido): o Conselho Fiscal (a fila do que
//   espera a conferência dele, os números, o voto final e o último mês fechado), a Tesouraria Geral (todas as notas: corrige o problema e pede a
//   correção da nota travada), a congregação (os repasses dela) e a área (cada congregação dela, em números).
// - As AÇÕES, cada uma numa transação com a trava "fin-fechamento": conferir, responder ao problema, pedir a correção, conferir o pedido, votar o
//   fechamento (com 2 votos, o mês fecha e o retrato dos relatórios fica guardado), a data da prestação de contas, pedir a reabertura, votá-la e
//   registrar a autorização do Ministério (com a maioria e a autorização, o mês reabre).
// As notas: os repasses aceitos (as entradas de cada congregação) e as entradas, as saídas e os estornos (de uma entrada ou de uma saída) da Geral.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { obterTrava } = require("./financeiroSeguro");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const L = require("./finLancamentos");
const regra = require("./finFechamentoMes");
const RT = require("./finRateio");
const RP = require("./finRepasses");
const { diaEHora } = require("./finAbertura");
const { conselheiros } = require("./finAberturaDb");
const saldos = require("./finSaldos");
const saldosDb = require("./finSaldosDb");

const { TRAVA_DO_FECHAMENTO: TRAVA } = require("./finTravaMes");
const { ordemPorNumero } = require("./ordemCongregacoes");
const RX_ATA = /^ata-\d{10,16}-[a-z0-9]{1,16}$/;
const RX_NOTA = /^([RMD])([1-9]\d{0,9})$/;
const TIPO_DA_NOTA = { R: "REPASSE", M: "MOVIMENTO", D: "DESPESA" };
const RX_MES = /^(\d{4})-(0[1-9]|1[0-2])$/;
const c = (v) => L.centavosDoBanco(v) || 0;
const iso = (em) => (em ? new Date(em).toISOString() : null);
const diaDe = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const diaBr = (em) => (em ? diaEHora(em).dia : null);
const mesSql = (mes) => `${mes}-01`;
const ordinal = (n) => `${n}º`;
const ocupado = { sucesso: false, conflito: true, mensagem: "Outro voto está sendo gravado agora. Tente de novo." };

/** "R12" (repasse), "M34" (movimento) ou "D5" (despesa da congregação) → { tipo, id } (null: não é uma nota) */
function lerNota(v) {
  const x = RX_NOTA.exec(String(v || ""));
  return x ? { tipo: TIPO_DA_NOTA[x[1]], id: Number(x[2]) } : null;
}
const lerMes = (v) => (RX_MES.test(String(v || "")) ? String(v) : null);

// ---- os meses ----

/** as rodadas do fechamento de cada mês: Map "AAAA-MM" → [{ id, rodada, prestacaoEm, fechadoEm, reabertoEm }] */
async function rodadas(pedir) {
  const r = await pedir().query(`
    SELECT FechamentoId, CONVERT(char(7), Mes, 126) AS Mes, Rodada, PrestacaoEm, FechadoEm, ReabertoEm FROM FinMesesFechamento ORDER BY Mes, Rodada`);
  const m = new Map();
  for (const x of r.recordset) {
    const l = m.get(x.Mes) || [];
    l.push({ id: Number(x.FechamentoId), rodada: Number(x.Rodada), prestacaoEm: diaDe(x.PrestacaoEm), fechadoEm: iso(x.FechadoEm), reabertoEm: iso(x.ReabertoEm) });
    m.set(x.Mes, l);
  }
  return m;
}
const estadoDe = (rod, mes) => regra.estadoDoMes(rod.get(mes) || []);
function fechadosDe(rod) {
  const s = new Set();
  for (const [mes, l] of rod) if (regra.estadoDoMes(l).estado === "fechado") s.add(mes);
  return s;
}
/** o mês da auditoria: o pedido (de janeiro de 2027 até o de hoje) ou o mais velho ainda aberto */
function mesDaTela(pedido, fechados, hoje) {
  const atual = regra.mesDe(hoje) < regra.PRIMEIRO_MES ? regra.PRIMEIRO_MES : regra.mesDe(hoje);
  if (pedido && pedido >= regra.PRIMEIRO_MES && pedido <= atual) return pedido;
  let m = regra.PRIMEIRO_MES;
  while (fechados.has(m) && m < atual) m = regra.proximoMes(m);
  return m;
}
/** o último mês fechado (o único que se pode reabrir) */
function ultimoFechado(fechados) {
  return [...fechados].sort().pop() || null;
}

/** os meses fechados e o dia (de Brasília) em que o Conselho Fiscal fechou: { "2027-01": "2027-02-17" } (Minhas contribuições, a parte 11a) */
async function fechamentosDosMeses(pedir) {
  const r = await pedir().query(`
    SELECT CONVERT(char(7), Mes, 126) AS Mes, FechadoEm FROM FinMesesFechamento WHERE FechadoEm IS NOT NULL AND ReabertoEm IS NULL`);
  return Object.fromEntries(r.recordset.map((x) => [x.Mes, diaBr(x.FechadoEm)]));
}

// ---- as notas ----

/** as notas do mês da auditoria (com o estado de cada uma). congregacoes: Set dos ids que a pessoa vê (null: todas); movimentos: as da Geral;
 *  despesas: as despesas das congregações que a Geral pagou ou repôs no mês (#218) */
async function lerNotas(pedir, { mes, fechados, congregacoes = null, movimentos = true, despesas = true }) {
  const ini = mesSql(mes);
  const reps = (await pedir().input("ini", sql.Date, ini).query(`
    SELECT r.RepasseId, r.CongregacaoId, cg.Nome AS Congregacao, cg.AreaId, CONVERT(char(7), r.Mes, 126) AS Mes, r.Numero,
           r.Dizimos + r.OfertaCulto + r.OfertaVoluntaria AS Valor, r.MandadoPor, mp.Nome AS MandadoNome, r.MandadoPelaGeral, r.AceitoPor, r.AceitoEm,
           r.ReciboAno, r.ReciboNumero,
           (SELECT TOP 1 CONVERT(char(7), f.Mes, 126) FROM FinMesesRelatorios mr JOIN FinMesesFechamento f ON f.FechamentoId = mr.FechamentoId AND f.ReabertoEm IS NULL
              WHERE mr.CongregacaoId = r.CongregacaoId AND mr.Mes = r.Mes) AS RetratoMes,
           CASE WHEN EXISTS (SELECT 1 FROM FinRepasses u WHERE u.CongregacaoId = r.CongregacaoId AND u.Mes = r.Mes AND u.Ultimo = 1 AND u.Situacao = N'ACEITO')
                THEN 1 ELSE 0 END AS Fechou
    FROM FinRepasses r JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId JOIN MembroReferencia mp ON mp.MembroId = r.MandadoPor
    WHERE r.Situacao = N'ACEITO' AND r.Mes <= @ini AND r.Mes >= DATEADD(MONTH, -12, @ini)`)).recordset
    .map((x) => ({ tipo: "REPASSE", mes: x.Mes, retratoMes: x.RetratoMes, x }))
    .filter((n) => regra.mesDaAuditoria(n, fechados) === mes && (!congregacoes || congregacoes.has(Number(n.x.CongregacaoId))));
  const movs = movimentos ? (await pedir().input("ini", sql.Date, ini).query(`
    SELECT m.MovimentoId, m.Tipo, m.Valor, m.DataMovimento, m.Descricao, m.Categoria, m.ComprovanteNome, m.ComprovanteArquivo, m.CriadoPor, cp.Nome AS CriadoNome,
           COALESCE(d.Nome, g.Nome, cc.Nome) AS Centro, o.Tipo AS TipoOriginal,
           CASE WHEN EXISTS (SELECT 1 FROM FinMovimentosCentro e WHERE e.EstornoDeId = m.MovimentoId) THEN 1 ELSE 0 END AS Estornada
    FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId LEFT JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    LEFT JOIN Congregacoes g ON g.CongregacaoId = cc.CongregacaoId
    JOIN MembroReferencia cp ON cp.MembroId = m.CriadoPor LEFT JOIN FinMovimentosCentro o ON o.MovimentoId = m.EstornoDeId
    WHERE m.DataMovimento >= @ini AND m.DataMovimento < DATEADD(MONTH, 1, @ini)
      AND (m.Tipo IN (N'ENTRADA', N'SAIDA') OR (m.Tipo = N'ESTORNO' AND o.Tipo IN (N'ENTRADA', N'SAIDA')))`)).recordset : [];
  const desp = despesas ? (await pedir().input("ini", sql.Date, ini).query(`
    SELECT d.DespesaId, d.CongregacaoId, cg.Nome AS Congregacao, cg.AreaId, ar.Nome AS Area, t.Nome AS Tipo, d.Detalhe, d.Valor, d.Jeito, d.QuemPaga, d.PelaArea,
           d.PagoDia, d.PagoDe, d.NotaArquivo, d.ComprovanteArquivo, d.CriadoPor, cp.Nome AS CriadoNome, d.DecididoPor, dp.Nome AS DecididoNome, d.DecididoEm,
           d.PresidentePor, d.PagoPor, d.NotaPor
    FROM FinDespesas d JOIN Congregacoes cg ON cg.CongregacaoId = d.CongregacaoId LEFT JOIN Areas ar ON ar.AreaId = cg.AreaId
    JOIN FinDespesaTipos t ON t.TipoId = d.TipoId JOIN MembroReferencia cp ON cp.MembroId = d.CriadoPor LEFT JOIN MembroReferencia dp ON dp.MembroId = d.DecididoPor
    WHERE d.Situacao = N'PAGA' AND d.PagoDia >= @ini AND d.PagoDia < DATEADD(MONTH, 1, @ini)`)).recordset : [];
  const estado = await estadoDasNotas(pedir, { r: reps.map((n) => Number(n.x.RepasseId)), m: movs.map((x) => Number(x.MovimentoId)), d: desp.map((x) => Number(x.DespesaId)) });
  const notas = [
    ...reps.map(({ x }) => {
      const e = estado.get(`R${x.RepasseId}`) || VAZIA;
      const geral = x.MandadoPelaGeral === true || Number(x.MandadoPelaGeral) === 1;
      return { id: `R${x.RepasseId}`, tipo: "REPASSE", tipoMovimento: null, natureza: "entrada", dia: diaBr(x.AceitoEm), mes: x.Mes,
        titulo: `${x.Congregacao} · ${ordinal(Number(x.Numero))} repasse: dízimos e ofertas`, valor: c(x.Valor),
        lancadaPor: { id: Number(x.MandadoPor), nome: x.MandadoNome, de: geral ? "Tesouraria Geral" : `tesouraria de ${x.Congregacao}` },
        lancadoPor: [Number(x.MandadoPor), Number(x.AceitoPor)], centro: x.Congregacao, categoria: null,
        congregacaoId: Number(x.CongregacaoId), areaId: x.AreaId === null ? 0 : Number(x.AreaId), comprovante: false, arquivo: null, estornada: false,
        recibo: x.ReciboNumero ? String(x.ReciboNumero).padStart(4, "0") : null, conta: Number(x.Fechou) === 1, ...e };
    }),
    ...movs.map((x) => {
      const e = estado.get(`M${x.MovimentoId}`) || VAZIA;
      const est = x.Tipo === "ESTORNO";
      const natureza = est ? "estorno" : x.Tipo === "ENTRADA" ? "entrada" : "despesa";
      return { id: `M${x.MovimentoId}`, tipo: "MOVIMENTO", tipoMovimento: x.Tipo, natureza, dia: diaDe(x.DataMovimento), mes,
        titulo: `${x.Centro} · ${est ? `estorno: ${x.Descricao}` : x.Descricao || CATEGORIA[x.Categoria] || "entrada"}`, valor: Math.abs(c(x.Valor)),
        lancadaPor: { id: Number(x.CriadoPor), nome: x.CriadoNome, de: "Tesouraria Geral" }, lancadoPor: [Number(x.CriadoPor)], centro: x.Centro,
        categoria: x.Tipo === "ENTRADA" ? CATEGORIA[x.Categoria] || null : null, congregacaoId: null, areaId: null,
        comprovante: !!x.ComprovanteNome, arquivo: x.ComprovanteArquivo || null, estornada: Number(x.Estornada) === 1, recibo: null, conta: true, ...e };
    }),
    ...desp.map((x) => ({ id: `D${x.DespesaId}`, tipo: "DESPESA", tipoMovimento: null, natureza: "despesa", dia: diaDe(x.PagoDia), mes,
      titulo: regra.tituloDaDespesa({ congregacao: x.Congregacao, tipo: x.Tipo, detalhe: x.Detalhe }), valor: c(x.Valor),
      lancadaPor: { id: Number(x.CriadoPor), nome: x.CriadoNome, de: x.PelaArea && x.Area ? `tesouraria da ${x.Area}` : `tesouraria de ${x.Congregacao}` },
      // quem pôs a mão na despesa (cadastrou, anexou a nota, aceitou, autorizou ou pagou) não confere
      lancadoPor: [x.CriadoPor, x.NotaPor, x.DecididoPor, x.PresidentePor, x.PagoPor].filter(Boolean).map(Number), centro: x.Congregacao, categoria: null,
      congregacaoId: Number(x.CongregacaoId), areaId: x.AreaId === null ? 0 : Number(x.AreaId), comprovante: !!x.ComprovanteArquivo, arquivo: x.ComprovanteArquivo || null,
      estornada: false, recibo: null, conta: true, semNota: !x.NotaArquivo,
      despesa: { congregacao: x.Congregacao, tipo: x.Tipo, detalhe: x.Detalhe, jeito: x.Jeito, quemPaga: x.QuemPaga, de: x.PagoDe, nota: x.NotaArquivo || null,
        aceita: { em: iso(x.DecididoEm), por: x.DecididoNome || null }, caixa: null }, ...(estado.get(`D${x.DespesaId}`) || VAZIA) }))
  ];
  return notas.sort((a, b) => (b.dia || "").localeCompare(a.dia || "") || b.id.localeCompare(a.id));
}
const CATEGORIA = { OFERTA_CULTO: "oferta de culto", MENSALIDADES: "mensalidades", OUTRA: "outra entrada", ANTERIOR: "saldo anterior" };
const VAZIA = { notaId: null, rodada: 1, votos: [], todosVotos: [], respostas: [], correcoes: [], estado: "conferencia", confere: 0, travadaEm: null, problema: null };

/** o estado de cada nota (a rodada, os votos, as respostas e os pedidos de correção): Map "R12"/"M34"/"D5" → {...}. ids: { r, m, d } */
async function estadoDasNotas(pedir, ids) {
  const m = new Map();
  if (!ids.r.length && !ids.m.length && !ids.d.length) return m;
  const filtro = `(n.RepasseId IN (SELECT CAST(value AS INT) FROM OPENJSON(@r)) OR n.MovimentoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@m))
    OR n.DespesaId IN (SELECT CAST(value AS INT) FROM OPENJSON(@d)))`;
  const q = () => pedir().input("r", sql.NVarChar(sql.MAX), JSON.stringify(ids.r)).input("m", sql.NVarChar(sql.MAX), JSON.stringify(ids.m)).input("d", sql.NVarChar(sql.MAX), JSON.stringify(ids.d));
  const notas = (await q().query(`SELECT n.NotaId, n.RepasseId, n.MovimentoId, n.DespesaId, n.Rodada FROM FinNotas n WHERE ${filtro}`)).recordset;
  if (!notas.length) return m;
  const votos = (await q().query(`
    SELECT v.NotaId, v.Rodada, v.MembroId, p.Nome, v.Voto, v.Motivo, v.Em FROM FinNotasVotos v JOIN FinNotas n ON n.NotaId = v.NotaId
    JOIN MembroReferencia p ON p.MembroId = v.MembroId WHERE ${filtro} ORDER BY v.Em`)).recordset;
  const resp = (await q().query(`
    SELECT x.NotaId, x.Rodada, x.Texto, x.Por, p.Nome, x.Em FROM FinNotasRespostas x JOIN FinNotas n ON n.NotaId = x.NotaId
    JOIN MembroReferencia p ON p.MembroId = x.Por WHERE ${filtro} ORDER BY x.Em`)).recordset;
  const corr = (await q().query(`
    SELECT x.CorrecaoId, x.NotaId, x.Antes, x.Depois, x.Justificativa, x.PedidaPor, p.Nome, x.PedidaEm, x.Situacao, x.DecididaEm FROM FinNotasCorrecoes x
    JOIN FinNotas n ON n.NotaId = x.NotaId JOIN MembroReferencia p ON p.MembroId = x.PedidaPor WHERE ${filtro} ORDER BY x.PedidaEm`)).recordset;
  const cvotos = (await q().query(`
    SELECT v.CorrecaoId, v.MembroId, p.Nome, v.Voto, v.Motivo, v.Em FROM FinNotasCorrecoesVotos v JOIN FinNotasCorrecoes x ON x.CorrecaoId = v.CorrecaoId
    JOIN FinNotas n ON n.NotaId = x.NotaId JOIN MembroReferencia p ON p.MembroId = v.MembroId WHERE ${filtro} ORDER BY v.Em`)).recordset;
  for (const n of notas) {
    const id = Number(n.NotaId), rodada = Number(n.Rodada);
    const todosVotos = votos.filter((v) => Number(v.NotaId) === id)
      .map((v) => ({ membro: Number(v.MembroId), nome: v.Nome, voto: v.Voto, motivo: v.Motivo, em: iso(v.Em), rodada: Number(v.Rodada) }));
    const s = regra.situacaoDaNota({ rodada, votos: todosVotos });
    const correcoes = corr.filter((x) => Number(x.NotaId) === id).map((x) => ({ id: Number(x.CorrecaoId), antes: c(x.Antes), depois: c(x.Depois),
      justificativa: x.Justificativa, pedidaPor: { id: Number(x.PedidaPor), nome: x.Nome }, pedidaEm: iso(x.PedidaEm), situacao: x.Situacao,
      decididaEm: iso(x.DecididaEm), votos: cvotos.filter((v) => Number(v.CorrecaoId) === Number(x.CorrecaoId))
        .map((v) => ({ membro: Number(v.MembroId), nome: v.Nome, voto: v.Voto, motivo: v.Motivo, em: iso(v.Em) })) }));
    m.set(n.RepasseId ? `R${n.RepasseId}` : n.MovimentoId ? `M${n.MovimentoId}` : `D${n.DespesaId}`, { notaId: id, rodada, todosVotos, votos: todosVotos.filter((v) => v.rodada === rodada),
      respostas: resp.filter((x) => Number(x.NotaId) === id).map((x) => ({ rodada: Number(x.Rodada), texto: x.Texto, por: { id: Number(x.Por), nome: x.Nome }, em: iso(x.Em) })),
      correcoes, ...s });
  }
  return m;
}

/** a nota para a tela: sem os votos de rodadas passadas (só na trilha), com o que a pessoa pode fazer */
function paraATela(n, { eu, cons, nivel, mesFechado }) {
  const souConselheiro = cons.some((x) => x.id === eu);
  const pedida = n.correcoes.find((x) => x.situacao === "PEDIDA") || null;
  const minhaVez = !mesFechado && souConselheiro && n.estado === "conferencia" && !n.lancadoPor.includes(eu) && !n.votos.some((v) => v.membro === eu);
  return {
    id: n.id, tipo: n.tipo, tipoMovimento: n.tipoMovimento, natureza: n.natureza, dia: n.dia, titulo: n.titulo, valor: n.valor, lancadaPor: n.lancadaPor,
    centro: n.centro, categoria: n.categoria, congregacaoId: n.congregacaoId, comprovante: n.comprovante, arquivo: n.arquivo, estornada: n.estornada, recibo: n.recibo,
    conta: n.conta, estado: n.estado, confere: n.confere, travadaEm: n.travadaEm, problema: n.problema && { ...n.problema, nome: nomeDe(n.problema.membro, cons, n.votos) },
    votos: cons.map((x) => { const v = n.votos.find((y) => y.membro === x.id); return { id: x.id, nome: x.nome, eu: x.id === eu, voto: v ? v.voto : null, em: v ? v.em : null }; }),
    correcao: pedida ? { id: pedida.id, antes: pedida.antes, depois: pedida.depois, aceitas: pedida.votos.filter((v) => v.voto === "ACEITA").length } : null,
    correcoes: n.correcoes.length, despesa: n.despesa || null,
    possoConferir: minhaVez && !n.semNota,
    // a despesa sem a nota fica na fila do conselheiro, esperando a nota chegar (r38)
    esperaNota: minhaVez && !!n.semNota,
    possoResponder: !mesFechado && n.estado === "problema" && (nivel === "geral" || (nivel === "local" && n.tipo === "REPASSE")),
    possoPedirCorrecao: !mesFechado && nivel === "geral" && n.estado === "travada" && n.tipo === "MOVIMENTO" && n.tipoMovimento !== "ESTORNO" && !n.estornada && !pedida
  };
}
const nomeDe = (id, cons, votos) => ((cons.find((x) => x.id === id) || votos.find((v) => v.membro === id) || {}).nome || "Um conselheiro");

/** #159: o relatório de um mês refeito pelas folhas no novo fechamento de um mês reaberto (o último acerto da congregação no mês e o retrato
 *  dele): { Dizimos, OfertaCulto, OfertaVoluntaria, Dia ("AAAA-MM-DD"), Arrecadado, Despesas, Liquido, ParteGeral }; sem refeito, null.
 *  Quem lê: o relatório do mês, a folha do mural e a conferência pública dela (o recibo de cada repasse não muda) */
async function refeitoDoMes(pedir, congregacaoId, mes) {
  return (await pedir().input("c", sql.Int, congregacaoId).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT TOP 1 a.Dizimos, a.OfertaCulto, a.OfertaVoluntaria, CONVERT(char(10), a.Dia, 126) AS Dia, mr.Arrecadado, mr.Despesas, mr.Liquido, mr.ParteGeral
    FROM FinMesesAcertos a JOIN FinMesesRelatorios mr ON mr.FechamentoId = a.FechamentoId AND mr.CongregacaoId = a.CongregacaoId AND mr.Mes = a.Mes
    WHERE a.CongregacaoId = @c AND a.Mes = @ini ORDER BY a.AcertoId DESC`)).recordset[0] || null;
}

/** em cada despesa comum, o caixa da congregação antes e depois dela, como no extrato (r38: "do caixa de Vila Nova (tinha R$ 150,00)") */
async function comOCaixa(pool, notas) {
  const comuns = notas.filter((n) => n.despesa && n.despesa.jeito === "COMUM");
  if (!comuns.length) return;
  const livros = await saldosDb.livros(pool, [...new Set(comuns.map((n) => n.congregacaoId))]);
  const linhas = new Map();
  for (const livro of livros.values()) for (const l of saldos.extrato(livro).linhas) if (l.despesa) linhas.set(l.despesa.id, l);
  for (const n of comuns) {
    const l = linhas.get(Number(n.id.slice(1)));
    if (l) n.despesa.caixa = { antes: l.saldo - l.valor, depois: l.saldo };
  }
}

// ---- o painel ----

/** os relatórios do mês (r28: "44 de 45 · Boa Esperança atrasado"): as congregações ativas e as que fecharam o relatório do mês */
async function relatoriosDoMes(pedir, mes, congregacoes = null) {
  const r = (await pedir().input("ini", sql.Date, mesSql(mes)).query(`
    SELECT cg.CongregacaoId, cg.Nome, cg.AreaId,
           CASE WHEN EXISTS (SELECT 1 FROM FinRepasses u WHERE u.CongregacaoId = cg.CongregacaoId AND u.Mes = @ini AND u.Ultimo = 1 AND u.Situacao = N'ACEITO') THEN 1 ELSE 0 END AS Fechou
    FROM Congregacoes cg WHERE cg.Ativa = 1 ORDER BY ${ordemPorNumero("cg")}`)).recordset.filter((x) => !congregacoes || congregacoes.has(Number(x.CongregacaoId)));
  const faltam = r.filter((x) => Number(x.Fechou) !== 1).map((x) => x.Nome);
  return { total: r.length, fechados: r.length - faltam.length, faltam };
}

/** os votos de uma rodada do fechamento e o que falta (o cartão do voto final) */
async function votosDoFechamento(pedir, fechamentoId) {
  if (!fechamentoId) return [];
  return (await pedir().input("f", sql.Int, fechamentoId).query(`
    SELECT v.MembroId, p.Nome, v.Voto, v.Motivo, v.Em FROM FinMesesFechamentoVotos v JOIN MembroReferencia p ON p.MembroId = v.MembroId
    WHERE v.FechamentoId = @f ORDER BY v.Em`)).recordset.map((v) => ({ membro: Number(v.MembroId), nome: v.Nome, voto: v.Voto, motivo: v.Motivo, em: iso(v.Em) }));
}

/** o pedido de reabertura que espera (ou o último decidido) do mês fechado, com os votos e o Ministério */
async function reaberturaDe(pedir, fechamentoId) {
  if (!fechamentoId) return null;
  const x = (await pedir().input("f", sql.Int, fechamentoId).query(`
    SELECT TOP 1 r.ReaberturaId, r.Motivo, r.PedidaPor, p.Nome, r.PedidaEm, r.MinisterioData, r.AtaNome, r.AtaArquivo, r.MinisterioPor, r.MinisterioEm, r.Situacao, r.DecididaEm
    FROM FinMesesReaberturas r JOIN MembroReferencia p ON p.MembroId = r.PedidaPor WHERE r.FechamentoId = @f ORDER BY r.ReaberturaId DESC`)).recordset[0];
  if (!x) return null;
  const votos = (await pedir().input("id", sql.Int, Number(x.ReaberturaId)).query(`
    SELECT v.MembroId, p.Nome, v.Voto, v.Em FROM FinMesesReaberturaVotos v JOIN MembroReferencia p ON p.MembroId = v.MembroId WHERE v.ReaberturaId = @id ORDER BY v.Em`))
    .recordset.map((v) => ({ membro: Number(v.MembroId), nome: v.Nome, voto: v.Voto, em: iso(v.Em) }));
  return { id: Number(x.ReaberturaId), motivo: x.Motivo, pedidaPor: { id: Number(x.PedidaPor), nome: x.Nome }, pedidaEm: iso(x.PedidaEm), situacao: x.Situacao,
    decididaEm: iso(x.DecididaEm), ministerio: diaDe(x.MinisterioData), ata: x.AtaNome ? { arquivo: x.AtaArquivo } : null, ministerioEm: iso(x.MinisterioEm), votos };
}

/** #159 (o I1 do portão): as folhas corrigidas desde a última reabertura do mês (as dos relatórios daquele fechamento), para quem vota o novo
 *  fechamento: a folha, a congregação, o antes e o depois (o dinheiro; de quem deu, só se o nome mudou), o motivo, quem corrigiu e quando. Sem
 *  reabertura, nenhuma */
async function corrigidasNaReabertura(pedir, rod, mes) {
  const reaberta = (rod.get(mes) || []).filter((x) => x.reabertoEm).sort((a, b) => b.rodada - a.rodada)[0];
  if (!reaberta) return [];
  const r = (await pedir().input("a", sql.Int, reaberta.id).query(`
    SELECT l.Folha, c.Nome AS Congregacao, k.Antes, k.Depois, k.Motivo, k.RegistradoPor, p.Nome AS Por, k.RegistradoEm
    FROM FinMesesFechamento fa
    JOIN FinMesesRelatorios mr ON mr.FechamentoId = fa.FechamentoId
    JOIN FinRepasses r ON r.CongregacaoId = mr.CongregacaoId AND r.Mes = mr.Mes AND r.Situacao = N'ACEITO'
    JOIN FinLancamentos l ON l.RepasseId = r.RepasseId
    JOIN FinLancamentosCorrecoes k ON k.LancamentoId = l.LancamentoId AND k.RegistradoEm >= fa.ReabertoEm
    JOIN Congregacoes c ON c.CongregacaoId = r.CongregacaoId
    LEFT JOIN MembroReferencia p ON p.MembroId = k.RegistradoPor
    WHERE fa.FechamentoId = @a ORDER BY k.RegistradoEm, k.CorrecaoId`)).recordset;
  // o N1 da reconferência (LGPD): quem vota vê o dinheiro de cada lado, não quem deu (nem a ficha nem o nome); só que o nome mudou
  const dinheiro = (l) => ({ tipo: l.tipo, forma: l.forma, valor: l.valor, voluntaria: l.voluntaria });
  return r.map((x) => {
    const antes = JSON.parse(x.Antes), depois = JSON.parse(x.Depois);
    return { folha: Number(x.Folha), congregacao: x.Congregacao, antes: dinheiro(antes), depois: dinheiro(depois),
      mudouQuem: antes.membroId !== depois.membroId || antes.quem !== depois.quem, motivo: x.Motivo, porId: Number(x.RegistradoPor), por: x.Por || null,
      em: iso(x.RegistradoEm) };
  });
}

/** o painel de cada nível. nivel: "conselho" | "geral" | "local" | "area"; congregacoes: os ids que a congregação ou a área vê (Set) */
async function painel(pool, { nivel, eu, congregacoes = null, mes: mesPedido = null, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const rod = await rodadas(pedir);
  const fechados = fechadosDe(rod);
  const mes = mesDaTela(lerMes(mesPedido), fechados, hoje);
  const est = estadoDe(rod, mes);
  const mesFechado = est.estado === "fechado";
  const cons = await conselheiros(pedir, hoje);
  const vendoTudo = nivel === "conselho" || nivel === "geral";
  const brutas = await lerNotas(pedir, { mes, fechados, congregacoes: vendoTudo ? null : congregacoes, movimentos: vendoTudo, despesas: vendoTudo });
  await comOCaixa(pool, brutas);
  const notas = brutas.map((n) => paraATela(n, { eu, cons, nivel, mesFechado }));
  const correcoesPedidas = brutas.flatMap((n) => n.correcoes.filter((x) => x.situacao === "PEDIDA").map((x) => ({ nota: n.id, titulo: n.titulo, ...x,
    possoVotar: cons.some((y) => y.id === eu) && x.pedidaPor.id !== eu && !x.votos.some((v) => v.membro === eu) })));
  const base = { sucesso: true, nivel, hoje, mes, estado: est.estado, fechadoEm: est.fechadoEm, rodada: est.rodada, maioria: regra.MAIORIA, conselheiros: cons,
    souConselheiro: cons.some((x) => x.id === eu), notas, correcoesPedidas };
  if (nivel === "area" || nivel === "local") {
    // o nome no título (r28: "as notas de Vila Nova", "Área 2"): a congregação e a área do alcance
    const lista = [...(congregacoes || [])];
    const nomes = (await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(lista)).query(`
      SELECT cg.CongregacaoId, cg.Nome, cg.Numero, ar.Nome AS Area FROM Congregacoes cg LEFT JOIN Areas ar ON ar.AreaId = cg.AreaId
      WHERE cg.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND cg.Ativa = 1 ORDER BY ${ordemPorNumero("cg")}`)).recordset;
    const areas = [...new Set(nomes.map((x) => x.Area || null))];
    base.area = areas.length === 1 ? areas[0] : null;
    base.congregacao = nivel === "local" && nomes.length === 1 ? nomes[0].Nome : null;
    if (nivel === "area") base.congregacoes = nomes.map((x) => {
      const d = notas.filter((n) => n.congregacaoId === Number(x.CongregacaoId));
      return { id: Number(x.CongregacaoId), nome: x.Nome, numero: x.Numero ?? null, area: x.Area || null, notas: d.length, travadas: d.filter((n) => n.estado === "travada").length,
        conferencia: d.filter((n) => n.estado === "conferencia").length, problema: d.filter((n) => n.estado === "problema").length, correcoes: d.filter((n) => n.correcao).length };
    });
  }
  if (vendoTudo) {
    const f = rod.get(mes) || [];
    const vigente = f.find((x) => x.id === est.fechamentoId) || null;
    const anterior = mes === regra.PRIMEIRO_MES || fechados.has(regra.mesAnterior(mes));
    const rel = await relatoriosDoMes(pedir, mes);
    const lista = regra.listaDoFechamento({ mes, notas: brutas, correcoes: brutas.flatMap((n) => n.correcoes), relatorios: rel });
    const votos = await votosDoFechamento(pedir, est.fechamentoId);
    const corrigidas = await corrigidasNaReabertura(pedir, rod, mes);
    const corrigi = !mesFechado && corrigidas.some((x) => x.porId === eu);
    base.final = { acabou: regra.mesAcabou(mes, hoje), anteriorFechado: anterior, prestacaoEm: vigente ? vigente.prestacaoEm : null, lista,
      votos: cons.map((x) => { const v = votos.find((y) => y.membro === x.id); return { id: x.id, nome: x.nome, eu: x.id === eu, voto: v ? v.voto : null, motivo: v ? v.motivo : null, em: v ? v.em : null }; }),
      possoVotar: !mesFechado && cons.some((x) => x.id === eu) && regra.mesAcabou(mes, hoje) && anterior && !corrigi,
      corrigidas: corrigidas.map(({ porId, ...x }) => x), corrigiNaReabertura: corrigi };
    const ult = ultimoFechado(fechados);
    if (ult) {
      const e = estadoDe(rod, ult);
      base.ultimoFechado = { mes: ult, fechadoEm: e.fechadoEm, reabertura: await reaberturaDe(pedir, e.fechamentoId) };
    } else base.ultimoFechado = null;
  }
  return base;
}

/** uma nota com a trilha (a tela do pedido de correção e a do Conselho que confere o pedido) */
async function nota(pool, { ref, eu, nivel, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const rod = await rodadas(pedir);
  const fechados = fechadosDe(rod);
  const cand = await localizar(pedir, ref, fechados);
  if (!cand) return { naoExiste: true };
  const n = cand.nota;
  const cons = await conselheiros(pedir, hoje);
  const mesFechado = fechados.has(n.mesAuditoria);
  const trilha = [{ em: n.lancadaEm, texto: `${n.lancadaPor.nome} lançou: ${n.valorTexto}`, quem: n.lancadaPor.nome }];
  // a conferência que travou a nota leva a marca (r28: "Sérgio Lopes conferiu. Travada (2 de 3)")
  for (const v of n.todosVotos) {
    const travou = v.voto === "CONFERE" && n.travadaEm && v.em === n.travadaEm;
    trilha.push({ em: v.em, quem: v.nome, texto: v.voto === "CONFERE" ? `${v.nome} conferiu${travou ? ". Travada (2 de 3)" : ""}` : `${v.nome} viu um problema: ${v.motivo}` });
  }
  for (const r of n.respostas) trilha.push({ em: r.em, quem: r.por.nome, texto: `${r.por.nome} corrigiu: ${r.texto}` });
  for (const x of n.correcoes) {
    trilha.push({ em: x.pedidaEm, quem: x.pedidaPor.nome, texto: `${x.pedidaPor.nome} pediu a correção: R$ ${L.reais(x.antes)} → R$ ${L.reais(x.depois)}. Motivo: ${x.justificativa}` });
    for (const v of x.votos) trilha.push({ em: v.em, quem: v.nome, texto: v.voto === "ACEITA" ? `${v.nome} aceitou a correção` : `${v.nome} não aceitou a correção: ${v.motivo}` });
  }
  trilha.sort((a, b) => String(a.em).localeCompare(String(b.em)));
  const pedida = n.correcoes.find((x) => x.situacao === "PEDIDA") || null;
  return { sucesso: true, hoje, mes: n.mesAuditoria, mesFechado, conselheiros: cons, nota: paraATela(n, { eu, cons, nivel, mesFechado }),
    trilha: trilha.map(({ em, quem, texto }) => ({ em, quem, texto })),
    correcao: pedida && { ...pedida, possoVotar: cons.some((y) => y.id === eu) && pedida.pedidaPor.id !== eu && !n.lancadoPor.includes(eu) && !pedida.votos.some((v) => v.membro === eu) && !mesFechado,
      votos: cons.map((x) => { const v = pedida.votos.find((y) => y.membro === x.id); return { id: x.id, nome: x.nome, eu: x.id === eu, voto: v ? v.voto : null, motivo: v ? v.motivo : null, em: v ? v.em : null }; }) } };
}

/** acha uma nota pelo "R12"/"M34"/"D5", com o mês da auditoria dela (null: não existe ou não é nota) */
async function localizar(pedir, ref, fechados) {
  const k = lerNota(ref);
  if (!k) return null;
  let mes, lancadaEm;
  if (k.tipo === "REPASSE") {
    const x = (await pedir().input("id", sql.Int, k.id).query(`
      SELECT CONVERT(char(7), r.Mes, 126) AS Mes, r.MandadoEm, r.AceitoEm,
             (SELECT TOP 1 CONVERT(char(7), f.Mes, 126) FROM FinMesesRelatorios mr JOIN FinMesesFechamento f ON f.FechamentoId = mr.FechamentoId AND f.ReabertoEm IS NULL
                WHERE mr.CongregacaoId = r.CongregacaoId AND mr.Mes = r.Mes) AS RetratoMes
      FROM FinRepasses r WHERE r.RepasseId = @id AND r.Situacao = N'ACEITO'`)).recordset[0];
    if (!x) return null;
    mes = regra.mesDaAuditoria({ tipo: "REPASSE", mes: x.Mes, retratoMes: x.RetratoMes }, fechados);
    lancadaEm = iso(x.MandadoEm);
  } else if (k.tipo === "DESPESA") {
    const x = (await pedir().input("id", sql.Int, k.id).query(`SELECT PagoDia, CriadoEm FROM FinDespesas WHERE DespesaId = @id AND Situacao = N'PAGA'`)).recordset[0];
    if (!x) return null;
    mes = regra.mesDe(diaDe(x.PagoDia));
    lancadaEm = iso(x.CriadoEm);
  } else {
    const x = (await pedir().input("id", sql.Int, k.id).query(`
      SELECT m.DataMovimento, m.CriadoEm FROM FinMovimentosCentro m LEFT JOIN FinMovimentosCentro o ON o.MovimentoId = m.EstornoDeId
      WHERE m.MovimentoId = @id AND (m.Tipo IN (N'ENTRADA', N'SAIDA') OR (m.Tipo = N'ESTORNO' AND o.Tipo IN (N'ENTRADA', N'SAIDA')))`)).recordset[0];
    if (!x) return null;
    mes = regra.mesDe(diaDe(x.DataMovimento));
    lancadaEm = iso(x.CriadoEm);
  }
  const todas = await lerNotas(pedir, { mes, fechados, movimentos: k.tipo === "MOVIMENTO", despesas: k.tipo === "DESPESA" });
  const n = todas.find((y) => y.id === String(ref));
  if (!n) return null;
  return { nota: { ...n, mesAuditoria: mes, lancadaEm, valorTexto: `R$ ${L.reais(n.valor)}` }, chave: k };
}

/** a FinNotas da nota (nasce na primeira ação), travada para a transação */
async function ancora(pedir, k) {
  const col = { REPASSE: "RepasseId", MOVIMENTO: "MovimentoId", DESPESA: "DespesaId" }[k.tipo];
  const x = (await pedir().input("id", sql.Int, k.id).query(`SELECT NotaId, Rodada FROM FinNotas WITH (UPDLOCK, HOLDLOCK) WHERE ${col} = @id`)).recordset[0];
  if (x) return { notaId: Number(x.NotaId), rodada: Number(x.Rodada) };
  const r = await pedir().input("id", sql.Int, k.id).query(`INSERT INTO FinNotas (${col}) OUTPUT INSERTED.NotaId VALUES (@id)`);
  return { notaId: Number(r.recordset[0].NotaId), rodada: 1 };
}

/** abre a transação com a trava do fechamento e devolve o que toda ação precisa */
async function comTrava(pool, fn) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, TRAVA))) return ocupado;
    const r = await fn({ t, pedir });
    ok = !!r && r.sucesso === true;
    return r;
  } finally {
    await fecharTransacao(t, ok);
  }
}
const falha = (v) => ({ sucesso: false, proibido: !!v.proibido, conflito: !!v.conflito, mensagem: v.mensagem });

// ---- as ações ----

/** o conselheiro confere a nota (CONFERE ou PROBLEMA com o motivo) */
async function conferir(pool, { ref, dados, eu }) {
  return comTrava(pool, async ({ t, pedir }) => {
    const cons = await conselheiros(pedir);
    if (!cons.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Só os titulares do Conselho Fiscal conferem as notas." });
    const rod = await rodadas(pedir);
    const fechados = fechadosDe(rod);
    const achada = await localizar(pedir, ref, fechados);
    if (!achada) return { naoExiste: true };
    const n = achada.nota;
    const v = regra.validarConferencia(dados, { nota: n, eu, conselheiros: cons, mesFechado: fechados.has(n.mesAuditoria) });
    if (!v.ok) return falha(v);
    const a = await ancora(pedir, achada.chave);
    await pedir().input("n", sql.Int, a.notaId).input("r", sql.Int, a.rodada).input("m", sql.Int, eu).input("v", sql.NVarChar(8), v.voto)
      .input("motivo", sql.NVarChar(300), v.motivo).query(`INSERT INTO FinNotasVotos (NotaId, Rodada, MembroId, Voto, Motivo) VALUES (@n, @r, @m, @v, @motivo)`);
    const s = regra.situacaoDaNota({ rodada: a.rodada, votos: [...n.votos, { membro: eu, voto: v.voto, motivo: v.motivo, em: new Date().toISOString(), rodada: a.rodada }] });
    await registrarAuditoriaNaTransacao(t, { tabela: "FinNotas", registroId: a.notaId, acao: "FIN_NOTA_CONFERENCIA", usuarioId: eu,
      dadosDepois: { nota: n.id, rodada: a.rodada, voto: v.voto, estado: s.estado } });
    const mensagem = v.voto === "PROBLEMA" ? "Problema anotado: a tesouraria corrige, e a nota volta para a conferência."
      : s.estado === "travada" ? "Conferida: são 2 de 3, a nota travou." : "Conferida. Com mais uma conferência, a nota trava.";
    return { sucesso: true, id: n.id, estado: s.estado, mensagem };
  });
}

/** a tesouraria responde ao problema (a nota volta para a conferência, numa rodada nova). A Geral, em qualquer nota; a congregação, no repasse dela */
async function responder(pool, { ref, dados, eu, nivel, congregacoes = null }) {
  return comTrava(pool, async ({ t, pedir }) => {
    const rod = await rodadas(pedir);
    const fechados = fechadosDe(rod);
    const achada = await localizar(pedir, ref, fechados);
    // a nota de fora do escopo e a que não existe: o mesmo "não existe"
    if (!achada) return { naoExiste: true };
    const n = achada.nota;
    if (nivel !== "geral" && !(nivel === "local" && n.tipo === "REPASSE" && congregacoes && congregacoes.has(n.congregacaoId))) return { naoExiste: true };
    const v = regra.validarResposta(dados, { nota: n, mesFechado: fechados.has(n.mesAuditoria) });
    if (!v.ok) return falha(v);
    const a = await ancora(pedir, achada.chave);
    await pedir().input("n", sql.Int, a.notaId).input("r", sql.Int, a.rodada).input("t", sql.NVarChar(300), v.texto).input("p", sql.Int, eu)
      .query(`INSERT INTO FinNotasRespostas (NotaId, Rodada, Texto, Por) VALUES (@n, @r, @t, @p)`);
    await pedir().input("n", sql.Int, a.notaId).query(`UPDATE FinNotas SET Rodada = Rodada + 1 WHERE NotaId = @n`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinNotas", registroId: a.notaId, acao: "FIN_NOTA_RESPOSTA", usuarioId: eu, dadosDepois: { nota: n.id, rodada: a.rodada + 1 } });
    return { sucesso: true, id: n.id, mensagem: "Corrigido: a nota voltou para a conferência do Conselho Fiscal." };
  });
}

/** a Tesouraria Geral pede a correção do valor de uma nota travada (uma entrada ou uma saída dela) */
async function pedirCorrecao(pool, { ref, dados, eu }) {
  return comTrava(pool, async ({ t, pedir }) => {
    const rod = await rodadas(pedir);
    const fechados = fechadosDe(rod);
    const achada = await localizar(pedir, ref, fechados);
    if (!achada) return { naoExiste: true };
    const n = achada.nota;
    const v = regra.validarPedidoCorrecao(dados, { nota: n, mesFechado: fechados.has(n.mesAuditoria), pendente: n.correcoes.some((x) => x.situacao === "PEDIDA") });
    if (!v.ok) return falha(v);
    const a = await ancora(pedir, achada.chave);
    const r = await pedir().input("n", sql.Int, a.notaId).input("a", sql.Decimal(14, 2), L.decimalDoBanco(v.antes)).input("d", sql.Decimal(14, 2), L.decimalDoBanco(v.depois))
      .input("j", sql.NVarChar(300), v.justificativa).input("p", sql.Int, eu).query(`
        INSERT INTO FinNotasCorrecoes (NotaId, Antes, Depois, Justificativa, PedidaPor) OUTPUT INSERTED.CorrecaoId VALUES (@n, @a, @d, @j, @p)`);
    const id = Number(r.recordset[0].CorrecaoId);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinNotasCorrecoes", registroId: id, acao: "FIN_NOTA_CORRECAO_PEDIDA", usuarioId: eu,
      dadosDepois: { nota: n.id, antes: v.antes, depois: v.depois } });
    return { sucesso: true, id, mensagem: "Pedido mandado ao Conselho Fiscal. Até 2 dos 3 aceitarem, a nota continua com o valor de agora." };
  });
}

/** o conselheiro confere o pedido de correção; com 2 aceites, a própria nota fica corrigida (sem estorno; a trilha guarda o antes) */
async function votarCorrecao(pool, { id, dados, eu }) {
  return comTrava(pool, async ({ t, pedir }) => {
    const cons = await conselheiros(pedir);
    if (!cons.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Só os titulares do Conselho Fiscal conferem o pedido de correção." });
    const x = (await pedir().input("id", sql.Int, id).query(`
      SELECT c.CorrecaoId, c.NotaId, c.Depois, c.PedidaPor, c.Situacao, n.MovimentoId, m.Tipo, m.DataMovimento, m.CriadoPor FROM FinNotasCorrecoes c WITH (UPDLOCK, HOLDLOCK)
      JOIN FinNotas n ON n.NotaId = c.NotaId JOIN FinMovimentosCentro m ON m.MovimentoId = n.MovimentoId WHERE c.CorrecaoId = @id`)).recordset[0];
    if (!x) return { naoExiste: true };
    const votos = (await pedir().input("id", sql.Int, id).query(`SELECT MembroId, Voto FROM FinNotasCorrecoesVotos WHERE CorrecaoId = @id`))
      .recordset.map((v) => ({ membro: Number(v.MembroId), voto: v.Voto }));
    const fechados = fechadosDe(await rodadas(pedir));
    const v = regra.validarVotoCorrecao(dados, { correcao: { situacao: x.Situacao, pedidaPor: Number(x.PedidaPor), lancadoPor: [Number(x.CriadoPor)] }, eu, conselheiros: cons, votos,
      mesFechado: fechados.has(regra.mesDe(diaDe(x.DataMovimento))) });
    if (!v.ok) return falha(v);
    await pedir().input("id", sql.Int, id).input("m", sql.Int, eu).input("v", sql.NVarChar(7), v.voto).input("motivo", sql.NVarChar(300), v.motivo)
      .query(`INSERT INTO FinNotasCorrecoesVotos (CorrecaoId, MembroId, Voto, Motivo) VALUES (@id, @m, @v, @motivo)`);
    const nova = regra.apurarCorrecao([...votos, { membro: eu, voto: v.voto }]);
    if (nova !== "PEDIDA") {
      await pedir().input("id", sql.Int, id).input("s", sql.NVarChar(8), nova).query(`
        UPDATE FinNotasCorrecoes SET Situacao = @s, DecididaEm = SYSUTCDATETIME() WHERE CorrecaoId = @id AND Situacao = N'PEDIDA'`);
      if (nova === "ACEITA") {
        const valor = c(x.Depois);
        await pedir().input("m", sql.Int, Number(x.MovimentoId)).input("v", sql.Decimal(14, 2), L.decimalDoBanco(valor)).query(`
          UPDATE FinMovimentosCentro SET Valor = CASE WHEN Tipo = N'SAIDA' THEN -@v ELSE @v END WHERE MovimentoId = @m AND Tipo IN (N'ENTRADA', N'SAIDA')`);
      }
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "FinNotasCorrecoes", registroId: id, acao: "FIN_NOTA_CORRECAO_VOTO", usuarioId: eu,
      dadosDepois: { voto: v.voto, situacao: nova, movimento: Number(x.MovimentoId) } });
    const mensagem = nova === "ACEITA" ? `Correção aceita (2 de 3): a nota ficou com R$ ${L.reais(c(x.Depois))}. A trilha guarda o valor antigo.`
      : nova === "RECUSADA" ? "Correção não aceita (2 de 3): a nota continua como estava." : "Anotado. Falta mais um conselheiro decidir.";
    return { sucesso: true, id, situacao: nova, mensagem };
  });
}

/** o voto final de um conselheiro (pode mudar enquanto o mês não fecha); com 2 pelo fechamento, o mês fecha e o retrato dos relatórios fica */
async function votarFechamento(pool, { mes: mesPedido, dados, eu, hoje = hojeBrasilia() }) {
  const mes = lerMes(mesPedido);
  return comTrava(pool, async ({ t, pedir }) => {
    const cons = await conselheiros(pedir, hoje);
    if (!cons.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Só os titulares do Conselho Fiscal votam o fechamento do mês." });
    if (!mes || mes < regra.PRIMEIRO_MES) return falha({ mensagem: "Escolha o mês." });
    const rod = await rodadas(pedir);
    const fechados = fechadosDe(rod);
    const est = estadoDe(rod, mes);
    const notas = await lerNotas(pedir, { mes, fechados });
    const rel = await relatoriosDoMes(pedir, mes);
    const lista = regra.listaDoFechamento({ mes, notas, correcoes: notas.flatMap((n) => n.correcoes), relatorios: rel });
    const anterior = mes === regra.PRIMEIRO_MES || fechados.has(regra.mesAnterior(mes));
    const corrigiu = est.estado !== "fechado" && (await corrigidasNaReabertura(pedir, rod, mes)).some((x) => x.porId === eu);
    const v = regra.validarVotoFechamento(dados, { eu, conselheiros: cons, mes, hoje, estado: est.estado, anteriorFechado: anterior, pronto: lista.pronto,
      corrigiuNaReabertura: corrigiu });
    if (!v.ok) return falha(v);
    const f = est.fechamentoId || await novaRodada(pedir, mes, est.rodada);
    await pedir().input("f", sql.Int, f).input("m", sql.Int, eu).input("v", sql.NVarChar(9), v.voto).input("motivo", sql.NVarChar(300), v.motivo).query(`
      MERGE FinMesesFechamentoVotos AS a USING (SELECT @f AS FechamentoId, @m AS MembroId) AS b ON a.FechamentoId = b.FechamentoId AND a.MembroId = b.MembroId
      WHEN MATCHED THEN UPDATE SET Voto = @v, Motivo = @motivo, Em = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (FechamentoId, MembroId, Voto, Motivo) VALUES (@f, @m, @v, @motivo);`);
    const votos = await votosDoFechamento(pedir, f);
    const fecha = regra.apurarFechamento(votos);
    if (fecha) {
      await pedir().input("f", sql.Int, f).query(`UPDATE FinMesesFechamento SET FechadoEm = SYSUTCDATETIME() WHERE FechamentoId = @f AND FechadoEm IS NULL`);
      await pedir().input("f", sql.Int, f).input("ini", sql.Date, mesSql(mes)).query(`
        INSERT INTO FinMesesRelatorios (FechamentoId, RepasseId, CongregacaoId, Mes, Arrecadado, Despesas, Liquido, ParteGeral)
        SELECT @f, r.RepasseId, r.CongregacaoId, r.Mes, r.Arrecadado, r.Despesas, r.Liquido, r.ParteGeral FROM FinRepasses r
        WHERE r.Ultimo = 1 AND r.Situacao = N'ACEITO' AND r.Mes <= @ini
          AND NOT EXISTS (SELECT 1 FROM FinMesesRelatorios mr JOIN FinMesesFechamento x ON x.FechamentoId = mr.FechamentoId AND x.ReabertoEm IS NULL
                          WHERE mr.CongregacaoId = r.CongregacaoId AND mr.Mes = r.Mes AND x.FechamentoId <> @f)`);
    }
    // #159: o fechamento depois de uma reabertura refaz o relatório pelas folhas e acerta a diferença da parte da Geral
    const reaberta = fecha ? (rod.get(mes) || []).filter((x) => x.id !== f && x.reabertoEm).sort((a, b) => b.rodada - a.rodada)[0] : null;
    const acertos = reaberta ? await refazerDepoisDaReabertura(pedir, { f, anterior: reaberta.id, hoje, eu }) : [];
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMesesFechamento", registroId: f, acao: "FIN_MES_VOTO", usuarioId: eu,
      dadosDepois: { mes, voto: v.voto, fechou: fecha, ...(acertos.length ? { acertos } : {}) } });
    const nome = regra.nomeDoMes(mes);
    const mensagem = fecha ? `${nome.charAt(0).toUpperCase()}${nome.slice(1)} fechado pela maioria: nada mais entra nele.`
      : v.voto === "FECHAR" ? "Voto anotado. Com mais um voto pelo fechamento, o mês fecha." : "Anotado, com o motivo.";
    return { sucesso: true, id: f, fechou: fecha, mensagem };
  });
}

// #159 (16/12/2026): no fechamento que vem depois de uma reabertura, o relatório de cada congregação que estava no fechamento reaberto (`anterior`)
// sai refeito pela soma das folhas (a Tesouraria Geral pode ter corrigido alguma), no retrato novo (`f`). O relatório que mudou a parte da Geral,
// ou que teve folha corrigida na reabertura, ganha a linha do acerto (FinMesesAcertos, migração 218), e a diferença sai dos 3 centros da Geral (ou
// entra neles) na proporção do rateio, no dia de hoje (movimentos ACERTO). A despesa fixa que saiu do mês antes de dividir continua (#217); se o mês
// refeito ficou menor que ela, a sobra deixa de estar coberta e espera o próximo repasse. Tudo na transação do voto que fecha. Devolve os acertos (a
// auditoria).
async function refazerDepoisDaReabertura(pedir, { f, anterior, hoje, eu }) {
  const [antigos, somas, corrigidos] = (await pedir().input("a", sql.Int, anterior).query(`
    SELECT mr.CongregacaoId, CONVERT(char(7), mr.Mes, 126) AS Mes, mr.Despesas, mr.ParteGeral, c.Nome
    FROM FinMesesRelatorios mr JOIN Congregacoes c ON c.CongregacaoId = mr.CongregacaoId WHERE mr.FechamentoId = @a;
    SELECT r.CongregacaoId, CONVERT(char(7), r.Mes, 126) AS Mes,
           SUM(CASE WHEN l.Tipo = N'DIZIMO' THEN ISNULL(l.Valor, 0) ELSE 0 END) AS Dizimos,
           SUM(CASE WHEN l.Tipo = N'OFERTA_CULTO' THEN ISNULL(l.Valor, 0) ELSE 0 END) AS OfertaCulto,
           SUM(CASE WHEN l.Tipo IN (N'DIZIMO', N'OFERTA_CULTO') THEN 0 ELSE ISNULL(l.Valor, 0) END + ISNULL(l.Voluntaria, 0)) AS OfertaVoluntaria
    FROM FinMesesRelatorios mr
    JOIN FinRepasses r ON r.CongregacaoId = mr.CongregacaoId AND r.Mes = mr.Mes AND r.Situacao = N'ACEITO'
    JOIN FinLancamentos l ON l.RepasseId = r.RepasseId
    WHERE mr.FechamentoId = @a GROUP BY r.CongregacaoId, r.Mes;
    SELECT DISTINCT r.CongregacaoId, CONVERT(char(7), r.Mes, 126) AS Mes
    FROM FinMesesFechamento fa
    JOIN FinMesesRelatorios mr ON mr.FechamentoId = fa.FechamentoId
    JOIN FinRepasses r ON r.CongregacaoId = mr.CongregacaoId AND r.Mes = mr.Mes AND r.Situacao = N'ACEITO'
    JOIN FinLancamentos l ON l.RepasseId = r.RepasseId
    JOIN FinLancamentosCorrecoes k ON k.LancamentoId = l.LancamentoId AND k.RegistradoEm >= fa.ReabertoEm
    WHERE fa.FechamentoId = @a;`)).recordsets;
  const chave = (x) => `${Number(x.CongregacaoId)}|${x.Mes}`;
  const antigo = antigos.map((x) => ({ congregacaoId: Number(x.CongregacaoId), mes: x.Mes, parteGeral: c(x.ParteGeral), despesas: c(x.Despesas), nome: x.Nome }));
  const porChave = new Map(antigo.map((x) => [chave({ CongregacaoId: x.congregacaoId, Mes: x.mes }), x]));
  const novo = somas.filter((x) => porChave.has(chave(x))).map((x) => ({ congregacaoId: Number(x.CongregacaoId), mes: x.Mes,
    ...regra.relatorioRefeito({ dizimos: c(x.Dizimos), ofertaCulto: c(x.OfertaCulto), ofertaVoluntaria: c(x.OfertaVoluntaria), despesas: porChave.get(chave(x)).despesas }) }));
  if (!novo.length) return [];
  const dec = (v) => L.decimalDoBanco(v);
  // o retrato novo com os números refeitos (o INSERT do voto copiou os do repasse, que o recibo guarda)
  await pedir().input("f", sql.Int, f).input("j", sql.NVarChar(sql.MAX), JSON.stringify(novo.map((x) => ({ c: x.congregacaoId, m: `${x.mes}-01`,
    a: dec(x.arrecadado), d: dec(x.despesas), l: dec(x.liquido), p: dec(x.parteGeral) })))).query(`
    UPDATE mr SET Arrecadado = j.a, Despesas = j.d, Liquido = j.l, ParteGeral = j.p
    FROM FinMesesRelatorios mr JOIN OPENJSON(@j) WITH (c INT '$.c', m DATE '$.m', a DECIMAL(14,2) '$.a', d DECIMAL(14,2) '$.d', l DECIMAL(14,2) '$.l', p DECIMAL(14,2) '$.p') j
      ON mr.CongregacaoId = j.c AND mr.Mes = j.m
    WHERE mr.FechamentoId = @f`);
  const acertos = regra.acertosDaReabertura(antigo, novo, new Set(corrigidos.map(chave)));
  if (!acertos.length) return [];
  const refeito = new Map(novo.map((x) => [`${x.congregacaoId}|${x.mes}`, x]));
  const linhas = acertos.map((a) => ({ ...a, ...refeito.get(`${a.congregacaoId}|${a.mes}`), nome: porChave.get(`${a.congregacaoId}|${a.mes}`).nome }));
  const ins = await pedir().input("f", sql.Int, f).input("dia", sql.Date, hoje).input("j", sql.NVarChar(sql.MAX), JSON.stringify(linhas.map((x) => ({
    c: x.congregacaoId, m: `${x.mes}-01`, dz: dec(x.dizimos), oc: dec(x.ofertaCulto), ov: dec(x.ofertaVoluntaria), pa: dec(x.antes), pd: dec(x.depois), d: dec(x.diferenca), dv: dec(x.volta) })))).query(`
    INSERT INTO FinMesesAcertos (FechamentoId, CongregacaoId, Mes, Dizimos, OfertaCulto, OfertaVoluntaria, ParteAntes, ParteDepois, Diferenca, DespesasVolta, Dia)
    OUTPUT INSERTED.AcertoId, INSERTED.CongregacaoId, CONVERT(char(7), INSERTED.Mes, 126) AS Mes
    SELECT @f, j.c, j.m, j.dz, j.oc, j.ov, j.pa, j.pd, j.d, j.dv, @dia
    FROM OPENJSON(@j) WITH (c INT '$.c', m DATE '$.m', dz DECIMAL(14,2) '$.dz', oc DECIMAL(14,2) '$.oc', ov DECIMAL(14,2) '$.ov',
      pa DECIMAL(14,2) '$.pa', pd DECIMAL(14,2) '$.pd', d DECIMAL(14,2) '$.d', dv DECIMAL(14,2) '$.dv') j`);
  const idDo = new Map(ins.recordset.map((x) => [chave(x), Number(x.AcertoId)]));
  for (const x of linhas.filter((l) => l.volta > 0)) await devolverFixasDoMes(pedir, { ...x, acertoId: idDo.get(`${x.congregacaoId}|${x.mes}`) });
  // a diferença nos 3 centros da Geral (a parte zero não vira movimento: o livro não aceita valor zero)
  const movs = linhas.flatMap((x) => RT.movimentosDoAcerto(x.diferenca).map((m) => ({ cod: m.centro, v: dec(m.valor),
    a: idDo.get(`${x.congregacaoId}|${x.mes}`), d: `Acerto da reabertura de ${regra.nomeDoMes(x.mes)} · ${x.nome}`.slice(0, 300) })));
  if (movs.length) {
    await pedir().input("j", sql.NVarChar(sql.MAX), JSON.stringify(movs)).input("dia", sql.Date, hoje).input("por", sql.Int, eu).query(`
      INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor, AcertoId)
      SELECT cc.CentroCustoId, 'ACERTO', j.v, @dia, j.d, @por, j.a
      FROM OPENJSON(@j) WITH (cod NVARCHAR(40) '$.cod', v DECIMAL(14,2) '$.v', d NVARCHAR(300) '$.d', a INT '$.a') j
      JOIN FinCentrosCusto cc ON cc.Codigo = j.cod`);
  }
  return linhas.map((x) => ({ congregacaoId: x.congregacaoId, mes: x.mes, antes: x.antes, depois: x.depois, diferenca: x.diferenca, ...(x.volta ? { fixasQueVoltam: x.volta } : {}) }));
}

// #217: a sobra das fixas do mês refeito (`volta`) deixa de estar coberta, da última coberta para a primeira, na trava do caixa da congregação (a do
// aceite do repasse e a do pagamento da despesa)
async function devolverFixasDoMes(pedir, { congregacaoId, mes, volta, acertoId }) {
  if (!(await obterTrava(pedir, `fin-despesa-caixa-${congregacaoId}`))) throw new Error("o caixa da congregação está ocupado: o voto se repete");
  const cobertas = (await pedir().input("c", sql.Int, congregacaoId).input("ini", sql.Date, mesSql(mes)).query(`
    SELECT k.DespesaId, SUM(k.Valor) AS Valor, MIN(k.CobertaId) AS Ordem FROM FinDespesasCobertas k
      LEFT JOIN FinRepasses r ON r.RepasseId = k.RepasseId LEFT JOIN FinMesesAcertos a ON a.AcertoId = k.AcertoId
    WHERE ISNULL(r.CongregacaoId, a.CongregacaoId) = @c AND ISNULL(r.Mes, a.Mes) = @ini
    GROUP BY k.DespesaId HAVING SUM(k.Valor) > 0 ORDER BY MIN(k.CobertaId)`)).recordset.map((x) => ({ id: Number(x.DespesaId), valor: c(x.Valor) }));
  const partes = RP.devolverFixas({ volta, cobertas });
  await pedir().input("a", sql.Int, acertoId).input("j", sql.NVarChar(sql.MAX), JSON.stringify(partes.map((p) => ({ d: p.id, v: L.decimalDoBanco(-p.valor) })))).query(`
    INSERT INTO FinDespesasCobertas (DespesaId, AcertoId, Valor)
    SELECT j.d, @a, j.v FROM OPENJSON(@j) WITH (d INT '$.d', v DECIMAL(14,2) '$.v') j`);
}

/** o resto do I1 (a reconferência de 16/12/2026): a correção de uma folha no mês reaberto zera os votos já dados no novo fechamento dele (a rodada
 *  aberta), na transação da correção (`t`, que já tem a trava do fechamento), com a trilha na auditoria: todos votam de novo, vendo a correção.
 *  Devolve quantos votos foram zerados */
async function zerarVotosDoNovoFechamento(t, { mes, folha, eu }) {
  const r = (await pedidoNaTransacao(t).input("ini", sql.Date, mesSql(mes)).query(`
    DELETE v OUTPUT DELETED.FechamentoId, DELETED.MembroId, DELETED.Voto, DELETED.Motivo, DELETED.Em
    FROM FinMesesFechamentoVotos v JOIN FinMesesFechamento f ON f.FechamentoId = v.FechamentoId
    WHERE f.Mes = @ini AND f.FechadoEm IS NULL`)).recordset;
  if (!r.length) return 0;
  const votos = r.map((x) => ({ membro: Number(x.MembroId), voto: x.Voto, motivo: x.Motivo, em: iso(x.Em) }));
  await registrarAuditoriaNaTransacao(t, { tabela: "FinMesesFechamento", registroId: Number(r[0].FechamentoId), acao: "FIN_MES_VOTOS_ZERADOS", usuarioId: eu,
    dadosAntes: { mes, votos }, dadosDepois: { mes, folha, votos: [] } });
  return r.length;
}

async function novaRodada(pedir, mes, rodada) {
  const r = await pedir().input("ini", sql.Date, mesSql(mes)).input("r", sql.Int, rodada).query(`
    INSERT INTO FinMesesFechamento (Mes, Rodada) OUTPUT INSERTED.FechamentoId VALUES (@ini, @r)`);
  return Number(r.recordset[0].FechamentoId);
}

/** a data da prestação de contas do mês (o Conselho Fiscal informa no cartão do voto final, enquanto o mês não fecha) */
async function prestacao(pool, { mes: mesPedido, dados, eu, hoje = hojeBrasilia() }) {
  const mes = lerMes(mesPedido);
  return comTrava(pool, async ({ t, pedir }) => {
    const cons = await conselheiros(pedir, hoje);
    if (!cons.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Quem informa a prestação de contas é o Conselho Fiscal." });
    if (!mes || mes < regra.PRIMEIRO_MES) return falha({ mensagem: "Escolha o mês." });
    const est = estadoDe(await rodadas(pedir), mes);
    if (est.estado === "fechado") return falha({ conflito: true, mensagem: "O mês já foi fechado." });
    const v = regra.validarPrestacao(dados, { mes });
    if (!v.ok) return falha(v);
    const f = est.fechamentoId || await novaRodada(pedir, mes, est.rodada);
    await pedir().input("f", sql.Int, f).input("d", sql.Date, v.dia).query(`UPDATE FinMesesFechamento SET PrestacaoEm = @d WHERE FechamentoId = @f`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMesesFechamento", registroId: f, acao: "FIN_MES_PRESTACAO", usuarioId: eu, dadosDepois: { mes, prestacao: v.dia } });
    return { sucesso: true, id: f, mensagem: "A data da prestação de contas foi anotada." };
  });
}

/** o conselheiro pede a reabertura do último mês fechado, com o motivo */
async function pedirReabertura(pool, { mes: mesPedido, dados, eu }) {
  const mes = lerMes(mesPedido);
  return comTrava(pool, async ({ t, pedir }) => {
    const cons = await conselheiros(pedir);
    if (!cons.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Só os titulares do Conselho Fiscal pedem a reabertura de um mês." });
    if (!mes) return falha({ mensagem: "Escolha o mês." });
    const rod = await rodadas(pedir);
    const fechados = fechadosDe(rod);
    const est = estadoDe(rod, mes);
    const pend = est.fechamentoId ? (await pedir().input("f", sql.Int, est.fechamentoId).query(`
      SELECT COUNT(*) AS N FROM FinMesesReaberturas WITH (UPDLOCK, HOLDLOCK) WHERE FechamentoId = @f AND Situacao = N'PEDIDA'`)).recordset[0].N : 0;
    const v = regra.validarPedidoReabertura(dados, { eu, conselheiros: cons, estado: est.estado, ultimoFechado: ultimoFechado(fechados) === mes, pendente: Number(pend) > 0 });
    if (!v.ok) return falha(v);
    const r = await pedir().input("f", sql.Int, est.fechamentoId).input("m", sql.NVarChar(300), v.motivo).input("p", sql.Int, eu).query(`
      INSERT INTO FinMesesReaberturas (FechamentoId, Motivo, PedidaPor) OUTPUT INSERTED.ReaberturaId VALUES (@f, @m, @p)`);
    const id = Number(r.recordset[0].ReaberturaId);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMesesReaberturas", registroId: id, acao: "FIN_MES_REABERTURA_PEDIDA", usuarioId: eu, dadosDepois: { mes } });
    return { sucesso: true, id, mensagem: "Pedido de reabertura aberto. Reabre com a maioria do Conselho Fiscal e a autorização do Ministério." };
  });
}

/** se o pedido tem a maioria e o Ministério, o mês reabre (a rodada fica reaberta); com a maioria contra, o pedido é negado */
async function apurarEReabrir(pedir, reaberturaId) {
  const x = (await pedir().input("id", sql.Int, reaberturaId).query(`
    SELECT r.FechamentoId, r.MinisterioData, r.Situacao FROM FinMesesReaberturas r WHERE r.ReaberturaId = @id`)).recordset[0];
  const votos = (await pedir().input("id", sql.Int, reaberturaId).query(`SELECT MembroId, Voto FROM FinMesesReaberturaVotos WHERE ReaberturaId = @id`))
    .recordset.map((v) => ({ membro: Number(v.MembroId), voto: v.Voto }));
  const nova = regra.apurarReabertura({ votos, ministerio: diaDe(x.MinisterioData) });
  if (nova === "PEDIDA") return nova;
  await pedir().input("id", sql.Int, reaberturaId).input("s", sql.NVarChar(8), nova).query(`
    UPDATE FinMesesReaberturas SET Situacao = @s, DecididaEm = SYSUTCDATETIME() WHERE ReaberturaId = @id AND Situacao = N'PEDIDA'`);
  if (nova === "REABERTA") {
    await pedir().input("f", sql.Int, Number(x.FechamentoId)).query(`UPDATE FinMesesFechamento SET ReabertoEm = SYSUTCDATETIME() WHERE FechamentoId = @f AND ReabertoEm IS NULL`);
  }
  return nova;
}
const MSG_REABERTURA = {
  REABERTA: "O mês foi reaberto: a maioria do Conselho Fiscal e a autorização do Ministério. Depois da correção, o Conselho fecha de novo, pelo voto.",
  NEGADA: "A maioria votou por não reabrir: o mês continua fechado.",
  PEDIDA: "Anotado. O mês reabre com a maioria do Conselho Fiscal e a autorização do Ministério, com a data."
};

/** o voto da reabertura */
async function votarReabertura(pool, { id, dados, eu }) {
  return comTrava(pool, async ({ t, pedir }) => {
    const cons = await conselheiros(pedir);
    if (!cons.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Só os titulares do Conselho Fiscal votam a reabertura." });
    const x = (await pedir().input("id", sql.Int, id).query(`SELECT Situacao FROM FinMesesReaberturas WITH (UPDLOCK, HOLDLOCK) WHERE ReaberturaId = @id`)).recordset[0];
    if (!x) return { naoExiste: true };
    const votos = (await pedir().input("id", sql.Int, id).query(`SELECT MembroId, Voto FROM FinMesesReaberturaVotos WHERE ReaberturaId = @id`))
      .recordset.map((v) => ({ membro: Number(v.MembroId), voto: v.Voto }));
    const v = regra.validarVotoReabertura(dados, { eu, conselheiros: cons, reabertura: { situacao: x.Situacao }, votos });
    if (!v.ok) return falha(v);
    await pedir().input("id", sql.Int, id).input("m", sql.Int, eu).input("v", sql.NVarChar(7), v.voto)
      .query(`INSERT INTO FinMesesReaberturaVotos (ReaberturaId, MembroId, Voto) VALUES (@id, @m, @v)`);
    const nova = await apurarEReabrir(pedir, id);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMesesReaberturas", registroId: id, acao: "FIN_MES_REABERTURA_VOTO", usuarioId: eu, dadosDepois: { voto: v.voto, situacao: nova } });
    return { sucesso: true, id, situacao: nova, mensagem: MSG_REABERTURA[nova] };
  });
}

/** a autorização do Ministério: a data da reunião e, se houver, a ata (confere antes de guardar a ata e de novo dentro da trava) */
async function ministerio(pool, { id, dados, eu, ata = null, arquivo = null, guardar = null, apagar = null, hoje = hojeBrasilia() }) {
  const ler = async (pedir) => {
    const x = (await pedir().input("id", sql.Int, id).query(`
      SELECT r.Situacao, r.MinisterioData, f.FechadoEm FROM FinMesesReaberturas r JOIN FinMesesFechamento f ON f.FechamentoId = r.FechamentoId WHERE r.ReaberturaId = @id`)).recordset[0];
    return x ? { situacao: x.Situacao, ministerio: diaDe(x.MinisterioData), fechadoNoDia: diaBr(x.FechadoEm) } : null;
  };
  const antes = await ler(() => pool.request());
  const cons0 = await conselheiros(() => pool.request(), hoje);
  if (!cons0.some((x) => x.id === eu)) return falha({ proibido: true, mensagem: "Quem registra a autorização do Ministério é o Conselho Fiscal." });
  if (!antes) return { naoExiste: true };
  const v0 = regra.validarMinisterio(dados, { eu, conselheiros: cons0, hoje, fechadoNoDia: antes.fechadoNoDia, reabertura: antes });
  if (!v0.ok) return falha(v0);
  const nome = ata ? await guardar(ata.buffer, ata.tipo) : null;
  let deuCerto = false;
  try {
    const r = await comTrava(pool, async ({ t, pedir }) => {
      const cons = await conselheiros(pedir, hoje);
      const x = await ler(pedir);
      const v = regra.validarMinisterio(dados, { eu, conselheiros: cons, hoje, fechadoNoDia: x.fechadoNoDia, reabertura: x });
      if (!v.ok) return falha(v);
      await pedir().input("id", sql.Int, id).input("d", sql.Date, v.data).input("p", sql.Int, eu).input("nome", sql.NVarChar(60), nome)
        .input("tipo", sql.NVarChar(40), nome ? ata.tipo : null).input("arq", sql.NVarChar(120), nome ? arquivo : null).query(`
          UPDATE FinMesesReaberturas SET MinisterioData = @d, MinisterioPor = @p, MinisterioEm = SYSUTCDATETIME(), AtaNome = @nome, AtaTipo = @tipo, AtaArquivo = @arq
          WHERE ReaberturaId = @id AND Situacao = N'PEDIDA' AND MinisterioData IS NULL`);
      const nova = await apurarEReabrir(pedir, id);
      await registrarAuditoriaNaTransacao(t, { tabela: "FinMesesReaberturas", registroId: id, acao: "FIN_MES_MINISTERIO", usuarioId: eu,
        dadosDepois: { data: v.data, ata: nome ? arquivo : null, situacao: nova } });
      return { sucesso: true, id, situacao: nova, mensagem: nova === "REABERTA" ? MSG_REABERTURA.REABERTA : "A autorização do Ministério foi registrada, com a data." };
    });
    deuCerto = r.sucesso === true;
    return r;
  } finally {
    if (!deuCerto && nome && apagar) await apagar(nome);
  }
}

/** o endereço assinado da ata do Ministério (só o Conselho Fiscal e a Geral) */
async function ataDaReabertura(pool, id, { urlAssinada }) {
  const l = (await pool.request().input("id", sql.Int, id).query(`SELECT AtaNome, AtaTipo, AtaArquivo FROM FinMesesReaberturas WHERE ReaberturaId = @id`)).recordset[0];
  if (!l || !l.AtaNome || !RX_ATA.test(l.AtaNome)) return { naoExiste: true };
  const url = urlAssinada(l.AtaNome);
  return url ? { sucesso: true, url, tipo: l.AtaTipo, arquivo: l.AtaArquivo } : { naoExiste: true };
}

module.exports = {
  lerNota, lerMes, rodadas, fechamentosDosMeses, lerNotas, relatoriosDoMes, refeitoDoMes, painel, nota,
  conferir, responder, pedirCorrecao, votarCorrecao, votarFechamento, zerarVotosDoNovoFechamento, prestacao, pedirReabertura, votarReabertura, ministerio,
  ataDaReabertura
};
