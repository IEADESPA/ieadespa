// shared/ministerioMenoresDb.js (v7.7 — Habilitação para Ministério com Menores)
//
// A camada de banco da regra pura de shared/ministerioMenores.js: reúne os fatos (cadastro, esteira da v5.7, Termo de Vistoria da v7.6, trilha de formação
// da v6.9, aceite da política, auto-denúncia), pede a decisão à regra e grava só o que ela decidiu. Nada aqui inventa regra.
//
// Os módulos de escala (escalas.js, voluntariadoDb.js, GestaoEscalas) e o de canais (canaisDb.js) chamam `aptidaoEmLote`/`aptosParaEquipe` de dentro de funções,
// com `require` sob demanda, para não criar ciclo entre os arquivos.
const { sql } = require("./db");
const { fecharTransacao } = require("./transacao");
const { registrarAuditoria } = require("./auditoria");
const mm = require("./ministerioMenores");
const vol = require("./voluntariado");
const trilhas = require("./trilhas");
const habMod = require("./habilitacaoVoluntarios");
const { hojeBrasilia } = require("./dataBrasilia");
const { lerPrazoDias, notificarAgora, isoInstante } = require("./canaisDb");
const { ordemPorNumero, porNumero } = require("./ordemCongregacoes");

const LIMITE_IN = 400;
const STATUS_ATIVOS = ["CONVIDADO", "ACEITO", "CONFIRMADO"];
const STATUS_ATIVOS_SQL = STATUS_ATIVOS.map((s) => `'${s}'`).join(",");
const AVISOS_AO_VOLUNTARIO_POR_DIA = 3;

function idsValidos(lista) { return [...new Set((lista || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]; }
function fatiar(lista, n) { const out = []; for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n)); return out; }
function listaIn(request, prefixo, valores, tipo = sql.Int) {
  return valores.map((v, i) => { request.input(`${prefixo}${i}`, tipo, v); return `@${prefixo}${i}`; }).join(",");
}
const numeroDoErro = (e) => e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number));
const duplicado = (e) => numeroDoErro(e) === 2627 || numeroDoErro(e) === 2601;
// DATE do banco vem como meia-noite UTC (a data é a do cadastro); instante (DATETIME2, em UTC) vira a data de Brasília.
const dataBr = (v) => (v instanceof Date ? hojeBrasilia(v) : mm.paraIso(v));
function chaveMensal(hoje) { const [a, m] = hoje.split("-").map(Number); return (a - 2000) * 12 + m; }

async function lerMembro(pool, membroId) {
  const r = await pool.request().input("id", sql.Int, membroId).query(`
    SELECT m.MembroId, m.Nome, m.Email, m.DataNascimento, m.DataAdmissao, m.Status, m.SituacaoMembro, m.CongregacaoId, c.Nome AS CongregacaoNome
    FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @id`);
  return r.recordset[0] || null;
}
const destinatarioDe = (m) => ({ membroId: m.MembroId, nome: m.Nome, email: m.Email });

// ---------------------------------------------------------------
// Prazos configuráveis
// ---------------------------------------------------------------

async function lerPrazos(pool) {
  const s = mm.SIGLAS_PRAZO;
  return {
    antecedentesDias: await lerPrazoDias(pool, s.antecedentesDias, mm.ANTECEDENTES_DIAS_PADRAO),
    treinamentoDias: await lerPrazoDias(pool, s.treinamentoDias, mm.TREINAMENTO_DIAS_PADRAO),
    fichaDias: await lerPrazoDias(pool, s.fichaDias, mm.FICHA_DIAS_PADRAO),
    adultosMinimos: await lerPrazoDias(pool, s.adultosMinimos, mm.ADULTOS_MINIMOS_PADRAO)
  };
}
async function lerPrazosFaixas(pool) {
  const out = {};
  for (const [codigo, f] of Object.entries(mm.FAIXAS)) out[codigo] = await lerPrazoDias(pool, f.sigla, f.padrao);
  return out;
}

// ---------------------------------------------------------------
// Os fatos de cada pessoa
// ---------------------------------------------------------------

function esteiraDe(h, hoje) {
  if (!h) return { existe: false };
  const validoAte = mm.paraIso(h.aptoValidoAte);
  let status;
  if (h.inaptoEm) status = "INAPTO";
  else if (!habMod.todasEtapasConcluidas(h)) status = "PENDENTE";
  else if (validoAte && hoje > validoAte) status = "VENCIDO";
  else status = "APTO";
  const prox = habMod.proximaEtapaPendente(h);
  return { existe: true, status, proximaEtapaTitulo: prox ? habMod.TITULO_ETAPA[prox] : null, validoAte };
}

// Treinamento pela trilha (v6.9) quando há requisito BLOQUEIA configurado para a habilitação; senão, a atestação da esteira (com validade).
function treinamentoDeTrilha(reqs, mapa, membroId) {
  const avs = reqs.map((r) => trilhas.avaliarRequisito({ requisito: r, melhor: trilhas.escolherMelhor(mapa.get(`${membroId}|${r.trilhaId}`) || []) }));
  const validades = avs.map((a) => a.validoAte).filter(Boolean).sort();
  if (avs.every((a) => a.ok)) return { modo: "TRILHA", situacao: "VIGENTE", validoAte: validades[0] || null };
  if (avs.some((a) => a.situacao === "VENCIDA")) return { modo: "TRILHA", situacao: "VENCIDA", validoAte: validades[0] || null };
  return { modo: "TRILHA", situacao: "AUSENTE", validoAte: null };
}

async function carregarFatos(pool, membroIds, { hoje = hojeBrasilia() } = {}) {
  const todos = idsValidos(membroIds);
  const fatos = new Map();
  for (const id of todos) {
    fatos.set(id, { membro: {}, esteira: { existe: false }, vistoria: null, treinamento: null, fichaEm: null, politicaVersaoAceita: null,
      politicaVersaoVigente: mm.POLITICA_VERSAO, autoDenunciaAberta: false, cadastroNacional: null, incidenteEmApuracao: false });
  }
  if (!todos.length) return fatos;
  const reqs = (await trilhas.listarRequisitos(pool, { contexto: "HABILITACAO_TREINAMENTO" }))
    .filter((r) => r.ativo && r.trilhaAtiva && r.modo === "BLOQUEIA" && trilhas.alvoCorresponde(r.alvoChave, ""));

  for (const lote of fatiar(todos, LIMITE_IN)) {
    let rq = pool.request();
    const membros = (await rq.query(`SELECT MembroId, DataNascimento, DataAdmissao, Status, SituacaoMembro FROM MembroReferencia WHERE MembroId IN (${listaIn(rq, "m", lote)})`)).recordset;
    for (const r of membros) fatos.get(r.MembroId).membro = { dataNascimento: mm.paraIso(r.DataNascimento), dataAdmissao: mm.paraIso(r.DataAdmissao), status: r.Status, situacao: r.SituacaoMembro };

    rq = pool.request();
    const habs = (await rq.query(`SELECT * FROM VoluntariosHabilitacao WHERE MembroId IN (${listaIn(rq, "m", lote)})`)).recordset;
    const habPorMembro = new Map();
    for (const row of habs) habPorMembro.set(row.MembroId, habMod.mapearHabilitacao(row));

    rq = pool.request();
    const vistorias = (await rq.query(`
      SELECT v.VistoriaId, v.MembroId, v.Resultado, v.DataVerificacao FROM VistoriasAntecedentes v
      WHERE v.MembroId IN (${listaIn(rq, "m", lote)}) AND NOT EXISTS (SELECT 1 FROM VistoriasAnulacoes an WHERE an.VistoriaId = v.VistoriaId)
      ORDER BY v.MembroId, v.VistoriaId DESC`)).recordset;
    const ultimaVistoria = new Map();
    for (const v of vistorias) if (!ultimaVistoria.has(v.MembroId)) ultimaVistoria.set(v.MembroId, v);
    const docsPorVistoria = new Map();
    const idsVistoria = [...ultimaVistoria.values()].map((v) => v.VistoriaId);
    if (idsVistoria.length) {
      rq = pool.request();
      const docs = (await rq.query(`SELECT VistoriaId, Tipo, DataEmissao FROM VistoriasDocumentos WHERE VistoriaId IN (${listaIn(rq, "v", idsVistoria)})`)).recordset;
      for (const d of docs) {
        if (!docsPorVistoria.has(d.VistoriaId)) docsPorVistoria.set(d.VistoriaId, []);
        docsPorVistoria.get(d.VistoriaId).push({ tipo: d.Tipo, dataEmissao: mm.paraIso(d.DataEmissao) });
      }
    }

    const situacoes = reqs.length ? await trilhas.carregarSituacoes(pool, { membroIds: lote, trilhaIds: reqs.map((r) => r.trilhaId), hojeIso: hoje }) : null;

    rq = pool.request();
    const politicas = (await rq.query(`SELECT MembroId, MAX(Versao) AS V FROM MinisterioMenoresPoliticaAceites WHERE MembroId IN (${listaIn(rq, "m", lote)}) GROUP BY MembroId`)).recordset;
    const versaoPorMembro = new Map(politicas.map((p) => [p.MembroId, p.V]));

    rq = pool.request();
    const abertas = new Set((await rq.query(`
      SELECT DISTINCT MembroId FROM MinisterioMenoresAutoDenuncias
      WHERE MembroId IN (${listaIn(rq, "m", lote)}) AND (Decisao IS NULL OR (Decisao = 'AFASTADO_PREVENTIVAMENTE' AND LiberadoEm IS NULL))`)).recordset.map((x) => x.MembroId));

    // v7.8: o afastamento cautelar de quem é envolvido numa suspeita de violência vale até o Comitê decidir "levantado" (a última decisão manda; sem decisão, continua)
    rq = pool.request();
    const apuracao = new Set((await rq.query(`
      SELECT DISTINCT e.MembroId FROM IncidenteEnvolvidos e JOIN IncidentesProtecao i ON i.IncidenteId = e.IncidenteId
      WHERE e.MembroId IN (${listaIn(rq, "m", lote)}) AND i.Nivel = 'ALEGACAO'
        AND ISNULL((SELECT TOP 1 d.Decisao FROM IncidenteDecisoesCautelares d WHERE d.EnvolvidoId = e.EnvolvidoId ORDER BY d.DecisaoId DESC), 'MANTIDO_AFASTADO') <> 'LIBERADO'`)).recordset.map((x) => x.MembroId));

    rq = pool.request();
    const cadastro = (await rq.query(`
      SELECT x.MembroId, x.Resultado FROM (SELECT MembroId, Resultado, ROW_NUMBER() OVER (PARTITION BY MembroId ORDER BY ConsultaId DESC) AS rn
      FROM MinisterioMenoresCadastroNacional WHERE MembroId IN (${listaIn(rq, "m", lote)}) AND Resultado <> 'INDISPONIVEL') x WHERE x.rn = 1`)).recordset;
    const cadastroPorMembro = new Map(cadastro.map((c) => [c.MembroId, c.Resultado]));

    for (const id of lote) {
      const f = fatos.get(id);
      const h = habPorMembro.get(id) || null;
      f.esteira = esteiraDe(h, hoje);
      const v = ultimaVistoria.get(id);
      f.vistoria = v ? { vistoriaId: v.VistoriaId, resultado: v.Resultado, dataVerificacao: mm.paraIso(v.DataVerificacao), documentos: docsPorVistoria.get(v.VistoriaId) || [] } : null;
      f.treinamento = reqs.length ? treinamentoDeTrilha(reqs, situacoes, id) : { modo: "MANUAL", atestadoEm: h ? dataBr(h.etapaTreinamentoEm) : null };
      f.fichaEm = h ? [dataBr(h.fichaAtualizadaEm), dataBr(h.etapaFichaInscricaoEm)].filter(Boolean).sort().pop() || null : null;
      f.politicaVersaoAceita = versaoPorMembro.has(id) ? versaoPorMembro.get(id) : null;
      f.autoDenunciaAberta = abertas.has(id);
      f.incidenteEmApuracao = apuracao.has(id);
      f.cadastroNacional = cadastroPorMembro.get(id) || null;
      f.habilitacaoId = h ? h.habilitacaoId : null;
    }
  }
  return fatos;
}

