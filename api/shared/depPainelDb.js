// shared/depPainelDb.js (#194, 22/12/2026) — os relatórios dos departamentos EM CONJUNTO: o painel do mês e o lembrete, a fila de quem confere, o aceite em lote, o
// consolidado e o mês a mês. Quem vê o quê sai dos papéis (depRelatorios.papeisDe): cada par departamento × congregação é conferido aqui, um por um, e o
// banco só lê esses pares.
const { sql } = require("./db");
const datas = require("./dataBrasilia");
const L = require("./finLancamentos");
const D = require("./depDinheiro");
const R = require("./depRelatorios");
const C = require("./depConsolidado");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const { CAMPOS_AUTOMATICOS_AFILIACAO } = require("./relatoriosDepartamentais");
const { criarNotificacao } = require("./notificacoes");
const { anoEMes, prazoDoBanco, valorDoBanco } = require("./depFichaDb");
const { donosDosRelatorios } = require("./depQuemCuida");
const { ordemPorNumero } = require("./ordemCongregacoes");

const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const centavos = (v) => L.centavosDoBanco(v) || 0;
const chaveDe = (dep, cong) => `${dep}/${cong}`;
const PARES = "JOIN OPENJSON(@pares) WITH (d INT, c INT) e ON e.d = r.DepartamentoId AND e.c = r.CongregacaoId";

/** os departamentos, as congregações e os pares que quem pergunta alcança, com os filtros da tela */
async function alcance(pedir, papeis, { departamento = null, area = null, congregacao = null } = {}) {
  const [deps, congs] = (await pedir().query(`
    SELECT d.DepartamentoId, d.Nome, d.Sigla, d.Tipo FROM Departamentos d WHERE d.Ativo = 1
      AND EXISTS (SELECT 1 FROM SchemasRelatorioDepartamental s WHERE s.DepartamentoId = d.DepartamentoId AND s.DataVigenciaFim = '99991231') ORDER BY d.Numero, d.DepartamentoId;
    SELECT c.CongregacaoId, c.Nome, c.AreaId, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1 ORDER BY CASE WHEN a.AreaId IS NULL THEN 1 ELSE 0 END, ${ordemPorNumero("a")}, ${ordemPorNumero("c")}`)).recordsets;
  const departamentos = new Map(), congregacoes = new Map(), pares = new Map();
  for (const x of deps) {
    if (departamento && Number(x.DepartamentoId) !== departamento) continue;
    for (const y of congs) {
      const cong = { id: Number(y.CongregacaoId), nome: y.Nome, areaId: Number(y.AreaId) || 0, area: y.Area || "Sem área" };
      if ((congregacao && cong.id !== congregacao) || (area && cong.areaId !== area)) continue;
      const meus = R.papeisNoRelatorio(papeis, { departamentoId: x.DepartamentoId, congregacaoNome: y.Nome });
      if (!meus.length) continue;
      const dep = { id: Number(x.DepartamentoId), nome: x.Nome, sigla: R.siglaNaTela(x.Sigla, x.Nome), tipo: x.Tipo };
      departamentos.set(dep.id, dep);
      congregacoes.set(cong.id, cong);
      pares.set(chaveDe(dep.id, cong.id), { dep, cong, papeis: meus });
    }
  }
  return { departamentos: [...departamentos.values()], congregacoes: [...congregacoes.values()], pares, json: JSON.stringify([...pares.values()].map((p) => ({ d: p.dep.id, c: p.cong.id }))) };
}

