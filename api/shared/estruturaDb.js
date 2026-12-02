// shared/estruturaDb.js — as consultas da Estrutura (FASE 10, módulo 3). As regras puras em shared/estrutura.js; a rota em api/Estrutura.
//
// ESCOPO: quem chama já passou por auth.exigirPermissao(..., "estrutura") e entrega a VISÃO dessa permissão. A congregação fora do escopo responde
// igual à que não existe (null → a rota devolve 404 com a mesma mensagem). A área: a Geral, ou quem alcança TODAS as congregações ativas dela.
// Nada de consulta dentro de laço: a lista da área lê as congregações, os mandatos e as contagens de uma vez cada (api/CLAUDE.md, regra 1).
const auth = require("./auth");
const { sql } = require("./db");
const regras = require("./estrutura");

const ESCOPO_AREA = "AREA";
const ESCOPO_CONGREGACAO = "CONGREGACAO";

// as pessoas do rol (o mesmo recorte do painel de Membros: fora quem saiu e quem faleceu)
const ROL = "ISNULL(m.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')";
const IDADE = "(DATEDIFF(YEAR, m.DataNascimento, @hoje) - CASE WHEN DATEADD(YEAR, DATEDIFF(YEAR, m.DataNascimento, @hoje), m.DataNascimento) > @hoje THEN 1 ELSE 0 END)";
const CONTAGEM_PESSOAS = `
  SUM(CASE WHEN m.SituacaoMembro IN (N'EM_COMUNHAO', N'SEM_COMUNHAO', N'ARROLAMENTO') THEN 1 ELSE 0 END) AS membros,
  SUM(CASE WHEN m.SituacaoMembro = N'EM_COMUNHAO' THEN 1 ELSE 0 END) AS emComunhao,
  SUM(CASE WHEN m.SituacaoMembro = N'CONGREGADO' THEN 1 ELSE 0 END) AS congregados,
  SUM(CASE WHEN m.DataNascimento IS NOT NULL AND ${IDADE} < 12 THEN 1 ELSE 0 END) AS criancas`;

const num = (v) => Number(v) || 0;
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const anoDe = (hoje) => Number(String(hoje).slice(0, 4));

async function lerCargos(pool, nivel) {
  const r = await pool.request().input("nivel", sql.NVarChar(12), nivel)
    .query(`SELECT CargoId, Nome, Posicoes, Ordem, Cobrado FROM EstruturaCargos WHERE Nivel = @nivel AND Ativo = 1`);
  return r.recordset.map((c) => ({ cargoId: c.CargoId, nome: c.Nome, posicoes: Number(c.Posicoes), ordem: Number(c.Ordem), cobrado: !!c.Cobrado }));
}

const mapearMandato = (x) => ({ mandatoId: x.MandatoId, cargoId: x.CargoId, posicao: Number(x.Posicao), escopoId: x.EscopoId, membroId: x.MembroId, nome: x.Nome,
  cargoMinisterial: x.CargoMinisterial || null, inicio: iso(x.Inicio), fim: iso(x.Fim), encerradoEm: iso(x.EncerradoEm), motivo: x.Motivo || null });

// os mandatos dos lugares (deste ano e do anterior: o vencido em 31/12 diz "vago desde 01/01 · o X saiu"); `ids` vira lista no banco (OPENJSON)
async function lerMandatos(pool, escopoTipo, ids, hoje) {
  if (!ids.length) return [];
  const ano = anoDe(hoje);
  const r = await pool.request()
    .input("tipo", sql.NVarChar(12), escopoTipo)
    .input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .input("anoDe", sql.SmallInt, ano - 1).input("anoAte", sql.SmallInt, ano)
    .query(`SELECT em.MandatoId, em.CargoId, em.Posicao, em.EscopoId, em.MembroId, m.Nome, m.CargoMinisterial, em.Inicio, em.Fim, em.EncerradoEm, em.Motivo
      FROM EstruturaMandatos em JOIN MembroReferencia m ON m.MembroId = em.MembroId
      WHERE em.EscopoTipo = @tipo AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND em.Ano BETWEEN @anoDe AND @anoAte`);
  return r.recordset.map(mapearMandato);
}

// o endereço de verdade da página da congregação no site (site/src/pages/congregacao/[slug].astro)
const SITE = "ieadespa.org.br/congregacao/";

