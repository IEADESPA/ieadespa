// shared/finCentrosDb.js (FASE 10, Financeiro, issue #86, 03/12/2026) — as CONSULTAS do LIVRO dos centros de custo GERAIS dos DEPARTAMENTOS e das
// SECRETARIAS (migração 212; a regra pura em shared/finCentros.js; a rota FinCentrosCusto, financeiro/centros-custo). Aprovado por ele em 03/12/2026.
//
// - O painel (o r21-tesouro, no mês): cada centro com o saldo (a soma do livro: o saldo de abertura que vale, as entradas, as saídas e os
//   estornos) e o que entrou e saiu no mês (o que foi estornado não conta), e as entradas e as saídas do mês, lado a lado.
// - O livro de um centro (o extrato do r27): da 1ª linha (o saldo de abertura, sempre em primeiro) em diante, com o saldo depois de cada linha, 40
//   por página.
// - Lançar a entrada e a saída (a Tesouraria Geral; a saída sempre com o comprovante, "ccm-…") e estornar (com o motivo, uma vez só: a linha do
//   movimento travada e o índice único da 200).
// Só a Tesouraria Geral lança; o Conselho Fiscal só vê (a rota confere). O que não é centro de departamento ou de secretaria "não existe".
// A parte 9 (o tesouro, issue #126, 08/12/2026): o livro, a saída, o estorno e o comprovante servem também aos 3 centros da Geral (o Presidente, o
// Tesouro Geral e a Convenção), pelo CONJUNTO "tesouro" (a rota FinTesouro): o mesmo código, outros centros e a regra de shared/finTesouro.js. No
// conjunto "tesouro" a linha do rateio não se estorna aqui; a entrada à mão (#339, 31/12/2026) é só o saldo anterior ou outra.
// O conjunto "congregacoes" (#339): a entrada da Geral no caixa de cada congregação, o estorno e o comprovante (a rota FinSaldoCongregacoes). O
// extrato dela é o de shared/finSaldosDb.js, não o livro daqui, e a saída dela é a despesa (#137).
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const L = require("./finLancamentos");
const regra = require("./finCentros");
const tesouro = require("./finTesouro");
const ambiente = require("./ambiente");
const trava = require("./finTravaMes");

const RX_COMPROVANTE = /^ccm-\d{10,16}-[a-z0-9]{1,16}$/;
const POR_PAGINA = 40;
// o painel lista as 20 entradas e as 20 saídas mais novas do mês e diz quantas há; "Ver todas" traz até 1.000 (M5 do portão)
const NO_MES = 20;
const TODAS_NO_MES = 1000;
const c = (v) => L.centavosDoBanco(v) || 0;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
// o centro acompanha o catálogo (M2 do portão, 03/12/2026): o tipo e o "aberto" vêm do catálogo de agora, lidos na hora. A secretaria que virou
// departamento é departamento; a que saiu do catálogo (inativa, ou de outro tipo, como ministério) fecha: o livro e o saldo ficam, e não recebe
// lançamento. O centro fechado à mão (Ativo = 0) também fecha. (cc: FinCentrosCusto; d: Departamentos)
const TIPO_DO_CATALOGO = `CASE d.Tipo WHEN N'DEPARTAMENTO' THEN 'DEPARTAMENTO' WHEN N'SECRETARIA_ADJUNTA' THEN 'SECRETARIA' ELSE cc.Tipo END`;
const ABERTO = `CASE WHEN cc.Ativo = 1 AND d.Ativo = 1 AND d.Tipo IN (N'DEPARTAMENTO', N'SECRETARIA_ADJUNTA') THEN 1 ELSE 0 END`;
// os centros gerais dos departamentos e das secretarias (o nome e a sigla do catálogo, os de agora), na ordem do catálogo
const DOS_DEPARTAMENTOS = `cc.Tipo IN ('DEPARTAMENTO', 'SECRETARIA') AND cc.DepartamentoId IS NOT NULL AND cc.CongregacaoId IS NULL AND cc.AreaId IS NULL`;
// #194: o centro de um departamento numa congregação (o que ficou no local, na conta da igreja); nasce no 1º comprovante conferido (depComprovantesDb.js)
const DOS_LOCAIS = `cc.Tipo IN ('DEPARTAMENTO', 'SECRETARIA') AND cc.DepartamentoId IS NOT NULL AND cc.CongregacaoId IS NOT NULL`;
const ORDEM = `ISNULL(d.Numero, 2147483647), d.Nome, cc.CentroCustoId`;
// o livro começa no saldo de abertura: ele vem antes de tudo, mesmo de uma linha de dia anterior (a homologação aceita o de 2026; I1 do portão). O
// estorno dele fica logo depois dele (#313): o saldo de cada linha de baixo já é o certo
const PRIMEIRO_A_ABERTURA = (t) => `CASE WHEN ${t}.Tipo = 'ABERTURA' OR EXISTS (SELECT 1 FROM FinMovimentosCentro ab WHERE ab.MovimentoId = ${t}.EstornoDeId AND ab.Tipo = 'ABERTURA')
  THEN CAST('19000101' AS DATE) ELSE ${t}.DataMovimento END`;
