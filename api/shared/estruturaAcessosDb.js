// shared/estruturaAcessosDb.js (FASE 10, módulo 3, F6b, 08/12/2026) — OS ACESSOS DOS CARGOS (r36-varios: os de Vila Nova, pelo dirigente, e os da Área 2,
// pelo pastor de área; a Geral escolhe a área e abre a congregação).
//
// O acesso vem com o cargo e vale desde o aceite do termo de posse (shared/acessoPeloCargo.js). Esta leitura mostra, cargo por cargo do lugar, quem está
// no cargo e como está o acesso: "valendo" (o termo aceito), "esperando o termo" (posto, sem o aceite: com "Lembrar") ou "vago" (com "Escolher", para quem
// pode pôr). Cada cargo vale no nível dele, e um não alarga o outro: quem tem cargo noutro lugar aparece marcado ("+1 na área"), para não haver surpresa.
// Depois dos cargos, "Sem cargo": o acesso que a Geral deu, a exceção (F6c, shared/estruturaSemCargoDb.js), "dado pela Geral" até a data dele.
// A área vê as suas congregações em números (com acesso, esperando, vagos e o que olhar), a diretoria dela e quem tem cargo em dois níveis.
// O lugar vem de shared/estruturaDb.lugaresDoNivel (o mesmo recorte do painel): o que está fora do alcance e o que não existe dão null (a rota: 404).
// Os 90 dias de membro não aparecem aqui: a posse já recusa quem não tem (shared/estrutura.recusaDoTempo).
const auth = require("./auth");
const { sql } = require("./db");
const regras = require("./estrutura");
const { lugaresDoNivel } = require("./estruturaDb");
const { criarNotificacao } = require("./notificacoes");
const { enviarCanaisNotificacao } = require("./notificacaoMotor");

const REGRA_LEMBRETE = "TERMO_POSSE_LEMBRETE"; // migração 431
const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const anoDe = (hoje) => Number(String(hoje).slice(0, 4));
const minuscula = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);

async function lerCargos(pool) {
  const r = await pool.request().query(`SELECT CargoId, Nome, Nivel, Posicoes, Ordem, Cobrado FROM EstruturaCargos WHERE Ativo = 1`);
  const cargos = { CONGREGACAO: [], AREA: [], GERAL: [] };
  for (const c of r.recordset) {
    if (cargos[c.Nivel]) cargos[c.Nivel].push({ cargoId: Number(c.CargoId), nome: c.Nome, posicoes: Number(c.Posicoes), ordem: Number(c.Ordem), cobrado: !!c.Cobrado });
  }
  return cargos;
}

// os mandatos dos lugares (deste ano, do anterior, para o "vago desde", e do ano que vem, já posto), com o termo de cada um. F6e (migração 433): o 2º que subiu a 1º vale pelo termo
// de 2º já aceito até aceitar o de 1º ("subiu de 2ª em 01/02", r36-varios; shared/acessoPeloCargo.js)
async function lerMandatos(pool, tipo, ids, hoje) {
  if (!ids.length) return [];
  const ano = anoDe(hoje);
  const r = await pool.request().input("tipo", sql.NVarChar(12), tipo).input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .input("anoDe", sql.SmallInt, ano - 1).input("anoAte", sql.SmallInt, ano + 1)
    .query(`SELECT em.MandatoId, em.CargoId, em.Posicao, em.EscopoId, em.MembroId, m.Nome, m.CargoMinisterial, em.Inicio, em.Fim, em.EncerradoEm, em.Motivo,
        em.PostoEm, t.TermoId, t.AceitoEm, em.PerfilCargoId, pc.Nome AS Perfil, em.SubiuDeMandatoId, m.Sexo, ts.AceitoEm AS AceitoAntes
      FROM EstruturaMandatos em JOIN MembroReferencia m ON m.MembroId = em.MembroId
      LEFT JOIN EstruturaCargos pc ON pc.CargoId = em.PerfilCargoId
      OUTER APPLY (SELECT TOP 1 x.TermoId, x.AceitoEm FROM EstruturaTermos x WHERE x.MandatoId = em.MandatoId ORDER BY x.TermoId DESC) t
      OUTER APPLY (SELECT MAX(y.AceitoEm) AS AceitoEm FROM EstruturaTermos y WHERE em.SubiuDeMandatoId IS NOT NULL AND y.MandatoId = em.SubiuDeMandatoId) ts
      WHERE em.EscopoTipo = @tipo AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND em.Ano BETWEEN @anoDe AND @anoAte`);
  return r.recordset.map((x) => ({ mandatoId: Number(x.MandatoId), cargoId: Number(x.CargoId), posicao: Number(x.Posicao), escopoId: Number(x.EscopoId),
    membroId: Number(x.MembroId), nome: x.Nome, cargoMinisterial: x.CargoMinisterial || null, inicio: iso(x.Inicio), fim: iso(x.Fim), encerradoEm: iso(x.EncerradoEm),
    motivo: x.Motivo || null, postoEm: iso(x.PostoEm), termoId: x.TermoId == null ? null : Number(x.TermoId), aceitoEm: iso(x.AceitoEm),
    perfilCargoId: x.PerfilCargoId == null ? null : Number(x.PerfilCargoId), perfil: x.Perfil || null,
    subiuDe: x.SubiuDeMandatoId == null ? null : Number(x.SubiuDeMandatoId), sexo: x.Sexo || null, aceitoAntes: iso(x.AceitoAntes) }));
}

