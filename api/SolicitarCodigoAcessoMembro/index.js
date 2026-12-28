// SolicitarCodigoAcessoMembro (vB.5) — o "ESQUECI A SENHA" (login novo, issue #120, 03/12/2026: o ÚNICO uso do e-mail no acesso).
// Passo 1: manda um código de 6 dígitos pro e-mail já cadastrado da matrícula; o passo 2 (ConfirmarCodigoAcessoMembro) abre a criação da senha nova. Resposta sempre genérica (nunca
// diz se a matrícula existe ou se tem e-mail) — matrícula é um número
// sequencial adivinhável, então uma resposta diferente por caso vazaria
// quem tem conta.
// POST /api/membro/solicitar-codigo -> { matricula }
const { getPool, sql } = require("../shared/db");
const { gerarCodigo, lerTetos, podeSolicitarCodigo, registrarCodigo, concluirCodigo } = require("../shared/codigoAcesso");
const { enviarEmailNotificacao } = require("../shared/notificacaoEmail");
const { registrarAuditoria } = require("../shared/auditoria");
const { pedidoNoPrazo } = require("../shared/preCadastroDb");
const auth = require("../shared/auth");
const { criarLimitador, criarContagem, chaveDeRede } = require("../shared/limiteTaxa");
const { minimoMs, esperarAte } = require("../shared/respostaUniforme");

// fecho da v7.5 — além do teto por matrícula (shared/codigoAcesso.js), contenção por origem (por instância): a rota é anônima e manda e-mail.
const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });

// O teto geral (shared/codigoAcesso.js) conta no banco; aqui, por instância, a parte de cada conexão: até 60% dos códigos da hora. A conta do 1º dia: num culto de 200
// pessoas no mesmo Wi-Fi, umas 50 têm e-mail na ficha; saem 30 na primeira hora pelo Wi-Fi, e quem sobra pede pela internet do celular, espera ou pega a senha
// provisória. Com o teto maior em Catálogos → Prazos, a parte cresce junto.
const UMA_HORA = 3600000;
const enviosDaRede = criarContagem({ janelaMs: UMA_HORA });
const pedidos = criarContagem({ janelaMs: UMA_HORA });
const parteDaRede = (porHora) => Math.max(1, Math.floor(porHora * 0.6));

// A frase nunca diz que o código foi enviado, e só muda com o VOLUME de pedidos, de quaisquer matrículas: o teto alcançado e o e-mail que não saiu ficam na trilha.
const MENSAGEM_NORMAL = "Se a matrícula existir e tiver e-mail cadastrado, o código chega em poucos minutos. Não chegou? Olhe a caixa de spam. "
  + "Se não estiver lá, tente de novo mais tarde ou peça uma senha provisória à secretaria da sua congregação.";
const MENSAGEM_MUITA_GENTE = "Muita gente está pedindo o código agora, e ele pode não chegar. Tente de novo em alguns minutos, "
  + "ou peça uma senha provisória à secretaria da sua congregação. Se o código chegar, digite-o abaixo.";
function mensagemDoVolume({ porHora, porMinuto }) {
  pedidos.somar("todos");
  return pedidos.quantas("todos", { ultimosMs: 60000 }) > porMinuto || pedidos.quantas("todos") > parteDaRede(porHora) ? MENSAGEM_MUITA_GENTE : MENSAGEM_NORMAL;
}

// Na trilha, uma linha por motivo a cada 10 minutos: basta para o suporte ver, e muitos pedidos não a enchem.
const avisosDoTeto = criarLimitador({ janelaMs: 600000, maximo: 1 });
const naTrilha = (dados) => registrarAuditoria({ tabela: "CodigosAcessoMembro", registroId: 0, acao: "E-mail do código não saiu", usuarioId: null, dadosDepois: dados });
async function semVaga(motivo) {
  if (avisosDoTeto.registrar(motivo).permitido) await naTrilha({ motivo });
}

// Resposta uniforme: sai sempre PEDIR_CODIGO_MS (5 s) depois da leitura da ficha, e o trabalho (gravar o código e mandar o e-mail) acaba ANTES dela: o Azure não
// garante o que segue depois da resposta. O trabalho tem 80% do prazo (4 s): o que não coube é cortado e dado como falho, e o que sobra (1 s) é para gravar a
// falha na trilha. Por que 5 s: só se espera o serviço ACEITAR o e-mail (um envio e uma consulta), não a entrega, que leva de 10 a 15 s; o SDK não tem limite
// próprio nem repete, e o tempo do aceite nunca foi medido na produção: a linha "aceito em N ms" do registro serve para acertar o prazo depois.
// Com 0 (os testes), sem prazo: espera o trabalho.
const prazoMs = () => minimoMs("PEDIR_CODIGO_MS", 5000);
const PARTE_DO_TRABALHO = 0.8;

// Nunca rejeita. `ate` (Date.now()) = quando o trabalho tem de ter acabado; null = sem prazo. A falha vai para a trilha (a tela de Auditoria), sem dado de ninguém.
async function mandarCodigo(context, pool, membro, ate, { tetos, rede }) {
  const inicio = Date.now();
  let saiu = false, codigoId = null, devolverDaRede = null;
  try {
    const noPrazo = { request: () => pedidoNoPrazo(pool, ate) };
    // Pedido há menos de 1 minuto não é erro pro usuário: ele já tem um código válido na caixa de entrada, a mensagem genérica continua correta.
    if (!(await podeSolicitarCodigo(noPrazo, membro.MembroId)).podeEnviar) return;
    if (enviosDaRede.quantas(rede) >= parteDaRede(tetos.porHora)) return await semVaga("CONEXAO");
    devolverDaRede = enviosDaRede.somar(rede);
    const codigo = gerarCodigo();
    codigoId = await registrarCodigo(noPrazo, membro.MembroId, codigo, tetos);
    if (codigoId === null) { devolverDaRede(); return await semVaga("TETO"); }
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
  const motivo = saiu ? null : ate !== null && Date.now() >= ate ? "TEMPO" : "SERVICO";
  if (saiu) context.log.info(`[SolicitarCodigoAcessoMembro] e-mail aceito em ${ms} ms`);
  // cortado no TEMPO, o e-mail ainda pode ter saído: o código continua valendo e contando
  if (motivo === "SERVICO" && devolverDaRede) devolverDaRede();
  try {
    if (codigoId !== null && motivo !== "TEMPO") await concluirCodigo(pool, membro.MembroId, codigoId, { saiu });
  } catch (e) {
    context.log.error("[SolicitarCodigoAcessoMembro] a conclusão do código não foi gravada:", (e && (e.code || e.name)) || "erro");
  }
  if (motivo) await naTrilha({ motivo, ms });
}

module.exports = async function (context, req) {
  const rede = chaveDeRede(req);
  const limite = limitador.registrar(rede);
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
  const [tetos, ficha] = await Promise.all([
    lerTetos(pool),
    pool.request().input("id", sql.Int, matricula).query(`SELECT MembroId, Nome, Email FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`)
  ]);
  const membro = ficha.recordset[0];
  const mensagem = mensagemDoVolume(tetos);

  const prazo = prazoMs();
  const respostaEm = performance.now() + prazo;
  const ate = prazo === 0 ? null : Date.now() + prazo * PARTE_DO_TRABALHO;
  const trabalho = membro && membro.Email ? mandarCodigo(context, pool, membro, ate, { tetos, rede }) : null;
  await (prazo === 0 ? trabalho : esperarAte(respostaEm));

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem } };
};
