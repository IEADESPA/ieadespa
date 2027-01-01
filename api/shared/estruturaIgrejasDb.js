// shared/estruturaIgrejasDb.js — as consultas das áreas, dos números e das congregações que nascem (FASE 10, módulo 3, F10; desenho aprovado:
// r35-igrejas, 27/11/2026). As regras puras em shared/estruturaIgrejas.js; a rota em api/EstruturaIgrejas.
//
// QUEM PODE (as regras dele, 23 e 24/11/2026): as áreas e os números e a congregação nova, só a Geral (a rota passa por exigirGeral); o ponto de culto,
// a congregação (e quem a alcança: a área e a Geral); o aviso da congregação nova, quem alcança a área inteira. A congregação ou a área de fora do
// alcance e a que não existe recebem a MESMA resposta (404).
// A congregação nova reusa o caminho da v9.2 (shared/expansaoDb.js, a emancipação): a JAI, o ponto de culto que vira congregação leva os membros dele e o
// dízimo deles, o encarregado e o acesso da extensão acabam. E as sessões abertas caem (menos a de quem cadastrou): o escopo vai no bilhete por NOME de
// congregação, e o pastor da área tem de ver a nova.
// Nada de consulta dentro de laço (api/CLAUDE.md, regra 1). Toda gravação numa transação curta, com a trilha. O endereço da casa do ponto de culto NÃO
// vai para a trilha (é a casa de um membro: dado pessoal).
const auth = require("./auth");
const { sql } = require("./db");
const regras = require("./estrutura");
const R = require("./estruturaIgrejas");
const P = require("./estruturaPontos");
const { areaNoEscopo } = require("./estruturaDb");
const { naTransacao, recusa, NAO_ACHOU } = require("./estruturaMapaDb");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { membroEmComunhao } = require("./estatuto");
const { membrosSobDisciplina } = require("./disciplina");
const { criarDaCongregacao } = require("./finCentrosDb");
const { quemDeixaOCargoPorPonto, encerrarCargosDeQuemMudou } = require("./transferenciasDb");
const { porNumero } = require("./ordemCongregacoes");

