// shared/titular.js (fecho da v7.5) — autoatendimento que a Secretaria também usa em nome da pessoa.
// Quase toda rota "meus dados" é só do titular (auth.exigirTitular). Poucas — consentimento LGPD e o PDF da carta — são também usadas pela Secretaria na
// ficha da pessoa. Aqui: o titular passa; quem não é o titular passa SÓ com a permissão certa E com a congregação da pessoa dentro do seu escopo. Toda recusa
// tem a mesma resposta (403), exista ou não a matrícula. `permissao` pode ser uma lista (basta uma): cada uma vale só no escopo dela, e `permissoes` diz quais
// alcançam a pessoa, para a rota que mostra mais a uma do que a outra (a carta).
const auth = require("./auth");
const { sql } = require("./db");
const { noEscopoDaPessoa } = require("./escopoRotas");

const NEGADO = { sucesso: false, mensagem: "Você só pode acessar os seus próprios dados." };

async function exigirTitularOuPermissao(req, context, pool, matriculaDaRota, permissao) {
  const usuario = auth.exigirLoginIgnorandoTermos(req, context);
  if (!usuario) return null;
  const alvo = auth.idDeRota(matriculaDaRota);
  if (!alvo) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Matrícula inválida." } };
    return null;
  }
  if (Number(usuario.membroId) === alvo) return { usuario, alvo, proprio: true };

  // Terceiro: precisa ter assinado os termos de quem acessa dado alheio, ter a permissão e alcançar a congregação da pessoa.
  if (usuario.termosPendentes && usuario.termosPendentes.length > 0) {
    context.res = { status: 403, body: { sucesso: false, mensagem: "Assine os termos pendentes para continuar.", termosPendentes: usuario.termosPendentes } };
    return null;
  }
  // v7.6 — a visão só com as concessões que têm a permissão: o escopo conferido (e devolvido) é o dela.
  const visoes = [].concat(permissao).map((chave) => ({ chave, visao: auth.visaoDaPermissao(usuario, chave) })).filter((v) => v.visao);
  if (visoes.length === 0) {
    context.res = { status: 403, body: NEGADO };
    return null;
  }
  const r = (await pool.request().input("id", sql.Int, alvo)
    .query(`SELECT c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId WHERE m.MembroId = @id`)).recordset[0];
  // (a regra comum de escopo da pessoa também respeita o escopo por Extensão da Tenda, que a conferência só por congregação ignorava)
  const alcancam = r ? visoes.filter((v) => noEscopoDaPessoa(v.visao, r.CongregacaoNome, r.ExtensaoNome)) : [];
  if (alcancam.length === 0) {
    context.res = { status: 403, body: NEGADO };
    return null;
  }
  return { usuario: alcancam[0].visao, alvo, proprio: false, permissoes: alcancam.map((v) => v.chave) };
}

module.exports = { exigirTitularOuPermissao, NEGADO };
