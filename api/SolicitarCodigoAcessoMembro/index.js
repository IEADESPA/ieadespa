// SolicitarCodigoAcessoMembro (vB.5) — o "ESQUECI A SENHA" (login novo, issue #120, 03/12/2026: o ÚNICO uso do e-mail no acesso).
// Passo 1: manda um código de 6 dígitos pro e-mail já cadastrado da matrícula; o passo 2 (ConfirmarCodigoAcessoMembro) abre a criação da senha nova. Resposta sempre genérica (nunca
// diz se a matrícula existe ou se tem e-mail) — matrícula é um número
// sequencial adivinhável, então uma resposta diferente por caso vazaria
// quem tem conta.
// POST /api/membro/solicitar-codigo -> { matricula }
const { getPool, sql } = require("../shared/db");
const { gerarCodigo, podeSolicitarCodigo, registrarCodigo } = require("../shared/codigoAcesso");
const { enviarEmailNotificacao } = require("../shared/notificacaoEmail");
const { registrarAuditoria } = require("../shared/auditoria");
const { pedidoNoPrazo } = require("../shared/preCadastroDb");
const auth = require("../shared/auth");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { minimoMs, esperarAte } = require("../shared/respostaUniforme");
const { lerQuemSaiuComCartaViva } = require("../shared/saidaRolDb");
const { hojeBrasilia } = require("../shared/dataBrasilia");

// fecho da v7.5 — além do teto por matrícula (shared/codigoAcesso.js), contenção por origem (por instância): a rota é anônima e manda e-mail.
const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });

const MENSAGEM_GENERICA = "Se a matrícula existir e tiver e-mail cadastrado, um código foi enviado.";

// Resposta uniforme: sai sempre PEDIR_CODIGO_MS (5 s) depois da leitura da ficha, e o trabalho (gravar o código e mandar o e-mail) acaba ANTES dela: o Azure não
// garante o que segue depois da resposta. O trabalho tem 80% do prazo (4 s): o que não coube é cortado e dado como falho, e o que sobra (1 s) é para gravar a
// falha na trilha. Por que 5 s: só se espera o serviço ACEITAR o e-mail (um envio e uma consulta), não a entrega, que leva de 10 a 15 s; o SDK não tem limite
// próprio nem repete, e o tempo do aceite nunca foi medido na produção: a linha "aceito em N ms" do registro serve para acertar o prazo depois.
// Com 0 (os testes), sem prazo: espera o trabalho.
const prazoMs = () => minimoMs("PEDIR_CODIGO_MS", 5000);
const PARTE_DO_TRABALHO = 0.8;

// Nunca rejeita. `ate` (Date.now()) = quando o trabalho tem de ter acabado; null = sem prazo. A falha vai para a trilha (a tela de Auditoria), sem dado de ninguém.
async function mandarCodigo(context, pool, membro, ate) {
  const inicio = Date.now();
  let saiu = false;
  try {
    const noPrazo = { request: () => pedidoNoPrazo(pool, ate) };
    // Pedido há menos de 1 minuto não é erro pro usuário: ele já tem um código válido na caixa de entrada, a mensagem genérica continua correta.
    if (!(await podeSolicitarCodigo(noPrazo, membro.MembroId)).podeEnviar) return;
    const codigo = gerarCodigo();
    await registrarCodigo(noPrazo, membro.MembroId, codigo);
    saiu = await enviarEmailNotificacao({
      email: membro.Email,
      titulo: `Seu código para criar a senha: ${codigo}`,
      mensagem: `Olá, ${membro.Nome}. O seu código para criar uma senha nova no sistema da IEADESPA é ${codigo} — vale por 10 minutos, não compartilhe com ninguém. Se você não pediu, ignore este e-mail: a sua senha continua a mesma.`,
      aguardarEntrega: false,
      prazoMs: ate === null ? null : ate - Date.now()
    });
  } catch (e) {
    context.log.error("[SolicitarCodigoAcessoMembro] o código não foi enviado:", (e && (e.code || e.name)) || "erro");
  }
  const ms = Date.now() - inicio;
  if (saiu) { context.log.info(`[SolicitarCodigoAcessoMembro] e-mail aceito em ${ms} ms`); return; }
  await registrarAuditoria({ tabela: "CodigosAcessoMembro", registroId: 0, acao: "E-mail do código não saiu", usuarioId: null,
    dadosDepois: { motivo: ate !== null && Date.now() >= ate ? "TEMPO" : "SERVICO", ms } });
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
  const ativo = (await pool.request().input("id", sql.Int, matricula).query(
    `SELECT MembroId, Nome, Email FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`
  )).recordset[0];
  // quem saiu do rol com a carta ainda viva também recebe o código: entra só para as cartas (D3, FASE 10 missão B). A resposta continua a mesma.
  const membro = ativo || await lerQuemSaiuComCartaViva(pool, sql, matricula, hojeBrasilia());

  const prazo = prazoMs();
  const respostaEm = performance.now() + prazo;
  const ate = prazo === 0 ? null : Date.now() + prazo * PARTE_DO_TRABALHO;
  const trabalho = membro && membro.Email ? mandarCodigo(context, pool, membro, ate) : null;
  await (prazo === 0 ? trabalho : esperarAte(respostaEm));

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: MENSAGEM_GENERICA } };
};
