// shared/finSaldosDb.js (FASE 10, Financeiro, parte 7, 03/12/2026) — as CONSULTAS do SALDO DE CADA CONGREGAÇÃO NA GERAL (a regra pura em
// shared/finSaldos.js; a rota FinSaldoCongregacoes, financeiro/saldo-congregacoes). Tela aprovada: rodada 26, "r26-saldo-congregacoes", opção 1
// (versão única), com o saldo de abertura da rodada 27 ("r27-saldos-abertura") como a 1ª linha do extrato e o cartão dele na tela da congregação.
//
// - O extrato de cada congregação, sem mês: o saldo de abertura que vale (migração 209), o Pix lançado (somado por dia),
//   a espécie entregue (o repasse aceito, com o recibo) e a parte da Geral de cada repasse conferido (a decisão dele de 11/12/2026, com o rateio por
//   repasse: os 60% do que o repasse trouxe saem no dia do aceite, a mesma conta do rateio; regra.partesDosRepasses).
// - "A entregar" (comEla): a espécie lançada que ainda não tem recibo (regra.aEntregar, #354). "Relatório atrasado": um mês que já passou tem lançamento e o relatório não fechou.
// - A Geral vê os números da Igreja toda (a soma dos livros) e a lista de uma área por vez ("Vendo · Trocar"); a área vê as dela, com o último
//   movimento; a congregação vê o próprio extrato. Fora do escopo e o que não existe têm a mesma resposta (a rota confere).
const { sql } = require("./db");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const { hojeBrasilia } = require("./dataBrasilia");
const L = require("./finLancamentos");
const regra = require("./finSaldos");
const { linhaDoLivro } = require("./finCentros");
const { numeroDoRecibo, PARTE_DA_GERAL } = require("./finRepasses");
const abertura = require("./finAbertura");
const { caixaDoExtrato } = require("./finDespesas");
const centrosDb = require("./finCentrosDb");
const { ordemPorNumero, numeroDe } = require("./ordemCongregacoes");

const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const c = (v) => L.centavosDoBanco(v) || 0;
// #339: o que a Geral lança à mão no livro de um centro (a entrada, a saída) e o estorno disso; o saldo de abertura, o rateio e o acerto, não
const LANCADO_A_MAO = `(m.Tipo IN ('ENTRADA', 'SAIDA') OR (m.Tipo = 'ESTORNO'
                AND EXISTS (SELECT 1 FROM FinMovimentosCentro s WHERE s.MovimentoId = m.EstornoDeId AND s.Tipo IN ('ENTRADA', 'SAIDA'))))`;
const DIA_BRASILIA = (col) => `CONVERT(char(10), DATEADD(HOUR, -3, ${col}), 23)`;

// a espécie de um lado da correção (o JSON de FinLancamentosCorrecoes, em centavos): só o dinheiro, nunca quem deu
const ESPECIE_DO_LADO = (lado) => `CASE WHEN JSON_VALUE(k.${lado}, '$.forma') = N'ESPECIE'
             THEN ISNULL(CAST(JSON_VALUE(k.${lado}, '$.valor') AS BIGINT), 0) + ISNULL(CAST(JSON_VALUE(k.${lado}, '$.voluntaria') AS BIGINT), 0) ELSE 0 END`;

/** a espécie de cada congregação pedida (ids): Map id → { comEla (a entregar), teto (tudo o que foi lançado e não veio: o mais que ela pode trazer), repasses
 *  (Map do repasse aceito → { mes, ficou, aMais, falta }, regra.especieDosRepasses) }. Uma conta só para o saldo, o repasse e a área (#354). A folha
 *  corrigida depois do recibo vem da trilha da correção, na ordem em que foi feita (#367). pedir: o pedido do pool ou o da transação */
