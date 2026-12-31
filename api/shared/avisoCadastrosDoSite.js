// shared/avisoCadastrosDoSite.js (#338, 30/12/2026) — o aviso no sino da Secretaria Geral quando os cadastros do site ("Quero me cadastrar"), no dia de
// Belém, chegam perto do limite: dá tempo de olhar a fila antes de o site pedir para tentar amanhã. Um aviso por dia para cada pessoa (a referência é o
// dia). Nunca derruba o cadastro de ninguém: a falha fica no log, e o próximo cadastro do site tenta de novo.
const notificacoes = require("./notificacoes");

const REGRA = "CADASTROS_DO_SITE_NO_LIMITE";
const PARTE = 0.8;   // com 1.500 por dia, avisa a partir do 1.200º
const numero = (n) => n.toLocaleString("pt-BR");
let avisadoEm = null;   // o dia já avisado por este servidor: não pergunta ao banco a cada cadastro depois do aviso

async function avisarPertoDoLimite(pool, { doDia, teto, hojeISO, log }) {
  if (!(doDia >= teto * PARTE) || avisadoEm === hojeISO) return;
  try {
    const quem = await notificacoes.resolverDestinatariosPorPermissao(pool, { permissao: "pessoas", nivel: "GLOBAL", soEscopoGeral: true });
    for (const { membroId } of quem) {
      await notificacoes.criarNotificacao(pool, { regraChave: REGRA, destinatarioMembroId: membroId, categoria: "ADMINISTRACAO", titulo: "Muitos cadastros pelo site hoje",
        mensagem: `Hoje já chegaram ${numero(doDia)} cadastros pelo site, sem contar os descartados como falsos. O limite é de ${numero(teto)} por dia: depois dele, o site pede para tentar amanhã. Veja a Fila de cadastros, em Membros: cada cadastro falso descartado abre lugar para outro.`,
        referenciaTabela: "PreCadastrosDoDia", referenciaId: Number(hojeISO.replace(/-/g, "")) });
    }
    if (quem.length) avisadoEm = hojeISO;
  } catch (e) {
    log.error("[PreCadastroSite] o aviso do limite do dia não saiu:", e && e.message);
  }
}

module.exports = { avisarPertoDoLimite, REGRA };