/** os relatórios de um mês dos pares alcançados, com os comprovantes: Map "dep/cong" → relatório */
async function doMes(pedir, a, mes, { travar = false } = {}) {
  const { ano, numero } = anoEMes(mes);
  const [prazo, rel, comps] = (await pedir().input("ano", sql.Int, ano).input("m", sql.Int, numero).input("mes", sql.Date, mes).input("pares", sql.NVarChar(sql.MAX), a.json).query(`
    SELECT TOP 1 ValeDesde, DiaLocal, DiaArea, DiaGeral, DiaSecretaria FROM DepPrazos WHERE ValeDesde <= @mes ORDER BY ValeDesde DESC;
    SELECT r.RelatorioDepartamentalId, r.DepartamentoId, r.CongregacaoId, r.Status, r.PreenchidoNivel, r.DevolvidoAte, r.DataEnvio, r.NaContaDaIgreja, r.TotalDoMes, r.ValorParaGeral, r.ValorParaLocal,
           CASE WHEN EXISTS (SELECT 1 FROM AprovacoesRelatorioDepartamental p WHERE p.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND p.NivelAprovador = N'LOCAL' AND p.Acao = N'CORRIGIU') THEN 1 ELSE 0 END AS LocalCorrigiu,
           (SELECT COUNT(*) FROM DepCorrecoes k JOIN AprovacoesRelatorioDepartamental p ON p.AprovacaoId = k.AprovacaoId WHERE p.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND p.NivelAprovador = N'AREA') AS MudancasDaArea
    FROM RelatoriosDepartamentais r ${travar ? "WITH (UPDLOCK, HOLDLOCK)" : ""} ${PARES} WHERE r.AnoReferencia = @ano AND r.MesReferencia = @m;
    SELECT k.RelatorioDepartamentalId, k.Destino, k.Situacao, k.Valor FROM DepComprovantes k JOIN RelatoriosDepartamentais r ON r.RelatorioDepartamentalId = k.RelatorioDepartamentalId ${PARES}
    WHERE r.AnoReferencia = @ano AND r.MesReferencia = @m AND k.Situacao <> 'SUBSTITUIDO'`)).recordsets;
  const lim = R.limites(mes, prazoDoBanco(prazo[0])), hoje = datas.hojeBrasilia();
  const porRelatorio = new Map();
  for (const k of comps) {
    const id = Number(k.RelatorioDepartamentalId);
    if (!porRelatorio.has(id)) porRelatorio.set(id, []);
    porRelatorio.get(id).push({ destino: k.Destino, situacao: k.Situacao, valor: L.centavosDoBanco(k.Valor) });
  }
  const mapa = new Map();
  for (const x of rel) {
    const id = Number(x.RelatorioDepartamentalId), meus = porRelatorio.get(id) || [], enviado = x.Status !== "RASCUNHO";
    const conta = { total: centavos(x.TotalDoMes), GERAL: centavos(x.ValorParaGeral), LOCAL: x.NaContaDaIgreja ? centavos(x.ValorParaLocal) : 0 };
    const partes = Object.fromEntries(["GERAL", "LOCAL"].map((d) => [d, enviado ? D.situacaoDaParte(conta[d], meus.filter((k) => k.destino === d)) : "NAO_PRECISA"]));
    mapa.set(chaveDe(x.DepartamentoId, x.CongregacaoId), { id, status: x.Status, preenchidoNivel: x.PreenchidoNivel, devolvidoAte: iso(x.DevolvidoAte), enviadoEm: x.DataEnvio, conta, partes,
      localCorrigiu: Number(x.LocalCorrigiu) === 1, mudancasDaArea: Number(x.MudancasDaArea), naoBate: Object.values(partes).some((s) => s === "NAO_BATE" || s === "FALTA") });
  }
  return { mapa, lim, hoje };
}
const VAZIO = { status: "RASCUNHO", preenchidoNivel: null, devolvidoAte: null, naoBate: false };

/** quem são os líderes locais de cada par, pela Estrutura e por Permissões (o cargo vago aparece na tela): Map "dep/cong" → [{ id, nome }] */
async function lideresLocais(pedir, a, hoje) {
  const r = await pedir().input("pares", sql.NVarChar(sql.MAX), a.json).input("hoje", sql.Date, hoje).query(`
    SELECT DISTINCT l.DepartamentoId, l.EscopoId, m.MembroId, m.Nome FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId JOIN MembroReferencia m ON m.MembroId = l.MembroId
    JOIN OPENJSON(@pares) WITH (d INT, c INT) e ON e.d = l.DepartamentoId AND e.c = l.EscopoId
    WHERE l.EscopoTipo = N'CONGREGACAO' AND p.Nivel = N'CONGREGACAO' AND m.Status = 'ATIVO' AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje)
      AND (',' + p.Permissoes + ',') LIKE N'%,relatorios_departamentais,%' ORDER BY m.Nome`);
  const mapa = new Map();
  const juntar = (k, id, nome) => { const l = mapa.get(k) || []; if (!l.some((y) => y.id === id)) mapa.set(k, [...l, { id, nome }]); };
  for (const x of await donosDosRelatorios(pedir(), [...new Set([...a.pares.values()].map((p) => p.cong.id))])) {
    const k = chaveDe(x.departamentoId, x.congregacaoId);
    if (x.departamentoId && a.pares.has(k)) juntar(k, x.membroId, x.nome);
  }
  for (const x of r.recordset) juntar(chaveDe(x.DepartamentoId, x.EscopoId), Number(x.MembroId), x.Nome);
  return mapa;
}

