// shared/estruturaAgendaDb.js — as consultas da agenda da Estrutura (FASE 10, módulo 3, F8). As regras puras em shared/estruturaAgenda.js; a rota em
// api/EstruturaAgenda.
//
// ESCOPO: quem chama já passou por auth.exigirPermissao(..., "estrutura") e entrega a VISÃO dessa permissão. A congregação fora do escopo responde igual à
// que não existe (null → 404 com a mesma mensagem). A agenda padrão, as ceias gerais e a resposta aos pedidos são só da Geral (a rota confere com
// exigirGeral antes de chegar aqui). A área: a Geral, ou quem alcança todas as congregações ativas dela.
// Nada de consulta dentro de laço (api/CLAUDE.md, regra 1): as versões, os cultos, os domingos, as mudanças aceitas e as ceias de uma vez cada.
// Toda gravação numa transação curta, com a trilha (auditoria) junto.
const auth = require("./auth");
const { diaBrasilia } = require("./dataBrasilia");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const A = require("./estruturaAgenda");
// a regra das ceias gerais (r36-agenda, 08/12): o domingo sem a ceia local e a regra que vale, para a tela da Geral
const R = require("./estruturaCeiaRegra");
const regraDb = require("./estruturaCeiaRegraDb");
const regras = require("./estrutura");
const { areaNoEscopo } = require("./estruturaDb");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { ehGeral } = require("./escopoRotas");
const avisos = require("./estruturaPedidosAvisos");

const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const quando = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);
const num = (v) => Number(v) || 0;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const NAO_ACHOU = { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } };
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const ehSede = (c) => Number(c.Numero) === 1 || c.Slug === "sede";
const CHAVE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const chaveValida = (s) => typeof s === "string" && CHAVE.test(s);

// ---------- a transação curta ----------
async function naTransacao(pool, fn) {
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  try {
    await new sql.Request(t).query("SET XACT_ABORT ON");
    const r = await fn(t);
    if (r && r.erro) { fechou = true; await desfazerTransacao(t); return r; }
    await t.commit();
    fechou = true;
    return r;
  } catch (e) {
    if (!fechou) { await desfazerTransacao(t); }
    throw e;
  }
}

// ---------- a leitura das versões ----------
// as mandadas que valem de hoje em diante (a que vale hoje e as do domingo que vem) e, se pedido, o rascunho; os cultos e os domingos de uma vez
async function lerVersoes(pool, hoje, { rascunho = false, ultima = false } = {}) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`
    SELECT VersaoId, Estado, ValeDesde, MandadaEm FROM EstruturaAgendaVersoes
    WHERE ${rascunho ? "Estado = N'RASCUNHO' OR " : ""}${ultima ? "VersaoId = (SELECT MAX(VersaoId) FROM EstruturaAgendaVersoes WHERE Estado = N'MANDADA') OR " : ""}
      (Estado = N'MANDADA' AND ValeDesde >= ISNULL((SELECT MAX(ValeDesde) FROM EstruturaAgendaVersoes WHERE Estado = N'MANDADA' AND ValeDesde <= @hoje),
        CONVERT(DATE, '19000101', 112)))`);
  const versoes = r.recordset.map((v) => ({ versaoId: v.VersaoId, estado: v.Estado, valeDesde: iso(v.ValeDesde), mandadaEm: quando(v.MandadaEm), cultos: [], domingos: {} }));
  if (!versoes.length) return { mandadas: [], rascunho: null, ultima: null };
  const ids = JSON.stringify(versoes.map((v) => v.versaoId));
  const [cultos, domingos] = await Promise.all([
    pool.request().input("ids", sql.NVarChar(sql.MAX), ids).query(`SELECT VersaoId, CONVERT(char(36), Chave) AS Chave, DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora,
      Nome, ParaQuem, PorDomingo FROM EstruturaAgendaCultos WHERE VersaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`),
    pool.request().input("ids", sql.NVarChar(sql.MAX), ids).query(`SELECT VersaoId, Qual, NomeSede, NomeCong, CONVERT(varchar(5), TardeHora, 108) AS TardeHora, TardeNome
      FROM EstruturaAgendaDomingos WHERE VersaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`)
  ]);
  const porId = new Map(versoes.map((v) => [v.versaoId, v]));
  for (const c of cultos.recordset) {
    const v = porId.get(c.VersaoId);
    if (v) v.cultos.push({ chave: String(c.Chave).toLowerCase(), dia: Number(c.DiaSemana), hora: c.Hora, nome: c.Nome, paraQuem: c.ParaQuem, porDomingo: !!c.PorDomingo });
  }
  for (const d of domingos.recordset) {
    const v = porId.get(d.VersaoId);
    if (v) v.domingos[d.Qual] = { sede: d.NomeSede, cong: d.NomeCong, tardeHora: d.TardeHora || null, tardeNome: d.TardeNome || null };
  }
  const mandadas = versoes.filter((v) => v.estado === "MANDADA");
  return {
    mandadas,
    rascunho: versoes.find((v) => v.estado === "RASCUNHO") || null,
    ultima: mandadas.reduce((m, v) => (!m || v.versaoId > m.versaoId ? v : m), null)
  };
}

async function lerCeias(pool, desde) {
  const r = await pool.request().input("desde", sql.Date, desde)
    .query(`SELECT CeiaId, Sabado, CONVERT(varchar(5), Hora, 108) AS Hora, Onde, RegraId, MovidaEm FROM EstruturaCeiasGerais WHERE Ativa = 1 AND Sabado >= @desde
      ORDER BY Sabado`);
  // `sabado`: o dia da ceia geral (o nome da coluna); `domingo`: o último domingo que fica sem a ceia local, ou null (noutra semana, a ceia local continua);
  // `daRegra`: a regra gerou; `movida`: a Geral mudou à mão (a troca de regra não mexe)
  return r.recordset.map((c) => ({ ceiaId: c.CeiaId, sabado: iso(c.Sabado), hora: c.Hora, onde: c.Onde, domingo: R.domingoSemCeiaLocal(iso(c.Sabado)),
    daRegra: c.RegraId !== null && c.RegraId !== undefined, movida: !!c.MovidaEm }));
}

const mapearMudanca = (p) => ({ pedidoId: p.PedidoId, congregacaoId: p.CongregacaoId, cultoChave: String(p.CultoChave).toLowerCase(), oQue: p.OQue, novaHora: p.NovaHora || null,
  novoDia: p.NovoDia === null || p.NovoDia === undefined ? null : Number(p.NovoDia), domingo: p.Domingo || null, novoNome: p.NovoNome || null, respondidoEm: quando(p.RespondidoEm) });
const SELECT_MUDANCA = `SELECT PedidoId, CongregacaoId, CONVERT(char(36), CultoChave) AS CultoChave, OQue, CONVERT(varchar(5), NovaHora, 108) AS NovaHora, NovoDia, Domingo,
  NovoNome, RespondidoEm FROM EstruturaAgendaPedidos`;

