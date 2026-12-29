const crypto = require("node:crypto");
const { EmailClient } = require("@azure/communication-email");
const { permitir, devolver, chaveDoAlvo, ipDoPedido, PESSOAS_POR_CONEXAO, QUINZE_MINUTOS } = require("../src/lib/rateLimit");

const CODIGOS_POR_EMAIL = 5; // em 15 minutos
// O total da hora, por instância: o serviço de e-mail aceita 100 por hora para o site e o sistema juntos, e o sistema usa até 50 nos códigos dele.
const CODIGOS_POR_HORA = Number.parseInt(process.env.CONTA_CODIGOS_POR_HORA, 10) || 30;
// A parte de cada conexão é 60% do total, como no sistema: o Wi-Fi de um culto leva 18 na hora (a entrada vale 90 dias, então poucos pedem no mesmo dia), e as outras
// conexões seguem recebendo. Com o total maior, a parte cresce junto.
const CODIGOS_POR_CONEXAO = Math.max(1, Math.floor(CODIGOS_POR_HORA * 0.6));
const UMA_HORA = 60 * 60 * 1000;
// A resposta sai sempre neste prazo; o trabalho (conferir, gravar e mandar) acaba antes dela, e o que não coube é cortado e dado como não enviado.
const PRAZO_MS = Number.parseInt(process.env.CONTA_CODIGO_MS, 10) || 8000;
const PRAZO_DO_TRABALHO_MS = Math.floor(PRAZO_MS * 0.875);
const { renderEmailShell, renderCodigoBox, escaparHtml } = require("../src/lib/emailTemplate");
const { gerarCodigo, hashCodigo } = require("../src/lib/contaToken");

const DIRECTUS_URL = process.env.DIRECTUS_URL;
const DIRECTUS_ADMIN_TOKEN = process.env.DIRECTUS_ADMIN_TOKEN;
const ACS_CONNECTION_STRING = process.env.ACS_CONNECTION_STRING;
const REMETENTE = process.env.ACS_REMETENTE || "DoNotReply@ieadespa.org.br";
// URL pública do sistema de governança — não é segredo, mesmo padrão de
// DIRECTUS_URL (ver site/src/lib/congregacoes.ts).
const SISTEMA_URL = "https://app.ieadespa.org.br";
const SISTEMA_API_URL = `${SISTEMA_URL}/api`;

/**
 * vC.3 — antes de criar uma conta NOVA (nunca pra quem já tem conta:
 * reaproveitar continua funcionando mesmo se a pessoa virou membro depois),
 * confere se esse e-mail já é de um membro ativo do sistema. Se for, não cria
 * a conta, e o e-mail leva o caminho do acesso de membro no lugar do código —
 * evita a pessoa criar uma identidade solta no site quando já devia estar
 * usando o acesso de verdade. A resposta à página é a mesma. Servidor
 * pra servidor (Azure Function, não o navegador) — sem questão de CORS.
 *
 * Chave combinada com o sistema (CHAVE_SITE_SISTEMA, o MESMO valor nas
 * configurações dos dois aplicativos do Azure): vai no cabeçalho x-site-key.
 * Sem ela o sistema só responde a quem estiver com a chave definida por lá;
 * com a chave errada ele devolve 401 e esta função cai em "não é membro" (a
 * criação da conta segue), então um 401 aqui é logado como aviso.
 */
async function ehMembroAtivo(email, sinal, log) {
  let ocupado = false;
  try {
    const chave = process.env.CHAVE_SITE_SISTEMA;
    const res = await fetch(`${SISTEMA_API_URL}/verificar-conta-membro?email=${encodeURIComponent(email)}`, {
      headers: chave ? { "x-site-key": chave } : {},
      signal: sinal,
    });
    ocupado = res.status === 429;
    if (!res.ok && !ocupado) {
      if (res.status === 401 && log) log.warn("O sistema recusou a chave do site (CHAVE_SITE_SISTEMA diferente nos dois aplicativos do Azure?): a verificação de membro não funcionou.");
      return false;
    }
    if (!ocupado) return !!(await res.json()).ehMembroAtivo;
  } catch {
    return false;
  }
  throw new Error("o sistema pediu para esperar"); // sem saber, não se cria a conta: a pessoa tenta de novo em alguns minutos
}

const emailDoCodigo = (email, codigo) => ({
  subject: `Seu código de acesso: ${codigo}`,
  plainText: `Seu código de acesso é ${codigo}. Vale por 10 minutos — não compartilhe com ninguém.`,
  html: renderEmailShell({
    titulo: "Seu código de acesso",
    corpoHtml: `
            <p style="margin:0 0 16px;font-size:15px;color:#3a3226;line-height:1.5;">Use o código abaixo para entrar na sua conta:</p>
            ${renderCodigoBox({ nome: email, codigo, situacao: "Vale por 10 minutos" })}
          `,
  }),
});

const LINHAS_DO_MEMBRO = [
  "Você pediu para entrar na Minha Conta do site. Quem já é membro da IEADESPA não precisa de conta aqui: entre pelo acesso de membro, com a sua matrícula e a sua senha.",
  `Acesso de membro: ${SISTEMA_URL}`,
  'Ainda não tem senha, ou esqueceu? Na tela de entrada, toque em "Primeiro acesso" ou em "Esqueci a senha". Se precisar, a secretaria da sua congregação informa a matrícula e gera uma senha provisória.',
  "Se você não pediu, ignore este e-mail.",
];
const EMAIL_DO_MEMBRO = {
  subject: "Entre pelo acesso de membro da IEADESPA",
  plainText: LINHAS_DO_MEMBRO.join("\n\n"),
  html: renderEmailShell({
    titulo: "Entre pelo acesso de membro",
    corpoHtml: LINHAS_DO_MEMBRO.map((linha) => `<p style="margin:0 0 16px;font-size:15px;color:#3a3226;line-height:1.5;">${escaparHtml(linha).replace(SISTEMA_URL, `<a href="${SISTEMA_URL}">${SISTEMA_URL}</a>`)}</p>`).join(""),
  }),
};