// "1º tesoureiro de Liberdade", "pastor da Área 4", "presidente"
function cargoComLugar(o) {
  const rotulo = regras.rotuloDoCargo({ nome: o.cargo, posicoes: o.posicoes }, o.posicao);
  if (o.escopoTipo === "CONGREGACAO") return `${minuscula(rotulo)} de ${o.lugar}`;
  if (o.escopoTipo === "AREA") return `${minuscula(rotulo.replace(/\s+(de|da) área$/i, ""))} da ${o.lugar}`;
  return minuscula(rotulo);
}

// os cargos que valem hoje das pessoas, em qualquer lugar (o "+1 na área" e "com cargo em dois níveis"); só os da lista (o acesso sem cargo não é cargo)
async function cargosDasPessoas(pool, membroIds, hoje) {
  const porMembro = new Map();
  if (!membroIds.length) return porMembro;
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify([...new Set(membroIds)])).input("hoje", sql.Date, hoje)
    .query(`SELECT em.MandatoId, em.MembroId, em.Posicao, em.EscopoTipo, em.EscopoId, c.Nome AS Cargo, c.Posicoes, c.Ordem, cg.Nome AS Congregacao, a.Nome AS Area
      FROM EstruturaMandatos em JOIN EstruturaCargos c ON c.CargoId = em.CargoId
      LEFT JOIN Congregacoes cg ON em.EscopoTipo = N'CONGREGACAO' AND cg.CongregacaoId = em.EscopoId
      LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
      WHERE em.MembroId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje AND c.Ativo = 1`);
  for (const x of r.recordset) {
    const o = { mandatoId: Number(x.MandatoId), escopoTipo: x.EscopoTipo, escopoId: x.EscopoId == null ? null : Number(x.EscopoId), cargo: x.Cargo,
      posicoes: Number(x.Posicoes), posicao: Number(x.Posicao), ordem: Number(x.Ordem), lugar: x.EscopoTipo === "AREA" ? x.Area || "" : x.Congregacao || "" };
    const l = porMembro.get(Number(x.MembroId)) || [];
    l.push({ ...o, texto: cargoComLugar(o) });
    porMembro.set(Number(x.MembroId), l);
  }
  const NIVEL = { GLOBAL: 0, AREA: 1, CONGREGACAO: 2 };
  for (const l of porMembro.values()) l.sort((a, b) => NIVEL[a.escopoTipo] - NIVEL[b.escopoTipo] || a.ordem - b.ordem || a.mandatoId - b.mandatoId);
  return porMembro;
}