const CIDADE = "Parauapebas", UF = "PA";
const ROL = "ISNULL(m.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')";
const num = (v) => (v === null || v === undefined ? null : Number(v));
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const violouUnicidade = (e) => !!e && (e.number === 2601 || e.number === 2627);
// o nome sem o número do catálogo antigo ("11 - Nova Jerusalém") e sem maiúscula, acento e espaço sobrando: "Nova Jerusalém" e "nova jerusalem" são o mesmo
const nomeComparavel = (n) => String(n || "").replace(/^\s*\d+\s*-\s*/, "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const JA_EXISTE = "Já existe uma congregação com esse nome (maiúsculas, acentos e o número do catálogo não diferenciam). Escolha outro nome.";

// os cargos que valem hoje, de uma vez: o pastor de cada área e o dirigente de cada congregação
async function cargosDeHoje(pool, nivel, cargo, hoje) {
  const r = await pool.request().input("nivel", sql.NVarChar(12), nivel).input("cargo", sql.NVarChar(80), cargo).input("hoje", sql.Date, hoje).query(`
    SELECT em.EscopoId, m.MembroId, m.Nome, m.CargoMinisterial, em.Inicio
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = @nivel AND ec.Nome = @cargo
    JOIN MembroReferencia m ON m.MembroId = em.MembroId
    WHERE em.EscopoTipo = @nivel AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje`);
  const mapa = new Map();
  for (const x of r.recordset) if (!mapa.has(x.EscopoId)) mapa.set(x.EscopoId, { membroId: x.MembroId, nome: regras.nomeComTitulo(x.Nome, x.CargoMinisterial), desde: iso(x.Inicio) });
  return mapa;
}

// Quem GUARDA o número: a aberta e a fechada (decisão dele de 30/12/2026: a fechada continua com o número dela, e ninguém mais o usa). A que fechou antes desta
// regra e já fez as outras descerem (RenumeradaEm) não guarda: outra já está com o número dela
const GUARDA_NUMERO = `(c.Ativa = 1 OR (c.ExcluidaEm IS NULL AND NOT EXISTS (SELECT 1 FROM EstruturaMudancas mu
      WHERE mu.CongregacaoId = c.CongregacaoId AND mu.Tipo = N'FECHAR' AND mu.RenumeradaEm IS NOT NULL)))`;
// os números em uso, da coluna ou do nome; `travar`: a fila da numeração (duas congregações novas esperam uma pela outra); `menos`: sem o da que reabre
async function numerosOcupados(rq, { travar = false, menos = 0 } = {}) {
  const r = await rq().input("menos", sql.Int, menos)
    .query(`SELECT c.Nome, c.Numero FROM Congregacoes c ${travar ? "WITH (UPDLOCK, HOLDLOCK) " : ""}WHERE c.CongregacaoId <> @menos AND ${GUARDA_NUMERO}`);
  return r.recordset.map((c) => R.numeroDaCongregacao({ numero: c.Numero, nome: c.Nome }));
}

// ---------- as áreas e os números (r35AreasGeral; só a Geral) ----------
async function areasDaGeral(pool, hoje) {
  const [areas, congs, pastores, dirigentes, acima, fechadas, ocupados] = await Promise.all([
    pool.request().query(`SELECT AreaId, Nome, Numero FROM Areas WHERE Ativa = 1`),
    pool.request().query(`SELECT CongregacaoId, Nome, Numero, AreaId, AbertaEm FROM Congregacoes WHERE Ativa = 1`),
    cargosDeHoje(pool, "AREA", "Pastor de área", hoje),
    cargosDeHoje(pool, "CONGREGACAO", "Dirigente", hoje),
    // os níveis do Regimento acima da área (região, quadrante, distrito): ligados ou não (só este cartão da Geral fala deles)
    pool.request().query(`SELECT (SELECT COUNT(*) FROM Regioes WHERE Ativa = 1) + (SELECT COUNT(*) FROM Quadrantes WHERE Ativo = 1)
      + (SELECT COUNT(*) FROM Distritos WHERE Ativo = 1) AS Ligados`),
    // as fechadas, também a inativa de antes da tela de fechar (sem FechadaEm): guardam o número
    pool.request().query(`SELECT CongregacaoId, Nome, Numero, FechadaEm FROM Congregacoes WHERE Ativa = 0 AND ExcluidaEm IS NULL`),
    numerosOcupados(() => pool.request())
  ]);
  const todas = congs.recordset.map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: num(c.Numero), areaId: c.AreaId || null,
    abertaEm: iso(c.AbertaEm), dirigente: (dirigentes.get(c.CongregacaoId) || {}).nome || null })).sort(porNumero);
  const lista = areas.recordset.map((a) => {
    const daArea = todas.filter((c) => c.areaId === a.AreaId).map(({ areaId, ...c }) => { void areaId; return c; });
    const pastor = pastores.get(a.AreaId) || null;
    return { id: a.AreaId, nome: a.Nome, numero: num(a.Numero), pastor: pastor ? pastor.nome : null, congregacoes: daArea };
  }).sort(porNumero);
  return {
    hoje,
    numeros: { areas: lista.length, congregacoes: todas.length, proximo: R.proximoNumero(ocupados), proximaArea: R.proximoNumero(lista.map((a) => a.numero)) },
    areas: lista,
    semArea: todas.filter((c) => !c.areaId).map(({ areaId, ...c }) => { void areaId; return c; }),
    niveisAcima: { ligados: Number((acima.recordset[0] || {}).Ligados) || 0 },
    fechadas: fechadas.recordset.map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: R.numeroDaCongregacao({ numero: c.Numero, nome: c.Nome }), fechadaEm: iso(c.FechadaEm) })).sort(porNumero)
  };
}

// ---------- a congregação nova (r35Nova; só a Geral) ----------
// o que o formulário precisa: as áreas (pelo número), o próximo número e os pontos de culto que podem virar congregação. Os bairros vêm da lista do mapa
// (GET /api/estrutura-mapa/escolher), sem repetir aqui.
async function formNova(pool, hoje) {
  const [lugares, ocupados] = await Promise.all([areasEPontos(pool, hoje), numerosOcupados(() => pool.request())]);
  return { hoje, proximoNumero: R.proximoNumero(ocupados), ...lugares };
}
// as áreas abertas e os pontos de culto que podem virar congregação: o formulário da nova e o da que reabre (#277)
async function areasEPontos(pool, hoje) {
  const [areas, naMae, pontos] = await Promise.all([
    pool.request().query(`SELECT AreaId, Nome, Numero FROM Areas WHERE Ativa = 1`),
    quemDeixaOCargoPorPonto(() => pool.request(), hoje),
    pool.request().query(`SELECT e.ExtensaoId, e.Nome, e.Bairro, e.BairroId, c.CongregacaoId, c.Nome AS MaeNome, c.AreaId AS MaeAreaId
      FROM ExtensoesTenda e JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoMaeId
      WHERE e.Ativa = 1 AND e.EmancipadaEm IS NULL AND c.Ativa = 1`)
  ]);
  return {
    areas: areas.recordset.map((a) => ({ id: a.AreaId, nome: a.Nome, numero: num(a.Numero) })).sort(porNumero),
    pontos: pontos.recordset.map((e) => ({ id: e.ExtensaoId, nome: e.Nome, bairro: e.Bairro || null, bairroId: e.BairroId || null,
      congregacao: { id: e.CongregacaoId, nome: e.MaeNome }, areaId: e.MaeAreaId || null, ...(naMae.get(e.ExtensaoId) || { deixam: [], dirigentes: [] }) }))
      .sort((a, b) => String(a.bairro || a.nome).localeCompare(String(b.bairro || b.nome), "pt-BR"))
  };
}