async function especies(pedir, ids) {
  const [resumo, aceites, correcoes] = (await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).query(`
    DECLARE @c TABLE (Id INT PRIMARY KEY);
    INSERT INTO @c SELECT DISTINCT CAST(value AS INT) FROM OPENJSON(@ids);
    SELECT c.Id AS CongregacaoId,
           (SELECT SUM(l.Valor + ISNULL(l.Voluntaria, 0)) FROM FinLancamentos l WHERE l.CongregacaoId = c.Id AND l.Forma = N'ESPECIE') AS Especie,
           (SELECT SUM(l.Valor + ISNULL(l.Voluntaria, 0)) FROM FinLancamentos l WHERE l.CongregacaoId = c.Id AND l.Forma = N'ESPECIE'
              AND NOT EXISTS (SELECT 1 FROM FinRepasses r WHERE r.RepasseId = l.RepasseId AND r.Situacao = N'ACEITO')) AS SemRecibo
    FROM @c c;
    SELECT r.CongregacaoId, r.RepasseId, r.Mes, r.AceitoEm, r.Especie, r.Entregue FROM FinRepasses r
      WHERE r.Situacao = N'ACEITO' AND r.CongregacaoId IN (SELECT Id FROM @c);
    SELECT r.CongregacaoId, r.RepasseId, k.RegistradoEm, ${ESPECIE_DO_LADO("Depois")} - ${ESPECIE_DO_LADO("Antes")} AS Muda
      FROM FinRepasses r JOIN FinLancamentos l ON l.RepasseId = r.RepasseId JOIN FinLancamentosCorrecoes k ON k.LancamentoId = l.LancamentoId AND k.RegistradoEm > r.AceitoEm
      WHERE r.Situacao = N'ACEITO' AND r.CongregacaoId IN (SELECT Id FROM @c) ORDER BY k.CorrecaoId;`)).recordsets;
  const porCongregacao = (lista) => Map.groupBy(lista, (y) => Number(y.CongregacaoId));
  const aceitesDe = porCongregacao(aceites), correcoesDe = porCongregacao(correcoes);
  return new Map(resumo.map((x) => {
    const id = Number(x.CongregacaoId), deste = aceitesDe.get(id) || [];
    const contas = regra.especieDosRepasses([
      ...deste.map((r) => ({ repasse: Number(r.RepasseId), em: new Date(r.AceitoEm).getTime(), especie: c(r.Especie), entregue: c(r.Entregue) })),
      ...(correcoesDe.get(id) || []).map((k) => ({ repasse: Number(k.RepasseId), em: new Date(k.RegistradoEm).getTime(), muda: Number(k.Muda) }))]);
    const entregue = deste.reduce((t, r) => t + c(r.Entregue), 0);
    return [id, { comEla: regra.aEntregar({ semRecibo: c(x.SemRecibo), repasses: [...contas.values()] }), teto: c(x.Especie) - entregue,
      repasses: new Map(deste.map((r) => [Number(r.RepasseId), { mes: iso(r.Mes), ...contas.get(Number(r.RepasseId)) }])) }];
  }));
}

/** o que entra no extrato de cada congregação pedida (ids), lido de uma vez: Map id → { abertura, pix, entregas, partes, acertos, despesas, entradas,
 *  comEla, atrasado }. pool: o pool, ou { request } de uma transação (a despesa paga lê o caixa dentro da dela, #137) */
