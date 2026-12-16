// TrocarSenha (login novo, issue #120, 03/12/2026) — "Trocar a minha senha": a senha própria, a MESMA para tudo (o membro e a liderança), de quem está na
// sessão. POST /api/auth/senha   body: { senhaAtual, novaSenha }
//
// A senha ATUAL é conferida nas MESMAS tentativas do login (shared/senhaPessoa.js, canal SENHA): um token roubado não vira posse permanente da conta nem
// serve para adivinhar a senha. A nova segue a regra de sempre (8 ou mais, sem o óbvio, sem a matrícula nem a data de nascimento). Trocada a senha, as
// OUTRAS sessões da pessoa caem na hora, com os aparelhos lembrados delas (um aparelho esquecido, ou quem sabia a senha antiga, sai); a desta continua.
const auth = require("../shared/auth");
const { getPool, sql } = require("../shared/db");
const { registrarAuditoria } = require("../shared/auditoria");
const senhas = require("../shared/senhaPessoa");

const responder = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };
const ehSenha = (s) => typeof s === "string" && s.length > 0 && s.length <= senhas.TAMANHO_MAXIMO;

module.exports = async function (context, req) {
  const usuario = auth.exigirLoginIgnorandoTermos(req, context);
  if (!usuario) return;
  const membroId = auth.idDeRota(usuario.membroId);
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const { senhaAtual, novaSenha } = corpo;
  if (!membroId || !ehSenha(senhaAtual) || typeof novaSenha !== "string" || !novaSenha) {
    responder(context, 400, { sucesso: false, mensagem: "Informe a senha atual e a nova." });
    return;
  }
  if (novaSenha === senhaAtual) { responder(context, 400, { sucesso: false, mensagem: "A senha nova tem de ser diferente da atual." }); return; }

  const pool = await getPool();
  // a regra da nova antes de conferir a atual: uma senha nova recusada não gasta a tentativa da pessoa
  const problema = senhas.regraDaSenha(novaSenha, { matricula: membroId, nascimento: await senhas.lerNascimento(pool, membroId) });
  if (problema) { responder(context, 400, { sucesso: false, mensagem: problema }); return; }

  const r = await senhas.conferir(pool, membroId, senhaAtual);
  if (!r.ok) {
    const mensagem = r.motivo === "SEM_SENHA"
      ? "Você ainda não criou a sua senha. Entre de novo com a matrícula e o que usava antes, e o sistema pede para criar a sua senha."
      : "A senha atual não confere, ou há muitas tentativas seguidas. Aguarde alguns minutos.";
    responder(context, 403, { sucesso: false, mensagem });
    return;
  }

  await senhas.gravarSenha(pool, membroId, novaSenha);
  const derrubadas = await auth.revogarSessoesDoMembro(pool, sql, membroId, { exceto: usuario.sid });
  // Nunca grava a senha (nem o hash) na trilha: só o fato de que ela mudou.
  await registrarAuditoria({ tabela: "SenhasPessoa", registroId: membroId, acao: "SENHA_TROCADA_PELA_PESSOA", usuarioId: membroId, dadosDepois: { outrasSessoesEncerradas: derrubadas } });

  responder(context, 200, {
    sucesso: true,
    mensagem: derrubadas > 0 ? `Senha trocada. ${derrubadas === 1 ? "A outra sessão aberta foi encerrada" : `As ${derrubadas} outras sessões abertas foram encerradas`}.` : "Senha trocada.",
    outrasSessoesEncerradas: derrubadas
  });
};