const SEM_PONTO = Object.freeze({ membrosDoPonto: 0, deixaram: [] });
const PONTO_SAIU = "Esse ponto de culto não está mais na lista. Abra o formulário de novo.";
const pontoQueVira = async (rq, pontoId) => (await rq().input("p", sql.Int, pontoId).query(`
  SELECT e.ExtensaoId, e.Nome, e.Bairro, e.Cidade, e.UF, e.Lat, e.Lng, e.CongregacaoMaeId, c.Nome AS MaeNome
  FROM ExtensoesTenda e WITH (UPDLOCK, ROWLOCK) JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoMaeId
  WHERE e.ExtensaoId = @p AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`)).recordset[0] || null;

// o ponto de culto que virou congregação (o caminho da emancipação da v9.2): sai da lista da mãe; os membros ligados a ele passam (quem saiu do rol fica
// onde estava), o dízimo deles também; o encarregado e o acesso com o escopo dele acabam; e o cargo que eles tinham na mãe também (#284). Devolve quantos
// passaram e quem deixou o cargo.
async function pontoVirou(t, rq, ponto, congregacaoId, { hoje, por }) {
  const mov = await rq().input("ext", sql.Int, ponto.ExtensaoId).input("nova", sql.Int, congregacaoId)
    .query(`UPDATE MembroReferencia SET CongregacaoId = @nova, ExtensaoId = NULL OUTPUT INSERTED.MembroId
            WHERE ExtensaoId = @ext AND ISNULL(Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')`);
  const { deixaram } = await encerrarCargosDeQuemMudou(t, rq, { membros: mov.recordset.map((l) => l.MembroId), origemId: ponto.CongregacaoMaeId, hoje, por,
    porque: "O ponto de culto virou congregação." });
  await rq().input("ext", sql.Int, ponto.ExtensaoId).input("nova", sql.Int, congregacaoId).input("mae", sql.Int, ponto.CongregacaoMaeId)
    .input("hoje", sql.Date, hoje).input("por", sql.Int, por)
    .query(`UPDATE d SET CongregacaoId = @nova FROM Dizimistas d JOIN MembroReferencia m ON m.MembroId = d.MembroId
            WHERE m.CongregacaoId = @nova AND d.CongregacaoId = @mae AND d.Ativo = 1;
            UPDATE ExtensoesTenda SET Ativa = 0, EmancipadaEm = @hoje, CongregacaoEmancipadaId = @nova WHERE ExtensaoId = @ext;
            UPDATE ExtensaoEncarregados SET Ate = CASE WHEN @hoje < Desde THEN Desde ELSE @hoje END,
                   MotivoSaida = N'O ponto de culto virou congregação', EncerradoPor = @por WHERE ExtensaoId = @ext AND Ate IS NULL;
            UPDATE Lideranca SET AtivoAte = DATEADD(DAY, -1, @hoje) WHERE EscopoTipo = 'EXTENSAO' AND EscopoId = @ext AND (AtivoAte IS NULL OR AtivoAte >= @hoje);`);
  return { membrosDoPonto: mov.recordset.length, deixaram };
}

// a JAI da congregação (Regimento Art. 105): a nova ganha a dela; a que reabre, se não tiver
const garantirJai = (rq, congregacaoId, nome) => rq().input("ref", sql.Int, congregacaoId)
  .input("jai", sql.NVarChar(200), `Junta de Articulação Institucional — ${nome}`)
  .query(`IF NOT EXISTS (SELECT 1 FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @ref AND Sigla = N'JAI')
            INSERT INTO OrgaosLocais (Sigla, Nome, Nivel, ReferenciaId, Ativo) VALUES (N'JAI', @jai, 1, @ref, 1)`);

