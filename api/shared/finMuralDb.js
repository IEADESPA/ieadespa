// shared/finMuralDb.js (FASE 10, Financeiro, parte 10, issue #127, 08/12/2026) — as CONSULTAS da FOLHA DO MURAL (a regra pura em
// shared/finMural.js). O mural de um mês só existe depois do fechamento: o último repasse do mês ACEITO pela Tesouraria Geral (FinRepasses, Ultimo = 1,
// com as contas e o código do recibo). As linhas são as da planilha do mês (finLancamentosDb.planilha, a mesma regra da tela de lançar), sem valor.
// Nenhuma tabela nova: o código de cada folha é o do recibo que fechou o mês com o número da folha, e a conferência pública refaz o mural na hora.
//
// - mural(pool, {congregacaoId, mes}): o mural do mês pedido (ou do último mês fechado); { vazio: true } antes do fechamento.
// - conferir(pool, {codigo, folha}): o que a página pública mostra do recibo ou da folha do mural; null quando não existe (a rota: o mesmo 404).
const { sql } = require("./db");
const L = require("./finLancamentos");
const R = require("./finRepasses");
const regra = require("./finMural");
const lancamentos = require("./finLancamentosDb");
const fechamentoMes = require("./finFechamentoMesDb");
const { dirigenteDa } = require("./cuidadoPastoralDb");
const { acessoVigente } = require("./dataBrasilia");

// os cargos da tesouraria numa congregação (o "Tesoureiro Local" da migração 043; o "Tesoureiro" posto com o escopo da congregação)
const PAPEIS_DA_TESOURARIA = ["Tesoureiro Local", "Tesoureiro"];
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const c = (v) => L.centavosDoBanco(v);

// o fechamento: o último repasse aceito do mês pedido (sem mês: o do último mês fechado da congregação)
async function fechamentoDoMes(pool, congregacaoId, mes) {
  const r = (await pool.request().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes || null).query(`
    SELECT TOP 1 r.Mes, r.Codigo, r.CodigoMural, r.Arrecadado, r.Despesas, r.Liquido, r.ParteGeral, r.FechamentoProvisorio, mp.Nome AS MandadoPorNome, mp.Sexo AS MandadoPorSexo, ap.Nome AS AceitoPorNome
    FROM FinRepasses r LEFT JOIN MembroReferencia mp ON mp.MembroId = r.MandadoPor LEFT JOIN MembroReferencia ap ON ap.MembroId = r.AceitoPor
    WHERE r.CongregacaoId = @c AND r.Ultimo = 1 AND r.Situacao = 'ACEITO' AND (@m IS NULL OR r.Mes = @m)
    ORDER BY r.Mes DESC`)).recordset[0];
  if (!r) return null;
  // #159 (o I2 do portão): o mês refeito no novo fechamento de um mês reaberto, com as contas do relatório refeito e a marca, como o relatório
  const refeito = await fechamentoMes.refeitoDoMes(() => pool.request(), congregacaoId, iso(r.Mes).slice(0, 7));
  const f = refeito || r;
  return {
    mes: iso(r.Mes), codigo: r.Codigo, codigoMural: r.CodigoMural, mandadoPor: r.MandadoPorNome ? { nome: r.MandadoPorNome, sexo: r.MandadoPorSexo || null } : null,
    aceitoPor: r.AceitoPorNome ? { nome: r.AceitoPorNome } : null,
    fechamento: { arrecadado: c(f.Arrecadado), despesas: c(f.Despesas), liquido: c(f.Liquido), parteGeral: c(f.ParteGeral),
      provisorio: Number(r.FechamentoProvisorio) === 1 || r.FechamentoProvisorio === true, refeitoEm: refeito ? refeito.Dia : null }
  };
}

// quem tem hoje a tesouraria da congregação (um dos cargos da tesouraria, com o escopo dela)
async function tesourariaDa(pool, congregacaoId) {
  const r = (await pool.request().input("c", sql.Int, congregacaoId).input("p1", sql.NVarChar(100), PAPEIS_DA_TESOURARIA[0]).input("p2", sql.NVarChar(100), PAPEIS_DA_TESOURARIA[1]).query(`
    SELECT TOP 1 m.Nome, m.Sexo FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId AND p.Nome IN (@p1, @p2)
    JOIN MembroReferencia m ON m.MembroId = l.MembroId
    WHERE l.EscopoTipo = 'CONGREGACAO' AND l.EscopoId = @c AND m.Status = 'ATIVO' AND ${acessoVigente("l")}
    ORDER BY l.LiderancaId DESC`)).recordset[0];
  return r ? { nome: r.Nome, sexo: r.Sexo || null } : null;
}