// Aptidão de cada pessoa (Map membroId -> resultado de mm.avaliarAptidao, com o habilitacaoId junto para os avisos).
async function aptidaoEmLote(pool, membroIds, { hoje = hojeBrasilia(), prazos = null } = {}) {
  const p = prazos || await lerPrazos(pool);
  const fatos = await carregarFatos(pool, membroIds, { hoje });
  const mapa = new Map();
  for (const [id, f] of fatos) mapa.set(id, { ...mm.avaliarAptidao(f, { hoje, prazos: p }), habilitacaoId: f.habilitacaoId || null, fatos: f });
  return mapa;
}

async function aptidaoDe(pool, membroId, opcoes) {
  return (await aptidaoEmLote(pool, [membroId], opcoes)).get(Number(membroId)) || null;
}

// A equipe tem contato com menores? (a marca da v5.7). Fora delas, nada muda: todos passam.
async function equipeComMenores(pool, equipeId) {
  const r = await pool.request().input("e", sql.Int, equipeId).query(`SELECT ContatoComMenores FROM EscalasEquipes WHERE EquipeId = @e`);
  return !!(r.recordset[0] && r.recordset[0].ContatoComMenores);
}

function motivoCurto(aptidao) {
  const b = mm.mascararParaGestao(aptidao.bloqueios)[0];
  return `habilitação para servir com menores pendente (${(mm.ROTULO_BLOQUEIO[b.codigo] || b.codigo).toLowerCase()})`;
}

// O portão que as escalas usam: quem, dentre `membroIds`, pode ser escalado na equipe. Equipe sem a marca de menores libera todos.
// `bloqueados`: membroId -> motivo curto (sem o detalhe de pendência com a Diretoria).
async function aptosParaEquipe(pool, { equipeId, membroIds, hoje = hojeBrasilia() }) {
  const ids = idsValidos(membroIds);
  if (!ids.length || !(await equipeComMenores(pool, equipeId))) return { contatoComMenores: false, aptos: new Set(ids), bloqueados: new Map() };
  const aptidoes = await aptidaoEmLote(pool, ids, { hoje });
  const aptos = new Set(), bloqueados = new Map();
  for (const id of ids) {
    const a = aptidoes.get(id);
    if (a && a.apto) aptos.add(id); else bloqueados.set(id, a ? motivoCurto(a) : "habilitação para servir com menores pendente");
  }
  return { contatoComMenores: true, aptos, bloqueados };
}

// "Pode servir nesta equipe?" para quem responde, confirma ou assume uma troca. Quem lê a resposta define o quanto ela diz:
//   PROPRIO — a própria pessoa: vê o que falta, com todas as letras;
//   LIDER   — o líder que aprova a troca: vê o motivo curto, sem o detalhe de pendência com a Diretoria;
//   COLEGA  — o colega que pede a troca: nada além de "não pode" (a situação de habilitação de um voluntário não é assunto de outro voluntário).
async function conferirParaServir(pool, { equipeId, membroId, visao = "COLEGA", hoje = hojeBrasilia() }) {
  const p = await aptosParaEquipe(pool, { equipeId, membroIds: [membroId], hoje });
  if (!p.contatoComMenores || p.aptos.has(Number(membroId))) return { ok: true };
  if (visao === "PROPRIO") {
    const ap = await aptidaoDe(pool, membroId, { hoje });
    const primeiro = ap && ap.bloqueios[0];
    return { ok: false, mensagem: `Você ainda não está habilitado para servir com menores nesta equipe${primeiro ? `: ${primeiro.mensagem}` : "."}` };
  }
  if (visao === "LIDER") return { ok: false, mensagem: `O voluntário não pode assumir esta escala: ${p.bloqueados.get(Number(membroId))}.` };
  return { ok: false, mensagem: "O voluntário destino não pode assumir esta escala." };
}

// Em sala com menores, quem é adulto só troca com outro adulto (o adolescente apto serve como auxiliar e não conta como adulto): senão a troca esvazia a sala dos dois adultos que a regra exige.
async function trocaPreservaAdultos(pool, { equipeId, origemId, destinoId, hoje = hojeBrasilia() }) {
  if (!(await equipeComMenores(pool, equipeId))) return { ok: true };
  const ap = await aptidaoEmLote(pool, [origemId, destinoId], { hoje });
  const o = ap.get(Number(origemId)), d = ap.get(Number(destinoId));
  if (o && d && o.contaComoAdulto && !d.contaComoAdulto) return { ok: false, mensagem: "Em sala com menores, quem é adulto só troca com outro adulto: a sala precisa continuar com dois adultos habilitados." };
  return { ok: true };
}

// Os antecedentes da esteira (a etapa só fecha com certidões válidas). Menor de 18 anos é dispensado: não existe certidão de antecedentes para ele.
async function antecedentesDe(pool, membroId, { hoje = hojeBrasilia() } = {}) {
  const f = (await carregarFatos(pool, [membroId], { hoje })).get(Number(membroId));
  if (!f) return { situacao: "AUSENTE", faltam: [...mm.CERTIDOES_CRIMINAIS] };
  const idade = f.membro.dataNascimento ? vol.idadeEmAnos(f.membro.dataNascimento, hoje) : null;
  if (idade != null && idade < mm.MAIORIDADE) return { situacao: "DISPENSADO", faltam: [] };
  return mm.avaliarAntecedentes(f.vistoria, { hoje, validadeDias: (await lerPrazos(pool)).antecedentesDias });
}

// ---------------------------------------------------------------
// Salas: dois adultos e proporção
// ---------------------------------------------------------------

// Confere as salas com menores de uma lista de serviços. Só entram as equipes com a marca de menores que têm ao menos uma pessoa segurando o posto.
async function salasDosServicos(pool, servicoIds, { hoje = hojeBrasilia() } = {}) {
  const ids = idsValidos(servicoIds);
  if (!ids.length) return [];
  const rq = pool.request();
  const alocs = (await rq.query(`
    SELECT a.ServicoId, a.EquipeId, a.MembroId, m.Nome AS MembroNome, e.Nome AS EquipeNome, e.FaixaEtariaMenores, e.LiderMembroId, e.CongregacaoId, s.DataHora, s.Status AS ServicoStatus
    FROM EscalasAlocacoes a JOIN EscalasEquipes e ON e.EquipeId = a.EquipeId JOIN EscalasServicos s ON s.ServicoId = a.ServicoId JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE a.ServicoId IN (${listaIn(rq, "s", ids)}) AND a.Status IN (${STATUS_ATIVOS_SQL}) AND e.ContatoComMenores = 1`)).recordset;
  // Sala em que o líder já informou crianças mas NINGUÉM segura o posto (recusaram, ou a retirada automática desmarcou todos): é a pior das salas, e também entra.
  const rq0 = pool.request();
  const vazias = (await rq0.query(`
    SELECT sa.ServicoId, sa.EquipeId, e.Nome AS EquipeNome, e.FaixaEtariaMenores, e.LiderMembroId, e.CongregacaoId, s.DataHora, s.Status AS ServicoStatus
    FROM MinisterioMenoresSalas sa JOIN EscalasEquipes e ON e.EquipeId = sa.EquipeId JOIN EscalasServicos s ON s.ServicoId = sa.ServicoId
    WHERE sa.ServicoId IN (${listaIn(rq0, "s", ids)}) AND e.ContatoComMenores = 1 AND sa.CriancasPrevistas > 0`)).recordset;
  if (!alocs.length && !vazias.length) return [];
  const rq2 = pool.request();
  const previstas = new Map((await rq2.query(`SELECT ServicoId, EquipeId, CriancasPrevistas FROM MinisterioMenoresSalas WHERE ServicoId IN (${listaIn(rq2, "s", ids)})`)).recordset
    .map((x) => [`${x.ServicoId}|${x.EquipeId}`, x.CriancasPrevistas]));
  const prazos = await lerPrazos(pool);
  const faixas = await lerPrazosFaixas(pool);
  const aptidoes = alocs.length ? await aptidaoEmLote(pool, alocs.map((a) => a.MembroId), { hoje, prazos }) : new Map();
  const grupos = new Map();
  for (const v of vazias) grupos.set(`${v.ServicoId}|${v.EquipeId}`, { servicoId: v.ServicoId, equipeId: v.EquipeId, equipeNome: v.EquipeNome, faixa: v.FaixaEtariaMenores || null, liderMembroId: v.LiderMembroId,
    congregacaoId: v.CongregacaoId, dataHora: v.DataHora, servicoStatus: v.ServicoStatus, membros: [] });
  for (const a of alocs) {
    const chave = `${a.ServicoId}|${a.EquipeId}`;
    if (!grupos.has(chave)) grupos.set(chave, { servicoId: a.ServicoId, equipeId: a.EquipeId, equipeNome: a.EquipeNome, faixa: a.FaixaEtariaMenores || null, liderMembroId: a.LiderMembroId,
      congregacaoId: a.CongregacaoId, dataHora: a.DataHora, servicoStatus: a.ServicoStatus, membros: [] });
    grupos.get(chave).membros.push({ membroId: a.MembroId, nome: a.MembroNome });
  }
  const saida = [];
  for (const g of grupos.values()) {
    let adultos = 0;
    const semHabilitacao = [];
    for (const m of g.membros) {
      const ap = aptidoes.get(m.membroId);
      if (!ap || !ap.apto) semHabilitacao.push(m.nome);
      else if (ap.contaComoAdulto) adultos++;
    }
    const criancasPrevistas = previstas.has(`${g.servicoId}|${g.equipeId}`) ? previstas.get(`${g.servicoId}|${g.equipeId}`) : null;
    const avaliacao = mm.avaliarSala({ equipeNome: g.equipeNome, faixa: g.faixa, criancasPrevistas, adultos, semHabilitacao,
      adultosMinimos: prazos.adultosMinimos, criancasPorAdulto: g.faixa ? mm.criancasPorAdulto(g.faixa, faixas) : null });
    saida.push({ ...g, criancasPrevistas, adultos, avaliacao });
  }
  return saida;
}

// O portão da publicação: o serviço só vai ao ar se TODA sala com menores tem adultos habilitados em número suficiente.
async function avaliarPublicacao(pool, servicoId, { hoje = hojeBrasilia() } = {}) {
  const salas = await salasDosServicos(pool, [servicoId], { hoje });
  const problemas = [];
  for (const s of salas) for (const p of s.avaliacao.problemas) problemas.push({ equipeId: s.equipeId, equipeNome: s.equipeNome, codigo: p.codigo, mensagem: p.mensagem });
  return {
    ok: problemas.length === 0,
    salas: salas.map((s) => ({ equipeId: s.equipeId, equipeNome: s.equipeNome, faixa: s.faixa, criancasPrevistas: s.criancasPrevistas, adultos: s.adultos, necessarios: s.avaliacao.necessarios, ok: s.avaliacao.ok })),
    problemas
  };
}

async function definirFaixaEquipe(pool, { equipeId, faixa, por }) {
  const v = mm.validarFaixa(faixa);
  if (!v.valido) return { sucesso: false, mensagem: v.mensagem };
  const r = await pool.request().input("e", sql.Int, equipeId).input("f", sql.NVarChar(12), v.faixa).query(`UPDATE EscalasEquipes SET FaixaEtariaMenores = @f WHERE EquipeId = @e`);
  if (!r.rowsAffected || r.rowsAffected[0] === 0) return { sucesso: false, mensagem: "Equipe não encontrada." };
  await registrarAuditoria({ tabela: "EscalasEquipes", registroId: equipeId, acao: "MENORES_FAIXA_DEFINIDA", usuarioId: por, dadosDepois: { faixa: v.faixa } });
  return { sucesso: true, faixa: v.faixa, mensagem: v.faixa ? `Faixa etária da equipe: ${mm.FAIXAS[v.faixa].rotulo}.` : "Faixa etária da equipe removida." };
}