/** o que ainda falta em cada rascunho do mês: Map id do relatório → { domingos, semAcoes, semFoto } */
async function rascunhos(pedir, a, mes) {
  const { ano, numero } = anoEMes(mes);
  const r = await pedir().input("pares", sql.NVarChar(sql.MAX), a.json).input("mes", sql.Date, mes).input("ano", sql.Int, ano).input("m", sql.Int, numero).query(`
    SELECT r.RelatorioDepartamentalId AS id, MAX(CAST(c.PermiteSemanal AS INT)) AS porDomingo, COUNT(DISTINCT v.NumeroDomingo) AS domingos, MAX(CASE WHEN c.Grupo = N'ACOES' THEN 1 ELSE 0 END) AS temAcoes,
           SUM(CASE WHEN c.Grupo = N'ACOES' THEN v.Valor ELSE 0 END) AS acoes, SUM(CASE WHEN c.Grupo = N'FINANCEIRO' THEN v.Valor ELSE 0 END) AS dinheiro, MAX(CAST(r.NaContaDaIgreja AS INT)) AS naConta,
           SUM(CASE WHEN c.NomeCampo = N'contribuintes' THEN v.Valor ELSE 0 END) AS contribuintes, MAX(g.Tipo) AS rateio, MAX(g.Percentual) AS percentual,
           (SELECT COUNT(DISTINCT k.Destino) FROM DepComprovantes k WHERE k.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND k.Situacao <> 'SUBSTITUIDO') AS comprovantes
    FROM RelatoriosDepartamentais r ${PARES} JOIN CamposFormularioDepartamental c ON c.SchemaRelatorioId = r.SchemaRelatorioId
    LEFT JOIN ValoresCampoRelatorioDepartamental v ON v.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND v.CampoFormularioId = c.CampoFormularioId
    OUTER APPLY (SELECT TOP 1 x.Tipo, x.Percentual FROM DepRegrasRateio x WHERE x.DepartamentoId = r.DepartamentoId AND x.ValeDesde <= @mes ORDER BY x.ValeDesde DESC) g
    WHERE r.AnoReferencia = @ano AND r.MesReferencia = @m AND r.Status = N'RASCUNHO' GROUP BY r.RelatorioDepartamentalId, r.DepartamentoId`);
  return new Map(r.recordset.map((x) => [Number(x.id), R.faltaNoRascunho(x, mes)]));
}
/** quantas pessoas o departamento reúne, hoje, nas congregações do alcance (só com um departamento à vista; secretaria não reúne pessoas) */
async function pessoasDoCadastro(pedir, a) {
  if (a.departamentos.length !== 1 || a.departamentos[0].tipo !== "DEPARTAMENTO") return null;
  return Number((await pedir().input("pares", sql.NVarChar(sql.MAX), a.json).query(`SELECT COUNT(*) AS n FROM MembroReferencia m JOIN OPENJSON(@pares) WITH (d INT, c INT) e ON e.d = m.DepartamentoId AND e.c = m.CongregacaoId
    WHERE m.Status = 'ATIVO' AND m.SituacaoMembro IN (${Object.values(CAMPOS_AUTOMATICOS_AFILIACAO).map((s) => `N'${s}'`).join(", ")})`)).recordset[0].n);
}

const contar = (itens) => ({ de: itens.length, enviados: itens.filter((x) => x.situacao !== "RASCUNHO").length, rascunhos: itens.filter((x) => x.comecou && x.situacao === "RASCUNHO").length,
  naoComecaram: itens.filter((x) => !x.comecou).length, semLider: itens.filter((x) => !x.lider).length, aceitos: itens.filter((x) => x.situacao === "ACEITO").length,
  naoBatem: itens.filter((x) => x.naoBate).length, paraGeral: itens.reduce((s, x) => s + x.paraGeral, 0) });