// ---------- os meses (o cartão dos domingos e "como fica nos próximos meses") ----------
function fimDoMes(ano, mes) { return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10); }
function meses(hoje, quantos) {
  const lista = [];
  let ano = Number(hoje.slice(0, 4));
  let mes = Number(hoje.slice(5, 7));
  for (let i = 0; i < quantos; i++) {
    lista.push({ ano, mes, de: `${ano}-${String(mes).padStart(2, "0")}-01`, ate: fimDoMes(ano, mes), nome: `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)} de ${ano}`, curto: MESES[mes - 1] });
    mes++;
    if (mes > 12) { mes = 1; ano++; }
  }
  return lista;
}
function proximosMeses(ctx, hoje, quantos) {
  return meses(hoje, quantos).map((m) => ({ mes: m.nome, curto: m.curto, domingos: A.domingosDaIgreja(ctx, m.de, m.ate) }));
}
// a agenda que a congregação vê: a que vale hoje; antes da primeira valer (a Geral mandou e vale do domingo que vem), a que vem
function vigenteOuProxima(mandadas, hoje) {
  return A.versaoNaData(mandadas, hoje) || [...mandadas].sort((a, b) => String(a.valeDesde).localeCompare(String(b.valeDesde)) || a.versaoId - b.versaoId)[0] || null;
}

