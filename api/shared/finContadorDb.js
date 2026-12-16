// shared/finContadorDb.js (FASE 10, Financeiro, parte 13, issue #129, 08/12/2026) — as CONSULTAS de "PARA O CONTADOR" (a regra em
// shared/finContador.js; a rota FinContador, financeiro/contador; a migração 216). Tela aprovada: rodada 21, "r21-contador", com as respostas
// dele de 08/12/2026.
// - O ano numa linha: os 12 meses pelo fechamento do Conselho Fiscal, os prazos, o pacote, o escritório e as entregas do ano e do ano passado
//   (a Tesouraria Geral); o que falta de cada congregação (a área) ou da própria (a congregação): os meses que acabaram sem o relatório fechado.
// - O pacote do ano (a Geral): os repasses aceitos e as despesas congregacionais dos meses fechados pelo Conselho Fiscal, os movimentos da Geral
//   nesses meses (as entradas, as saídas, o rateio e os estornos) e o saldo de cada centro antes do ano. Sem nome de membro.
// - Cadastrar o escritório, mandar o pacote (anota "mandado em dd/mm por fulano"; sem e-mail) e anotar a ECD, a ECF e as demonstrações.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const L = require("./finLancamentos");
const regra = require("./finContador");
const fechamento = require("./finFechamentoMesDb");
const estado = require("./finFechamentoMes");
const { diaEHora } = require("./finAbertura");
const centrosRegra = require("./finCentros");
const tesouro = require("./finTesouro");
const { emTransacao } = require("./transacaoCurta");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const c = (v) => L.centavosDoBanco(v) || 0;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const diaBr = (em) => (em ? diaEHora(em).dia : null);
const DO_TESOURO = tesouro.CODIGOS.map((x) => `N'${x}'`).join(", ");

/** os meses fechados pelo Conselho Fiscal (a rodada que vale): Set "AAAA-MM" */
async function mesesFechados(pedir) {
  const rod = await fechamento.rodadas(pedir);
  return new Set([...rod.entries()].filter(([, l]) => estado.estadoDoMes(l).estado === "fechado").map(([m]) => m));
}

/** o ano da tela: os 12 meses, até que mês o pacote está pronto e os anos que a tela oferece */
function oAno(ano, fechados, hoje) {
  const meses = regra.mesesDoAno(ano, fechados, hoje);
  const ate = regra.ateMes(meses);
  const anos = [];
  for (let a = regra.PRIMEIRO_ANO; a <= Math.max(regra.PRIMEIRO_ANO, Number(hoje.slice(0, 4))); a++) anos.push(a);
  return { ano, anos, meses, ateMes: ate, fechados: meses.filter((x) => x.estado === "fechado").length };
}

/** o escritório de agora (a linha mais nova) */
async function escritorio(pedir) {
  const x = (await pedir().query(`SELECT TOP 1 Escritorio, Contador FROM FinContadorEscritorio ORDER BY EscritorioId DESC`)).recordset[0];
  return x ? { escritorio: x.Escritorio, contador: x.Contador || null } : null;
}

/** as entregas de um ano (a mais nova de cada item): { PACOTE: { dia, por, ateMes }, ECD: { dia, por }, ... } */
async function entregas(pedir, ano) {
  const r = (await pedir().input("a", sql.SmallInt, ano).query(`
    SELECT e.Item, e.Dia, e.AteMes, p.Nome FROM FinContadorEntregas e JOIN MembroReferencia p ON p.MembroId = e.RegistradoPor
    WHERE e.Ano = @a AND e.EntregaId = (SELECT MAX(x.EntregaId) FROM FinContadorEntregas x WHERE x.Ano = e.Ano AND x.Item = e.Item)`)).recordset;
  const o = {};
  for (const x of r) o[x.Item] = { dia: iso(x.Dia), por: x.Nome, ...(x.Item === "PACOTE" ? { ateMes: Number(x.AteMes) } : {}) };
  return o;
}

/** os relatórios fechados de cada congregação no ano: Map id → Set "AAAA-MM"; e os repasses aceitos no ano */
async function relatoriosDoAno(pedir, ids, ano) {
  const r = (await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("i", sql.Date, `${ano}-01-01`).input("f", sql.Date, `${ano}-12-01`).query(`
    SELECT CongregacaoId, CONVERT(char(7), Mes, 126) AS Mes, Ultimo FROM FinRepasses
    WHERE Situacao = N'ACEITO' AND Mes BETWEEN @i AND @f AND CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`)).recordset;
  const rel = new Map(ids.map((id) => [id, new Set()]));
  const reps = new Map(ids.map((id) => [id, 0]));
  for (const x of r) {
    const id = Number(x.CongregacaoId);
    reps.set(id, (reps.get(id) || 0) + 1);
    if (x.Ultimo === true || Number(x.Ultimo) === 1) rel.get(id).add(x.Mes);
  }
  return { rel, reps };
}

