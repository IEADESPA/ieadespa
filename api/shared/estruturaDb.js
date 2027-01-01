// shared/estruturaDb.js — as consultas da Estrutura (FASE 10, módulo 3). As regras puras em shared/estrutura.js; a rota em api/Estrutura.
//
// ESCOPO: quem chama já passou por auth.exigirPermissao(..., "estrutura") e entrega a VISÃO dessa permissão. A congregação fora do escopo responde
// igual à que não existe (null → a rota devolve 404 com a mesma mensagem). A área: a Geral, ou quem alcança TODAS as congregações ativas dela.
// Nada de consulta dentro de laço: a lista da área lê as congregações, os mandatos e as contagens de uma vez cada (api/CLAUDE.md, regra 1).
const auth = require("./auth");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const regras = require("./estrutura");
const { montarPainel } = require("./estruturaPainel");
const { gerarCodigo } = require("./estruturaTermo");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { hojeBrasilia } = require("./dataBrasilia");
const { recusaDaCadeira } = require("./diretoria");
const cargosDaGeral = require("./cargosDaGeral");
const { obterTrava } = require("./financeiroSeguro");
const medidaCautelar = require("./medidaCautelar");
const { porNumero } = require("./ordemCongregacoes");
const { congregacaoAberta, FECHOU } = require("./congregacaoAberta");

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
  cargoMinisterial: x.CargoMinisterial || null, inicio: iso(x.Inicio), fim: iso(x.Fim), encerradoEm: iso(x.EncerradoEm), motivo: x.Motivo || null,
  sexo: x.Sexo || null });

// os mandatos dos lugares (deste ano e do anterior: o vencido em 31/12 diz "vago desde 01/01 · o X saiu"); `ids` vira lista no banco (OPENJSON). Só os
// cargos da lista (Ativo = 1): o acesso sem cargo (F6c, migração 432) é um mandato de um cargo fora dela e aparece só nos acessos dos cargos.
async function lerMandatos(pool, escopoTipo, ids, hoje) {
  if (!ids.length) return [];
  const ano = anoDe(hoje);
  const r = await pool.request()
    .input("tipo", sql.NVarChar(12), escopoTipo)
    .input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .input("anoDe", sql.SmallInt, ano - 1).input("anoAte", sql.SmallInt, ano + 1)   // o do ano que vem, já posto (#255)
    .query(`SELECT em.MandatoId, em.CargoId, em.Posicao, em.EscopoId, em.MembroId, m.Nome, m.CargoMinisterial, em.Inicio, em.Fim, em.EncerradoEm, em.Motivo
      FROM EstruturaMandatos em JOIN MembroReferencia m ON m.MembroId = em.MembroId JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Ativo = 1
      WHERE em.EscopoTipo = @tipo AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND em.Ano BETWEEN @anoDe AND @anoAte`);
  return r.recordset.map(mapearMandato);
}

// o endereço de verdade da página da congregação no site (site/src/pages/congregacao/[slug].astro)
const SITE = "ieadespa.org.br/congregacao/";

// a diretoria das fichas: as linhas, quem preenche o vago e quem tira do cargo (#271)
function marcarADiretoria(visao, cargos, mandatos, hoje, nivel, nomes) {
  const concessoes = auth.concessoesDaVisao(visao);
  const diretoria = regras.marcarQuemPreenche(regras.montarDiretoria(cargos, mandatos, hoje), cargos, concessoes, nivel, nomes);
  return regras.marcarQuemTira(diretoria, cargos, concessoes, nivel, nomes, visao.membroId);
}

