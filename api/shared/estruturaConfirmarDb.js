// shared/estruturaConfirmarDb.js (#242, 23/12/2026) — CONFIRMAR O CARGO DA GERAL: o mandato que já estava no banco antes da migração 226 (ou foi gravado sem a
// confirmação) só dá o acesso e a cadeira depois que alguém que dá os acessos confirma. Quem confirma é quem poderia pôr no cargo hoje, e a conferência é a mesma
// do "Dar a posse" (shared/estruturaDb.js): ninguém confirma a si mesmo, a comunhão, os 90 dias, o rol ativo, o acúmulo, o parente e a cadeira em Órgãos.
const auth = require("./auth");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const regras = require("./estrutura");
const cargosDaGeral = require("./cargosDaGeral");
const estruturaDb = require("./estruturaDb");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const { recusa } = estruturaDb;
const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const JA_CONFIRMADO = "Este cargo já foi confirmado.";

// POST estrutura/confirmar/{mandatoId}
async function confirmar(pool, visao, mandatoId, hoje) {
  // quem não pode recebe a mesma recusa, com ou sem o mandato
  if (!regras.podePor(auth.concessoesDaVisao(visao), { nivelDoCargo: "GERAL" })) return recusa(403, estruturaDb.SO_COM_AS_PERMISSOES);
  const m = (await pool.request().input("id", sql.Int, mandatoId).input("hoje", sql.Date, hoje).query(`
    SELECT em.MandatoId, em.Inicio, em.Fim, ec.Nome AS CargoAConfirmar, p.MembroId, p.Nome, p.CargoMinisterial, p.SituacaoMembro, p.Status, p.Sexo, p.DataAdmissao,
           (SELECT COUNT(*) FROM EstruturaAcessosConfirmados ac WHERE ac.MandatoId = em.MandatoId) AS Confirmado
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'GERAL' AND ec.Ativo = 1 JOIN MembroReferencia p ON p.MembroId = em.MembroId
    WHERE em.MandatoId = @id AND em.EscopoTipo = N'GLOBAL' AND em.EncerradoEm IS NULL AND em.Fim >= @hoje`)).recordset[0];
  if (!m) return recusa(404, "Cargo não encontrado.");
  if (regras.poeASiMesmo(visao, m.MembroId)) return recusa(403, "Ninguém confirma o próprio cargo. Peça a outra pessoa que dê os acessos na Geral.");
  if (Number(m.Confirmado)) return recusa(409, JA_CONFIRMADO);
  const naoPode = estruturaDb.recusaDaPessoa(m, hoje);
  if (naoPode) return recusa(409, naoPode);

  const inicio = iso(m.Inicio), fim = iso(m.Fim);
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    const daCadeira = await estruturaDb.recusaDoCargoDaGeral(t, { nome: m.CargoAConfirmar }, m, { inicio, fim });
    if (daCadeira) { await desfazerTransacao(t); return recusa(409, daCadeira); }
    await estruturaDb.reporSeForDaGeral(t, visao, m.MembroId);   // como na posse: quem dá os acessos na Geral repõe a pessoa
    await cargosDaGeral.gravarConfirmacao(() => new sql.Request(t), m.MandatoId, visao.membroId);
    // o acesso muda na hora: a pessoa entra de novo, com a chave do aparelho (como na posse)
    if (inicio <= hoje) await auth.revogarSessoesDoMembro({ request: () => new sql.Request(t) }, sql, m.MembroId);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAcessosConfirmados", registroId: m.MandatoId, acao: "INSERT", usuarioId: visao.membroId,
      dadosDepois: { mandatoId: m.MandatoId, cargo: m.CargoAConfirmar, membroId: m.MembroId, inicio, fim } });
    await t.commit();
  } catch (e) {
    await desfazerTransacao(t);
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, JA_CONFIRMADO);
    throw e;
  }
  return { status: 200, body: { sucesso: true, mandatoId: m.MandatoId, rotulo: m.CargoAConfirmar, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), inicio, fim } };
}

module.exports = { confirmar };
