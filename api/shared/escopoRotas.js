// shared/escopoRotas.js — regras de ESCOPO usadas pelas rotas, num lugar só.
//
// A regra de negócio (decisão do responsável pelo projeto, 02/10/2026): quem tem login de liderança só vê e só altera o que está dentro do seu escopo territorial —
// dirigente da congregação A: a congregação A; pastor da área B: as congregações da área B; e assim sobe (região, quadrante, distrito); o nível GERAL vê tudo.
// A sessão já traz a lista de congregações que a pessoa alcança, com a hierarquia resolvida no login (shared/escopo.js): `escopoCongregacoes` = "TODAS" ou um array de nomes.
//
// Três tipos de dado, três regras:
//  - PESSOA (ficha, disciplina, LGPD, marcos...): vale a congregação da pessoa → carregarPessoa/pessoaAlcancavel/noEscopoDaPessoa/filtrarPorEscopo.
//  - CONGREGAÇÃO (caixa, obra, veículo, turma...): vale a congregação do registro → congregacaoNoEscopo/auth.estaNoEscopo.
//  - INSTITUCIONAL (a igreja como um todo: parâmetros, investimentos, plano estratégico, órgãos centrais...): só o nível GERAL → exigirGeral/ehGeral.
//
// "Geral" = papel de nível GLOBAL E escopo TODAS. Nenhum dos dois sozinho basta: o nível vem do PAPEL e o escopo vem da LIDERANÇA, que são cadastrados em separado — um papel
// Global concedido com escopo de uma congregação, ou um papel local concedido com escopo "global" por esquecimento, passaria numa checagem de um só lado. O Líder Geral de
// Departamento tem escopo TODAS mas nível DEPARTAMENTO (não é geral); quem age por delegação mantém o nível do próprio papel (não é geral).
//
// Fora do escopo a resposta é a MESMA de "não existe": a rota não serve de sonda para descobrir quem tem cadastro.
const auth = require("./auth");
const { sql } = require("./db");

const MSG_GERAL = "Esta função é da administração geral da igreja.";
const FORA_DO_ESCOPO = { sucesso: false, mensagem: "Fora do seu escopo de atuação." };

// O nível geral: papel GLOBAL com escopo de todas as congregações — numa MESMA concessão (v7.6). A visão de várias concessões une nível e escopo, e um cargo
// Global de escopo limitado somado a um Líder Geral de Departamento (escopo TODAS) passaria se a conferência olhasse só os campos de topo.
const concessaoGeral = (c) => !!c && c.nivel === "GLOBAL" && c.escopoCongregacoes === "TODAS";
function ehGeral(usuario) {
  if (!usuario) return false;
  return auth.concessoesDaVisao(usuario).some(concessaoGeral);
}

/** o nível da pessoa no Financeiro: o da tesouraria; sem ela, o das despesas; ou null */
function nivelNoFinanceiro(sessao) {
  const visao = auth.visaoDaPermissao(sessao, ["financeiro", "financeiro_ver"]) || auth.visaoDaPermissao(sessao, ["despesas", "despesas_ver"]);
  return (visao && visao.nivel) || null;
}

// Porta de rota institucional. `permissao`: texto, lista (qualquer uma) ou null/undefined (só login). Devolve a visão da sessão SÓ com as concessões do nível
// geral que têm a permissão (ou null, e já deixa context.res preenchido).
function exigirGeral(req, context, permissao) {
  let usuario;
  if (permissao === undefined || permissao === null) usuario = auth.exigirLogin(req, context);
  else if (Array.isArray(permissao)) usuario = auth.exigirAlgumaPermissao(req, context, permissao);
  else usuario = auth.exigirPermissao(req, context, permissao);
  if (!usuario) return null;
  const geral = ehGeral(usuario) ? auth.restringirVisao(usuario, concessaoGeral) : null;
  if (!geral) {
    context.res = { status: 403, body: { sucesso: false, mensagem: MSG_GERAL } };
    return null;
  }
  return geral;
}