async function livros(pool, ids) {
  const mapa = new Map(ids.map((id) => [id, { abertura: null, pix: [], entregas: [], partes: [], acertos: [], despesas: [], entradas: [], comEla: 0, atrasado: false }]));
  if (!ids.length) return mapa;
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("agora", sql.Date, L.mesDe(hojeBrasilia())).query(`
    DECLARE @c TABLE (Id INT PRIMARY KEY);
    INSERT INTO @c SELECT DISTINCT CAST(value AS INT) FROM OPENJSON(@ids);
    SELECT cc.CongregacaoId, s.Valor FROM FinSaldosAbertura s JOIN FinCentrosCusto cc ON cc.CentroCustoId = s.CentroCustoId
      WHERE s.Situacao = N'VALE' AND cc.Tipo = 'CONGREGACAO' AND cc.CongregacaoId IN (SELECT Id FROM @c);
    SELECT l.CongregacaoId, l.Dia, SUM(l.Valor + ISNULL(l.Voluntaria, 0)) AS Valor, COUNT(*) AS N FROM FinLancamentos l
      WHERE l.Forma = N'PIX' AND l.Valor IS NOT NULL AND l.CongregacaoId IN (SELECT Id FROM @c) GROUP BY l.CongregacaoId, l.Dia;
    SELECT r.RepasseId, r.CongregacaoId, ${DIA_BRASILIA("r.AceitoEm")} AS Dia, r.Entregue, r.ReciboAno, r.ReciboNumero, m.Nome AS Quem, r.Mes, r.Numero, r.De, r.Ate,
           r.Dizimos + r.OfertaCulto + r.OfertaVoluntaria AS Trouxe, r.Fixas
      FROM FinRepasses r LEFT JOIN MembroReferencia m ON m.MembroId = r.MandadoPor
      WHERE r.Situacao = N'ACEITO' AND r.CongregacaoId IN (SELECT Id FROM @c);
    SELECT c.Id AS CongregacaoId,
           CASE WHEN EXISTS (SELECT 1 FROM FinLancamentos l WHERE l.CongregacaoId = c.Id AND l.MesSoma < @agora AND l.Valor IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM FinRepasses r WHERE r.CongregacaoId = c.Id AND r.Mes = l.MesSoma AND r.Ultimo = 1 AND r.Situacao = N'ACEITO'))
             THEN 1 ELSE 0 END AS Atrasado
    FROM @c c;
    -- #159: o acerto da reabertura (a parte da Geral que mudou no novo fechamento: a diferença volta à congregação ou sai dela); a volta da fixa (#217)
    SELECT a.AcertoId, a.CongregacaoId, a.Dia, a.Mes, a.Diferenca, a.DespesasVolta FROM FinMesesAcertos a WHERE (a.Diferenca <> 0 OR a.DespesasVolta > 0) AND a.CongregacaoId IN (SELECT Id FROM @c);
    -- #137: a despesa comum paga pela Geral (ou reposta à congregação que já tinha pagado) sai do caixa no dia do pagamento; a fixa sai do repasse que a cobre (r.Fixas, #217)
    SELECT d.DespesaId, d.CongregacaoId, d.PagoDia, d.Valor, t.Nome AS Tipo, d.Detalhe, d.QuemPaga FROM FinDespesas d
      JOIN FinDespesaTipos t ON t.TipoId = d.TipoId
      WHERE d.Situacao = N'PAGA' AND d.Jeito = N'COMUM' AND d.CongregacaoId IN (SELECT Id FROM @c);
    -- #339: a entrada que a Geral lançou à mão no caixa (o saldo anterior ou outra) e o estorno dela
    SELECT cc.CongregacaoId, m.MovimentoId, m.Tipo, m.Categoria, m.Valor, m.DataMovimento, m.Descricao, m.ComprovanteArquivo, ${centrosDb.ESTORNADO("m.MovimentoId")} AS Estornado
      FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      WHERE cc.Tipo = 'CONGREGACAO' AND cc.CongregacaoId IN (SELECT Id FROM @c) AND ${LANCADO_A_MAO};`);
  const [aberturas, pix, repasses, resumo, acertos, despesas, entradas] = r.recordsets;
  const de = (x) => mapa.get(Number(x.CongregacaoId));
  const especie = await especies(() => pool.request(), ids);
  for (const x of aberturas) de(x).abertura = { valor: c(x.Valor), dia: abertura.DIA_DA_ABERTURA };
  for (const x of pix) de(x).pix.push({ dia: iso(x.Dia), valor: c(x.Valor), n: Number(x.N) });
  const porCongregacao = new Map();
  for (const x of repasses) porCongregacao.set(Number(x.CongregacaoId), [...(porCongregacao.get(Number(x.CongregacaoId)) || []), x]);
  for (const [id, deste] of porCongregacao) {
    const livro = mapa.get(id);
    const partes = regra.partesDosRepasses(deste.map((x) => ({ id: Number(x.RepasseId), mes: iso(x.Mes), numero: Number(x.Numero), trouxe: c(x.Trouxe), fixas: c(x.Fixas) })));
    for (const x of deste) {
      const recibo = numeroDoRecibo(x.ReciboAno, x.ReciboNumero), { ficou } = especie.get(id).repasses.get(Number(x.RepasseId));
      if (c(x.Entregue) > 0 || ficou > 0) livro.entregas.push({ id: Number(x.RepasseId), dia: x.Dia, valor: c(x.Entregue), ficou, recibo, quem: x.Quem || "" });
      livro.partes.push({ id: Number(x.RepasseId), dia: x.Dia, de: iso(x.De), ate: iso(x.Ate), recibo, parteGeral: partes.get(Number(x.RepasseId)), fixas: c(x.Fixas) });
    }
  }
  for (const x of resumo) {
    const livro = de(x);
    livro.comEla = especie.get(Number(x.CongregacaoId)).comEla;
    livro.atrasado = Number(x.Atrasado) === 1;
  }
  for (const x of acertos) de(x).acertos.push({ id: Number(x.AcertoId), dia: iso(x.Dia), mes: iso(x.Mes).slice(0, 7), valor: -c(x.Diferenca) || 0, volta: c(x.DespesasVolta) });
  for (const x of despesas) de(x).despesas.push({ id: Number(x.DespesaId), dia: iso(x.PagoDia), valor: c(x.Valor), tipo: x.Tipo, detalhe: x.Detalhe, quemPaga: x.QuemPaga });
  for (const x of entradas) {
    const linha = linhaDoLivro({ tipo: x.Tipo, categoria: x.Categoria, descricao: x.Descricao }), estornado = Number(x.Estornado) === 1;
    de(x).entradas.push({ id: Number(x.MovimentoId), dia: iso(x.DataMovimento), titulo: linha.titulo, detalhe: linha.sub, valor: c(x.Valor), estornado,
      estornavel: x.Tipo === "ENTRADA" && !estornado, arquivo: x.ComprovanteArquivo || null });
  }
  return mapa;
}

