// Notificacoes (vB.2 — Motor de notificações)
// Central de avisos do usuário logado — nunca mostra notificação de outra
// matrícula, mesmo pra quem tem nível Global (é "minha" central, não uma
// tela de auditoria; isso já existe em GestaoAuditoria).
// GET /api/notificacoes                 -> lista (?status=abertas|arquivadas|todas, default abertas)
// GET /api/notificacoes/contagem        -> { naoLidas }
// GET /api/notificacoes/digest          -> [{ categoria, total, maisRecente }]
// PUT /api/notificacoes/{id}            -> { acao: 'LER' | 'ARQUIVAR' | 'DESARQUIVAR' }
// PUT /api/notificacoes/marcar-todas-lidas
// PUT /api/notificacoes/preferencias    -> { categoria, emailAtivo }
const auth = require("../shared/auth");
const { getPool, sql } = require("../shared/db");
const { montarDigest } = require("../shared/notificacaoMotor");
const aparelhoNovo = require("../shared/aparelhoNovo");   // o aviso do aparelho novo tem regra própria para sair do sino

module.exports = async function (context, req) {
  const recurso = context.bindingData.recurso;
  const usuario = auth.exigirLogin(req, context);
  if (!usuario) return;
  const pool = await getPool();
  // Só a forma canônica do número ("007", "1e3" e id gigante não são id) — o Azure entrega o segmento numérico como número, idDeRota aceita os dois formatos.
  const idNumerico = auth.idDeRota(recurso);

  if (req.method === "GET" && !recurso) {
    const status = (req.query && req.query.status) || "abertas";
    let filtro = "AND Arquivada = 0";
    if (status === "arquivadas") filtro = "AND Arquivada = 1";
    if (status === "todas") filtro = "";
    const result = await pool.request().input("membroId", sql.Int, usuario.membroId).query(`
      SELECT NotificacaoId AS notificacaoId, Titulo AS titulo, Mensagem AS mensagem, Categoria AS categoria,
             Lida AS lida, Arquivada AS arquivada, CriadaEm AS criadaEm, RegraChave AS regraChave
      FROM Notificacoes
      WHERE DestinatarioMembroId = @membroId ${filtro}
      ORDER BY Lida ASC, CriadaEm DESC
    `);
    const { marcas } = await aparelhoNovo.doAparelho(pool, usuario);
    const lista = result.recordset.filter((n) => status !== "abertas" || !marcas.has(`A${n.notificacaoId}`))
      .map((n) => (marcas.has(`L${n.notificacaoId}`) || marcas.has(`A${n.notificacaoId}`) ? { ...n, lida: true } : n));
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: lista };
    return;
  }

  if (req.method === "GET" && recurso === "contagem") {
    const { vistos } = await aparelhoNovo.doAparelho(pool, usuario);
    const result = await pool.request().input("membroId", sql.Int, usuario.membroId).input("vistos", sql.NVarChar(sql.MAX), JSON.stringify(vistos)).query(`
      SELECT COUNT(*) AS naoLidas FROM Notificacoes WHERE DestinatarioMembroId = @membroId AND Lida = 0 AND Arquivada = 0
        AND NotificacaoId NOT IN (SELECT CAST(value AS INT) FROM OPENJSON(@vistos))
    `);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { naoLidas: result.recordset[0].naoLidas } };
    return;
  }

  if (req.method === "GET" && recurso === "digest") {
    const digest = await montarDigest(pool, usuario.membroId);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: digest };
    return;
  }

  if (req.method === "PUT" && recurso === "marcar-todas-lidas") {
    const aparelho = await aparelhoNovo.doAparelho(pool, usuario);
    const deAparelho = (await pool.request().input("membroId", sql.Int, usuario.membroId).input("regra", sql.NVarChar(60), aparelhoNovo.REGRA).query(`
      SELECT NotificacaoId, CriadaEm FROM Notificacoes WHERE DestinatarioMembroId = @membroId AND RegraChave = @regra AND Lida = 0
    `)).recordset;
    const ids = (deVez) => deAparelho.filter((n) => aparelho.tiraDeVez(n) === deVez).map((n) => n.NotificacaoId);
    await pool.request().input("membroId", sql.Int, usuario.membroId).input("regra", sql.NVarChar(60), aparelhoNovo.REGRA)
      .input("podem", sql.NVarChar(sql.MAX), JSON.stringify(ids(true))).query(`
      UPDATE Notificacoes SET Lida = 1, LidaEm = SYSUTCDATETIME()
      WHERE DestinatarioMembroId = @membroId AND Lida = 0
        AND (RegraChave <> @regra OR NotificacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@podem)))
    `);
    await aparelhoNovo.verSoAqui(pool, usuario, aparelho, "L", ids(false));
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Todas as notificações foram marcadas como lidas." } };
    return;
  }

  if (req.method === "PUT" && recurso === "preferencias") {
    const { categoria, emailAtivo } = req.body || {};
    if (typeof categoria !== "string" || !categoria || typeof emailAtivo !== "boolean") {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe categoria e emailAtivo (booleano)." } };
      return;
    }
    // A categoria precisa existir no catálogo de regras de notificação (NotificacaoRegras.Categoria): antes qualquer texto criava uma linha de preferência.
    const existe = await pool.request().input("categoria", sql.NVarChar(40), categoria).query(`SELECT TOP 1 1 AS ok FROM NotificacaoRegras WHERE Categoria = @categoria`);
    if (existe.recordset.length === 0) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Categoria de notificação desconhecida." } };
      return;
    }
    await pool.request()
      .input("membroId", sql.Int, usuario.membroId)
      .input("categoria", sql.NVarChar(40), categoria)
      .input("emailAtivo", sql.Bit, emailAtivo)
      .query(`
        MERGE NotificacaoPreferencias AS destino
        USING (SELECT @membroId AS MembroId, @categoria AS Categoria) AS origem
        ON destino.MembroId = origem.MembroId AND destino.Categoria = origem.Categoria
        WHEN MATCHED THEN UPDATE SET EmailAtivo = @emailAtivo, AtualizadoEm = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN INSERT (MembroId, Categoria, EmailAtivo) VALUES (@membroId, @categoria, @emailAtivo);
      `);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: emailAtivo ? "✅ E-mail reativado para essa categoria." : "✅ E-mail desativado para essa categoria." } };
    return;
  }

  if (req.method === "PUT" && idNumerico) {
    const { acao } = req.body || {};
    if (!["LER", "ARQUIVAR", "DESARQUIVAR"].includes(acao)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Ação inválida. Use LER, ARQUIVAR ou DESARQUIVAR." } };
      return;
    }
    const dona = await pool.request().input("id", sql.Int, idNumerico).query(`SELECT DestinatarioMembroId, RegraChave, CriadaEm FROM Notificacoes WHERE NotificacaoId = @id`);
    if (dona.recordset.length === 0 || dona.recordset[0].DestinatarioMembroId !== usuario.membroId) {
      context.res = { status: 404, body: { sucesso: false, mensagem: "Notificação não encontrada." } };
      return;
    }
    if (acao !== "DESARQUIVAR" && dona.recordset[0].RegraChave === aparelhoNovo.REGRA) {
      const aparelho = await aparelhoNovo.doAparelho(pool, usuario);
      if (!aparelho.tiraDeVez(dona.recordset[0])) {
        await aparelhoNovo.verSoAqui(pool, usuario, aparelho, acao === "LER" ? "L" : "A", [idNumerico]);
        context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Visto neste aparelho. Nos outros em que você entra, o aviso continua no sino." } };
        return;
      }
    }
    const query = acao === "LER" ? "UPDATE Notificacoes SET Lida = 1, LidaEm = SYSUTCDATETIME() WHERE NotificacaoId = @id"
      : acao === "ARQUIVAR" ? "UPDATE Notificacoes SET Arquivada = 1, ArquivadaEm = SYSUTCDATETIME() WHERE NotificacaoId = @id"
      : "UPDATE Notificacoes SET Arquivada = 0, ArquivadaEm = NULL WHERE NotificacaoId = @id";
    await pool.request().input("id", sql.Int, idNumerico).query(query);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Notificação atualizada." } };
    return;
  }

  context.res = { status: 400, body: { sucesso: false, mensagem: "Recurso desconhecido. Use: contagem, digest, marcar-todas-lidas, preferencias ou o id da notificação." } };
};
