// shared/sessaoLideranca.js (vD.4, 07/10/2026) — a sessão da LIDERANÇA: as linhas de cargo da pessoa e o crachá (concessões, escopo, termos).
// Login novo (#120, 03/12/2026): quem chama é shared/entradaPessoa.js (auth/entrar, auth/criar-senha, auth/segundo-fator, auth/renovar).
// FASE 10, a Estrutura, F5 (04/12/2026): o cargo da Estrutura que vale hoje (o termo de posse aceito e os 90 dias de membro: shared/acessoPeloCargo.js)
// entra na sessão como uma concessão por mandato (origem "CARGO"), junto com a do papel; quem não tem linha de Lideranca e tem cargo que vale entra pela
// concluirLoginPeloCargo, só com elas.
const auth = require("./auth");
const { sql } = require("./db");
const { resolverEscopoCongregacoes, resolverNomeExtensao } = require("./escopo");
const { ehGeral } = require("./escopoRotas");
const { termosPendentes } = require("./termos");
const { concessoesDelegadas } = require("./delegacoes");
const { hojeBrasilia } = require("./dataBrasilia");
const { permissoesComRecertificacaoExpirada } = require("./compliance");
const acessoPeloCargo = require("./acessoPeloCargo");

// Todas as linhas de Lideranca da matrícula (uma pessoa pode ter mais de um cargo), só de quem está ATIVO no rol de membros: a mesma regra da entrada
// por PIN e do código por e-mail (MembroEntrar, ConfirmarCodigoAcessoMembro). Quem sai do rol ativo (inativo, licença...) perde as sessões na hora
// (GestaoPessoas) e não volta a entrar pela senha. Sem linha, o login responde como para quem não é da liderança. Serve às duas etapas (`reler`).
async function buscarLiderancas(pool, matricula) {
  const result = await pool.request().input("mat", sql.Int, matricula).query(`
    SELECT l.MembroId AS membroId, l.PapelId AS papelId, l.EscopoTipo AS escopoTipo, l.EscopoId AS escopoId,
           l.DepartamentoId AS departamentoId,
           CONVERT(varchar(10), l.AtivoAte, 120) AS ativoAte,
           p.Nome AS papelNome, p.Nivel AS papelNivel, p.Permissoes AS permissoesStr, m.Nome AS nome,
           CASE WHEN m.Status = 'ATIVO' THEN 1 ELSE 0 END AS ativo
    FROM Lideranca l
    JOIN Papeis p ON p.PapelId = l.PapelId
    JOIN MembroReferencia m ON m.MembroId = l.MembroId
    WHERE l.MembroId = @mat
  `);
  // Falha fechada: linha sem a marca (ou com 0) não entra.
  return result.recordset.filter((l) => l.ativo === 1 || l.ativo === true);
}

// (Login novo, #120: a escolha do cargo pela senha saiu — a senha é uma por pessoa; com mais de um cargo, shared/entradaPessoa.escolherCargo fica com o de
// maior alcance, fora os que acabaram.)

// A segunda etapa recebe só a matrícula e o cargo pelo bilhete; a linha é relida do banco (nada de permissão vem do bilhete).
async function reler(pool, { membroId, papelId, escopoTipo, escopoId }) {
  const linhas = await buscarLiderancas(pool, membroId);
  return linhas.find((l) => l.papelId === papelId && l.escopoTipo === escopoTipo && String(l.escopoId) === String(escopoId)) || null;
}

// O cargo que acabou (AtivoAte no passado; o dia de Brasília, como o login): o fim do mandato, a Extensão fechada, a congregação juntada ou a Medida Cautelar
// de suspensão do acesso (Art. 45 §1º, I, que grava ontem). Fica fora da sessão; só a medida barra a entrada (shared/entradaPessoa.cargoDaPessoa, #207).
const suspensa = (lideranca, hoje) => !!(lideranca.ativoAte && lideranca.ativoAte < hoje);