// as linhas de um lugar: cada cargo e posição, com quem está e a situação do acesso
function linhasDoLugar({ cargos, mandatos, lugarTipo, lugar, nomesDoLugar, visao, outros, hoje }) {
  const porId = new Map(mandatos.map((m) => [m.mandatoId, m]));
  const nivelDoCargo = lugarTipo === "AREA" ? "AREA" : "CONGREGACAO";
  const dir = regras.marcarQuemPreenche(regras.montarDiretoria(cargos, mandatos, hoje), cargos, auth.concessoesDaVisao(visao), nivelDoCargo, nomesDoLugar);
  const doCargo = dir.linhas.map((l) => {
    const base = { cargoId: l.cargoId, posicao: l.posicao, rotulo: l.rotulo, cobrado: l.cobrado, lugarTipo, lugarId: lugar.id, lugarNome: lugar.nome,
      ...(l.proximo ? { proximo: l.proximo } : {}) };
    if (l.vago) return { ...base, situacao: "vago", vagoDesde: l.vagoDesde || null, quemSaiu: l.quemSaiu || null, podePreencher: !!l.podePreencher };
    const m = porId.get(l.mandatoId) || {};
    const fora = (outros.get(l.membroId) || []).filter((o) => o.mandatoId !== l.mandatoId).map((o) => ({ nivel: o.escopoTipo, texto: o.texto }));
    // o 2º que subiu a 1º e ainda não aceitou o termo de 1º: "valendo · subiu de 2ª em 01/02" (r36-varios)
    const subiu = !m.aceitoEm && m.subiuDe && m.aceitoAntes ? { subiuEm: m.inicio, subiuDe: m.sexo === "F" ? "2ª" : "2º" } : {};
    return { ...base, situacao: m.aceitoEm || subiu.subiuEm ? "ok" : "termo", mandatoId: l.mandatoId, membroId: l.membroId, nome: l.nome, aceitoEm: m.aceitoEm || null,
      postoEm: m.postoEm || null, termoId: m.termoId || null, voce: l.membroId === visao.membroId, outros: fora, ...subiu };
  });
  // o acesso sem cargo que vale hoje (dado pela Geral; antes do aceite, "esperando o termo", com o "Lembrar")
  const semCargo = mandatos.filter((m) => m.perfilCargoId && regras.vigente(m, hoje)).sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"))
    .map((m) => ({ cargoId: m.perfilCargoId, posicao: 0, rotulo: "Sem cargo", cobrado: false, lugarTipo, lugarId: lugar.id, lugarNome: lugar.nome, semCargo: true,
      perfil: m.perfil, ate: m.fim, situacao: m.aceitoEm ? "geral" : "termo", mandatoId: m.mandatoId, membroId: m.membroId,
      nome: regras.nomeComTitulo(m.nome, m.cargoMinisterial), aceitoEm: m.aceitoEm || null, postoEm: m.postoEm || null, termoId: m.termoId || null,
      voce: m.membroId === visao.membroId, outros: [] }));
  return [...doCargo, ...semCargo];
}
const contar = (linhas) => ({
  ok: linhas.filter((l) => l.situacao === "ok").length,
  geral: linhas.filter((l) => l.situacao === "geral").length,
  termo: linhas.filter((l) => l.situacao === "termo").length,
  vagos: linhas.filter((l) => l.situacao === "vago" && l.cobrado).length
});

async function daCongregacao(pool, visao, lug, c, hoje) {
  const cargos = await lerCargos(pool);
  const mandatos = await lerMandatos(pool, "CONGREGACAO", [c.id], hoje);
  const outros = await cargosDasPessoas(pool, mandatos.map((m) => m.membroId), hoje);
  const linhas = linhasDoLugar({ cargos: cargos.CONGREGACAO, mandatos, lugarTipo: "CONGREGACAO", lugar: c, nomesDoLugar: [c.nome], visao, outros, hoje });
  const n = contar(linhas);
  return {
    tipo: "congregacao", nivel: lug.nivel,
    congregacao: { id: c.id, nome: c.nome, numero: c.numero, area: c.areaId ? { id: c.areaId, nome: c.areaNome } : null },
    numeros: { comAcesso: n.ok + n.geral, peloCargo: n.ok, semCargo: n.geral, esperando: n.termo, vagos: n.vagos },
    linhas
  };
}

