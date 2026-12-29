// shared/transacao.js — como a transação do mssql termina (api/CLAUDE.md, regra 7). Sem o driver: só usa o objeto da transação, então os testes que
// simulam o shared/db.js inteiro continuam passando por aqui de verdade.
//
// Uma transação do mssql 12 aceita UM pedido por vez: com um pedido ainda em curso nela, o rollback e o commit são RECUSADOS (EREQINPROG). Engolir
// essa recusa deixava a transação aberta, a conexão presa e as travas seguras por mais de 1 hora (a issue #197, 17/12/2026). Por isso nenhum módulo
// chama o rollback direto (a issue #200; o teste rollbackSoPeloDesfazer.test.js varre a API).

// Desfaz a transação (no erro e na recusa). Recusado o rollback, a conexão da transação é fechada (o banco desfaz a transação e solta as travas) e
// volta ao pool, que descarta a conexão fechada no próximo uso. A recusa não sobe: quem chama já está saindo com o erro de verdade ou com a resposta da
// recusa. Sem conexão presa, o banco já desfez (XACT_ABORT) ou a transação já terminou. `_acquiredConnection` é onde o mssql guarda a conexão da
// transação (lib/base/transaction.js) e `parent` é o pool: o teste desfazerTransacaoDriver.test.js prende esses nomes ao driver de verdade.
async function desfazerTransacao(transacao) {
  try {
    await transacao.rollback();
  } catch (_) {
    const conexao = transacao._acquiredConnection;
    if (!conexao) return;
    transacao._acquiredConnection = null;
    try { conexao.close(); } catch (_) { /* já fechada */ }
    try { transacao.parent.release(conexao); } catch (_) { /* o pool já a soltou */ }
  }
}

// Fecha a transação: com `ok`, o commit; sem, o desfazerTransacao. O commit que falha (recusado com um pedido em curso, ou a transação já desfeita pelo
// banco) também desfaz e o erro sobe: nunca a transação aberta, e nunca "gravado" na tela sem ter gravado (a #200).
async function fecharTransacao(transacao, ok) {
  if (!ok) return desfazerTransacao(transacao);
  try {
    await transacao.commit();
  } catch (e) {
    await desfazerTransacao(transacao);
    throw e;
  }
}

module.exports = { desfazerTransacao, fecharTransacao };