// ---------- a ficha da congregação (r32-ficha) ----------
async function fichaCongregacao(pool, visao, congregacaoId, hoje) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return null;
  const c = (await pool.request().input("id", sql.Int, id).query(`
    SELECT c.CongregacaoId, c.Nome, c.Ativa, c.Numero, c.AbertaEm, c.FundacaoAno, c.DadosConferidosEm, c.Endereco, c.Bairro, c.Cidade, c.Estado, c.Cep,
           c.Telefone, c.Slug, c.Horarios, a.AreaId, a.Nome AS AreaNome
    FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @id AND c.ExcluidaEm IS NULL`)).recordset[0];
  if (!c || !auth.estaNoEscopo(visao, c.Nome)) return null;

  // F2: os cultos da ficha vêm da agenda (a mesma fonte do site); sem agenda mandada, o texto antigo (require aqui: estruturaAgendaDb usa este módulo)
  const sede = Number(c.Numero) === 1 || c.Slug === "sede";
  const [cargos, mandatos, pontos, pessoas, agenda] = await Promise.all([
    lerCargos(pool, ESCOPO_CONGREGACAO),
    lerMandatos(pool, ESCOPO_CONGREGACAO, [id], hoje),
    pool.request().input("id", sql.Int, id).query(`
      SELECT e.ExtensaoId, e.Nome, e.Bairro, e.DiaSemana, CONVERT(varchar(5), e.Hora, 108) AS Hora, e.Endereco, r.Nome AS Responsavel, r.CargoMinisterial
      FROM ExtensoesTenda e LEFT JOIN MembroReferencia r ON r.MembroId = e.ResponsavelMembroId
      WHERE e.CongregacaoMaeId = @id AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`),
    pool.request().input("id", sql.Int, id).input("hoje", sql.Date, hoje)
      .query(`SELECT ${CONTAGEM_PESSOAS} FROM MembroReferencia m WHERE m.CongregacaoId = @id AND ${ROL}`),
    // a agenda é parte da ficha, não a ficha: se não puder ser lida, a ficha abre com o texto antigo (e o erro vai para o log)
    require("./estruturaAgendaDb").agendaDasIgrejas(pool, [{ id, nome: c.Nome, ehSede: sede }], hoje)
      .catch((e) => { console.error("[Estrutura] a agenda da ficha não pôde ser lida:", e && e.message); return new Map(); })
  ]);
  const p = pessoas.recordset[0] || {};
  const daAgenda = agenda.get(id) || { texto: null, cultos: [] };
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
      telefone: c.Telefone || null, site: c.Slug ? SITE + c.Slug : null, horariosTexto: daAgenda.texto || c.Horarios || null
    },
    cultos: daAgenda.cultos,
    ano: anoDe(hoje),
    diretoria: marcarADiretoria(visao, cargos, mandatos, hoje, "CONGREGACAO", [c.Nome]),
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
    // o termo pendente de cada mandato (r32: a situação "termo pendente" na lista da área)
    lerMandatos(pool, ESCOPO_CONGREGACAO, ids, hoje).then((ms) => marcarTermosPendentes(pool, ms)),
    pool.request().input("id", sql.Int, areaId).query(`
      SELECT COUNT(*) AS total, COUNT(DISTINCT e.CongregacaoMaeId) AS congregacoes FROM ExtensoesTenda e JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoMaeId
      WHERE c.AreaId = @id AND c.Ativa = 1 AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`),
    pool.request().input("id", sql.Int, areaId).input("hoje", sql.Date, hoje).query(`
      SELECT ${CONTAGEM_PESSOAS} FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE c.AreaId = @id AND c.Ativa = 1 AND ${ROL}`)
  ]);
  const dirigente = cargosCong.find((c) => c.nome === "Dirigente");
  const comTermoPendente = new Set(mandatosCong.filter((m) => m.termoPendente).map((m) => m.mandatoId));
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
        vagos: vagos.map((l) => l.rotulo), conferidoEm: iso(c.DadosConferidosEm),
        termosPendentes: diretoria.linhas.filter((l) => !l.vago && comTermoPendente.has(l.mandatoId)).length }, hoje)
    };
  }).sort(porNumero);
  const pt = pontos.recordset[0] || {};
  const p = pessoas.recordset[0] || {};
  return {
    area: { id: a.AreaId, nome: a.Nome, ativa: !!a.Ativa },
    ano: anoDe(hoje),
    diretoria: marcarADiretoria(visao, cargosArea, mandatosArea, hoje, "AREA", congs.map((c) => c.Nome)),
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
    .sort(porNumero);
  let escopo;
  if (nivel === "geral") escopo = `Secretaria Geral · ${todas.length} congregações`;
  else if (nivel === "area" && areas.length === 1) escopo = `${areas[0].nome} · ${areas[0].congregacoes} congregações`;
  else if (nivel === "area") escopo = `${todas.length} congregações`;
  else escopo = todas.length === 1 ? `Congregação ${todas[0].nome}${todas[0].numero ? ` · nº ${todas[0].numero}` : ""}` : `${todas.length} congregações`;
  return { nivel, escopo, congregacoes: todas, areas };
}

