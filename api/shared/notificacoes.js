// shared/notificacoes.js
// Motor genérico de notificações (vB.2). Não é módulo de negócio nenhum —
// é reaproveitado por qualquer detector (shared/notificacaoDetectores.js)
// e pela Function que o usuário lê (Notificacoes) e configura (GestaoNotificacaoRegras).
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const { MANDATOS_COM_PAPEL } = require("./cargosDaGeral");
const { tempoDeMembro } = require("./estrutura");

const RECERTIFICACAO_EM_DIA = (membro) => `NOT EXISTS (SELECT 1 FROM RecertificacoesAcesso r
                      WHERE r.MembroId = ${membro} AND r.Permissao = @permissaoNome AND r.Status = 'EXPIRADA'
                        AND r.RecertificacaoId = (SELECT MAX(r2.RecertificacaoId) FROM RecertificacoesAcesso r2 WHERE r2.MembroId = ${membro} AND r2.Permissao = @permissaoNome))`;

// Quem tem a permissão pelo cargo da Geral posto na Estrutura (#242; shared/cargosDaGeral.js), com a régua da entrada: o mandato que vale hoje, o rol ATIVO, os
// 90 dias de membro e a recertificação em dia.
async function pelosCargosDaGeral(pool, permissao, hoje) {
  const r = await pool.request().input("permissao", sql.NVarChar(60), `%,${permissao},%`).input("permissaoNome", sql.NVarChar(60), permissao).input("hoje", sql.Date, hoje)
    .query(`IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
    SELECT DISTINCT m.MembroId AS membroId, m.Nome AS nome, m.Email AS email, m.DataAdmissao AS admissao ${MANDATOS_COM_PAPEL}
      AND (',' + REPLACE(p.Permissoes, ' ', '') + ',') LIKE @permissao
      AND ${RECERTIFICACAO_EM_DIA("em.MembroId")}`);
  const dia = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
  return ((r && r.recordset) || []).filter((x) => tempoDeMembro(dia(x.admissao), hoje).pode).map(({ membroId, nome, email }) => ({ membroId, nome, email }));
}

// Quem tem a permissão (e, se pedido, o nível) de uma regra — mesmo padrão
// de junção Lideranca+Papeis+MembroReferencia já usado em shared/universo.js
// e no LoginSecretaria, só filtrando por Papeis.Permissoes em vez de listar
// todo mundo. Só quem entra no sistema com a permissão recebe (a régua do login): rol ATIVO, mandato vigente pelo dia de Brasília e a recertificação da
// permissão em dia. O cargo da Geral posto na Estrutura entra junto (pelosCargosDaGeral), e quem tem dos dois jeitos aparece uma vez só.
async function resolverDestinatariosPorPermissao(pool, { permissao, nivel, soEscopoGeral = false }) {
  const hoje = hojeBrasilia();
  const request = pool.request().input("permissao", sql.NVarChar(60), `%,${permissao},%`).input("permissaoNome", sql.NVarChar(60), permissao)
    .input("hoje", sql.Date, hoje);
  let filtroNivel = "";
  if (nivel) {
    request.input("nivel", sql.NVarChar(20), nivel);
    filtroNivel = "AND p.Nivel = @nivel";
  }
  // soEscopoGeral: só o cargo de escopo de todas as congregações (como shared/escopo.js, resolverEscopoCongregacoes: sem escopo, GLOBAL ou DEPARTAMENTO).
  // Com o nível GLOBAL, é a Secretaria Geral de verdade (shared/escopoRotas.js, ehGeral): o papel da Geral concedido com escopo de uma congregação não entra.
  if (soEscopoGeral) filtroNivel += " AND (l.EscopoTipo IS NULL OR l.EscopoTipo IN (N'GLOBAL', N'DEPARTAMENTO'))";
  const result = await request.query(`
    SELECT DISTINCT m.MembroId AS membroId, m.Nome AS nome, m.Email AS email
    FROM Lideranca l
    JOIN Papeis p ON p.PapelId = l.PapelId
    JOIN MembroReferencia m ON m.MembroId = l.MembroId
    WHERE (',' + p.Permissoes + ',') LIKE @permissao
      AND m.Status = 'ATIVO'
      AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje)
      AND ${RECERTIFICACAO_EM_DIA("l.MembroId")}
      ${filtroNivel}
  `);
  const emPermissoes = result.recordset;
  if (nivel && nivel !== "GLOBAL") return emPermissoes;
  const jaTem = new Set(emPermissoes.map((d) => Number(d.membroId)));
  return [...emPermissoes, ...(await pelosCargosDaGeral(pool, permissao, hoje)).filter((d) => !jaTem.has(Number(d.membroId)))];
}

