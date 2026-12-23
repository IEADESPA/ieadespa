// shared/abandonoAvisos.js (FASE 10, Membros, fatia 4, #78) — os avisos do abandono, sempre DEPOIS do commit: o aviso à pessoa (no sino e no e-mail, com os 15
// dias), a aprovação (também nos dois, com o prazo do recurso) e a resposta dela a quem pediu ou ao dirigente (só no sino). Nada daqui derruba a resposta: o ato já valeu.
const notificacoes = require("./notificacoes");
const { mandarEmail } = require("./saidaRolDepois");
const { dataBr } = require("./saidaMembro");
const { pedidoDeFora } = require("./abandono");

const REFERENCIA = { categoria: "MEMBROS", referenciaTabela: "ProcedimentosAbandono" };
async function noSino(pool, aviso) {
  try { return await notificacoes.criarNotificacao(pool, { ...REFERENCIA, ...aviso }); } catch (e) { console.error("[ABANDONO] o aviso não entrou no sino:", e && e.message); return null; }
}

// o e-mail do aviso e a marca dele no sino: "EMAIL", "NAO_SAIU" (o e-mail falhou) ou "SEM_EMAIL" (a ficha não tem)
async function porEmail(pool, criada, carta) {
  const saiu = await mandarEmail(carta);
  if (saiu && criada && criada.notificacaoId) {
    try { await notificacoes.marcarEmailEnviado(pool, criada.notificacaoId); } catch (e) { console.error("[ABANDONO] a marca do e-mail não foi gravada:", e && e.message); }
  }
  return saiu === null ? "SEM_EMAIL" : saiu ? "EMAIL" : "NAO_SAIU";
}

/** o aviso à pessoa. `onde`: de onde se pediu (ProcedimentosAbandono.PedidoOnde); sem ele, a congregação. Devolve para onde foi: "EMAIL", "NAO_SAIU" (o e-mail falhou) ou "SEM_EMAIL" (a ficha não tem) */
async function avisarPessoa(pool, { id, prazoAte, onde, pessoa }) {
  const deFora = pedidoDeFora(onde, pessoa.congregacao);
  const titulo = `Um aviso da ${deFora || "sua congregação"}`;
  const mensagem = `A ${deFora || `congregação ${pessoa.congregacao}`} pediu o registro de abandono, porque você está há mais de 90 dias sem comunhão. Você tem 15 dias, até ${dataBr(prazoAte)}, para se manifestar. Sentimos a sua falta.`;
  const criada = await noSino(pool, { regraChave: "ABANDONO_AVISO", destinatarioMembroId: pessoa.membroId, referenciaId: id, titulo, mensagem });
  return porEmail(pool, criada, { email: pessoa.email, titulo,
    mensagem: `A paz do Senhor, ${pessoa.nome}.\n\n${mensagem}\n\nPara responder, entre no aplicativo e abra os avisos (o sino): você pode dizer que quer voltar a frequentar, pedir para conversar com o pastor ou pedir a sua carta de mudança. Se você não usa o aplicativo, procure a secretaria da sua congregação.\n\nIEADESPA` });
}

/** a aprovação da Câmara a cada pessoa que saiu, com o prazo do recurso. Devolve os nomes de quem o e-mail não alcançou: a Geral avisa de outro jeito */
async function avisarAprovacao(pool, { sairam, reuniao, recursoAte }) {
  const foram = await Promise.all(sairam.map(async (p) => {
    const titulo = "A decisão sobre o seu registro de abandono";
    const mensagem = `Na reunião de ${dataBr(reuniao)}, a Câmara de liderança aprovou o registro de abandono, e você saiu do rol de membros. Você pode recorrer à Assembleia: o prazo é de 30 dias, até ${dataBr(recursoAte)}.`;
    const criada = await noSino(pool, { regraChave: "ABANDONO_APROVADO", destinatarioMembroId: p.membroId, referenciaId: p.id, titulo, mensagem });
    const foi = await porEmail(pool, criada, { email: p.email, titulo,
      mensagem: `A paz do Senhor, ${p.nome}.\n\n${mensagem}\n\nPara recorrer, ou para voltar a frequentar, procure a secretaria da sua congregação ou a Secretaria Geral. As portas da igreja continuam abertas para você.\n\nIEADESPA` });
    return foi === "EMAIL";
  }));
  return sairam.filter((_, i) => !foram[i]).map((p) => p.nome);
}

/** a resposta da pessoa: "quero voltar" vai a quem pediu; "quero conversar" vai ao dirigente e, sem dirigente, a quem pediu */
async function avisarResposta(pool, { resposta, caso, dirigente, hoje }) {
  const quando = `em ${dataBr(hoje)}, ao responder ao aviso de abandono`;
  if (resposta === "VOLTAR") {
    if (caso.pedidoPorId) await noSino(pool, { regraChave: "ABANDONO_VOLTAR", destinatarioMembroId: caso.pedidoPorId, referenciaId: caso.id, titulo: `${caso.nome} quer voltar a frequentar`,
      mensagem: `${caso.nome}, de ${caso.congregacao}, disse que quer voltar a frequentar, ${quando}. O pedido de abandono foi arquivado: fale com a pessoa.` });
    return;
  }
  const para = dirigente ? dirigente.membroId : caso.pedidoPorId;
  if (para) await noSino(pool, { regraChave: "ABANDONO_PASTOR", destinatarioMembroId: para, referenciaId: caso.id, titulo: `${caso.nome} quer conversar com o pastor`,
    mensagem: `${caso.nome}, de ${caso.congregacao}, pediu para conversar com o pastor, ${quando}. O pedido continua aberto até alguém arquivar ou a Câmara de liderança decidir.` });
}

module.exports = { avisarPessoa, avisarAprovacao, avisarResposta };