// ---------- a ficha da congregação (r32-ficha) ----------
async function fichaCongregacao(pool, visao, congregacaoId, hoje) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return null;
  const c = (await pool.request().input("id", sql.Int, id).query(`
    SELECT c.CongregacaoId, c.Nome, c.Ativa, c.Numero, c.AbertaEm, c.FundacaoAno, c.DadosConferidosEm, c.Endereco, c.Bairro, c.Cidade, c.Estado, c.Cep,
           c.Telefone, c.Slug, c.Horarios, a.AreaId, a.Nome AS AreaNome
    FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @id`)).recordset[0];
  if (!c || !auth.estaNoEscopo(visao, c.Nome)) return null;

  const [cargos, mandatos, pontos, pessoas] = await Promise.all([
    lerCargos(pool, ESCOPO_CONGREGACAO),
    lerMandatos(pool, ESCOPO_CONGREGACAO, [id], hoje),
    pool.request().input("id", sql.Int, id).query(`
      SELECT e.ExtensaoId, e.Nome, e.Bairro, e.DiaSemana, CONVERT(varchar(5), e.Hora, 108) AS Hora, e.Endereco, r.Nome AS Responsavel, r.CargoMinisterial
      FROM ExtensoesTenda e LEFT JOIN MembroReferencia r ON r.MembroId = e.ResponsavelMembroId
      WHERE e.CongregacaoMaeId = @id AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`),
    pool.request().input("id", sql.Int, id).input("hoje", sql.Date, hoje)
      .query(`SELECT ${CONTAGEM_PESSOAS} FROM MembroReferencia m WHERE m.CongregacaoId = @id AND ${ROL}`)
  ]);
  const p = pessoas.recordset[0] || {};
  const listaPontos = pontos.recordset
    .map((e) => ({ id: e.ExtensaoId, nome: e.Nome, bairro: e.Bairro || null, diaSemana: e.DiaSemana === null || e.DiaSemana === undefined ? null : Number(e.DiaSemana),
      hora: e.Hora || null, endereco: e.Endereco || null, responsavel: e.Responsavel ? regras.nomeComTitulo(e.Responsavel, e.CargoMinisterial) : null }))
    .sort((x, y) => (x.diaSemana ?? 9) - (y.diaSemana ?? 9) || String(x.hora || "").localeCompare(String(y.hora || "")) || String(x.nome).localeCompare(String(y.nome), "pt-BR"));
  return {
    congregacao: {
      id: c.CongregacaoId, nome: c.Nome, ativa: !!c.Ativa, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero),
      area: c.AreaId ? { id: c.AreaId, nome: c.AreaNome } : null,
      abertaEm: iso(c.AbertaEm), fundacaoAno: c.FundacaoAno ? Number(c.FundacaoAno) : null, conferidoEm: iso(c.DadosConferidosEm),
      endereco: c.Endereco || null, bairro: c.Bairro || null, cidade: c.Cidade || null, estado: c.Estado || null, cep: c.Cep || null,
      telefone: c.Telefone || null, site: c.Slug ? SITE + c.Slug : null, horariosTexto: c.Horarios || null
    },
    ano: anoDe(hoje),
    diretoria: regras.montarDiretoria(cargos, mandatos, hoje),
    pontos: listaPontos,
    pessoas: { membros: num(p.membros), emComunhao: num(p.emComunhao), congregados: num(p.congregados), criancas: num(p.criancas) }
  };
}

// ---------- a ficha da área (r32-ficha, perfil área) ----------
async function lerCongregacoesDaArea(pool, areaId) {
  const r = await pool.request().input("id", sql.Int, areaId)
    .query(`SELECT CongregacaoId, Nome, Numero, DadosConferidosEm FROM Congregacoes WHERE AreaId = @id AND Ativa = 1`);
  return r.recordset;
}
// a área está no alcance: a Geral, ou quem alcança todas as congregações ativas dela (a área sem congregação, só a Geral)
function areaNoEscopo(visao, congregacoes) {
  if (regras.nivelDaVisao(visao) === "geral") return true;
  return congregacoes.length > 0 && congregacoes.every((c) => auth.estaNoEscopo(visao, c.Nome));
}
const porNumero = (a, b) => (a.numero ?? 99999) - (b.numero ?? 99999) || String(a.nome).localeCompare(String(b.nome), "pt-BR");

