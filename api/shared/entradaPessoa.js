// shared/entradaPessoa.js (login novo, issue #120, 03/12/2026) — o que a entrada faz DEPOIS da senha certa, num lugar só, para as rotas que abrem sessão:
// auth/entrar (a senha), auth/criar-senha (a senha nova), auth/segundo-fator (a chave da Geral) e auth/renovar (o aparelho lembrado).
//
// Uma porta só para o membro e a liderança (decisão de 03/12/2026):
//  - quem não tem cargo recebe a sessão de MEMBRO: sem permissão nenhuma (via "MEMBRO", que nunca vale como liderança: auth.ehSessaoDeLideranca);
//  - quem tem cargo recebe a sessão da liderança, montada como sempre (shared/sessaoLideranca.js, via "SENHA"); com mais de um cargo, vale o de maior
//    alcance (auth.RANKING_NIVEL), entre os que valem hoje. O cargo que acabou fica de fora e nunca derruba a entrada (#207; a regra dele de 08/12/2026):
//    só a medida cautelar com o acesso suspenso (Art. 45 §1º, I) barra — `cargoDaPessoa`;
//  - o cargo da GERAL (papel de nível GLOBAL: Tesouraria Geral, Secretaria Geral, Conselho Fiscal...) pede, depois da senha, a chave do próprio aparelho
//    (a digital ou o rosto, a vD.4). Sem chave ainda, a 1ª se cadastra ali mesmo (com a senha, na auditoria). NUNCA código por e-mail.
//  - (decisão do Presidente de 04/12/2026) quem tem a permissão do Conselho Fiscal (auth.PERMISSOES_COM_CHAVE), no cargo próprio ou recebida por delegação,
//    também, seja qual for o nível do cargo: `pedeChave`.
//  - (FASE 10, a Estrutura, F5, 04/12/2026) o cargo da Estrutura que vale hoje (o termo de posse aceito e os 90 dias de membro: shared/acessoPeloCargo.js)
//    entra na sessão da liderança como uma concessão por mandato; quem não tem linha de Lideranca e tem cargo que vale entra como liderança só com elas.
//    O cargo da Geral posto na Estrutura (#242, 22/12/2026) entra do mesmo jeito, com a chave do aparelho e o termo de confidencialidade: `pedeChave`.
// A senha certa de quem não é da Geral vale como confirmação recente (fator "SENHA", 10 min) para a confirmação reforçada dos atos sensíveis; na Geral, só a
// chave vale. O aparelho lembrado renova a MESMA sessão sem confirmação nenhuma (fator "NENHUM"): a digital volta nos atos de dinheiro grande.
const auth = require("./auth");
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const sessaoLideranca = require("./sessaoLideranca");
const segundoFator = require("./segundoFator");
const aparelho = require("./aparelhoLembrado");
const delegacoes = require("./delegacoes");
const acessoPeloCargo = require("./acessoPeloCargo");
const { temMedidaQueVale } = require("./medidaCautelar");
const { lerQuemSaiuComCartaViva } = require("./saidaRolDb");

const TIPO_MEMBRO = "Membro (autoatendimento)";
const TIPO_CARTAS = "Membro (cartas)";
const MENSAGEM_SUSPENSO = "Acesso suspenso — procure a Secretaria Geral.";

async function lerMembroAtivo(pool, membroId) {
  return (await pool.request().input("id", sql.Int, membroId)
    .query(`SELECT MembroId, Nome, DataNascimento FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`)).recordset[0] || null;
}
// Quem pode entrar: a ficha ativa; ou a de quem saiu do rol com a carta ainda viva (a saída do rol, D3: 30 dias SÓ para baixar as cartas), com `soCartas`.
// A ativa vem primeiro (quem volta ao rol entra como sempre). Sem nenhuma das duas, null (a mesma recusa de quem não existe).
async function lerPessoaQueEntra(pool, membroId) {
  const ativo = await lerMembroAtivo(pool, membroId);
  if (ativo) return ativo;
  const saiu = await lerQuemSaiuComCartaViva(pool, sql, membroId, hojeBrasilia());
  return saiu ? { MembroId: saiu.MembroId, Nome: saiu.Nome, DataNascimento: saiu.DataNascimento || null, soCartas: true } : null;
}

