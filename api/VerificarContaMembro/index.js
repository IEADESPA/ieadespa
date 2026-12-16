// VerificarContaMembro (vC.3)
// Chamada pelo site (site/api/solicitarCodigoConta.js), servidor pra
// servidor, antes de criar uma conta nova em "Minha Conta" — sem login
// (anonymous), mas devolve só um booleano, nunca nome/matrícula/telefone ou
// qualquer outro dado pessoal: existe pra impedir que alguém crie uma conta
// solta no site com o mesmo e-mail de um membro ativo (devia usar o acesso
// de membro, não uma conta paralela) — nunca pra confirmar/expor se um
// e-mail arbitrário pertence a alguém específico.
// GET /api/verificar-conta-membro?email=fulano@exemplo.com   (cabeçalho x-site-key = a chave combinada com o site, CHAVE_SITE_SISTEMA; sem ela configurada, 401)
const { getPool, sql } = require("../shared/db");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { conferirChaveDoSite } = require("../shared/chaveSiteSistema");

// rota anônima que responde "este e-mail é de membro ativo?": sem controle, serviria para varrer e-mails e descobrir quem é membro. Duas camadas:
//  1) (fecho da v7.5) contenção por origem — o site chama de um servidor só, uma vez por criação de conta;
//  2) chave combinada entre o site e este sistema (CHAVE_SITE_SISTEMA, a mesma nos dois aplicativos do Azure): quem não a enviar leva 401, e sem ela configurada
//     ninguém passa (falha fechada desde 09/12/2026). Ver shared/chaveSiteSistema.js.
const limitador = criarLimitador({ janelaMs: 60000, maximo: 20 });

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas consultas seguidas. Aguarde um minuto." } };
    return;
  }
  // Falha fechada (M-2 da #90, 09/12/2026), como a PreCadastroSite e a CuidadoPastoralSite: a chave já está nos dois aplicativos (produção e homologação).
  // Faltou a configuração neste aplicativo, ninguém pergunta (401) e fica um aviso no log com o NOME da configuração (nunca o cabeçalho nem o e-mail).
  const chave = conferirChaveDoSite(req);
  if (!chave.exigida || !chave.ok) {
    if (!chave.exigida && context.log && typeof context.log.warn === "function") {
      context.log.warn("VerificarContaMembro: a configuração CHAVE_SITE_SISTEMA falta neste aplicativo; a rota recusa (401) até ela ser configurada.");
    }
    context.res = { status: 401, body: { sucesso: false, mensagem: "Não autorizado." } };
    return;
  }
  if (req.method !== "GET") {
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método não suportado." } };
    return;
  }

  const email = String((req.query || {}).email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe um e-mail válido." } };
    return;
  }

  const pool = await getPool();
  const result = await pool.request().input("email", sql.NVarChar(150), email)
    .query(`SELECT COUNT(*) AS Total FROM MembroReferencia WHERE LOWER(Email) = @email AND Status = 'ATIVO'`);

  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: { ehMembroAtivo: result.recordset[0].Total > 0 }
  };
};