/** a tela da Tesouraria Geral: o ano numa linha, o pacote, o escritório e as entregas do ano e do ano passado */
async function daGeral(pool, { ano: pedido, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const fechados = await mesesFechados(pedir);
  const ano = pedido || regra.anoPadrao(fechados, hoje);
  const a = oAno(ano, fechados, hoje);
  const ent = await entregas(pedir, ano);
  return { sucesso: true, nivel: "geral", hoje, ...a, prazos: regra.prazos(ano), pacote: regra.situacaoDoPacote(a.ateMes),
    escritorio: await escritorio(pedir), entregas: ent, anoPassado: { ano: ano - 1, entregas: await entregas(pedir, ano - 1) },
    mudouDepoisDoEnvio: await mudouDepoisDoEnvio(pedir, ano, ent.PACOTE) };
}

/** #159 (o M4 do portão): os meses do pacote já mandado (até o mês dele) refeitos no novo fechamento de um mês reaberto DEPOIS do envio:
 *  [{ mes "AAAA-MM", dia }] (o dia do último refeito); sem pacote mandado, nenhum. A hora conta, não só o dia (o N2 da reconferência: o envio e
 *  o novo fechamento no mesmo dia): a hora em que o voto fechou o mês contra a hora em que o último envio foi anotado */
async function mudouDepoisDoEnvio(pedir, ano, pacote) {
  if (!pacote || !pacote.ateMes) return [];
  const r = (await pedir().input("a", sql.SmallInt, ano).input("i", sql.Date, `${ano}-01-01`).input("f", sql.Date, `${ano}-${String(pacote.ateMes).padStart(2, "0")}-01`)
    .query(`
    SELECT CONVERT(char(7), a.Mes, 126) AS Mes, CONVERT(char(10), MAX(a.Dia), 126) AS Dia
    FROM FinMesesAcertos a JOIN FinMesesFechamento f ON f.FechamentoId = a.FechamentoId
    WHERE a.Mes BETWEEN @i AND @f
      AND f.FechadoEm > (SELECT TOP 1 e.RegistradoEm FROM FinContadorEntregas e WHERE e.Ano = @a AND e.Item = N'PACOTE' ORDER BY e.EntregaId DESC)
    GROUP BY a.Mes ORDER BY a.Mes`)).recordset;
  return r.map((x) => ({ mes: x.Mes, dia: x.Dia }));
}

/** a tela da área (a lista das congregações com o que falta de cada uma) e da congregação (o que falta dela) */
async function dasCongregacoes(pool, { congregacoes, ano: pedido, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const fechados = await mesesFechados(pedir);
  const ano = pedido || regra.anoPadrao(fechados, hoje);
  const a = oAno(ano, fechados, hoje);
  const { rel, reps } = await relatoriosDoAno(pedir, congregacoes.map((x) => x.id), ano);
  const itens = congregacoes.map((x) => ({ id: x.id, nome: x.nome, area: x.area || null, repasses: reps.get(x.id) || 0, relatorios: rel.get(x.id).size,
    ...regra.faltasDaCongregacao({ ano, hoje, fechadosConselho: fechados, relatorios: rel.get(x.id) }) }));
  return { sucesso: true, hoje, ...a, prazos: regra.prazos(ano), congregacoes: itens };
}

/** os dados do pacote do ano: só os meses fechados pelo Conselho Fiscal */
async function dadosDoPacote(pedir, ano, fechados) {
  const meses = [...fechados].filter((m) => m.startsWith(`${ano}-`)).sort();
  const vazio = { meses, repasses: [], despesas: [], movimentos: [], centros: [], saldosAntes: new Map(), acertos: [], refeitos: [] };
  if (!meses.length) return vazio;
  const listaMeses = JSON.stringify(meses.map((m) => `${m}-01`));
  const reps = (await pedir().input("m", sql.NVarChar(sql.MAX), listaMeses).query(`
    SELECT r.RepasseId, CONVERT(char(7), r.Mes, 126) AS Mes, r.AceitoEm, c.Nome, r.Numero, r.De, r.Ate, r.ReciboNumero, r.Dizimos, r.OfertaCulto, r.OfertaVoluntaria,
           r.Ultimo, r.Despesas,
           (SELECT TOP 1 CONVERT(char(7), f.Mes, 126) FROM FinMesesRelatorios mr JOIN FinMesesFechamento f ON f.FechamentoId = mr.FechamentoId AND f.ReabertoEm IS NULL
              WHERE mr.CongregacaoId = r.CongregacaoId AND mr.Mes = r.Mes) AS RetratoMes
    FROM FinRepasses r JOIN Congregacoes c ON c.CongregacaoId = r.CongregacaoId
    WHERE r.Situacao = N'ACEITO' AND r.Mes IN (SELECT CAST(value AS DATE) FROM OPENJSON(@m)) ORDER BY r.AceitoEm, r.RepasseId`)).recordset
    // só o que o Conselho Fiscal já fechou: o atrasado e o da congregação que não fechou vão com o fechamento seguinte (A7 do portão de 09/12)
    .filter((x) => regra.repasseNoPacote({ mes: x.Mes, retratoMes: x.RetratoMes }, fechados));
  const repasses = reps.map((x) => ({ id: Number(x.RepasseId), mes: x.Mes, dia: diaBr(x.AceitoEm), congregacao: x.Nome, numero: Number(x.Numero), de: iso(x.De), ate: iso(x.Ate),
    recibo: x.ReciboNumero ? String(x.ReciboNumero).padStart(4, "0") : null, dizimos: c(x.Dizimos), ofertas: c(x.OfertaCulto) + c(x.OfertaVoluntaria) }));
  const despesas = reps.filter((x) => (x.Ultimo === true || Number(x.Ultimo) === 1) && c(x.Despesas) > 0)
    .map((x) => ({ dia: diaBr(x.AceitoEm), congregacao: x.Nome, mes: x.Mes, valor: c(x.Despesas) }));
  // #159: o relatório refeito no novo fechamento de um mês reaberto (cada linha do acerto, com os recibos do mês), dos fechamentos que valem
  const acs = (await pedir().input("m", sql.NVarChar(sql.MAX), listaMeses).input("f", sql.NVarChar(sql.MAX), JSON.stringify([...fechados])).query(`
    SELECT a.AcertoId, a.CongregacaoId, c.Nome, CONVERT(char(7), a.Mes, 126) AS Mes, CONVERT(char(10), a.Dia, 126) AS Dia, a.Dizimos,
           a.OfertaCulto + a.OfertaVoluntaria AS Ofertas,
           (SELECT SUM(r.Dizimos) FROM FinRepasses r WHERE r.CongregacaoId = a.CongregacaoId AND r.Mes = a.Mes AND r.Situacao = N'ACEITO') AS DizimosRecibo,
           (SELECT SUM(r.OfertaCulto + r.OfertaVoluntaria) FROM FinRepasses r WHERE r.CongregacaoId = a.CongregacaoId AND r.Mes = a.Mes AND r.Situacao = N'ACEITO') AS OfertasRecibo
    FROM FinMesesAcertos a JOIN Congregacoes c ON c.CongregacaoId = a.CongregacaoId JOIN FinMesesFechamento f ON f.FechamentoId = a.FechamentoId
    WHERE a.Mes IN (SELECT CAST(value AS DATE) FROM OPENJSON(@m)) AND CONVERT(char(7), f.Mes, 126) IN (SELECT value FROM OPENJSON(@f))`)).recordset;
  const doAcerto = regra.acertosDoPacote(acs.map((x) => ({ id: Number(x.AcertoId), congregacaoId: Number(x.CongregacaoId), congregacao: x.Nome, mes: x.Mes, dia: x.Dia,
    dizimos: c(x.Dizimos), ofertas: c(x.Ofertas), dizimosRecibo: c(x.DizimosRecibo), ofertasRecibo: c(x.OfertasRecibo) })));
  // os movimentos da Geral: os do ano nos meses fechados e o saldo de abertura do ano (sempre no razão)
  const movs = (await pedir().input("m", sql.NVarChar(sql.MAX), JSON.stringify(meses)).input("i", sql.Date, `${ano}-01-01`).input("f", sql.Date, `${ano}-12-31`).query(`
    SELECT m.MovimentoId, m.CentroCustoId, m.Tipo, m.Categoria, m.Valor, m.DataMovimento, m.Descricao, o.Tipo AS EstornoDe,
           COALESCE(d.Nome, cc.Nome) AS Centro, CASE WHEN cc.DepartamentoId IS NOT NULL THEN 'departamentos' WHEN cc.Codigo IN (${DO_TESOURO}) THEN 'tesouro' ELSE 'outro' END AS Grupo
    FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId LEFT JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
      LEFT JOIN FinMovimentosCentro o ON o.MovimentoId = m.EstornoDeId
    WHERE m.DataMovimento BETWEEN @i AND @f
      AND (m.Tipo = 'ABERTURA' OR CONVERT(char(7), m.DataMovimento, 126) IN (SELECT value FROM OPENJSON(@m)))`)).recordset;
  const movimentos = movs.map((x) => {
    const tipo = x.Tipo, cat = tipo === "ENTRADA" ? centrosRegra.linhaDoLivro({ tipo, categoria: x.Categoria, descricao: null }).titulo : null;
    return { id: Number(x.MovimentoId), centroId: Number(x.CentroCustoId), dia: iso(x.DataMovimento), tipo, valor: c(x.Valor), centro: x.Centro, grupo: x.Grupo,
      estornoDe: x.EstornoDe || undefined, descricao: cat ? (x.Descricao ? `${cat}: ${x.Descricao}` : cat) : x.Descricao || null };
  });
  const antes = (await pedir().input("i", sql.Date, `${ano}-01-01`).query(`
    SELECT CentroCustoId, SUM(Valor) AS Saldo FROM FinMovimentosCentro WHERE DataMovimento < @i GROUP BY CentroCustoId`)).recordset;
  const saldosAntes = new Map(antes.map((x) => [Number(x.CentroCustoId), c(x.Saldo)]));
  // os centros com movimento no ano ou saldo antes dele: os da Geral primeiro, depois os departamentos e as secretarias, depois os outros
  const ids = [...new Set([...movimentos.map((x) => x.centroId), ...saldosAntes.keys()])];
  const centros = ids.length ? (await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).query(`
    SELECT cc.CentroCustoId, COALESCE(d.Nome, cc.Nome) AS Nome FROM FinCentrosCusto cc LEFT JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    WHERE cc.CentroCustoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))
    ORDER BY CASE WHEN cc.Codigo IN (${DO_TESOURO}) THEN 0 WHEN cc.DepartamentoId IS NOT NULL THEN 2 ELSE 1 END,
             CASE cc.Codigo ${tesouro.CODIGOS.map((x, i) => `WHEN N'${x}' THEN ${i}`).join(" ")} ELSE 9 END, COALESCE(d.Nome, cc.Nome), cc.CentroCustoId`)).recordset
    .map((x) => ({ id: Number(x.CentroCustoId), nome: x.Nome })) : [];
  return { meses, repasses, despesas, movimentos, centros, saldosAntes, acertos: doAcerto.acertos, refeitos: doAcerto.refeitos };
}

/** o resumo que abre ao mandar (a Geral): o resultado do período e o pacote */
async function resumo(pool, { ano: pedido, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const fechados = await mesesFechados(pedir);
  const ano = pedido || regra.anoPadrao(fechados, hoje);
  const a = oAno(ano, fechados, hoje);
  const d = await dadosDoPacote(pedir, ano, fechados);
  return { sucesso: true, hoje, ...a, mesesDoPacote: d.meses, pacote: regra.situacaoDoPacote(a.ateMes), escritorio: await escritorio(pedir),
    resultado: regra.resultado({ repasses: d.repasses, despesas: d.despesas, movimentos: d.movimentos.filter((x) => x.tipo !== "ABERTURA"), acertos: d.acertos }),
    refeitos: d.refeitos };
}

/** o pacote inteiro para a planilha (a Geral): o livro diário, o razão, os balancetes e o resultado do período */
async function pacote(pool, { ano: pedido, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const fechados = await mesesFechados(pedir);
  const ano = pedido || regra.anoPadrao(fechados, hoje);
  const a = oAno(ano, fechados, hoje);
  const d = await dadosDoPacote(pedir, ano, fechados);
  const doPeriodo = d.movimentos.filter((x) => x.tipo !== "ABERTURA");
  return { sucesso: true, hoje, ...a, mesesDoPacote: d.meses, pacote: regra.situacaoDoPacote(a.ateMes), escritorio: await escritorio(pedir),
    diario: regra.diario({ repasses: d.repasses, despesas: d.despesas, movimentos: d.movimentos, acertos: d.acertos }),
    razao: regra.razao({ centros: d.centros, movimentos: d.movimentos, saldosAntes: d.saldosAntes }),
    balancetes: regra.balancetes({ meses: d.meses, repasses: d.repasses, despesas: d.despesas, movimentos: d.movimentos, centros: d.centros, saldosAntes: d.saldosAntes,
      acertos: d.acertos }),
    resultado: regra.resultado({ repasses: d.repasses, despesas: d.despesas, movimentos: doPeriodo, acertos: d.acertos }), refeitos: d.refeitos };
}

/** mandar o pacote: a Geral baixa a planilha e manda ela mesma; aqui só se anota o dia, quem e até que mês ia */
async function mandar(pool, { ano, por, hoje = hojeBrasilia() }) {
  const pedir = () => pool.request();
  const fechados = await mesesFechados(pedir);
  const a = oAno(ano, fechados, hoje);
  if (!a.ateMes) return { sucesso: false, mensagem: "Nenhum mês deste ano foi fechado pelo Conselho Fiscal: ainda não há pacote para mandar." };
  const v = regra.validarMandar(ano, hoje);
  if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
  await emTransacao(pool, async ({ rq, transacao }) => {
    // a hora do envio carimbada pela consulta, como a do voto que fecha o mês (FechadoEm): o aviso de mandar de novo compara as duas (o N2 da
    // reconferência da #159)
    const id = Number((await rq().input("a", sql.SmallInt, ano).input("d", sql.Date, hoje).input("m", sql.TinyInt, a.ateMes).input("p", sql.Int, por).query(`
      INSERT INTO FinContadorEntregas (Ano, Item, Dia, AteMes, RegistradoPor, RegistradoEm) OUTPUT INSERTED.EntregaId
      VALUES (@a, N'PACOTE', @d, @m, @p, SYSUTCDATETIME())`)).recordset[0].EntregaId);
    await registrarAuditoriaNaTransacao(transacao, { tabela: "FinContadorEntregas", registroId: id, acao: "FIN_CONTADOR_PACOTE", usuarioId: por,
      dadosDepois: { ano, dia: hoje, ateMes: a.ateMes } });
  });
  return { sucesso: true, entrega: (await entregas(pedir, ano)).PACOTE };
}

/** cadastrar (ou trocar) o escritório de contabilidade */
async function cadastrarEscritorio(pool, { dados, por }) {
  const v = regra.validarEscritorio(dados);
  if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
  await emTransacao(pool, async ({ rq, transacao }) => {
    const id = Number((await rq().input("e", sql.NVarChar(120), v.escritorio).input("c", sql.NVarChar(120), v.contador).input("p", sql.Int, por).query(`
      INSERT INTO FinContadorEscritorio (Escritorio, Contador, RegistradoPor) OUTPUT INSERTED.EscritorioId VALUES (@e, @c, @p)`)).recordset[0].EscritorioId);
    await registrarAuditoriaNaTransacao(transacao, { tabela: "FinContadorEscritorio", registroId: id, acao: "FIN_CONTADOR_ESCRITORIO", usuarioId: por,
      dadosDepois: { escritorio: v.escritorio, contador: v.contador } });
  });
  return { sucesso: true, escritorio: { escritorio: v.escritorio, contador: v.contador } };
}

/** anotar o dia em que o contador entregou a ECD, a ECF ou em que as demonstrações foram aprovadas */
async function anotar(pool, { dados, por, hoje = hojeBrasilia() }) {
  const v = regra.validarAnotacao(dados, hoje);
  if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
  await emTransacao(pool, async ({ rq, transacao }) => {
    const id = Number((await rq().input("a", sql.SmallInt, v.ano).input("i", sql.NVarChar(14), v.item).input("d", sql.Date, v.dia).input("p", sql.Int, por).query(`
      INSERT INTO FinContadorEntregas (Ano, Item, Dia, RegistradoPor) OUTPUT INSERTED.EntregaId VALUES (@a, @i, @d, @p)`)).recordset[0].EntregaId);
    await registrarAuditoriaNaTransacao(transacao, { tabela: "FinContadorEntregas", registroId: id, acao: "FIN_CONTADOR_ANOTACAO", usuarioId: por,
      dadosDepois: { ano: v.ano, item: v.item, dia: v.dia } });
  });
  return { sucesso: true, ano: v.ano, entregas: await entregas(() => pool.request(), v.ano) };
}

module.exports = { daGeral, dasCongregacoes, resumo, pacote, mandar, cadastrarEscritorio, anotar };
