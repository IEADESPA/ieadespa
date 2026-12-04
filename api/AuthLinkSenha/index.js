// AuthLinkSenha (login novo, issue #120; decisão do Presidente de 04/12/2026) — o LINK do e-mail que chega quando a pessoa RECEBE um cargo
// (shared/cargoRecebido.js) abre "Crie a sua senha". Anônima de propósito: quem tem o link é quem lê o e-mail da ficha.
//
// POST /api/auth/link-senha -> { link }  (o segredo que vem depois de "#criar-senha=" no endereço; a página o lê e o tira do endereço)
//   o link que vale (não usado, não cancelado, dentro das 24 horas), de quem está no rol e ainda tem o cargo -> { sucesso, criarSenha: "LINK", bilhete, nome,
//   matricula }: o bilhete de 5 minutos de "crie a sua senha" (fase "senha", preso ao estado da senha e ao link), NUNCA a sessão. O link não é gasto aqui:
//   auth/criar-senha o gasta na mesma transação em que grava a senha (o leitor de e-mail que abre o link para conferir não o gasta de ninguém).
//   Qualquer outro caso (o formato errado, o que não existe, o usado, o vencido, o cancelado, o de quem perdeu o cargo ou saiu do rol): a MESMA resposta 401.
const { getPool } = require("../shared/db");
const senhas = require("../shared/senhaPessoa");
const entrada = require("../shared/entradaPessoa");
const links = require("../shared/linkCriarSenha");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const MENSAGEM_LINK = "Este link não vale mais: ele vale uma vez só, por 24 horas, e cai quando sai outro. Peça outro à secretaria, ou use \"Esqueci a senha\" na tela de entrar.";
const recusa = { status: 401, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: { sucesso: false, mensagem: MENSAGEM_LINK } };

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  if (!links.formatoValido(corpo.link)) { context.res = recusa; return; }

  const pool = await getPool();
  const link = await links.ler(pool, corpo.link);
  const membro = link ? await entrada.lerMembroAtivo(pool, link.membroId) : null;
  if (!link || !membro || !(await senhas.temCargo(pool, link.membroId))) { context.res = recusa; return; }

  const registro = await senhas.lerSenha(pool, link.membroId);
  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: { sucesso: true, criarSenha: "LINK", bilhete: entrada.bilheteDeCriarSenha(link.membroId, registro, "LINK", { linkId: link.linkId }), nome: membro.Nome,
      matricula: link.membroId }
  };
};