function porGrupo(itens, id, nome) {
  const g = new Map();
  for (const x of itens) { const k = id(x); if (!g.has(k)) g.set(k, { id: k, nome: nome(x), lista: [] }); g.get(k).lista.push(x); }
  return [...g.values()].map(({ lista, ...x }) => ({ ...x, ...contar(lista) }));
}

const podeLembrarPor = (papeis, r, lim, hoje) => papeis.some((p) => p.papel !== "VE") && R.podeLembrar(r, lim, hoje);
/** o painel do mês: quem mandou, quem falta e o prazo. `itens`: um por relatório (a tela pede quando vai mostrar a lista) */
async function painel(pool, papeis, mes, { comItens = false, por = null, ...filtros } = {}) {
  const pedir = () => pool.request();
  const a = await alcance(pedir, papeis, filtros);
  const { mapa, lim, hoje } = await doMes(pedir, a, mes);
  const lideres = await lideresLocais(pedir, a, hoje), falta = comItens ? await rascunhos(pedir, a, mes) : new Map();
  const itens = [...a.pares].map(([k, p]) => {
    const r = mapa.get(k) || VAZIO, lider = lideres.get(k) || [];
    return { departamento: p.dep.id, sigla: p.dep.sigla, congregacao: p.cong.id, congregacaoNome: p.cong.nome, areaId: p.cong.areaId, area: p.cong.area, comecou: mapa.has(k),
      situacao: R.situacaoEfetiva(r, lim, hoje), lider: lider.length ? lider[0].nome : null, enviadoEm: r.enviadoEm || null, preenchidoPor: r.preenchidoNivel, total: r.conta ? r.conta.total : 0,
      paraGeral: r.conta ? r.conta.GERAL : 0, naoBate: r.naoBate, acoes: Object.keys(R.acoesDe(p.papeis, r, lim, hoje)),
      rascunho: falta.get(r.id) || null, podeLembrar: podeLembrarPor(p.papeis, r, lim, hoje) && lider.some((x) => x.id !== por) };
  });
  const papel = [...R.PAPEIS, "VE"].find((x) => [...a.pares.values()].some((p) => p.papeis[0].papel === x)) || null;   // o mais alto de quem pergunta: a tela escolhe o painel
  return { sucesso: true, hoje, mes: mes.slice(0, 7), papel, limites: lim, vezDe: R.vezDePreencher(lim, hoje), departamentos: a.departamentos, congregacoes: a.congregacoes, numeros: contar(itens), pessoas: await pessoasDoCadastro(pedir, a),
    porDepartamento: porGrupo(itens, (x) => x.departamento, (x) => x.sigla), porArea: porGrupo(itens, (x) => x.areaId, (x) => x.area), ...(comItens ? { itens } : {}) };
}

/** lembrar o líder local de que o relatório do mês falta: o aviso vai ao sino dele, um por dia */
async function lembrar(pool, papeis, { departamentoId, congregacaoId, mes }, { por, avisar = criarNotificacao }) {
  const pedir = () => pool.request(), a = await alcance(pedir, papeis, { departamento: departamentoId, congregacao: congregacaoId });
  const k = chaveDe(departamentoId, congregacaoId), p = a.pares.get(k);
  if (!p) return { sucesso: false, naoExiste: true };
  const { mapa, lim, hoje } = await doMes(pedir, a, mes);
  if (!podeLembrarPor(p.papeis, mapa.get(k) || VAZIO, lim, hoje)) return { sucesso: false, conflito: true, mensagem: "Este relatório não espera mais o líder local." };
  const lideres = ((await lideresLocais(pedir, a, hoje)).get(k) || []).filter((x) => x.id !== por);
  if (!lideres.length) return { sucesso: false, conflito: true, mensagem: "Este departamento está sem líder local." };
  let novos = 0;
  for (const x of lideres) {
    const r = await avisar(pool, { regraChave: "DEP_LEMBRAR_RELATORIO", destinatarioMembroId: x.id, titulo: `O relatório de ${L.nomeDoMes(mes)} ainda não foi enviado`,
      mensagem: `${p.dep.sigla} · ${p.cong.nome}: o prazo do local vai até ${lim.local.slice(8)}/${lim.local.slice(5, 7)}. Abra Departamentos, no menu, complete e envie.`,
      categoria: "SECRETARIA", referenciaTabela: `DepLembrete:${k}/${mes.slice(0, 7)}`, referenciaId: Number(hoje.replaceAll("-", "")) });
    if (r && r.criada) novos += 1;
  }
  const nomes = lideres.map((x) => x.nome).join(" e ");
  return { sucesso: true, mensagem: novos ? `Lembrete enviado: ${nomes}.` : `${nomes} já recebeu o lembrete hoje.` };
}

