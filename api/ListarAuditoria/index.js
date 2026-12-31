// ListarAuditoria
// Lista os registros de auditoria, com filtros opcionais por tabela, usuário ou data.
// Uso: aba "Auditoria" da Secretaria (permissão "auditoria").
const auth = require("../shared/auth");
const { exigirGeral } = require("../shared/escopoRotas");
const { getPool, sql } = require("../shared/db");
const { DA_FICHA_EXCLUIDA } = require("../shared/excluirFicha");

module.exports = async function (context, req) {
  // A trilha é da igreja toda (a tabela AuditLog não tem congregação e guarda o antes/depois de qualquer cadastro, até de processo disciplinar): só o nível GERAL
  // (papel Global E escopo de todas as congregações) com a permissão de auditoria. Papel local com "auditoria", ou Global com escopo de lista, é recusado.
  const usuario = exigirGeral(req, context, "auditoria");
  if (!usuario) return;

  const { tabela, usuarioId, de, ate } = req.query || {};
  const dataInvalida = (v) => v && Number.isNaN(Date.parse(v));
  if ((tabela && (typeof tabela !== "string" || tabela.length > 50)) || (usuarioId && !auth.idDeRota(usuarioId)) || dataInvalida(de) || dataInvalida(ate)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Filtro inválido (tabela, usuarioId ou data)." } };
    return;
  }
  const pool = await getPool();
  const request = pool.request();

  // a linha de antes da exclusão da ficha (#341) é de quem saiu: vem marcada e sem os dados, porque o número pode ser de outra pessoa. A trilha não muda.
  // o nome de quem fez, só se a ficha dele já existia naquela hora: a matrícula vaga vai para outra pessoa, que não "assina" o que não fez (#341, #342)
  let query = `SELECT TOP 200 a.AuditId AS auditId, a.Tabela AS tabela, a.RegistroId AS registroId,
               a.Acao AS acao, a.UsuarioId AS usuarioId, m.Nome AS usuarioNome,
               CONVERT(varchar(33), a.DataHora, 126) AS dataHora, e.excluida AS fichaExcluida,
               CASE WHEN e.excluida = 1 THEN NULL ELSE a.DadosAntes END AS dadosAntes, CASE WHEN e.excluida = 1 THEN NULL ELSE a.DadosDepois END AS dadosDepois
               FROM AuditLog a
               CROSS APPLY (SELECT CAST(CASE WHEN ${DA_FICHA_EXCLUIDA} THEN 1 ELSE 0 END AS BIT) AS excluida) e
               LEFT JOIN MembroReferencia m ON m.MembroId = a.UsuarioId AND (m.CriadoEm IS NULL OR m.CriadoEm <= a.DataHora)
               WHERE 1=1`;
  if (tabela) { query += ` AND a.Tabela = @tabela`; request.input("tabela", sql.NVarChar(50), tabela); }
  if (usuarioId) { query += ` AND a.UsuarioId = @usuarioId`; request.input("usuarioId", sql.Int, auth.idDeRota(usuarioId)); }
  if (de) { query += ` AND a.DataHora >= @de`; request.input("de", sql.DateTime2, de); }
  if (ate) { query += ` AND a.DataHora <= @ate`; request.input("ate", sql.DateTime2, ate); }
  query += ` ORDER BY a.DataHora DESC`;

  const result = await request.query(query);
  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: result.recordset };
};
