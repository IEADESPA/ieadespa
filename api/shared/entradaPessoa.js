// shared/entradaPessoa.js (login novo, issue #120, 03/12/2026) — o que a entrada faz DEPOIS da senha certa, num lugar só, para as rotas que abrem sessão:
// auth/entrar (a senha), auth/criar-senha (a senha nova) e auth/renovar (o aparelho lembrado).
//
// Uma porta só para o membro e a liderança (decisão de 03/12/2026):
//  - quem não tem cargo recebe a sessão de MEMBRO: sem permissão nenhuma (via "MEMBRO", que nunca vale como liderança: auth.ehSessaoDeLideranca);
//  - quem tem cargo recebe a sessão da liderança, montada como sempre (shared/sessaoLideranca.js, via "SENHA"); com mais de um cargo, vale o de maior
//    alcance (auth.RANKING_NIVEL), entre os que valem hoje. O cargo que acabou fica de fora e nunca derruba a entrada (#207; a regra dele de 08/12/2026):
//    só a medida cautelar com o acesso suspenso (Art. 45 §1º, I) barra — `cargoDaPessoa`;
//  - (FASE 10, a Estrutura, F5, 04/12/2026) o cargo da Estrutura que vale hoje (o termo de posse aceito e os 90 dias de membro: shared/acessoPeloCargo.js)
//    entra na sessão da liderança como uma concessão por mandato; quem não tem linha de Lideranca e tem cargo que vale entra como liderança só com elas.
//    O cargo da Geral posto na Estrutura (#242, 22/12/2026) entra do mesmo jeito, com o termo de confidencialidade.
// A SENHA CERTA SEMPRE ENTRA, em qualquer aparelho e para qualquer cargo (decisão do responsável de 29/12/2026, #320; substitui a senha + chave da Geral e do
// Conselho Fiscal, de 03 e 04/12/2026): a chave de acesso é um atalho opcional para a confirmação reforçada, nunca uma etapa da entrada. O que compensa: o
// aviso no sino quando a conta entra num aparelho novo (shared/aparelhoNovo.js) e a confirmação reforçada dos atos sensíveis (auth.exigirFatorRecente).
// A senha certa vale como confirmação recente (fator "SENHA", 10 min). O aparelho lembrado renova a MESMA sessão sem confirmação nenhuma (fator "NENHUM").
const auth = require("./auth");
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const sessaoLideranca = require("./sessaoLideranca");
const segundoFator = require("./segundoFator");
const aparelho = require("./aparelhoLembrado");
const { avisarSeNovo } = require("./aparelhoNovo");
const acessoPeloCargo = require("./acessoPeloCargo");
const { temMedidaQueVale } = require("./medidaCautelar");
const { lerQuemSaiuComCartaViva } = require("./saidaRolDb");

const TIPO_MEMBRO = "Membro (autoatendimento)";
const TIPO_CARTAS = "Membro (cartas)";
const MENSAGEM_SUSPENSO = "Acesso suspenso — procure a Secretaria Geral.";

async function lerMembroAtivo(pool, membroId) {
  return (await pool.request().input("id", sql.Int, membroId)
    .query(`SELECT MembroId, Nome, DataNascimento, CriadoEm FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'`)).recordset[0] || null;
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
    if (s && s.sid) cookie = await aparelho.lembrar(pool, s.sid);
  }
  return { body, cookie };
}

// Quantas mudanças de congregação (fechar, mudar de área) já valeram. A que está sendo gravada não conta, e a entrada NUNCA espera por ela nem falha por causa
// dela (a senha certa sempre entra): a leitura que falha ou passa de 1 s devolve null. Quem entra no meio de uma mudança é conferido por ela, logo depois de
// gravada (shared/estruturaMudancasDb.js, conferirQuemEntrou).
const ESPERA_MAXIMA_MS = 1000;
const noMaximo = (promessa) => {
  let relogio;
  const limite = new Promise((pronto) => { relogio = setTimeout(pronto, ESPERA_MAXIMA_MS, null); });
  return Promise.race([promessa.catch(() => null), limite]).finally(() => clearTimeout(relogio));
};
const MUDANCAS_QUE_VALERAM = `IF OBJECT_ID(N'dbo.EstruturaMudancas', N'U') IS NULL SELECT 0 AS n
  ELSE SELECT COUNT(AplicadaEm) AS n FROM EstruturaMudancas`;
