// AuthEntrar (login novo, issue #120, 03/12/2026) — a PORTA ÚNICA de entrada: o membro e a liderança, pela matrícula e a senha própria.
// Substitui o MembroEntrar (matrícula + PIN) e o LoginSecretaria (senha do cargo + código por e-mail). Decisão do responsável (03/12/2026): uma senha própria,
// que o navegador guarda; o aparelho fica lembrado; nada de código por e-mail. Desde 29/12/2026 (#320) a senha certa abre a sessão
// para qualquer cargo, em qualquer aparelho.
//
// POST /api/auth/entrar -> { matricula, senha, lembrar, aparelho }   (`aparelho`: o id deste navegador, para o aviso de aparelho novo: shared/aparelhoNovo.js)
//   { sucesso, token, ... }                         a sessão (membro ou liderança); com `lembrar`, o cookie do aparelho (shared/aparelhoLembrado.js)
//   { sucesso, criarSenha: "PIN"|"PROVISORIA"|"FRACA", bilhete }     a passagem: a senha certa, mas só para criar a própria (auth/criar-senha)
//   { sucesso: false, mensagem }                     UMA resposta só para matrícula inexistente, fora do rol, sem senha, senha errada e pessoa bloqueada
//
// As travas: o limitador por origem e o freio de falhas da conexão (os de antes do PIN), o bloqueio por pessoa (5 erros, canal SENHA: shared/senhaPessoa.js),
// a resposta e o tempo iguais para quem existe e quem não existe. A recusa nunca sai antes do mínimo (shared/respostaUniforme.js), contado da chegada (#213): a matrícula que existe
// lê a senha e reserva a tentativa no banco, e a que não existe não tem o que gravar (a tentativa é presa à ficha), por isso respondia uns 8 ms mais rápido.
const { getPool } = require("../shared/db");
const auth = require("../shared/auth");
const senhas = require("../shared/senhaPessoa");
const entrada = require("../shared/entradaPessoa");
const pinMembro = require("../shared/pinMembro");
const { registrarAuditoria } = require("../shared/auditoria");
const { criarLimitador, chaveDeRede, criarFreioDeFalhas } = require("../shared/limiteTaxa");
const { minimoDaRecusa, esperarAte } = require("../shared/respostaUniforme");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });
const freioDeFalhas = criarFreioDeFalhas({ limite: pinMembro.LIMITE_FALHAS_ORIGEM_PIN });
const MENSAGEM_FALHA = "Matrícula ou senha incorreta, ou acesso bloqueado por muitas tentativas. Se esqueceu a senha, use \"Esqueci a senha\".";

module.exports = async function (context, req) {
  const chegada = performance.now();
  const origem = chaveDeRede(req);
  const limite = limitador.registrar(origem);
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const matricula = auth.idDeRota(corpo.matricula);
  const senha = corpo.senha;
  if (!matricula || typeof senha !== "string" || senha.length < 1 || senha.length > senhas.TAMANHO_MAXIMO) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a matrícula e a senha." } };
    return;
  }

  const reservaOrigem = freioDeFalhas.reservar(origem);
  if (reservaOrigem.bloqueado) {
    context.res = { status: 429, headers: { "Retry-After": String(reservaOrigem.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas sem acerto a partir desta conexão. Aguarde e tente de novo mais tarde." } };
    return;
  }
  const falhar = async () => {
    if (reservaOrigem.bloqueadaAgora) {
      await registrarAuditoria({ tabela: "AcessoTentativas", registroId: 0, acao: "ORIGEM_BLOQUEADA_POR_TENTATIVAS", usuarioId: null, dadosDepois: { canal: "SENHA", falhas: reservaOrigem.falhas, minutos: reservaOrigem.minutos } });
    }
    await esperarAte(chegada + minimoDaRecusa());
    context.res = { status: 200, body: { sucesso: false, mensagem: MENSAGEM_FALHA } };
  };
  // Erro do banco ANTES de conferir (o banco acordando, um tempo esgotado) não é tentativa sem acerto: a reserva da conexão volta e o erro segue.
  const semContarSeCair = async (passo) => {
    try { return await passo(); } catch (erro) { freioDeFalhas.devolver(origem, reservaOrigem); throw erro; }
  };

  const pool = await semContarSeCair(() => getPool());
  const membro = await semContarSeCair(() => entrada.lerPessoaQueEntra(pool, matricula));   // (a ativa, ou quem saiu do rol com a carta viva)
  if (!membro) {
    senhas.conferenciaFalsa(senha);
    await falhar();
    return;
  }
  // A conferência lê a senha e reserva a tentativa no banco: se cair aí, também não conta contra a conexão.
  const r = await semContarSeCair(() => senhas.conferir(pool, matricula, senha, { passagem: true }));
  if (!r.ok) {
    // Só a partir do SEGUNDO bloqueio (10 erros ou mais): o primeiro é engano comum, e a trilha não deve poder ser inundada por quem erra de propósito.
    if (r.bloqueadaAgora && r.falhas >= 2 * senhas.LIMITE_FALHAS) {
      await registrarAuditoria({ tabela: "SenhasPessoa", registroId: matricula, acao: "SENHA_BLOQUEADA_POR_TENTATIVAS", usuarioId: null, dadosDepois: { falhas: r.falhas } });
    }
    await falhar();
    return;
  }
  freioDeFalhas.devolver(origem, reservaOrigem);                    // acertou: a tentativa não conta contra a conexão

  if (r.criarSenha) {
    const registro = await senhas.lerSenha(pool, matricula);
    if (r.criarSenha === "PROVISORIA") await registrarAuditoria({ tabela: "SenhasPessoa", registroId: matricula, acao: "SENHA_PROVISORIA_USADA", usuarioId: matricula });
    entrada.responder(context, { body: { sucesso: true, criarSenha: r.criarSenha, bilhete: entrada.bilheteDeCriarSenha(matricula, registro, r.criarSenha), nome: membro.Nome } });
    return;
  }
  if (r.migrada) await registrarAuditoria({ tabela: "SenhasPessoa", registroId: matricula, acao: "SENHA_PROPRIA_DA_SENHA_DO_CARGO", usuarioId: matricula });

  const resultado = await entrada.aposSenha(pool, req, { membroId: matricula, nome: membro.Nome, soCartas: !!membro.soCartas }, { lembrar: corpo.lembrar === true });
  entrada.responder(context, resultado);
};