/** o saldo de uma congregação na Geral e a espécie que ela ainda vai entregar: o MESMO número do extrato. A tela do repasse lê daqui, para não haver dois números
 * para o mesmo saldo (o I4 do portão de 03/12/2026: o repasse não contava o saldo de abertura). */
async function saldoDaCongregacao(pool, congregacaoId) {
  const livro = (await livros(pool, [congregacaoId])).get(congregacaoId);
  return { naGeral: regra.extrato(livro).saldo, comEla: livro.comEla };
}

/** as congregações ativas que a sessão alcança, com a área (a Geral: todas) */
async function congregacoes(pool, usuario) {
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "c.CongregacaoId");
  if (cond === "") return [];
  const r = await pedido.query(`
    SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId
    WHERE c.Ativa = 1 ${cond ? "AND " + cond : ""} ORDER BY ${ordemPorNumero("a")}, ${ordemPorNumero("c")}`);
  return r.recordset.map((x) => ({ id: Number(x.CongregacaoId), nome: x.Nome, numero: numeroDe({ numero: x.Numero, nome: x.Nome }), areaId: x.AreaId === null ? 0 : Number(x.AreaId), area: x.Area || "Sem área" }));
}

/** a congregação no seletor "Vendo · Trocar" (a peça comum: o nome, o número da ordem e a área) */
const paraOSeletor = (x) => ({ id: x.id, nome: x.nome, numero: x.numero, area: x.area });

/** a lista com o saldo de cada uma (o extrato inteiro, para o último movimento), o movimento mais novo primeiro */
async function itens(pool, lista) {
  const mapa = await livros(pool, lista.map((x) => x.id));
  return regra.ordenarLista(lista.map((x) => {
    const livro = mapa.get(x.id);
    return regra.itemDaLista({ id: x.id, nome: x.nome, extrato: regra.extrato(livro), comEla: livro.comEla, atrasado: livro.atrasado });
  }));
}