// Quem AGE pela congregação (#265: lançar, mandar o repasse, ligar o Pix), com a permissão `chave`: a visão só com os cargos da CONGREGAÇÃO, e o alcance
// só deles. O cargo da área acompanha e não alarga o da congregação (a pessoa pode ter os dois). null = só acompanha; a Geral age por qualquer uma.
const daCongregacao = (c) => !!c && c.nivel === "CONGREGACAO";
function visaoPelaCongregacao(usuario, chave) {
  if (!usuario) return null;
  if (ehGeral(usuario) || auth.concessoesDaVisao(usuario).every(daCongregacao)) return usuario;
  return auth.restringirVisao(auth.visaoParaAgir(usuario, chave), daCongregacao);
}
// Nesta congregação, já conferida no alcance de `usuario`, a pessoa age ou só acompanha? `agir`: o que a visaoPelaCongregacao devolveu.
async function ageNaCongregacao(pool, usuario, agir, congregacaoId) {
  return agir === usuario || (!!agir && (await congregacaoNoEscopo(pool, agir, congregacaoId)));
}

// A pessoa (congregação e extensão) está dentro do escopo de quem pergunta? Congregação ausente só é alcançada por quem tem escopo TODAS (auth.estaNoEscopo).
// Escopo por Extensão da Tenda é mais estreito que a Congregação-Mãe: a pessoa precisa ser da mesma Extensão. v7.6 — concessão por concessão: a extensão de uma
// delegação não estreita a congregação inteira do cargo próprio, nem o contrário.
function noEscopoDaPessoa(usuario, congregacaoNome, extensaoNome) {
  const cobre = (c) => auth.estaNoEscopo(c, congregacaoNome) && (!c.escopoExtensaoNome || extensaoNome === c.escopoExtensaoNome);
  const concessoes = usuario && Array.isArray(usuario._daVisao) && usuario._daVisao.length > 1 ? usuario._daVisao : null;
  if (concessoes) return concessoes.some(cobre);
  return !!usuario && cobre(usuario);
}

// Carrega a pessoa com a congregação e a extensão. A matrícula só vale na forma canônica (auth.idDeRota). null = não existe (ou id malformado).
async function carregarPessoa(pool, matricula) {
  const id = auth.idDeRota(matricula);
  if (!id) return null;
  const r = (await pool.request().input("id", sql.Int, id).query(`
    SELECT m.MembroId, m.Nome, m.Status, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome
    FROM MembroReferencia m
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    WHERE m.MembroId = @id`)).recordset[0];
  return r ? { membroId: r.MembroId, nome: r.Nome, status: r.Status, congregacaoNome: r.CongregacaoNome || null, extensaoNome: r.ExtensaoNome || null } : null;
}

// A pessoa, se existir E estiver no escopo; senão null — o chamador devolve a resposta de "não existe" (igual para os dois casos).
async function pessoaAlcancavel(pool, usuario, matricula) {
  const p = await carregarPessoa(pool, matricula);
  return p && noEscopoDaPessoa(usuario, p.congregacaoNome, p.extensaoNome) ? p : null;
}

// Filtra uma lista de linhas pelo escopo da pessoa de cada linha. `congregacaoDe`/`extensaoDe` dizem de onde tirar os nomes em cada linha.
function filtrarPorEscopo(usuario, linhas, congregacaoDe, extensaoDe) {
  return (linhas || []).filter((l) => noEscopoDaPessoa(usuario, congregacaoDe(l), extensaoDe ? extensaoDe(l) : null));
}