// Quantas crianças a sala espera naquele serviço: o número com que a proporção é conferida.
async function definirCriancasPrevistas(pool, { servicoId, equipeId, criancas, por }) {
  const v = mm.validarCriancasPrevistas(criancas);
  if (!v.valido) return { sucesso: false, mensagem: v.mensagem };
  await pool.request().input("s", sql.Int, servicoId).input("e", sql.Int, equipeId).input("c", sql.Int, v.criancas).input("por", sql.Int, por).query(`
    MERGE MinisterioMenoresSalas WITH (HOLDLOCK) AS t USING (SELECT @s AS ServicoId, @e AS EquipeId) AS o ON t.ServicoId = o.ServicoId AND t.EquipeId = o.EquipeId
    WHEN MATCHED THEN UPDATE SET CriancasPrevistas = @c, DefinidoPorMembroId = @por, DefinidoEm = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN INSERT (ServicoId, EquipeId, CriancasPrevistas, DefinidoPorMembroId) VALUES (@s, @e, @c, @por);`);
  await registrarAuditoria({ tabela: "MinisterioMenoresSalas", registroId: servicoId, acao: "MENORES_CRIANCAS_PREVISTAS", usuarioId: por, dadosDepois: { equipeId, criancas: v.criancas } });
  return { sucesso: true, criancas: v.criancas, mensagem: `Crianças previstas: ${v.criancas}.` };
}

async function criancasPrevistasDoServico(pool, servicoId) {
  const r = await pool.request().input("s", sql.Int, servicoId).query(`SELECT EquipeId, CriancasPrevistas FROM MinisterioMenoresSalas WHERE ServicoId = @s`);
  return r.recordset.map((x) => ({ equipeId: x.EquipeId, criancasPrevistas: x.CriancasPrevistas }));
}

// ---------------------------------------------------------------
// A retirada automática: quem não está apto sai das escalas futuras das equipes com menores
// ---------------------------------------------------------------

async function lerEmail(pool, membroId) {
  const m = await lerMembro(pool, membroId);
  return m ? destinatarioDe(m) : null;
}

// `membroId`: reavalia só uma pessoa (logo depois de um ato da Diretoria); sem ele, é a rotina diária sobre todos.
async function retirarInaptosDasEscalasSomente(pool, { hoje = hojeBrasilia(), membroId = null, equipeId = null, deps } = {}) {
  const vdb = require("./voluntariadoDb");
  const rq = pool.request().input("hoje", sql.Date, hoje);
  let filtro = "";
  if (membroId) { rq.input("m", sql.Int, membroId); filtro += " AND a.MembroId = @m"; }
  if (equipeId) { rq.input("eq", sql.Int, equipeId); filtro += " AND a.EquipeId = @eq"; }
  const linhas = (await rq.query(`
    SELECT a.AlocacaoId, a.ServicoId, a.EquipeId, a.MembroId, a.Status, s.DataHora, s.Descricao, e.Nome AS EquipeNome, e.LiderMembroId, e.CongregacaoId
    FROM EscalasAlocacoes a JOIN EscalasServicos s ON s.ServicoId = a.ServicoId JOIN EscalasEquipes e ON e.EquipeId = a.EquipeId
    WHERE a.Status IN (${STATUS_ATIVOS_SQL}) AND s.Status <> 'CANCELADA' AND CAST(s.DataHora AS DATE) >= @hoje AND e.ContatoComMenores = 1${filtro}`)).recordset;
  if (!linhas.length) return { retirados: 0, alocacoes: 0 };

  const aptidoes = await aptidaoEmLote(pool, linhas.map((l) => l.MembroId), { hoje });
  const pares = new Map();
  for (const l of linhas) {
    const ap = aptidoes.get(l.MembroId);
    if (ap && ap.apto) continue;
    const chave = `${l.MembroId}|${l.EquipeId}`;
    if (!pares.has(chave)) pares.set(chave, { membroId: l.MembroId, equipeId: l.EquipeId, equipeNome: l.EquipeNome, liderMembroId: l.LiderMembroId, alocacoes: [],
      motivos: ap ? ap.bloqueios.map((b) => b.codigo) : ["SEM_HABILITACAO"] });
    pares.get(chave).alocacoes.push({ alocacaoId: l.AlocacaoId, servicoId: l.ServicoId, equipeId: l.EquipeId, dataHora: l.DataHora });
  }
  if (!pares.size) return { retirados: 0, alocacoes: 0 };

  const feitos = [];
  const erros = [];
  for (const par of pares.values()) {
    const transaction = new sql.Transaction(pool);
    let retiradaId;
    try {
      await transaction.begin();
      // Relê, com trava, quais escalas ainda estão vivas: se uma varredura concorrente (a rotina diária e um ato da Diretoria ao mesmo tempo) já as desmarcou,
      // esta não registra a retirada nem avisa de novo.
      const rv = new sql.Request(transaction);
      rv.input("pm", sql.Int, par.membroId);
      const vivas = new Set((await rv.query(`SELECT AlocacaoId FROM EscalasAlocacoes WITH (UPDLOCK, HOLDLOCK) WHERE AlocacaoId IN (${listaIn(rv, "a", par.alocacoes.map((a) => a.alocacaoId))}) AND MembroId = @pm AND Status IN (${STATUS_ATIVOS_SQL})`)).recordset.map((x) => x.AlocacaoId));
      par.alocacoes = par.alocacoes.filter((a) => vivas.has(a.alocacaoId));
      if (!par.alocacoes.length) { await fecharTransacao(transaction, false); continue; }
      await vdb.cancelarAlocacoes(transaction, { alocacoes: par.alocacoes, membroId: par.membroId, por: null, de: hoje, equipeIds: [par.equipeId] });
      const ins = await new sql.Request(transaction).input("m", sql.Int, par.membroId).input("e", sql.Int, par.equipeId).input("mot", sql.NVarChar(200), par.motivos.join(",").slice(0, 200))
        .input("n", sql.Int, par.alocacoes.length)
        .query(`INSERT INTO MinisterioMenoresRetiradas (MembroId, EquipeId, Motivos, AlocacoesCanceladas) VALUES (@m, @e, @mot, @n); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`);
      retiradaId = ins.recordset[0].id;
      await transaction.commit();
    } catch (e) { await fecharTransacao(transaction, false); erros.push(e); continue; }
    // A trilha de auditoria é imutável e lida por quem tem "auditoria": nada dos motivos (podem ser pendência com a Diretoria) — só onde e quantas. E a matrícula só entra
    // quando NENHUM dos motivos é reservado (restrição, comunicação em análise, cadastro nacional, comunhão): senão a retirada, somada à hora, apontaria quem comunicou algo.
    const reservado = par.motivos.some((c) => mm.BLOQUEIOS_RESERVADOS.includes(c));
    await registrarAuditoria({ tabela: "MinisterioMenoresRetiradas", registroId: retiradaId, acao: "MENORES_RETIRADO_DA_ESCALA", usuarioId: null,
      dadosDepois: { ...(reservado ? {} : { membroId: par.membroId }), equipeId: par.equipeId, alocacoesCanceladas: par.alocacoes.length } });
    feitos.push({ ...par, retiradaId });
  }

  // Avisos: um por pessoa (listando as equipes) e um ao líder de cada equipe. Nenhum cita o motivo.
  const porMembro = new Map();
  for (const f of feitos) { if (!porMembro.has(f.membroId)) porMembro.set(f.membroId, []); porMembro.get(f.membroId).push(f); }
  for (const [id, lista] of porMembro) {
    const pessoa = await lerEmail(pool, id);
    if (pessoa) {
      const porCautela = lista.some((x) => (x.motivos || []).includes("INCIDENTE_EM_APURACAO"));
      const dadosTexto = { equipes: lista.map((x) => x.equipeNome), nEscalas: lista.reduce((s, x) => s + x.alocacoes.length, 0) };
      await notificarAgora(pool, { regraChave: "MENORES_RETIRADO_DA_ESCALA", destinatarios: [pessoa],
        mensagem: porCautela ? require("./protecaoMenores").textoRetiradaCautelar(dadosTexto) : mm.textoRetiradaPessoa(dadosTexto),
        referenciaId: lista[0].retiradaId, referenciaTabela: "MinisterioMenoresRetiradas", limiteDia: AVISOS_AO_VOLUNTARIO_POR_DIA, deps });
    }
    for (const f of lista) {
      if (!f.liderMembroId || f.liderMembroId === id) continue;
      const lider = await lerEmail(pool, f.liderMembroId);
      if (!lider) continue;
      await notificarAgora(pool, { regraChave: "MENORES_VAGA_ABERTA", destinatarios: [lider],
        mensagem: mm.textoVagaAberta({ nome: pessoa ? pessoa.nome : "Um voluntário", equipe: f.equipeNome, nEscalas: f.alocacoes.length }),
        referenciaId: f.retiradaId, referenciaTabela: "MinisterioMenoresRetiradas", deps });
    }
  }
  const resultado = { retirados: porMembro.size, alocacoes: feitos.reduce((s, f) => s + f.alocacoes.length, 0) };
  if (erros.length) {
    // Os pares que deram certo já foram gravados e avisados; os que falharam ficam para a próxima rodada. Quem chama precisa SABER (a rotina diária vira alerta).
    const e = new Error(`A retirada automática falhou em ${erros.length} de ${pares.size} par(es) pessoa×equipe: ${erros[0].message}`);
    e.parcial = resultado;
    throw e;
  }
  return resultado;
}

// ---------------------------------------------------------------
// Portão da EBD (v7.10): a turma marcada "com menores" só aceita professor apto e perde o que deixou de ser apto. A marca nasce desligada (nada muda sozinho).
// ---------------------------------------------------------------

async function turmaComMenores(pool, turmaId) {
  const r = await pool.request().input("t", sql.Int, turmaId).query(`SELECT ContatoComMenores FROM EbdTurmas WHERE TurmaId = @t`);
  return !!(r.recordset[0] && r.recordset[0].ContatoComMenores);
}

// O portão que a designação de professor usa: quem, dentre `membroIds`, pode ser designado na turma. Turma sem a marca libera todos (uma única consulta).
async function aptosParaTurma(pool, { turmaId, membroIds, hoje = hojeBrasilia() }) {
  const ids = idsValidos(membroIds);
  // Uma lista que PERDEU elementos (número fracionário, texto, zero, negativo) é recusa, não "sem a marca": antes, [5.9] virava lista vazia, o portão devolvia "turma sem marca" sem consultar
  // nada e o driver do banco gravava 5.9 como 5 (achado da revisão da v7.10). Aqui nenhum identificador inválido passa: o portão fecha para todos.
  const brutos = membroIds || [];
  const canonico = (v) => (typeof v === "number" || typeof v === "string") && /^[1-9]\d{0,9}$/.test(String(v)) && Number(v) <= 2147483647;
  if (brutos.some((v) => !canonico(v))) return { contatoComMenores: true, aptos: new Set(), bloqueados: new Map(brutos.map((v) => [Number(v), "identificador de membro inválido"])) };
  if (!ids.length || !(await turmaComMenores(pool, turmaId))) return { contatoComMenores: false, aptos: new Set(ids), bloqueados: new Map() };
  const aptidoes = await aptidaoEmLote(pool, ids, { hoje });
  const aptos = new Set(), bloqueados = new Map();
  for (const id of ids) {
    const a = aptidoes.get(id);
    // Trava 7-B: o menor de 18 anos nunca conta como adulto (a regra da v7.7). Na equipe ele pode servir como auxiliar; a turma da EBD não tem esse papel (todo professor da turma
    // faz chamada e lida com os alunos sozinho), então na turma marcada só entra professor ADULTO e apto.
    if (a && a.apto && a.contaComoAdulto) aptos.add(id);
    else if (a && a.apto) bloqueados.set(id, MOTIVO_PROFESSOR_ADOLESCENTE);
    else bloqueados.set(id, a ? motivoCurto(a) : "habilitação para servir com menores pendente");
  }
  return { contatoComMenores: true, aptos, bloqueados };
}
const MOTIVO_PROFESSOR_ADOLESCENTE = "em turma com menores só leciona adulto (18 anos ou mais); o adolescente não conta como adulto";

