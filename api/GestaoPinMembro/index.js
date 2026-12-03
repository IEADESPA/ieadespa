// GestaoPinMembro — a secretaria gera uma SENHA PROVISÓRIA para quem não tem e-mail (ou perdeu o acesso a ele). (Login novo, issue #120, 03/12/2026: antes era o
// PIN provisório de 4 números; o caminho da rota ficou o mesmo.)
// POST /api/gestao/pin-membro -> { membroId }      (permissão "pessoas"; o membro precisa estar no escopo de quem gera, pela regra de PESSOA:
//                                                    congregação e, para quem alcança só uma Extensão da Tenda, a mesma Extensão — escopoRotas.noEscopoDaPessoa)
//
// A senha provisória é aleatória (8 letras e números, sem os parecidos: shared/senhaPessoa.js), vale por 7 dias e só serve para a pessoa criar a própria
// ao entrar. Aparece UMA vez, na tela da secretaria, que a entrega pessoalmente. Não vai para a auditoria, para o log nem para o e-mail; se a pessoa tem
// e-mail, é avisada de que a secretaria gerou uma senha provisória (para estranhar se não foi ela quem pediu); a resposta só diz "avisado" quando o e-mail
// saiu. Gerar uma nova também desbloqueia a pessoa e encerra as sessões dela (o aparelho lembrado junto).
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const { noEscopoDaPessoa } = require("../shared/escopoRotas");
const nivelDoCargo = require("../shared/nivelDoCargo");
const senhas = require("../shared/senhaPessoa");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("../shared/auditoria");
const { emTransacao } = require("../shared/transacaoCurta");
const { enviarEmailNotificacao } = require("../shared/notificacaoEmail");

const REGRA_AVISO_GERAL = "SENHA_PROVISORIA_NA_GERAL";      // migração 503 (sino só)
async function avisarPresidente(pool, { alvo, por, log }) {
  try {
    const presidente = await require("../shared/criseSegurancaDb").presidenteAtual(pool);
    if (!presidente) { log.error("[SENHA PROVISÓRIA] cargo da Geral: não há Presidente vigente para avisar (a trilha registra a geração)."); return; }
    // a referência é a linha da trilha desta geração: cada geração é um aviso (a mesma pessoa pode precisar de outra provisória depois)
    const trilha = (await pool.request().input("m", sql.Int, alvo.MembroId).query(`SELECT TOP 1 AuditId FROM AuditLog
      WHERE Tabela = N'SenhasPessoa' AND RegistroId = @m AND Acao = N'SENHA_PROVISORIA_GERADA' ORDER BY AuditId DESC`)).recordset[0];
    const quando = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
    await require("../shared/notificacoes").criarNotificacao(pool, {
      regraChave: REGRA_AVISO_GERAL, destinatarioMembroId: presidente.membroId, categoria: "ADMINISTRACAO",
      titulo: "Senha provisória de um cargo da Geral",
      mensagem: `${por.nome || "A Secretaria Geral"} (matrícula ${por.membroId}) gerou uma senha provisória para ${alvo.Nome} (matrícula ${alvo.MembroId}), que tem cargo da Geral, em ${quando}. Se não foi combinado com você, procure a Secretaria Geral.`,
      referenciaTabela: trilha ? "AuditLog" : "MembroReferencia", referenciaId: trilha ? trilha.AuditId : alvo.MembroId
    });
  } catch (e) { log.error("[SENHA PROVISÓRIA] o aviso ao Presidente não saiu:", e && e.message); }
}

