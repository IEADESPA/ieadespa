// ComunicacaoFila (v7.12) — uma rodada da fila de comunicados (celular e e-mail), chamada a cada 15 minutos pelo workflow rotinas-comunicacao.yml (segredo da rotina).
// POST /api/comunicacao-fila-interna   cabeçalhos: x-cron-secret; x-somente-se-pendente (pergunta antes à marca no Storage e não abre o banco se a fila está vazia)
//
// O serviço de e-mail do Azure aceita 30 por minuto e 100 por hora no domínio da Igreja: cada rodada manda até COMUNICACAO_EMAILS_POR_RODADA e nunca passa de
// COMUNICACAO_EMAILS_POR_HORA na última hora (Catálogos → Prazos). A rodada diária das 7h (NotificacoesAgendador) NÃO manda a fila: só aplica a retenção e regrava a marca.
const { getPool } = require("../shared/db");
const { exigirSegredoRotina } = require("../shared/cronAuth");
const marca = require("../shared/comunicacaoFilaMarca");
const db = require("../shared/comunicacaoDb");
const acessos = require("../shared/acessoEmailDb");

const EMAILS_POR_RODADA = 20;          // os acessos e os comunicados juntos (o serviço aceita 30 por minuto; o resto é do "Esqueci a senha")

// #356 (31/12/2026): a mesma passada manda antes a fila do acesso por e-mail (shared/acessoEmailDb.js), que tem a marca dela; de madrugada, não.
//
// Trava 7-C: a rotina passa 24 horas por dia. Das 23h às 6h ela chama com `x-somente-sistema`: só o aviso do sistema (a crise do Regimento Art. 161-B, que não espera a
// manhã) sai, e o banco só é aberto se a marca disser que há aviso do sistema na fila (ou se a marca não souber dizer). O comunicado comum continua esperando as 6h.
module.exports = async function (context, req) {
  if (!exigirSegredoRotina(req, context)) return;
  const somenteSistema = !!(req.headers && req.headers["x-somente-sistema"]);
  if ((req.headers && req.headers["x-somente-se-pendente"]) || somenteSistema) {
    const g = await marca.lerGuardada();
    let ocioso = g && (g.pendentes === 0 || (somenteSistema && g.sistema === 0));
    if (ocioso && !somenteSistema) { const a = await marca.lerGuardada(acessos.FILA); ocioso = a && a.pendentes === 0; }
    if (ocioso) { context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, ocioso: true } }; return; }
  }
  // a falha de uma fila não segura a outra; no fim, a rodada responde 500 e a rotina fica vermelha
  let falhou = false, enviados = 0;
  if (!somenteSistema) {
    try {
      const a = await acessos.mandar(await getPool(), { orcamentoMs: 12000 });
      enviados = a.enviados.length;
      context.log(`[ACESSO POR E-MAIL] rodada: ${enviados} enviado(s), ${a.falharam.length} sem sair.`);
    } catch (e) {
      falhou = true;
      context.log.error("[ACESSO POR E-MAIL] rodada da fila:", e && e.message);
      await marca.gravar(null, 0, { fila: acessos.FILA });
    }
  }
  try {
    const r = await db.processarFila(await getPool(), enviados ? { somenteSistema, maxEmails: EMAILS_POR_RODADA - enviados } : { somenteSistema });
    context.log(`[COMUNICACAO] rodada: celular ${r.push.aceitos}, e-mail ${r.email.aceitos} (cota ${r.email.cota}, adiados ${r.email.adiados}), na fila ${r.pendentes}.`);
    context.res = { status: falhou ? 500 : 200, headers: { "Content-Type": "application/json" }, body: { sucesso: !falhou, ...r } };
  } catch (e) {
    context.log.error("[COMUNICACAO] rodada da fila:", e && e.message);
    await marca.gravar(null);
    context.res = { status: 500, headers: { "Content-Type": "application/json" }, body: { sucesso: false } };
  }
};