// ---------- a congregação no alcance ----------
async function lerCongregacao(pool, visao, congregacaoId) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return null;
  const c = (await pool.request().input("id", sql.Int, id).query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.Slug, c.Ativa, c.DadosConferidosEm, c.AreaId,
    a.Nome AS AreaNome FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @id`)).recordset[0];
  if (!c || !c.Ativa || !auth.estaNoEscopo(visao, c.Nome)) return null;
  return c;
}

// ---------- os cultos e pontos de uma congregação (r34-cultos: local e Sede; r36-agenda: o fim de semana da ceia geral) ----------
async function cultosDaCongregacao(pool, visao, congregacaoId, hoje) {
  const c = await lerCongregacao(pool, visao, congregacaoId);
  if (!c) return null;
  const id = c.CongregacaoId;
  const sede = ehSede(c);
  const [versoes, ceias, mudancas, abertos, acrescentados, pontos] = await Promise.all([
    lerVersoes(pool, hoje),
    lerCeias(pool, A.somaDias(hoje, -1)),
    pool.request().input("id", sql.Int, id).query(`${SELECT_MUDANCA} WHERE CongregacaoId = @id AND Estado = N'ACEITO'`),
    pool.request().input("id", sql.Int, id).input("desde", sql.Date, A.somaDias(hoje, -60)).query(`
      SELECT PedidoId, CONVERT(char(36), CultoChave) AS CultoChave, OQue, CONVERT(varchar(5), NovaHora, 108) AS NovaHora, NovoDia, Domingo, NovoNome, Estado,
        MotivoRecusa, PedidoEm, RespondidoEm
      FROM EstruturaAgendaPedidos WHERE CongregacaoId = @id AND (Estado = N'PENDENTE' OR (Estado = N'RECUSADO' AND RespondidoEm >= @desde))`),
    pool.request().input("id", sql.Int, id).query(`SELECT AcrescentadoId, DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora, Nome, Repete, CriadoEm
      FROM EstruturaCultosAcrescentados WHERE CongregacaoId = @id AND Ativo = 1`),
    pool.request().input("id", sql.Int, id).query(`
      SELECT e.ExtensaoId, e.Nome, e.Bairro, e.DiaSemana, CONVERT(varchar(5), e.Hora, 108) AS Hora, e.Endereco, e.ResponsavelMembroId, r.Nome AS Responsavel, r.CargoMinisterial
      FROM ExtensoesTenda e LEFT JOIN MembroReferencia r ON r.MembroId = e.ResponsavelMembroId
      WHERE e.CongregacaoMaeId = @id AND e.Ativa = 1 AND e.EmancipadaEm IS NULL`)
  ]);
  const aceitos = mudancas.recordset.map(mapearMudanca);
  const ctx = { versoes: versoes.mandadas, ceias, mudancas: aceitos, ehSede: sede, nome: c.Nome };
  const vigente = vigenteOuProxima(versoes.mandadas, hoje);
  const pendentes = new Map();
  const recusados = new Map();
  for (const p of abertos.recordset) {
    const chave = String(p.CultoChave).toLowerCase();
    const x = { pedidoId: p.PedidoId, oQue: p.OQue, novaHora: p.NovaHora || null, novoDia: p.NovoDia === null || p.NovoDia === undefined ? null : Number(p.NovoDia),
      domingo: p.Domingo || null, novoNome: p.NovoNome || null };
    if (p.Estado === "PENDENTE") pendentes.set(chave, { ...x, etiqueta: A.etiquetaDoPedido(x), resumo: A.resumoDoPedido(x), pedidoEm: quando(p.PedidoEm) });
    else {
      const antes = recusados.get(chave);
      if (!antes || String(quando(p.RespondidoEm)) > String(antes.em)) recusados.set(chave, { resumo: A.resumoDoPedido(x), motivo: p.MotivoRecusa, em: quando(p.RespondidoEm) });
    }
  }
  const padrao = A.aplicarMudancas(A.cultosDaIgreja(vigente, sede), aceitos)
    .map((x) => ({ ...x, pedido: pendentes.get(x.chave) || null, recusa: pendentes.has(x.chave) ? null : recusados.get(x.chave) || null }));
  const fora = vigente ? vigente.cultos.filter((x) => x.paraQuem === (sede ? "CONG" : "SEDE")).sort((a, b) => a.dia - b.dia) : [];
  const listaAcresc = acrescentados.recordset
    .map((a) => ({ id: a.AcrescentadoId, dia: Number(a.DiaSemana), hora: a.Hora, nome: a.Nome, repete: a.Repete, repeteTexto: A.textoDoRepete(a.Repete, Number(a.DiaSemana)), criadoEm: iso(a.CriadoEm) }))
    .sort((a, b) => a.dia - b.dia || String(a.hora).localeCompare(String(b.hora)));
  const listaPontos = pontos.recordset
    .map((e) => ({ id: e.ExtensaoId, nome: e.Nome, bairro: e.Bairro || null, dia: e.DiaSemana === null || e.DiaSemana === undefined ? null : Number(e.DiaSemana), hora: e.Hora || null,
      endereco: e.Endereco || null, responsavel: e.ResponsavelMembroId ? { membroId: e.ResponsavelMembroId, nome: regras.nomeComTitulo(e.Responsavel, e.CargoMinisterial) } : null }))
    .sort((x, y) => (x.dia ?? 9) - (y.dia ?? 9) || String(x.hora || "").localeCompare(String(y.hora || "")) || String(x.bairro || x.nome).localeCompare(String(y.bairro || y.nome), "pt-BR"));
  const proximos = proximosMeses(ctx, hoje, 3);
  const doMes = proximos[0];
  // o próximo fim de semana da ceia geral (nos três meses do cartão): o sábado, a reunião da tarde e o domingo sem ceia local
  const fds = proximos.flatMap((m) => m.domingos).find((d) => d.ceiaGeral && d.data >= hoje) || null;
  // a ceia geral que não tira a ceia local (a regra noutro dia), se vem antes desse fim de semana: a congregação vê também
  const ceiaAvulsa = A.proximaCeiaAvulsa(ceias, hoje, fimDoMes(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) + 2), fds);
  return {
    congregacao: { id, nome: c.Nome, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero), ehSede: sede, conferidoEm: iso(c.DadosConferidosEm),
      area: c.AreaId ? { id: c.AreaId, nome: c.AreaNome } : null, site: c.Slug ? `ieadespa.org.br/congregacao/${c.Slug}` : null },
    temAgenda: !!vigente,
    valeDesde: vigente ? vigente.valeDesde : null,
    padrao,
    fora: fora.map((x) => ({ dia: x.dia, nome: x.nome })),
    mes: doMes,
    proximos,
    fds,
    ceiaAvulsa,
    acrescentados: listaAcresc,
    pontos: listaPontos,
    site: A.textoDoSite({ ...ctx, acrescentados: listaAcresc, pontos: listaPontos }, hoje)
  };
}

// "Está tudo certo": a congregação confere os dados (a cada 6 meses, num toque)
async function conferir(pool, visao, congregacaoId) {
  const c = await lerCongregacao(pool, visao, congregacaoId);
  if (!c) return { erro: NAO_ACHOU };
  return naTransacao(pool, async (t) => {
    const r = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId).input("por", sql.Int, visao.membroId || null).query(`
      UPDATE Congregacoes SET DadosConferidosEm = SYSUTCDATETIME(), DadosConferidosPor = @por OUTPUT INSERTED.DadosConferidosEm WHERE CongregacaoId = @id`)).recordset[0];
    await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: c.CongregacaoId, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { dadosConferidosEm: quando(c.DadosConferidosEm) }, dadosDepois: { dadosConferidosEm: quando(r.DadosConferidosEm), ato: "CONFERIR_DADOS" } });
    return { status: 200, body: { sucesso: true, conferidoEm: iso(r.DadosConferidosEm) } };
  });
}

// ---------- o endereço e o contato (F2 e r37-endereco): a ficha e o site leem daqui ----------
// Quem confere os dados (a secretaria, a área e a Geral, no alcance) também os corrige. A congregação de fora do alcance: o mesmo 404.
// r37 (aprovada em 08/12): o bairro se escolhe na lista fixa de Parauapebas (a mesma da ficha do membro); a cidade e o estado vêm do bairro da lista.
// NÃO há alfinete da igreja: o lugar é o link do Google Maps, e só a Geral põe ou muda (a rota já recusa o link de outro nível, antes do banco; aqui de novo).
// As coordenadas saem do link, na hora em que a Geral grava: é delas que o site acha a congregação mais perto de quem procura.
const BAIRRO_FORA_DA_LISTA = "Escolha o bairro da lista. Se ele não estiver lá, peça à Geral.";
// a data do registro no dia de Brasília (o AuditLog grava em UTC; o Brasil não tem horário de verão desde 2019)
const diaDeBrasilia = (v) => (v instanceof Date ? diaBrasilia(v) : null);

async function formEndereco(pool, visao, congregacaoId) {
  const c = await lerCongregacao(pool, visao, congregacaoId);
  if (!c) return null;
  const geral = ehGeral(visao);
  const [linha, trilha] = await Promise.all([
    pool.request().input("id", sql.Int, c.CongregacaoId).query(`SELECT c.Endereco, c.Bairro, c.BairroId, c.Cidade, c.Estado, c.Cep, c.Telefone, c.MapsUrl,
      CASE WHEN c.Lat IS NOT NULL AND c.Lng IS NOT NULL THEN 1 ELSE 0 END AS TemLugar FROM Congregacoes c WHERE c.CongregacaoId = @id`),
    // "Quem mudou o endereço": só a Geral vê (o índice filtrado IX_AuditLog_Congregacao, da 413, pede o nome da tabela escrito na consulta)
    geral ? pool.request().input("id", sql.Int, c.CongregacaoId).query(`
      SELECT TOP 30 a.AuditId, a.DataHora, a.DadosAntes, a.DadosDepois, u.Nome AS UsuarioNome
      FROM AuditLog a LEFT JOIN MembroReferencia u ON u.MembroId = a.UsuarioId
      WHERE a.Tabela = N'Congregacoes' AND a.RegistroId = @id AND a.Acao = N'UPDATE' AND JSON_VALUE(a.DadosDepois, '$.ato') = N'ENDERECO_E_CONTATO'
      ORDER BY a.AuditId DESC`) : null
  ]);
  const e = linha.recordset[0] || {};
  const json = (s) => { try { return s ? JSON.parse(s) : null; } catch (_) { return null; } };
  const quemMudou = trilha ? trilha.recordset.map((l) => {
    const depois = json(l.DadosDepois) || {};
    const oQue = A.oQueMudouNoEndereco(json(l.DadosAntes), depois);
    return oQue ? { quando: diaDeBrasilia(l.DataHora), quem: depois.porGeral ? "Secretaria Geral" : (l.UsuarioNome || "Secretaria Geral"), oQue } : null;
  }).filter(Boolean).slice(0, 6) : null;
  return {
    endereco: e.Endereco || null, bairroId: e.BairroId === null || e.BairroId === undefined ? null : Number(e.BairroId), bairro: e.Bairro || null,
    cidade: e.Cidade || null, estado: e.Estado || null, cep: e.Cep || null, telefone: e.Telefone || null,
    mapsUrl: e.MapsUrl || null, temLugar: !!e.TemLugar, podeMudarLink: geral, ...(geral ? { quemMudou } : {})
  };
}

// a gravação do endereço, na transação de quem chama (shared/estruturaEnderecoPedidosDb.js): a mudança direta da Geral e o pedido que ela aceita (`pedidoId`
// vai na trilha; o bairro que o pedido não muda fica como está, mesmo fora da lista: `mudaBairro` false)
async function gravarEndereco(t, visao, congregacaoId, x, { link = null, pedidoId = null, mudaBairro = true } = {}) {
  const antes = (await new sql.Request(t).input("id", sql.Int, congregacaoId).query(`
    SELECT Endereco, Bairro, BairroId, Cidade, Estado, Cep, Telefone, MapsUrl FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId = @id`)).recordset[0];
  const b = !mudaBairro ? { BairroId: antes.BairroId, Nome: antes.Bairro, Cidade: antes.Cidade, UF: antes.Estado } : (await new sql.Request(t).input("b", sql.Int, x.bairroId)
    .query(`SELECT BairroId, Nome, Cidade, UF FROM Bairros WHERE BairroId = @b AND Ativo = 1 AND Cidade = N'Parauapebas' AND UF = N'PA'`)).recordset[0];
  if (!b) return recusa(400, BAIRRO_FORA_DA_LISTA);
  const novo = { endereco: x.endereco, bairroId: b.BairroId, bairro: b.Nome, cidade: b.Cidade, estado: b.UF, cep: x.cep, telefone: x.telefone };
  const rq = new sql.Request(t).input("id", sql.Int, congregacaoId).input("end", sql.NVarChar(300), novo.endereco).input("bairro", sql.NVarChar(150), novo.bairro)
    .input("bairroId", sql.Int, novo.bairroId).input("cidade", sql.NVarChar(150), novo.cidade).input("uf", sql.NVarChar(2), novo.estado)
    .input("cep", sql.NVarChar(10), novo.cep).input("tel", sql.NVarChar(30), novo.telefone);
  if (link) rq.input("maps", sql.NVarChar(500), link.mapsUrl).input("lat", sql.Decimal(9, 6), link.lat).input("lng", sql.Decimal(9, 6), link.lng);
  await rq.query(`UPDATE Congregacoes SET Endereco = @end, Bairro = @bairro, BairroId = @bairroId, Cidade = @cidade, Estado = @uf, Cep = @cep, Telefone = @tel
    ${link ? ", MapsUrl = @maps, Lat = @lat, Lng = @lng" : ""} WHERE CongregacaoId = @id`);
  await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: congregacaoId, acao: "UPDATE", usuarioId: visao.membroId || null,
    dadosAntes: antes ? { endereco: antes.Endereco, bairro: antes.Bairro, bairroId: antes.BairroId, cidade: antes.Cidade, estado: antes.Estado, cep: antes.Cep,
      telefone: antes.Telefone, mapsUrl: antes.MapsUrl } : null,
    dadosDepois: { ...novo, ...(link ? { mapsUrl: link.mapsUrl, lat: link.lat, lng: link.lng } : {}), ato: "ENDERECO_E_CONTATO", porGeral: true, ...(pedidoId ? { pedidoId } : {}) } });
  return { status: 200, body: { sucesso: true, ...novo, ...(link ? { mapsUrl: link.mapsUrl } : {}) } };
}

// ---------- a congregação pede a mudança de um culto do padrão (r34-pedir) ----------
async function pedir(pool, visao, congregacaoId, corpo, hoje) {
  const c = await lerCongregacao(pool, visao, congregacaoId);
  if (!c) return { erro: NAO_ACHOU };
  if (!corpo || !chaveValida(corpo.chave)) return recusa(400, "Pedido inválido.");
  const sede = ehSede(c);
  const [versoes, mudancas] = await Promise.all([
    lerVersoes(pool, hoje),
    pool.request().input("id", sql.Int, c.CongregacaoId).query(`${SELECT_MUDANCA} WHERE CongregacaoId = @id AND Estado = N'ACEITO'`)
  ]);
  const aceitos = mudancas.recordset.map(mapearMudanca);
  const vigente = vigenteOuProxima(versoes.mandadas, hoje);
  const culto = A.aplicarMudancas(A.cultosDaIgreja(vigente, sede), aceitos).find((x) => x.chave === corpo.chave.toLowerCase());
  // o culto que não é desta igreja é o mesmo que não existir
  if (!culto) return recusa(404, "Culto não encontrado na agenda desta congregação.");
  const pedido = A.validarPedido(corpo, culto);
  if (pedido.erro) return recusa(400, pedido.erro);
  let cultoTexto = A.textoDoCulto(culto);
  let eraNome = null;
  if (pedido.oQue === "TIPO_DOMINGO") {
    const dom = (vigente.domingos || {})[pedido.domingo];
    eraNome = culto.tipos[pedido.domingo] || (dom ? (sede ? dom.sede : dom.cong) : culto.nome);
    cultoTexto = `${A.rotuloQual(pedido.domingo)} domingo, ${A.horaBr(culto.hora)} · ${eraNome}`;
  }
  let r = null;
  try {
    r = await naTransacao(pool, async (t) => {
      const novo = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId).input("chave", sql.UniqueIdentifier, corpo.chave)
        .input("texto", sql.NVarChar(160), cultoTexto.slice(0, 160)).input("oque", sql.NVarChar(12), pedido.oQue)
        .input("hora", sql.VarChar(5), pedido.novaHora).input("dia", sql.TinyInt, pedido.novoDia).input("dom", sql.NVarChar(6), pedido.domingo)
        .input("nome", sql.NVarChar(80), pedido.novoNome).input("era", sql.NVarChar(80), eraNome).input("motivo", sql.NVarChar(500), pedido.motivo)
        .input("por", sql.Int, visao.membroId || null).query(`
        INSERT INTO EstruturaAgendaPedidos (CongregacaoId, CultoChave, CultoTexto, OQue, NovaHora, NovoDia, Domingo, NovoNome, EraNome, Motivo, PedidoPor)
        OUTPUT INSERTED.PedidoId VALUES (@id, @chave, @texto, @oque, CAST(@hora AS TIME(0)), @dia, @dom, @nome, @era, @motivo, @por)`)).recordset[0];
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAgendaPedidos", registroId: novo.PedidoId, acao: "INSERT", usuarioId: visao.membroId || null,
        dadosDepois: { congregacaoId: c.CongregacaoId, cultoChave: corpo.chave, ...pedido } });
      return { status: 201, body: { sucesso: true, pedidoId: novo.PedidoId, etiqueta: A.etiquetaDoPedido(pedido), resumo: A.resumoDoPedido(pedido) } };
    });
  } catch (e) {
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, "Já há um pedido deste culto esperando a Geral.");
    throw e;
  }
  await avisos.pedidoNovo(pool, visao, { tabela: "EstruturaAgendaPedidos", pedidoId: r.body.pedidoId, congNome: c.Nome, oQue: `${cultoTexto}: ${r.body.resumo}` });
  return r;
}

// ---------- os cultos acrescentados pela congregação (entram na hora; ela muda ou tira) ----------
async function acrescentar(pool, visao, congregacaoId, corpo) {
  const c = await lerCongregacao(pool, visao, congregacaoId);
  if (!c) return { erro: NAO_ACHOU };
  const x = A.validarAcrescentado(corpo);
  if (x.erro) return recusa(400, x.erro);
  return naTransacao(pool, async (t) => {
    const novo = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId).input("dia", sql.TinyInt, x.dia).input("hora", sql.VarChar(5), x.hora)
      .input("nome", sql.NVarChar(80), x.nome).input("rep", sql.NVarChar(6), x.repete).input("por", sql.Int, visao.membroId || null).query(`
      INSERT INTO EstruturaCultosAcrescentados (CongregacaoId, DiaSemana, Hora, Nome, Repete, CriadoPor)
      OUTPUT INSERTED.AcrescentadoId VALUES (@id, @dia, CAST(@hora AS TIME(0)), @nome, @rep, @por)`)).recordset[0];
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaCultosAcrescentados", registroId: novo.AcrescentadoId, acao: "INSERT", usuarioId: visao.membroId || null,
      dadosDepois: { congregacaoId: c.CongregacaoId, ...x } });
    return { status: 201, body: { sucesso: true, id: novo.AcrescentadoId } };
  });
}

// mudar ou tirar um acrescentado: o acrescentado de uma congregação fora do alcance é o mesmo que não existir
async function mudarAcrescentado(pool, visao, acrescentadoId, corpo, tirar) {
  const id = auth.idDeRota(acrescentadoId);
  if (!id) return recusa(400, "Culto inválido.");
  const atual = (await pool.request().input("id", sql.Int, id).query(`SELECT a.AcrescentadoId, a.CongregacaoId, a.DiaSemana, CONVERT(varchar(5), a.Hora, 108) AS Hora,
    a.Nome, a.Repete, c.Nome AS CongNome, c.Ativa FROM EstruturaCultosAcrescentados a JOIN Congregacoes c ON c.CongregacaoId = a.CongregacaoId
    WHERE a.AcrescentadoId = @id AND a.Ativo = 1`)).recordset[0];
  if (!atual || !atual.Ativa || !auth.estaNoEscopo(visao, atual.CongNome)) return recusa(404, "Culto não encontrado.");
  const x = tirar ? null : A.validarAcrescentado(corpo);
  if (x && x.erro) return recusa(400, x.erro);
  return naTransacao(pool, async (t) => {
    const rq = new sql.Request(t).input("id", sql.Int, id).input("por", sql.Int, visao.membroId || null);
    const r = tirar
      ? await rq.query(`UPDATE EstruturaCultosAcrescentados SET Ativo = 0, TiradoEm = SYSUTCDATETIME(), TiradoPor = @por WHERE AcrescentadoId = @id AND Ativo = 1`)
      : await rq.input("dia", sql.TinyInt, x.dia).input("hora", sql.VarChar(5), x.hora).input("nome", sql.NVarChar(80), x.nome).input("rep", sql.NVarChar(6), x.repete)
        .query(`UPDATE EstruturaCultosAcrescentados SET DiaSemana = @dia, Hora = CAST(@hora AS TIME(0)), Nome = @nome, Repete = @rep, AlteradoEm = SYSUTCDATETIME(),
          AlteradoPor = @por WHERE AcrescentadoId = @id AND Ativo = 1`);
    if (!r.rowsAffected || !r.rowsAffected[0]) return recusa(404, "Culto não encontrado.");
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaCultosAcrescentados", registroId: id, acao: tirar ? "DELETE" : "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { dia: Number(atual.DiaSemana), hora: atual.Hora, nome: atual.Nome, repete: atual.Repete }, dadosDepois: x || { ativo: false } });
    return { status: 200, body: { sucesso: true } };
  });
}

// ---------- a área acompanha (r33CultosArea): por congregação, os acrescentados e as mudanças do padrão ----------
async function cultosDaArea(pool, visao, areaIdRota) {
  const areaId = auth.idDeRota(areaIdRota);
  if (!areaId) return null;
  const a = (await pool.request().input("id", sql.Int, areaId).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @id`)).recordset[0];
  if (!a) return null;
  const congs = (await pool.request().input("id", sql.Int, areaId).query(`SELECT CongregacaoId, Nome, Numero FROM Congregacoes WHERE AreaId = @id AND Ativa = 1`)).recordset;
  if (!areaNoEscopo(visao, congs)) return null;
  const [acresc, pedidos] = await Promise.all([
    pool.request().input("id", sql.Int, areaId).query(`SELECT a.CongregacaoId, COUNT(*) AS Quantos FROM EstruturaCultosAcrescentados a
      JOIN Congregacoes c ON c.CongregacaoId = a.CongregacaoId WHERE c.AreaId = @id AND c.Ativa = 1 AND a.Ativo = 1 GROUP BY a.CongregacaoId`),
    pool.request().input("id", sql.Int, areaId).query(`SELECT p.PedidoId, p.CongregacaoId, p.Estado, p.OQue, p.CultoTexto, CONVERT(varchar(5), p.NovaHora, 108) AS NovaHora,
      p.NovoDia, p.Domingo, p.NovoNome, p.RespondidoEm FROM EstruturaAgendaPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId
      WHERE c.AreaId = @id AND c.Ativa = 1 AND p.Estado IN (N'PENDENTE', N'ACEITO')`)
  ]);
  const nAcresc = new Map(acresc.recordset.map((x) => [x.CongregacaoId, num(x.Quantos)]));
  const porCong = new Map();
  for (const p of pedidos.recordset) {
    const l = porCong.get(p.CongregacaoId) || { pendentes: 0, aceito: null, aceitoEm: "" };
    if (p.Estado === "PENDENTE") l.pendentes++;
    else if (String(quando(p.RespondidoEm)) > l.aceitoEm) {
      const dia = String(p.CultoTexto || "").split(/[,·]/)[0].trim().toLowerCase();
      const x = { oQue: p.OQue, novaHora: p.NovaHora, novoDia: p.NovoDia === null || p.NovoDia === undefined ? null : Number(p.NovoDia), domingo: p.Domingo, novoNome: p.NovoNome };
      l.aceito = x.oQue === "HORA" ? `aceito: ${dia}, ${A.horaBr(x.novaHora)}` : `aceito: ${A.resumoDoPedido(x)}`;
      l.aceitoEm = String(quando(p.RespondidoEm));
    }
    porCong.set(p.CongregacaoId, l);
  }
  const lista = congs.map((c) => {
    const l = porCong.get(c.CongregacaoId) || { pendentes: 0, aceito: null };
    return { id: c.CongregacaoId, nome: c.Nome, numero: c.Numero === null || c.Numero === undefined ? null : Number(c.Numero), acrescentados: nAcresc.get(c.CongregacaoId) || 0,
      pendentes: l.pendentes, aceito: l.aceito };
  }).sort((x, y) => (x.numero ?? 99999) - (y.numero ?? 99999) || String(x.nome).localeCompare(String(y.nome), "pt-BR"));
  return { area: { id: a.AreaId, nome: a.Nome }, congregacoes: lista };
}