async function fichaArea(pool, visao, areaIdRota, hoje) {
  const areaId = auth.idDeRota(areaIdRota);
  if (!areaId) return null;
  const a = (await pool.request().input("id", sql.Int, areaId).query(`SELECT AreaId, Nome, Ativa FROM Areas WHERE AreaId = @id`)).recordset[0];
  if (!a) return null;
  const congs = await lerCongregacoesDaArea(pool, areaId);
  if (!areaNoEscopo(visao, congs)) return null;
  const ids = congs.map((c) => c.CongregacaoId);

  const [cargosArea, mandatosArea, cargosCong, mandatosCong, pontos, pessoas] = await Promise.all([
    lerCargos(pool, ESCOPO_AREA),
    lerMandatos(pool, ESCOPO_AREA, [areaId], hoje),
    lerCargos(pool, ESCOPO_CONGREGACAO),
    lerMandatos(pool, ESCOPO_CONGREGACAO, ids, hoje),
    pool.request().input("id", sql.Int, areaId).query(`
      SELECT COUNT(*) AS total, COUNT(DISTINCT e.CongregacaoMaeId) AS congregacoes FROM ExtensoesTenda e JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoMaeId
      WHERE c.AreaId = @id AND c.Ativa = 1 AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`),
    pool.request().input("id", sql.Int, areaId).input("hoje", sql.Date, hoje).query(`
      SELECT ${CONTAGEM_PESSOAS} FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE c.AreaId = @id AND c.Ativa = 1 AND ${ROL}`)
  ]);
  const dirigente = cargosCong.find((c) => c.nome === "Dirigente");
  const lista = congs.map((c) => {
    const diretoria = regras.montarDiretoria(cargosCong, mandatosCong.filter((m) => m.escopoId === c.CongregacaoId), hoje);
    const linhaDirigente = dirigente ? diretoria.linhas.find((l) => l.cargoId === dirigente.cargoId) : null;
    const vagos = diretoria.linhas.filter((l) => l.vago && l.cobrado);
    const semDirigente = !!(linhaDirigente && linhaDirigente.vago);
    return {
      id: c.CongregacaoId, nome: c.Nome, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero),
      dirigente: linhaDirigente && !linhaDirigente.vago ? linhaDirigente.nome : null,
      vagos: vagos.length,
      situacao: regras.situacaoDaCongregacao({ semDirigente, semDirigenteDesde: semDirigente ? linhaDirigente.vagoDesde : null,
        vagos: vagos.map((l) => l.rotulo), conferidoEm: iso(c.DadosConferidosEm) }, hoje)
    };
  }).sort(porNumero);
  const pt = pontos.recordset[0] || {};
  const p = pessoas.recordset[0] || {};
  return {
    area: { id: a.AreaId, nome: a.Nome, ativa: !!a.Ativa },
    ano: anoDe(hoje),
    diretoria: regras.montarDiretoria(cargosArea, mandatosArea, hoje),
    congregacoes: lista,
    pontos: { total: num(pt.total), congregacoes: num(pt.congregacoes) },
    pessoas: { membros: num(p.membros), congregados: num(p.congregados) }
  };
}

// ---------- o início do módulo: o nível, o texto de "quem está vendo" e onde a pessoa cai ----------
async function inicio(pool, visao, hoje) {
  void hoje;
  const nivel = regras.nivelDaVisao(visao);
  const r = await pool.request().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome
    FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1`);
  const todas = r.recordset.filter((c) => auth.estaNoEscopo(visao, c.Nome))
    .map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero), areaId: c.AreaId || null, areaNome: c.AreaNome || null }))
    .sort(porNumero);
  // as áreas que a pessoa alcança inteiras (a Geral: todas as que têm congregação)
  const porArea = new Map();
  for (const c of r.recordset) if (c.AreaId) { const l = porArea.get(c.AreaId) || { id: c.AreaId, nome: c.AreaNome, congs: [] }; l.congs.push(c); porArea.set(c.AreaId, l); }
  const areas = [...porArea.values()].filter((a) => areaNoEscopo(visao, a.congs)).map((a) => ({ id: a.id, nome: a.nome, congregacoes: a.congs.length }))
    .sort((x, y) => String(x.nome).localeCompare(String(y.nome), "pt-BR", { numeric: true }));
  let escopo;
  if (nivel === "geral") escopo = `Secretaria Geral · ${todas.length} congregações`;
  else if (nivel === "area" && areas.length === 1) escopo = `${areas[0].nome} · ${areas[0].congregacoes} congregações`;
  else if (nivel === "area") escopo = `${todas.length} congregações`;
  else escopo = todas.length === 1 ? `Congregação ${todas[0].nome}${todas[0].numero ? ` · nº ${todas[0].numero}` : ""}` : `${todas.length} congregações`;
  return { nivel, escopo, congregacoes: todas, areas };
}

module.exports = { fichaCongregacao, fichaArea, inicio, areaNoEscopo };