const ESTORNADO = (col) => `CASE WHEN EXISTS (SELECT 1 FROM FinMovimentosCentro e WHERE e.EstornoDeId = ${col}) THEN 1 ELSE 0 END`;

/** os centros dos departamentos e das secretarias: Map id → { id, tipo, ativo, nome, sigla } (na ordem do catálogo) */
async function centros(pedirSql) {
  const r = await pedirSql().query(`
    SELECT cc.CentroCustoId, ${TIPO_DO_CATALOGO} AS Tipo, ${ABERTO} AS Ativo, d.Nome, d.Sigla
    FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    WHERE ${DOS_DEPARTAMENTOS} ORDER BY ${ORDEM}`);
  return new Map(r.recordset.map((x) => [Number(x.CentroCustoId),
    { id: Number(x.CentroCustoId), tipo: x.Tipo, ativo: x.Ativo === true || Number(x.Ativo) === 1, nome: x.Nome, sigla: x.Sigla }]));
}

// os 3 centros da Geral (a migração 200), na ordem do desenho: o Presidente, o Tesouro Geral e a Convenção
const DO_TESOURO = `cc.Tipo = 'GERAL' AND cc.Codigo IN (${tesouro.CODIGOS.map((x) => `N'${x}'`).join(", ")})`;
const ORDEM_DO_TESOURO = `CASE cc.Codigo ${tesouro.CODIGOS.map((x, i) => `WHEN N'${x}' THEN ${i}`).join(" ")} END`;
/** os centros do tesouro: Map id → { id, tipo: "GERAL", codigo, ativo, nome } */
async function centrosDoTesouro(pedirSql) {
  const r = await pedirSql().query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Tipo, cc.Ativo, cc.Nome FROM FinCentrosCusto cc WHERE ${DO_TESOURO} ORDER BY ${ORDEM_DO_TESOURO}`);
  return new Map(r.recordset.map((x) => [Number(x.CentroCustoId),
    { id: Number(x.CentroCustoId), tipo: x.Tipo, codigo: x.Codigo, ativo: x.Ativo === true || Number(x.Ativo) === 1, nome: x.Nome }]));
}

const DAS_CONGREGACOES = `cc.Tipo = 'CONGREGACAO' AND cc.CongregacaoId IS NOT NULL`;
/** os centros das congregações: Map id → { id, tipo: "CONGREGACAO", ativo, nome, congregacaoId } (a congregação desativada não recebe) */
async function centrosDasCongregacoes(pedirSql) {
  const r = await pedirSql().query(`
    SELECT cc.CentroCustoId, cc.Tipo, cc.Ativo, g.Ativa, g.Nome, g.CongregacaoId FROM FinCentrosCusto cc JOIN Congregacoes g ON g.CongregacaoId = cc.CongregacaoId
    WHERE ${DAS_CONGREGACOES}`);
  return new Map(r.recordset.map((x) => [Number(x.CentroCustoId),
    { id: Number(x.CentroCustoId), tipo: x.Tipo, ativo: Number(x.Ativo) === 1 && Number(x.Ativa) === 1, nome: x.Nome, congregacaoId: Number(x.CongregacaoId) }]));
}

/** os três conjuntos de centros: o filtro (cc: FinCentrosCusto), a lista, o nome na tela, a regra e o "livro de quem" das mensagens
 *  ("livro de UMADESPA", "livro do Tesouro Geral", "caixa de Vila Nova") */
const CONJUNTOS = {
  departamentos: { onde: DOS_DEPARTAMENTOS, centros, nomeDoCentro: regra.nomeDoCentro, validarEntrada: regra.validarEntrada, validarSaida: regra.validarSaida,
    validarEstorno: regra.validarEstorno, livroDe: (x) => `livro de ${x.nome}` },
  // só o estorno: a entrada do local vem sempre do comprovante do relatório (#194)
  locais: { onde: DOS_LOCAIS, validarEstorno: regra.validarEstorno, livroDe: (x) => `livro de ${x.nome}` },
  tesouro: { onde: DO_TESOURO, centros: centrosDoTesouro, nomeDoCentro: tesouro.nomeDoCentro, validarEntrada: tesouro.validarEntrada, validarSaida: tesouro.validarSaida,
    validarEstorno: tesouro.validarEstorno, livroDe: (x) => `livro ${tesouro.doCentro(x.codigo)}` },
  congregacoes: { onde: DAS_CONGREGACOES, centros: centrosDasCongregacoes, validarEntrada: regra.validarEntradaDaCongregacao, validarSaida: null,
    validarEstorno: regra.validarEstorno, livroDe: (x) => `caixa de ${x.nome}` }
};
const conjuntoDe = (nome) => {
  const x = CONJUNTOS[nome];
  if (!x) throw new Error(`conjunto de centros desconhecido: ${nome}`);
  return x;
};

const linhaDoMes = (x) => ({ id: Number(x.MovimentoId), centro: Number(x.CentroCustoId), centroNome: x.Nome, dia: iso(x.DataMovimento),
  ...regra.linhaDoLivro({ tipo: x.Tipo, categoria: x.Categoria, descricao: x.Descricao }), valor: c(x.Valor), estornado: Number(x.Estornado) === 1 });

/** o painel do mês de hoje: os 3 números, cada centro e as entradas e as saídas do mês (as 20 mais novas de cada; todas: até 1.000) e quantas são.
 *  Os números somam TODOS os centros, abertos e fechados, como o r26 (M3 do portão): o fechado com saldo (ou com movimento no mês) fica na lista,
 *  marcado "fechado"; o fechado sem nada some */
async function painel(pool, { todas = false } = {}) {
  const hoje = hojeBrasilia(), mes = L.mesDe(hoje), fim = L.mesSeguinte(mes);
  // #339: o saldo anterior está no saldo, e não no que entrou no mês
  const doMes = (tipo) => `FROM FinMovimentosCentro m WHERE m.CentroCustoId = cc.CentroCustoId AND ${tipo}
              AND m.DataMovimento >= @ini AND m.DataMovimento < @fim AND ${ESTORNADO("m.MovimentoId")} = 0`;
  const ENTROU = doMes("m.Tipo = 'ENTRADA' AND m.Categoria <> 'ANTERIOR'"), SAIU = doMes("m.Tipo = 'SAIDA'");
  const r = await pool.request().input("ini", sql.Date, mes).input("fim", sql.Date, fim).input("n", sql.Int, todas ? TODAS_NO_MES : NO_MES).query(`
    SELECT cc.CentroCustoId, ${TIPO_DO_CATALOGO} AS Tipo, ${ABERTO} AS Ativo, d.Nome, d.Sigla,
           (SELECT SUM(m.Valor) FROM FinMovimentosCentro m WHERE m.CentroCustoId = cc.CentroCustoId) AS Saldo,
           (SELECT SUM(m.Valor) ${ENTROU}) AS Entrou, (SELECT COUNT(*) ${ENTROU}) AS NEntradas,
           (SELECT COUNT(*) ${doMes("m.Categoria = 'ANTERIOR'")}) AS NAnteriores,
           (SELECT -SUM(m.Valor) ${SAIU}) AS Saiu, (SELECT COUNT(*) ${SAIU}) AS NSaidas
    FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    WHERE ${DOS_DEPARTAMENTOS} ORDER BY ${ORDEM};
    SELECT TOP (@n) m.MovimentoId, m.CentroCustoId, m.Tipo, m.Categoria, m.Valor, m.DataMovimento, m.Descricao, d.Nome, ${ESTORNADO("m.MovimentoId")} AS Estornado
      FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
      WHERE ${DOS_DEPARTAMENTOS} AND m.Tipo = 'ENTRADA' AND m.DataMovimento >= @ini AND m.DataMovimento < @fim
      ORDER BY m.DataMovimento DESC, m.MovimentoId DESC;
    SELECT TOP (@n) m.MovimentoId, m.CentroCustoId, m.Tipo, m.Categoria, m.Valor, m.DataMovimento, m.Descricao, d.Nome, ${ESTORNADO("m.MovimentoId")} AS Estornado
      FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
      WHERE ${DOS_DEPARTAMENTOS} AND m.Tipo = 'SAIDA' AND m.DataMovimento >= @ini AND m.DataMovimento < @fim
      ORDER BY m.DataMovimento DESC, m.MovimentoId DESC;
    SELECT SUM(CASE WHEN m.Tipo = 'ENTRADA' THEN 1 ELSE 0 END) AS Entradas, SUM(CASE WHEN m.Tipo = 'SAIDA' THEN 1 ELSE 0 END) AS Saidas
      FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      WHERE ${DOS_DEPARTAMENTOS} AND m.Tipo IN ('ENTRADA', 'SAIDA') AND m.DataMovimento >= @ini AND m.DataMovimento < @fim`);
  const [linhas, entradas, saidas, [quantas]] = r.recordsets;
  const lista = linhas.map((x) => {
    const ativo = x.Ativo === true || Number(x.Ativo) === 1;
    return { id: Number(x.CentroCustoId), tipo: x.Tipo, ativo, ...regra.nomeDoCentro({ nome: x.Nome, sigla: x.Sigla, tipo: x.Tipo, ativo }),
      saldo: c(x.Saldo), entrou: c(x.Entrou), saiu: c(x.Saiu), nEntradas: Number(x.NEntradas) || 0, nSaidas: Number(x.NSaidas) || 0 };
  }).filter((x) => x.ativo || x.saldo !== 0 || x.nEntradas || x.nSaidas);
  const soma = (f) => lista.reduce((t, x) => t + f(x), 0);
  return {
    sucesso: true, hoje, mes, categorias: regra.CATEGORIAS.map(([chave, nome]) => ({ chave, nome })),
    numeros: regra.numerosDoPainel({ saldo: soma((x) => x.saldo), entrou: soma((x) => x.entrou), saiu: soma((x) => x.saiu),
      nEntradas: soma((x) => x.nEntradas), nSaidas: soma((x) => x.nSaidas), mes, anteriores: linhas.some((x) => Number(x.NAnteriores) > 0) }),
    centros: lista, entradas: entradas.map(linhaDoMes), saidas: saidas.map(linhaDoMes),
    totais: { entradas: Number(quantas && quantas.Entradas) || 0, saidas: Number(quantas && quantas.Saidas) || 0 }
  };
}

/** o saldo anterior que vale no centro (#339): o último lançado e não estornado, { dia, valor }, ou null. O saldo antigo (o
 *  movimento ABERTURA, que a tela também chama de saldo anterior) conta. Outro não é travado: a tela só avisa */
async function saldoAnterior(pool, centroId) {
  const x = (await pool.request().input("cc", sql.Int, centroId).query(`
    SELECT TOP 1 m.DataMovimento, m.Valor FROM FinMovimentosCentro m
    WHERE m.CentroCustoId = @cc AND (m.Tipo = 'ABERTURA' OR (m.Tipo = 'ENTRADA' AND m.Categoria = 'ANTERIOR')) AND ${ESTORNADO("m.MovimentoId")} = 0 ORDER BY m.MovimentoId DESC`)).recordset[0];
  return x ? { dia: iso(x.DataMovimento), valor: c(x.Valor) } : null;
}

/** o livro de um centro (null: não é centro do conjunto): a página pedida (sem página: a última, a de agora). lanca: quem pediu
 *  lança e estorna; quem só vê e o Conselho Fiscal não recebem a linha como estornável */
async function livro(pool, centroId, paginaPedida, conjunto = "departamentos", { lanca = false } = {}) {
  const cj = conjuntoDe(conjunto);
  const cs = await cj.centros(() => pool.request());
  const centro = cs.get(centroId);
  if (!centro) return { naoExiste: true };
  const tot = (await pool.request().input("cc", sql.Int, centroId).query(`
    SELECT COUNT(*) AS N, SUM(Valor) AS Saldo FROM FinMovimentosCentro WHERE CentroCustoId = @cc`)).recordset[0];
  const total = Number(tot.N) || 0, paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const pagina = Number.isInteger(paginaPedida) && paginaPedida >= 1 && paginaPedida <= paginas ? paginaPedida : paginas;
  const r = await pool.request().input("cc", sql.Int, centroId).input("pular", sql.Int, (pagina - 1) * POR_PAGINA).input("n", sql.Int, POR_PAGINA).query(`
    SELECT x.MovimentoId, x.Tipo, x.Categoria, x.Valor, x.DataMovimento, x.Descricao, x.EstornoDeId, x.ComprovanteArquivo, x.SaldoDepois, x.Estornado
    FROM (SELECT m.*, SUM(m.Valor) OVER (ORDER BY ${PRIMEIRO_A_ABERTURA("m")}, m.MovimentoId ROWS UNBOUNDED PRECEDING) AS SaldoDepois,
                 ${ESTORNADO("m.MovimentoId")} AS Estornado
          FROM FinMovimentosCentro m WHERE m.CentroCustoId = @cc) x
    ORDER BY ${PRIMEIRO_A_ABERTURA("x")}, x.MovimentoId OFFSET @pular ROWS FETCH NEXT @n ROWS ONLY`);
  return {
    sucesso: true, hoje: hojeBrasilia(), centro: { id: centro.id, tipo: centro.tipo, ativo: centro.ativo, ...cj.nomeDoCentro(centro) },
    saldo: c(tot.Saldo), pagina, paginas, total, anterior: await saldoAnterior(pool, centroId),
    linhas: r.recordset.map((x) => ({ id: Number(x.MovimentoId), dia: iso(x.DataMovimento), tipo: x.Tipo,
      ...regra.linhaDoLivro({ tipo: x.Tipo, categoria: x.Categoria, descricao: x.Descricao }), valor: c(x.Valor), saldo: c(x.SaldoDepois),
      arquivo: x.ComprovanteArquivo || null, estornado: Number(x.Estornado) === 1, estornoDe: x.EstornoDeId ? Number(x.EstornoDeId) : null,
      estornavel: lanca && (x.Tipo === "ENTRADA" || x.Tipo === "SAIDA") && Number(x.Estornado) !== 1 }))
  };
}

const MSG = {
  ENTRADA: (livro) => `Entrada lançada no ${livro}.`,
  SAIDA: (livro) => `Saída lançada no ${livro}.`
};

// a parte 11b (#135): a trava do fechamento do mês
const MSG_MES_FECHADO = "Este mês já foi fechado pelo Conselho Fiscal: nada mais entra nele. Lance com um dia do mês aberto.";
const MSG_NOTA_TRAVADA = "Esta nota foi conferida pelo Conselho Fiscal e está travada: peça a correção no Fechamento do mês.";

/** lançar a entrada ou a saída: confere antes de guardar o comprovante (nada sobe com o pedido errado) e de novo dentro da transação */
async function lancar(pool, tipo, { dados, por, comprovante, arquivo, guardar, apagar }, conjunto = "departamentos") {
  const cj = conjuntoDe(conjunto);
  const regraDoTipo = tipo === "ENTRADA" ? cj.validarEntrada : cj.validarSaida;
  if (!regraDoTipo) throw new Error(`o conjunto ${conjunto} não aceita ${tipo}`);
  // o de 2026 só vale na homologação, antes da virada (I1 do portão); na produção, nunca
  const homologacao = await ambiente.ehHomologacao(pool);
  const validar = (cs) => regraDoTipo(dados, { centros: cs, hoje: hojeBrasilia(), homologacao });
  const antes = validar(await cj.centros(() => pool.request()));
  if (!antes.ok) return { sucesso: false, mensagem: antes.mensagem };
  const nome = comprovante ? await guardar(comprovante.buffer, comprovante.tipo) : null;
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    const cs = await cj.centros(pedir);
    const v = validar(cs);
    if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
    // a parte 11b (#135): o mês fechado pelo Conselho Fiscal não recebe mais nada. A trava do fechamento antes de olhar o mês: o voto que fecha
    // (finFechamentoMesDb) pega a mesma, e o lançar espera ele gravar (A1 do portão de 09/12)
    if (!(await trava.pegarTravaDoFechamento(pedir))) return { sucesso: false, conflito: true, mensagem: trava.OCUPADO };
    if (await trava.mesFechadoNoDia(pedir, v.dia)) return { sucesso: false, conflito: true, mensagem: MSG_MES_FECHADO };
    const r = await pedir().input("cc", sql.Int, v.centro).input("tipo", sql.NVarChar(12), tipo).input("v", sql.Decimal(14, 2), L.decimalDoBanco(Math.abs(v.valor)))
      .input("d", sql.Date, v.dia).input("desc", sql.NVarChar(300), v.descricao).input("cat", sql.NVarChar(12), tipo === "ENTRADA" ? v.categoria : null)
      .input("nome", sql.NVarChar(60), nome).input("ctipo", sql.NVarChar(40), nome ? comprovante.tipo : null).input("arq", sql.NVarChar(120), nome ? arquivo : null)
      .input("por", sql.Int, por).query(`
        INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, Categoria, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, CriadoPor)
        OUTPUT INSERTED.MovimentoId
        VALUES (@cc, @tipo, CASE WHEN @tipo = N'SAIDA' THEN -@v ELSE @v END, @d, @desc, @cat, @nome, @ctipo, @arq, @por)`);
    const id = Number(r.recordset[0].MovimentoId);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMovimentosCentro", registroId: id, acao: tipo === "ENTRADA" ? "FIN_CENTRO_ENTRADA" : "FIN_CENTRO_SAIDA",
      usuarioId: por, dadosDepois: { centro: v.centro, valor: v.valor, dia: v.dia, categoria: v.categoria || null, arquivo: nome ? arquivo : null } });
    ok = true;
    return { sucesso: true, id, mensagem: MSG[tipo](cj.livroDe(cs.get(v.centro))) };
  } finally {
    await fecharTransacao(t, ok);
    if (!ok && nome) await apagar(nome);
  }
}

/** o movimento contrário de `de`, hoje, com o motivo (também o do saldo de abertura, finAberturaDb). Devolve o id dele */
async function gravarEstorno(pedir, { centro, de, valor, motivo, por }) {
  const r = await pedir().input("cc", sql.Int, centro).input("v", sql.Decimal(14, 2), L.decimalDoBanco(Math.abs(valor))).input("neg", sql.Bit, valor < 0)
    .input("d", sql.Date, hojeBrasilia()).input("motivo", sql.NVarChar(300), motivo).input("de", sql.Int, de).input("por", sql.Int, por).query(`
      INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, EstornoDeId, CriadoPor)
      OUTPUT INSERTED.MovimentoId VALUES (@cc, 'ESTORNO', CASE WHEN @neg = 1 THEN -@v ELSE @v END, @d, @motivo, @de, @por)`);
  return Number(r.recordset[0].MovimentoId);
}

/** estornar uma entrada ou uma saída de um centro do conjunto: a linha travada, o movimento contrário com o motivo, hoje */
async function estornar(pool, { id, dados, por }, conjunto = "departamentos") {
  const cj = conjuntoDe(conjunto);
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    // a trava do fechamento primeiro (a mesma do conferir que trava a nota; A1 do portão de 09/12)
    if (!(await trava.pegarTravaDoFechamento(pedir))) return { sucesso: false, conflito: true, mensagem: trava.OCUPADO };
    const m = (await pedir().input("id", sql.Int, id).query(`
      SELECT m.MovimentoId, m.CentroCustoId, m.Tipo, m.Valor, COALESCE(d.Nome, g.Nome, cc.Nome) AS Nome, cc.Codigo,
             CASE WHEN EXISTS (SELECT 1 FROM FinMovimentosCentro e WITH (UPDLOCK, HOLDLOCK) WHERE e.EstornoDeId = m.MovimentoId) THEN 1 ELSE 0 END AS Estornado
      FROM FinMovimentosCentro m WITH (UPDLOCK, HOLDLOCK) JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      LEFT JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId LEFT JOIN Congregacoes g ON g.CongregacaoId = cc.CongregacaoId
      WHERE m.MovimentoId = @id AND ${cj.onde}`)).recordset[0];
    const v = cj.validarEstorno(dados, { movimento: m ? { id: Number(m.MovimentoId), tipo: m.Tipo, valor: c(m.Valor), estornado: Number(m.Estornado) === 1 } : null });
    if (v.naoExiste) return { naoExiste: true };
    if (!v.ok) return { sucesso: false, conflito: !!v.conflito, mensagem: v.mensagem };
    // a parte 11b (#135): a nota travada pelo Conselho Fiscal (2 de 3) só muda pelo pedido de correção
    if (await trava.movimentoTravado(pedir, id)) return { sucesso: false, conflito: true, mensagem: MSG_NOTA_TRAVADA };
    const novo = await gravarEstorno(pedir, { centro: Number(m.CentroCustoId), de: id, valor: v.valor, motivo: v.motivo, por });
    // #194: a entrada veio do comprovante de um relatório? Ele volta à fila da Tesouraria Geral, com o valor
    await pedir().input("de", sql.Int, id).query(`UPDATE DepComprovantes SET Situacao = 'PENDENTE', MovimentoId = NULL WHERE MovimentoId = @de`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMovimentosCentro", registroId: novo, acao: "FIN_CENTRO_ESTORNO", usuarioId: por,
      dadosDepois: { estornoDe: id, centro: Number(m.CentroCustoId), valor: v.valor, motivo: v.motivo } });
    ok = true;
    return { sucesso: true, id: novo, mensagem: `Estornado no ${cj.livroDe({ nome: m.Nome, codigo: m.Codigo })}, com o motivo.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