// ---- a fila de quem confere ----

/** o que espera quem pergunta (confirmar ou aceitar), com os pontos para olhar de cada um */
async function esperando(pedir, papeis, mes, filtros, { travar = false } = {}) {
  const a = await alcance(pedir, papeis, filtros);
  const { mapa, lim, hoje } = await doMes(pedir, a, mes, { travar });
  const lista = [];
  for (const [k, p] of a.pares) {
    const r = mapa.get(k);
    if (!r) continue;
    const acoes = R.acoesDe(p.papeis, r, lim, hoje), acao = ["ACEITAR", "CONFIRMAR"].find((x) => acoes[x]);
    if (acao) lista.push({ k, p, r, acao });
  }
  const { ano, numero } = anoEMes(mes), antes = anoEMes(L.mesAnterior(mes));
  const linhas = lista.length ? (await pedir().input("pares", sql.NVarChar(sql.MAX), JSON.stringify(lista.map((x) => ({ d: x.p.dep.id, c: x.p.cong.id })))).input("ano", sql.Int, ano).input("m", sql.Int, numero)
    .input("ano0", sql.Int, antes.ano).input("m0", sql.Int, antes.numero).query(`
      SELECT r.DepartamentoId, r.CongregacaoId, r.MesReferencia, c.NomeCampo, c.Rotulo, c.TipoDado, v.Valor FROM RelatoriosDepartamentais r ${PARES}
      JOIN ValoresCampoRelatorioDepartamental v ON v.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND v.NumeroDomingo IS NULL
      JOIN CamposFormularioDepartamental c ON c.CampoFormularioId = v.CampoFormularioId
      WHERE r.Status <> N'RASCUNHO' AND r.AnoReferencia >= 2027 AND ((r.AnoReferencia = @ano AND r.MesReferencia = @m) OR (r.AnoReferencia = @ano0 AND r.MesReferencia = @m0))`)).recordset : [];
  const numeros = new Map();
  for (const x of linhas) {
    const k = chaveDe(x.DepartamentoId, x.CongregacaoId);
    if (!numeros.has(k)) numeros.set(k, { campos: [], agora: {}, antes: null });
    const n = numeros.get(k), v = valorDoBanco(x.TipoDado, x.Valor);
    if (Number(x.MesReferencia) === numero) { n.campos.push({ nome: x.NomeCampo, rotulo: x.Rotulo, tipo: x.TipoDado }); n.agora[x.NomeCampo] = v; } else (n.antes = n.antes || {})[x.NomeCampo] = v;
  }
  return { a, mapa, lim, hoje, lista: lista.map((x) => {
    const n = numeros.get(x.k) || { campos: [], agora: {}, antes: null };
    return { ...x, pontos: R.pontosParaOlhar({ campos: n.campos, partes: x.r.partes, corrigidoPeloLocal: x.r.localCorrigiu, valores: n.agora, anteriores: n.antes }) };
  }) };
}
const semNada = (x) => x.acao === "ACEITAR" && !x.pontos.length;

async function fila(pool, papeis, mes, filtros) {
  const { a, mapa, lim, hoje, lista } = await esperando(() => pool.request(), papeis, mes, filtros);
  return { sucesso: true, hoje, mes: mes.slice(0, 7), limites: lim, departamentos: a.departamentos, de: a.pares.size, aceitos: [...mapa.values()].filter((r) => r.status === "ACEITO").length,
    semNadaParaOlhar: lista.filter(semNada).length, itens: lista.map((x) => ({ departamento: x.p.dep.id, sigla: x.p.dep.sigla, congregacao: x.p.cong.id, congregacaoNome: x.p.cong.nome, area: x.p.cong.area,
      situacao: R.situacaoEfetiva(x.r, lim, hoje), acao: x.acao, preenchidoPor: x.r.preenchidoNivel, enviadoEm: x.r.enviadoEm, total: x.r.conta.total, paraGeral: x.r.conta.GERAL, mudancasDaArea: x.r.mudancasDaArea, pontos: x.pontos })) };
}