/** os 3 números da Geral: a soma dos livros da Igreja toda (o que é das congregações, o que é da Geral e, à parte, o que é dos departamentos) */
async function numerosDaGeral(pool) {
  const x = (await pool.request().query(`
    SELECT (SELECT SUM(s.Valor) FROM FinSaldosAbertura s JOIN FinCentrosCusto cc ON cc.CentroCustoId = s.CentroCustoId
              WHERE s.Situacao = N'VALE' AND cc.Tipo = 'CONGREGACAO') AS AberturasCongregacoes,
           (SELECT SUM(s.Valor) FROM FinSaldosAbertura s JOIN FinCentrosCusto cc ON cc.CentroCustoId = s.CentroCustoId
              WHERE s.Situacao = N'VALE' AND cc.Tipo = 'GERAL') AS AberturasGerais,
           (SELECT SUM(l.Valor + ISNULL(l.Voluntaria, 0)) FROM FinLancamentos l WHERE l.Forma = N'PIX') AS Pix,
           (SELECT SUM(r.Entregue) FROM FinRepasses r WHERE r.Situacao = N'ACEITO') AS Entregue,
           -- a parte da Geral de cada repasse conferido (regra.partesDosRepasses), somada no banco: a de um mês é os 60% do que os aceitos dele
           -- trouxeram, já sem a fixa que saiu antes de dividir, #217 (as partes vão do 1º ao último aceito e se somam; só o último repasse da congregação espera a Geral), ao centavo mais perto
           (SELECT SUM((t.Centavos * ${PARTE_DA_GERAL} + 50) / 100) FROM (SELECT SUM(CAST((r.Dizimos + r.OfertaCulto + r.OfertaVoluntaria - r.Fixas) * 100 AS BIGINT)) AS Centavos
              FROM FinRepasses r WHERE r.Situacao = N'ACEITO' GROUP BY r.CongregacaoId, r.Mes) t) AS PartesCentavos,
           -- #159: os acertos da reabertura (a parte da Geral refeita no novo fechamento: a diferença muda de lado)
           (SELECT SUM(a.Diferenca) FROM FinMesesAcertos a) AS Acertos,
           -- #137: a despesa comum paga (ou reposta) saiu da conta geral e do que é das congregações
           (SELECT SUM(d.Valor) FROM FinDespesas d WHERE d.Situacao = N'PAGA' AND d.Jeito = N'COMUM') AS DespesasComuns,
           -- #217: a fixa paga saiu da conta geral; quanto dela os repasses já cobriram (menos a sobra que a reabertura devolveu)
           (SELECT SUM(d.Valor) FROM FinDespesas d WHERE d.Situacao = N'PAGA' AND d.Jeito = N'FIXA') AS FixasPagas,
           (SELECT SUM(k.Valor) FROM FinDespesasCobertas k) AS FixasCobertas,
           (SELECT COUNT(*) FROM Congregacoes WHERE Ativa = 1) AS Congregacoes,
           (SELECT SUM(m.Valor) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
              WHERE ${centrosDb.DO_TESOURO} AND ${LANCADO_A_MAO}) AS LancadoNosGerais,
           (SELECT SUM(m.Valor) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
              WHERE ${centrosDb.DAS_CONGREGACOES} AND ${LANCADO_A_MAO}) AS LancadoNasCongregacoes`)).recordset[0];
  const partes = (Number(x.PartesCentavos) || 0) + c(x.Acertos);
  const fixas = regra.fixasNaConta({ pagas: c(x.FixasPagas), cobertas: c(x.FixasCobertas) });
  return regra.numerosDaGeral({
    // #339: a entrada que a Geral lançou no caixa da congregação é dela inteira (não passa pela divisão)
    dasCongregacoes: c(x.AberturasCongregacoes) + c(x.LancadoNasCongregacoes) + c(x.Pix) + c(x.Entregue) - partes - c(x.DespesasComuns) + fixas.dasCongregacoes,
    nCongregacoes: Number(x.Congregacoes) || 0,
    // os 60% de cada repasse são da Geral desde que ela o confere (a decisão de 11/12/2026, com o rateio por repasse): o r26 bate com os centros a
    // qualquer momento do mês. O rateio não entra: ele só divide o que já é da Geral entre o Presidente, o Tesouro Geral e a Convenção (e o estorno
    // dele só desfaz a divisão). A parte 9 (o tesouro): o que a Geral pagou dos 3 centros dela sai do que é da Geral (a saída é negativa; o estorno
    // dela volta), e a entrada lançada à mão neles (#339) entra. A fixa que ela pagou e nenhum repasse cobriu ainda foi adiantada pela Geral: sai do que é dela até ser coberta (#217)
    daGeral: c(x.AberturasGerais) + partes + c(x.LancadoNosGerais) + fixas.daGeral,
    // issue #86: o que está na conta geral e é dos departamentos e das secretarias (a soma dos livros deles)
    dosDepartamentos: await centrosDb.dosDepartamentos(pool)
  });
}

