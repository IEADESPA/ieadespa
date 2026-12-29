const { permitir, contarErros, chaveDoAlvo, ipDoPedido, PESSOAS_POR_CONEXAO } = require("../src/lib/rateLimit");
const { conferirCodigo, assinar } = require("../src/lib/contaToken");
const fetchComPrazo = require("../src/lib/fetchComPrazo");

const ERROS_POR_CONTA = 5; // em 15 minutos, nesta instância
const TENTATIVAS_POR_CODIGO = 5; // no Directus, para todas as instâncias

const DIRECTUS_URL = process.env.DIRECTUS_URL;
const DIRECTUS_ADMIN_TOKEN = process.env.DIRECTUS_ADMIN_TOKEN;

/*
 * Fase 26 — passo 2 do login: confere o código de 6 dígitos contra o hash
 * guardado em `contas_codigos` (só o último pedido para aquele e-mail),
 * marca como usado e devolve um token assinado (ver `contaToken.js`)
 * pro navegador guardar em localStorage — essa é a "sessão" da Minha Conta.
 */
module.exports = async function (context, req) {
  // 2 por pessoa: quem erra o código digita de novo
  if (!permitir(`conta-confirmar:${ipDoPedido(req)}`, PESSOAS_POR_CONEXAO * 2)) {
    context.res = { status: 429, body: { erro: "Muitas tentativas. Aguarde alguns minutos." } };
    return;
  }

  if (!DIRECTUS_URL || !DIRECTUS_ADMIN_TOKEN || !process.env.CONTA_TOKEN_SECRET) {
    context.log.error("Configuração ausente (DIRECTUS_URL/DIRECTUS_ADMIN_TOKEN/CONTA_TOKEN_SECRET).");
    context.res = { status: 500, body: { erro: "Configuração ausente." } };
    return;
  }

  const body = req.body || {};
  const email = String(body.email || "").trim().toLowerCase();
  const codigo = String(body.codigo || "").trim();
  if (!email || !codigo) {
    context.res = { status: 400, body: { erro: "E-mail e código são obrigatórios." } };
    return;
  }

  await contarErros(context, chaveDoAlvo("conta-confirmar", email), () => confirmar(context, email, codigo), (res) => res.status === 401, ERROS_POR_CONTA);
};

/*
 * Vale só o último código pedido, por 5 tentativas e uma vez (28/12/2026). Alterar uma linha no Directus não garante "só se ninguém alterou antes"; por isso cada tentativa
 * GRAVA a sua linha em `contas_codigos` antes de conferir e depois conta as que já existem: quem grava por último vê todas, então nunca mais de 5 são conferidas, nem com
 * várias instâncias ao mesmo tempo. O uso é igual: só entra quem vê uma linha de uso, a sua. No lugar do e-mail, essas linhas têm "codigo:<id>:tentativa" ou "codigo:<id>:uso".
 */
async function confirmar(context, email, codigo) {
  const headers = { Authorization: `Bearer ${DIRECTUS_ADMIN_TOKEN}`, "Content-Type": "application/json" };
  const directus = async (caminho, opcoes) => {
    const res = await fetchComPrazo(`${DIRECTUS_URL}/items/contas_codigos${caminho}`, { headers, ...opcoes });
    if (!res.ok) throw new Error(`o Directus respondeu ${res.status}`);
    return (await res.json()).data;
  };
  const doEmail = (valor) => `?filter[email][_eq]=${encodeURIComponent(valor)}`;

  try {
    const [ultimo] = await directus(`${doEmail(email)}&sort=-id&limit=1`);
    const registrar = async (tipo) => {
      const marca = `codigo:${ultimo.id}:${tipo}`;
      await directus("", { method: "POST", body: JSON.stringify({ email: marca, codigo_hash: "-", expira_em: ultimo.expira_em, usado: true }) });
      const [{ count }] = await directus(`${doEmail(marca)}&aggregate[count]=id`);
      return Number(count.id);
    };

    const vale = ultimo && !ultimo.usado && new Date(ultimo.expira_em).getTime() > Date.now()
      && (await registrar("tentativa")) <= TENTATIVAS_POR_CODIGO
      && conferirCodigo(codigo, ultimo.codigo_hash)
      && (await registrar("uso")) === 1;
    if (!vale) {
      context.res = { status: 401, body: { erro: "Código errado ou vencido. Confira se é o do e-mail mais recente ou peça outro." } };
      return;
    }
    await directus(`/${ultimo.id}`, { method: "PATCH", body: JSON.stringify({ usado: true }) });
  } catch (erro) {
    context.log.error("Minha Conta: falha ao verificar o código:", erro.message);
    context.res = { status: 502, body: { erro: "Falha ao verificar código." } };
    return;
  }

  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { token: assinar(email), email } };
}
