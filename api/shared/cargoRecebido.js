// shared/cargoRecebido.js (login novo, issue #120; decisão do Presidente de 04/12/2026) — quando a pessoa RECEBE um cargo: o 1º cargo pela tela de
// Permissões e o cargo que sobe de nível (GestaoLideranca), e o cargo que chega pela junção de fichas (shared/juntarFichasDb.js e FichasRepetidas).
//
// Por quê: a senha, a provisória e o e-mail que a secretaria do MESMO nível põe numa ficha ANTES de o cargo chegar continuavam valendo depois (a 2ª
// reconferência do portão, 04/12): na importação todos entram como membros e os cargos são lançados depois, e gerar a provisória do membro é o ato normal da
// secretaria da congregação. A regra:
//   1. tudo o que dava acesso antes deixa de valer: a senha própria e a provisória (inclusive a da secretaria local), o PIN, a senha velha do cargo
//      (Lideranca.SenhaHash, a passagem), os códigos pendentes do "Esqueci a senha" e os links pendentes; as sessões caem (os aparelhos lembrados juntos);
//   2. em seguida vai um LINK para o e-mail da ficha, onde a pessoa cria a senha que quiser (shared/linkCriarSenha.js: uso único, 24 horas, só o hash do
//      segredo no banco). Quem lança o cargo não confirma o e-mail (decisão dele). Sem e-mail na ficha, nada de link: a senha provisória é da secretaria do
//      nível de cima (a regra de 03/12, shared/nivelDoCargo.js);
//   3. a trilha (CARGO_RECEBIDO_ACESSO_NOVO, sem o e-mail nem o segredo) e, no cargo da Geral, o aviso ao Presidente (shared/avisoCargoDaGeral.js).
// O membro sem cargo segue igual. O e-mail sai DEPOIS da gravação, nunca dentro de uma transação (regra 7 do banco).
const { sql } = require("./db");
const auth = require("./auth");
const links = require("./linkCriarSenha");
const { enviarEmailNotificacao } = require("./notificacaoEmail");
const { registrarAuditoria } = require("./auditoria");
const { avisarAtoNaGeral, agora } = require("./avisoCargoDaGeral");

const ACAO_TRILHA = "CARGO_RECEBIDO_ACESSO_NOVO";
const REGRA_AVISO_GERAL = "ACESSO_DE_CARGO_DA_GERAL";      // migração 504 (sino só)

// O que dava acesso antes, numa consulta só (serve dentro da transação de quem chama, `executor`: a junção de fichas). Não derruba as sessões.
const SQL_ZERAR = `SET XACT_ABORT ON;
  BEGIN TRAN;
  DELETE FROM SenhasPessoa WHERE MembroId = @m;
  DELETE FROM MembroPins WHERE MembroId = @m;
  UPDATE Lideranca SET SenhaHash = NULL WHERE MembroId = @m AND SenhaHash IS NOT NULL;
  UPDATE CodigosAcessoMembro SET Usado = 1 WHERE MembroId = @m AND Usado = 0;
  ${links.CANCELAR_PENDENTES};
  COMMIT;`;
async function zerarCredenciais(executor, membroId) {
  await executor.request().input("m", sql.Int, membroId).query(SQL_ZERAR);
}
// As credenciais e as sessões (os aparelhos lembrados juntos). Devolve quantas sessões caíram.
async function zerarAcessoDeAntes(executor, membroId) {
  await zerarCredenciais(executor, membroId);
  return auth.revogarSessoesDoMembro(executor, sql, membroId);
}

const ANTES = "A senha e os aparelhos de antes desta pessoa deixaram de valer";
const MENSAGENS = {
  ENVIADO: `${ANTES}; o link para ela criar a senha foi para o e-mail da ficha (vale 24 horas e uma vez só).`,
  SEM_EMAIL: `${ANTES}. A ficha não tem e-mail: a senha provisória dela é gerada pela secretaria do nível de cima (na Geral, por outra pessoa da Secretaria Geral).`,
  NAO_SAIU: `${ANTES}, mas o e-mail com o link não saiu agora: a pessoa usa "Esqueci a senha" ou a secretaria do nível de cima gera a senha provisória.`
};
const NA_GERAL = {
  ENVIADO: "o link para criar a senha foi para o e-mail da ficha",
  SEM_EMAIL: "a ficha não tem e-mail: a senha provisória é gerada por outra pessoa da Secretaria Geral",
  NAO_SAIU: "o e-mail com o link não saiu"
};
const ATO = { PRIMEIRO_CARGO: "deu um cargo da Geral a", CARGO_SUBIU: "subiu para a Geral o cargo de", JUNCAO: "juntou as fichas de" };