/** a Geral: os números da Igreja toda, as áreas para trocar e a lista da área escolhida (a primeira, se não escolheu ou não existe) */
async function painelGeral(pool, usuario, areaPedida) {
  const todas = await congregacoes(pool, usuario);
  const areas = [];
  for (const x of todas) {
    const a = areas.find((y) => y.id === x.areaId);
    if (a) a.quantas += 1; else areas.push({ id: x.areaId, nome: x.area, quantas: 1 });
  }
  const area = areas.find((a) => a.id === areaPedida) || areas[0] || null;
  const lista = area ? await itens(pool, todas.filter((x) => x.areaId === area.id)) : [];
  return { sucesso: true, nivel: "geral", hoje: hojeBrasilia(), numeros: await numerosDaGeral(pool), areas, area: area ? area.id : null, lista,
    congregacoes: todas.map(paraOSeletor) };
}

/** a área: as congregações dela, com o último movimento e a observação, e os 3 números */
async function painelArea(pool, lista) {
  const linhas = await itens(pool, lista);
  const quantas = lista.length === 1 ? "A única" : `As ${lista.length}`;
  return { sucesso: true, nivel: "area", hoje: hojeBrasilia(), quantas, numeros: regra.numerosDaArea(linhas, quantas), lista: linhas,
    congregacoes: lista.map(paraOSeletor) };
}

/** o saldo de abertura de uma congregação (o cartão da tela dela): o que vale; senão o último devolvido ou estornado; null se nunca foi lançado */
async function aberturaDaCongregacao(pool, congregacaoId) {
  const x = (await pool.request().input("c", sql.Int, congregacaoId).query(`
    SELECT TOP 1 s.SaldoAberturaId, s.Valor, s.Situacao, s.ComprovanteArquivo, s.LancadoEm, s.DevolvidoEm, s.EstornadoEm, s.Motivo
    FROM FinSaldosAbertura s JOIN FinCentrosCusto cc ON cc.CentroCustoId = s.CentroCustoId
    WHERE cc.Tipo = 'CONGREGACAO' AND cc.CongregacaoId = @c
    ORDER BY CASE WHEN s.Situacao IN (N'DEVOLVIDO', N'ESTORNADO') THEN 1 ELSE 0 END, s.SaldoAberturaId DESC`)).recordset[0];
  if (!x) return null;
  const dia = (em) => (em ? abertura.diaEHora(em).dia : null);
  const s = { situacao: x.Situacao, valor: c(x.Valor), arquivo: x.ComprovanteArquivo, lancadoEm: dia(x.LancadoEm), devolvidoEm: dia(x.DevolvidoEm),
    estornadoEm: dia(x.EstornadoEm), motivo: x.Motivo || null };
  return { ...s, ...abertura.situacaoTexto(s) };
}

/** as despesas do mês no caixa da congregação (#137, a tela r38 do caixa): o caixa no dia 1º, cada uma paga no mês (a fixa, sem mexer nele), as que
 *  ainda esperam a Geral ou o Presidente e o cartão do caixa. livro e ext: os da congregação, já lidos */
