// shared/finTesouroDb.js (FASE 10, Financeiro, parte 9, issue #126, 08/12/2026) — as CONSULTAS do PAINEL do TESOURO (a regra pura em
// shared/finTesouro.js; a rota FinTesouro, financeiro/tesouro). Tela aprovada: rodada 21, "r21-tesouro", opção 1 (versão única).
//
// - Os 3 números de hoje: o que está nos 3 centros da Geral agora (a soma dos livros: o saldo de abertura, o rateio, as saídas e os estornos), o que
//   entrou hoje pelo rateio (as linhas que valem dos rateios de hoje) e o que saiu hoje (as saídas de hoje que não foram estornadas).
// - O rateio de hoje (o último número e a divisão das linhas que valem), as saídas de hoje (as 50 mais novas; a estornada aparece riscada), cada
//   centro com o saldo e o "+ hoje", e a Convenção com as duas entradas (o fundo convencional e o dízimo do pastor) hoje e no mês.
// O livro de cada centro, a saída, o estorno e o comprovante estão em shared/finCentrosDb.js (o conjunto "tesouro").
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const L = require("./finLancamentos");
const regra = require("./finTesouro");
const rateio = require("./finRateio");
const { DO_TESOURO } = require("./finCentrosDb");

const NAS_SAIDAS = 50;
const c = (v) => L.centavosDoBanco(v) || 0;
const NAO_ESTORNADO = `NOT EXISTS (SELECT 1 FROM FinMovimentosCentro e WHERE e.EstornoDeId = m.MovimentoId)`;
const SOMA_DAS_LINHAS = `SUM(x.ParteGeral) AS ParteGeral, SUM(x.Presidente) AS Presidente, SUM(x.DizimoPastor) AS DizimoPastor, SUM(x.Tesouro) AS Tesouro,
           SUM(x.Fundo) AS Fundo, COUNT(*) AS N`;
const divisao = (x) => {
  const d = { parteGeral: c(x.ParteGeral), presidente: c(x.Presidente), dizimoPastor: c(x.DizimoPastor), tesouro: c(x.Tesouro), fundo: c(x.Fundo) };
  return { ...d, convencao: d.fundo + d.dizimoPastor };
};

/** o painel de hoje (a Tesouraria Geral e o Conselho Fiscal) */
async function painel(pool) {
  const hoje = hojeBrasilia(), mes = L.mesDe(hoje), fim = L.mesSeguinte(mes);
  const r = await pool.request().input("hoje", sql.Date, hoje).input("mes", sql.Date, mes).input("fim", sql.Date, fim).input("n", sql.Int, NAS_SAIDAS).query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Ativo, (SELECT SUM(m.Valor) FROM FinMovimentosCentro m WHERE m.CentroCustoId = cc.CentroCustoId) AS Saldo
      FROM FinCentrosCusto cc WHERE ${DO_TESOURO};
    SELECT ${SOMA_DAS_LINHAS} FROM FinRateioRepasses x JOIN FinRateios ra ON ra.RateioId = x.RateioId WHERE ra.Dia = @hoje AND x.EstornadoEm IS NULL;
    SELECT ${SOMA_DAS_LINHAS} FROM FinRateioRepasses x JOIN FinRateios ra ON ra.RateioId = x.RateioId
      WHERE ra.Dia >= @mes AND ra.Dia < @fim AND x.EstornadoEm IS NULL;
    SELECT ra.RateioId, ra.Ano, ra.Numero FROM FinRateios ra WHERE ra.Dia = @hoje ORDER BY ra.RateioId DESC;
    SELECT TOP (@n) m.MovimentoId, m.Valor, m.Descricao, cc.Codigo, CASE WHEN ${NAO_ESTORNADO} THEN 0 ELSE 1 END AS Estornado
      FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      WHERE ${DO_TESOURO} AND m.Tipo = 'SAIDA' AND m.DataMovimento = @hoje ORDER BY m.MovimentoId DESC;
    SELECT COUNT(*) AS N FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      WHERE ${DO_TESOURO} AND m.Tipo = 'SAIDA' AND m.DataMovimento = @hoje;
    SELECT -SUM(m.Valor) AS Saiu, COUNT(*) AS N FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      WHERE ${DO_TESOURO} AND m.Tipo = 'SAIDA' AND m.DataMovimento = @hoje AND ${NAO_ESTORNADO};
    SELECT cc.Codigo FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
      WHERE ${DO_TESOURO} AND m.Tipo = 'SAIDA' AND m.DataMovimento = @hoje AND ${NAO_ESTORNADO};`);
  const [centrosDb, [doDia], [doMes], rateiosDeHoje, saidasDb, [nSaidas], [saiu], codigosDb] = r.recordsets;
  const hojeD = divisao(doDia), mesD = divisao(doMes);
  const ordem = (x) => regra.CODIGOS.indexOf(x.Codigo);
  const parteDeHoje = { GERAL_PRESIDENTE: hojeD.presidente, GERAL_TESOURO: hojeD.tesouro, GERAL_CONVENCAO: hojeD.convencao };
  const centros = [...centrosDb].sort((a, b) => ordem(a) - ordem(b)).map((x) => {
    const ativo = x.Ativo === true || Number(x.Ativo) === 1;
    const nome = regra.nomeDoCentro({ codigo: x.Codigo, ativo });
    const sub = x.Codigo === "GERAL_CONVENCAO" && ativo ? regra.subDaConvencao({ fundo: hojeD.fundo, dizimoPastor: hojeD.dizimoPastor }) : nome.sub;
    return { id: Number(x.CentroCustoId), codigo: x.Codigo, ativo, nome: nome.nome, sub, saldo: c(x.Saldo), hoje: parteDeHoje[x.Codigo] || 0 };
  });
  const ultimo = rateiosDeHoje[0];
  return {
    sucesso: true, hoje, mes,
    numeros: regra.numerosDoTesouro({ saldo: centros.reduce((t, x) => t + x.saldo, 0), entrouHoje: hojeD.parteGeral, repassesHoje: Number(doDia.N) || 0,
      saiuHoje: c(saiu.Saiu), saidasHoje: codigosDb.map((x) => x.Codigo) }),
    percentuais: rateio.PERCENTUAIS,
    centros,
    rateioHoje: ultimo ? { id: Number(ultimo.RateioId), numero: rateio.numeroDoRateio(Number(ultimo.Ano), Number(ultimo.Numero)), quantos: rateiosDeHoje.length,
      repasses: Number(doDia.N) || 0, total: hojeD } : null,
    saidas: saidasDb.map((x) => ({ id: Number(x.MovimentoId), codigo: x.Codigo, centro: regra.curto(x.Codigo), valor: c(x.Valor), descricao: x.Descricao,
      estornado: Number(x.Estornado) === 1 })),
    totalSaidas: Number(nSaidas.N) || 0,
    convencao: { fundo: { hoje: hojeD.fundo, mes: mesD.fundo }, dizimoPastor: { hoje: hojeD.dizimoPastor, mes: mesD.dizimoPastor } }
  };
}

module.exports = { painel, NAS_SAIDAS };