// ---------- o PAINEL DA ESTRUTURA (r32-painel) ----------
// Os lugares do painel pelo nível de quem vê: o local, as congregações do escopo; a área, as áreas que alcança inteiras e as congregações delas (sem
// área inteira no alcance, o painel do local); a Geral, tudo. Três consultas, cada uma de uma vez (api/CLAUDE.md, regra 1): as congregações, a lista
// fixa dos cargos e os mandatos (deste ano, do anterior e do que vem: o vencido diz "vago desde 01/01"; o do ano que vem conta o renovado). As regras e
// os textos em shared/estruturaPainel.js.
async function lerTodosCargos(pool) {
  const r = await pool.request().query(`SELECT CargoId, Nome, Nivel, Posicoes, Ordem, Cobrado FROM EstruturaCargos WHERE Ativo = 1`);
  const cargos = { CONGREGACAO: [], AREA: [], GERAL: [] };
  for (const c of r.recordset) {
    if (cargos[c.Nivel]) cargos[c.Nivel].push({ cargoId: c.CargoId, nome: c.Nome, posicoes: Number(c.Posicoes), ordem: Number(c.Ordem), cobrado: !!c.Cobrado });
  }
  return cargos;
}
async function lerMandatosDoPainel(pool, nivel, congIds, areaIds, ano) {
  const rq = pool.request().input("anoDe", sql.SmallInt, ano - 1).input("anoAte", sql.SmallInt, ano + 1);
  let filtro = "";
  if (nivel !== "geral") {
    if (!congIds.length && !areaIds.length) return [];
    rq.input("congs", sql.NVarChar(sql.MAX), JSON.stringify(congIds)).input("areas", sql.NVarChar(sql.MAX), JSON.stringify(areaIds));
    filtro = `AND ((em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@congs)))
      OR (em.EscopoTipo = N'AREA' AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@areas))))`;
  }
  // m.Sexo (F6e): "a 2ª tesoureira, Sueli Rocha, passa a 1ª", "o cargo da Rute Campos acabou"
  const r = await rq.query(`SELECT em.EscopoTipo, em.MandatoId, em.CargoId, em.Posicao, em.EscopoId, em.MembroId, m.Nome, m.CargoMinisterial, m.Sexo, em.Inicio, em.Fim,
      em.EncerradoEm, em.Motivo
    FROM EstruturaMandatos em JOIN MembroReferencia m ON m.MembroId = em.MembroId JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Ativo = 1
    WHERE em.Ano BETWEEN @anoDe AND @anoAte ${filtro}`);
  return r.recordset.map((x) => ({ escopoTipo: x.EscopoTipo, ...mapearMandato(x), escopoId: x.EscopoId ?? null }));
}
// Os lugares de quem vê, pelo nível (o painel e as listas do termo de posse usam o mesmo recorte): o local, as congregações do escopo; a área, as
// áreas que alcança inteiras e as congregações delas (sem área inteira no alcance, vale o local); a Geral, tudo.
async function lugaresDoNivel(pool, visao) {
  let nivel = regras.nivelDaVisao(visao);
  const r = await pool.request().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome, c.DadosConferidosEm
    FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1`);
  const curta = (c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero),
    areaId: c.AreaId || null, areaNome: c.AreaNome || null, conferidoEm: iso(c.DadosConferidosEm) });
  const porArea = new Map();
  for (const c of r.recordset) if (c.AreaId) { const l = porArea.get(c.AreaId) || { id: c.AreaId, nome: c.AreaNome, congs: [] }; l.congs.push(c); porArea.set(c.AreaId, l); }
  let congs, areas;
  if (nivel === "geral") {
    congs = r.recordset.map(curta);
    areas = [...porArea.values()].map((a) => ({ id: a.id, nome: a.nome })).sort(porNumero);
  } else {
    const alcancadas = nivel === "area" ? [...porArea.values()].filter((a) => areaNoEscopo(visao, a.congs)).sort(porNumero) : [];
    if (alcancadas.length) {
      areas = alcancadas.map((a) => ({ id: a.id, nome: a.nome }));
      congs = alcancadas.flatMap((a) => a.congs.map(curta));
    } else {
      nivel = "local";
      areas = [];
      congs = r.recordset.filter((c) => auth.estaNoEscopo(visao, c.Nome)).map(curta);
    }
  }
  congs.sort(porNumero);
  return { nivel, congs, areas };
}
async function painel(pool, visao, hoje) {
  const { nivel, congs, areas } = await lugaresDoNivel(pool, visao);
  const [cargos, mandatos, paraAssinar, esperam] = await Promise.all([
    lerTodosCargos(pool),
    lerMandatosDoPainel(pool, nivel, congs.map((c) => c.id), areas.map((a) => a.id), anoDe(hoje)).then((ms) => marcarTermosPendentes(pool, ms)),
    nivel === "geral" ? lerParaAssinar(pool, visao.membroId, hoje) : null,
    nivel === "geral" ? cargosDaGeral.idsQueEsperam(pool, hoje) : null
  ]);
  const paraConfirmar = esperam ? mandatos.filter((m) => esperam.has(m.mandatoId)) : [];
  return montarPainel({ nivel, hoje, concessoes: auth.concessoesDaVisao(visao), cargos, mandatos, congregacoes: congs, areas, paraAssinar, paraConfirmar, quemVe: visao.membroId });
}

// ---------- o termo de posse no painel (F4) ----------
// A tabela do termo entra com a migração 402: antes dela (os cenários antigos do e2e), nada pendente. O IF deixa a consulta valer nos dois casos.
const COM_TERMOS = "IF OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL";
// o mandato com o termo ainda sem o aceite da pessoa (r34: o painel cobra o termo até a pessoa aceitar)
async function marcarTermosPendentes(pool, mandatos) {
  if (!mandatos.length) return mandatos;
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(mandatos.map((x) => x.mandatoId)))
    .query(`${COM_TERMOS} SELECT t.MandatoId FROM EstruturaTermos t WHERE t.AceitoEm IS NULL AND t.MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`);
  const pendentes = new Set((r.recordset || []).map((x) => x.MandatoId));
  return mandatos.map((x) => (pendentes.has(x.mandatoId) ? { ...x, termoPendente: true } : x));
}

// Os cargos da Geral que assinam o termo (o Presidente e o Secretário Geral que exercem hoje: a mesma régua da cadeira, shared/cargosDaGeral.js). Mora aqui (e não no estruturaTermoDb, que o reexporta)
// porque o painel também usa, e o estruturaTermoDb já depende deste arquivo.
async function papeisDaGeral(pool, membroId, hoje) {
  if (!membroId) return [];
  const minhas = (await cargosDaGeral.ocupantes(() => pool.request(), { orgao: cargosDaGeral.DIRETORIA, de: hoje })).filter((x) => x.membroId === Number(membroId)).map((x) => x.cadeira);
  return [minhas.includes("PRESIDENTE") ? "PRESIDENTE" : null, minhas.includes("SECRETARIO_1") ? "SECRETARIO" : null].filter(Boolean);
}

// O Presidente e o Secretário Geral: quantos termos do ano e do que vem, já aceitos pela pessoa, esperam a assinatura de quem vê, e de que áreas (a mesma conta do
// "prontos para eu assinar" da página deles, shared/estruturaTermoDb.js loteDoAssinante). Quem não é um dos dois: null.
const COLUNA_DO_PAPEL = { PRESIDENTE: "t.PresidenteEm", SECRETARIO: "t.SecretarioEm" };
async function lerParaAssinar(pool, membroId, hoje) {
  const [papel] = await papeisDaGeral(pool, membroId, hoje);
  if (!papel) return null;
  const r = await pool.request().input("ano", sql.SmallInt, anoDe(hoje)).input("anoAte", sql.SmallInt, anoDe(hoje) + 1).input("hoje", sql.Date, hoje).query(`${COM_TERMOS}
    SELECT a.Nome AS AreaNome, COUNT(*) AS N
    FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
    LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
    LEFT JOIN Areas a ON a.AreaId = CASE WHEN em.EscopoTipo = N'AREA' THEN em.EscopoId ELSE c.AreaId END
    WHERE t.Ano BETWEEN @ano AND @anoAte AND em.EncerradoEm IS NULL AND em.Fim >= @hoje AND t.AceitoEm IS NOT NULL AND ${COLUNA_DO_PAPEL[papel]} IS NULL
    GROUP BY a.Nome`);
  const linhas = (r.recordset || []).map((x) => ({ nome: x.AreaNome || "Sem área", n: Number(x.N) || 0 }))
    .sort(porNumero);
  return { total: linhas.reduce((s, x) => s + x.n, 0), areas: linhas.map((x) => x.nome) };
}

// ---------- PÔR NO CARGO (r32-posse: "Preencher o cargo" / "Pôr o dirigente") ----------
// O cargo já vem escrito (o "Preencher ›" do vago), a pessoa é procurada no cadastro, "Começa em" e "Termina em". Só cargo VAGO: a r35 reprovou o
// afastamento, e o cargo só acaba por causa (a disciplina, a candidatura, a saída do rol). Vale no cadastro (resposta 1 de 24/11); o termo de posse vem
// junto (F4: o termo do mandato nasce pendente, com quem deu a posse já assinado). Quem pode: regras.concessoesQuePoem. O lugar fora do alcance responde
// igual ao que não existe (404).
const SO_COM_AS_PERMISSOES = "Os cargos da Geral dão o acesso da Geral: só põe quem tem, na Geral, a Estrutura e as Permissões.";
const NIVEL_DO_LUGAR = { CONGREGACAO: "CONGREGACAO", AREA: "AREA", GLOBAL: "GERAL" };
function recusaPorCargo(cargo) {
  // a regra da r36 (o portão da Estrutura, I-1, decisão dele de 15/12/2026): quem tem a Estrutura naquele nível; e a Geral, em qualquer lugar (#216)
  if (cargo.Nivel === "CONGREGACAO") return cargo.Nome === regras.CARGO_DIRIGENTE ? "Quem põe o dirigente é quem tem a Estrutura na área da congregação ou na Geral."
    : "A diretoria da congregação, quem põe é quem tem a Estrutura nela ou na Geral; sem dirigente, também quem a tem na área.";
  if (cargo.Nivel === "AREA") return cargo.Nome === regras.CARGO_PASTOR_DE_AREA ? "Quem põe o pastor de área é quem tem a Estrutura na Geral."
    : "A diretoria da área, quem põe é quem tem a Estrutura na área inteira ou na Geral.";
  return SO_COM_AS_PERMISSOES;
}
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });

// A MEDIDA CAUTELAR (o R-1 da reconferência de 16/12/2026; a regra em docs/gestao/MUDANCAS.md): quem tem medida cautelar com o acesso ao sistema
// suspenso só volta a um cargo pela Geral (a medida não tem "levantar": a Geral decide quando repor). Os outros recebem a recusa sem o motivo (a medida
// é só da Geral). O acesso sem cargo e a virada já são só da Geral (api/Estrutura/index.js); aqui ficam o "Dar a posse" e o "O 2º passa a 1º".
// Quando é a Geral que põe, a medida deixa de valer na mesma transação do cargo (`reporSeForDaGeral`, #224): a regra mora em shared/medidaCautelar.js.
const SO_A_GERAL_POE = "Só a Geral pode pôr esta pessoa em cargo.";
async function recusaDaMedida(pool, visao, membroId) {
  if (regras.nivelDaVisao(visao) === "geral") return null;
  return await medidaCautelar.temMedidaQueVale(pool, membroId) ? recusa(403, SO_A_GERAL_POE) : null;
}
async function reporSeForDaGeral(transacao, visao, membroId) {
  if (regras.nivelDaVisao(visao) === "geral") await medidaCautelar.marcarReposicao(transacao, membroId, visao.membroId);
}

// a congregação tem dirigente hoje? (o mandato de dirigente aberto, que já começou e ainda não venceu; o acesso sem cargo não conta)
async function temDirigenteHoje(pool, congregacaoId) {
  const r = await pool.request().input("id", sql.Int, congregacaoId).input("hoje", sql.Date, hojeBrasilia()).input("dir", sql.NVarChar(60), regras.CARGO_DIRIGENTE)
    .query(`SELECT TOP 1 1 AS Tem FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'CONGREGACAO' AND ec.Nome = @dir AND ec.Ativo = 1
      WHERE em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = @id AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje`);
  return r.recordset.length > 0;
}

// O cargo, o lugar (no alcance) e as concessões que põem: tudo o que a busca de "Quem" e o "Dar a posse" conferem antes.
async function prepararPosse(pool, visao, { cargoId, posicao, lugarTipo, lugarId }) {
  const cargo = (await pool.request().input("id", sql.Int, cargoId)
    .query(`SELECT CargoId, Nome, Nivel, Posicoes FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1`)).recordset[0];
  if (!cargo || NIVEL_DO_LUGAR[lugarTipo] !== cargo.Nivel) return recusa(400, "O cargo não é deste lugar.");
  if (posicao !== undefined && posicao > Number(cargo.Posicoes)) return recusa(400, "Este cargo não tem 2º.");
  let lugar = { tipo: lugarTipo, id: null, nome: "a Geral", congregacoes: [] };
  if (lugarTipo === "CONGREGACAO") {
    const c = (await pool.request().input("id", sql.Int, lugarId).query(`SELECT CongregacaoId, Nome FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1`)).recordset[0];
    if (!c || !auth.estaNoEscopo(visao, c.Nome)) return recusa(404, "Congregação não encontrada.");
    lugar = { tipo: lugarTipo, id: c.CongregacaoId, nome: c.Nome, congregacoes: [{ id: c.CongregacaoId, nome: c.Nome }] };
  } else if (lugarTipo === "AREA") {
    const a = (await pool.request().input("id", sql.Int, lugarId).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @id AND Ativa = 1`)).recordset[0];
    const congs = a ? await lerCongregacoesDaArea(pool, a.AreaId) : [];
    if (!a || !areaNoEscopo(visao, congs)) return recusa(404, "Área não encontrada.");
    lugar = { tipo: lugarTipo, id: a.AreaId, nome: a.Nome, congregacoes: congs.map((c) => ({ id: c.CongregacaoId, nome: c.Nome })) };
  }
  // a diretoria da congregação sem dirigente hoje: o pastor de área também põe (a pergunta 14, decisão dele de 09/12/2026)
  const semDirigente = lugarTipo === "CONGREGACAO" && cargo.Nome !== regras.CARGO_DIRIGENTE && !(await temDirigenteHoje(pool, lugar.id));
  const alvo = { nivelDoCargo: cargo.Nivel, cargo: cargo.Nome, congregacoesDoLugar: lugar.congregacoes.map((c) => c.nome), semDirigente };
  const quePoem = regras.concessoesQuePoem(auth.concessoesDaVisao(visao), alvo);
  if (!quePoem.length) return recusa(403, recusaPorCargo(cargo));
  return { cargo: { cargoId: cargo.CargoId, nome: cargo.Nome, nivel: cargo.Nivel, posicoes: Number(cargo.Posicoes) }, lugar, quePoem };
}