async function criarCongregacao(pool, visao, corpo, hoje) {
  const v = R.validarNova(corpo, hoje);
  if (!v.ok) return recusa(400, v.mensagem);
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const d = v.dados;
  try {
    return await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      // o número: o maior + 1, com a fila (duas "Congregação nova" ao mesmo tempo esperam uma pela outra; se ainda assim baterem, o índice único decide). A fila
      // vem antes de qualquer outra trava, como no reabrir (estruturaReabrirDb.js): sem isso, as duas podiam se travar uma à outra
      const numero = R.proximoNumero(await numerosOcupados(rq, { travar: true }));
      const area = (await rq().input("a", sql.Int, d.areaId).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @a AND Ativa = 1`)).recordset[0];
      if (!area) return recusa(400, "Escolha uma área da lista.");
      const bairro = d.bairroId ? (await rq().input("b", sql.Int, d.bairroId)
        .query(`SELECT BairroId, Nome, Cidade, UF, Lat, Lng FROM Bairros WHERE BairroId = @b AND Ativo = 1`)).recordset[0] : null;
      if (d.bairroId && !bairro) return recusa(400, "Escolha o bairro da lista.");
      const ponto = d.pontoId ? await pontoQueVira(rq, d.pontoId) : null;
      if (d.pontoId && !ponto) return recusa(409, PONTO_SAIU);

      const existentes = (await rq().query(`SELECT Nome, Slug FROM Congregacoes`)).recordset;
      if (existentes.some((c) => nomeComparavel(c.Nome) === nomeComparavel(d.nome))) return recusa(409, JA_EXISTE);
      const slug = R.slugDe(d.nome, new Set(existentes.map((c) => c.Slug).filter(Boolean).map((s) => String(s).toLowerCase())));

      // o lugar no mapa e no site: o do ponto de culto que virou congregação; sem ele, o meio do bairro
      const lat = ponto && ponto.Lat !== null ? ponto.Lat : bairro && bairro.Lat !== null ? bairro.Lat : null;
      const lng = ponto && ponto.Lng !== null ? ponto.Lng : bairro && bairro.Lng !== null ? bairro.Lng : null;
      const ins = await rq().input("nome", sql.NVarChar(150), d.nome).input("area", sql.Int, area.AreaId).input("num", sql.Int, numero)
        .input("aberta", sql.Date, d.abertaEm).input("ano", sql.SmallInt, Number(d.abertaEm.slice(0, 4)))
        .input("cep", sql.NVarChar(10), d.cep).input("end", sql.NVarChar(300), d.numeroCasa ? `nº ${d.numeroCasa}` : null)
        .input("bai", sql.NVarChar(150), bairro ? bairro.Nome : ponto ? ponto.Bairro : null)
        .input("cid", sql.NVarChar(150), bairro ? bairro.Cidade : ponto && ponto.Cidade ? ponto.Cidade : CIDADE)
        .input("uf", sql.NVarChar(2), bairro ? bairro.UF : ponto && ponto.UF ? ponto.UF : UF)
        .input("lat", sql.Decimal(9, 6), lat).input("lng", sql.Decimal(9, 6), lng).input("slug", sql.NVarChar(150), slug)
        .query(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, AbertaEm, FundacaoAno, Cep, Endereco, Bairro, Cidade, Estado, Lat, Lng, Slug)
                OUTPUT INSERTED.CongregacaoId VALUES (@nome, 1, @area, @num, @aberta, @ano, @cep, @end, @bai, @cid, @uf, @lat, @lng, @slug)`);
      const id = ins.recordset[0].CongregacaoId;
      await criarDaCongregacao(rq, id);
      await garantirJai(rq, id, d.nome);
      // a área e o número desde a abertura
      await rq().input("ref", sql.Int, id).input("area", sql.Int, area.AreaId).input("num", sql.Int, numero).input("desde", sql.Date, d.abertaEm)
        .query(`INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@ref, @area, @desde);
                INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde) VALUES (@ref, @num, @desde);`);

      const { membrosDoPonto, deixaram } = ponto ? await pontoVirou(t, rq, ponto, id, { hoje, por: visao.membroId || null }) : SEM_PONTO;
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "CONGREGACAO_CRIADA", usuarioId: visao.membroId || null,
        dadosDepois: { nome: d.nome, numero, areaId: area.AreaId, abertaEm: d.abertaEm, bairroId: d.bairroId, slug, via: conferida.via,
          ...(ponto ? { pontoId: ponto.ExtensaoId, mae: ponto.CongregacaoMaeId, membrosDoPonto, cargosEncerrados: deixaram.length } : {}) } });
      // o bilhete de cada sessão guarda os nomes das congregações do escopo: todas caem, menos a de quem cadastrou (a Geral vê tudo)
      await auth.revogarTodasAsSessoes({ request: rq }, sql, { exceto: visao.sid });
      return { status: 201, body: { sucesso: true, congregacaoId: id, nome: d.nome, numero, slug, area: area.Nome, membrosDoPonto, deixaram,
        mae: ponto ? ponto.MaeNome : null } };
    });
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, "Outra congregação foi cadastrada agora mesmo com esse nome ou esse número. Abra o formulário de novo.");
    throw e;
  }
}

// ---------- o ponto de culto (r35Ponto; a congregação, a área e a Geral, no alcance) ----------
async function congregacaoNoAlcance(rq, visao, id) {
  const c = (await rq().input("id", sql.Int, id).query(`SELECT CongregacaoId, Nome FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1`)).recordset[0];
  return c && auth.estaNoEscopo(visao, c.Nome) ? c : null;
}