// O cargo da sessão: o de maior alcance entre os que valem hoje. { cargo: null } = nenhum vale (o membro, ou o cargo da Estrutura: `concluir`);
// { suspenso: true } = nenhum vale e a medida cautelar suspendeu o acesso (`medida`, lida por `cargoDaPessoa`).
function escolherCargo(linhas, hoje, { medida = false } = {}) {
  if (!linhas || !linhas.length) return { cargo: null };
  const validas = linhas.filter((l) => !sessaoLideranca.suspensa(l, hoje));
  if (!validas.length) return medida ? { suspenso: true } : { cargo: null };
  validas.sort((a, b) => (auth.RANKING_NIVEL[b.papelNivel] || 0) - (auth.RANKING_NIVEL[a.papelNivel] || 0) || (a.papelId || 0) - (b.papelId || 0));
  return { cargo: validas[0] };
}
const ehDaGeral = (cargo) => !!cargo && cargo.papelNivel === "GLOBAL";
const listaDePermissoes = (texto) => String(texto || "").split(",").map((p) => p.trim()).filter(Boolean);
const temPermissaoComChave = (permissoes) => permissoes.some((p) => auth.PERMISSOES_COM_CHAVE.includes(p));

// Quem entra com a senha E a chave do aparelho: o cargo da Geral (o de Permissões ou o mandato da Estrutura que dá acesso hoje, #242) e quem tem uma permissão de auth.PERMISSOES_COM_CHAVE (o Conselho Fiscal), a do cargo
// escolhido ou a recebida por delegação ativa. A delegação só se lê quando o cargo não decide sozinho (uma consulta a mais no login dos outros cargos).
async function pedeChave(pool, membroId, cargo) {
  if (cargo && (ehDaGeral(cargo) || temPermissaoComChave(listaDePermissoes(cargo.permissoesStr)))) return true;
  if ((await acessoPeloCargo.lerAcessoDaGeral(pool, membroId, hojeBrasilia())).concessoes.length > 0) return true;
  if (!cargo) return false;
  const recebidas = await delegacoes.delegacoesAtivasRecebidas(pool, sql, membroId, hojeBrasilia());
  return recebidas.some((d) => temPermissaoComChave(delegacoes.permissoesDaDelegacao(d)));
}

// A medida cautelar com o acesso suspenso (GestaoMedidasCautelares) encerra todo cargo da pessoa (AtivoAte = ontem). Barra quem tem cargo, nenhum vale E tem a
// medida que ainda vale (shared/medidaCautelar.js: até a Geral repor a pessoa num cargo, na Liderança ou na Estrutura; #212 e #224); sem ela, o cargo acabou
// (o mandato, a Extensão fechada, a congregação juntada...) e a pessoa entra sem ele. A medida só se lê quando nenhum cargo vale (quem nunca teve cargo não paga
// a consulta). O mesmo em auth/entrar, auth/criar-senha, auth/renovar e no aceite do termo (EstruturaTermos).
async function cargoDaPessoa(pool, membroId) {
  const hoje = hojeBrasilia();
  const linhas = await sessaoLideranca.buscarLiderancas(pool, membroId);
  const nenhumVale = linhas.length > 0 && linhas.every((l) => sessaoLideranca.suspensa(l, hoje));
  return escolherCargo(linhas, hoje, { medida: nenhumVale && await temMedidaQueVale(pool, membroId) });
}

// A segunda etapa recebe só a matrícula e o cargo pelo bilhete, e relê tudo do banco: { pessoa, cargo }, ou null (o cargo acabou depois da senha). Sem o cargo
// de Permissões no bilhete (#242), quem deu a etapa da chave foi o mandato da Geral, que tem de valer ainda.
async function relerDoBilhete(pool, bilhete) {
  if (bilhete.papelId) {
    const cargo = await sessaoLideranca.reler(pool, bilhete);
    return cargo && !sessaoLideranca.suspensa(cargo, hojeBrasilia()) ? { pessoa: { membroId: cargo.membroId, nome: cargo.nome }, cargo } : null;
  }
  const membro = await lerMembroAtivo(pool, bilhete.membroId);
  const { cargo, suspenso } = membro ? await cargoDaPessoa(pool, bilhete.membroId) : {};
  if (!membro || suspenso || !(await acessoPeloCargo.lerAcessoDaGeral(pool, bilhete.membroId, hojeBrasilia())).concessoes.length) return null;
  return { pessoa: { membroId: bilhete.membroId, nome: membro.Nome }, cargo };
}

