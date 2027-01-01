// shared/travaPermissoes.js — quem ainda administra os acessos.
// Tirar o cargo ou o acesso da última pessoa que consegue usar a permissão "permissoes" deixa a igreja sem ninguém para conceder, retirar ou devolver acesso
// (nem para desfazer o próprio ato). Conta só quem entra de verdade com ela: cargo vigente pelo dia de Brasília, ATIVO no rol, com senha (a própria, do login
// novo de 03/12/2026, ou a do cargo de antes, que a passagem aceita), papel do nível geral
// (GestaoLideranca só aceita o geral) e sem a recertificação da permissão vencida (o login a tira da sessão). Usado pela medida cautelar e pelo cadastro.
// Conta também quem administra só pelo cargo da Geral posto na Estrutura (#242), enquanto o mandato vale.
const { COM_OS_CARGOS, MANDATOS_COM_PAPEL } = require("./cargosDaGeral");

const SEM_RECERTIFICACAO_VENCIDA = (membro) => `NOT EXISTS (SELECT 1 FROM RecertificacoesAcesso r
                    WHERE r.MembroId = ${membro} AND r.Permissao = N'permissoes' AND r.Status = 'EXPIRADA'
                      AND r.RecertificacaoId = (SELECT MAX(r2.RecertificacaoId) FROM RecertificacoesAcesso r2 WHERE r2.MembroId = ${membro} AND r2.Permissao = N'permissoes'))`;
const PODE_ADMINISTRAR = `
  SELECT DISTINCT l.MembroId
  FROM Lideranca l
  JOIN Papeis p ON p.PapelId = l.PapelId
  JOIN MembroReferencia m ON m.MembroId = l.MembroId
  WHERE m.Status = 'ATIVO' AND p.Nivel = 'GLOBAL'
    AND (l.SenhaHash IS NOT NULL OR EXISTS (SELECT 1 FROM SenhasPessoa s WHERE s.MembroId = l.MembroId AND s.Provisoria = 0))
    AND (l.EscopoTipo IS NULL OR l.EscopoTipo IN ('GLOBAL', 'DEPARTAMENTO'))
    AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje)
    AND (',' + REPLACE(p.Permissoes, ' ', '') + ',') LIKE '%,permissoes,%'
    AND ${SEM_RECERTIFICACAO_VENCIDA("l.MembroId")}`;
// quem administra só pelo mandato (quem já administra por Permissões está na conta de cima)
const ADMINISTRAM_PELO_MANDATO = `${COM_OS_CARGOS}
  SELECT DISTINCT em.MembroId ${MANDATOS_COM_PAPEL}
    AND (',' + REPLACE(p.Permissoes, ' ', '') + ',') LIKE '%,permissoes,%'
    AND EXISTS (SELECT 1 FROM SenhasPessoa s WHERE s.MembroId = em.MembroId AND s.Provisoria = 0)
    AND ${SEM_RECERTIFICACAO_VENCIDA("em.MembroId")}
    AND em.MembroId NOT IN (${PODE_ADMINISTRAR})`;

// Numa consulta só: se a pessoa tem cargo de liderança vigente, se ela é uma das que administram os acessos e quantas outras administram.
// `executor`: o pool ou a transação de quem chama; `hoje`: o dia de Brasília (AAAA-MM-DD).
async function situacaoDoCargo(executor, sql, membroId, hoje) {
  const r = await executor.request().input("id", sql.Int, membroId).input("hoje", sql.Date, hoje).query(`
    WITH Administram AS (${PODE_ADMINISTRAR})
    SELECT CASE WHEN EXISTS (SELECT 1 FROM Lideranca l WHERE l.MembroId = @id AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje)) THEN 1 ELSE 0 END AS TemCargoVigente,
           CASE WHEN EXISTS (SELECT 1 FROM Administram WHERE MembroId = @id) THEN 1 ELSE 0 END AS AlvoAdministra,
           (SELECT COUNT(*) FROM Administram WHERE MembroId <> @id) AS Outros`);
  const l = (r.recordset && r.recordset[0]) || {};
  const m = await executor.request().input("hoje", sql.Date, hoje).query(ADMINISTRAM_PELO_MANDATO);
  const peloMandato = ((m && m.recordset) || []).map((x) => Number(x.MembroId));
  const alvo = Number(membroId);
  return { temCargoVigente: Number(l.TemCargoVigente) === 1, alvoAdministra: Number(l.AlvoAdministra) === 1 || peloMandato.includes(alvo),
    outros: (Number(l.Outros) || 0) + peloMandato.filter((id) => id !== alvo).length };
}

const ficariaSemAdministrador = (s) => !!s && s.alvoAdministra && s.outros === 0;