async function formPonto(pool, visao, congregacaoId, hoje) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return NAO_ACHOU;
  const c = await congregacaoNoAlcance(() => pool.request(), visao, id);
  if (!c) return NAO_ACHOU;
  // r37Ponto: o ano em que o ponto foi ligado à congregação, a casa de antes (só a última; a liderança vê) e o dia marcado para parar
  const r = await pool.request().input("id", sql.Int, id).query(`
    SELECT e.ExtensaoId, e.Nome, e.Bairro, e.BairroId, e.DiaSemana, CONVERT(varchar(5), e.Hora, 108) AS Hora, e.Endereco,
           e.ResponsavelMembroId, r.Nome AS Responsavel, r.CargoMinisterial, e.AbertaEm, e.EnderecoAntes, e.EnderecoMudouEm, e.EncerraEm
    FROM ExtensoesTenda e LEFT JOIN MembroReferencia r ON r.MembroId = e.ResponsavelMembroId
    WHERE e.CongregacaoMaeId = @id AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`);
  return {
    hoje,
    congregacao: { id: c.CongregacaoId, nome: c.Nome },
    pontos: r.recordset.map((e) => ({ id: e.ExtensaoId, nome: e.Nome, bairro: e.Bairro || null, bairroId: e.BairroId || null,
      dia: e.DiaSemana === null || e.DiaSemana === undefined ? null : Number(e.DiaSemana), hora: e.Hora || null, endereco: e.Endereco || null,
      responsavel: e.ResponsavelMembroId ? { membroId: e.ResponsavelMembroId, nome: regras.nomeComTitulo(e.Responsavel, e.CargoMinisterial) } : null,
      desdeAno: e.AbertaEm ? Number(iso(e.AbertaEm).slice(0, 4)) : null, antes: P.textoDoAntes(e.EnderecoAntes, iso(e.EnderecoMudouEm), hoje),
      encerraEm: iso(e.EncerraEm) }))
      .sort((a, b) => (a.dia ?? 9) - (b.dia ?? 9) || String(a.hora || "").localeCompare(String(b.hora || "")) || String(a.nome).localeCompare(String(b.nome), "pt-BR"))
  };
}

// quem pode ser o responsável: membro da própria congregação, em comunhão (o congregado ainda não), sem disciplina em curso
const RECUSA_RESPONSAVEL = "O responsável precisa ser membro da congregação, em comunhão e sem disciplina em curso.";
async function buscarResponsavel(pool, visao, congregacaoId, termo) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return NAO_ACHOU;
  const c = await congregacaoNoAlcance(() => pool.request(), visao, id);
  if (!c) return NAO_ACHOU;
  const q = typeof termo === "string" ? termo.trim().replace(/\s+/g, " ") : "";
  if (q.length < 2 || q.length > 80 || /[\u0000-\u001F\u007F]/.test(q)) return { pessoas: [] };
  const like = `%${q.replace(/[\\%_[]/g, (x) => `\\${x}`)}%`;
  const [r, disciplina] = await Promise.all([
    pool.request().input("id", sql.Int, id).input("q", sql.NVarChar(90), like).query(`
      SELECT TOP 20 m.MembroId, m.Nome, m.CargoMinisterial, m.Status, m.SituacaoMembro FROM MembroReferencia m
      WHERE m.CongregacaoId = @id AND ${ROL} AND m.Nome COLLATE Latin1_General_CI_AI LIKE @q ESCAPE N'\\' ORDER BY m.Nome`),
    membrosSobDisciplina(pool)
  ]);
  return { pessoas: r.recordset.filter((m) => membroEmComunhao(m.Status, m.SituacaoMembro) && !disciplina.has(m.MembroId)).slice(0, 10)
    .map((m) => ({ membroId: m.MembroId, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial) })) };
}