const escapar = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function textoDoEmail(nome, membroId, url) {
  const ola = `Olá, ${nome || "irmão(ã)"}.`;
  const cargo = "Você recebeu um cargo no sistema da IEADESPA, e a senha de antes deixou de valer.";
  const link = "Crie a sua senha por este link, que vale por 24 horas e uma vez só:";
  const depois = `Para entrar depois, use a sua matrícula (${membroId}) e a senha que você criar.`;
  const cuidado = "Não passe este link para ninguém. Se você não esperava este e-mail, procure a secretaria da sua congregação.";
  return {
    titulo: "Crie a sua senha no sistema da IEADESPA",
    mensagem: `${ola} ${cargo}\n${link}\n${url}\n${depois}\n${cuidado}`,
    html: `<p>${escapar(ola)} ${escapar(cargo)}</p><p>${escapar(link)}</p><p><a href="${escapar(url)}">Criar a minha senha</a></p>`
      + `<p>Se o botão não abrir, copie este endereço no navegador:<br>${escapar(url)}</p><p>${escapar(depois)}</p><p>${escapar(cuidado)}</p>`
  };
}

// Depois que o cargo chegou e o acesso de antes foi zerado: o link (se houver e-mail), a trilha e, na Geral, o aviso. Nunca lança (o cargo já foi dado e o
// acesso já foi zerado: a pessoa ainda pode usar o "Esqueci a senha" ou a provisória do nível de cima). `origem`: PRIMEIRO_CARGO | CARGO_SUBIU | JUNCAO;
// `por` = { membroId, nome } de quem fez o ato; `base` = o endereço do aplicativo (linkCriarSenha.baseDoLink); `avisar: false` quando quem chama já manda o
// aviso da Geral (a junção). Devolve { situacao, mensagem, naGeral } (`naGeral`: o que aconteceu com o link, para o aviso de quem chama).
async function depoisDoCargo(pool, { membroId, origem, por = {}, base, cargoDaGeral = false, sessoesEncerradas, avisar = true, log }) {
  const registrar = (log && log.error) ? log.error.bind(log) : console.error;
  let situacao = "SEM_EMAIL";
  let nome = null;
  try {
    const pessoa = (await pool.request().input("m", sql.Int, membroId).query(`SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m`)).recordset[0] || {};
    nome = pessoa.Nome || null;
    const email = typeof pessoa.Email === "string" ? pessoa.Email.trim() : "";
    if (email) {
      situacao = "NAO_SAIU";
      const { segredo } = await links.criar(pool, membroId, { motivo: origem, porMembroId: por.membroId == null ? null : por.membroId });
      const texto = textoDoEmail(nome, membroId, links.enderecoDoLink(base || links.PRODUCAO, segredo));
      if ((await enviarEmailNotificacao({ email, ...texto, aguardarEntrega: false })) === true) situacao = "ENVIADO";
    }
  } catch (e) {
    registrar("[CARGO RECEBIDO] o link de criar a senha não saiu:", e && e.message);
    if (situacao === "SEM_EMAIL") situacao = "NAO_SAIU";
  }
  try {
    await registrarAuditoria({ tabela: "SenhasPessoa", registroId: membroId, acao: ACAO_TRILHA, usuarioId: por.membroId == null ? null : por.membroId,
      dadosDepois: { origem, link: situacao, sessoesEncerradas } });
  } catch (e) { registrar("[CARGO RECEBIDO] a trilha não gravou:", e && e.message); }
  if (cargoDaGeral && avisar) {
    await avisarAtoNaGeral(pool, { regraChave: REGRA_AVISO_GERAL, alvoMembroId: membroId, log: log || { error: registrar }, titulo: "Cargo da Geral recebido",
      trilha: { tabela: "SenhasPessoa", registroId: membroId, acao: ACAO_TRILHA },
      mensagem: `${por.nome || "A Secretaria Geral"} (matrícula ${por.membroId}) ${ATO[origem] || "deu um cargo da Geral a"} ${nome || "uma pessoa"} (matrícula ${membroId}) `
        + `(${agora()}). A senha e os aparelhos de antes deixaram de valer; ${NA_GERAL[situacao]}. Se não foi combinado, procure a Secretaria Geral.` });
  }
  return { situacao, mensagem: MENSAGENS[situacao], naGeral: NA_GERAL[situacao] };
}

module.exports = { ACAO_TRILHA, REGRA_AVISO_GERAL, MENSAGENS, zerarCredenciais, zerarAcessoDeAntes, depoisDoCargo };