// a situação da congregação para a área (o mais urgente primeiro): sem dirigente, um cargo vago, vários, quem não aceitou, em dia
function oQueOlhar(linhas) {
  const vagos = linhas.filter((l) => l.situacao === "vago" && l.cobrado);
  const dirigente = linhas.find((l) => l.rotulo === regras.CARGO_DIRIGENTE);
  if (dirigente && dirigente.situacao === "vago") return { texto: "sem dirigente: a área põe", tom: "verm" };
  if (vagos.length === 1) return { texto: `${vagos[0].rotulo.toLowerCase()} vago`, tom: "verm" };
  if (vagos.length > 1) return { texto: `${vagos.length} cargos vagos`, tom: "verm" };
  const termo = linhas.filter((l) => l.situacao === "termo").length;
  if (termo) return { texto: `${termo} sem aceitar o termo`, tom: "ouro" };
  return { texto: "em dia", tom: "verde" };
}

async function daArea(pool, visao, lug, area, hoje) {
  const congs = lug.congs.filter((c) => c.areaId === area.id);
  const cargos = await lerCargos(pool);
  const [mCongs, mArea] = await Promise.all([lerMandatos(pool, "CONGREGACAO", congs.map((c) => c.id), hoje), lerMandatos(pool, "AREA", [area.id], hoje)]);
  const outros = await cargosDasPessoas(pool, [...mCongs, ...mArea].map((m) => m.membroId), hoje);
  const congregacoes = congs.map((c) => {
    const linhas = linhasDoLugar({ cargos: cargos.CONGREGACAO, mandatos: mCongs.filter((m) => m.escopoId === c.id), lugarTipo: "CONGREGACAO", lugar: c,
      nomesDoLugar: [c.nome], visao, outros, hoje });
    const n = contar(linhas);
    return { id: c.id, nome: c.nome, numero: c.numero, comAcesso: n.ok + n.geral, esperando: n.termo, vagos: n.vagos, olhar: oQueOlhar(linhas), linhas };
  });
  const diretoria = linhasDoLugar({ cargos: cargos.AREA, mandatos: mArea, lugarTipo: "AREA", lugar: area, nomesDoLugar: congs.map((c) => c.nome), visao, outros, hoje });
  // quem tem cargo aqui (na área ou numa congregação dela) e também noutro nível
  const vistos = new Set();
  const doisNiveis = [];
  for (const l of [...diretoria, ...congregacoes.flatMap((c) => c.linhas)]) {
    if (l.situacao === "vago" || vistos.has(l.membroId)) continue;
    vistos.add(l.membroId);
    const todos = outros.get(l.membroId) || [];
    if (new Set(todos.map((o) => o.escopoTipo)).size < 2) continue;
    doisNiveis.push({ membroId: l.membroId, nome: l.nome, cargos: todos.map((o) => o.texto) });
  }
  doisNiveis.sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  const nd = contar(diretoria);
  const soma = (k) => congregacoes.reduce((s, c) => s + c[k], 0);
  return {
    tipo: "area", nivel: lug.nivel, area: { id: area.id, nome: area.nome, congregacoes: congs.length },
    // a Geral escolhe a área
    ...(lug.nivel === "geral" ? { areas: lug.areas.map((a) => ({ id: a.id, nome: a.nome })) } : {}),
    numeros: { comAcesso: soma("comAcesso") + nd.ok + nd.geral, esperando: soma("esperando") + nd.termo, vagos: soma("vagos") + nd.vagos, doisNiveis: doisNiveis.length },
    congregacoes: congregacoes.map(({ linhas, ...c }) => c),
    diretoria,
    doisNiveis
  };
}

// GET estrutura/acessos[?congregacao=|?area=]: sem lugar, o do nível de quem vê (o local, a primeira congregação; a área e a Geral, a primeira área).
// null: o lugar não existe ou está fora do alcance.
async function acessos(pool, visao, pedido, hoje) {
  const lug = await lugaresDoNivel(pool, visao);
  if (pedido.congregacao) {
    const c = lug.congs.find((x) => x.id === pedido.congregacao);
    return c ? daCongregacao(pool, visao, lug, c, hoje) : null;
  }
  if (pedido.area) {
    const a = lug.areas.find((x) => x.id === pedido.area);
    return a ? daArea(pool, visao, lug, a, hoje) : null;
  }
  if (lug.nivel !== "local" && lug.areas.length) return daArea(pool, visao, lug, lug.areas[0], hoje);
  return lug.congs.length ? daCongregacao(pool, visao, lug, lug.congs[0], hoje) : null;
}