async function salvarPonto(pool, visao, congregacaoId, corpo, hoje) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return NAO_ACHOU;
  const pontoId = corpo.pontoId === undefined || corpo.pontoId === null ? null : auth.idDeRota(corpo.pontoId);
  if (corpo.pontoId !== undefined && corpo.pontoId !== null && !pontoId) return recusa(400, "Pedido inválido.");
  const v = R.validarPonto(corpo);
  if (!v.ok) return recusa(400, v.mensagem);
  const d = v.dados;
  const disciplina = await membrosSobDisciplina(pool);
  return naTransacao(pool, async (t) => {
    const rq = () => new sql.Request(t);
    const c = await congregacaoNoAlcance(rq, visao, id);
    if (!c) return NAO_ACHOU;
    // um pedido por vez na transação (a issue #197: o mssql 12 recusa o 2º pedido em paralelo e o rollback com um pedido em curso)
    const bairro = await rq().input("b", sql.Int, d.bairroId).query(`SELECT BairroId, Nome, Cidade, UF, Lat, Lng FROM Bairros WHERE BairroId = @b AND Ativo = 1`);
    const resp = await rq().input("m", sql.Int, d.responsavelMembroId).query(`SELECT MembroId, CongregacaoId, Status, SituacaoMembro FROM MembroReferencia WHERE MembroId = @m`);
    const atual = pontoId ? await rq().input("p", sql.Int, pontoId).input("c", sql.Int, id).query(`SELECT ExtensaoId, BairroId, Endereco FROM ExtensoesTenda WITH (UPDLOCK, ROWLOCK)
        WHERE ExtensaoId = @p AND CongregacaoMaeId = @c AND Ativa = 1 AND EmancipadaEm IS NULL`) : { recordset: [] };
    const b = bairro.recordset[0];
    if (!b) return recusa(400, "Escolha o bairro do ponto de culto, da lista.");
    const m = resp.recordset[0];
    if (!m || Number(m.CongregacaoId) !== id || !membroEmComunhao(m.Status, m.SituacaoMembro) || disciplina.has(m.MembroId)) return recusa(422, RECUSA_RESPONSAVEL);
    if (pontoId && !atual.recordset[0]) return NAO_ACHOU;
    const comum = (r) => r.input("bid", sql.Int, b.BairroId).input("bai", sql.NVarChar(150), b.Nome).input("dia", sql.TinyInt, d.dia)
      .input("hora", sql.VarChar(5), d.hora).input("resp", sql.Int, d.responsavelMembroId).input("end", sql.NVarChar(300), d.endereco)
      .input("lat", sql.Decimal(9, 6), b.Lat).input("lng", sql.Decimal(9, 6), b.Lng);
    let extensaoId = pontoId;
    if (pontoId) {
      // o bairro mudou: o lugar no mapa volta para o meio do bairro novo (o que estava marcado era do outro bairro)
      const mudouBairro = Number(atual.recordset[0].BairroId) !== b.BairroId;
      // r37Ponto: a casa mudou, a de antes fica (só a última), com o dia; a mesma casa ou a primeira escrita: o que estava guardado fica
      const antes = P.casaDeAntes(atual.recordset[0].Endereco, d.endereco, hoje);
      await comum(rq()).input("p", sql.Int, pontoId).input("mudou", sql.Bit, mudouBairro ? 1 : 0)
        .input("antes", sql.NVarChar(300), antes ? antes.enderecoAntes : null).input("mudouEm", sql.Date, antes ? antes.enderecoMudouEm : null)
        .query(`UPDATE ExtensoesTenda SET BairroId = @bid, Bairro = @bai, DiaSemana = @dia, Hora = CAST(@hora AS TIME(0)), ResponsavelMembroId = @resp, Endereco = @end,
                  EnderecoAntes = CASE WHEN @antes IS NULL THEN EnderecoAntes ELSE @antes END, EnderecoMudouEm = CASE WHEN @antes IS NULL THEN EnderecoMudouEm ELSE @mudouEm END,
                  Lat = CASE WHEN @mudou = 1 THEN @lat ELSE Lat END, Lng = CASE WHEN @mudou = 1 THEN @lng ELSE Lng END,
                  PontoMarcadoPor = CASE WHEN @mudou = 1 THEN NULL ELSE PontoMarcadoPor END, PontoMarcadoEm = CASE WHEN @mudou = 1 THEN NULL ELSE PontoMarcadoEm END
                WHERE ExtensaoId = @p`);
    } else {
      // o nome do ponto é o do bairro (o site mostra "Ponto de culto no Jardim Canadá"); o segundo no mesmo bairro ganha o número
      const iguais = (await rq().input("c", sql.Int, id).input("bai", sql.NVarChar(150), b.Nome).query(`SELECT COUNT(*) AS N FROM ExtensoesTenda
        WHERE CongregacaoMaeId = @c AND Ativa = 1 AND EmancipadaEm IS NULL AND Bairro COLLATE Latin1_General_CI_AI = @bai`)).recordset[0];
      const nome = Number(iguais.N) ? `${b.Nome} ${Number(iguais.N) + 1}` : b.Nome;
      const ins = await comum(rq()).input("nome", sql.NVarChar(150), nome).input("c", sql.Int, id).input("cid", sql.NVarChar(150), b.Cidade)
        .input("uf", sql.NVarChar(2), b.UF).input("hoje", sql.Date, hoje)
        .query(`INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, BairroId, Bairro, Cidade, UF, DiaSemana, Hora, ResponsavelMembroId, Endereco, AbertaEm, Lat, Lng)
                OUTPUT INSERTED.ExtensaoId VALUES (@nome, @c, 1, @bid, @bai, @cid, @uf, @dia, CAST(@hora AS TIME(0)), @resp, @end, @hoje, @lat, @lng)`);
      extensaoId = ins.recordset[0].ExtensaoId;
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "ExtensoesTenda", registroId: extensaoId, acao: pontoId ? "PONTO_MUDADO" : "PONTO_CRIADO",
      usuarioId: visao.membroId || null,
      dadosDepois: { congregacaoId: id, bairroId: b.BairroId, dia: d.dia, hora: d.hora, responsavelMembroId: d.responsavelMembroId, comEnderecoDaCasa: !!d.endereco } });
    return { status: pontoId ? 200 : 201, body: { sucesso: true, pontoId: extensaoId } };
  });
}

