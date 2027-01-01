// shared/saidaRolDepois.js (FASE 10, Membros, #78) — o que vem DEPOIS do commit da saída do rol, igual nas duas portas: a do próprio membro (api/MinhaSaida) e a da
// secretaria, por quem não usa o aplicativo (api/SaidasDoRol). Nada daqui derruba a resposta: a saída já valeu.
const { sql } = require("./db");
const { enviarEmailNotificacao } = require("./notificacaoEmail");
const travaPermissoes = require("./travaPermissoes");
const { registrarAuditoria } = require("./auditoria");

/** manda o e-mail e diz se saiu: true, false (não saiu) ou null (a ficha não tem e-mail) */
async function mandarEmail({ email, titulo, mensagem }) {
  if (!email) return null;
  try {
    return !!(await enviarEmailNotificacao({ email, titulo, mensagem }));
  } catch (e) {
    console.error("[SAIDA] o e-mail das cartas não saiu:", e && e.message);
    return false;
  }
}

// se o e-mail saiu, nas saídas do pedido (a de quem saiu e as dos filhos que saíram junto): as "Minhas cartas" dizem para onde as cartas foram, e a Geral vê
// "e-mail" ou "sem e-mail na ficha" nas cartas pedidas pela secretaria. Sem a marca, as telas só não dizem para onde o e-mail foi.
async function marcarAvisoPorEmail(pool, saidaId, enviado) {
  try {
    await pool.request().input("saidaId", sql.Int, saidaId).input("enviado", sql.Bit, enviado)
      .query("UPDATE SaidasDoRol SET AvisoPorEmail = @enviado WHERE SaidaId = @saidaId OR JuntoComSaidaId = @saidaId");
  } catch (e) {
    console.error("[SAIDA] a marca do e-mail não foi gravada:", e && e.message);
  }
}

/** saiu o último que administra os acessos: a Geral é avisada, e o aviso fica na trilha */
async function avisarSeEraOUltimo(pool, feito, { membroId, por }) {
  if (!feito.ultimoAdministrador) return;
  const { saidaId, protocolo } = feito.saidas[0];
  const aviso = await travaPermissoes.avisarGeralSaidaDoUltimoPelaCarta(pool, { saidaId, protocolo, membroId });
  await registrarAuditoria({ tabela: "SaidasDoRol", registroId: saidaId, acao: "Avisou a Geral: saiu o último que administra os acessos", usuarioId: por, dadosDepois: aviso });
}

module.exports = { mandarEmail, marcarAvisoPorEmail, avisarSeEraOUltimo };
