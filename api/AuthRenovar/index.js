// AuthRenovar (login novo, issue #120, 03/12/2026) — o APARELHO LEMBRADO: abre o sistema sem a senha, pelo cookie que só o servidor lê.
// Anônima de propósito (ainda não há token): a prova é o cookie (shared/aparelhoLembrado.js), que só vem para /api/auth, só por HTTPS e nunca num pedido
// nascido em outro site. A resposta é a MESMA sessão (a mesma linha de SessoesAtivas, que "Sair" e "Minhas sessões" encerram), com um token novo de 12 h e
// a pessoa relida do banco agora: saiu do rol ou está suspensa, a sessão é encerrada. Sem confirmação recente (fator "NENHUM"): na Geral, a digital volta
// nos atos de dinheiro grande, não ao abrir (decisão de 03/12/2026).
//
// POST /api/auth/renovar -> (sem corpo) -> a sessão, como em auth/entrar, e o cookie com o segredo novo; ou 401 com o cookie apagado.
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const aparelho = require("../shared/aparelhoLembrado");
const entrada = require("../shared/entradaPessoa");
const { registrarAuditoria } = require("../shared/auditoria");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const { origemDaRequisicao } = require("../shared/segundoFator");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." } };
    return;
  }
  // O cookie só vale num pedido nascido na própria tela (o Origin nosso): o SameSite=Strict não separa o site público, que é do mesmo domínio.
  if (!origemDaRequisicao(req)) { context.res = { status: 403, headers: { "Cache-Control": "no-store" }, body: { sucesso: false, mensagem: "Pedido recusado." } }; return; }
  const naoLembrado = (mensagem = "Entre com a matrícula e a senha.") =>
    entrada.responder(context, { status: 401, body: { sucesso: false, mensagem }, cookie: aparelho.cookieApagado() });

  const lido = aparelho.lerCookie(req);
  if (!lido) { context.res = { status: 401, headers: { "Cache-Control": "no-store" }, body: { sucesso: false, mensagem: "Entre com a matrícula e a senha." } }; return; }

  const pool = await getPool();
  const r = await aparelho.renovar(pool, lido);
  if (!r.ok) {
    if (r.roubo) await registrarAuditoria({ tabela: "SessoesAtivas", registroId: r.membroId, acao: "APARELHO_LEMBRADO_COPIADO", usuarioId: null, dadosDepois: { sessao: lido.sid, segredo: r.segredo,
      leitura: r.segredo === "ANTERIOR" ? "cookie copiado" : "cookie copiado e renovado mais de uma vez, ou segredo inventado por quem sabe o id da sessão" } });
    naoLembrado();
    return;
  }

  const membro = await entrada.lerMembroAtivo(pool, r.membroId);
  const { cargo, suspenso } = membro ? await entrada.cargoDaPessoa(pool, r.membroId) : {};
  if (!membro || suspenso) {
    await auth.encerrarSessaoEspecifica(pool, sql, r.membroId, r.sid);
    naoLembrado(suspenso ? entrada.MENSAGEM_SUSPENSO : undefined);
    return;
  }
  // O cargo de hoje é da Geral (ou tem a permissão do Conselho Fiscal: entrada.pedeChave), e este aparelho foi lembrado sem passar pela chave (a pessoa era
  // membro ou de outro cargo quando entrou): a sessão acaba aqui; ela entra com a senha e a chave do aparelho, como toda entrada da Geral. (O cargo dado ou
  // mudado também derruba a sessão: isto cobre todo caminho.)
  if (!r.comChave && await entrada.pedeChave(pool, r.membroId, cargo)) {
    await auth.encerrarSessaoEspecifica(pool, sql, r.membroId, r.sid);
    naoLembrado("Entre com a matrícula e a senha: o seu cargo pede a chave deste aparelho.");
    return;
  }
  const { body } = await entrada.concluir(pool, req, { membroId: r.membroId, nome: membro.Nome }, cargo, { fator: { via: "NENHUM", em: Date.now() }, sid: r.sid });
  entrada.responder(context, { body, cookie: r.cookie });
};
