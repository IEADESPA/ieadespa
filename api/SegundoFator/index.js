// SegundoFator (vD.4, 07/10/2026; login novo, issue #120, 03/12/2026) — a 2ª etapa da entrada da GERAL: a chave do aparelho (a digital, o rosto ou o
// bloqueio de tela). Anônima de propósito: ainda não há sessão, há o BILHETE que a senha certa abriu (5 min, assinado, fase "fator": shared/segundoFator.js).
// Nada aqui concede permissão pelo bilhete: a linha de Lideranca é relida do banco na conclusão (shared/sessaoLideranca.js).
// Decisão do responsável (03/12/2026): nada de código por e-mail; quem ainda não tem a chave a cadastra aqui, uma vez, com a senha (fica na auditoria).
//
// POST /api/auth/segundo-fator/chave/opcoes     body:{bilhete}                     -> { opcoes }   (o desafio para a chave)
// POST /api/auth/segundo-fator/chave            body:{bilhete, resposta}           -> a sessão (e o cookie do aparelho, se o bilhete pediu "lembrar")
// POST /api/auth/segundo-fator/cadastro/opcoes  body:{bilhete}                     -> { opcoes }   (a 1ª chave: só com o bilhete de cadastro e sem chave)
// POST /api/auth/segundo-fator/cadastro         body:{bilhete, resposta, apelido}  -> grava a 1ª chave e abre a sessão
// POST /api/auth/segundo-fator/codigo[/enviar]                                     -> 410 (o código por e-mail acabou)
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const pinMembro = require("../shared/pinMembro");
const { registrarAuditoria } = require("../shared/auditoria");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const sessaoLideranca = require("../shared/sessaoLideranca");
const segundoFator = require("../shared/segundoFator");
const entrada = require("../shared/entradaPessoa");
const rotaAposentada = require("../shared/rotaAposentada");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const LIMITE_FALHAS_FATOR = 10; // erros somados na 2ª etapa (chave recusada, cadastro não confirmado) antes do bloqueio escalonado da pessoa
const MENSAGEM_BILHETE = "A confirmação venceu. Entre de novo com a matrícula e a senha.";
const MENSAGEM_JA_TEM_CHAVE = "Este acesso já tem a chave do aparelho. Entre com ela (a digital ou o rosto), ou peça à Secretaria Geral para tirar a chave perdida.";
const MENSAGEM_BLOQUEADA = "Muitas tentativas. Aguarde alguns minutos e entre de novo.";

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const acao = String(context.bindingData.acao || "");
  if (acao === "codigo" || acao === "codigo/enviar") { rotaAposentada(context); return; }

  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const bilhete = segundoFator.lerBilhete(corpo.bilhete);
  if (!bilhete) { context.res = { status: 401, body: { sucesso: false, mensagem: MENSAGEM_BILHETE } }; return; }

  const pool = await getPool();
  const lideranca = await sessaoLideranca.reler(pool, bilhete);
  if (!lideranca || sessaoLideranca.suspensa(lideranca, hojeBrasilia())) { context.res = { status: 401, body: { sucesso: false, mensagem: MENSAGEM_BILHETE } }; return; }
  const membroId = lideranca.membroId;
  const pessoa = { membroId, nome: lideranca.nome };
  const lembrar = bilhete.lembrar === true;
  // A conclusão: a sessão da liderança com a confirmação recente da chave (e o aparelho lembrado, se pedido na senha).
  const entrar = async () => entrada.responder(context, await entrada.concluir(pool, req, pessoa, lideranca, { fator: { via: "CHAVE", em: Date.now() }, lembrar }));
  // O cadastro na entrada vale só para quem a senha deixou cadastrar (o bilhete) e que, AGORA, não tem chave nenhuma: quem já tem entra com a dele.
  const podeCadastrar = async () => bilhete.cadastrar === true && !(await segundoFator.situacaoDaPessoa(pool, membroId)).temChaves;

  if (acao === "chave/opcoes") {
    const o = await segundoFator.opcoesDeUso(pool, req, membroId, "LOGIN");
    context.res = o.erro ? { status: 400, body: { sucesso: false, mensagem: o.erro } } : { status: 200, body: { sucesso: true, opcoes: o.opcoes } };
    return;
  }

  if (acao === "cadastro/opcoes") {
    if (!(await podeCadastrar())) { context.res = { status: 409, body: { sucesso: false, mensagem: MENSAGEM_JA_TEM_CHAVE } }; return; }
    const o = await segundoFator.opcoesDeCadastro(pool, req, pessoa);
    context.res = o.erro ? { status: 400, body: { sucesso: false, mensagem: o.erro } } : { status: 200, body: { sucesso: true, opcoes: o.opcoes } };
    return;
  }

  if (acao === "chave" || acao === "cadastro") {
    if (acao === "cadastro" && !(await podeCadastrar())) { context.res = { status: 409, body: { sucesso: false, mensagem: MENSAGEM_JA_TEM_CHAVE } }; return; }
    // a tentativa é reservada antes de conferir (como a senha): muitos erros bloqueiam a pessoa por um tempo
    const reserva = await pinMembro.reservarTentativa(pool, membroId, "FATOR", LIMITE_FALHAS_FATOR);
    if (reserva.bloqueado) { context.res = { status: 200, body: { sucesso: false, mensagem: MENSAGEM_BLOQUEADA } }; return; }
    const dispositivoInfo = (req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || null;
    const apelido = typeof corpo.apelido === "string" ? corpo.apelido.trim().slice(0, 80) || null : null;
    const r = acao === "chave"
      ? await segundoFator.conferirUso(pool, req, membroId, "LOGIN", corpo.resposta)
      : await segundoFator.concluirCadastro(pool, req, { membroId, resposta: corpo.resposta, apelido, dispositivoInfo });
    if (r.erro) { context.res = { status: 200, body: { sucesso: false, mensagem: r.erro } }; return; }
    await pinMembro.limparTentativas(pool, membroId, "FATOR");
    if (acao === "cadastro") {
      await registrarAuditoria({ tabela: "ChavesAcesso", registroId: membroId, acao: "CHAVE_ACESSO_CADASTRADA_NA_ENTRADA", usuarioId: membroId, dadosDepois: { apelido, dispositivoInfo } });
    }
    await entrar();
    return;
  }

  context.res = { status: 404, body: { sucesso: false, mensagem: "Ação inválida." } };
};