// POST estrutura/lembrar/{mandatoId}: o aviso no sino de quem foi posto no cargo e ainda não aceitou o termo. Um por termo (lembrar de novo não repete).
async function lembrar(pool, visao, mandatoId, hoje) {
  const naoAchou = { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } };
  const m = (await pool.request().input("id", sql.Int, mandatoId).query(`
    SELECT em.MandatoId, em.MembroId, em.Posicao, em.EscopoTipo, em.EscopoId, em.Inicio, em.Fim, em.EncerradoEm, c.Nome AS Cargo, c.Posicoes, p.Nome, p.CargoMinisterial,
           em.PerfilCargoId,
           cg.Nome AS Congregacao, a.Nome AS Area, t.TermoId, t.AceitoEm
    FROM EstruturaMandatos em JOIN EstruturaCargos c ON c.CargoId = em.CargoId JOIN MembroReferencia p ON p.MembroId = em.MembroId
    LEFT JOIN Congregacoes cg ON em.EscopoTipo = N'CONGREGACAO' AND cg.CongregacaoId = em.EscopoId
    LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
    OUTER APPLY (SELECT TOP 1 x.TermoId, x.AceitoEm FROM EstruturaTermos x WHERE x.MandatoId = em.MandatoId ORDER BY x.TermoId DESC) t
    WHERE em.MandatoId = @id`)).recordset[0];
  if (!m) return naoAchou;
  // o alcance: o mesmo recorte da leitura (o que está fora recebe a mesma resposta do que não existe)
  const lug = await lugaresDoNivel(pool, visao);
  const alcanca = m.EscopoTipo === "CONGREGACAO" ? lug.congs.some((c) => c.id === Number(m.EscopoId))
    : m.EscopoTipo === "AREA" ? lug.areas.some((a) => a.id === Number(m.EscopoId)) : lug.nivel === "geral";
  if (!alcanca) return naoAchou;
  if (m.EncerradoEm || iso(m.Fim) < hoje) return { erro: { status: 409, body: { sucesso: false, mensagem: "Este cargo já acabou." } } };
  if (!m.TermoId) return { erro: { status: 409, body: { sucesso: false, mensagem: "Este cargo não tem termo de posse para aceitar." } } };
  if (m.AceitoEm) return { erro: { status: 409, body: { sucesso: false, mensagem: "O termo já foi aceito." } } };
  const nome = regras.nomeComTitulo(m.Nome, m.CargoMinisterial);
  const lugar = m.EscopoTipo === "AREA" ? m.Area || "" : m.Congregacao || "";
  const cargo = cargoComLugar({ escopoTipo: m.EscopoTipo, cargo: m.Cargo, posicoes: Number(m.Posicoes), posicao: Number(m.Posicao), lugar });
  const aviso = m.PerfilCargoId != null
    ? { titulo: "O seu termo espera o aceite",
      mensagem: `Falta aceitar o termo do acesso que a Secretaria Geral deu a você em ${lugar}. Abra o termo na Minha vida para ler e aceitar: o acesso começa no aceite.` }
    : { titulo: "O seu termo de posse espera o aceite",
      mensagem: `Falta aceitar o termo de posse de ${cargo}. Abra o termo na Minha vida para ler e aceitar: o acesso do cargo começa no aceite.` };
  const r = await criarNotificacao(pool, { regraChave: REGRA_LEMBRETE, destinatarioMembroId: Number(m.MembroId), ...aviso, categoria: "ESTRUTURA",
    referenciaTabela: "EstruturaTermos", referenciaId: Number(m.TermoId) });
  if (r.criada) {
    // o celular (se ela ligou os avisos); a falha do envio não desfaz o aviso do sino
    try { await enviarCanaisNotificacao(pool, { regraChave: REGRA_LEMBRETE, destinatarioMembroId: Number(m.MembroId), notificacaoId: r.notificacaoId, ...aviso, categoria: "ESTRUTURA" }); }
    catch (_) { /* o aviso no sino já está gravado */ }
  }
  return { status: 200, body: { sucesso: true, criada: r.criada, nome } };
}

module.exports = { acessos, lembrar, cargoComLugar, oQueOlhar };
