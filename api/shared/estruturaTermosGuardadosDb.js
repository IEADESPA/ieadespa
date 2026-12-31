// shared/estruturaTermosGuardadosDb.js — os termos guardados (FASE 10, módulo 3, F10c; desenho aprovado: r35-guardados). As regras puras em
// shared/estruturaTermosGuardados.js; a rota em api/EstruturaTermos (GET /api/termos-posse/guardados).
//
// Três jeitos de ver, pelo nível da permissão "estrutura":
//  - a Geral (r35GuGeral): todos os termos de todos os anos, os números, o filtro pelo ano, pela situação e pelo nome, em páginas de 50;
//  - a área (r35GuArea): os termos das congregações dela, por congregação e por ano (a congregação que fechou continua, com "fechada em");
//  - a congregação (r35GuLocal): os termos dela por ano e os de um ano. A área e a Geral abrem uma congregação do mesmo jeito (congregacaoId).
// O passado fica com a área antiga: o termo conta para a área em que a congregação estava quando o mandato começou (dbo.VinculoCongregacaoArea; sem
// vínculo daquela época, a área de hoje), com o número daquela época (dbo.EstruturaNumeroPeriodos). O PDF só para os quatro da r34 (shared/estruturaTermo.podeBaixarPdf), e só depois do aceite; dos outros, o QR.
// A congregação de fora do alcance e a que não existe recebem a MESMA resposta (404). Uma consulta por lista, nada dentro de laço.
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const est = require("./estrutura");
const regras = require("./estruturaTermo");
const G = require("./estruturaTermosGuardados");
const { lugaresDoNivel, papeisDaGeral } = require("./estruturaDb");
const { registrarAuditoriaEmLoteNaTransacao } = require("./auditoria");
const { porNumero } = require("./ordemCongregacoes");

const POR_PAGINA = 50;
const LIMITE = 20000;   // a guarda é de 5 anos: uns 330 termos por ano na igreja toda
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } } };
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const dataBr = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "");
const num = (v) => (v === null || v === undefined ? null : Number(v));

// a área da época: a do vínculo que valia no início do mandato; sem ele, a de hoje
const AREA_DA_EPOCA = `CASE WHEN em.EscopoTipo = N'AREA' THEN em.EscopoId ELSE COALESCE(va.AreaId, c.AreaId) END`;
const SELECT = `
  SELECT TOP (${LIMITE}) t.TermoId, t.Ano, t.AceitoEm, em.MembroId AS PessoaId, em.Posicao, em.EscopoTipo, em.EscopoId, em.Inicio, em.Fim, em.EncerradoEm,
         em.Motivo, em.PostoPor, ec.Nome AS CargoNome, ec.Posicoes, ec.Ordem, p.Nome AS PessoaNome, p.CargoMinisterial AS PessoaTitulo, p.Sexo,
         c.Nome AS CongNome, c.Numero AS CongNumero, COALESCE(ne.Numero, c.Numero) AS NumeroDaEpoca, c.FechadaEm, ah.Nome AS AreaHojeNome, ar.Nome AS AreaNome, ${AREA_DA_EPOCA} AS AreaDaEpoca
  FROM EstruturaTermos t
  JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
  JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
  JOIN MembroReferencia p ON p.MembroId = em.MembroId
  LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
  OUTER APPLY (SELECT TOP 1 v.AreaId FROM VinculoCongregacaoArea v WHERE em.EscopoTipo = N'CONGREGACAO' AND v.CongregacaoId = em.EscopoId
               AND v.DataInicio <= em.Inicio AND (v.DataFim IS NULL OR v.DataFim >= em.Inicio) ORDER BY v.DataInicio DESC) va
  OUTER APPLY (SELECT TOP 1 np.Numero FROM EstruturaNumeroPeriodos np WHERE em.EscopoTipo = N'CONGREGACAO' AND np.CongregacaoId = em.EscopoId
               AND np.Desde <= em.Inicio ORDER BY np.Desde DESC) ne
  LEFT JOIN Areas ah ON ah.AreaId = c.AreaId
  LEFT JOIN Areas ar ON ar.AreaId = ${AREA_DA_EPOCA}`;