// Quem pode tomar posse: membro do rol, em comunhão; a diretoria da congregação, da própria congregação; os outros cargos, de qualquer congregação no
// alcance das concessões que põem ("para conferir": o pastor de área escolhe o dirigente entre os membros da área dele; a Geral, de qualquer uma).
const soDaCongregacao = (prep) => prep.cargo.nivel === "CONGREGACAO" && prep.cargo.nome !== regras.CARGO_DIRIGENTE;
function alcanceDaBusca(prep) {
  if (soDaCongregacao(prep)) return { ids: [prep.lugar.id] };
  if (prep.quePoem.some((c) => c.escopoCongregacoes === "TODAS")) return { todas: true };
  return { nomes: [...new Set(prep.quePoem.flatMap((c) => (Array.isArray(c.escopoCongregacoes) ? c.escopoCongregacoes : [])))] };
}
const CANDIDATO = "m.MembroId, m.Nome, m.CargoMinisterial, m.SituacaoMembro, m.Status, m.Sexo, m.DataAdmissao, m.CongregacaoId, c.Nome AS CongregacaoNome";
function filtroDoAlcance(rq, alcance) {
  if (alcance.todas) return "1 = 1";
  if (alcance.ids) { rq.input("alcIds", sql.NVarChar(sql.MAX), JSON.stringify(alcance.ids)); return "m.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@alcIds))"; }
  rq.input("alcNomes", sql.NVarChar(sql.MAX), JSON.stringify(alcance.nomes || []));
  return "c.Nome IN (SELECT value FROM OPENJSON(@alcNomes))";
}
// o texto da busca vira LIKE com os curingas do usuário escapados (o "%" e o "_" digitados valem como letra)
const ESCAPE_LIKE = /[\\%_[]/g;
// e o espaço entre as palavras aceita qualquer coisa no meio: "maria silva" acha "Maria da Silva" (#325)
const paraLike = (t) => `%${t.replace(ESCAPE_LIKE, (x) => "\\" + x).replace(/\s+/g, "%")}%`;
// a ordem de quem se põe no cargo (#335): quem começa com o que foi digitado; depois quem tem uma palavra que começa assim; depois o resto; no empate, o nome,
// sem ligar para acento nem maiúscula. É no banco, porque o TOP corta a lista. "p" é o parâmetro do LIKE ("%texto%"): sem o primeiro "%", é o começo.
const NOME_COMPARAVEL = "m.Nome COLLATE Latin1_General_CI_AI";
const ordemDaBusca = (p) => `CASE WHEN ${NOME_COMPARAVEL} LIKE STUFF(${p}, 1, 1, N'') ESCAPE '\\' THEN 0
      WHEN ${NOME_COMPARAVEL} LIKE N'% ' + STUFF(${p}, 1, 1, N'') ESCAPE '\\' THEN 1 ELSE 2 END, ${NOME_COMPARAVEL}`;

// GET estrutura/candidatos: a busca de "Quem" (pelo nome ou pela matrícula), no máximo 15, só quem pode tomar posse daquele cargo. Quem ainda não tem
// os 90 dias de membro vem com a data em que poderá (r35-perfis, a recusa: o cadeado e "pode a partir de"). Na diretoria da congregação, quando ninguém
// dela tem aquele nome, `deFora` diz onde é membro quem tem (no máximo 3), só das pessoas que quem procura já vê (regras.congregacoesQueVe).
// Quem veio da planilha e ainda está no arrolamento vem com `completar`: a ficha se completa ali mesmo, antes de pôr no cargo (#325).
async function candidatos(pool, visao, pedido, hoje) {
  const prep = await prepararPosse(pool, visao, pedido);
  if (prep.erro) return prep;
  const lista = await buscarCandidatos(pool, alcanceDaBusca(prep), pedido.busca, hoje, { comArrolamento: true });
  if (lista.length || !soDaCongregacao(prep)) return { lista };
  const outros = await buscarCandidatos(pool, regras.congregacoesQueVe(auth.concessoesDaVisao(visao)), pedido.busca, hoje, { comArrolamento: true });
  if (!outros.length) return { lista };
  return { lista, deFora: outros.slice(0, 3).map((p) => regras.recusaDeOutraCongregacao(p.nome, p.congregacao, prep.lugar.nome)) };
}
// a busca no cadastro, no alcance dado ({ todas } | { ids } | { nomes }); também a do acesso sem cargo (shared/estruturaSemCargoDb.js, a Geral: todas), que
// fica só com quem está em comunhão: lá não se completa ficha
async function buscarCandidatos(pool, alcanceDaPessoa, texto, hoje, { comArrolamento = false } = {}) {
  const busca = String(texto || "").trim().slice(0, 60);
  if (busca.length < 2) return [];
  const rq = pool.request();
  const alcance = filtroDoAlcance(rq, alcanceDaPessoa);
  const porMatricula = /^\d{1,9}$/.test(busca);
  rq.input("busca", sql.NVarChar(200), paraLike(busca));
  if (porMatricula) rq.input("mat", sql.Int, Number(busca));
  const r = await rq.query(`SELECT TOP 15 ${CANDIDATO} FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    WHERE ${ROL} AND m.SituacaoMembro ${comArrolamento ? "IN (N'EM_COMUNHAO', N'ARROLAMENTO')" : "= N'EM_COMUNHAO'"} AND (${alcance})
      AND (${porMatricula ? "m.MembroId = @mat OR " : ""}m.Nome COLLATE Latin1_General_CI_AI LIKE @busca ESCAPE '\\')
    ORDER BY ${ordemDaBusca("@busca")}`);
  return r.recordset.map((m) => {
    const tempo = regras.tempoDeMembro(iso(m.DataAdmissao), hoje);
    const completar = m.SituacaoMembro === "ARROLAMENTO";   // a data da planilha ainda se confere: os 90 dias aparecem no quadro, sem trancar a escolha
    return { membroId: m.MembroId, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), matricula: m.MembroId, funcao: regras.funcaoDoCandidato(m.CargoMinisterial),
      congregacao: m.CongregacaoNome, membroDesde: iso(m.DataAdmissao), diasDeMembro: tempo.dias, podeAPartirDe: tempo.podeAPartirDe,
      aindaNaoPode: completar ? null : regras.recusaDoTempo(m.Nome, m.Sexo, iso(m.DataAdmissao), tempo), ...(completar ? { completar } : {}) };
  });
}