async function despesasDoMes(pool, congregacaoId, livro, ext) {
  const mes = L.mesDe(hojeBrasilia());
  const r = await pool.request().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes).query(`
    SELECT d.DespesaId, d.PagoDia, d.Valor, t.Nome AS Tipo, d.Detalhe, d.QuemPaga, d.Mes FROM FinDespesas d JOIN FinDespesaTipos t ON t.TipoId = d.TipoId
      WHERE d.CongregacaoId = @c AND d.Situacao = N'PAGA' AND d.Jeito = N'FIXA' AND d.PagoDia >= @m AND d.PagoDia < DATEADD(MONTH, 1, @m)
      ORDER BY d.PagoDia, d.DespesaId;
    SELECT COUNT(*) AS N, SUM(d.Valor) AS Valor, MIN(t.Nome) AS Tipo FROM FinDespesas d JOIN FinDespesaTipos t ON t.TipoId = d.TipoId
      WHERE d.CongregacaoId = @c AND d.Situacao IN (N'ESPERA', N'PRESIDENTE');`);
  const [fixas, espera] = r.recordsets;
  return {
    mes, caixa: caixaDoExtrato(ext),
    ...regra.despesasNoMes(livro, fixas.map((x) => ({ id: Number(x.DespesaId), dia: iso(x.PagoDia), valor: c(x.Valor), tipo: x.Tipo, detalhe: x.Detalhe,
      quemPaga: x.QuemPaga, mes: iso(x.Mes) })), mes),
    esperando: { n: Number(espera[0].N), valor: c(espera[0].Valor), tipo: Number(espera[0].N) === 1 ? espera[0].Tipo : null }
  };
}

/** o centro de custo da congregação, para a Geral lançar a entrada (#339): { id, ativo, anterior } (o saldo anterior que já vale, para o aviso) */
async function centroDaCongregacao(pool, congregacaoId) {
  const x = (await pool.request().input("c", sql.Int, congregacaoId).query(`
    SELECT cc.CentroCustoId, CASE WHEN cc.Ativo = 1 AND g.Ativa = 1 THEN 1 ELSE 0 END AS Ativo
    FROM FinCentrosCusto cc JOIN Congregacoes g ON g.CongregacaoId = cc.CongregacaoId WHERE ${centrosDb.DAS_CONGREGACOES} AND cc.CongregacaoId = @c`)).recordset[0];
  if (!x) return null;
  const id = Number(x.CentroCustoId);
  return { id, ativo: Number(x.Ativo) === 1, anterior: await centrosDb.saldoAnterior(pool, id) };
}

/** o extrato de uma congregação (já conferida no escopo pela rota): as linhas, o que é dela na Geral, a espécie a entregar e o saldo de abertura; com
 *  comDespesas (a tela da própria congregação, a r38), também as despesas do mês no caixa. daGeral (#339): o centro e o arquivo da
 *  entrada, que a área e a congregação não recebem; lanca: quem lança e estorna (na Geral, quem só vê não recebe a linha como estornável) */
async function extrato(pool, congregacaoId, { comDespesas = false, daGeral = false, lanca = false } = {}) {
  const x = (await pool.request().input("c", sql.Int, congregacaoId).query(`
    SELECT c.CongregacaoId, c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @c`)).recordset[0];
  if (!x) return { naoExiste: true };
  const livro = (await livros(pool, [congregacaoId])).get(congregacaoId);
  const e = regra.extrato(livro);
  return { sucesso: true, hoje: hojeBrasilia(), congregacao: { id: congregacaoId, nome: x.Nome, area: x.Area || null, naGeral: e.saldo, comEla: livro.comEla,
    linhas: e.linhas.map((l) => (l.movimento ? { ...l, movimento: { ...l.movimento, estornavel: daGeral && lanca && l.movimento.estornavel, arquivo: daGeral ? l.movimento.arquivo : null } } : l)),
    ...(daGeral ? { centro: await centroDaCongregacao(pool, congregacaoId) } : {}), abertura: await aberturaDaCongregacao(pool, congregacaoId),
    ...(comDespesas ? { despesas: await despesasDoMes(pool, congregacaoId, livro, e) } : {}) } };
}

module.exports = { especies, livros, saldoDaCongregacao, congregacoes, itens, numerosDaGeral, painelGeral, painelArea, extrato, aberturaDaCongregacao };