module.exports = async function (context, req) {
  const usuario = auth.exigirPermissao(req, context, "pessoas");
  if (!usuario) return;
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const membroId = auth.idDeRota(corpo.membroId);
  if (!membroId) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a matrícula do membro." } };
    return;
  }

  // ninguém gera a própria (nem a Secretaria Geral): a própria senha se troca em Meu Perfil → Segurança
  if (Number(membroId) === Number(usuario.membroId)) {
    context.res = { status: 403, body: { sucesso: false, mensagem: nivelDoCargo.MENSAGEM_PROPRIA } };
    return;
  }

  const pool = await getPool();
  const m = (await pool.request().input("id", sql.Int, membroId).query(`
    SELECT m.MembroId, m.Nome, m.Email, m.DataNascimento, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome
    FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    WHERE m.MembroId = @id AND m.Status = 'ATIVO'`)).recordset[0];
  // Mesma resposta para quem não existe e para quem está fora do escopo: a recusa não diz quem tem cadastro.
  if (!m || !noEscopoDaPessoa(usuario, m.CongregacaoNome, m.ExtensaoNome || null)) {
    context.res = { status: 403, body: { sucesso: false, mensagem: "Fora do seu escopo de atuação." } };
    return;
  }
  // Quem tem cargo: a secretaria do nível de cima, com a confirmação recente (decisão de 03/12/2026: shared/nivelDoCargo.js).
  const situacaoDoCargo = await nivelDoCargo.conferirPinDeLideranca(pool, sql, req, context, usuario, membroId);
  if (!situacaoDoCargo) return;

  const senhaProvisoria = senhas.gerarProvisoria();
  // A senha provisória, a queda das sessões abertas da pessoa e a trilha de quem gerou numa transação só (shared/transacaoCurta.js): se a trilha não grava,
  // nada muda e nenhuma senha é entregue (revisão de fora, 26/11/2026). O e-mail fica para depois do commit.
  await emTransacao(pool, async ({ executor, transacao }) => {
    await senhas.gravarSenha(executor, membroId, senhas.formaDaProvisoria(senhaProvisoria), { provisoriaPor: usuario.membroId });
    const sessoes = await auth.revogarSessoesDoMembro(executor, sql, membroId);
    await registrarAuditoriaNaTransacao(transacao, { tabela: "SenhasPessoa", registroId: membroId, acao: "SENHA_PROVISORIA_GERADA", usuarioId: usuario.membroId, dadosDepois: { validadeDias: senhas.VALIDADE_PROVISORIA_DIAS, sessoesEncerradas: sessoes } });
    return sessoes;
  });

  // Cargo da Geral: o aviso ao Presidente no sino (decisão de 03/12/2026), sem a senha. Nunca falha para quem gerou: a senha já foi gravada com a trilha.
  if (situacaoDoCargo.cargoDaGeral) await avisarPresidente(pool, { alvo: m, por: usuario, log: context.log });

  // O aviso ao membro: enviarEmailNotificacao devolve false (sem lançar) quando o serviço não manda. "Avisado" só quando o envio deu certo; o aviso que não sai
  // fica dito na resposta e na trilha (sem o PIN e sem o endereço).
  let avisado = false, avisoEmailNaoSaiu = false;
  if (m.Email) {
    try {
      avisado = (await enviarEmailNotificacao({
        email: m.Email,
        titulo: "A Secretaria gerou uma senha provisória para o seu acesso",
        mensagem: `Olá, ${m.Nome}. A Secretaria gerou uma senha provisória para você entrar no sistema. Ela foi entregue a você pela Secretaria, vale por ${senhas.VALIDADE_PROVISORIA_DIAS} dias e você vai criar a sua própria senha ao entrar. Se você não pediu isso, avise a Secretaria.`
      })) === true;
    } catch (e) { context.log.error("Falha ao avisar o membro da senha provisória:", e.message); }
    if (!avisado) {
      avisoEmailNaoSaiu = true;
      await registrarAuditoria({ tabela: "SenhasPessoa", registroId: membroId, acao: "Aviso da senha provisória não enviado", usuarioId: usuario.membroId });
    }
  }

  const mensagem = `Senha provisória de ${m.Nome}: entregue pessoalmente. Vale por ${senhas.VALIDADE_PROVISORIA_DIAS} dias, e a pessoa cria a própria senha ao entrar. Esta tela não mostra a senha provisória de novo.`
    + (avisoEmailNaoSaiu ? " Atenção: o aviso por e-mail não saiu; avise a pessoa por outro meio." : "");
  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: { sucesso: true, senhaProvisoria, nome: m.Nome, validadeDias: senhas.VALIDADE_PROVISORIA_DIAS, avisadoPorEmail: avisado, avisoEmailNaoSaiu, mensagem }
  };
};