const mudancasQueValeram = (pool) => noMaximo(pool.request().query(MUDANCAS_QUE_VALERAM).then((r) => Number((r.recordset[0] || {}).n || 0)));

// Depois da senha certa: a sessão, sempre (só a medida cautelar barra). O aviso do aparelho novo nunca impede a entrada. Devolve { body, cookie }.
// #370: se uma congregação fechou ou mudou de área durante a entrada, a sessão se refaz com o que vale agora.
// `pessoa.soCartas` (quem saiu do rol com a carta viva): a sessão restrita às cartas (shared/sessaoRestrita.js), sem cargo e sem lembrar o aparelho.
async function aposSenha(pool, req, pessoa, { lembrar = false } = {}) {
  if (pessoa.soCartas) {
    const info = { membroId: pessoa.membroId, nome: pessoa.nome, tipo: TIPO_CARTAS, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [],
      via: "MEMBRO", restrita: "CARTAS" };
    const token = await auth.criarSessao(pool, sql, info, dispositivo(req));
    return { body: { sucesso: true, token, nome: pessoa.nome, tipo: TIPO_CARTAS, nivel: null, permissoes: [], matricula: pessoa.membroId, restrita: "CARTAS" },
      cookie: null };
  }
  let resultado, antes = await mudancasQueValeram(pool);
  for (let vez = 1; ; vez++) {
    const { cargo, suspenso } = await cargoDaPessoa(pool, pessoa.membroId);
    if (suspenso) return { body: { sucesso: false, mensagem: MENSAGEM_SUSPENSO }, cookie: null };
    resultado = await concluir(pool, req, pessoa, cargo, { fator: { via: "SENHA", em: Date.now() }, lembrar });
    const agora = await mudancasQueValeram(pool);
    if (agora === null || agora === antes || vez === 3) break;
    await noMaximo(auth.encerrarSessao(pool, sql, resultado.body.token));   // este bilhete ainda não saiu daqui: não deu para encerrar, ninguém o usa
    antes = agora;
  }
  await avisarSeNovo(pool, req, resultado.body.token);
  return resultado;
}

// O bilhete de "crie a sua senha" (5 minutos, fase "senha"): preso ao estado da senha de agora (o fim do hash, ou "-" sem senha) — criada a senha, ele
// morre. `motivo`: PIN | PROVISORIA | FRACA | ESQUECI. E só vale para a ficha que existia quando ele saiu: a matrícula de uma ficha excluída vai para outra
// pessoa, que também começa sem senha (#341).
const estadoDaSenha = (registro) => (registro && registro.hash ? String(registro.hash).slice(-16) : "-");
const bilheteDeCriarSenha = (membroId, registro, motivo) => segundoFator.emitirBilhete({ membroId, estado: estadoDaSenha(registro), motivo }, "senha");
const lerBilheteDeCriarSenha = (bilhete) => segundoFator.lerBilhete(bilhete, "senha");
const bilheteDestaFicha = (bilhete, membro) => !membro.CriadoEm || new Date(membro.CriadoEm).getTime() <= bilhete.exp - segundoFator.VALIDADE_BILHETE_MS;

// A resposta HTTP, com o Set-Cookie quando houver.
function responder(context, { status = 200, body, cookie = null }) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  context.res = { status, headers, body };
}

module.exports = { TIPO_MEMBRO, TIPO_CARTAS, MENSAGEM_SUSPENSO, lerMembroAtivo, lerPessoaQueEntra, escolherCargo, cargoDaPessoa, concluir, aposSenha, responder,
  estadoDaSenha, bilheteDeCriarSenha, lerBilheteDeCriarSenha, bilheteDestaFicha };
