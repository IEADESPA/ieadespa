// AuthCriarSenha (login novo, issue #120, 03/12/2026) — "Crie a sua senha": a senha própria, uma vez, depois do PIN antigo, da senha provisória da secretaria,
// da senha velha do cargo que era fraca ou do código do "esqueci a senha". Anônima de propósito: ainda não há sessão, há o BILHETE (5 minutos, fase "senha")
// que a credencial certa abriu (auth/entrar ou membro/confirmar-codigo). O bilhete está preso ao estado da senha de quando nasceu: criada a senha, ele morre.
//
// POST /api/auth/criar-senha -> { bilhete, senha, lembrar, aparelho }
//   a senha boa é gravada (shared/senhaPessoa.js: 8 ou mais, sem o óbvio), as OUTRAS sessões da pessoa caem (a credencial mudou) e a entrada segue como na
//   senha certa: a sessão (com o cookie do aparelho, se `lembrar`).
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const senhas = require("../shared/senhaPessoa");
const entrada = require("../shared/entradaPessoa");
const { registrarAuditoria } = require("../shared/auditoria");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const MENSAGEM_BILHETE = "A confirmação venceu. Entre de novo com a matrícula e a senha.";

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const bilhete = entrada.lerBilheteDeCriarSenha(corpo.bilhete);
  if (!bilhete) { context.res = { status: 401, body: { sucesso: false, mensagem: MENSAGEM_BILHETE } }; return; }
  const membroId = bilhete.membroId;

  const pool = await getPool();
  const membro = await entrada.lerPessoaQueEntra(pool, membroId);   // (a ativa, ou quem saiu do rol com a carta viva)
  const registro = membro ? await senhas.lerSenha(pool, membroId) : null;
  if (!membro || !entrada.bilheteDestaFicha(bilhete, membro) || entrada.estadoDaSenha(registro) !== bilhete.estado) { context.res = { status: 401, body: { sucesso: false, mensagem: MENSAGEM_BILHETE } }; return; }
  // o PIN é de membro: quem ganhou um cargo depois de entrar com ele não cria a senha por aqui (shared/senhaPessoa.js, a passagem)
  if (bilhete.motivo === "PIN" && await senhas.temCargo(pool, membroId)) { context.res = { status: 401, body: { sucesso: false, mensagem: MENSAGEM_BILHETE } }; return; }

  const problema = senhas.regraDaSenha(corpo.senha, { matricula: membroId, nascimento: membro.DataNascimento })
    || (senhas.ehAProvisoria(registro, corpo.senha, membroId) ? "A senha nova não pode ser a senha provisória. Escolha uma só sua." : null);
  if (problema) { context.res = { status: 400, body: { sucesso: false, mensagem: problema } }; return; }

  await senhas.gravarSenha(pool, membroId, corpo.senha);
  await auth.revogarSessoesDoMembro(pool, sql, membroId);
  await registrarAuditoria({ tabela: "SenhasPessoa", registroId: membroId, acao: "SENHA_CRIADA", usuarioId: membroId, dadosDepois: { motivo: bilhete.motivo || null } });

  const resultado = await entrada.aposSenha(pool, req, { membroId, nome: membro.Nome, soCartas: !!membro.soCartas }, { lembrar: corpo.lembrar === true });
  entrada.responder(context, resultado);
};