const lista = (ids) => JSON.stringify(ids.map(Number));
async function lerTermos(pool, { nivel, congs, areas, congregacaoId = null }) {
  const rq = pool.request();
  const filtros = [];
  if (congregacaoId) { rq.input("c", sql.Int, congregacaoId); filtros.push(`em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = @c`); }
  if (nivel === "area") { rq.input("areas", sql.NVarChar(sql.MAX), lista(areas.map((a) => a.id))); filtros.push(`${AREA_DA_EPOCA} IN (SELECT CAST(value AS INT) FROM OPENJSON(@areas))`); }
  if (nivel === "local") {
    rq.input("congs", sql.NVarChar(sql.MAX), lista(congs.map((c) => c.id)));
    filtros.push(`em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@congs))`);
  }
  const r = await rq.query(`${SELECT} ${filtros.length ? `WHERE ${filtros.map((f) => `(${f})`).join(" AND ")}` : ""} ORDER BY t.Ano DESC, t.TermoId`);
  return r.recordset;
}

// `alcance`: os lugares de hoje de quem vê; a tela do termo ("Só o QR", api/EstruturaTermos termo/{id}) abre só o que está no alcance de hoje
function linha(x, hoje, eu, alcance) {
  const rotulo = est.rotuloDoCargo({ nome: x.CargoNome, posicoes: Number(x.Posicoes) }, Number(x.Posicao));
  const situacao = G.situacaoGuardada({ aceito: !!x.AceitoEm, encerradoEm: x.EncerradoEm, motivo: x.Motivo, fim: x.Fim, sexo: x.Sexo }, hoje);
  const onde = x.EscopoTipo === "CONGREGACAO" ? `${x.CongNome}${x.NumeroDaEpoca !== null && x.NumeroDaEpoca !== undefined ? ` (${x.NumeroDaEpoca})` : ""}`
    : x.EscopoTipo === "AREA" ? x.AreaNome || "" : "Secretaria Geral";
  return {
    termoId: x.TermoId, ano: Number(x.Ano), pessoa: est.nomeComTitulo(x.PessoaNome, x.PessoaTitulo), rotulo: rotulo.charAt(0).toLowerCase() + rotulo.slice(1), onde,
    situacao: { chave: situacao.chave, texto: situacao.texto, tom: situacao.tom, data: situacao.data, curto: situacao.curto }, etiqueta: G.etiqueta(situacao),
    pdf: !!x.AceitoEm && regras.podeBaixarPdf({ pessoaId: x.PessoaId, postoPor: x.PostoPor }, eu),
    qr: alcance.nivel === "geral" || eu.papeis.length > 0 || Number(x.PessoaId) === Number(eu.membroId)
      || (x.EscopoTipo === "CONGREGACAO" ? alcance.congs.some((c) => c.id === x.EscopoId) : x.EscopoTipo === "AREA" && alcance.areas.some((a) => a.id === x.EscopoId)),
    // só para as contas desta função (não vão para a tela)
    _cong: x.EscopoTipo === "CONGREGACAO" ? x.EscopoId : null, _congNome: x.CongNome || null, _congNumero: num(x.CongNumero), _fechadaEm: iso(x.FechadaEm), _areaHoje: x.AreaHojeNome || null,
    _area: x.EscopoTipo === "AREA" ? x.EscopoId : null, _areaNome: x.AreaNome || null, _ordem: Number(x.Ordem) || 0, _posicao: Number(x.Posicao) || 1,
    _meu: x.PostoPor !== null && Number(x.PostoPor) === Number(eu.membroId)
  };
}
const paraTela = (l) => Object.fromEntries(Object.entries(l).filter(([k]) => !k.startsWith("_")));
const porNome = (a, b) => String(a).localeCompare(String(b), "pt-BR", { numeric: true });
const porCargo = (a, b) => a._ordem - b._ordem || a._posicao - b._posicao || porNome(a.pessoa, b.pessoa);