// ---------- a Geral: a agenda padrão (r34Padrao), os domingos (r35AgGeral) e as ceias gerais (r36AgGeral) ----------
async function contarIgrejas(pool) {
  const r = (await pool.request().query(`SELECT COUNT(*) AS Total, SUM(CASE WHEN Numero = 1 OR Slug = N'sede' THEN 1 ELSE 0 END) AS Sede FROM Congregacoes WHERE Ativa = 1`)).recordset[0] || {};
  const sede = num(r.Sede) > 0;
  return { sede, congregacoes: num(r.Total) - (sede ? 1 : 0) };
}

async function agendaPadrao(pool, hoje) {
  const [versoes, ceias, pend, igrejas, regra] = await Promise.all([
    lerVersoes(pool, hoje, { rascunho: true, ultima: true }),
    lerCeias(pool, hoje),
    pool.request().query(`SELECT (SELECT COUNT(*) FROM EstruturaAgendaPedidos WHERE Estado = N'PENDENTE') +
      (SELECT COUNT(*) FROM EstruturaEnderecoPedidos WHERE Estado = N'PENDENTE') AS N`),
    contarIgrejas(pool),
    regraDb.lerRegra(pool)
  ]);
  const editando = versoes.rascunho || versoes.ultima;
  const mudancas = versoes.rascunho ? A.mudancasDoRascunho(versoes.rascunho, versoes.ultima) : [];
  const porChave = new Map();
  for (const m of mudancas) if (m.chave && !porChave.has(m.chave)) porChave.set(m.chave, m);
  const semana = editando ? [...editando.cultos].sort((a, b) => a.dia - b.dia || String(a.hora).localeCompare(String(b.hora)))
    .map((c) => ({ ...c, mudanca: porChave.get(c.chave) || null })) : [];
  // como fica nos próximos meses, nas congregações: a agenda que se está montando, como se valesse já
  const previa = editando ? [{ ...editando, valeDesde: hoje }] : [];
  const comoFica = proximosMeses({ versoes: previa, ceias, mudancas: [], ehSede: false }, hoje, 3);
  return {
    rascunho: !!versoes.rascunho,
    semana,
    domingos: editando ? editando.domingos : {},
    mudancas,
    ultimaMandada: versoes.ultima ? { versaoId: versoes.ultima.versaoId, valeDesde: versoes.ultima.valeDesde, mandadaEm: versoes.ultima.mandadaEm } : null,
    valeDesde: A.proximoDomingo(hoje),
    pedidos: num(pend.recordset[0] && pend.recordset[0].N),
    igrejas,
    ceias,
    regra: regraDb.regraParaTela(regra),
    comoFica
  };
}