/** Espera só o serviço ACEITAR o e-mail, sem repetir. Cortado depois de aceito, vale como enviado. */
async function enviar(email, content, sinal) {
  const client = new EmailClient(ACS_CONNECTION_STRING, { retryOptions: { maxRetries: 0 } });
  let aceito = false;
  try {
    await client.beginSend(
      { senderAddress: REMETENTE, content, recipients: { to: [{ address: email }] } },
      { abortSignal: sinal, onResponse: (r) => { if (r.status >= 200 && r.status < 300) aceito = true; } },
    );
  } catch (err) {
    if (!aceito) throw err;
  }
}

/** A conta (na primeira vez), o código e o e-mail. Lança erro quando o e-mail não saiu. */
async function atender(email, sinal, log) {
  const headers = { Authorization: `Bearer ${DIRECTUS_ADMIN_TOKEN}`, "Content-Type": "application/json" };
  const gravar = (colecao, dados) => fetch(`${DIRECTUS_URL}/items/${colecao}`, { method: "POST", headers, body: JSON.stringify(dados), signal: sinal });

  const contaRes = await fetch(`${DIRECTUS_URL}/items/contas?filter[email][_eq]=${encodeURIComponent(email)}&limit=1`, { headers, signal: sinal });
  const contaExistente = contaRes.ok ? (await contaRes.json()).data?.[0] : null;
  const membro = !contaExistente && (await ehMembroAtivo(email, sinal, log));
  if (!contaExistente && !membro) await gravar("contas", { email });

  // Ao membro não vai código: a linha dele guarda um resumo que nenhum código confere.
  const codigo = membro ? null : gerarCodigo();
  const expiraEm = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await gravar("contas_codigos", { email, codigo_hash: hashCodigo(codigo ?? crypto.randomUUID()), expira_em: expiraEm, usado: false });
  await enviar(email, membro ? EMAIL_DO_MEMBRO : emailDoCodigo(email, codigo), sinal);
}

/*
 * Fase 26 — passo 1 do login sem senha da "Minha Conta": recebe um e-mail,
 * garante que existe uma conta pra ele (cria na primeira vez) e manda um
 * código de 6 dígitos por e-mail (Azure Communication Services, mesma
 * infraestrutura da Fase 21). `contas`/`contas_codigos` não têm leitura nem
 * escrita pública nenhuma no Directus — só esta Function, com o token de
 * admin, grava neles (mesmo padrão de `camiseta_pedidos`/`inscricoes_eventos`
 * protegidas).
 */
module.exports = async function (context, req) {
  if (!permitir(`conta-codigo-ip:${ipDoPedido(req)}`, PESSOAS_POR_CONEXAO)) {
    context.res = { status: 429, body: { erro: "Muitas tentativas. Aguarde alguns minutos." } };
    return;
  }

  if (!DIRECTUS_URL || !DIRECTUS_ADMIN_TOKEN || !ACS_CONNECTION_STRING) {
    context.log.error("Configuração ausente (DIRECTUS_URL/DIRECTUS_ADMIN_TOKEN/ACS_CONNECTION_STRING).");
    context.res = { status: 500, body: { erro: "Configuração ausente." } };
    return;
  }

  const body = req.body || {};
  const email = String(body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    context.res = { status: 400, body: { erro: "E-mail inválido." } };
    return;
  }

  // limite por e-mail também, não só por IP — impede spam pra caixa de terceiro
  if (!permitir(chaveDoAlvo("conta-codigo", email), CODIGOS_POR_EMAIL, QUINZE_MINUTOS)) {
    context.res = { status: 429, body: { erro: "Muitas tentativas para este e-mail. Aguarde 15 minutos e tente de novo." } };
    return;
  }

  const daConexao = `conta-codigo-hora:${ipDoPedido(req)}`;
  if (!permitir(daConexao, CODIGOS_POR_CONEXAO, UMA_HORA)) {
    context.res = { status: 429, body: { erro: "Muitos códigos já foram pedidos neste Wi-Fi. Tente de novo mais tarde, ou desligue o Wi-Fi e tente pelos dados móveis." } };
    return;
  }
  if (!permitir("conta-codigo-total", CODIGOS_POR_HORA, UMA_HORA)) {
    devolver(daConexao);
    context.res = { status: 429, body: { erro: "Muita gente está pedindo o código agora. Tente de novo mais tarde." } };
    return;
  }

  const respostaEm = performance.now() + PRAZO_MS;
  let saiu = true;
  try {
    await atender(email, AbortSignal.timeout(PRAZO_DO_TRABALHO_MS), context.log);
  } catch (err) {
    saiu = false;
    // só o código e o status: a mensagem do serviço pode conter o endereço de quem recebe
    context.log.error("Minha Conta: o e-mail não saiu:", err?.code || err?.name || "erro", err?.statusCode || "");
  }
  for (let falta; (falta = respostaEm - performance.now()) > 0; ) await new Promise((r) => setTimeout(r, Math.ceil(falta)));

  context.res = saiu
    ? { status: 200, headers: { "Content-Type": "application/json" }, body: { enviado: true } }
    : { status: 502, body: { erro: "O e-mail não saiu agora. Tente de novo em alguns minutos." } };
};
