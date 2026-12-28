// EstruturaRotina (FASE 10, módulo 3, Estrutura; desenhos aprovados: r37-endereco, r35-mudar e r36-agenda) — a rotina das 7h da Estrutura.
//  1. encerra os pontos de culto marcados para parar até hoje ("Encerrar este ponto", com a data "A partir de": shared/estruturaIgrejasDb.aplicarPontosEncerrados);
//  2. aplica as mudanças de área e os fechamentos marcados até hoje, com a numeração que desce no dia seguinte ao fechamento
//     (shared/estruturaMudancasDb.aplicarMudancas); as sessões caem quando uma vale;
//  3. estende as datas da regra das ceias gerais até o fim do ano que vem (r36-agenda, 08/12: shared/estruturaCeiaRegraDb.garantirCeias);
//  4. apaga os termos de posse que passaram dos 5 anos de guarda depois do fim do mandato (r35-guardados; o portão de 15/12, I-5:
//     shared/estruturaTermosGuardadosDb.eliminarTermosVencidos).
//  5. passa as pessoas para o departamento da idade delas (#244: quem fez 12 ou 31 anos, e quem casou): shared/departamentoDaIdade.passarPelaIdade.
// Cada um por transação; um passo que falha não segura o outro. Chamada pelo job "notificacoes" de .github/workflows/rotinas-diarias.yml, depois do
// aquecimento do banco.
//
// Sem sessão de usuário: só roda com o segredo certo no cabeçalho (shared/cronAuth.js, o mesmo das outras rotinas), porque o Azure Static Web Apps
// (modelo gerenciado) não aceita timerTrigger. Uma falha responde 500: o job fica vermelho e o aviso de falha sai; o resto já foi feito.
const { getPool } = require("../shared/db");
const { exigirSegredoRotina } = require("../shared/cronAuth");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { aplicarPontosEncerrados } = require("../shared/estruturaIgrejasDb");
const { aplicarMudancas } = require("../shared/estruturaMudancasDb");
const { garantirCeias } = require("../shared/estruturaCeiaRegraDb");
const { eliminarTermosVencidos } = require("../shared/estruturaTermosGuardadosDb");
const { passarPelaIdade } = require("../shared/departamentoDaIdade");

module.exports = async function (context, req) {
  if (!exigirSegredoRotina(req, context)) return;
  const json = { "Content-Type": "application/json" };
  let pool;
  try {
    pool = await getPool();
  } catch (e) {
    context.log.error("[EstruturaRotina] sem o banco:", e && e.message);
    context.res = { status: 500, headers: json, body: { sucesso: false, mensagem: "A rotina da Estrutura não terminou." } };
    return;
  }
  const hoje = hojeBrasilia();
  // um passo que lança vira uma falha no resumo dele (sem detalhe na resposta); o outro passo roda do mesmo jeito
  const passo = async (nome, fn, vazio) => {
    try { return await fn(); } catch (e) { context.log.error(`[EstruturaRotina] ${nome}:`, e && e.message); return { ...vazio, falhas: 1, interrompido: true }; }
  };
  const pontos = await passo("pontos de culto", () => aplicarPontosEncerrados(pool, hoje, { log: context.log }), { encerrados: 0 });
  const mudancas = await passo("mudanças", () => aplicarMudancas(pool, hoje, { log: context.log }), { areas: 0, fechadas: 0, naoAplicadas: 0, desceram: 0 });
  const ceias = await passo("ceias gerais", async () => ({ ...(await garantirCeias(pool, hoje)), falhas: 0 }), { geradas: 0 });
  const termos = await passo("guarda dos termos", () => eliminarTermosVencidos(pool, hoje), { apagados: 0 });
  const departamentos = await passo("departamentos", async () => ({ ...(await passarPelaIdade(pool, hoje)), falhas: 0 }), { passaram: 0 });
  context.log(`[EstruturaRotina] pontos de culto: ${pontos.encerrados} encerrado(s), ${pontos.falhas} falha(s); mudanças: ${mudancas.areas} de área, `
    + `${mudancas.fechadas} fechada(s), ${mudancas.naoAplicadas} não aplicada(s), ${mudancas.desceram} número(s) descido(s), ${mudancas.falhas} falha(s); `
    + `ceias gerais: ${ceias.geradas} data(s) nova(s), ${ceias.falhas} falha(s); termos de posse: ${termos.apagados} apagado(s) depois dos 5 anos, ${termos.falhas} falha(s); departamentos: ${departamentos.passaram} pessoa(s) passaram pela idade, ${departamentos.falhas} falha(s).`);
  const falhou = !!(pontos.falhas || mudancas.falhas || ceias.falhas || termos.falhas || departamentos.falhas);
  context.res = { status: falhou ? 500 : 200, headers: json, body: { sucesso: !falhou, pontos, mudancas, ceias, termos, departamentos } };
};