// ---------- "Encerrar este ponto" (r37Ponto): a data "A partir de" é o primeiro dia sem o ponto ----------
// Hoje: na hora. Depois: fica marcado (EncerraEm) e a rotina das 7h encerra no dia (aplicarPontosEncerrados, api/EstruturaRotina). Sem data: desmarca.
// Encerrar tira o ponto do site e da agenda (Ativa = 0); os membros que iam a ele continuam na congregação (sem o ponto); o encarregado sai no dia
// anterior; o acesso pelo ponto (Lideranca com escopo EXTENSAO) acaba no dia anterior, e as sessões dessas pessoas caem (o acesso vai no bilhete);
// as duas casas (a de agora e a de antes) saem: é a casa de um membro, dado pessoal que perdeu a finalidade.
async function aplicarEncerramento(t, pontoId, d, por) {
  const r = await new sql.Request(t).input("p", sql.Int, pontoId).input("d", sql.Date, d).input("por", sql.Int, por || null).query(`
    DECLARE @lid TABLE (MembroId INT);
    UPDATE ExtensaoEncarregados SET Ate = CASE WHEN DATEADD(DAY, -1, @d) < Desde THEN Desde ELSE DATEADD(DAY, -1, @d) END,
      MotivoSaida = N'O ponto de culto foi encerrado.', EncerradoPor = @por
    WHERE ExtensaoId = @p AND Ate IS NULL;
    UPDATE Lideranca SET AtivoAte = DATEADD(DAY, -1, @d) OUTPUT INSERTED.MembroId INTO @lid
    WHERE EscopoTipo = N'EXTENSAO' AND EscopoId = @p AND (AtivoAte IS NULL OR AtivoAte >= @d);
    UPDATE MembroReferencia SET ExtensaoId = NULL WHERE ExtensaoId = @p;
    DECLARE @soltos INT = @@ROWCOUNT;
    UPDATE ExtensoesTenda SET Ativa = 0, EncerraEm = @d, EncerradoPor = @por, Endereco = NULL, EnderecoAntes = NULL, EnderecoMudouEm = NULL WHERE ExtensaoId = @p;
    SELECT DISTINCT MembroId FROM @lid;
    SELECT @soltos AS Soltos;`);
  const semAcesso = r.recordsets[0].map((l) => l.MembroId);
  let sessoes = 0;
  for (const membroId of semAcesso) sessoes += await auth.revogarSessoesDoMembro({ request: () => new sql.Request(t) }, sql, membroId);
  return { semAcesso, membrosSoltos: Number(r.recordsets[1][0].Soltos) || 0, sessoesEncerradas: sessoes };
}

async function encerrarPonto(pool, visao, congregacaoId, corpo, hoje) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return NAO_ACHOU;
  const v = P.validarEncerramento(corpo, hoje);
  if (v.erro) return recusa(400, v.erro);
  return naTransacao(pool, async (t) => {
    const rq = () => new sql.Request(t);
    const c = await congregacaoNoAlcance(rq, visao, id);
    if (!c) return NAO_ACHOU;
    const p = (await rq().input("p", sql.Int, v.pontoId).input("c", sql.Int, id).query(`SELECT ExtensaoId, Nome, Bairro, EncerraEm FROM ExtensoesTenda WITH (UPDLOCK, ROWLOCK)
      WHERE ExtensaoId = @p AND CongregacaoMaeId = @c AND Ativa = 1 AND EmancipadaEm IS NULL`)).recordset[0];
    if (!p) return NAO_ACHOU;
    const por = visao.membroId || null;
    const trilha = (acao, depois) => registrarAuditoriaNaTransacao(t, { tabela: "ExtensoesTenda", registroId: p.ExtensaoId, acao, usuarioId: por,
      dadosAntes: { encerraEm: iso(p.EncerraEm) }, dadosDepois: { congregacaoId: id, ...depois } });
    if (v.desmarcar) {
      await rq().input("p", sql.Int, p.ExtensaoId).query(`UPDATE ExtensoesTenda SET EncerraEm = NULL, EncerradoPor = NULL WHERE ExtensaoId = @p`);
      await trilha("PONTO_ENCERRAMENTO_DESMARCADO", { encerraEm: null });
      return { status: 200, body: { sucesso: true, encerrado: false, encerraEm: null } };
    }
    if (!v.naHora) {
      await rq().input("p", sql.Int, p.ExtensaoId).input("d", sql.Date, v.desde).input("por", sql.Int, por)
        .query(`UPDATE ExtensoesTenda SET EncerraEm = @d, EncerradoPor = @por WHERE ExtensaoId = @p`);
      await trilha("PONTO_ENCERRAMENTO_MARCADO", { encerraEm: v.desde });
      return { status: 200, body: { sucesso: true, encerrado: false, encerraEm: v.desde } };
    }
    const feito = await aplicarEncerramento(t, p.ExtensaoId, v.desde, por);
    await trilha("PONTO_ENCERRADO", { encerraEm: v.desde, naHora: true, membrosSoltos: feito.membrosSoltos, acessosEncerrados: feito.semAcesso.length });
    return { status: 200, body: { sucesso: true, encerrado: true, encerraEm: v.desde } };
  });
}