// A rotina diária e os atos da Diretoria (certidão com restrição, inapto marcado, auto-denúncia, incidente) tiram da turma com menores o professor que deixou de ser apto, na hora.
// `membroId`: só uma pessoa; `turmaId`: só uma turma (ao ligar a marca). Cada par pessoa×turma é uma transação que relê o vínculo com trava (duas varreduras ao mesmo tempo não avisam duas vezes).
async function retirarInaptosDasTurmas(pool, { hoje = hojeBrasilia(), membroId = null, turmaId = null, deps } = {}) {
  const rq = pool.request();
  let filtro = "";
  if (membroId) { rq.input("m", sql.Int, membroId); filtro += " AND tp.MembroId = @m"; }
  if (turmaId) { rq.input("t", sql.Int, turmaId); filtro += " AND tp.TurmaId = @t"; }
  const linhas = (await rq.query(`
    SELECT tp.TurmaProfessorId, tp.TurmaId, tp.MembroId, t.Nome AS TurmaNome, t.CongregacaoId
    FROM EbdTurmaProfessores tp JOIN EbdTurmas t ON t.TurmaId = tp.TurmaId
    WHERE tp.Ativo = 1 AND t.Ativa = 1 AND t.ContatoComMenores = 1${filtro}`)).recordset;
  if (!linhas.length) return { retirados: 0, vinculos: 0 };
  const aptidoes = await aptidaoEmLote(pool, linhas.map((l) => l.MembroId), { hoje });
  const pares = [];
  for (const l of linhas) {
    const ap = aptidoes.get(l.MembroId);
    if (ap && ap.apto) continue;
    pares.push({ turmaProfessorId: l.TurmaProfessorId, turmaId: l.TurmaId, turmaNome: l.TurmaNome, congregacaoId: l.CongregacaoId, membroId: l.MembroId, motivos: ap ? ap.bloqueios.map((b) => b.codigo) : ["SEM_HABILITACAO"] });
  }
  if (!pares.length) return { retirados: 0, vinculos: 0 };

  const feitos = [];
  const erros = [];
  for (const par of pares) {
    const transaction = new sql.Transaction(pool);
    let retiradaId;
    try {
      await transaction.begin();
      const viva = (await new sql.Request(transaction).input("tp", sql.Int, par.turmaProfessorId).query(`SELECT TurmaProfessorId FROM EbdTurmaProfessores WITH (UPDLOCK, HOLDLOCK) WHERE TurmaProfessorId = @tp AND Ativo = 1`)).recordset[0];
      if (!viva) { await fecharTransacao(transaction, false); continue; }
      await new sql.Request(transaction).input("tp", sql.Int, par.turmaProfessorId).query(`UPDATE EbdTurmaProfessores SET Ativo = 0, EncerradoEm = SYSUTCDATETIME() WHERE TurmaProfessorId = @tp AND Ativo = 1`);
      const ins = await new sql.Request(transaction).input("m", sql.Int, par.membroId).input("t", sql.Int, par.turmaId).input("mot", sql.NVarChar(200), par.motivos.join(",").slice(0, 200))
        .query(`INSERT INTO MinisterioMenoresRetiradas (MembroId, TurmaId, Motivos, AlocacoesCanceladas) VALUES (@m, @t, @mot, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`);
      retiradaId = ins.recordset[0].id;
      await transaction.commit();
    } catch (e) { await fecharTransacao(transaction, false); erros.push(e); continue; }
    // Mesma cautela da retirada das escalas: a auditoria é imutável e não leva o motivo; a matrícula só entra quando nenhum motivo é reservado.
    const reservado = par.motivos.some((c) => mm.BLOQUEIOS_RESERVADOS.includes(c));
    await registrarAuditoria({ tabela: "MinisterioMenoresRetiradas", registroId: retiradaId, acao: "MENORES_RETIRADO_DA_TURMA_EBD", usuarioId: null,
      dadosDepois: { ...(reservado ? {} : { membroId: par.membroId }), turmaId: par.turmaId } });
    feitos.push({ ...par, retiradaId });
  }

  // Avisos: um à pessoa (a regra obrigatória das escalas) e um aos outros professores da turma e à gestão da EBD da congregação. Nenhum cita o motivo.
  const ck = require("./checkinInfantil");
  const psc = require("./psc");
  for (const f of feitos) {
    const pessoa = await lerEmail(pool, f.membroId);
    if (pessoa) {
      await notificarAgora(pool, { regraChave: "MENORES_RETIRADO_DA_ESCALA", destinatarios: [pessoa], mensagem: mm.textoRetiradaProfessorPessoa({ turmaNome: f.turmaNome }),
        referenciaId: f.retiradaId, referenciaTabela: "MinisterioMenoresRetiradas", limiteDia: AVISOS_AO_VOLUNTARIO_POR_DIA, deps });
    }
    const colegas = (await pool.request().input("t", sql.Int, f.turmaId).input("m", sql.Int, f.membroId)
      .query(`SELECT m.MembroId, m.Nome, m.Email FROM EbdTurmaProfessores tp JOIN MembroReferencia m ON m.MembroId = tp.MembroId WHERE tp.TurmaId = @t AND tp.Ativo = 1 AND tp.MembroId <> @m`)).recordset
      .map((x) => ({ membroId: x.MembroId, nome: x.Nome, email: x.Email }));
    let gestao = [];
    try { gestao = (await psc.resolverDestinatariosDaCongregacao(pool, { permissao: "ebd_gestao", congregacaoId: f.congregacaoId })).map((d) => ({ membroId: d.membroId, nome: d.nome, email: d.email })); } catch (e) { /* o aviso aos colegas segue */ }
    const destinatarios = unicosPorMembro([...colegas, ...gestao]).filter((d) => d.membroId !== f.membroId);
    if (destinatarios.length) {
      await notificarAgora(pool, { regraChave: "EBD_PROFESSOR_RETIRADO", destinatarios, mensagem: ck.textoProfessorRetirado({ turmaNome: f.turmaNome }),
        referenciaId: f.retiradaId, referenciaTabela: "MinisterioMenoresRetiradas", deps });
    }
  }
  const resultado = { retirados: new Set(feitos.map((f) => f.membroId)).size, vinculos: feitos.length };
  if (erros.length) {
    const e = new Error(`A retirada automática das turmas da EBD falhou em ${erros.length} de ${pares.length} par(es) professor×turma: ${erros[0].message}`);
    e.parcial = resultado;
    throw e;
  }
  return resultado;
}

// ---------------------------------------------------------------
// Trava 7-B: quem deixou de ser apto sai também da SALA do check-in (a presença aberta da v7.10)
// ---------------------------------------------------------------

const DETALHE_SAIDA_PELA_LIDERANCA = "retirado pela liderança";     // o mesmo texto que sairDaSala grava quando a liderança tira alguém da sala

function textoSaidaObrigatoria({ equipe, quando, nome, adultos, criancas, minimo, porAdulto, furou }) {
  const base = `Check-in infantil — sala ${equipe}${quando ? ` (${quando})` : ""}: uma pessoa da equipe precisa sair da sala agora. ${nome} não pode continuar com as crianças neste serviço e o sistema já encerrou a presença na sala. Confirme que a pessoa saiu.`;
  const alerta = furou
    ? ` Atenção: a sala ficou com ${adultos} adulto(s) habilitado(s) para ${criancas} criança(s) e precisa de ao menos ${minimo}${porAdulto ? ` (e de um adulto para cada ${porAdulto} crianças)` : ""}: mande agora outro adulto habilitado para a sala.`
    : "";
  return (base + alerta).slice(0, 1000);
}

// A escala é desmarcada pela varredura acima, mas quem já tinha entrado na sala continuava "presente" (e, se a aptidão caiu no meio do culto, com as crianças).
// Aqui a presença aberta de quem não é apto hoje é encerrada (SaiuEm), com o evento imutável VOLUNTARIO_SAIU "retirado pela liderança" (o ator gravado é a própria pessoa:
// a coluna não aceita vazio e o ato é do sistema), e o líder da equipe e a gestão da congregação recebem um aviso obrigatório e urgente — sem o motivo e sem nome de criança.
// Só os serviços de HOJE: a presença esquecida de um dia anterior sai pela baixa administrativa da sala. Não precisa da trava da sala: quem não é apto já não conta como adulto
// em nenhuma conta da sala (a v7.10 calcula a aptidão a cada ato), então encerrar a presença não muda proporção nem regra dos dois adultos — o aviso só diz como a sala ficou.
async function encerrarPresencasDeInaptos(pool, { hoje = hojeBrasilia(), membroId = null, equipeId = null, deps } = {}) {
  const rq = pool.request().input("hoje", sql.Date, hoje);
  let filtro = "";
  if (membroId) { rq.input("m", sql.Int, membroId); filtro += " AND v.MembroId = @m"; }
  if (equipeId) { rq.input("eq", sql.Int, equipeId); filtro += " AND v.EquipeId = @eq"; }
  const linhas = (await rq.query(`
    SELECT v.PresencaId, v.ServicoId, v.EquipeId, v.MembroId, m.Nome, e.Nome AS EquipeNome, e.LiderMembroId, e.CongregacaoId, e.FaixaEtariaMenores, s.DataHora
    FROM CheckinInfantilVoluntarios v JOIN EscalasServicos s ON s.ServicoId = v.ServicoId JOIN EscalasEquipes e ON e.EquipeId = v.EquipeId JOIN MembroReferencia m ON m.MembroId = v.MembroId
    WHERE v.SaiuEm IS NULL AND CAST(s.DataHora AS DATE) = @hoje${filtro}`)).recordset;
  if (!linhas.length) return { presencasEncerradas: 0 };
  const aptidoes = await aptidaoEmLote(pool, linhas.map((l) => l.MembroId), { hoje });
  const alvos = linhas.filter((l) => { const ap = aptidoes.get(Number(l.MembroId)); return !(ap && ap.apto); });
  if (!alvos.length) return { presencasEncerradas: 0 };

  const feitas = [];
  const erros = [];
  for (const a of alvos) {
    const transaction = new sql.Transaction(pool);
    try {
      await transaction.begin();
      const up = await new sql.Request(transaction).input("p", sql.Int, a.PresencaId).query(`UPDATE CheckinInfantilVoluntarios SET SaiuEm = SYSUTCDATETIME() WHERE PresencaId = @p AND SaiuEm IS NULL`);
      // A pessoa saiu sozinha (ou a liderança a tirou) entre a leitura e aqui: nada a registrar nem a avisar.
      if (!up.rowsAffected || !up.rowsAffected[0]) { await fecharTransacao(transaction, false); continue; }
      await new sql.Request(transaction).input("r", sql.Int, null).input("s", sql.Int, a.ServicoId).input("e", sql.Int, a.EquipeId).input("t", sql.NVarChar(32), "VOLUNTARIO_SAIU")
        .input("a", sql.Int, a.MembroId).input("d", sql.NVarChar(100), DETALHE_SAIDA_PELA_LIDERANCA)
        .query(`INSERT INTO CheckinInfantilEventos (RegistroId, ServicoId, EquipeId, Tipo, AtorMembroId, Detalhe) VALUES (@r, @s, @e, @t, @a, @d)`);
      await transaction.commit();
    } catch (e) { await fecharTransacao(transaction, false); erros.push(e); continue; }
    // Como a saída da sala pela liderança: a trilha diz onde, não quem (a matrícula, somada à hora, poderia apontar uma pendência reservada).
    await registrarAuditoria({ tabela: "CheckinInfantilVoluntarios", registroId: a.ServicoId, acao: "CHECKIN_VOLUNTARIO_SAIU", usuarioId: null, dadosDepois: { servicoId: a.ServicoId, equipeId: a.EquipeId, automatica: true } });
    feitas.push(a);
  }

  let prazos = null, faixas = null;
  let semAviso = 0;
  for (const a of feitas) {
    try {
      if (!prazos) { prazos = await lerPrazos(pool); faixas = await lerPrazosFaixas(pool); }
      // Os adultos que sobraram, contados como a sala conta: presentes, aptos hoje e com 18 anos ou mais. As crianças: as que ainda não foram retiradas.
      const restantes = (await pool.request().input("s", sql.Int, a.ServicoId).input("e", sql.Int, a.EquipeId)
        .query(`SELECT MembroId FROM CheckinInfantilVoluntarios WHERE ServicoId = @s AND EquipeId = @e AND SaiuEm IS NULL`)).recordset.map((x) => Number(x.MembroId));
      const apRest = restantes.length ? await aptidaoEmLote(pool, restantes, { hoje, prazos }) : new Map();
      const adultos = restantes.filter((id) => { const ap = apRest.get(id); return !!(ap && ap.apto && ap.contaComoAdulto); }).length;
      const criancas = Number(((await pool.request().input("s", sql.Int, a.ServicoId).input("e", sql.Int, a.EquipeId)
        .query(`SELECT COUNT(*) AS n FROM CheckinInfantilRegistros WHERE ServicoId = @s AND EquipeId = @e AND Situacao <> 'RETIRADA'`)).recordset[0] || {}).n || 0);
      const minimo = Math.max(mm.ADULTOS_MINIMOS_PADRAO, Number.isInteger(prazos.adultosMinimos) ? prazos.adultosMinimos : mm.ADULTOS_MINIMOS_PADRAO);
      const porAdulto = a.FaixaEtariaMenores ? mm.criancasPorAdulto(a.FaixaEtariaMenores, faixas) : null;
      const furou = criancas > 0 && (adultos < minimo || (!!porAdulto && criancas > adultos * porAdulto));
      const lider = a.LiderMembroId && Number(a.LiderMembroId) !== Number(a.MembroId) ? await lerEmail(pool, a.LiderMembroId) : null;
      let gestao = [];
      try { gestao = await gestoresDaCongregacao(pool, a.CongregacaoId); } catch (e) { /* o aviso ao líder segue */ }
      const destinatarios = unicosPorMembro([lider, ...gestao]).filter((d) => Number(d.membroId) !== Number(a.MembroId));
      const quando = a.DataHora ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" }).format(a.DataHora instanceof Date ? a.DataHora : new Date(a.DataHora)) : null;
      const r = destinatarios.length
        ? await notificarAgora(pool, { regraChave: "CHECKIN_SAIDA_OBRIGATORIA", destinatarios, mensagem: textoSaidaObrigatoria({ equipe: a.EquipeNome, quando, nome: a.Nome, adultos, criancas, minimo, porAdulto, furou }),
          referenciaId: a.PresencaId, referenciaTabela: "CheckinInfantilVoluntarios", deps })
        : null;
      if (!r || !r.criadas) semAviso++;
    } catch (e) { semAviso++; console.error("[MENORES] a presença foi encerrada, mas o aviso de saída obrigatória da sala falhou:", e.message); }
  }
  // Aviso obrigatório que não sai não cala: a presença já foi encerrada (o ato vale) e quem chama fica sabendo (a rotina registra no log).
  if (semAviso) console.error(`[MENORES] ${semAviso} saída(s) obrigatória(s) da sala sem ninguém avisado: ligue para a liderança da sala.`);
  const resultado = { presencasEncerradas: feitas.length, ...(semAviso ? { saidasSemAviso: semAviso } : {}) };
  if (erros.length) {
    const e = new Error(`O encerramento da presença na sala falhou em ${erros.length} de ${alvos.length} presença(s): ${erros[0].message}`);
    e.parcial = resultado;
    throw e;
  }
  return resultado;
}

