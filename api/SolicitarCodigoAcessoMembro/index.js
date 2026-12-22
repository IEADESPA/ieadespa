// SolicitarCodigoAcessoMembro (vB.5) — o "ESQUECI A SENHA" (login novo, issue #120, 03/12/2026: o ÚNICO uso do e-mail no acesso).
// Passo 1: manda um código de 6 dígitos pro e-mail já cadastrado da matrícula; o passo 2 (ConfirmarCodigoAcessoMembro) abre a criação da senha nova. Resposta sempre genérica (nunca
// diz se a matrícula existe ou se tem e-mail) — matrícula é um número
// sequencial adivinhável, então uma resposta diferente por caso vazaria
// quem tem conta.
// POST /api/membro/solicitar-codigo -> { matricula }
const { getPool, sql } = require("../shared/db");
const { gerarCodigo, podeSolicitarCodigo, registrarCodigo } = require("../shared/codigoAcesso");
const { enviarEmailNotificacao } = require("../shared/notificacaoEmail");
const auth = require("../shared/auth");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { minimoMs, esperarAte } = require("../shared/respostaUniforme");

// fecho da v7.5 — além do teto por matrícula (shared/codigoAcesso.js), contenção por origem (por instância): a rota é anônima e manda e-mail.
const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });

const MENSAGEM_GENERICA = "Se a matrícula existir e tiver e-mail cadastrado, um código foi enviado.";

// Resposta uniforme: sai sempre PEDIR_CODIGO_MS (3 s) depois da leitura da ficha; o código e o e-mail seguem por trás. Com 0 (os testes), espera o trabalho.
const prazoMs = () => minimoMs("PEDIR_CODIGO_MS", 3000);

// Nunca rejeita: a falha fica só no registro (console: a chamada pode já ter respondido), sem dado de ninguém.
async function mandarCodigo(pool, membro) {
  try {
    // Pedido há menos de 1 minuto não é erro pro usuário: ele já tem um código válido na caixa de entrada, a mensagem genérica continua correta.
    if (!(await podeSolicitarCodigo(pool, membro.MembroId)).podeEnviar) return;
    const codigo = gerarCodigo();
    await registrarCodigo(pool, membro.MembroId, codigo);
    await enviarEmailNotificacao({
      email: membro.Email,
      titulo: `Seu código para criar a senha: ${codigo}`,
      mensagem: `Olá, ${membro.Nome}. O seu código para criar uma senha nova no sistema da IEADESPA é ${codigo} — vale por 10 minutos, não compartilhe com ninguém. Se você não pediu, ignore este e-mail: a sua senha continua a mesma.`,
      aguardarEntrega: false
    });
  } catch (e) {
    console.error("[SolicitarCodigoAcessoMembro] o código não foi enviado:", (e && (e.code || e.name)) || "erro");
  }
}

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const matricula = auth.idDeRota(corpo.matricula);          // "0x10", "1e1", lista, número gigante: 400, nunca 500
  if (!matricula) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a matrícula." } };
    return;
  }
  const pool = await getPool();
  const membro = (await pool.request().input("id", sql.Int, matricula).query(
    `SELECT MembroId, Nome, Email FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`
  )).recordset[0];

  const prazo = prazoMs();
  const respostaEm = performance.now() + prazo;
  const trabalho = membro && membro.Email ? mandarCodigo(pool, membro) : null;
  await (prazo === 0 ? trabalho : esperarAte(respostaEm));

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: MENSAGEM_GENERICA } };
};