// Monta a sessão e a resposta do login. `fator` = { via: "CHAVE" | "CODIGO" | "NENHUM", em: Date.now() } (vD.4): fica na sessão para a
// confirmação reforçada dos quatro atos saber se a confirmação é recente.
// `sid` (login novo, #120): o aparelho lembrado renova a MESMA sessão (a mesma linha de SessoesAtivas, que "Sair" e "Minhas sessões" encerram): o token é
// reassinado com o crachá relido do banco, sem abrir linha nova.
async function concluirLogin(pool, req, lideranca, { fator, sid = null }) {
  const hoje = hojeBrasilia();
  const permissoesProprias = lideranca.permissoesStr ? lideranca.permissoesStr.split(",").map((p) => p.trim()).filter(Boolean) : [];

  // v10.2 — as consultas em paralelo (nenhuma depende da anterior): corta ~4 idas e vindas ao Azure SQL do caminho mais sensível a latência.
  const [escopo, escopoExtensaoNome, pendentes, delegados, expiradas, doCargo] = await Promise.all([
    resolverEscopoCongregacoes(pool, lideranca.escopoTipo, lideranca.escopoId),
    resolverNomeExtensao(pool, lideranca.escopoTipo, lideranca.escopoId),
    termosPendentes(pool, sql, lideranca.membroId, lideranca.papelNivel),
    // vB.9/v7.6 — delegação temporária vira CONCESSÃO à parte (com o escopo e o prazo dela).
    concessoesDelegadas(pool, sql, lideranca.membroId, hoje),
    // vB.9 — permissão com recertificação EXPIRADA não entra na sessão nova (GestaoCompliance).
    permissoesComRecertificacaoExpirada(pool, sql, lideranca.membroId),
    // F5 — o cargo da Estrutura que vale hoje: uma concessão por mandato
    acessoPeloCargo.lerAcessoDoCargo(pool, lideranca.membroId, hoje)
  ]);
  const { delegacoesAtivas } = delegados;
  const semExpiradas = (c) => ({ ...c, permissoes: c.permissoes.filter((p) => !expiradas.includes(p)) });
  const delegadas = delegados.concessoes.map(semExpiradas);

  const concessaoPropria = {
    origem: "PROPRIA",
    ate: lideranca.ativoAte || null,
    permissoes: permissoesProprias.filter((p) => !expiradas.includes(p)),
    nivel: lideranca.papelNivel,
    escopoCongregacoes: escopo,
    escopoExtensaoNome,
    // v5.2/v5.3 — departamento do cargo (coluna DepartamentoId, ou EscopoTipo='DEPARTAMENTO' do Líder Geral)
    departamentoId: lideranca.escopoTipo === "DEPARTAMENTO" ? lideranca.escopoId : (lideranca.departamentoId || null)
  };
  const concessoes = [concessaoPropria, ...doCargo.concessoes.map(semExpiradas), ...delegadas];
  // #242: o cargo da Geral posto na Estrutura é o de maior alcance: a sessão se apresenta por ele (o acesso continua concessão por concessão)
  const peloCargoDaGeral = doCargo.nivel === "GLOBAL" && lideranca.papelNivel !== "GLOBAL";
  return abrirSessaoDaLideranca(pool, req, { membroId: lideranca.membroId, nome: lideranca.nome, tipo: peloCargoDaGeral ? doCargo.tipo : lideranca.papelNome,
    nivel: peloCargoDaGeral ? "GLOBAL" : lideranca.papelNivel,
    concessoes, pendentes, delegacoesAtivas, fator, sid });
}