const dispositivo = (req) => (req && req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || null;

// Abre a sessão (nova; ou, no aparelho lembrado, a mesma linha: `sid`) e, se pedido, lembra o aparelho. Devolve { body, cookie }.
// `pessoa` = { membroId, nome }.
async function concluir(pool, req, pessoa, cargo, { fator, sid = null, lembrar = false }) {
  let body;
  const doCargo = cargo ? null : await acessoPeloCargo.lerAcessoDoCargo(pool, pessoa.membroId, hojeBrasilia());
  if (cargo) {
    body = await sessaoLideranca.concluirLogin(pool, req, cargo, { fator, sid });
  } else if (doCargo.concessoes.length > 0) {
    body = await sessaoLideranca.concluirLoginPeloCargo(pool, req, pessoa, doCargo, { fator, sid });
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

// Depois da senha certa: a sessão, ou (a Geral e o Conselho Fiscal: pedeChave) a etapa da chave. Devolve { body, cookie, status? }.
// `pessoa.soCartas` (quem saiu do rol com a carta viva): a sessão restrita às cartas (shared/sessaoRestrita.js), sem cargo e sem lembrar o aparelho.
async function aposSenha(pool, req, pessoa, { lembrar = false } = {}) {
  if (pessoa.soCartas) {
    const info = { membroId: pessoa.membroId, nome: pessoa.nome, tipo: TIPO_CARTAS, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [],
      via: "MEMBRO", restrita: "CARTAS" };
    const token = await auth.criarSessao(pool, sql, info, dispositivo(req));
    return { body: { sucesso: true, token, nome: pessoa.nome, tipo: TIPO_CARTAS, nivel: null, permissoes: [], matricula: pessoa.membroId, restrita: "CARTAS" },
      cookie: null };
  }
  const { cargo, suspenso } = await cargoDaPessoa(pool, pessoa.membroId);
  if (suspenso) return { body: { sucesso: false, mensagem: MENSAGEM_SUSPENSO }, cookie: null };
  if (!(await pedeChave(pool, pessoa.membroId, cargo))) return concluir(pool, req, pessoa, cargo, { fator: { via: "SENHA", em: Date.now() }, lembrar });

  const situacao = await segundoFator.situacaoDaPessoa(pool, pessoa.membroId);
  const bilhete = segundoFator.emitirBilhete({ membroId: pessoa.membroId, ...(cargo ? { papelId: cargo.papelId, escopoTipo: cargo.escopoTipo, escopoId: cargo.escopoId } : {}),
    lembrar: !!lembrar, cadastrar: !situacao.temChaves });
  const o = situacao.temChaves
    ? await segundoFator.opcoesDeUso(pool, req, pessoa.membroId, "LOGIN")
    : await segundoFator.opcoesDeCadastro(pool, req, { membroId: pessoa.membroId, nome: pessoa.nome });
  if (o.erro) return { status: 400, body: { sucesso: false, mensagem: o.erro }, cookie: null };
  return { body: { sucesso: true, segundoFator: situacao.temChaves ? "chave" : "cadastrar", bilhete, nome: pessoa.nome, opcoes: o.opcoes }, cookie: null };
}

// O bilhete de "crie a sua senha" (5 minutos, fase "senha"): preso ao estado da senha de agora (o fim do hash, ou "-" sem senha) — criada a senha, ele
// morre; o bilhete do 2º fator não vale aqui, nem este lá. `motivo`: PIN | PROVISORIA | FRACA | ESQUECI.
const estadoDaSenha = (registro) => (registro && registro.hash ? String(registro.hash).slice(-16) : "-");
const bilheteDeCriarSenha = (membroId, registro, motivo) => segundoFator.emitirBilhete({ membroId, estado: estadoDaSenha(registro), motivo }, "senha");
const lerBilheteDeCriarSenha = (bilhete) => segundoFator.lerBilhete(bilhete, "senha");

// A resposta HTTP, com o Set-Cookie quando houver.
function responder(context, { status = 200, body, cookie = null }) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  context.res = { status, headers, body };
}

module.exports = { TIPO_MEMBRO, TIPO_CARTAS, MENSAGEM_SUSPENSO, lerMembroAtivo, lerPessoaQueEntra, escolherCargo, ehDaGeral, pedeChave, cargoDaPessoa, relerDoBilhete, concluir, aposSenha, responder,
  estadoDaSenha, bilheteDeCriarSenha, lerBilheteDeCriarSenha };
