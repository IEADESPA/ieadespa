// ConfirmarCodigoAcessoMembro — o "ESQUECI A SENHA" (e o primeiro acesso de quem tem e-mail): confere o código de 6 números que foi para o e-mail do cadastro.
// Login novo (issue #120, 03/12/2026): o código NÃO abre mais a sessão. Certo, ele devolve o bilhete de "crie a sua senha" (5 minutos, fase "senha"), e a
// pessoa cria a senha nova em auth/criar-senha, que segue como a entrada (na Geral, ainda pede a chave do aparelho: o e-mail não substitui a chave).
// É o ÚNICO uso do e-mail no acesso (decisão de 03/12/2026).
// POST /api/membro/confirmar-codigo -> { matricula, codigo } -> { sucesso, criarSenha: "ESQUECI", bilhete }
const { getPool, sql } = require("../shared/db");
const { confirmarCodigo, MENSAGEM_FALHA } = require("../shared/codigoAcesso");
const senhas = require("../shared/senhaPessoa");
const entrada = require("../shared/entradaPessoa");
const auth = require("../shared/auth");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { minimoDaRecusa, esperarAte } = require("../shared/respostaUniforme");

// Contenção por origem (por instância), além do limite de tentativas por código (shared/codigoAcesso.js).
const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });

module.exports = async function (context, req) {
  const chegada = performance.now();
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const matricula = auth.idDeRota(corpo.matricula);
  const codigo = typeof corpo.codigo === "string" ? corpo.codigo.trim() : "";
  if (!matricula || !codigo) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe matrícula e código." } };
    return;
  }
  const pool = await getPool();
  const membro = (await pool.request().input("id", sql.Int, matricula).query(
    `SELECT MembroId, Nome FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`
  )).recordset[0];
  const resultado = membro ? await confirmarCodigo(pool, membro.MembroId, codigo) : { valido: false, mensagem: MENSAGEM_FALHA };
  if (!resultado.valido) {   // resposta uniforme: uma mensagem só, na mesma hora, para toda recusa
    await esperarAte(chegada + minimoDaRecusa());
    context.res = { status: 200, body: { sucesso: false, mensagem: resultado.mensagem } };
    return;
  }

  const registro = await senhas.lerSenha(pool, membro.MembroId);
  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: { sucesso: true, criarSenha: "ESQUECI", bilhete: entrada.bilheteDeCriarSenha(membro.MembroId, registro, "ESQUECI"), nome: membro.Nome }
  };
};
