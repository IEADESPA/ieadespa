// FecharMesTesouraria (v4.1)
// Fecha o mês de uma congregação: soma os lançamentos, aplica as deduções
// fixas (aluguel/lote) e o rateio (Art. 118) — tudo via shared/tesouraria.js,
// NUNCA digitado à mão. Uma vez fechado, os lançamentos daquele mês ficam
// travados (GestaoLancamentosTesouraria bloqueia novo lançamento e exclusão).
// POST /api/tesouraria-fechamento -> { congregacaoId, mesReferencia }
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const tesouraria = require("../shared/tesouraria");
const antigo = require("../shared/finAntigo");
const { mesReferenciaValido } = require("../shared/financeiroSeguro");
const { DISTRITO_DO_MES } = require("../shared/distritos");


module.exports = async function (context, req) {
  if (!auth.exigirPost(req, context)) return;   // só POST: o GET e o HEAD não entram nem para quem só vê (#158, portão de 10/12/2026)
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;

  const { congregacaoId, mesReferencia } = req.body || {};
  if (!congregacaoId || !mesReferenciaValido(mesReferencia)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe congregacaoId e mesReferencia (AAAA-MM)." } };
    return;
  }

  const pool = await getPool();
  const cong = await pool.request().input("id", sql.Int, congregacaoId).query(`
    SELECT Nome, ValorAluguelMensal, ValorLoteMensal, PercentualRetencaoLocal FROM Congregacoes WHERE CongregacaoId = @id
  `);
  if (cong.recordset.length === 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Congregação não encontrada." } };
    return;
  }
  const congregacao = cong.recordset[0];
  if (!auth.estaNoEscopo(usuario, congregacao.Nome)) {
    context.res = { status: 403, body: { sucesso: false, mensagem: "Fora do seu escopo de atuação." } };
    return;
  }

  // #317: a tela nova já recebe isto (shared/finAntigo.js)
  const recusa = antigo.recusaDoFechamento(mesReferencia);
  if (recusa) {
    context.res = { status: 200, body: { sucesso: false, mensagem: recusa } };
    return;
  }

  const jaFechado = await pool.request()
    .input("congregacaoId", sql.Int, congregacaoId).input("mesReferencia", sql.Char(7), mesReferencia)
    .query(`SELECT TOP 1 FechamentoId FROM FechamentosTesouraria WHERE CongregacaoId = @congregacaoId AND MesReferencia = @mesReferencia`);
  if (jaFechado.recordset.length > 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Este mês já está fechado." } };
    return;
  }

  // v4.3: um autolançamento do dizimista ainda PENDENTE de confirmação do
  // Tesoureiro não pode travar o mês nem entrar no total sem confirmação —
  // fecha o mês só depois de toda pendência resolvida (confirmada ou rejeitada).
  const pendentes = await pool.request()
    .input("congregacaoId", sql.Int, congregacaoId).input("mesReferencia", sql.Char(7), mesReferencia)
    .query(`SELECT COUNT(*) AS quantidade FROM LancamentosTesouraria
            WHERE CongregacaoId = @congregacaoId AND MesReferencia = @mesReferencia AND StatusConfirmacao = 'PENDENTE'`);
  if (pendentes.recordset[0].quantidade > 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Há autolançamento(s) de dizimista aguardando confirmação neste mês — confirme ou rejeite antes de fechar." } };
    return;
  }

  // Só lançamentos ATIVOS e CONFIRMADOS entram na soma — um cancelado (folha
  // arrancada do bloco) preserva o Termo nº pro relatório, mas não conta no
  // total; um autolançamento rejeitado nunca chegou a ser recebido de fato.
  // Categoria não importa aqui: Dízimo, Oferta, Entrada de Departamento,
  // Revista, Congresso etc. entram todas do mesmo jeito (CategoriasEntrada,
  // v4.1.5) — a supervisão é este próprio fechamento + a liberação da Geral.
  const soma = await pool.request()
    .input("congregacaoId", sql.Int, congregacaoId).input("mesReferencia", sql.Char(7), mesReferencia)
    .query(`SELECT ISNULL(SUM(Valor), 0) AS total, COUNT(*) AS quantidade FROM LancamentosTesouraria
            WHERE CongregacaoId = @congregacaoId AND MesReferencia = @mesReferencia AND Status = 'ATIVO' AND StatusConfirmacao = 'CONFIRMADO'`);
  const { total: totalRecebido, quantidade } = soma.recordset[0];
  if (quantidade === 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Não há lançamentos ativos neste mês para fechar." } };
    return;
  }

  const valorAluguel = congregacao.ValorAluguelMensal || 0;
  const valorLote = congregacao.ValorLoteMensal || 0;
  const percentualRetencao = congregacao.PercentualRetencaoLocal;
  const { totalFinal, valorRetidoLocal, valorRepasseGeral } = tesouraria.calcularFechamento({
    totalRecebido, valorAluguel, valorLote, percentualRetencao
  });

  const criado = await pool.request()
    .input("congregacaoId", sql.Int, congregacaoId)
    .input("mesReferencia", sql.Char(7), mesReferencia)
    .input("totalRecebido", sql.Decimal(10, 2), totalRecebido)
    .input("valorAluguel", sql.Decimal(10, 2), valorAluguel)
    .input("valorLote", sql.Decimal(10, 2), valorLote)
    .input("totalFinal", sql.Decimal(10, 2), totalFinal)
    .input("percentualRetencaoLocal", sql.Decimal(5, 2), percentualRetencao)
    .input("valorRetidoLocal", sql.Decimal(10, 2), valorRetidoLocal)
    .input("valorRepasseGeral", sql.Decimal(10, 2), valorRepasseGeral)
    .input("fechadoPor", sql.Int, usuario.membroId)
    // v9.3 — RepasseDistritoId: o Distrito que recebe o repasse deste mês, decidido AGORA (o território de hoje e o período com decreto da CLI); NULL = a Sede.
    // Gravado aqui para que mudar o território depois não reescreva o passado (shared/distritos.js, DISTRITO_DO_MES).
    .query(`INSERT INTO FechamentosTesouraria
              (CongregacaoId, MesReferencia, TotalRecebido, ValorAluguel, ValorLote, TotalFinal,
               PercentualRetencaoLocal, ValorRetidoLocal, ValorRepasseGeral, FechadoPor, RepasseDistritoId)
            OUTPUT INSERTED.FechamentoId
            SELECT @congregacaoId, @mesReferencia, @totalRecebido, @valorAluguel, @valorLote, @totalFinal,
                   @percentualRetencaoLocal, @valorRetidoLocal, @valorRepasseGeral, @fechadoPor, ${DISTRITO_DO_MES("@congregacaoId", "@mesReferencia")}`);
  const fechamentoId = criado.recordset[0].FechamentoId;

  await pool.request().input("fechamentoId", sql.Int, fechamentoId)
    .input("congregacaoId", sql.Int, congregacaoId).input("mesReferencia", sql.Char(7), mesReferencia)
    .query(`UPDATE LancamentosTesouraria SET FechamentoId = @fechamentoId WHERE CongregacaoId = @congregacaoId AND MesReferencia = @mesReferencia`);

  await registrarAuditoria({
    tabela: "FechamentosTesouraria", registroId: fechamentoId, acao: "Fechou o mês da tesouraria local", usuarioId: usuario.membroId,
    dadosDepois: { congregacaoId, mesReferencia, totalRecebido, valorAluguel, valorLote, totalFinal, valorRetidoLocal, valorRepasseGeral }
  });

  context.res = {
    status: 201, headers: { "Content-Type": "application/json" },
    body: {
      sucesso: true, mensagem: "✅ Mês fechado.", fechamentoId,
      totalRecebido, valorAluguel, valorLote, totalFinal, percentualRetencaoLocal: percentualRetencao, valorRetidoLocal, valorRepasseGeral
    }
  };
};