// POST estrutura/mandatos: "Dar a posse" / "Pôr o dirigente". 201 com o mandato; 409 se o cargo já foi preenchido (ou a pessoa já está noutro cargo
// do mesmo lugar). O mandato que venceu antes (a data marcada) é fechado com o motivo VENCIDO (migração 401).
// O termo de posse do mandato (F4, r34-posse), dentro da transação de quem põe no cargo: nasce pendente, com o código de conferência sorteado; a
// assinatura de quem deu a posse é o próprio PostoPor do mandato. Só os cargos com modelo da parte 1 (a diretoria da congregação e a da área).
// O código repetido (chance desprezível) é sorteado de novo, sem erro de chave dentro da transação.
async function criarTermoNaTransacao(t, mandatoId) {
  for (let i = 0; i < 5; i++) {
    const r = (await new sql.Request(t).input("m", sql.Int, mandatoId).input("c", sql.Char(11), gerarCodigo()).query(`
      INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo)
      OUTPUT INSERTED.TermoId
      SELECT em.MandatoId, em.Ano, @c FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE em.MandatoId = @m AND ec.TermoModelo IS NOT NULL AND NOT EXISTS (SELECT 1 FROM EstruturaTermos x WHERE x.Codigo = @c);
      SELECT ec.TermoModelo FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId WHERE em.MandatoId = @m`)).recordsets;
    if (r[0] && r[0][0]) return r[0][0].TermoId;
    if (!(r[1] && r[1][0] && r[1][0].TermoModelo)) return null;          // o cargo não tem termo (os da Geral, nesta fatia)
  }
  throw new Error("termo de posse: não deu para sortear um código livre");
}