// O invólucro que todo ato da Diretoria e a rotina diária já chamam: varre as escalas e, se não é só uma equipe, também as turmas da EBD marcadas "com menores"; e, por
// último, encerra a presença na sala do check-in de quem não é apto (Trava 7-B). Uma falha numa das três não impede as outras; o erro sobe no fim, com o que já foi feito em `parcial`.
async function retirarInaptosDasEscalas(pool, opcoes = {}) {
  let resultado = { retirados: 0, alocacoes: 0 };
  let erro = null;
  try { resultado = await retirarInaptosDasEscalasSomente(pool, opcoes); } catch (e) { erro = e; resultado = e.parcial || resultado; }
  if (!opcoes.equipeId) {
    try {
      const t = await retirarInaptosDasTurmas(pool, { hoje: opcoes.hoje, membroId: opcoes.membroId, deps: opcoes.deps });
      resultado = { ...resultado, turmasRetiradas: t.vinculos };
    } catch (e) { erro = erro || e; resultado = { ...resultado, turmasRetiradas: (e.parcial && e.parcial.vinculos) || 0 }; }
  }
  try {
    const p = await encerrarPresencasDeInaptos(pool, { hoje: opcoes.hoje, membroId: opcoes.membroId, equipeId: opcoes.equipeId, deps: opcoes.deps });
    resultado = { ...resultado, ...p };
  } catch (e) { erro = erro || e; resultado = { ...resultado, ...(e.parcial || { presencasEncerradas: 0 }) }; }
  // Trava 7-C: e quem passou a ter pendência reservada deixa de ser o responsável pelos acompanhamentos pastorais abertos de crianças e adolescentes (v7.11)
  if (!opcoes.equipeId) {
    try {
      const c = await require("./cuidadoPastoralDb").soltarItensDeMenores(pool, { membroId: opcoes.membroId || null, ...(opcoes.hoje ? { hoje: opcoes.hoje } : {}) });
      resultado = { ...resultado, cuidadoSoltos: c.soltos };
    } catch (e) { erro = erro || e; resultado = { ...resultado, cuidadoSoltos: 0 }; }
  }
  if (erro) { erro.parcial = resultado; throw erro; }
  return resultado;
}

// Turma que parece infantil pelo nome ("Crianças", "Juniores"...) e ainda não tem a marca: o que a Secretaria precisa conferir (a marca nasce desligada).
async function turmasSemMarcaQueParecemInfantis(pool, { congregacaoIds = null } = {}) {
  const rq = pool.request();
  let filtro = "";
  if (congregacaoIds) { if (!congregacaoIds.length) return []; filtro = ` AND t.CongregacaoId IN (${listaIn(rq, "c", congregacaoIds)})`; }
  const r = await rq.query(`SELECT t.TurmaId, t.Nome, t.CongregacaoId, c.Nome AS CongregacaoNome FROM EbdTurmas t JOIN Congregacoes c ON c.CongregacaoId = t.CongregacaoId WHERE t.Ativa = 1 AND t.ContatoComMenores = 0${filtro} ORDER BY ${ordemPorNumero("c")}, t.Nome`);
  return r.recordset.filter((x) => mm.nomeSugereMenores(x.Nome)).map((x) => ({ turmaId: x.TurmaId, nome: x.Nome, congregacaoId: x.CongregacaoId, congregacaoNome: x.CongregacaoNome }));
}

// ---------------------------------------------------------------
// Quem serve com menores: a base do painel e dos avisos
// ---------------------------------------------------------------