/** a Secretaria Geral aceita de uma vez os que não têm nada para olhar: a conta é refeita com as linhas travadas, e a gravação é uma só */
async function aceitarEmLote(pool, papeis, mes, filtros, { por }) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    const ids = (await esperando(pedir, papeis, mes, filtros, { travar: true })).lista.filter(semNada).map((x) => x.r.id);
    if (!ids.length) return { sucesso: false, conflito: true, mensagem: "Nenhum relatório está pronto para aceitar agora." };
    await pedir().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("por", sql.Int, por).query(`
      UPDATE r SET Status = N'ACEITO', DevolvidoAte = NULL, AtualizadoEm = SYSUTCDATETIME()
      FROM RelatoriosDepartamentais r JOIN OPENJSON(@ids) j ON CAST(j.value AS INT) = r.RelatorioDepartamentalId;
      INSERT INTO AprovacoesRelatorioDepartamental (RelatorioDepartamentalId, NivelAprovador, Acao, MembroId)
      SELECT CAST(value AS INT), N'SECRETARIA', N'ACEITOU', @por FROM OPENJSON(@ids)`);
    ok = true;
    return { sucesso: true, aceitos: ids.length, mensagem: ids.length === 1 ? "1 relatório aceito." : `${ids.length} relatórios aceitos.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// ---- o consolidado e o mês a mês: só os aceitos ----

const SOMA = (...campos) => `SUM(CASE WHEN c.NomeCampo IN (${campos.map((x) => `N'${x}'`).join(", ")}) THEN v.Valor ELSE 0 END)`;
const NUMEROS = `${SOMA("membrosEmComunhao")} AS EmComunhao, ${SOMA("membrosSemComunhao")} AS SemComunhao, ${SOMA("congregados")} AS Congregados, ${SOMA("casasVisitadas")} AS Casas,
  ${SOMA("criancasEvangelizadas", "jovensEvangelizados", "pessoasEvangelizadas")} AS Evangelizados, ${SOMA("alunosPresentes")} AS Presentes, ${SOMA("ebdsRealizadas")} AS Aulas`;
const ACEITOS_ENTRE = `r.Status = N'ACEITO' AND (r.AnoReferencia > @a0 OR (r.AnoReferencia = @a0 AND r.MesReferencia >= @m0))
      AND (r.AnoReferencia < @a1 OR (r.AnoReferencia = @a1 AND r.MesReferencia <= @m1))`;
/** uma linha por relatório aceito, do mês `de` ao mês `ate` */
async function aceitos(pool, a, de, ate, extra = "") {
  const x = anoEMes(de), y = anoEMes(ate);
  const rs = (await pool.request().input("pares", sql.NVarChar(sql.MAX), a.json).input("a0", sql.Int, x.ano).input("m0", sql.Int, x.numero).input("a1", sql.Int, y.ano).input("m1", sql.Int, y.numero).query(`
    SELECT r.DepartamentoId, r.CongregacaoId, r.AnoReferencia, r.MesReferencia, r.EventosLocal, r.EventosArea, r.EventosGeral,
           r.IntegracaoConversao + r.IntegracaoReconciliacao + r.IntegracaoDeOutraIgreja AS Integracao, r.TotalDoMes, r.ValorParaGeral, r.ValorParaLocal, n.*
    FROM RelatoriosDepartamentais r ${PARES}
    OUTER APPLY (SELECT ${NUMEROS} FROM ValoresCampoRelatorioDepartamental v JOIN CamposFormularioDepartamental c ON c.CampoFormularioId = v.CampoFormularioId
                 WHERE v.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND v.NumeroDomingo IS NULL) n
    WHERE ${ACEITOS_ENTRE};
    ${extra}`)).recordsets;
  const linhas = rs[0].map((r) => {
    const { dep, cong } = a.pares.get(chaveDe(r.DepartamentoId, r.CongregacaoId));
    return { mes: `${r.AnoReferencia}-${String(r.MesReferencia).padStart(2, "0")}`, departamentoId: dep.id, sigla: dep.sigla, congregacaoId: cong.id, congregacao: cong.nome, areaId: cong.areaId, area: cong.area,
      emComunhao: Number(r.EmComunhao) || 0, semComunhao: Number(r.SemComunhao) || 0, congregados: Number(r.Congregados) || 0, casas: Number(r.Casas) || 0, evangelizados: Number(r.Evangelizados) || 0,
      presentes: Number(r.Presentes) || 0, aulas: Number(r.Aulas) || 0, integracao: r.Integracao, eventosLocal: r.EventosLocal, eventosArea: r.EventosArea, eventosGeral: r.EventosGeral,
      total: centavos(r.TotalDoMes), geral: centavos(r.ValorParaGeral), local: centavos(r.ValorParaLocal) };
  });
  return { linhas, campos: rs[1] || [] };
}
// o que cada departamento conta, campo a campo (as cestas, o discipulado, as famílias, os alunos), somado no alcance de quem vê
const CAMPOS_SOMADOS = `
    SELECT r.DepartamentoId, r.MesReferencia, c.NomeCampo, MAX(c.Rotulo) AS Rotulo, MAX(c.Grupo) AS Grupo, MAX(c.TipoDado) AS TipoDado, SUM(v.Valor) AS Valor
    FROM RelatoriosDepartamentais r ${PARES} JOIN ValoresCampoRelatorioDepartamental v ON v.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND v.NumeroDomingo IS NULL
    JOIN CamposFormularioDepartamental c ON c.CampoFormularioId = v.CampoFormularioId
    WHERE ${ACEITOS_ENTRE} GROUP BY r.DepartamentoId, r.MesReferencia, c.NomeCampo`;

async function consolidado(pool, papeis, mes, filtros) {
  const a = await alcance(() => pool.request(), papeis, filtros);
  const { linhas, campos } = await aceitos(pool, a, L.mesAnterior(mes), mes, CAMPOS_SOMADOS);
  const este = mes.slice(0, 7), nivel = C.nivelDaVista(a.congregacoes), numero = anoEMes(mes).numero;
  const contam = a.departamentos.map((d) => {
    const meus = campos.filter((x) => Number(x.DepartamentoId) === d.id), antes = new Map(meus.filter((x) => x.MesReferencia !== numero).map((x) => [x.NomeCampo, valorDoBanco(x.TipoDado, x.Valor)]));
    return { departamento: d.id, sigla: d.sigla, campos: meus.filter((x) => x.MesReferencia === numero).map((x) => ({ nome: x.NomeCampo, rotulo: x.Rotulo, grupo: x.Grupo, tipo: x.TipoDado,
      agora: valorDoBanco(x.TipoDado, x.Valor), antes: antes.has(x.NomeCampo) ? antes.get(x.NomeCampo) : null })) };
  });
  return { sucesso: true, mes: este, mesAnterior: L.mesAnterior(mes).slice(0, 7), departamentos: a.departamentos, congregacoes: a.congregacoes, de: a.pares.size,
    ...C.consolidar({ agora: linhas.filter((x) => x.mes === este), antes: linhas.filter((x) => x.mes !== este), nivel }), contam };
}

/** o mês a mês: até 12 meses, do mais antigo ao mais novo */
async function meses(pool, papeis, ate, filtros) {
  const a = await alcance(() => pool.request(), papeis, filtros);
  let de = ate;
  for (let i = 1; i < 12 && L.mesAnterior(de) >= R.COMECO; i++) de = L.mesAnterior(de);
  const { linhas } = await aceitos(pool, a, de, ate), nivel = C.nivelDaVista(a.congregacoes), lista = [];
  for (let m = de; m <= ate; m = L.mesSeguinte(m)) lista.push({ mes: m.slice(0, 7), ...C.somar(linhas.filter((x) => x.mes === m.slice(0, 7))) });
  return { sucesso: true, nivel, departamentos: a.departamentos, congregacoes: a.congregacoes, de: a.pares.size, meses: lista };
}

module.exports = { alcance, painel, lembrar, fila, aceitarEmLote, consolidado, meses };