// ---------- a congregação (r35GuLocal): por ano, e os de um ano ----------
async function daCongregacao(pool, { nivel, congs, areas }, id, linhas, hoje, anoPedido) {
  let lugar = congs.find((c) => c.id === id) || null;
  const r = (await pool.request().input("id", sql.Int, id).query(`SELECT CongregacaoId, Nome, Numero, Ativa, FechadaEm FROM Congregacoes WHERE CongregacaoId = @id`)).recordset[0];
  // no alcance: a Geral, qualquer uma; a área, as de hoje e as que têm termo da época em que eram dela (a fechada continua); a congregação, as dela
  const alcanca = r && (nivel === "geral" || !!lugar || (nivel === "area" && linhas.length > 0));
  if (!alcanca) return NAO_ACHOU;
  lugar = { id: r.CongregacaoId, nome: r.Nome, numero: num(r.Numero), fechadaEm: r.Ativa ? null : iso(r.FechadaEm) };
  const anos = [...new Set(linhas.map((l) => l.ano))].sort((a, b) => b - a);
  const porAno = anos.map((a) => { const doAno = linhas.filter((l) => l.ano === a); return { ano: a, total: doAno.length, resumo: G.resumoDoAno(doAno.map((l) => l.situacao)) }; });
  const ano = anoPedido && anos.includes(anoPedido) ? anoPedido : anos[0] ?? Number(hoje.slice(0, 4));
  const doAno = linhas.filter((l) => l.ano === ano).sort(porCargo);
  const encerrado = doAno.length > 0 && doAno.every((l) => l.situacao.chave === "ENCERRADO" || l.situacao.chave === "NAO_ACEITO");
  const ultimo = doAno.map((l) => l.situacao.data).filter(Boolean).sort().at(-1);
  return { vista: "congregacao", lugar, porAno, ano, encerrado, guardadoAte: encerrado && ultimo ? G.guardadoAte(ultimo) : null, lista: doAno.map(paraTela) };
}

// ---------- a área (r35GuArea): por congregação e por ano ----------
function daArea({ congs, areas }, linhas, hoje) {
  const anoAtual = Number(hoje.slice(0, 4));
  const anos = [anoAtual - 1, anoAtual];
  const conta = (doLugar) => Object.fromEntries(anos.map((a) => [a, doLugar.filter((l) => l.ano === a).length]));
  const deHoje = new Set(congs.map((c) => c.id));
  const obs = (doLugar, fechadaEm, id = null, areaHoje = null) => {
    if (fechadaEm) return `fechada em ${dataBr(fechadaEm)}`;
    if (id && !deHoje.has(id)) return areaHoje ? `hoje na ${areaHoje}` : "hoje em outra área";
    const esperando = doLugar.filter((l) => l.ano === anoAtual && l.situacao.chave === "ESPERANDO").length;
    if (esperando) return `${esperando} esperando o aceite`;
    return doLugar.some((l) => l.ano === anoAtual) ? "em dia" : `sem termos de ${anoAtual}`;
  };
  const congsDaLista = new Map(congs.map((c) => [c.id, { id: c.id, nome: c.nome, numero: c.numero, fechadaEm: null }]));
  for (const l of linhas) {
    if (l._cong && !congsDaLista.has(l._cong)) congsDaLista.set(l._cong, { id: l._cong, nome: l._congNome, numero: l._congNumero, fechadaEm: l._fechadaEm, areaHoje: l._areaHoje });
  }
  const congregacoes = [...congsDaLista.values()].map((c) => {
    const doLugar = linhas.filter((l) => l._cong === c.id);
    const { areaHoje, ...resto } = c;
    return { ...resto, porAno: conta(doLugar), obs: obs(doLugar, c.fechadaEm, c.id, areaHoje) };
  }).sort(porNumero);
  const diretorias = areas.map((a) => { const doLugar = linhas.filter((l) => l._area === a.id); return { areaId: a.id, nome: a.nome, porAno: conta(doLugar), obs: obs(doLugar, null) }; });
  return {
    vista: "area", nome: areas.length === 1 ? areas[0].nome : `${areas.length} áreas`, anos,
    numeros: { doAno: linhas.filter((l) => l.ano === anoAtual).length, doAnoPassado: linhas.filter((l) => l.ano === anoAtual - 1).length, meus: linhas.filter((l) => l._meu).length },
    diretorias, congregacoes
  };
}

// ---------- a Geral (r35GuGeral): todos, com os filtros, em páginas ----------
function daGeral(linhas, hoje, pedido) {
  const anoAtual = Number(hoje.slice(0, 4));
  const passado = linhas.filter((l) => l.ano === anoAtual - 1);
  const filtradas = G.filtrar(linhas, pedido).sort((a, b) => b.ano - a.ano || porNumero({ numero: a._congNumero, nome: a.onde }, { numero: b._congNumero, nome: b.onde }) || porCargo(a, b));
  const inicio = (pedido.pagina - 1) * POR_PAGINA;
  return {
    vista: "geral", anos: [...new Set(linhas.map((l) => l.ano))].sort((a, b) => b - a), anoAtual,
    numeros: { doAno: linhas.filter((l) => l.ano === anoAtual).length, encerradosAnoPassado: passado.filter((l) => l.situacao.chave === "ENCERRADO").length,
      naoAceitosAnoPassado: passado.filter((l) => l.situacao.chave === "NAO_ACEITO").length },
    todos: linhas.length, total: filtradas.length, pagina: pedido.pagina, porPagina: POR_PAGINA,
    lista: filtradas.slice(inicio, inicio + POR_PAGINA).map(paraTela)
  };
}