// v10.1c — o escopo de PESSOA como filtro NO BANCO (a lista de pessoas não lê mais o campo inteiro para depois esconder quem está fora): uma regra por concessão
// da visão — as congregações dela, por id, e a extensão quando a concessão é de extensão —, o mesmo que noEscopoDaPessoa decide linha a linha (e que continua
// valendo depois, como segunda conferência). Devolve null quando alguma concessão vê tudo (sem filtro), "" quando a visão não alcança ninguém, ou a condição
// SQL (os parâmetros entram no `pedido`). `colCongregacaoId`/`colExtensaoNome`: as colunas da consulta de quem chama. `prefixo` (raio-x 3, 17/11/2026): o começo do
// nome dos parâmetros, para usar a regra duas vezes no mesmo pedido (os vínculos de família: as duas pontas do vínculo).
async function condicaoSqlEscopoPessoa(pool, usuario, pedido, colCongregacaoId, colExtensaoNome, prefixo = "escopo") {
  const concessoes = auth.concessoesDaVisao(usuario).filter(Boolean);
  const precisaNomes = concessoes.some((c) => Array.isArray(c.escopoCongregacoes) && c.escopoCongregacoes.length > 0);
  const congregacoes = precisaNomes ? (await pool.request().query(`SELECT CongregacaoId, Nome FROM Congregacoes`)).recordset : [];
  const partes = [];
  let tudo = false;
  concessoes.forEach((c, i) => {
    const todas = c.escopoCongregacoes === "TODAS";
    const ids = todas ? null
      : congregacoes.filter((l) => Array.isArray(c.escopoCongregacoes) && c.escopoCongregacoes.includes(l.Nome)).map((l) => Number(l.CongregacaoId));
    if (ids && ids.length === 0) return;   // esta concessão não alcança congregação nenhuma
    const cond = [];
    if (ids) {
      pedido.input(`${prefixo}Ids${i}`, sql.NVarChar(sql.MAX), JSON.stringify(ids));
      cond.push(`${colCongregacaoId} IN (SELECT CAST(value AS INT) FROM OPENJSON(@${prefixo}Ids${i}))`);
    }
    if (c.escopoExtensaoNome) {
      pedido.input(`${prefixo}Ext${i}`, sql.NVarChar(200), c.escopoExtensaoNome);
      cond.push(`${colExtensaoNome} = @${prefixo}Ext${i}`);
    }
    if (cond.length === 0) tudo = true;
    else partes.push(`(${cond.join(" AND ")})`);
  });
  if (tudo) return null;
  return partes.length ? `(${partes.join(" OR ")})` : "";
}

// Congregação (por id) dentro do escopo? Congregação inexistente → false (mesma resposta de "fora do escopo").
async function congregacaoNoEscopo(pool, usuario, congregacaoId) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return false;
  const r = (await pool.request().input("id", sql.Int, id).query(`SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id`)).recordset[0];
  return !!r && auth.estaNoEscopo(usuario, r.Nome);
}

// FASE 10 (raio-x de velocidade, 17/11/2026) — o escopo da VISÃO da permissão (usuario.escopoCongregacoes, exatamente a regra de auth.estaNoEscopo) virado condição
// do banco sobre uma coluna de CongregacaoId, para as rotas que liam a tabela inteira e filtravam na memória (lançamentos e saídas da tesouraria).
// Os nomes viram ids aqui, com a mesma comparação do JavaScript (includes, maiúsculas e acentos iguais); o banco filtra pela coluna indexada.
// Devolve null = sem filtro (TODAS); "" = nada no escopo (a resposta é vazia, sem ler a tabela); senão, a condição com o parâmetro já posto no pedido.
async function condicaoSqlEscopoCongregacao(pool, usuario, pedido, colCongregacaoId, nomeParametro = "escopoCongIds") {
  const escopo = usuario && usuario.escopoCongregacoes;
  if (escopo === "TODAS") return null;
  if (!Array.isArray(escopo) || escopo.length === 0) return "";
  const congregacoes = (await pool.request().query(`SELECT CongregacaoId, Nome FROM Congregacoes`)).recordset;
  const ids = congregacoes.filter((c) => c.Nome && escopo.includes(c.Nome)).map((c) => Number(c.CongregacaoId));
  if (ids.length === 0) return "";
  pedido.input(nomeParametro, sql.NVarChar(sql.MAX), JSON.stringify(ids));
  return `${colCongregacaoId} IN (SELECT CAST(value AS INT) FROM OPENJSON(@${nomeParametro}))`;
}

module.exports = { ehGeral, nivelNoFinanceiro, exigirGeral, visaoPelaCongregacao, ageNaCongregacao, noEscopoDaPessoa, carregarPessoa, pessoaAlcancavel, filtrarPorEscopo, congregacaoNoEscopo, condicaoSqlEscopoPessoa, condicaoSqlEscopoCongregacao, FORA_DO_ESCOPO, MSG_GERAL };
