// shared/entradaPessoa.js (login novo, issue #120, 03/12/2026) — o que a entrada faz DEPOIS da senha certa, num lugar só, para as rotas que abrem sessão:
// auth/entrar (a senha), auth/criar-senha (a senha nova), auth/segundo-fator (a chave da Geral) e auth/renovar (o aparelho lembrado).
//
// Uma porta só para o membro e a liderança (decisão de 03/12/2026):
//  - quem não tem cargo recebe a sessão de MEMBRO: sem permissão nenhuma (via "MEMBRO", que nunca vale como liderança: auth.ehSessaoDeLideranca);
//  - quem tem cargo recebe a sessão da liderança, montada como sempre (shared/sessaoLideranca.js, via "SENHA"); com mais de um cargo, vale o de maior
//    alcance (auth.RANKING_NIVEL), entre os que não estão suspensos; todos suspensos (medida cautelar), não entra;
//  - o cargo da GERAL (papel de nível GLOBAL: Tesouraria Geral, Secretaria Geral, Conselho Fiscal...) pede, depois da senha, a chave do próprio aparelho
//    (a digital ou o rosto, a vD.4). Sem chave ainda, a 1ª se cadastra ali mesmo (com a senha, na auditoria). NUNCA código por e-mail.
// A senha certa de quem não é da Geral vale como confirmação recente (fator "SENHA", 10 min) para a confirmação reforçada dos atos sensíveis; na Geral, só a
// chave vale. O aparelho lembrado renova a MESMA sessão sem confirmação nenhuma (fator "NENHUM"): a digital volta nos atos de dinheiro grande.
const auth = require("./auth");
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const sessaoLideranca = require("./sessaoLideranca");
const segundoFator = require("./segundoFator");
const aparelho = require("./aparelhoLembrado");

const TIPO_MEMBRO = "Membro (autoatendimento)";
const MENSAGEM_SUSPENSO = "Acesso suspenso — procure a Secretaria Geral.";

async function lerMembroAtivo(pool, membroId) {
  return (await pool.request().input("id", sql.Int, membroId)
    .query(`SELECT MembroId, Nome, DataNascimento FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`)).recordset[0] || null;
}

// O cargo da sessão: o de maior alcance entre os que valem hoje. { cargo: null } = sem cargo (membro); { suspenso: true } = tem cargo, mas todos suspensos.
function escolherCargo(linhas, hoje) {
  if (!linhas || !linhas.length) return { cargo: null };
  const validas = linhas.filter((l) => !sessaoLideranca.suspensa(l, hoje));
  if (!validas.length) return { suspenso: true };
  validas.sort((a, b) => (auth.RANKING_NIVEL[b.papelNivel] || 0) - (auth.RANKING_NIVEL[a.papelNivel] || 0) || (a.papelId || 0) - (b.papelId || 0));
  return { cargo: validas[0] };
}
const ehDaGeral = (cargo) => !!cargo && cargo.papelNivel === "GLOBAL";

async function cargoDaPessoa(pool, membroId) {
  return escolherCargo(await sessaoLideranca.buscarLiderancas(pool, membroId), hojeBrasilia());
}

const dispositivo = (req) => (req && req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || null;

// Abre a sessão (nova; ou, no aparelho lembrado, a mesma linha: `sid`) e, se pedido, lembra o aparelho. Devolve { body, cookie }.
// `pessoa` = { membroId, nome }.
async function concluir(pool, req, pessoa, cargo, { fator, sid = null, lembrar = false }) {
  let body;
  if (cargo) {
    body = await sessaoLideranca.concluirLogin(pool, req, cargo, { fator, sid });
  } else {
    const info = { membroId: pessoa.membroId, nome: pessoa.nome, tipo: TIPO_MEMBRO, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [], via: "MEMBRO" };
    const token = sid ? auth.reassinarSessao({ ...info, sid }) : await auth.criarSessao(pool, sql, info, dispositivo(req));
    body = { sucesso: true, token, nome: pessoa.nome, tipo: TIPO_MEMBRO, nivel: null, permissoes: [] };
  }
  body.matricula = pessoa.membroId;
  let cookie = null;
  if (lembrar && !sid) {
    const s = auth.getSessao(body.token);
    if (s && s.sid) cookie = await aparelho.lembrar(pool, s.sid, { comChave: !!(fator && fator.via === "CHAVE") });
  }
  return { body, cookie };
}

// Depois da senha certa: a sessão, ou (Geral) a etapa da chave. Devolve { body, cookie, status? }.
async function aposSenha(pool, req, pessoa, { lembrar = false } = {}) {
  const { cargo, suspenso } = await cargoDaPessoa(pool, pessoa.membroId);
  if (suspenso) return { body: { sucesso: false, mensagem: MENSAGEM_SUSPENSO }, cookie: null };
  if (!ehDaGeral(cargo)) return concluir(pool, req, pessoa, cargo, { fator: { via: "SENHA", em: Date.now() }, lembrar });

  const situacao = await segundoFator.situacaoDaPessoa(pool, pessoa.membroId);
  const bilhete = segundoFator.emitirBilhete({ membroId: pessoa.membroId, papelId: cargo.papelId, escopoTipo: cargo.escopoTipo, escopoId: cargo.escopoId,
    lembrar: !!lembrar, cadastrar: !situacao.temChaves });
  const o = situacao.temChaves
    ? await segundoFator.opcoesDeUso(pool, req, pessoa.membroId, "LOGIN")
    : await segundoFator.opcoesDeCadastro(pool, req, { membroId: pessoa.membroId, nome: pessoa.nome });
  if (o.erro) return { status: 400, body: { sucesso: false, mensagem: o.erro }, cookie: null };
  return { body: { sucesso: true, segundoFator: situacao.temChaves ? "chave" : "cadastrar", bilhete, nome: pessoa.nome, opcoes: o.opcoes }, cookie: null };
}

// O bilhete de "crie a sua senha" (5 minutos, fase "senha"): preso ao estado da senha de agora (o fim do hash, ou "-" sem senha) — criada a senha, ele
// morre; o bilhete do 2º fator não vale aqui, nem este lá. `motivo`: PIN | PROVISORIA | FRACA | ESQUECI | LINK (o link do e-mail quando o cargo chega,
// AuthLinkSenha: `extra.linkId`, o link que auth/criar-senha gasta junto com a senha).
const estadoDaSenha = (registro) => (registro && registro.hash ? String(registro.hash).slice(-16) : "-");
const bilheteDeCriarSenha = (membroId, registro, motivo, extra = {}) => segundoFator.emitirBilhete({ ...extra, membroId, estado: estadoDaSenha(registro), motivo }, "senha");
const lerBilheteDeCriarSenha = (bilhete) => segundoFator.lerBilhete(bilhete, "senha");

// A resposta HTTP, com o Set-Cookie quando houver.
function responder(context, { status = 200, body, cookie = null }) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  context.res = { status, headers, body };
}

module.exports = { TIPO_MEMBRO, MENSAGEM_SUSPENSO, lerMembroAtivo, escolherCargo, ehDaGeral, cargoDaPessoa, concluir, aposSenha, responder,
  estadoDaSenha, bilheteDeCriarSenha, lerBilheteDeCriarSenha };