// Os termos de muitos mandatos de uma vez (a virada da Geral, shared/estruturaViradaDb.js): a mesma regra do criarTermoNaTransacao, numa consulta só (sem
// consulta dentro de laço). Os códigos são sorteados sem repetir dentro do lote; o que bater num código já guardado (chance desprezível) é sorteado de novo.
// Devolve o Map mandatoId -> termoId (só os cargos com modelo da parte 1).
async function criarTermosNaTransacao(t, mandatoIds) {
  const feitos = new Map();
  let faltam = [...mandatoIds];
  for (let i = 0; i < 5 && faltam.length; i++) {
    const usados = new Set();
    const lista = faltam.map((m) => { let c; do { c = gerarCodigo(); } while (usados.has(c)); usados.add(c); return { m, c }; });
    const r = (await new sql.Request(t).input("lista", sql.NVarChar(sql.MAX), JSON.stringify(lista)).query(`
      INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo)
      OUTPUT INSERTED.TermoId, INSERTED.MandatoId
      SELECT em.MandatoId, em.Ano, j.c FROM OPENJSON(@lista) WITH (m INT N'$.m', c CHAR(11) N'$.c') j
      JOIN EstruturaMandatos em ON em.MandatoId = j.m JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE ec.TermoModelo IS NOT NULL AND NOT EXISTS (SELECT 1 FROM EstruturaTermos x WHERE x.Codigo = j.c);
      SELECT em.MandatoId FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE ec.TermoModelo IS NOT NULL AND em.MandatoId IN (SELECT m FROM OPENJSON(@lista) WITH (m INT N'$.m'))`)).recordsets;
    for (const x of r[0] || []) feitos.set(x.MandatoId, x.TermoId);
    const comModelo = new Set((r[1] || []).map((x) => x.MandatoId));
    faltam = faltam.filter((m) => comModelo.has(m) && !feitos.has(m));
  }
  if (faltam.length) throw new Error("termo de posse: não deu para sortear um código livre");
  return feitos;
}

