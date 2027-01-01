// AuthAcesso (issue #356, 31/12/2026) — o botão do e-mail do acesso, aberto: de quem é, para a tela "Crie a sua senha". Anônima de propósito (a pessoa ainda não
// tem senha): a credencial é o número sorteado de 32 bytes do botão, que vem no corpo, nunca no endereço. Só LÊ: há programa de e-mail que abre os endereços
// sozinho, e quem gasta o botão é a senha criada (auth/criar-senha). O que não vale, por qualquer motivo, recebe a mesma resposta.
// POST /api/auth/acesso { acesso } -> { sucesso: true, criarSenha: "ACESSO", matricula, nome } | { sucesso: false, mensagem }
const { getPool } = require("../shared/db");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { lerBotao } = require("../shared/acessoEmailDb");
const { MENSAGEM_BOTAO } = require("../shared/acessoEmail");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const semCache = { "Content-Type": "application/json", "Cache-Control": "no-store" };

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { ...semCache, "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const dono = await lerBotao(await getPool(), corpo.acesso);
  context.res = { status: 200, headers: semCache, body: dono ? { sucesso: true, criarSenha: "ACESSO", matricula: dono.membroId, nome: dono.nome } : { sucesso: false, mensagem: MENSAGEM_BOTAO } };
};