// Membros ativos de equipes ativas com a marca de menores, com as equipes onde servem, e os professores ativos das turmas ativas da EBD marcadas "com menores", com as
// turmas onde lecionam. `congregacaoIds`: null = todas (o filtro vale pela congregação da equipe ou da turma).
// Trava 7-B (20/10/2026): antes só as equipes entravam, e o professor de turma marcada ficava fora do painel, da escada de avisos de vencimento e do aviso mensal das
// certidões — e saía da turma no dia do vencimento sem aviso prévio. Quem está numa equipe E numa turma aparece uma vez só, com as duas listas.
async function voluntariosComMenores(pool, { congregacaoIds = null } = {}) {
  if (congregacaoIds && !congregacaoIds.length) return [];
  const rq = pool.request();
  const filtro = congregacaoIds ? ` AND e.CongregacaoId IN (${listaIn(rq, "c", congregacaoIds)})` : "";
  const r = await rq.query(`
    SELECT em.MembroId, m.Nome, e.CongregacaoId, c.Nome AS CongregacaoNome, c.Numero AS CongregacaoNumero, e.EquipeId, e.Nome AS EquipeNome, e.LiderMembroId
    FROM EscalasEquipeMembros em JOIN EscalasEquipes e ON e.EquipeId = em.EquipeId AND e.Ativa = 1 AND e.ContatoComMenores = 1
    JOIN MembroReferencia m ON m.MembroId = em.MembroId JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoId
    WHERE em.Ativo = 1${filtro} ORDER BY ${ordemPorNumero("c")}, m.Nome`);
  const rqT = pool.request();
  const filtroT = congregacaoIds ? ` AND t.CongregacaoId IN (${listaIn(rqT, "c", congregacaoIds)})` : "";
  const rt = await rqT.query(`
    SELECT tp.MembroId, m.Nome, t.CongregacaoId, c.Nome AS CongregacaoNome, c.Numero AS CongregacaoNumero, t.TurmaId, t.Nome AS TurmaNome
    FROM EbdTurmaProfessores tp JOIN EbdTurmas t ON t.TurmaId = tp.TurmaId AND t.Ativa = 1 AND t.ContatoComMenores = 1
    JOIN MembroReferencia m ON m.MembroId = tp.MembroId JOIN Congregacoes c ON c.CongregacaoId = t.CongregacaoId
    WHERE tp.Ativo = 1${filtroT} ORDER BY ${ordemPorNumero("c")}, m.Nome`);
  const porMembro = new Map();
  const pessoa = (x) => {
    if (!porMembro.has(x.MembroId)) porMembro.set(x.MembroId, { membroId: x.MembroId, nome: x.Nome, congregacaoId: x.CongregacaoId, congregacaoNome: x.CongregacaoNome, equipes: [], turmas: [] });
    return porMembro.get(x.MembroId);
  };
  for (const x of r.recordset) pessoa(x).equipes.push({ equipeId: x.EquipeId, nome: x.EquipeNome, liderMembroId: x.LiderMembroId });
  let soDaTurma = false;
  for (const x of rt.recordset) {
    if (!porMembro.has(x.MembroId)) soDaTurma = true;
    const p = pessoa(x);
    if (!p.turmas.some((t) => t.turmaId === x.TurmaId)) p.turmas.push({ turmaId: x.TurmaId, nome: x.TurmaNome, congregacaoId: x.CongregacaoId });
  }
  const lista = [...porMembro.values()];
  // Quem só leciona entrou depois das equipes: a lista volta à ordem de congregação e nome (a mesma das equipes).
  const numeros = new Map([...r.recordset, ...rt.recordset].map((x) => [x.CongregacaoId, x.CongregacaoNumero]));
  const congregacaoDe = (p) => ({ numero: numeros.get(p.congregacaoId), nome: p.congregacaoNome });
  if (soDaTurma) lista.sort((a, b) => porNumero(congregacaoDe(a), congregacaoDe(b)) || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  return lista;
}

// `cache`: só os detectores diários o usam — os quatro precisam das mesmas linhas, e a conta (a aptidão de todos) é a parte cara. O painel da tela nunca usa cache.
const CACHE_LINHAS = { hoje: null, em: 0, pool: null, linhas: null };
async function linhasDoPainel(pool, { congregacaoIds = null, hoje = hojeBrasilia(), cache = false } = {}) {
  if (cache && !congregacaoIds && CACHE_LINHAS.linhas && CACHE_LINHAS.hoje === hoje && CACHE_LINHAS.pool === pool && Date.now() - CACHE_LINHAS.em < 60000) return CACHE_LINHAS.linhas;
  const pessoas = await voluntariosComMenores(pool, { congregacaoIds });
  const aptidoes = await aptidaoEmLote(pool, pessoas.map((p) => p.membroId), { hoje });
  const linhas = pessoas.map((p) => ({ ...p, aptidao: aptidoes.get(p.membroId) }));
  if (cache && !congregacaoIds) Object.assign(CACHE_LINHAS, { hoje, em: Date.now(), pool, linhas });
  return linhas;
}
function limparCacheDoPainel() { Object.assign(CACHE_LINHAS, { hoje: null, em: 0, pool: null, linhas: null }); }

// Equipes que PARECEM de crianças pelo nome mas ainda não têm a marca "contato com menores" (a marca nasce desligada): a Secretaria precisa conferir, senão a equipe nova de crianças
// fica sem nenhuma proteção. É só um aviso na tela — quem decide é a Secretaria.
async function equipesSemMarcaQueParecemInfantis(pool, { congregacaoIds = null } = {}) {
  const rq = pool.request();
  let filtro = "";
  if (congregacaoIds) { if (!congregacaoIds.length) return []; filtro = ` AND e.CongregacaoId IN (${listaIn(rq, "c", congregacaoIds)})`; }
  const r = await rq.query(`SELECT e.EquipeId, e.Nome, e.CongregacaoId, c.Nome AS CongregacaoNome FROM EscalasEquipes e JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoId WHERE e.Ativa = 1 AND e.ContatoComMenores = 0${filtro} ORDER BY ${ordemPorNumero("c")}, e.Nome`);
  return r.recordset.filter((x) => mm.nomeSugereMenores(x.Nome)).map((x) => ({ equipeId: x.EquipeId, nome: x.Nome, congregacaoId: x.CongregacaoId, congregacaoNome: x.CongregacaoNome }));
}

// O painel de conformidade: o campo inteiro para a Secretaria Geral, a congregação para o dirigente. `reservado` = quem é da Diretoria (vê o motivo de
// uma pendência com ela); os demais veem só "pendência com a Diretoria".
// `verMembroId`: quem está olhando. Se a própria linha dele tem o afastamento por incidente de proteção, ela aparece como "pendência com a Diretoria" (nem a Diretoria lê o motivo a respeito de si).
async function painel(pool, { congregacaoIds = null, reservado = false, hoje = hojeBrasilia(), verMembroId = null } = {}) {
  const linhas = (await linhasDoPainel(pool, { congregacaoIds, hoje })).map((l) => (verMembroId && Number(l.membroId) === Number(verMembroId) ? { ...l, aptidao: { ...l.aptidao, bloqueios: mm.bloqueiosParaAPessoa(l.aptidao.bloqueios) } } : l));
  const itens = linhas.map((l) => {
    const status = mm.statusDaLinha(l.aptidao);
    return {
      membroId: l.membroId, nome: l.nome, congregacaoId: l.congregacaoId, congregacaoNome: l.congregacaoNome, equipes: l.equipes.map((e) => e.nome), turmas: (l.turmas || []).map((t) => t.nome),
      status, bloqueios: mm.bloqueiosParaPainel(l.aptidao.bloqueios, { reservado }),
      proximoVencimento: reservado ? l.aptidao.proximoVencimento : mm.proximoVencimentoParaGestao(l.aptidao.proximoVencimento, l.aptidao.bloqueios),
      validades: reservado ? l.aptidao.validades : mm.validadesParaGestao(l.aptidao.validades, l.aptidao.bloqueios)
    };
  }).sort((a, b) => ({ BLOQUEADO: 0, VENCENDO: 1, APTO: 2 }[a.status] - { BLOQUEADO: 0, VENCENDO: 1, APTO: 2 }[b.status]) || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  return { resumo: mm.resumirPainel(linhas, { reservado }), porCongregacao: mm.agruparPorCongregacao(linhas, { reservado }), voluntarios: itens, equipesSemMarca: await equipesSemMarcaQueParecemInfantis(pool, { congregacaoIds }), turmasSemMarca: await turmasSemMarcaQueParecemInfantis(pool, { congregacaoIds }) };
}

// ---------------------------------------------------------------
// A situação da própria pessoa (Meu Painel)
// ---------------------------------------------------------------

async function minhaSituacao(pool, membroId, { hoje = hojeBrasilia() } = {}) {
  const ap = await aptidaoDe(pool, membroId, { hoje });
  const r = await pool.request().input("m", sql.Int, membroId).query(`
    SELECT e.EquipeId, e.Nome FROM EscalasEquipeMembros em JOIN EscalasEquipes e ON e.EquipeId = em.EquipeId AND e.Ativa = 1 AND e.ContatoComMenores = 1 WHERE em.MembroId = @m AND em.Ativo = 1 ORDER BY e.Nome`);
  // Trava 7-B: as turmas da EBD marcadas "com menores" em que a pessoa leciona também contam como serviço com menores.
  const turmas = (await pool.request().input("m", sql.Int, membroId).query(`
    SELECT t.TurmaId, t.Nome FROM EbdTurmaProfessores tp JOIN EbdTurmas t ON t.TurmaId = tp.TurmaId AND t.Ativa = 1 AND t.ContatoComMenores = 1 WHERE tp.MembroId = @m AND tp.Ativo = 1 ORDER BY t.Nome`)).recordset;
  const politicaAceita = ap.fatos.politicaVersaoAceita != null && ap.fatos.politicaVersaoAceita >= mm.POLITICA_VERSAO;
  const aberta = (await pool.request().input("m", sql.Int, membroId).query(`
    SELECT TOP 1 AutoDenunciaId, Tipo, DataCiencia, DeclaradaEm, Decisao, DecididaEm, LiberadoEm FROM MinisterioMenoresAutoDenuncias WHERE MembroId = @m ORDER BY AutoDenunciaId DESC`)).recordset[0];
  return {
    apto: ap.apto, contaComoAdulto: ap.contaComoAdulto, bloqueios: mm.bloqueiosParaAPessoa(ap.bloqueios), validades: ap.validades, proximoVencimento: ap.proximoVencimento,
    equipes: r.recordset.map((x) => ({ equipeId: x.EquipeId, nome: x.Nome })),
    turmas: turmas.map((x) => ({ turmaId: x.TurmaId, nome: x.Nome })),
    habilitacaoAberta: ap.fatos.esteira.existe,
    politica: { vigente: { versao: mm.POLITICA_VERSAO }, aceita: politicaAceita },
    autoDenuncia: aberta ? {
      autoDenunciaId: aberta.AutoDenunciaId, tipo: aberta.Tipo, tipoRotulo: mm.TIPOS_AUTODENUNCIA[aberta.Tipo], dataCiencia: mm.paraIso(aberta.DataCiencia), declaradaEm: isoInstante(aberta.DeclaradaEm),
      decisao: aberta.Decisao || null, decisaoRotulo: aberta.Decisao ? mm.DECISOES_AUTODENUNCIA[aberta.Decisao] : null, decididaEm: isoInstante(aberta.DecididaEm), liberadoEm: isoInstante(aberta.LiberadoEm),
      emAnalise: !aberta.Decisao
    } : null
  };
}

// ---------------------------------------------------------------
// Política de comunicação com menores
// ---------------------------------------------------------------

async function aceitarPolitica(pool, { membroId, aceito, textoHash, ip, cadeia = null }) {
  const v = mm.validarAceitePolitica({ aceito });
  if (!v.valido) return { sucesso: false, mensagem: v.mensagem };
  if (!ip) return { sucesso: false, mensagem: "Não foi possível identificar a origem da sua conexão, e o aceite digital precisa registrá-la. Tente de novo pela rede de casa ou do celular, ou peça à Secretaria para registrar o aceite em ficha." };
  if (typeof textoHash !== "string" || textoHash.trim().toLowerCase() !== mm.POLITICA_HASH) return { sucesso: false, politicaMudou: true, mensagem: "O texto da política mudou desde que você abriu a tela (ou a tela está desatualizada): recarregue e leia de novo antes de aceitar." };
  try {
    const r = await pool.request().input("m", sql.Int, membroId).input("v", sql.Int, mm.POLITICA_VERSAO).input("h", sql.NVarChar(64), mm.POLITICA_HASH).input("ip", sql.NVarChar(45), ip).input("c", sql.NVarChar(400), cadeia ? String(cadeia).slice(0, 400) : null)
      .query(`INSERT INTO MinisterioMenoresPoliticaAceites (MembroId, Versao, TextoHash, Forma, EnderecoIp, CadeiaCabecalhos) VALUES (@m, @v, @h, 'CLICKWRAP', @ip, @c); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`);
    await registrarAuditoria({ tabela: "MinisterioMenoresPoliticaAceites", registroId: r.recordset[0].id, acao: "MENORES_POLITICA_ACEITA", usuarioId: membroId, dadosDepois: { versao: mm.POLITICA_VERSAO } });
  } catch (e) {
    if (duplicado(e)) return { sucesso: false, mensagem: "Você já aceitou esta versão da política." };
    throw e;
  }
  return { sucesso: true, mensagem: "Política aceita. Obrigado por proteger as crianças e os adolescentes." };
}

// Aceite em ficha assinada, registrado pela Secretaria (quem não tem como aceitar pela internet). Quem registra não é quem aceita.
async function registrarPoliticaManual(pool, { membroId, referencia, por }) {
  const ref = typeof referencia === "string" ? referencia.trim() : "";
  if (ref.length < 3 || ref.length > 200 || /[<>]/.test(ref)) return { sucesso: false, mensagem: "Informe onde a ficha assinada está arquivada (de 3 a 200 caracteres, sem < ou >), por exemplo: Pasta 3, ficha 12." };
  if (Number(membroId) === Number(por)) return { sucesso: false, proibido: true, mensagem: "Ninguém registra o próprio aceite em ficha: peça a outra pessoa da Secretaria." };
  const m = await lerMembro(pool, membroId);
  if (!m) return { sucesso: false, mensagem: "Pessoa não encontrada." };
  try {
    const r = await pool.request().input("m", sql.Int, membroId).input("v", sql.Int, mm.POLITICA_VERSAO).input("h", sql.NVarChar(64), mm.POLITICA_HASH).input("ref", sql.NVarChar(200), ref).input("por", sql.Int, por)
      .query(`INSERT INTO MinisterioMenoresPoliticaAceites (MembroId, Versao, TextoHash, Forma, Referencia, RegistradoPorMembroId) VALUES (@m, @v, @h, 'FICHA_FISICA', @ref, @por); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`);
    await registrarAuditoria({ tabela: "MinisterioMenoresPoliticaAceites", registroId: r.recordset[0].id, acao: "MENORES_POLITICA_REGISTRADA", usuarioId: por, dadosDepois: { membroId, versao: mm.POLITICA_VERSAO, referenciaTamanho: ref.length } });
  } catch (e) {
    if (duplicado(e)) return { sucesso: false, mensagem: "Esta pessoa já aceitou esta versão da política." };
    throw e;
  }
  return { sucesso: true, mensagem: `Aceite de ${m.Nome} registrado em ficha.` };
}

// ---------------------------------------------------------------
// Ficha cadastral atualizada (semestral)
// ---------------------------------------------------------------

async function confirmarFicha(pool, { membroId, por, confirmo }) {
  const v = mm.validarConfirmacaoFicha({ confirmo });
  if (!v.valido) return { sucesso: false, mensagem: v.mensagem };
  const hab = await habMod.buscarHabilitacaoPorMembro(pool, membroId);
  if (!hab) return { sucesso: false, mensagem: "A habilitação desta pessoa ainda não foi aberta: ela é aberta em Habilitação de Voluntários (a Secretaria da congregação inicia)." };
  await pool.request().input("id", sql.Int, hab.habilitacaoId).query(`UPDATE VoluntariosHabilitacao SET FichaAtualizadaEm = SYSUTCDATETIME(), AtualizadoEm = SYSUTCDATETIME() WHERE HabilitacaoId = @id`);
  await registrarAuditoria({ tabela: "VoluntariosHabilitacao", registroId: hab.habilitacaoId, acao: "MENORES_FICHA_CONFIRMADA", usuarioId: por, dadosDepois: { membroId } });
  return { sucesso: true, mensagem: "Ficha confirmada. Ela vale por mais 6 meses." };
}

// ---------------------------------------------------------------
// Auto-denúncia (Regimento Art. 133 §5º, V)
// ---------------------------------------------------------------

async function diretoria(pool) {
  const { resolverDestinatariosPorPermissao } = require("./notificacoes");
  // Só quem tem a permissão num papel de nível GLOBAL (a Diretoria Executiva e o Conselho de Ética): o aviso cita o nome de quem se comunicou.
  return (await resolverDestinatariosPorPermissao(pool, { permissao: "vistoria_antecedentes", nivel: "GLOBAL" })).map((d) => ({ membroId: d.membroId, nome: d.nome, email: d.email }));
}

async function declararAutoDenuncia(pool, { membroId, dados, hoje = hojeBrasilia(), deps }) {
  const v = mm.validarAutoDenuncia(dados, { hoje });
  if (!v.valido) return { sucesso: false, mensagem: v.mensagem };
  const m = await lerMembro(pool, membroId);
  if (!m) return { sucesso: false, mensagem: "Pessoa não encontrada." };
  // Uma comunicação em aberto por vez: o que a Diretoria precisa é decidir, não receber a mesma coisa repetida.
  const aberta = (await pool.request().input("m", sql.Int, membroId).query(`SELECT TOP 1 AutoDenunciaId FROM MinisterioMenoresAutoDenuncias WHERE MembroId = @m AND (Decisao IS NULL OR (Decisao = 'AFASTADO_PREVENTIVAMENTE' AND LiberadoEm IS NULL))`)).recordset[0];
  if (aberta) return { sucesso: false, mensagem: "Você já comunicou à Diretoria e a decisão ainda está pendente. Se houve fato novo, fale diretamente com a Diretoria Executiva." };
  const JA_COMUNICOU = { sucesso: false, mensagem: "Você já comunicou à Diretoria e a decisão ainda está pendente. Se houve fato novo, fale diretamente com a Diretoria Executiva." };
  let r;
  try {
    r = await pool.request().input("m", sql.Int, membroId).input("t", sql.NVarChar(20), v.dados.tipo).input("d", sql.Date, v.dados.dataCiencia)
      .query(`INSERT INTO MinisterioMenoresAutoDenuncias (MembroId, Tipo, DataCiencia) VALUES (@m, @t, @d); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`);
  } catch (e) {
    if (duplicado(e)) return JA_COMUNICOU;     // duas declarações ao mesmo tempo: a segunda bate no índice único (uma sem decisão por pessoa)
    throw e;
  }
  const id = r.recordset[0].id;
  // A trilha só diz que houve a comunicação: nem o tipo nem a data (quem lê a auditoria não é a Diretoria).
  // A trilha NÃO diz quem comunicou nem o quê (quem lê a auditoria não é a Diretoria, e o ato é reservado): registroId 0 e nenhum usuário. O elo fica só na tabela, restrita.
  await registrarAuditoria({ tabela: "MinisterioMenoresAutoDenuncias", registroId: 0, acao: "MENORES_AUTODENUNCIA", usuarioId: null, dadosDepois: {} });
  // Por cautela, o contato com menores já fica suspenso (a aptidão enxerga a comunicação em aberto): tira das escalas futuras agora, sem esperar a rotina. Se a retirada
  // falhar, a comunicação já está gravada: a Diretoria é avisada do mesmo jeito e a rotina diária refaz a retirada.
  let retirada = { alocacoes: 0 };
  try { retirada = await retirarInaptosDasEscalas(pool, { hoje, membroId, deps }); } catch (e) { retirada = { alocacoes: 0, falhou: true }; }
  const dir = await diretoria(pool);
  if (dir.length) await notificarAgora(pool, { regraChave: "MENORES_AUTODENUNCIA", destinatarios: dir, mensagem: mm.textoAutoDenuncia(), referenciaId: id, referenciaTabela: "MinisterioMenoresAutoDenuncias", deps });
  await notificarAgora(pool, { regraChave: "MENORES_AUTODENUNCIA_DECIDIDA", destinatarios: [destinatarioDe(m)], mensagem: mm.textoAutoDenunciaPessoa(), referenciaId: id * 2, referenciaTabela: "MinisterioMenoresAutoDenuncias", limiteDia: 2, deps });
  return { sucesso: true, autoDenunciaId: id, escalasDesmarcadas: retirada.alocacoes, mensagem: "Comunicação recebida pela Diretoria Executiva. Obrigado por avisar. Por cautela, o seu contato com menores fica suspenso até a decisão, o que não é punição e não afeta os seus outros serviços." };
}

function mapearAutoDenuncia(x, { comPessoa = false } = {}) {
  return {
    autoDenunciaId: x.AutoDenunciaId, membroId: x.MembroId, ...(comPessoa ? { nome: x.Nome, congregacaoNome: x.CongregacaoNome || null } : {}),
    tipo: x.Tipo, tipoRotulo: mm.TIPOS_AUTODENUNCIA[x.Tipo], dataCiencia: mm.paraIso(x.DataCiencia), declaradaEm: isoInstante(x.DeclaradaEm),
    decisao: x.Decisao || null, decisaoRotulo: x.Decisao ? mm.DECISOES_AUTODENUNCIA[x.Decisao] : null, decididaEm: isoInstante(x.DecididaEm), decisaoObservacao: x.DecisaoObservacao || null,
    liberadoEm: isoInstante(x.LiberadoEm), liberacaoObservacao: x.LiberacaoObservacao || null,
    situacao: !x.Decisao ? "AGUARDANDO_DECISAO" : x.Decisao === "MANTIDO" ? "MANTIDO" : x.LiberadoEm ? "LIBERADO" : "AFASTADO"
  };
}

// A fila da Diretoria: as sem decisão e as de afastamento ainda não levantado primeiro.
async function listarAutoDenuncias(pool, { abertas = false, limite = 100 } = {}) {
  const filtro = abertas ? "WHERE (a.Decisao IS NULL OR (a.Decisao = 'AFASTADO_PREVENTIVAMENTE' AND a.LiberadoEm IS NULL))" : "";
  const r = await pool.request().input("lim", sql.Int, Math.min(Math.max(Number(limite) || 100, 1), 300)).query(`
    SELECT TOP (@lim) a.*, m.Nome, c.Nome AS CongregacaoNome FROM MinisterioMenoresAutoDenuncias a JOIN MembroReferencia m ON m.MembroId = a.MembroId LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    ${filtro} ORDER BY CASE WHEN a.Decisao IS NULL THEN 0 WHEN a.Decisao = 'AFASTADO_PREVENTIVAMENTE' AND a.LiberadoEm IS NULL THEN 1 ELSE 2 END, a.AutoDenunciaId DESC`);
  return r.recordset.map((x) => mapearAutoDenuncia(x, { comPessoa: true }));
}

async function buscarAutoDenuncia(pool, id) {
  const r = await pool.request().input("id", sql.Int, id).query(`SELECT a.*, m.Nome, c.Nome AS CongregacaoNome FROM MinisterioMenoresAutoDenuncias a JOIN MembroReferencia m ON m.MembroId = a.MembroId LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE a.AutoDenunciaId = @id`);
  return r.recordset[0] || null;
}

async function decidirAutoDenuncia(pool, { autoDenunciaId, dados, por, hoje = hojeBrasilia(), deps }) {
  const a = await buscarAutoDenuncia(pool, autoDenunciaId);
  if (!a) return { sucesso: false, mensagem: "Comunicação não encontrada." };
  const v = mm.validarDecisaoAutoDenuncia(dados, { atorId: por, membroId: a.MembroId });
  if (!v.valido) return { sucesso: false, proibido: v.proibido, mensagem: v.mensagem };
  if (a.Decisao) return { sucesso: false, mensagem: "Esta comunicação já foi decidida." };
  const u = await pool.request().input("id", sql.Int, autoDenunciaId).input("d", sql.NVarChar(26), v.dados.decisao).input("por", sql.Int, por).input("obs", sql.NVarChar(300), v.dados.observacao)
    .query(`UPDATE MinisterioMenoresAutoDenuncias SET Decisao = @d, DecididaPorMembroId = @por, DecididaEm = SYSUTCDATETIME(), DecisaoObservacao = @obs WHERE AutoDenunciaId = @id AND Decisao IS NULL`);
  if (!u.rowsAffected || u.rowsAffected[0] === 0) return { sucesso: false, mensagem: "Esta comunicação já foi decidida." };
  await registrarAuditoria({ tabela: "MinisterioMenoresAutoDenuncias", registroId: autoDenunciaId, acao: "MENORES_AUTODENUNCIA_DECIDIDA", usuarioId: por, dadosDepois: { observacaoTamanho: v.dados.observacao.length } });
  const pessoa = await lerEmail(pool, a.MembroId);
  if (pessoa) await notificarAgora(pool, { regraChave: "MENORES_AUTODENUNCIA_DECIDIDA", destinatarios: [pessoa], mensagem: mm.textoAutoDenunciaDecidida({ decisao: v.dados.decisao }), referenciaId: autoDenunciaId * 2 + 1, referenciaTabela: "MinisterioMenoresAutoDenuncias", limiteDia: 2, deps });
  return { sucesso: true, mensagem: v.dados.decisao === "MANTIDO" ? "Decisão registrada: a pessoa volta a poder servir com menores, desde que a habilitação esteja em dia." : "Decisão registrada: a pessoa fica afastada preventivamente do ministério com menores até a Diretoria levantar o afastamento." };
}

async function liberarAutoDenuncia(pool, { autoDenunciaId, dados, por, deps }) {
  const a = await buscarAutoDenuncia(pool, autoDenunciaId);
  if (!a) return { sucesso: false, mensagem: "Comunicação não encontrada." };
  const v = mm.validarLiberacaoAutoDenuncia(dados, { atorId: por, membroId: a.MembroId });
  if (!v.valido) return { sucesso: false, proibido: v.proibido, mensagem: v.mensagem };
  if (a.Decisao !== "AFASTADO_PREVENTIVAMENTE") return { sucesso: false, mensagem: "Só se levanta um afastamento preventivo já decidido." };
  if (a.LiberadoEm) return { sucesso: false, mensagem: "Este afastamento já foi levantado." };
  const u = await pool.request().input("id", sql.Int, autoDenunciaId).input("por", sql.Int, por).input("obs", sql.NVarChar(300), v.dados.observacao)
    .query(`UPDATE MinisterioMenoresAutoDenuncias SET LiberadoEm = SYSUTCDATETIME(), LiberadoPorMembroId = @por, LiberacaoObservacao = @obs WHERE AutoDenunciaId = @id AND Decisao = 'AFASTADO_PREVENTIVAMENTE' AND LiberadoEm IS NULL`);
  if (!u.rowsAffected || u.rowsAffected[0] === 0) return { sucesso: false, mensagem: "Este afastamento já foi levantado." };
  await registrarAuditoria({ tabela: "MinisterioMenoresAutoDenuncias", registroId: autoDenunciaId, acao: "MENORES_AUTODENUNCIA_LIBERADA", usuarioId: por, dadosDepois: { observacaoTamanho: v.dados.observacao.length } });
  const pessoa = await lerEmail(pool, a.MembroId);
  if (pessoa) await notificarAgora(pool, { regraChave: "MENORES_AUTODENUNCIA_DECIDIDA", destinatarios: [pessoa], mensagem: mm.textoAutoDenunciaDecidida({ decisao: "MANTIDO" }), referenciaId: autoDenunciaId * 2 + 1000000, referenciaTabela: "MinisterioMenoresAutoDenuncias", limiteDia: 2, deps });
  return { sucesso: true, mensagem: "Afastamento levantado: a pessoa volta a poder servir com menores, desde que a habilitação esteja em dia." };
}

// ---------------------------------------------------------------
// Detectores diários (motor de avisos da vB.2)
// ---------------------------------------------------------------

async function gestoresDaCongregacao(pool, congregacaoId) {
  const psc = require("./psc");
  return (await psc.resolverDestinatariosDaCongregacao(pool, { permissao: "habilitacao_voluntarios", congregacaoId })).map((d) => ({ membroId: d.membroId, nome: d.nome, email: d.email }));
}
function unicosPorMembro(lista) {
  const vistos = new Set();
  return lista.filter((d) => d && !vistos.has(d.membroId) && vistos.add(d.membroId));
}

// A escada de avisos de vencimento (60, 30 e 15 dias). Uma rodada por degrau, cada uma ligada à sua regra. Quem já está bloqueado não recebe aviso de vencimento
// (o aviso útil, então, é o do próprio bloqueio). A referência leva o ciclo de validade: a renovação reabre a escada.
async function detectarVencimentos(pool, { faixa, hoje = hojeBrasilia() } = {}) {
  const linhas = await linhasDoPainel(pool, { hoje, cache: true });
  const gestores = new Map();       // a secretaria é buscada UMA vez por congregação na rodada
  const gestoresDe = async (congregacaoId) => { if (!gestores.has(congregacaoId)) gestores.set(congregacaoId, await gestoresDaCongregacao(pool, congregacaoId)); return gestores.get(congregacaoId); };
  const ebdPorCongregacao = new Map();
  const gestaoEbdDe = async (congregacaoId) => {
    if (!ebdPorCongregacao.has(congregacaoId)) {
      let lista = [];
      try { lista = (await require("./psc").resolverDestinatariosDaCongregacao(pool, { permissao: "ebd_gestao", congregacaoId })).map((d) => ({ membroId: d.membroId, nome: d.nome, email: d.email })); } catch (e) { /* o aviso à pessoa e à secretaria segue */ }
      ebdPorCongregacao.set(congregacaoId, lista);
    }
    return ebdPorCongregacao.get(congregacaoId);
  };
  const fatos = [];
  for (const l of linhas) {
    const ap = l.aptidao;
    if (!ap || !ap.apto || !ap.habilitacaoId) continue;
    const itens = mm.itensAVencer(ap.validades, hoje).filter((i) => mm.faixaDeAlerta(i.dias) === faixa);
    if (!itens.length) continue;
    const proximo = itens[0];
    const referenciaId = mm.referenciaDoAviso(ap.habilitacaoId, proximo.data);
    const pessoa = await lerEmail(pool, l.membroId);
    if (pessoa) fatos.push({ referenciaId, destinatarios: [pessoa], fatoGerador: mm.textoVencendo({ itens, faixa, comTurmas: Array.isArray(l.turmas) && l.turmas.length > 0 }) });
    // Os líderes das equipes e a secretaria da congregação sabem com a mesma antecedência (não é só problema do voluntário). Do professor de turma da EBD com menores
    // (Trava 7-B), sabe também a gestão da EBD da congregação da turma: é quem a retirada da turma avisa no dia do vencimento.
    const lideres = [];
    for (const e of l.equipes) if (e.liderMembroId && e.liderMembroId !== l.membroId) { const d = await lerEmail(pool, e.liderMembroId); if (d) lideres.push(d); }
    const turmas = l.turmas || [];
    const gestaoEbd = [];
    for (const c of new Set(turmas.map((t) => t.congregacaoId))) gestaoEbd.push(...(await gestaoEbdDe(c)));
    const destinatarios = unicosPorMembro([...lideres, ...(await gestoresDe(l.congregacaoId)), ...gestaoEbd]).filter((d) => d.membroId !== l.membroId);
    if (destinatarios.length) {
      const lista = itens.map((i) => `${i.rotulo} (${mm.formatarDataBr(i.data)})`).join(", ");
      const onde = turmas.length ? (l.equipes.length ? "das escalas e das turmas da EBD com menores" : "das turmas da EBD com menores") : "das escalas com menores";
      fatos.push({ referenciaId, destinatarios, fatoGerador: `Ministério com menores: a habilitação de ${l.nome} vence em até ${faixa} dias — ${lista}. Acompanhe a renovação: no dia do vencimento a pessoa sai automaticamente ${onde}.`.slice(0, 1000) });
    }
  }
  return fatos;
}

// Dois adultos por sala: confere os próximos dias. Avisa o líder da equipe e a secretaria da congregação UMA vez por (serviço, equipe).
async function detectarSalasSemSegundoAdulto(pool, { hoje = hojeBrasilia() } = {}) {
  const dias = await lerPrazoDias(pool, mm.SIGLAS_PRAZO.salaAlertaDias, mm.SALA_ALERTA_DIAS_PADRAO);
  const rq = pool.request().input("hoje", sql.Date, hoje).input("ate", sql.Date, mm.somarDiasIso(hoje, dias));
  const servicos = (await rq.query(`
    SELECT s.ServicoId FROM EscalasServicos s
    WHERE s.Status = 'PUBLICADA' AND CAST(s.DataHora AS DATE) BETWEEN @hoje AND @ate AND (
      EXISTS (SELECT 1 FROM EscalasAlocacoes a JOIN EscalasEquipes e ON e.EquipeId = a.EquipeId AND e.ContatoComMenores = 1 WHERE a.ServicoId = s.ServicoId AND a.Status IN (${STATUS_ATIVOS_SQL}))
      OR EXISTS (SELECT 1 FROM MinisterioMenoresSalas sa JOIN EscalasEquipes e ON e.EquipeId = sa.EquipeId AND e.ContatoComMenores = 1 WHERE sa.ServicoId = s.ServicoId AND sa.CriancasPrevistas > 0))`)).recordset.map((x) => x.ServicoId);
  if (!servicos.length) return [];
  const salas = await salasDosServicos(pool, servicos, { hoje });
  const fatos = [];
  for (const s of salas) {
    // Só o que é gente: proporção e um adulto sozinho. (Faltar a faixa ou o número de crianças é pendência de cadastro, avisada na hora de publicar.)
    if (!s.avaliacao.problemas.some((p) => p.codigo === "UM_ADULTO_SOZINHO" || p.codigo === "PROPORCAO" || p.codigo === "ESCALADO_SEM_HABILITACAO")) continue;
    const lider = s.liderMembroId ? await lerEmail(pool, s.liderMembroId) : null;
    const destinatarios = unicosPorMembro([lider, ...(await gestoresDaCongregacao(pool, s.congregacaoId))]);
    if (!destinatarios.length) continue;
    const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" }).format(s.dataHora instanceof Date ? s.dataHora : new Date(s.dataHora));
    fatos.push({ referenciaId: mm.referenciaDaSala(s.servicoId, s.equipeId, s.adultos), destinatarios, fatoGerador: mm.textoSalaSemAdulto({ equipe: s.equipeNome, dataHora: quando, adultos: s.adultos, necessarios: s.avaliacao.necessarios }) });
  }
  return fatos;
}

// Aviso mensal à Diretoria: quem serve com menores e precisa de certidões novas (já sem elas, ou vencendo em 60 dias).
async function detectarVistoriasARenovar(pool, { hoje = hojeBrasilia() } = {}) {
  const linhas = await linhasDoPainel(pool, { hoje, cache: true });
  const nomes = [];
  for (const l of linhas) {
    const v = l.aptidao.validades.antecedentes;
    const falta = ["AUSENTE", "INCOMPLETO", "VENCIDO"].includes(v.situacao);
    const vencendo = v.situacao === "VIGENTE" && v.validoAte && mm.diasEntreIso(hoje, v.validoAte) <= Math.max(...mm.ALERTAS_DIAS);
    if ((falta || vencendo) && l.aptidao.contaComoAdulto !== false) nomes.push(l.nome);
  }
  if (!nomes.length) return [];
  const dir = await diretoria(pool);
  if (!dir.length) return [];
  return [{ referenciaId: chaveMensal(hoje), destinatarios: dir, fatoGerador: mm.textoVistoriasARenovar({ total: nomes.length, nomes }) }];
}

// A decisão pendente é cobrada da Diretoria todo dia, até sair. A referência leva os dias desde a declaração (cada dia é um aviso).
async function detectarAutoDenunciaPendente(pool, { hoje = hojeBrasilia() } = {}) {
  const lembrete = await lerPrazoDias(pool, mm.SIGLAS_PRAZO.autodenunciaLembreteDias, mm.AUTODENUNCIA_LEMBRETE_DIAS_PADRAO);
  const r = await pool.request().query(`SELECT a.AutoDenunciaId, a.DeclaradaEm FROM MinisterioMenoresAutoDenuncias a WHERE a.Decisao IS NULL`);
  if (!r.recordset.length) return [];
  const dir = await diretoria(pool);
  if (!dir.length) return [];
  const fatos = [];
  for (const x of r.recordset) {
    const declarada = dataBr(x.DeclaradaEm);
    if (!declarada) continue;
    const dias = mm.diasEntreIso(declarada, hoje);
    if (dias < lembrete) continue;
    fatos.push({ referenciaId: x.AutoDenunciaId * 1000 + Math.min(dias, 999), destinatarios: dir, fatoGerador: mm.textoAutoDenunciaPendente({ dias }) });
  }
  return fatos;
}

// ---------------------------------------------------------------
// LGPD: retenção do IP e direito de acesso do titular
// ---------------------------------------------------------------

async function anonimizarIpsVencidos(pool, { hoje = hojeBrasilia() } = {}) {
  const dias = await lerPrazoDias(pool, "VOLUNTARIADO_IP_RETENCAO_DIAS", vol.IP_RETENCAO_DIAS_PADRAO);
  const limite = mm.somarDiasIso(hoje, -dias);
  const r = await pool.request().input("limite", sql.Date, limite).query(`
    UPDATE MinisterioMenoresPoliticaAceites SET EnderecoIp = N'anonimizado', CadeiaCabecalhos = NULL
    WHERE EnderecoIp IS NOT NULL AND EnderecoIp <> N'anonimizado' AND CAST(AceitoEm AS DATE) < @limite`);
  const total = r.rowsAffected ? r.rowsAffected.reduce((s, n) => s + n, 0) : 0;
  if (total > 0) await registrarAuditoria({ tabela: "MinisterioMenoresPoliticaAceites", registroId: 0, acao: "MENORES_IP_ANONIMIZADO", usuarioId: null, dadosDepois: { quantidade: total, retencaoDias: dias, referencia: hoje } });
  return { anonimizados: total, retencaoDias: dias };
}

// O direito de acesso do titular (LGPD art. 18, I): o que a Igreja guarda sobre a PRÓPRIA pessoa no ministério com menores.
async function dadosDoTitular(pool, membroId) {
  const pol = (await pool.request().input("m", sql.Int, membroId).query(`SELECT Versao, Forma, AceitoEm, EnderecoIp, Referencia FROM MinisterioMenoresPoliticaAceites WHERE MembroId = @m ORDER BY AceiteId DESC`)).recordset;
  const hab = await habMod.buscarHabilitacaoPorMembro(pool, membroId);
  // A retirada é de uma equipe de escala OU de uma turma da EBD (migração 145: EquipeId ficou opcional). Antes o JOIN com as equipes escondia a retirada da turma (Trava 7-B).
  const ret = (await pool.request().input("m", sql.Int, membroId).query(`
    SELECT r.RetiradoEm, r.AlocacoesCanceladas, r.EquipeId, r.TurmaId, e.Nome AS EquipeNome, t.Nome AS TurmaNome
    FROM MinisterioMenoresRetiradas r LEFT JOIN EscalasEquipes e ON e.EquipeId = r.EquipeId LEFT JOIN EbdTurmas t ON t.TurmaId = r.TurmaId
    WHERE r.MembroId = @m ORDER BY r.RetiradaId DESC`)).recordset;
  const auto = (await pool.request().input("m", sql.Int, membroId).query(`SELECT * FROM MinisterioMenoresAutoDenuncias WHERE MembroId = @m ORDER BY AutoDenunciaId DESC`)).recordset;
  const cad = (await pool.request().input("m", sql.Int, membroId).query(`SELECT Fonte, Resultado, ConsultadoEm FROM MinisterioMenoresCadastroNacional WHERE MembroId = @m ORDER BY ConsultaId DESC`)).recordset;
  return {
    politicaDeComunicacao: pol.map((x) => ({ versao: x.Versao, forma: x.Forma, aceitoEm: isoInstante(x.AceitoEm), enderecoIp: x.EnderecoIp || null, referencia: x.Referencia || null })),
    fichaConfirmadaEm: hab ? isoInstante(hab.fichaAtualizadaEm) : null,
    // `origem` diz de onde a pessoa saiu; na turma não há escala desmarcada (sai o vínculo de professor), e `equipe` leva um rótulo legível para a tela que ainda só lê esse campo.
    retiradasDaEscala: ret.map((x) => (x.TurmaId != null && x.EquipeId == null
      ? { origem: "TURMA_EBD", equipe: x.TurmaNome ? `Turma ${x.TurmaNome} (EBD)` : "Turma da EBD", turma: x.TurmaNome || null, em: isoInstante(x.RetiradoEm), escalasDesmarcadas: 0 }
      : { origem: "EQUIPE", equipe: x.EquipeNome, turma: null, em: isoInstante(x.RetiradoEm), escalasDesmarcadas: x.AlocacoesCanceladas })),
    comunicacoesADiretoria: auto.map((x) => mapearAutoDenuncia(x)),
    consultasAoCadastroNacional: cad.map((x) => ({ fonte: x.Fonte, resultado: x.Resultado, em: isoInstante(x.ConsultadoEm) })),
    aviso: "A validade das certidões é calculada pela data de emissão das certidões do Termo de Vistoria (que aparece no bloco de vistorias). A Igreja guarda só o código (hash) de cada certidão, nunca o documento."
  };
}

module.exports = {
  lerPrazos, lerPrazosFaixas, carregarFatos, aptidaoEmLote, aptidaoDe, equipeComMenores, aptosParaEquipe, motivoCurto, conferirParaServir, trocaPreservaAdultos, antecedentesDe,
  salasDosServicos, avaliarPublicacao, definirFaixaEquipe, definirCriancasPrevistas, criancasPrevistasDoServico,
  retirarInaptosDasEscalas, retirarInaptosDasTurmas, encerrarPresencasDeInaptos, textoSaidaObrigatoria, aptosParaTurma, turmaComMenores, turmasSemMarcaQueParecemInfantis, voluntariosComMenores, linhasDoPainel, limparCacheDoPainel, equipesSemMarcaQueParecemInfantis, painel, minhaSituacao,
  aceitarPolitica, registrarPoliticaManual, confirmarFicha,
  declararAutoDenuncia, listarAutoDenuncias, decidirAutoDenuncia, liberarAutoDenuncia, mapearAutoDenuncia,
  detectarVencimentos, detectarSalasSemSegundoAdulto, detectarVistoriasARenovar, detectarAutoDenunciaPendente,
  anonimizarIpsVencidos, dadosDoTitular
};