// o rascunho: se não há, nasce como cópia da última mandada (com as mesmas chaves dos cultos). Dois ao mesmo tempo: o segundo espera e vê o primeiro.
async function garantirRascunho(t, por) {
  const r = (await new sql.Request(t).query(`SELECT VersaoId FROM EstruturaAgendaVersoes WITH (UPDLOCK, HOLDLOCK) WHERE Estado = N'RASCUNHO'`)).recordset[0];
  if (r) return r.VersaoId;
  const novo = (await new sql.Request(t).input("por", sql.Int, por)
    .query(`INSERT INTO EstruturaAgendaVersoes (Estado, CriadaPor) OUTPUT INSERTED.VersaoId VALUES (N'RASCUNHO', @por)`)).recordset[0].VersaoId;
  await new sql.Request(t).input("novo", sql.Int, novo).query(`
    INSERT INTO EstruturaAgendaCultos (VersaoId, Chave, DiaSemana, Hora, Nome, ParaQuem, PorDomingo)
      SELECT @novo, Chave, DiaSemana, Hora, Nome, ParaQuem, PorDomingo FROM EstruturaAgendaCultos
      WHERE VersaoId = (SELECT MAX(VersaoId) FROM EstruturaAgendaVersoes WHERE Estado = N'MANDADA');
    INSERT INTO EstruturaAgendaDomingos (VersaoId, Qual, NomeSede, NomeCong, TardeHora, TardeNome)
      SELECT @novo, Qual, NomeSede, NomeCong, TardeHora, TardeNome FROM EstruturaAgendaDomingos
      WHERE VersaoId = (SELECT MAX(VersaoId) FROM EstruturaAgendaVersoes WHERE Estado = N'MANDADA');`);
  return novo;
}
async function noRascunho(pool, visao, fn) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await naTransacao(pool, async (t) => fn(t, await garantirRascunho(t, visao.membroId || null)));
    } catch (e) {
      // dois rascunhos nascendo juntos: o índice único barra o segundo, que tenta de novo e encontra o primeiro
      if (tentativa === 1 && e && (e.number === 2601 || e.number === 2627) && /UX_EstruturaAgendaVersoes_Rascunho/.test(String(e.message))) continue;
      throw e;
    }
  }
}

