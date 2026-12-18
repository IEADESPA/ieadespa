// shared/db.js
// Conexão única (pool) com o Azure SQL, reaproveitada por todas as Functions.
// Usa process.env.SQL_CONNECTION_STRING — definida em api/local.settings.json
// (desenvolvimento) e nas configurações da Function App (produção).
const sql = require("mssql");

let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(process.env.SQL_CONNECTION_STRING);
    poolPromise.catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

// Helper: executa uma query com parâmetros tipados.
// Uso: await executar("SELECT ... WHERE X = @x", [{ nome: "x", tipo: sql.Int, valor: 1 }])
async function executar(query, inputs = []) {
  const pool = await getPool();
  const request = pool.request();
  for (const { nome, tipo, valor } of inputs) {
    request.input(nome, tipo, valor);
  }
  return request.query(query);
}

// Desfaz a transação (no erro). Uma transação do mssql 12 aceita UM pedido por vez: com um pedido ainda em curso nela, o rollback é RECUSADO
// (EREQINPROG), e engolir essa recusa deixava a transação aberta, a conexão presa e as travas seguras por mais de 1 hora (a issue #197, 17/12/2026).
// Recusado o rollback, a conexão da transação é fechada (o banco desfaz a transação e solta as travas) e volta ao pool, que descarta a conexão
// fechada no próximo uso. A recusa não sobe: quem chama já está saindo com o erro de verdade. Sem conexão presa, o banco já desfez (XACT_ABORT).
// `_acquiredConnection` é onde o mssql guarda a conexão da transação (lib/tedious/transaction.js); `parent` é o pool.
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

module.exports = { getPool, executar, sql, desfazerTransacao };