// Idempotente por origem (RegraChave + destinatário + referência) — rodar o
// avaliador de novo sobre o mesmo fato gerador nunca duplica notificação.
// Retorna { criada, notificacaoId } — criada=false quando já existia (não é erro).
async function criarNotificacao(pool, { regraChave, destinatarioMembroId, titulo, mensagem, categoria, referenciaTabela, referenciaId }) {
  const existe = await pool.request()
    .input("regraChave", sql.NVarChar(60), regraChave)
    .input("destinatarioMembroId", sql.Int, destinatarioMembroId)
    .input("referenciaTabela", sql.NVarChar(60), referenciaTabela || null)
    .input("referenciaId", sql.Int, referenciaId != null ? referenciaId : null)
    .query(`
      SELECT NotificacaoId FROM Notificacoes
      WHERE RegraChave = @regraChave AND DestinatarioMembroId = @destinatarioMembroId
        AND ISNULL(ReferenciaTabela, '') = ISNULL(@referenciaTabela, '')
        AND ISNULL(ReferenciaId, -1) = ISNULL(@referenciaId, -1)
    `);
  if (existe.recordset.length > 0) return { criada: false, notificacaoId: existe.recordset[0].NotificacaoId };

  // Duas rodadas ao mesmo tempo (a agendada e um disparo manual, por exemplo) podem passar pela conferência acima juntas: o índice único UQ_Notificacao_Origem barra a segunda gravação
  // e isso NÃO é erro — o aviso já existe (antes a violação derrubava a rodada inteira).
  let inserida;
  try {
    inserida = await pool.request()
      .input("regraChave", sql.NVarChar(60), regraChave)
      .input("destinatarioMembroId", sql.Int, destinatarioMembroId)
      .input("titulo", sql.NVarChar(200), titulo)
      .input("mensagem", sql.NVarChar(1000), mensagem)
      .input("categoria", sql.NVarChar(40), categoria)
      .input("referenciaTabela", sql.NVarChar(60), referenciaTabela || null)
      .input("referenciaId", sql.Int, referenciaId != null ? referenciaId : null)
      .query(`
        INSERT INTO Notificacoes (RegraChave, DestinatarioMembroId, Titulo, Mensagem, Categoria, ReferenciaTabela, ReferenciaId)
        OUTPUT INSERTED.NotificacaoId
        VALUES (@regraChave, @destinatarioMembroId, @titulo, @mensagem, @categoria, @referenciaTabela, @referenciaId)
      `);
  } catch (e) {
    const n = e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number));
    if (n === 2627 || n === 2601) return { criada: false, notificacaoId: null };
    throw e;
  }
  return { criada: true, notificacaoId: inserida.recordset[0].NotificacaoId };
}

async function marcarEmailEnviado(pool, notificacaoId) {
  await pool.request().input("id", sql.Int, notificacaoId)
    .query(`UPDATE Notificacoes SET EnviadaEmail = 1, EnviadaEmailEm = SYSUTCDATETIME() WHERE NotificacaoId = @id`);
}

// Opt-out por categoria (NotificacaoPreferencias) — regra Obrigatoria ignora.
// Sem linha em NotificacaoPreferencias = ativo por padrão (opt-out, não opt-in).
async function podeReceberEmail(pool, membroId, categoria, obrigatoria) {
  if (obrigatoria) return true;
  const result = await pool.request()
    .input("membroId", sql.Int, membroId)
    .input("categoria", sql.NVarChar(40), categoria)
    .query(`SELECT EmailAtivo FROM NotificacaoPreferencias WHERE MembroId = @membroId AND Categoria = @categoria`);
  if (result.recordset.length === 0) return true;
  return !!result.recordset[0].EmailAtivo;
}

module.exports = { resolverDestinatariosPorPermissao, criarNotificacao, marcarEmailEnviado, podeReceberEmail };