// um culto do padrão, no rascunho: novo (sem chave) ou mudado (com a chave); o "muda a cada domingo" é de um só
async function salvarCulto(pool, visao, corpo) {
  const x = A.validarCulto(corpo);
  if (x.erro) return recusa(400, x.erro);
  const chave = corpo.chave === undefined || corpo.chave === null ? null : corpo.chave;
  if (chave !== null && !chaveValida(chave)) return recusa(400, "Pedido inválido.");
  return noRascunho(pool, visao, async (t, versaoId) => {
    const rq = () => new sql.Request(t).input("v", sql.Int, versaoId).input("dia", sql.TinyInt, x.dia).input("hora", sql.VarChar(5), x.hora)
      .input("nome", sql.NVarChar(80), x.nome).input("quem", sql.NVarChar(6), x.paraQuem).input("pd", sql.Bit, x.porDomingo);
    if (x.porDomingo) await new sql.Request(t).input("v", sql.Int, versaoId).input("chave", sql.UniqueIdentifier, chave)
      .query(`UPDATE EstruturaAgendaCultos SET PorDomingo = 0 WHERE VersaoId = @v AND PorDomingo = 1 AND (@chave IS NULL OR Chave <> @chave)`);
    let antes = null;
    let feita;
    if (chave) {
      antes = (await new sql.Request(t).input("v", sql.Int, versaoId).input("chave", sql.UniqueIdentifier, chave).query(`SELECT DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora,
        Nome, ParaQuem, PorDomingo FROM EstruturaAgendaCultos WITH (UPDLOCK) WHERE VersaoId = @v AND Chave = @chave`)).recordset[0];
      if (!antes) return recusa(404, "Culto não encontrado na agenda.");
      await rq().input("chave", sql.UniqueIdentifier, chave).query(`UPDATE EstruturaAgendaCultos SET DiaSemana = @dia, Hora = CAST(@hora AS TIME(0)), Nome = @nome, ParaQuem = @quem,
        PorDomingo = @pd WHERE VersaoId = @v AND Chave = @chave`);
      feita = chave.toLowerCase();
    } else {
      const novo = (await rq().query(`INSERT INTO EstruturaAgendaCultos (VersaoId, Chave, DiaSemana, Hora, Nome, ParaQuem, PorDomingo)
        OUTPUT CONVERT(char(36), INSERTED.Chave) AS Chave VALUES (@v, NEWID(), @dia, CAST(@hora AS TIME(0)), @nome, @quem, @pd)`)).recordset[0];
      feita = String(novo.Chave).toLowerCase();
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAgendaCultos", registroId: versaoId, acao: chave ? "UPDATE" : "INSERT", usuarioId: visao.membroId || null,
      dadosAntes: antes ? { chave, dia: Number(antes.DiaSemana), hora: antes.Hora, nome: antes.Nome, paraQuem: antes.ParaQuem, porDomingo: !!antes.PorDomingo } : null,
      dadosDepois: { chave: feita, ...x } });
    return { status: chave ? 200 : 201, body: { sucesso: true, chave: feita } };
  });
}

async function tirarCulto(pool, visao, corpo) {
  if (!corpo || !chaveValida(corpo.chave)) return recusa(400, "Pedido inválido.");
  return noRascunho(pool, visao, async (t, versaoId) => {
    const r = await new sql.Request(t).input("v", sql.Int, versaoId).input("chave", sql.UniqueIdentifier, corpo.chave)
      .query(`DELETE FROM EstruturaAgendaCultos OUTPUT DELETED.Nome, DELETED.DiaSemana WHERE VersaoId = @v AND Chave = @chave`);
    if (!r.recordset.length) return recusa(404, "Culto não encontrado na agenda.");
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAgendaCultos", registroId: versaoId, acao: "DELETE", usuarioId: visao.membroId || null,
      dadosAntes: { chave: corpo.chave, nome: r.recordset[0].Nome, dia: Number(r.recordset[0].DiaSemana) } });
    return { status: 200, body: { sucesso: true } };
  });
}

