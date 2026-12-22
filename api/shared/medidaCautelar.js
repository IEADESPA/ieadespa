// shared/medidaCautelar.js (#224, 22/12/2026) — A MEDIDA CAUTELAR QUE VALE: a regra num lugar só.
//
// A medida com o acesso ao sistema suspenso (Art. 45 §1º, I; GestaoMedidasCautelares) encerra todo cargo da pessoa e não tem "levantar": a Secretaria Geral
// repõe dando um cargo de novo, na tela de Liderança (GestaoLideranca, uma pessoa por vez) ou na Estrutura (a posse, o acesso sem cargo, o 2º que passa a 1º).
// Nesse ato, na mesma transação do cargo, a medida recebe RepostaEm (migração 230) e deixa de valer de vez: o cargo reposto que acaba depois não a traz de
// volta. Uma medida nova é outra linha, e vale. O lote da Liderança e a virada do ano não repõem ninguém.
//
// Quem pergunta: a entrada (shared/entradaPessoa.js), quem pode pôr em cargo (shared/estruturaDb.js), o lote (GestaoLideranca) e o aviso da crise
// (shared/criseSegurancaDb.js e shared/comunicacaoDb.js). Nenhum outro arquivo escreve esta condição (o teste medidaCautelarRegra.test.js confere).
const { sql } = require("./db");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const VALE = "SuspenderAcessoSistema = 1 AND RepostaEm IS NULL";
/** a condição, para dentro de outra consulta: `pessoa` é o apelido da tabela que tem o MembroId */
const temMedidaSql = (pessoa) => `EXISTS (SELECT 1 FROM MedidasCautelares WHERE MembroId = ${pessoa}.MembroId AND ${VALE})`;

async function temMedidaQueVale(executor, membroId) {
  const r = await executor.request().input("m", sql.Int, membroId).query(`SELECT TOP 1 1 AS Tem FROM MedidasCautelares WHERE MembroId = @m AND ${VALE}`);
  return r.recordset.length > 0;
}

/** a Geral repôs a pessoa num cargo: as medidas dela que valiam deixam de valer, com a trilha. Sempre na transação do cargo: se ele não grava, a marca não fica. */
async function marcarReposicao(transacao, membroId, usuarioId) {
  const r = await new sql.Request(transacao).input("m", sql.Int, membroId)
    .query(`UPDATE MedidasCautelares SET RepostaEm = SYSUTCDATETIME() OUTPUT INSERTED.MedidaId WHERE MembroId = @m AND ${VALE}`);
  for (const { MedidaId } of r.recordset || []) {
    await registrarAuditoriaNaTransacao(transacao, { tabela: "MedidasCautelares", registroId: MedidaId, acao: "A Geral repôs a pessoa num cargo: a medida deixou de valer",
      usuarioId: usuarioId || null, dadosDepois: { membroId } });
  }
}

module.exports = { temMedidaSql, temMedidaQueVale, marcarReposicao };