// A trava do último administrador DENTRO da transação de quem tira o acesso (revisão de fora, 26/11/2026, L3). A conferência de antes da transação, sozinha,
// deixava dois pedidos ao mesmo tempo, contra os dois últimos que administram, passarem juntos (cada um lia "outros = 1"), e a trava da escada é por pessoa:
// não os põe em fila. Aqui, quando o alvo administra, uma trava única (sp_getapplock) põe em fila todas as saídas de quem administra, e a contagem é refeita
// depois dela: a segunda vê a primeira já confirmada. Vem antes de qualquer gravação (depois dela o alvo já não conta) e sempre depois da trava escada_<matrícula>
// (a ordem fixa das travas evita o impasse). `rq`: o pedido dentro da transação (shared/transacaoCurta.js); `hoje`: o dia de Brasília.
// Devolve "OCUPADA" (a trava não veio dentro da espera), "ULTIMO" (ficaria sem ninguém) ou null (pode seguir).
const TRAVA_ULTIMO = "acesso_ultimo_admin";
async function conferirUltimoNaTransacao(rq, sql, membroId, hoje) {
  const { obterTrava } = require("./financeiroSeguro");
  const executor = { request: rq };
  if (!(await situacaoDoCargo(executor, sql, membroId, hoje)).alvoAdministra) return null;
  if (!(await obterTrava(rq, TRAVA_ULTIMO))) return "OCUPADA";
  return ficariaSemAdministrador(await situacaoDoCargo(executor, sql, membroId, hoje)) ? "ULTIMO" : null;
}

// A mesma trava para quem perde só o CARGO (#271, "Tirar do cargo"): a pessoa pode continuar administrando pelo dado à parte em Permissões, e só a conta de
// DEPOIS sabe. A trava vem antes da gravação (a ordem de cima); quem chama desfaz tudo quando a resposta não é null.
async function gravarSemZerarQuemAdministra(rq, sql, membroId, hoje, gravar) {
  const { obterTrava } = require("./financeiroSeguro");
  const executor = { request: rq };
  const administrava = (await situacaoDoCargo(executor, sql, membroId, hoje)).alvoAdministra;
  if (administrava && !(await obterTrava(rq, TRAVA_ULTIMO))) return "OCUPADA";
  await gravar();
  if (!administrava) return null;
  const depois = await situacaoDoCargo(executor, sql, membroId, hoje);
  return !depois.alvoAdministra && depois.outros === 0 ? "ULTIMO" : null;
}

const MENSAGEM_ULTIMO = "Não é possível: esta pessoa é a única que administra os acessos (permissão \"permissoes\") e ninguém mais conseguiria conceder ou devolver acesso depois. Conceda a permissão a outra pessoa antes.";

// A saída que o próprio membro pede (a carta de mudança) não se barra pela trava: o membro sai sozinho, seja qual for o cargo (regra do responsável, "A
// movimentação", 23/11/2026). Quando quem sai é a última pessoa que administra os acessos, a Geral (quem tem "pessoas" no nível geral, menos a própria pessoa)
// é avisada no sininho e pelos canais da regra ACESSO_ULTIMO_ADMIN_SAINDO (migração 302). O aviso não leva o nome (vai também por e-mail). Nunca falha para
// quem chama: devolve { avisados, falhas }.
const REGRA_AVISO_ULTIMO = "ACESSO_ULTIMO_ADMIN_SAINDO";
async function avisarGeral(pool, { membroId, titulo, mensagem, referenciaTabela, referenciaId }) {
  const { resolverDestinatariosPorPermissao, criarNotificacao } = require("./notificacoes");
  const { enviarCanaisNotificacao } = require("./notificacaoMotor");
  let avisados = 0, falhas = 0;
  let destinatarios = [];
  try {
    destinatarios = (await resolverDestinatariosPorPermissao(pool, { permissao: "pessoas", nivel: "GLOBAL" })).filter((d) => Number(d.membroId) !== Number(membroId));
  } catch (e) {
    console.error("[ACESSO] a Geral não pôde ser avisada (destinatários):", e && e.message);
    return { avisados: 0, falhas: 1 };
  }
  for (const d of destinatarios) {
    try {
      const { criada, notificacaoId } = await criarNotificacao(pool, { regraChave: REGRA_AVISO_ULTIMO, destinatarioMembroId: d.membroId, titulo, mensagem, categoria: "ADMINISTRACAO", referenciaTabela, referenciaId });
      if (criada) await enviarCanaisNotificacao(pool, { regraChave: REGRA_AVISO_ULTIMO, destinatarioMembroId: d.membroId, notificacaoId, titulo, mensagem, categoria: "ADMINISTRACAO", email: d.email, aguardarEntrega: false });
      avisados++;
    } catch (e) {
      falhas++;
      console.error("[ACESSO] falha ao avisar a Geral da saída do último que administra os acessos:", e && e.message);
    }
  }
  return falhas ? { avisados, falhas } : { avisados };
}
// A saída com a carta nova (FASE 10, missão B, fatia 1) vale na hora: os cargos já ficaram vagos quando o aviso sai. O texto diz isso (o da carta antiga
// falava de "antes do processamento"). Sem o nome (vai também por e-mail): só o protocolo. Texto da construção, "para conferir".
async function avisarGeralSaidaDoUltimoPelaCarta(pool, { saidaId, protocolo, membroId }) {
  return avisarGeral(pool, {
    membroId, referenciaTabela: "SaidasDoRol", referenciaId: saidaId,
    titulo: "Saiu a última pessoa que administrava os acessos",
    mensagem: `A última pessoa que administrava os acessos do sistema (permissão "permissoes") saiu do rol com a carta de mudança (protocolo ${protocolo}). `
      + "Os cargos dela já ficaram vagos e ninguém mais consegue conceder ou devolver acesso pelo sistema: procure o suporte do sistema para dar a permissão \"permissoes\" a outra pessoa."
  });
}

module.exports = { situacaoDoCargo, ficariaSemAdministrador, conferirUltimoNaTransacao, gravarSemZerarQuemAdministra, MENSAGEM_ULTIMO, avisarGeralSaidaDoUltimoPelaCarta,
  REGRA_AVISO_ULTIMO };