// os tipos dos domingos, no rascunho ("Guardar no rascunho da agenda")
async function salvarDomingos(pool, visao, corpo) {
  const x = A.validarDomingos(corpo);
  if (x.erro) return recusa(400, x.erro);
  return noRascunho(pool, visao, async (t, versaoId) => {
    for (const d of x.domingos) {
      await new sql.Request(t).input("v", sql.Int, versaoId).input("q", sql.NVarChar(6), d.qual).input("sede", sql.NVarChar(80), d.sede).input("cong", sql.NVarChar(80), d.cong)
        .input("th", sql.VarChar(5), d.tardeHora).input("tn", sql.NVarChar(80), d.tardeNome).query(`
        UPDATE EstruturaAgendaDomingos SET NomeSede = @sede, NomeCong = @cong, TardeHora = CAST(@th AS TIME(0)), TardeNome = @tn WHERE VersaoId = @v AND Qual = @q;
        IF @@ROWCOUNT = 0 INSERT INTO EstruturaAgendaDomingos (VersaoId, Qual, NomeSede, NomeCong, TardeHora, TardeNome) VALUES (@v, @q, @sede, @cong, CAST(@th AS TIME(0)), @tn);`);
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAgendaDomingos", registroId: versaoId, acao: "UPDATE", usuarioId: visao.membroId || null, dadosDepois: x });
    return { status: 200, body: { sucesso: true } };
  });
}

// "Mandar": o rascunho vira a agenda que vale a partir do próximo domingo; sem mudança, não manda
async function mandar(pool, visao, hoje) {
  return naTransacao(pool, async (t) => {
    const r = (await new sql.Request(t).query(`SELECT VersaoId FROM EstruturaAgendaVersoes WITH (UPDLOCK, HOLDLOCK) WHERE Estado = N'RASCUNHO'`)).recordset[0];
    if (!r) return recusa(409, "Não há mudança para mandar.");
    const ler = async (versaoId) => {
      if (!versaoId) return null;
      const cultos = (await new sql.Request(t).input("v", sql.Int, versaoId).query(`SELECT CONVERT(char(36), Chave) AS Chave, DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora,
        Nome, ParaQuem, PorDomingo FROM EstruturaAgendaCultos WHERE VersaoId = @v`)).recordset
        .map((c) => ({ chave: String(c.Chave).toLowerCase(), dia: Number(c.DiaSemana), hora: c.Hora, nome: c.Nome, paraQuem: c.ParaQuem, porDomingo: !!c.PorDomingo }));
      const domingos = {};
      for (const d of (await new sql.Request(t).input("v", sql.Int, versaoId).query(`SELECT Qual, NomeSede, NomeCong, CONVERT(varchar(5), TardeHora, 108) AS TardeHora, TardeNome
        FROM EstruturaAgendaDomingos WHERE VersaoId = @v`)).recordset) domingos[d.Qual] = { sede: d.NomeSede, cong: d.NomeCong, tardeHora: d.TardeHora || null, tardeNome: d.TardeNome || null };
      return { cultos, domingos };
    };
    const rasc = await ler(r.VersaoId);
    if (!rasc.cultos.length) return recusa(409, "A agenda precisa de pelo menos um culto.");
    const ult = (await new sql.Request(t).query(`SELECT MAX(VersaoId) AS Id FROM EstruturaAgendaVersoes WHERE Estado = N'MANDADA'`)).recordset[0];
    const ultima = await ler(ult && ult.Id);
    const mudancas = A.mudancasDoRascunho(rasc, ultima);
    if (!mudancas.length) return recusa(409, "Não há mudança para mandar.");
    const vale = A.proximoDomingo(hoje);
    await new sql.Request(t).input("id", sql.Int, r.VersaoId).input("vale", sql.Date, vale).input("por", sql.Int, visao.membroId || null)
      .query(`UPDATE EstruturaAgendaVersoes SET Estado = N'MANDADA', ValeDesde = @vale, MandadaEm = SYSUTCDATETIME(), MandadaPor = @por WHERE VersaoId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAgendaVersoes", registroId: r.VersaoId, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosDepois: { estado: "MANDADA", valeDesde: vale, mudancas: mudancas.map((m) => m.texto) } });
    return { status: 200, body: { sucesso: true, versaoId: r.VersaoId, valeDesde: vale, mudancas: mudancas.length } };
  });
}

// as ceias gerais: marcar (ou mudar) e desmarcar; o dia já marcado não se repete. Mudar uma que a regra gerou marca "movida": a troca de regra não mexe nela
async function marcarCeia(pool, visao, corpo, hoje) {
  const x = A.validarCeia(corpo, hoje);
  if (x.erro) return recusa(400, x.erro);
  const ceiaId = corpo.ceiaId === undefined || corpo.ceiaId === null ? null : auth.idDeRota(corpo.ceiaId);
  if (corpo.ceiaId !== undefined && corpo.ceiaId !== null && !ceiaId) return recusa(400, "Pedido inválido.");
  try {
    return await naTransacao(pool, async (t) => {
      // a mesma trava da regra das ceias gerais: a troca de regra e a rotina não geram uma data no mês que a Geral está marcando à mão
      if (!(await regraDb.travarCeias(t))) return recusa(409, regraDb.OCUPADO);
      const rq = () => new sql.Request(t).input("sab", sql.Date, x.sabado).input("hora", sql.VarChar(5), x.hora).input("onde", sql.NVarChar(80), x.onde)
        .input("por", sql.Int, visao.membroId || null);
      let id = ceiaId;
      let antes = null;
      if (ceiaId) {
        antes = (await new sql.Request(t).input("id", sql.Int, ceiaId).query(`SELECT Sabado, CONVERT(varchar(5), Hora, 108) AS Hora, Onde FROM EstruturaCeiasGerais WITH (UPDLOCK)
          WHERE CeiaId = @id AND Ativa = 1`)).recordset[0];
        if (!antes) return recusa(404, "Ceia geral não encontrada.");
        await rq().input("id", sql.Int, ceiaId).query(`UPDATE EstruturaCeiasGerais SET Sabado = @sab, Hora = CAST(@hora AS TIME(0)), Onde = @onde, AlteradaEm = SYSUTCDATETIME(),
          AlteradaPor = @por, MovidaEm = CASE WHEN RegraId IS NULL THEN NULL ELSE SYSUTCDATETIME() END WHERE CeiaId = @id`);
      } else {
        id = (await rq().query(`INSERT INTO EstruturaCeiasGerais (Sabado, Hora, Onde, CriadaPor) OUTPUT INSERTED.CeiaId VALUES (@sab, CAST(@hora AS TIME(0)), @onde, @por)`)).recordset[0].CeiaId;
      }
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaCeiasGerais", registroId: id, acao: ceiaId ? "UPDATE" : "INSERT", usuarioId: visao.membroId || null,
        dadosAntes: antes ? { sabado: iso(antes.Sabado), hora: antes.Hora, onde: antes.Onde } : null, dadosDepois: x });
      return { status: ceiaId ? 200 : 201, body: { sucesso: true, ceiaId: id, domingo: R.domingoSemCeiaLocal(x.sabado) } };
    });
  } catch (e) {
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, "Já há uma ceia geral marcada nesse dia.");
    throw e;
  }
}
async function desmarcarCeia(pool, visao, corpo) {
  const id = corpo ? auth.idDeRota(corpo.ceiaId) : null;
  if (!id) return recusa(400, "Pedido inválido.");
  return naTransacao(pool, async (t) => {
    const r = await new sql.Request(t).input("id", sql.Int, id).input("por", sql.Int, visao.membroId || null).query(`UPDATE EstruturaCeiasGerais SET Ativa = 0,
      DesmarcadaEm = SYSUTCDATETIME(), DesmarcadaPor = @por OUTPUT DELETED.Sabado WHERE CeiaId = @id AND Ativa = 1`);
    if (!r.recordset.length) return recusa(404, "Ceia geral não encontrada.");
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaCeiasGerais", registroId: id, acao: "DELETE", usuarioId: visao.membroId || null,
      dadosAntes: { sabado: iso(r.recordset[0].Sabado) } });
    return { status: 200, body: { sucesso: true } };
  });
}

// ---------- os pedidos de mudança, para a Geral (r34Pedidos) ----------
// o cargo de quem pediu naquela congregação ("dirigente", "2º secretário"), para um pedido `p` (PedidoPor, CongregacaoId) e o @hoje
const CARGO_DE_QUEM_PEDIU = `OUTER APPLY (SELECT TOP 1 CASE WHEN ec.Posicoes > 1 THEN CONCAT(em.Posicao, N'º ', LOWER(ec.Nome)) ELSE LOWER(ec.Nome) END AS Rotulo
        FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
        WHERE em.MembroId = p.PedidoPor AND em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = p.CongregacaoId AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje
        ORDER BY ec.Ordem) cargo`;
async function pedidosDaGeral(pool, hoje) {
  const [pend, acresc] = await Promise.all([
    pool.request().input("hoje", sql.Date, hoje).query(`
      SELECT p.PedidoId, p.CongregacaoId, c.Nome AS CongNome, c.Numero, a.Nome AS AreaNome, p.CultoTexto, p.OQue, CONVERT(varchar(5), p.NovaHora, 108) AS NovaHora, p.NovoDia,
        p.Domingo, p.NovoNome, p.EraNome, p.Motivo, p.PedidoEm, m.Nome AS PorNome, m.CargoMinisterial AS PorMinisterial, cargo.Rotulo AS PorCargo
      FROM EstruturaAgendaPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId LEFT JOIN Areas a ON a.AreaId = c.AreaId
      LEFT JOIN MembroReferencia m ON m.MembroId = p.PedidoPor
      ${CARGO_DE_QUEM_PEDIU}
      WHERE p.Estado = N'PENDENTE' ORDER BY p.PedidoEm, p.PedidoId`),
    pool.request().input("desde", sql.Date, A.somaDias(hoje, -7)).query(`
      SELECT TOP 50 x.AcrescentadoId, x.DiaSemana, CONVERT(varchar(5), x.Hora, 108) AS Hora, x.Nome, x.CriadoEm, c.Nome AS CongNome, ar.Nome AS AreaNome
      FROM EstruturaCultosAcrescentados x JOIN Congregacoes c ON c.CongregacaoId = x.CongregacaoId LEFT JOIN Areas ar ON ar.AreaId = c.AreaId
      WHERE x.Ativo = 1 AND x.CriadoEm >= @desde ORDER BY x.CriadoEm DESC, x.AcrescentadoId DESC`)
  ]);
  return {
    pedidos: pend.recordset.map((p) => {
      const x = { oQue: p.OQue, novaHora: p.NovaHora || null, novoDia: p.NovoDia === null || p.NovoDia === undefined ? null : Number(p.NovoDia), domingo: p.Domingo || null, novoNome: p.NovoNome || null };
      return { id: p.PedidoId, congregacao: { id: p.CongregacaoId, nome: p.CongNome, numero: p.Numero === null || p.Numero === undefined ? null : Number(p.Numero) },
        area: p.AreaNome || null, doPadrao: p.CultoTexto, ...x, eraNome: p.EraNome || null, resumo: A.resumoDoPedido(x), motivo: p.Motivo,
        pedidoPor: p.PorNome ? regras.nomeComTitulo(p.PorNome, p.PorMinisterial) : null, papel: p.PorCargo || null, pedidoEm: quando(p.PedidoEm) };
    }),
    acrescentadosDaSemana: acresc.recordset.map((x) => ({ id: x.AcrescentadoId, congregacao: x.CongNome, area: x.AreaNome || null, dia: Number(x.DiaSemana), hora: x.Hora, nome: x.Nome,
      criadoEm: iso(x.CriadoEm) }))
  };
}

// a Geral aceita ou recusa (recusar pede o motivo, que a secretaria da congregação vê)
async function responder(pool, visao, pedidoIdRota, corpo) {
  const id = auth.idDeRota(pedidoIdRota);
  if (!id || !corpo || typeof corpo.aceitar !== "boolean") return recusa(400, "Pedido inválido.");
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim() : "";
  if (!corpo.aceitar && (!motivo || motivo.length > 500)) return recusa(400, "Escreva o motivo da recusa (até 500 letras): a secretaria da congregação vê.");
  // o que vai no aviso não muda depois do pedido; lido antes, fora da transação: nela, a trava do pedido vem sem a da congregação (o fechamento trava na ordem contrária)
  const aviso = (await pool.request().input("id", sql.Int, id).query(`SELECT p.PedidoId, p.PedidoPor, p.CultoTexto, c.Nome AS CongNome
    FROM EstruturaAgendaPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId WHERE p.PedidoId = @id`)).recordset[0];
  const r = await naTransacao(pool, async (t) => {
    const p = (await new sql.Request(t).input("id", sql.Int, id).query(`SELECT PedidoId, Estado, CongregacaoId FROM EstruturaAgendaPedidos WITH (UPDLOCK, HOLDLOCK)
      WHERE PedidoId = @id`)).recordset[0];
    if (!p) return recusa(404, "Pedido não encontrado.");
    if (p.Estado !== "PENDENTE") return recusa(409, "Este pedido já foi respondido.");
    const estado = corpo.aceitar ? "ACEITO" : "RECUSADO";
    await new sql.Request(t).input("id", sql.Int, id).input("estado", sql.NVarChar(10), estado).input("por", sql.Int, visao.membroId || null)
      .input("motivo", sql.NVarChar(500), corpo.aceitar ? null : motivo)
      .query(`UPDATE EstruturaAgendaPedidos SET Estado = @estado, RespondidoEm = SYSUTCDATETIME(), RespondidoPor = @por, MotivoRecusa = @motivo WHERE PedidoId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaAgendaPedidos", registroId: id, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { estado: "PENDENTE" }, dadosDepois: { estado, motivoRecusa: corpo.aceitar ? null : motivo } });
    return { status: 200, body: { sucesso: true, estado } };
  });
  if (!r.erro) await avisos.pedidoRespondido(pool, { ...aviso, Tabela: "EstruturaAgendaPedidos", RespondidoPor: visao.membroId }, corpo.aceitar, motivo);
  return r;
}

// ---------- a agenda de várias igrejas de uma vez (F2: o site, o hash da agenda pública e a ficha leem a MESMA fonte) ----------
// `igrejas`: [{ id, nome, ehSede }]. Lê as versões mandadas, as ceias e, das igrejas pedidas, as mudanças aceitas, os acrescentados e os pontos, uma
// consulta de cada (nada por igreja). Devolve um Map id -> { texto, cultos }: o texto do site (null sem agenda mandada valendo) e as linhas da ficha.
async function agendaDasIgrejas(pool, igrejas, hoje) {
  const lista = (igrejas || []).filter((i) => Number.isInteger(Number(i.id)) && Number(i.id) > 0);
  const saida = new Map();
  if (!lista.length) return saida;
  const ids = JSON.stringify(lista.map((i) => Number(i.id)));
  const NAS = "CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))";
  const [versoes, ceias, mudancas, acrescentados, pontos] = await Promise.all([
    lerVersoes(pool, hoje),
    lerCeias(pool, A.somaDias(hoje, -1)),
    pool.request().input("ids", sql.NVarChar(sql.MAX), ids).query(`${SELECT_MUDANCA} WHERE Estado = N'ACEITO' AND ${NAS}`),
    pool.request().input("ids", sql.NVarChar(sql.MAX), ids).query(`SELECT CongregacaoId, DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora, Nome, Repete
      FROM EstruturaCultosAcrescentados WHERE Ativo = 1 AND ${NAS}`),
    pool.request().input("ids", sql.NVarChar(sql.MAX), ids).query(`SELECT CongregacaoMaeId AS CongregacaoId, Bairro, DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora
      FROM ExtensoesTenda WHERE Ativa = 1 AND EmancipadaEm IS NULL AND CongregacaoMaeId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`)
  ]);
  const dados = {
    versoes: versoes.mandadas, ceias, igrejas: lista,
    mudancas: mudancas.recordset.map(mapearMudanca),
    acrescentados: acrescentados.recordset.map((a) => ({ congregacaoId: a.CongregacaoId, dia: Number(a.DiaSemana), hora: a.Hora, nome: a.Nome, repete: a.Repete })),
    pontos: pontos.recordset.map((e) => ({ congregacaoId: e.CongregacaoId, bairro: e.Bairro || null, dia: e.DiaSemana === null || e.DiaSemana === undefined ? null : Number(e.DiaSemana), hora: e.Hora || null }))
  };
  const textos = A.textosDasIgrejas(dados, hoje);
  for (const ig of lista) {
    const id = Number(ig.id);
    const ctx = { versoes: dados.versoes, ceias, ehSede: !!ig.ehSede, mudancas: dados.mudancas.filter((m) => m.congregacaoId === id),
      acrescentados: dados.acrescentados.filter((a) => a.congregacaoId === id) };
    saida.set(id, { texto: textos.get(id) ?? null, cultos: A.cultosDaFicha(ctx, hoje) });
  }
  return saida;
}

module.exports = {
  lerVersoes, lerCeias, cultosDaCongregacao, conferir, pedir, acrescentar, mudarAcrescentado, cultosDaArea,
  agendaPadrao, salvarCulto, tirarCulto, salvarDomingos, mandar, marcarCeia, desmarcarCeia, pedidosDaGeral, responder,
  lerCongregacao, naTransacao, ehSede, proximosMeses, agendaDasIgrejas, formEndereco,
  gravarEndereco, CARGO_DE_QUEM_PEDIU
};