// A posse não mexe na senha da pessoa (a senha nunca cai por causa de cargo: decisão final do Presidente de 08/12/2026, que substitui a de 04/12). O acesso
// do cargo da congregação e da área chega quando ela aceita o termo de posse (shared/acessoPeloCargo.js; o aceite reassina a MESMA sessão).
// O cargo, o lugar e quem pode pôr (prepararPosse) e a pessoa, no alcance da busca de "Quem": a conferência do "Dar a posse" e de "como fica o acesso" de quem
// já tem cargo (F6d, shared/estruturaVariosCargos.js). Fora do alcance é o mesmo que não existir (a rota não serve de sonda do cadastro).
async function pessoaParaPosse(pool, visao, alvo, membroId) {
  const prep = await prepararPosse(pool, visao, alvo);
  if (prep.erro) return prep;
  const rqM = pool.request().input("m", sql.Int, membroId);
  const alcance = filtroDoAlcance(rqM, alcanceDaBusca(prep));
  const pessoa = (await rqM.query(`SELECT ${CANDIDATO}, CASE WHEN ${alcance} THEN 1 ELSE 0 END AS NoAlcance
    FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @m`)).recordset[0];
  const doRol = !!pessoa && !["DESLIGADO", "FALECIDO"].includes(pessoa.Status);
  if (doRol && !pessoa.NoAlcance && soDaCongregacao(prep) && ["EM_COMUNHAO", "ARROLAMENTO"].includes(pessoa.SituacaoMembro)) {
    const ve = regras.congregacoesQueVe(auth.concessoesDaVisao(visao));
    if (ve.todas || ve.nomes.includes(pessoa.CongregacaoNome)) {
      return recusa(409, regras.recusaDeOutraCongregacao(regras.nomeComTitulo(pessoa.Nome, pessoa.CargoMinisterial), pessoa.CongregacaoNome, prep.lugar.nome));
    }
  }
  if (!doRol || !pessoa.NoAlcance) return recusa(404, "Pessoa não encontrada.");
  return { prep, pessoa };
}

// OS CARGOS DA GERAL (#242): cada um é também uma cadeira da Diretoria ou do Conselho Fiscal. A trava faz uma posse da Geral por vez: a conferência olha os
// outros cargos (o acúmulo, o parente), e duas posses juntas em cargos diferentes passariam as duas sem se ver.
async function recusaDoCargoDaGeral(t, cargo, pessoa, pedido) {
  if (pessoa.Status !== "ATIVO") return "Só quem está ativo no rol pode tomar posse de um cargo da Geral.";   // o acesso só se lê de quem está ativo: não fica a cadeira sem ele
  const pedir = () => new sql.Request(t);
  if (!(await obterTrava(pedir, cargosDaGeral.TRAVA))) return "Outra pessoa está pondo um cargo da Geral agora. Tente de novo em um instante.";
  // sem o papel do cargo, a pessoa ficaria com a cadeira e sem o acesso, calado
  const { papel } = cargosDaGeral.doCargo(cargo.nome) || {};
  if (papel && !(await cargosDaGeral.lerPapeis({ request: pedir })).has(papel)) return `O papel "${papel}" não está em Permissões › Papéis, e sem ele o cargo ficaria sem o acesso. Avise quem cuida do sistema.`;
  return recusaDaCadeira(pedir, { cargo: cargo.nome, membroId: pessoa.MembroId, nome: regras.nomeComTitulo(pessoa.Nome, pessoa.CargoMinisterial), de: pedido.inicio, ate: pedido.fim });
}

// o cargo leva o acesso: só quem está em comunhão e é membro há 90 dias ou mais (r35-perfis, a recusa)
function recusaDaPessoa(pessoa, hoje) {
  if (pessoa.SituacaoMembro === "ARROLAMENTO") return "Falta completar a ficha desta pessoa: a situação, como e quando entrou.";
  if (pessoa.SituacaoMembro !== "EM_COMUNHAO") return "Só quem está em comunhão pode tomar posse de um cargo.";
  const admissao = iso(pessoa.DataAdmissao);
  return regras.recusaDoTempo(pessoa.Nome, pessoa.Sexo, admissao, regras.tempoDeMembro(admissao, hoje));
}

