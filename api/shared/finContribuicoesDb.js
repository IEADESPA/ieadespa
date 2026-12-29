// shared/finContribuicoesDb.js (FASE 10, Financeiro, parte 11a, issue #134, 08/12/2026) — as CONSULTAS de "MINHAS CONTRIBUIÇÕES" (a regra pura em
// shared/finContribuicoes.js; a rota MinhasContribuicoes, minhas-contribuicoes/{matricula}). Tela aprovada: rodada 37, "r37-contribuicoes", opção 1.
//
// Só o que é do membro da sessão (a rota confere a matrícula com exigirTitular): os lançamentos no nome dele (FinLancamentos.MembroId; o dízimo e a
// oferta voluntária, com valor, entregues desde 01/01/2027) e os Pix que ele informou (FinDizimosDigitais.MembroId, desde 01/01/2027). Os índices
// IX_FinLancamentos_Membro e IX_FinDizimosDigitais_Membro (migrações 204 e 206) servem às duas leituras.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const L = require("./finLancamentos");
const { CONTA } = require("./finDizimoDigitalDb");
const regra = require("./finContribuicoes");
const { fechamentosDosMeses } = require("./finFechamentoMesDb");

const dia = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
// o PixEm é gravado na hora de Brasília que o membro digitou (DATETIME2 sem fuso): o driver o devolve como se fosse UTC, então o texto sai igual
const quandoPix = (v) => (v instanceof Date ? v.toISOString().slice(0, 16) : String(v).slice(0, 16));
const numero = (v) => (v === null || v === undefined ? null : Number(v));

// O dia em que cada mês fechou para o membro (mês "AAAA-MM" → "AAAA-MM-DD"): o fechamento do mês pelo Conselho Fiscal (parte 11b, #135). O mês
// reaberto volta a aparecer aberto até o Conselho fechar de novo.
async function fechamentos(pool) {
  return fechamentosDosMeses(() => pool.request());
}

// `hoje` (o dia de Brasília) só muda no teste (o e2e confere 2027 antes de 2027); a rota usa o de agora
async function contribuicoes(pool, { membroId, hoje = hojeBrasilia() }) {
  const m = (await pool.request().input("m", sql.Int, membroId).query(`
    SELECT m.Sexo, m.CongregacaoId, c.Nome AS Congregacao FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    WHERE m.MembroId = @m`)).recordset[0] || {};
  const lancamentos = (await pool.request().input("m", sql.Int, membroId).input("i", sql.Date, regra.INICIO).query(`
    SELECT l.LancamentoId, l.Dia, l.Referente, l.MesSoma, l.Tipo, l.Forma, l.Valor, l.Voluntaria, l.Folha, b.Numero AS Bloco
    FROM FinLancamentos l JOIN FinBlocos b ON b.BlocoId = l.BlocoId
    WHERE l.MembroId = @m AND l.Tipo IN ('DIZIMO', 'OFERTA_VOLUNTARIA') AND l.Valor IS NOT NULL AND l.Dia >= @i`)).recordset;
  const digitais = (await pool.request().input("m", sql.Int, membroId).input("i", sql.Date, regra.INICIO).query(`
    SELECT d.DizimoDigitalId, d.Valor, d.PixEm, d.Situacao, d.Folha, b.Numero AS Bloco, d.Motivo, d.ExcluidoEm
    FROM FinDizimosDigitais d LEFT JOIN FinBlocos b ON b.BlocoId = d.BlocoId
    WHERE d.MembroId = @m AND d.PixEm >= @i`)).recordset;
  const r = regra.montar({
    hoje,
    lancamentos: lancamentos.map((l) => ({ id: Number(l.LancamentoId), dia: dia(l.Dia), referente: l.Referente, mesSoma: dia(l.MesSoma), tipo: l.Tipo, forma: l.Forma,
      valor: L.centavosDoBanco(l.Valor), voluntaria: l.Voluntaria === null ? null : L.centavosDoBanco(l.Voluntaria), folha: Number(l.Folha), bloco: numero(l.Bloco) })),
    digitais: digitais.map((d) => ({ id: Number(d.DizimoDigitalId), valor: L.centavosDoBanco(d.Valor), pixEm: quandoPix(d.PixEm), situacao: d.Situacao, folha: numero(d.Folha),
      bloco: numero(d.Bloco), motivo: d.Motivo || null, excluidoEm: d.ExcluidoEm ? hojeBrasilia(new Date(d.ExcluidoEm)) : null })),
    fechamentos: await fechamentos(pool, { membroId, congregacaoId: numero(m.CongregacaoId) })
  });
  return { sucesso: true, congregacao: m.Congregacao || null, sexo: m.Sexo === "F" || m.Sexo === "M" ? m.Sexo : null, conta: CONTA, ...r };
}

module.exports = { contribuicoes };