/** o endereço assinado do comprovante de uma entrada ou de uma saída (ou o mesmo "não existe") */
async function comprovante(pool, id, { urlAssinada }, conjunto = "departamentos") {
  const cj = conjuntoDe(conjunto);
  const l = (await pool.request().input("id", sql.Int, id).query(`
    SELECT m.ComprovanteNome, m.ComprovanteTipo, m.ComprovanteArquivo FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
    WHERE m.MovimentoId = @id AND ${cj.onde}`)).recordset[0];
  if (!l || !l.ComprovanteNome || !RX_COMPROVANTE.test(l.ComprovanteNome)) return { naoExiste: true };
  const url = urlAssinada(l.ComprovanteNome);
  return url ? { sucesso: true, url, tipo: l.ComprovanteTipo, arquivo: l.ComprovanteArquivo } : { naoExiste: true };
}

/** quanto da conta geral é dos departamentos e das secretarias (a soma dos livros deles, os gerais e os das congregações, #194): o r26, a Geral */
async function dosDepartamentos(pool) {
  const x = (await pool.request().query(`
    SELECT SUM(m.Valor) AS Valor FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
    WHERE (${DOS_DEPARTAMENTOS}) OR (${DOS_LOCAIS})`)).recordset[0];
  return c(x && x.Valor);
}