async function porNoCargo(pool, visao, pedido, hoje) {
  const achou = await pessoaParaPosse(pool, visao, pedido, pedido.membroId);
  if (achou.erro) return achou;
  const { prep, pessoa } = achou;
  if (regras.poeASiMesmo(visao, pessoa.MembroId)) return recusa(403, regras.NINGUEM_SE_POE);
  const daMedida = await recusaDaMedida(pool, visao, pessoa.MembroId);
  if (daMedida) return daMedida;
  const daPessoa = recusaDaPessoa(pessoa, hoje);
  if (daPessoa) return recusa(409, daPessoa);

  const escopoTipo = prep.lugar.tipo;
  const escopoId = prep.lugar.id;
  const ano = Number(pedido.inicio.slice(0, 4));
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  const desfazer = async () => { fechou = true; await desfazerTransacao(t); };
  try {
    const rq = () => new sql.Request(t).input("cargo", sql.Int, prep.cargo.cargoId).input("pos", sql.TinyInt, pedido.posicao)
      .input("tipo", sql.NVarChar(12), escopoTipo).input("lugar", sql.Int, escopoId).input("ano", sql.SmallInt, ano)
      .input("ini", sql.Date, pedido.inicio).input("fim", sql.Date, pedido.fim).input("m", sql.Int, pessoa.MembroId);
    // #370: a congregação travada e aberta, antes de tudo: quem a fecha no mesmo instante espera e encerra este cargo também
    if (escopoTipo === "CONGREGACAO" && !(await congregacaoAberta(() => new sql.Request(t), escopoId, { travar: true }))) { await desfazer(); return recusa(409, FECHOU); }
    // o cargo que é só da congregação: a ficha travada e conferida de novo, para a transferência no mesmo instante não passar sem se ver
    if (soDaCongregacao(prep)) {
      const ficha = (await rq().query(`SELECT CongregacaoId FROM MembroReferencia WITH (UPDLOCK, ROWLOCK) WHERE MembroId = @m`)).recordset[0];
      if (!ficha || Number(ficha.CongregacaoId) !== Number(escopoId)) { await desfazer(); return recusa(409, "A congregação desta pessoa mudou agora há pouco. Escolha a pessoa de novo."); }
    }
    const naoPode = prep.cargo.nivel === "GERAL" ? await recusaDoCargoDaGeral(t, prep.cargo, pessoa, pedido) : null;
    if (naoPode) { await desfazer(); return recusa(409, naoPode); }
    // a trava do cargo naquele lugar e ano (dois "Dar a posse" ao mesmo tempo: o segundo espera e vê o primeiro)
    const abertos = (await rq().query(`SELECT MandatoId, Fim FROM EstruturaMandatos WITH (UPDLOCK, HOLDLOCK)
      WHERE CargoId = @cargo AND Posicao = @pos AND EscopoTipo = @tipo AND (EscopoId = @lugar OR (EscopoId IS NULL AND @lugar IS NULL))
        AND Ano = @ano AND EncerradoEm IS NULL`)).recordset;
    if (abertos.some((x) => iso(x.Fim) >= pedido.inicio)) { await desfazer(); return recusa(409, "Este cargo já foi preenchido. Veja a diretoria de agora."); }
    // a mesma pessoa em dois cargos do mesmo lugar ao mesmo tempo ("para conferir": em lugares e níveis diferentes pode, r35). O acesso sem cargo (um
    // cargo fora da lista) não conta: a Geral o tira quando quiser (F6c)
    const outro = (await rq().query(`SELECT TOP 1 em.Posicao, ec.Nome, ec.Posicoes FROM EstruturaMandatos em WITH (UPDLOCK, HOLDLOCK)
      JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Ativo = 1
      WHERE em.MembroId = @m AND em.EscopoTipo = @tipo AND (em.EscopoId = @lugar OR (em.EscopoId IS NULL AND @lugar IS NULL)) AND em.EncerradoEm IS NULL
        AND em.Inicio <= @fim AND em.Fim >= @ini`)).recordset[0];
    if (outro) {
      await desfazer();
      const cargoDele = regras.rotuloDoCargo({ nome: outro.Nome, posicoes: Number(outro.Posicoes) }, Number(outro.Posicao)).toLowerCase();
      return recusa(409, `${regras.nomeComTitulo(pessoa.Nome, pessoa.CargoMinisterial)} já é ${cargoDele} aqui, no mesmo período.`);
    }
    // fecha como vencido só o mandato cujo fim já passou: o que ainda corre até a véspera do novo (o fim marcado, a troca do pastor com data) segue
    // valendo até lá; fechado agora, a pessoa sairia da diretoria e perderia o acesso antes da hora (F10, r36-area)
    const vencidos = abertos.filter((x) => iso(x.Fim) < hoje);
    for (const v of vencidos) {
      await new sql.Request(t).input("id", sql.Int, v.MandatoId).input("por", sql.Int, visao.membroId || null)
        .query(`UPDATE EstruturaMandatos SET EncerradoEm = DATEADD(DAY, 1, Fim), Motivo = N'VENCIDO', EncerradoPor = @por WHERE MandatoId = @id AND EncerradoEm IS NULL`);
    }
    const novo = (await rq().input("por", sql.Int, visao.membroId || null).query(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor)
      OUTPUT INSERTED.MandatoId VALUES (@cargo, @pos, @tipo, @lugar, @m, @ini, @fim, @por)`)).recordset[0];
    await reporSeForDaGeral(t, visao, pessoa.MembroId);
    const termoId = await criarTermoNaTransacao(t, novo.MandatoId);
    if (prep.cargo.nivel === "GERAL") await cargosDaGeral.gravarConfirmacao(() => new sql.Request(t), novo.MandatoId, visao.membroId);   // quem põe já confirma
    // o cargo da Geral dá o acesso na hora (sem termo de posse para aceitar): as sessões abertas caem, e a pessoa entra de novo. O que
    // começa depois não derruba ninguém: no dia, a próxima entrada (ou o aparelho lembrado) já traz o acesso
    if (prep.cargo.nivel === "GERAL" && pedido.inicio <= hoje) await auth.revogarSessoesDoMembro({ request: () => new sql.Request(t) }, sql, pessoa.MembroId);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: novo.MandatoId, acao: "INSERT", usuarioId: visao.membroId || null,
      dadosDepois: { cargoId: prep.cargo.cargoId, posicao: pedido.posicao, escopoTipo, escopoId, membroId: pessoa.MembroId, inicio: pedido.inicio, fim: pedido.fim,
        vencidosFechados: vencidos.map((v) => v.MandatoId), termoId } });
    await t.commit();
    fechou = true;
    return { status: 201, body: { sucesso: true, mandatoId: novo.MandatoId, termoId, rotulo: regras.rotuloDoCargo(prep.cargo, pedido.posicao), lugar: prep.lugar.nome,
      nome: regras.nomeComTitulo(pessoa.Nome, pessoa.CargoMinisterial), inicio: pedido.inicio, fim: pedido.fim } };
  } catch (e) {
    if (!fechou) await desfazer();
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, "Este cargo já foi preenchido. Veja a diretoria de agora.");
    throw e;
  }
}

module.exports = { fichaCongregacao, fichaArea, inicio, painel, lugaresDoNivel, areaNoEscopo, papeisDaGeral, candidatos, buscarCandidatos, ordemDaBusca, pessoaParaPosse, porNoCargo, recusaDaMedida, reporSeForDaGeral,
  criarTermoNaTransacao, criarTermosNaTransacao, prepararPosse, lerTodosCargos, lerMandatosDoPainel, marcarTermosPendentes, recusa, recusaDaPessoa, recusaDoCargoDaGeral, SO_COM_AS_PERMISSOES,
  lerCargos, lerMandatos, lerCongregacoesDaArea };