// F5 — quem entra SÓ pelo cargo da Estrutura (sem linha de Lideranca): a sessão da liderança com as concessões dos mandatos que valem hoje (`acesso`, de
// acessoPeloCargo.lerAcessoDoCargo) e as delegações recebidas. Duas decisões (diário da Estrutura, 04/12/2026; para ele confirmar):
//  - sem o termo de confidencialidade antigo (v2.7) na entrada: a parte 2 do termo de posse (LGPD), aceita com a senha, é o mesmo compromisso, e sem ela
//    o cargo não dá acesso (nada assinado duas vezes). O cargo da Geral (#242) não tem termo de posse: para ele, o termo de confidencialidade vale na entrada;
//  - a delegação não passa o que pede a chave do aparelho (o Conselho Fiscal, auth.PERMISSOES_COM_CHAVE): esta entrada é só com a senha (falha fechada).
// `pessoa` = { membroId, nome }.
async function concluirLoginPeloCargo(pool, req, pessoa, acesso, { fator, sid = null }) {
  const hoje = hojeBrasilia();
  const [delegados, expiradas, pendentes] = await Promise.all([
    concessoesDelegadas(pool, sql, pessoa.membroId, hoje),
    permissoesComRecertificacaoExpirada(pool, sql, pessoa.membroId),
    acesso.nivel === "GLOBAL" ? termosPendentes(pool, sql, pessoa.membroId, "GLOBAL") : []
  ]);
  const semExpiradas = (c) => ({ ...c, permissoes: c.permissoes.filter((p) => !expiradas.includes(p)) });
  const semChave = (c) => ({ ...c, permissoes: c.permissoes.filter((p) => !auth.PERMISSOES_COM_CHAVE.includes(p)) });
  const delegadas = delegados.concessoes.map(semExpiradas).map(semChave).filter((c) => c.permissoes.length > 0);
  const concessoes = [...acesso.concessoes.map(semExpiradas), ...delegadas];
  return abrirSessaoDaLideranca(pool, req, { membroId: pessoa.membroId, nome: pessoa.nome, tipo: acesso.tipo, nivel: acesso.nivel, concessoes, pendentes,
    delegacoesAtivas: delegados.delegacoesAtivas, fator, sid });
}

/** o nível da pessoa no Financeiro: o da tesouraria; sem ela, o das despesas; ou null */
function nivelNoFinanceiro(sessao) {
  const visao = auth.visaoDaPermissao(sessao, ["financeiro", "financeiro_ver"]) || auth.visaoDaPermissao(sessao, ["despesas", "despesas_ver"]);
  return (visao && visao.nivel) || null;
}

// A sessão da liderança (nova, ou a MESMA linha `sid` reassinada, no aparelho lembrado) e a resposta do login.
async function abrirSessaoDaLideranca(pool, req, { membroId, nome, tipo, nivel, concessoes, pendentes, delegacoesAtivas, fator, sid }) {
  // vB.9 — trilha de sessão: o dispositivo (User-Agent) que logou.
  const dispositivoInfo = (req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || null;
  const claims = {
    membroId,
    nome,
    tipo,
    concessoes,
    termosPendentes: pendentes,
    // fecho da v7.5 — a sessão nasceu da SENHA de acesso administrativo (via "SENHA"); as rotas que dependem de "ser a liderança" exigem isso.
    via: "SENHA",
    fator: fator || { via: "NENHUM", em: Date.now() }
  };
  const token = sid ? auth.reassinarSessao({ ...claims, sid }) : await auth.criarSessao(pool, sql, claims, dispositivoInfo);
  const sessao = auth.getSessao(token);

  return {
    sucesso: true,
    token,
    nome,
    tipo,
    nivel,
    escopo: sessao.escopoCongregacoes,
    // v7.6 — "geral" com a MESMA regra das rotas (escopoRotas.ehGeral). Só decide o que aparece.
    geral: ehGeral(sessao),
    // v8.2 — em QUAIS permissões a pessoa é do nível geral (a tela da escada usa: quem é geral só no financeiro não é geral nas consagrações nem no cadastro)
    permissoesGerais: (sessao.permissoes || []).filter((p) => ehGeral(auth.visaoDaPermissao(sessao, p))),
    // #327: o nível do cargo que dá o Financeiro (o `nivel` acima é o mais alto de todos: o conselheiro tem "GLOBAL" por outro cargo)
    nivelFinanceiro: nivelNoFinanceiro(sessao),
    permissoes: sessao.permissoes,
    termosPendentes: pendentes,
    delegacoesAtivas,
    fator: (fator && fator.via) || "NENHUM"
  };
}

module.exports = { buscarLiderancas, reler, suspensa, concluirLogin, concluirLoginPeloCargo, nivelNoFinanceiro };
