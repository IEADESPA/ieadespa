// EstruturaRotina (FASE 10, módulo 3, Estrutura; desenho aprovado: r37-endereco, 08/12/2026) — a rotina das 7h da Estrutura.
// Encerra os pontos de culto marcados para parar até hoje ("Encerrar este ponto", com a data "A partir de": shared/estruturaIgrejasDb.aplicarPontosEncerrados),
// um por transação. Chamada pelo job "notificacoes" de .github/workflows/rotinas-diarias.yml, depois do aquecimento do banco.
//
// Sem sessão de usuário: só roda com o segredo certo no cabeçalho (shared/cronAuth.js, o mesmo das outras rotinas), porque o Azure Static Web Apps
// (modelo gerenciado) não aceita timerTrigger. Um ponto que falhou responde 500: o job fica vermelho e o aviso de falha sai; os outros já foram feitos.
const { getPool } = require("../shared/db");
const { exigirSegredoRotina } = require("../shared/cronAuth");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { aplicarPontosEncerrados } = require("../shared/estruturaIgrejasDb");

module.exports = async function (context, req) {
  if (!exigirSegredoRotina(req, context)) return;
  const json = { "Content-Type": "application/json" };
  try {
    const pool = await getPool();
    const pontos = await aplicarPontosEncerrados(pool, hojeBrasilia(), { log: context.log });
    context.log(`[EstruturaRotina] pontos de culto: ${pontos.encerrados} encerrado(s), ${pontos.falhas} falha(s).`);
    context.res = { status: pontos.falhas ? 500 : 200, headers: json, body: { sucesso: !pontos.falhas, pontos } };
  } catch (e) {
    context.log.error("[EstruturaRotina]", e && e.message);
    context.res = { status: 500, headers: json, body: { sucesso: false, mensagem: "A rotina da Estrutura não terminou." } };
  }
};