/** a congregação que nasce já tem o centro de custo dela, na transação de quem a abre (#257): a mesma regra da migração 200, que cria os que faltam */
async function criarDaCongregacao(rq, congregacaoId) {
  await rq().input("cg", sql.Int, congregacaoId).query(`
    INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, CongregacaoId)
    SELECT CONCAT(N'CONG_', c.CongregacaoId), LEFT(c.Nome, 150), 'CONGREGACAO', c.CongregacaoId
    FROM Congregacoes c
    WHERE NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.Tipo = 'CONGREGACAO' AND f.CongregacaoId = c.CongregacaoId)
      AND NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.Codigo = CONCAT(N'CONG_', c.CongregacaoId))
      AND c.CongregacaoId = @cg`);
}

/** o departamento ou a secretaria do catálogo ganha o centro geral na transação de quem o cria, reativa ou troca de tipo (#313): a mesma regra da
 *  migração 212, que só cria o que falta */
async function criarDoDepartamento(rq, departamentoId) {
  await rq().input("dep", sql.Int, departamentoId).query(`
    INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, DepartamentoId)
    SELECT CONCAT(N'DEP_', d.DepartamentoId), LEFT(d.Nome, 150), CASE WHEN d.Tipo = N'DEPARTAMENTO' THEN 'DEPARTAMENTO' ELSE 'SECRETARIA' END, d.DepartamentoId
    FROM Departamentos d
    WHERE d.Tipo IN (N'DEPARTAMENTO', N'SECRETARIA_ADJUNTA') AND d.Ativo = 1
      AND NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.DepartamentoId = d.DepartamentoId AND f.CongregacaoId IS NULL AND f.AreaId IS NULL)
      AND NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.Codigo = CONCAT(N'DEP_', d.DepartamentoId))
      AND d.DepartamentoId = @dep`);
}

module.exports = { POR_PAGINA, criarDaCongregacao, criarDoDepartamento, centros, centrosDoTesouro, painel, livro, saldoAnterior, lancar, gravarEstorno, estornar, comprovante, dosDepartamentos, TIPO_DO_CATALOGO, ABERTO, DO_TESOURO, DOS_DEPARTAMENTOS, DAS_CONGREGACOES, ESTORNADO, ORDEM };