/** GET /api/termos-posse/guardados: a vista do nível (ou a congregação pedida) */
async function termosGuardados(pool, visao, hoje, pedido) {
  const alcance = await lugaresDoNivel(pool, visao);
  const eu = { membroId: visao.membroId, papeis: await papeisDaGeral(pool, visao.membroId, hoje) };
  const base = { hoje, nivel: alcance.nivel, guardaAnos: G.GUARDA_ANOS };
  const id = pedido.congregacaoId || (alcance.nivel === "local" ? alcance.congs[0]?.id ?? null : null);
  if (alcance.nivel === "local" && !id) return { ...base, vista: "congregacao", lugar: null, porAno: [], ano: Number(hoje.slice(0, 4)), encerrado: false, guardadoAte: null, lista: [] };
  if (id) {
    const linhas = (await lerTermos(pool, { ...alcance, congregacaoId: id })).map((x) => linha(x, hoje, eu, alcance));
    const r = await daCongregacao(pool, alcance, id, linhas, hoje, pedido.ano);
    return r.erro ? r : { ...base, ...r };
  }
  const linhas = (await lerTermos(pool, alcance)).map((x) => linha(x, hoje, eu, alcance));
  return { ...base, ...(alcance.nivel === "area" ? daArea(alcance, linhas, hoje) : daGeral(linhas, hoje, pedido)) };
}

// ---------- a guarda de 5 anos (o portão de 15/12/2026, I-5; r35-guardados: "Depois dos 5 anos, o termo se apaga, e fica só o registro de que existiu") ----------
// Um passo da rotina das 7h (api/EstruturaRotina). O termo do mandato que acabou antes do limite (G.limiteDaGuarda: o "guardados até" já passou) se apaga,
// com o texto, o CPF e o endereço. O mandato fica (o histórico dos cargos, que a diretoria do ano e a escada leem); o registro de que o termo existiu fica na
// trilha encadeada (AuditLog: o protocolo, o mandato e o ano, nada da pessoa), na MESMA transação do apagar. Até 500 por dia (transação curta; o resto
// no dia seguinte). É a exceção, decidida no portão, ao "nunca expurgo automático" de shared/retencao.js. "Acabou antes do limite" é Fim ou EncerradoEm
// antes dele: o tirado antes da hora acaba no EncerradoEm (antes do Fim), e o vencido fecha no dia seguinte ao Fim (estruturaDb, "VENCIDO": Fim + 1), que
// o Fim já cobre.
const LOTE_DA_GUARDA = 500;
async function eliminarTermosVencidos(pool, hoje) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await new sql.Request(tx).input("limite", sql.Date, G.limiteDaGuarda(hoje)).query(`
      SET XACT_ABORT ON;
      DECLARE @apagados TABLE (TermoId INT, Protocolo NVARCHAR(20), MandatoId INT, Ano SMALLINT);
      DELETE TOP (${LOTE_DA_GUARDA}) t OUTPUT DELETED.TermoId, DELETED.Protocolo, DELETED.MandatoId, DELETED.Ano INTO @apagados
      FROM EstruturaTermos t
      JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
      WHERE em.Fim < @limite OR em.EncerradoEm < @limite;
      SELECT TermoId, Protocolo, MandatoId, Ano FROM @apagados ORDER BY TermoId;`);
    const apagados = r.recordset || [];
    if (apagados.length) await registrarAuditoriaEmLoteNaTransacao(tx, "EstruturaTermos", apagados.map((x) => ({ registroId: Number(x.TermoId), acao: "TERMO_APAGADO_GUARDA", usuarioId: null,
      dadosDepois: { protocolo: x.Protocolo, mandatoId: Number(x.MandatoId), ano: Number(x.Ano), guardaAnos: G.GUARDA_ANOS } })));
    await tx.commit();
    return { apagados: apagados.length, falhas: 0 };
  } catch (e) {
    await desfazerTransacao(tx);
    throw e;
  }
}

module.exports = { termosGuardados, eliminarTermosVencidos, POR_PAGINA };