// a rotina das 7h (api/EstruturaRotina): os pontos marcados para parar até hoje, um por transação (um que falha não segura os outros)
async function aplicarPontosEncerrados(pool, hoje, { log } = {}) {
  const lista = (await pool.request().input("hoje", sql.Date, hoje).query(`SELECT ExtensaoId FROM ExtensoesTenda
    WHERE EncerraEm IS NOT NULL AND EncerraEm <= @hoje AND Ativa = 1 AND EmancipadaEm IS NULL ORDER BY EncerraEm, ExtensaoId`)).recordset;
  const resumo = { encerrados: 0, falhas: 0 };
  for (const { ExtensaoId } of lista) {
    try {
      const r = await naTransacao(pool, async (t) => {
        const p = (await new sql.Request(t).input("p", sql.Int, ExtensaoId).input("hoje", sql.Date, hoje).query(`SELECT ExtensaoId, CongregacaoMaeId, EncerraEm, EncerradoPor
          FROM ExtensoesTenda WITH (UPDLOCK, ROWLOCK) WHERE ExtensaoId = @p AND EncerraEm IS NOT NULL AND EncerraEm <= @hoje AND Ativa = 1 AND EmancipadaEm IS NULL`)).recordset[0];
        if (!p) return { pulado: true };
        const d = iso(p.EncerraEm);
        const feito = await aplicarEncerramento(t, p.ExtensaoId, d, p.EncerradoPor);
        await registrarAuditoriaNaTransacao(t, { tabela: "ExtensoesTenda", registroId: p.ExtensaoId, acao: "PONTO_ENCERRADO", usuarioId: null,
          dadosDepois: { congregacaoId: p.CongregacaoMaeId, encerraEm: d, pelaRotina: true, marcadoPor: p.EncerradoPor || null, membrosSoltos: feito.membrosSoltos,
            acessosEncerrados: feito.semAcesso.length } });
        return { feito: true };
      });
      if (r && r.feito) resumo.encerrados += 1;
    } catch (e) {
      resumo.falhas += 1;
      if (log && log.error) log.error("[EstruturaRotina] o ponto", ExtensaoId, "não encerrou:", e && e.message);
    }
  }
  return resumo;
}

// ---------- o aviso da área (r35IgArea): a congregação nova que chegou nos últimos 30 dias ----------
const DIAS_DE_NOVA = 30;
async function avisosDaArea(pool, visao, areaIdRota, hoje) {
  const areaId = auth.idDeRota(areaIdRota);
  if (!areaId) return NAO_ACHOU;
  const r = await pool.request().input("id", sql.Int, areaId).query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.AbertaEm FROM Areas a
    LEFT JOIN Congregacoes c ON c.AreaId = a.AreaId AND c.Ativa = 1 WHERE a.AreaId = @id`);
  if (!r.recordset.length) return NAO_ACHOU;
  const congs = r.recordset.filter((c) => c.CongregacaoId);
  if (!areaNoEscopo(visao, congs)) return NAO_ACHOU;
  const desde = R.somaDias(hoje, -DIAS_DE_NOVA);
  const novas = congs.filter((c) => { const a = iso(c.AbertaEm); return a && a >= desde && a <= hoje; });
  const dirigentes = novas.length ? await cargosDeHoje(pool, "CONGREGACAO", "Dirigente", hoje) : new Map();
  return {
    hoje,
    novas: novas.map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: num(c.Numero), abertaEm: iso(c.AbertaEm), semDirigente: !dirigentes.has(c.CongregacaoId) }))
      .sort(porNumero)
  };
}

module.exports = { areasDaGeral, formNova, criarCongregacao, formPonto, buscarResponsavel, salvarPonto, encerrarPonto, aplicarPontosEncerrados, avisosDaArea, nomeComparavel,
  congregacaoNoAlcance,
  // para a congregação que reabre (shared/estruturaReabrirDb.js, #277)
  areasEPontos, numerosOcupados, pontoQueVira, pontoVirou, garantirJai, PONTO_SAIU, SEM_PONTO };