// o cargo ministerial de uma pessoa (o tratamento da assinatura: "Pr.", "Pb.", "Ev.")
async function cargoMinisterialDe(pool, membroId) {
  const r = (await pool.request().input("m", sql.Int, membroId).query(`SELECT CargoMinisterial FROM MembroReferencia WHERE MembroId = @m`)).recordset[0];
  return r ? r.CargoMinisterial || null : null;
}

// o mural de um mês fechado. As assinaturas: o Tesoureiro Geral é quem aceitou o último repasse (o fechamento); a tesouraria local, quem tem o
// cargo hoje (sem ninguém no cargo, quem mandou o último repasse), com o sexo do cadastro; o dirigente, o de hoje, com o cargo ministerial (sem
// dirigente, a linha fica em branco)
async function montar(pool, congregacaoId, f, { comAssinaturas = true } = {}) {
  const p = await lancamentos.planilha(pool, { congregacaoId, mes: f.mes, podeLancar: false });
  if (p.naoExiste) return null;
  let assinaturas = {};
  if (comAssinaturas) {
    const [local, dirigente] = [await tesourariaDa(pool, congregacaoId), await dirigenteDa(pool, congregacaoId)];
    const cargo = dirigente ? await cargoMinisterialDe(pool, dirigente.membroId) : null;
    assinaturas = { tesoureiroGeral: f.aceitoPor, tesourariaLocal: local || f.mandadoPor, dirigente: dirigente ? { nome: dirigente.nome, cargoMinisterial: cargo } : null };
  }
  return regra.montarMural({ congregacao: p.congregacao.nome, mes: f.mes, linhas: p.linhas, fechamento: f.fechamento, codigo: f.codigoMural, assinaturas });
}

/** o mural do mês pedido (ou do último fechado) de uma congregação já conferida no escopo pela rota */
async function mural(pool, { congregacaoId, mes }) {
  const f = await fechamentoDoMes(pool, congregacaoId, mes);
  if (!f) return { sucesso: true, vazio: true, mes: mes || null, mural: null };
  const m = await montar(pool, congregacaoId, f);
  if (!m) return { naoExiste: true };
  return { sucesso: true, vazio: false, mes: f.mes, mural: m };
}

/** a conferência pública de um código já lido (finMural.lerCodigo): o recibo de um repasse aceito (o Codigo dele), ou uma folha do mural do mês
 *  (o CodigoMural do último repasse, com o número da folha; a 217) */
async function conferir(pool, { codigo, folha }) {
  const coluna = folha === null ? "Codigo" : "CodigoMural";   // um dos dois nomes fixos, nunca o que veio de fora
  const r = (await pool.request().input("cod", sql.NVarChar(9), codigo).query(`
    SELECT r.CongregacaoId, r.Mes, r.Ultimo, r.ReciboAno, r.ReciboNumero, r.Entregue, CONVERT(char(10), DATEADD(HOUR, -3, r.AceitoEm), 23) AS AceitoDia,
           cg.Nome AS Congregacao
    FROM FinRepasses r JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId
    WHERE r.${coluna} = @cod AND r.Situacao = 'ACEITO'`)).recordset[0];
  if (!r) return null;
  const ultimo = Number(r.Ultimo) === 1 || r.Ultimo === true;
  if (folha === null) {
    return regra.conferenciaDoRecibo({ numero: R.numeroDoRecibo(Number(r.ReciboAno), Number(r.ReciboNumero)), congregacao: r.Congregacao, mes: iso(r.Mes),
      aceitoEm: r.AceitoDia, entregue: c(r.Entregue), ultimo });
  }
  if (!ultimo) return null;
  const f = await fechamentoDoMes(pool, Number(r.CongregacaoId), iso(r.Mes));
  if (!f || f.codigoMural !== codigo) return null;
  const m = await montar(pool, Number(r.CongregacaoId), f, { comAssinaturas: false });
  return m ? regra.conferenciaDaFolha(m, folha) : null;
}

module.exports = { mural, conferir, fechamentoDoMes };
