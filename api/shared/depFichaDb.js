// shared/depFichaDb.js (#194, 22/12/2026) — UM relatório de um departamento ou secretaria numa congregação, num mês de 2027 em diante: ler, guardar,
// anexar o comprovante, enviar, confirmar, corrigir, devolver e aceitar. A regra pura: depRelatorios.js e depDinheiro.js. As tabelas: 092, 094, 220 a 222.
//
// - A chave é o departamento, a congregação e o mês: o relatório só nasce no banco quando alguém guarda o primeiro número.
// - Toda gravação trava a linha do relatório, confere o papel e o limite DE NOVO dentro da transação, e só então grava (dois cliques nunca passam juntos).
// - Quem não alcança o relatório recebe o mesmo "não existe" de um relatório que não existe.
// - No envio, os números do cadastro e a conta do dinheiro ficam gravados: o cadastro que muda depois não mexe no mês enviado.
const { sql } = require("./db");
const datas = require("./dataBrasilia");
const L = require("./finLancamentos");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const { CAMPOS_AUTOMATICOS_AFILIACAO, contagemAfiliadosDepartamento } = require("./relatoriosDepartamentais");
const R = require("./depRelatorios");
const D = require("./depDinheiro");

const DESTINOS = ["GERAL", "LOCAL"];
const NOME_DO_DESTINO = Object.freeze({ GERAL: "a parte da Geral", LOCAL: "o que ficou no local" });
const PARTE_OK = ["CONFERIDO", "NAO_PRECISA"];
const nao = (mensagem, mais = {}) => ({ sucesso: false, mensagem, ...mais });
const conflito = (mensagem) => nao(mensagem, { conflito: true });
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const SEM_REGRA = "A Secretaria Geral ainda não cadastrou a mensalidade e o rateio deste departamento. Os números ficam guardados; envie depois do cadastro.";
const JA_LANCADO = "A Tesouraria Geral já conferiu e lançou este dinheiro. Peça a ela o estorno antes de corrigir.";

/** o mês da tela ("2027-02") → "2027-02-01"; null fora do sistema (antes de 2027, depois do mês de agora, lixo) */
function mesDaChave(v, hoje = datas.hojeBrasilia()) {
  if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return null;
  const mes = `${v}-01`;
  return mes >= R.COMECO && mes <= L.mesDe(hoje) ? mes : null;
}
const anoEMes = (mes) => ({ ano: Number(mes.slice(0, 4)), numero: Number(mes.slice(5, 7)) });

/** a linha de CamposFormularioDepartamental como a regra pura lê */
const campoDoBanco = (x, tipoDoDepartamento) => ({ id: Number(x.CampoFormularioId), nome: x.NomeCampo, rotulo: x.Rotulo, grupo: x.Grupo, comportamento: x.Comportamento, tipo: x.TipoDado,
  semanal: !!x.PermiteSemanal, automatico: tipoDoDepartamento === "DEPARTAMENTO" && Object.prototype.hasOwnProperty.call(CAMPOS_AUTOMATICOS_AFILIACAO, x.NomeCampo) });
const regraDoBanco = (x) => (x ? { id: Number(x.RegraId), mensalidade: L.centavosDoBanco(x.Mensalidade), tipo: x.Tipo, percentual: L.centavosDoBanco(x.Percentual),
  valorPorContribuinte: L.centavosDoBanco(x.ValorPorContribuinte), valeDesde: iso(x.ValeDesde) } : null);
const prazoDoBanco = (x) => ({ valeDesde: iso(x.ValeDesde), local: x.DiaLocal, area: x.DiaArea, geral: x.DiaGeral, secretaria: x.DiaSecretaria });
/** o DECIMAL do banco: centavos no dinheiro, inteiro no resto */
const valorDoBanco = (tipo, v) => (tipo === "MOEDA" ? L.centavosDoBanco(v) : Number(v));

/** tudo de um relatório, numa ida só ao banco; null se o departamento ou a congregação não existe (ou não tem formulário de 2027) */
async function ler(pedir, { departamentoId, congregacaoId, mes }, { travar = false, trilha = false } = {}) {
  const { ano, numero } = anoEMes(mes);
  const [lugar, prazos, regras, campos, rel, valores, anteriores, comprovantes, passos = [], correcoes = []] = (await pedir().input("dep", sql.Int, departamentoId)
    .input("cong", sql.Int, congregacaoId).input("mes", sql.Date, mes).input("ano", sql.Int, ano).input("m", sql.Int, numero).query(`
    DECLARE @rel INT, @schema INT, @regra INT, @ant INT;
    SELECT @rel = RelatorioDepartamentalId, @schema = SchemaRelatorioId, @regra = RegraId FROM RelatoriosDepartamentais ${travar ? "WITH (UPDLOCK, HOLDLOCK)" : ""}
    WHERE CongregacaoId = @cong AND DepartamentoId = @dep AND MesReferencia = @m AND AnoReferencia = @ano;
    IF @schema IS NULL SELECT TOP 1 @schema = SchemaRelatorioId FROM SchemasRelatorioDepartamental
      WHERE DepartamentoId = @dep AND DataVigenciaFim = '99991231' AND DataVigenciaInicio <= @mes ORDER BY DataVigenciaInicio DESC;
    IF @regra IS NULL SELECT TOP 1 @regra = RegraId FROM DepRegrasRateio WHERE DepartamentoId = @dep AND ValeDesde <= @mes ORDER BY ValeDesde DESC;
    SELECT TOP 1 @ant = RelatorioDepartamentalId FROM RelatoriosDepartamentais
      WHERE CongregacaoId = @cong AND DepartamentoId = @dep AND AnoReferencia >= 2027 AND (AnoReferencia < @ano OR (AnoReferencia = @ano AND MesReferencia < @m)) AND Status <> N'RASCUNHO'
      ORDER BY AnoReferencia DESC, MesReferencia DESC;

    SELECT d.Nome AS DepNome, d.Sigla, d.Tipo, c.Nome AS CongNome, c.AreaId, a.Nome AS Area, @schema AS SchemaId
    FROM Departamentos d CROSS JOIN Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId
    WHERE d.DepartamentoId = @dep AND c.CongregacaoId = @cong AND d.Ativo = 1 AND c.Ativa = 1 AND @schema IS NOT NULL;
    SELECT TOP 1 ValeDesde, DiaLocal, DiaArea, DiaGeral, DiaSecretaria FROM DepPrazos WHERE ValeDesde <= @mes ORDER BY ValeDesde DESC;
    SELECT RegraId, ValeDesde, Mensalidade, Tipo, Percentual, ValorPorContribuinte FROM DepRegrasRateio WHERE RegraId = @regra;
    SELECT CampoFormularioId, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal FROM CamposFormularioDepartamental WHERE SchemaRelatorioId = @schema ORDER BY Ordem, CampoFormularioId;
    SELECT r.RelatorioDepartamentalId, r.Status, r.PreenchidoNivel, r.NaContaDaIgreja, r.TotalDoMes, r.ValorParaGeral, r.ValorParaLocal, r.DevolvidoAte, r.DataEnvio, r.AtualizadoEm, r.Atrasado,
           ${R.EXTRAS.map((e) => `r.${e.coluna}`).join(", ")}
    FROM RelatoriosDepartamentais r WHERE r.RelatorioDepartamentalId = @rel;
    SELECT CampoFormularioId, NumeroDomingo, Valor FROM ValoresCampoRelatorioDepartamental WHERE RelatorioDepartamentalId = @rel;
    SELECT c.NomeCampo, c.TipoDado, v.Valor FROM ValoresCampoRelatorioDepartamental v JOIN CamposFormularioDepartamental c ON c.CampoFormularioId = v.CampoFormularioId
      WHERE v.RelatorioDepartamentalId = @ant AND v.NumeroDomingo IS NULL;
    SELECT ComprovanteId, Destino, Situacao, Valor, ValorVisto, Motivo, Arquivo, EnviadoEm, ConferidoEm FROM DepComprovantes
      WHERE RelatorioDepartamentalId = @rel AND Situacao <> 'SUBSTITUIDO' ORDER BY ComprovanteId;
    ${trilha ? `SELECT p.AprovacaoId, p.NivelAprovador, p.Acao, p.Comentario, p.CriadoEm, m.Nome FROM AprovacoesRelatorioDepartamental p
      JOIN MembroReferencia m ON m.MembroId = p.MembroId WHERE p.RelatorioDepartamentalId = @rel ORDER BY p.AprovacaoId;
    SELECT x.AprovacaoId, x.Campo, x.NumeroDomingo, x.ValorAntes, x.ValorDepois FROM DepCorrecoes x JOIN AprovacoesRelatorioDepartamental p ON p.AprovacaoId = x.AprovacaoId
      WHERE p.RelatorioDepartamentalId = @rel ORDER BY x.CorrecaoId;` : ""}`)).recordsets;
  if (!lugar.length || !prazos.length) return null;
  const x = lugar[0], r = rel[0];
  const f = { departamentoId, congregacaoId, mes, departamento: { id: departamentoId, nome: x.DepNome, sigla: R.siglaNaTela(x.Sigla, x.DepNome), tipo: x.Tipo }, congregacaoNome: x.CongNome,
    area: x.AreaId === null ? null : { id: Number(x.AreaId), nome: x.Area }, schemaId: Number(x.SchemaId), prazo: prazoDoBanco(prazos[0]), regra: regraDoBanco(regras[0]),
    campos: campos.map((c) => campoDoBanco(c, x.Tipo)), relatorioId: r ? Number(r.RelatorioDepartamentalId) : null, status: r ? r.Status : "RASCUNHO",
    preenchidoNivel: r ? r.PreenchidoNivel : null, naContaDaIgreja: !!(r && r.NaContaDaIgreja), devolvidoAte: r ? iso(r.DevolvidoAte) : null, enviadoEm: r ? r.DataEnvio : null,
    guardadoEm: r ? r.AtualizadoEm : null, conta: r && r.Status !== "RASCUNHO" ? { total: L.centavosDoBanco(r.TotalDoMes) || 0, geral: L.centavosDoBanco(r.ValorParaGeral) || 0,
      local: L.centavosDoBanco(r.ValorParaLocal) || 0 } : null,
    extras: Object.fromEntries(R.EXTRAS.map((e) => [e.nome, r ? Number(r[e.coluna]) : 0])), valores: {}, domingos: {},
    anteriores: anteriores.length ? Object.fromEntries(anteriores.map((v) => [v.NomeCampo, valorDoBanco(v.TipoDado, v.Valor)])) : null,
    comprovantes: comprovantes.map((c) => ({ id: Number(c.ComprovanteId), destino: c.Destino, situacao: c.Situacao, valor: L.centavosDoBanco(c.Valor), valorVisto: L.centavosDoBanco(c.ValorVisto),
      motivo: c.Motivo, arquivo: c.Arquivo, enviadoEm: c.EnviadoEm, conferidoEm: c.ConferidoEm })),
    trilha: passos.map((p) => ({ nivel: p.NivelAprovador, acao: p.Acao, comentario: p.Comentario, quando: p.CriadoEm, quem: p.Nome,
      correcoes: correcoes.filter((k) => k.AprovacaoId === p.AprovacaoId).map((k) => ({ campo: k.Campo, domingo: k.NumeroDomingo, antes: Number(k.ValorAntes), depois: Number(k.ValorDepois) })) })) };
  const porId = new Map(f.campos.map((c) => [c.id, c]));
  for (const v of valores) {
    const c = porId.get(Number(v.CampoFormularioId));
    if (!c) continue;
    if (v.NumeroDomingo === null) f.valores[c.nome] = valorDoBanco(c.tipo, v.Valor);
    else (f.domingos[v.NumeroDomingo] = f.domingos[v.NumeroDomingo] || {})[c.nome] = Number(v.Valor);
  }
  return f;
}

const enviado = (f) => f.status !== "RASCUNHO";
/** as contagens do cadastro: as de agora no rascunho; as gravadas no envio depois dele */
const contagensDe = async (pedir, f) => (enviado(f) ? f.valores : f.departamento.tipo === "DEPARTAMENTO"
  ? contagemAfiliadosDepartamento({ request: pedir }, f.departamentoId, f.congregacaoId) : null);
const fechar = (f, contagens, { valores = {}, domingos = {} } = {}) => R.fecharMes({ campos: f.campos, valores: { ...f.valores, ...valores }, domingos: { ...f.domingos, ...domingos },
  anteriores: enviado(f) ? null : f.anteriores, contagens, regra: f.regra, mes: f.mes });

const quanto = (conta, naConta) => ({ GERAL: conta.geral || 0, LOCAL: naConta ? conta.local || 0 : 0 });
const doDestino = (f, destino) => f.comprovantes.filter((c) => c.destino === destino);
/** a situação do comprovante de cada parte: { GERAL, LOCAL } */
function partesDe(f, conta = f.conta || {}, naConta = f.naContaDaIgreja) {
  const q = quanto(conta, naConta);
  return Object.fromEntries(DESTINOS.map((d) => [d, D.situacaoDaParte(q[d], doDestino(f, d))]));
}
/** o que a regra das ações precisa saber do relatório */
const paraAsAcoes = (f) => ({ status: f.status, preenchidoNivel: f.preenchidoNivel, devolvidoAte: f.devolvidoAte,
  naoBate: enviado(f) && Object.values(partesDe(f)).some((s) => s === "NAO_BATE" || s === "FALTA") });

/** o relatório como a tela mostra, com o que quem pergunta pode fazer agora; naoExiste se não alcança */
async function relatorio(pool, papeis, chave) {
  const pedir = () => pool.request();
  const f = await ler(pedir, chave, { trilha: true });
  const meus = f ? R.papeisNoRelatorio(papeis, f) : [];
  if (!meus.length) return nao("", { naoExiste: true });
  const hoje = datas.hojeBrasilia(), lim = R.limites(f.mes, f.prazo);
  const m = fechar(f, await contagensDe(pedir, f));
  const conta = f.conta ? { ...f.conta, mensalidades: f.valores.mensalidades || 0, semRegra: false } : m.conta;
  const acoes = R.acoesDe(meus, paraAsAcoes(f), lim, hoje);
  const semMensalidade = !!f.regra && !f.regra.mensalidade;
  const origem = (c) => (c.automatico ? "CADASTRO" : c.nome === "mensalidades" || !R.digitavel(c) ? "CONTA" : c.comportamento === "ESTADO" ? "MES_ANTERIOR" : "ANOTA");
  return { sucesso: true, hoje, mes: f.mes.slice(0, 7), departamento: f.departamento, congregacao: { id: f.congregacaoId, nome: f.congregacaoNome }, area: f.area, limites: lim,
    situacao: R.situacaoEfetiva(f, lim, hoje), vezDe: enviado(f) ? null : R.vezDePreencher(lim, hoje), preenchidoPor: f.preenchidoNivel, enviadoEm: f.enviadoEm, guardadoEm: f.guardadoEm,
    devolvidoAte: f.devolvidoAte, papel: meus[0].papel, acoes: Object.keys(acoes),
    campos: f.campos.filter((c) => !(semMensalidade && ["contribuintes", "mensalidades"].includes(c.nome))).map((c) => ({ nome: c.nome, rotulo: c.rotulo, grupo: c.grupo, tipo: c.tipo,
      porDomingo: c.semanal, origem: origem(c), valor: m.valores[c.nome], anterior: f.anteriores && f.anteriores[c.nome] !== undefined ? f.anteriores[c.nome] : null })),
    eventosEIntegracao: R.EXTRAS.map((e) => ({ nome: e.nome, rotulo: e.rotulo, valor: f.extras[e.nome] })),
    domingos: f.campos.some((c) => c.semanal) ? R.domingosDoMes(f.mes).map((dia, i) => ({ numero: i + 1, dia, valores: f.domingos[i + 1] || null,
      naoTeve: !!f.domingos[i + 1] && f.domingos[i + 1].ebdsRealizadas === 0 })) : null,
    emBranco: enviado(f) ? [] : m.emBranco, domingosQueFaltam: enviado(f) ? [] : m.domingosQueFaltam,
    dinheiro: { ...conta, regra: D.textoDaRegra(f.regra), mensalidade: f.regra ? f.regra.mensalidade : null,
      rateio: f.regra ? { tipo: f.regra.tipo, percentual: f.regra.percentual, valorPorContribuinte: f.regra.valorPorContribuinte } : null, naContaDaIgreja: f.naContaDaIgreja, partes: partesDe(f, conta), comprovantes: f.comprovantes },
    trilha: f.trilha };
}

// ---- gravar ----

/** quem pergunta pode uma destas ações agora? { acao, papel, vai, hoje, lim } ou { recusa } */
function conferir(f, papeis, acoes) {
  const meus = f ? R.papeisNoRelatorio(papeis, f) : [];
  if (!meus.length) return { recusa: nao("", { naoExiste: true }) };
  const hoje = datas.hojeBrasilia(), lim = R.limites(f.mes, f.prazo);
  const pode = R.acoesDe(meus, paraAsAcoes(f), lim, hoje);
  const acao = acoes.find((a) => pode[a]);
  if (acao) return { acao, ...pode[acao], hoje, lim };
  return { recusa: conflito(R.situacaoEfetiva(f, lim, hoje) === "ACEITO" ? "Este relatório já foi aceito: ninguém muda mais."
    : "Este relatório não está com você agora: o limite passou ou outro já agiu. Abra de novo para ver.") };
}

/** quem pergunta vê este relatório? */
async function alcanca(pool, papeis, chave) {
  const f = await ler(() => pool.request(), chave);
  return !!f && R.papeisNoRelatorio(papeis, f).length > 0;
}

/** uma ação: trava o relatório, confere o papel e o limite, e chama `fazer` dentro da transação */
async function agir(pool, { papeis, chave, acoes }, fazer) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    const f = await ler(pedir, chave, { travar: true });
    const { recusa, ...quem } = conferir(f, papeis, acoes);
    if (recusa) return recusa;
    const r = await fazer({ pedir, f, ...quem });
    ok = r.sucesso === true;
    return r;
  } finally {
    await fecharTransacao(t, ok);
  }
}

async function nascer(pedir, f, por) {
  if (f.relatorioId) return f.relatorioId;
  const { ano, numero } = anoEMes(f.mes);
  const r = await pedir().input("cong", sql.Int, f.congregacaoId).input("dep", sql.Int, f.departamentoId).input("m", sql.Int, numero).input("ano", sql.Int, ano)
    .input("schema", sql.Int, f.schemaId).input("por", sql.Int, por).query(`
      INSERT INTO RelatoriosDepartamentais (CongregacaoId, DepartamentoId, MesReferencia, AnoReferencia, SchemaRelatorioId, Status, CriadoPor)
      OUTPUT INSERTED.RelatorioDepartamentalId VALUES (@cong, @dep, @m, @ano, @schema, N'RASCUNHO', @por)`);
  return Number(r.recordset[0].RelatorioDepartamentalId);
}

/** os números (com os de cada domingo trocados inteiros), os eventos e a integração, de uma vez só */
async function gravarNumeros(pedir, f, id, { valores = {}, domingos = {}, extras = {}, naConta = f.naContaDaIgreja }) {
  const porNome = new Map(f.campos.map((c) => [c.nome, c]));
  const linha = (nome, d, v) => { const c = porNome.get(nome); return c && { c: c.id, d, v: c.tipo === "MOEDA" ? L.decimalDoBanco(v) : String(v) }; };
  const linhas = [...Object.entries(valores).map(([k, v]) => linha(k, null, v)), ...Object.entries(domingos).flatMap(([n, vs]) => Object.entries(vs).map(([k, v]) => linha(k, Number(n), v)))].filter(Boolean);
  const pedido = pedir().input("id", sql.Int, id).input("linhas", sql.NVarChar(sql.MAX), JSON.stringify(linhas)).input("doms", sql.NVarChar(100), JSON.stringify(Object.keys(domingos).map(Number)))
    .input("conta", sql.Bit, naConta);
  for (const e of R.EXTRAS) pedido.input(e.nome, sql.Int, extras[e.nome] !== undefined ? extras[e.nome] : f.extras[e.nome]);
  await pedido.query(`
    DELETE v FROM ValoresCampoRelatorioDepartamental v WHERE v.RelatorioDepartamentalId = @id
      AND ((v.NumeroDomingo IS NULL AND v.CampoFormularioId IN (SELECT c FROM OPENJSON(@linhas) WITH (c INT, d INT) WHERE d IS NULL))
           OR v.NumeroDomingo IN (SELECT CAST(value AS INT) FROM OPENJSON(@doms)));
    INSERT INTO ValoresCampoRelatorioDepartamental (RelatorioDepartamentalId, CampoFormularioId, NumeroDomingo, Valor)
    SELECT @id, c, d, v FROM OPENJSON(@linhas) WITH (c INT, d INT, v DECIMAL(14,2));
    UPDATE RelatoriosDepartamentais SET ${R.EXTRAS.map((e) => `${e.coluna} = @${e.nome}`).join(", ")}, NaContaDaIgreja = @conta, AtualizadoEm = SYSUTCDATETIME() WHERE RelatorioDepartamentalId = @id`);
}

async function registrarPasso(pedir, id, { nivel, acao, comentario = null, por }) {
  const r = await pedir().input("id", sql.Int, id).input("nivel", sql.NVarChar(20), nivel).input("acao", sql.NVarChar(30), acao).input("c", sql.NVarChar(1000), comentario).input("por", sql.Int, por).query(`
    INSERT INTO AprovacoesRelatorioDepartamental (RelatorioDepartamentalId, NivelAprovador, Acao, Comentario, MembroId) OUTPUT INSERTED.AprovacaoId VALUES (@id, @nivel, @acao, @c, @por)`);
  return Number(r.recordset[0].AprovacaoId);
}
const mudarSituacao = (pedir, id, status, ate = null) => pedir().input("id", sql.Int, id).input("s", sql.NVarChar(20), status).input("ate", sql.Date, ate)
  .query(`UPDATE RelatoriosDepartamentais SET Status = @s, DevolvidoAte = @ate, AtualizadoEm = SYSUTCDATETIME() WHERE RelatorioDepartamentalId = @id`);
const gravarConta = (pedir, id, conta, regra) => pedir().input("id", sql.Int, id).input("t", sql.Decimal(14, 2), L.decimalDoBanco(conta.total)).input("g", sql.Decimal(14, 2), L.decimalDoBanco(conta.geral))
  .input("l", sql.Decimal(14, 2), L.decimalDoBanco(conta.local)).input("regra", sql.Int, regra ? regra.id : null)
  .query(`UPDATE RelatoriosDepartamentais SET TotalDoMes = @t, ValorParaGeral = @g, ValorParaLocal = @l, RegraId = @regra WHERE RelatorioDepartamentalId = @id`);

/** o corpo do pedido: os números, os domingos e a marca "na conta da igreja", já conferidos */
function lerCorpo(f, dados, hoje) {
  const v = R.lerValores(f.campos, dados.valores === undefined ? {} : dados.valores);
  if (!v.ok) return v;
  let domingos = {};
  if (dados.domingos !== undefined) {
    const d = R.lerDomingos(f.campos, dados.domingos, f.mes, hoje);
    if (!d.ok) return d;
    domingos = d.domingos;
  }
  if (dados.naContaDaIgreja !== undefined && typeof dados.naContaDaIgreja !== "boolean") return { ok: false, mensagem: "Diga se o dinheiro está na conta da igreja." };
  const extras = {}, valores = {};
  for (const [k, x] of Object.entries(v.valores)) (Object.prototype.hasOwnProperty.call(f.extras, k) ? extras : valores)[k] = x;
  return { ok: true, valores, domingos, extras, naConta: dados.naContaDaIgreja === undefined ? f.naContaDaIgreja : dados.naContaDaIgreja };
}

/** guardar o rascunho: só o que veio muda */
const guardar = (pool, papeis, chave, { dados, por }) => agir(pool, { papeis, chave, acoes: ["GUARDAR"] }, async ({ pedir, f, hoje }) => {
  const c = lerCorpo(f, dados, hoje);
  if (!c.ok) return nao(c.mensagem);
  await gravarNumeros(pedir, f, await nascer(pedir, f, por), c);
  return { sucesso: true, mensagem: "Guardado." };
});

/** anexar a foto do comprovante de uma parte. No rascunho, troca a anterior. Depois de enviado, só quando não bate ou falta: `completa` manda a do que
 *  falta (a que não bateu passa a valer pelo valor visto); sem ela, troca a foto que não bateu */
async function anexar(pool, papeis, chave, { destino, completa, por, comprovante, arquivo, guardarFoto, apagarFoto }) {
  if (!DESTINOS.includes(destino)) return nao("Diga de que dinheiro é o comprovante.");
  const acoes = ["GUARDAR", "CORRIGIR", "CORRIGIR_DINHEIRO"];
  const aproveita = completa === true;
  const espera = (f) => {
    if (destino === "LOCAL" && !f.naContaDaIgreja) return nao("Marque primeiro que o que ficou no local está na conta da igreja.");
    if (!enviado(f)) return aproveita ? nao("Só se completa o comprovante que não bateu.") : null;
    const s = partesDe(f)[destino], ruins = doDestino(f, destino).filter((c) => c.situacao === "NAO_BATE");
    if (s !== "NAO_BATE" && s !== "FALTA") return conflito("Este dinheiro não espera outro comprovante.");
    const visto = ruins.reduce((x, c) => x + c.valorVisto, 0);
    return aproveita && !(ruins.length && ruins.every((c) => c.valorVisto > 0) && visto < quanto(f.conta, true)[destino])
      ? nao("Só se completa o comprovante que veio com menos. Troque a foto ou corrija o dinheiro.") : null;
  };
  // antes de subir a foto (fora da transação), confere quem manda: quem não alcança o relatório não guarda arquivo nenhum. Dentro, confere de novo
  const antes = await ler(() => pool.request(), chave);
  const recusa = conferir(antes, papeis, acoes).recusa || espera(antes);
  if (recusa) return recusa;
  const nome = await guardarFoto(comprovante.buffer, comprovante.tipo);
  let ok = false;
  try {
    const r = await agir(pool, { papeis, chave, acoes }, async ({ pedir, f, papel }) => {
      const mudou = espera(f);
      if (mudou) return mudou;
      const id = await nascer(pedir, f, por);
      await pedir().input("id", sql.Int, id).input("destino", sql.NVarChar(10), destino).input("aproveita", sql.Bit, aproveita).input("nome", sql.NVarChar(60), nome)
        .input("tipo", sql.NVarChar(40), comprovante.tipo).input("arq", sql.NVarChar(120), arquivo).input("por", sql.Int, por).query(`
          UPDATE DepComprovantes SET Situacao = CASE WHEN @aproveita = 1 AND Situacao = 'NAO_BATE' THEN 'PENDENTE' WHEN Valor IS NULL OR Situacao = 'NAO_BATE' THEN 'SUBSTITUIDO' ELSE Situacao END,
                 Valor = CASE WHEN @aproveita = 1 AND Situacao = 'NAO_BATE' THEN ValorVisto ELSE Valor END
          WHERE RelatorioDepartamentalId = @id AND Destino = @destino AND Situacao IN ('PENDENTE', 'NAO_BATE');
          INSERT INTO DepComprovantes (RelatorioDepartamentalId, Destino, ArquivoNome, ArquivoTipo, Arquivo, EnviadoPor) VALUES (@id, @destino, @nome, @tipo, @arq, @por)`);
      if (enviado(f)) await registrarPasso(pedir, id, { nivel: papel, acao: "ANEXOU", comentario: `Comprovante: ${NOME_DO_DESTINO[destino]}${aproveita ? " (o que faltava)" : ""}`, por });
      return { sucesso: true, mensagem: "Comprovante anexado." };
    });
    ok = r.sucesso === true;
    return r;
  } finally {
    if (!ok) await apagarFoto(nome);
  }
}

const enviar = (pool, papeis, chave, { por }) => agir(pool, { papeis, chave, acoes: ["ENVIAR"] }, async ({ pedir, f, hoje, lim, papel, vai }) => {
  const m = fechar(f, await contagensDe(pedir, f));
  if (m.domingosQueFaltam.length) return nao(`Falta lançar ${m.domingosQueFaltam.length === 1 ? "o domingo" : "os domingos"} ${m.domingosQueFaltam.map((n) => { const d = R.domingosDoMes(f.mes)[n - 1]; return `${d.slice(8)}/${d.slice(5, 7)}`; }).join(", ")}.`);
  if (m.conta.semRegra) return nao(SEM_REGRA);
  const partes = partesDe(f, m.conta);
  for (const d of DESTINOS) if (partes[d] === "FALTA") return nao(`Falta a foto do comprovante: ${NOME_DO_DESTINO[d]}.`);
  const id = await nascer(pedir, f, por);
  await gravarNumeros(pedir, f, id, { valores: m.valores });
  await gravarConta(pedir, id, m.conta, f.regra);
  await pedir().input("id", sql.Int, id).input("s", sql.NVarChar(20), vai).input("p", sql.NVarChar(12), papel).input("a", sql.Bit, hoje > lim.local).query(`
    UPDATE RelatoriosDepartamentais SET Status = @s, PreenchidoNivel = @p, Atrasado = @a, DataEnvio = SYSUTCDATETIME(), AtualizadoEm = SYSUTCDATETIME() WHERE RelatorioDepartamentalId = @id`);
  await dispensar(pedir, id, quanto(m.conta, f.naContaDaIgreja));
  await registrarPasso(pedir, id, { nivel: papel, acao: "ENVIOU", por });
  return { sucesso: true, mensagem: "Relatório enviado." };
});
/** o comprovante de uma parte que virou zero (ou saiu da conta da igreja) não espera mais ninguém */
const dispensar = (pedir, id, q) => pedir().input("id", sql.Int, id).input("g", sql.Bit, q.GERAL === 0).input("l", sql.Bit, q.LOCAL === 0).query(`
  UPDATE DepComprovantes SET Situacao = 'SUBSTITUIDO' WHERE RelatorioDepartamentalId = @id AND Situacao IN ('PENDENTE', 'NAO_BATE') AND ((Destino = 'GERAL' AND @g = 1) OR (Destino = 'LOCAL' AND @l = 1))`);

const confirmar = (pool, papeis, chave, { por }) => agir(pool, { papeis, chave, acoes: ["CONFIRMAR"] }, async ({ pedir, f, papel, vai }) => {
  await mudarSituacao(pedir, f.relatorioId, vai);
  await registrarPasso(pedir, f.relatorioId, { nivel: papel, acao: "CONFIRMOU", por });
  return { sucesso: true, mensagem: "Relatório confirmado." };
});

const corrigir = (pool, papeis, chave, { dados, por }) => agir(pool, { papeis, chave, acoes: ["CORRIGIR", "CORRIGIR_DINHEIRO"] }, async ({ pedir, f, hoje, acao, papel, vai }) => {
  const motivo = R.lerMotivo(dados.motivo);
  if (!motivo) return nao("Escreva o motivo da correção (até 300 letras).");
  const c = lerCorpo(f, dados, hoje);
  if (!c.ok) return nao(c.mensagem);
  const tipoDe = new Map(f.campos.map((x) => [x.nome, x]));
  if (acao === "CORRIGIR_DINHEIRO" && (Object.keys(c.extras).length || Object.keys(c.domingos).length || Object.keys(c.valores).some((k) => tipoDe.get(k).grupo !== "FINANCEIRO")))
    return nao("Agora só o dinheiro se corrige: o comprovante não bate com a conta.");
  const m = fechar(f, f.valores, c);
  if (m.conta.semRegra) return nao(SEM_REGRA);
  const emDecimal = (k, v) => { const x = tipoDe.get(k); return x && x.tipo === "MOEDA" ? L.decimalDoBanco(v) : String(v); };
  const mudou = [], ver = (campo, domingo, antes, depois) => { if (antes !== depois) mudou.push({ campo, domingo, antes: emDecimal(campo, antes || 0), depois: emDecimal(campo, depois || 0) }); };
  for (const k of Object.keys(c.valores)) ver(k, null, f.valores[k] || 0, m.valores[k]);
  for (const k of Object.keys(c.extras)) ver(k, null, f.extras[k], c.extras[k]);
  for (const [n, vs] of Object.entries(c.domingos)) for (const k of new Set([...Object.keys(f.domingos[n] || {}), ...Object.keys(vs)])) ver(k, Number(n), (f.domingos[n] || {})[k] || 0, vs[k] || 0);
  if (c.naConta !== f.naContaDaIgreja) mudou.push({ campo: "naContaDaIgreja", domingo: null, antes: String(Number(f.naContaDaIgreja)), depois: String(Number(c.naConta)) });
  if (!mudou.length) return nao("Nada mudou: corrija pelo menos um número.");

  const antes = quanto(f.conta, f.naContaDaIgreja), agora = quanto(m.conta, c.naConta);
  for (const d of DESTINOS) if (agora[d] !== antes[d] && doDestino(f, d).some((x) => x.situacao === "CONFERIDO")) return conflito(JA_LANCADO);
  await gravarNumeros(pedir, f, f.relatorioId, { valores: m.valores, domingos: c.domingos, extras: c.extras, naConta: c.naConta });
  await gravarConta(pedir, f.relatorioId, m.conta, f.regra);
  await dispensar(pedir, f.relatorioId, agora);
  // o comprovante que não batia e agora bate com a conta corrigida volta à fila da Tesouraria Geral, com o valor visto
  for (const d of DESTINOS) {
    const lista = doDestino(f, d), ruins = lista.filter((x) => x.situacao === "NAO_BATE");
    if (!ruins.length || !agora[d] || ruins.some((x) => !x.valorVisto)) continue;
    const novos = lista.map((x) => (x.situacao === "NAO_BATE" ? { ...x, situacao: "PENDENTE", valor: x.valorVisto } : x));
    if (!D.valoresParaLancar(agora[d], novos).ok) continue;
    for (const x of novos) if (ruins.some((y) => y.id === x.id)) Object.assign(f.comprovantes.find((y) => y.id === x.id), x);
    await pedir().input("id", sql.Int, f.relatorioId).input("d", sql.NVarChar(10), d)
      .query(`UPDATE DepComprovantes SET Situacao = 'PENDENTE', Valor = ValorVisto WHERE RelatorioDepartamentalId = @id AND Destino = @d AND Situacao = 'NAO_BATE'`);
  }
  const passo = await registrarPasso(pedir, f.relatorioId, { nivel: papel, acao: "CORRIGIU", comentario: motivo, por });
  await pedir().input("p", sql.Int, passo).input("j", sql.NVarChar(sql.MAX), JSON.stringify(mudou)).query(`
    INSERT INTO DepCorrecoes (AprovacaoId, Campo, NumeroDomingo, ValorAntes, ValorDepois)
    SELECT @p, campo, domingo, antes, depois FROM OPENJSON(@j) WITH (campo NVARCHAR(60), domingo TINYINT, antes DECIMAL(14,2), depois DECIMAL(14,2))`);
  // a Secretaria Geral corrige e trava; com comprovante ainda por conferir, corrige e o aceite espera a Tesouraria Geral
  const trava = vai !== "ACEITO" || Object.values(partesDe(f, m.conta, c.naConta)).every((s) => PARTE_OK.includes(s));
  await mudarSituacao(pedir, f.relatorioId, trava ? vai : "NA_SECRETARIA");
  if (vai === "ACEITO" && trava) await registrarPasso(pedir, f.relatorioId, { nivel: papel, acao: "ACEITOU", por });
  return { sucesso: true, mensagem: vai !== "ACEITO" ? "Corrigido, com o motivo." : trava ? "Corrigido e aceito." : "Corrigido. O aceite espera a Tesouraria Geral conferir o comprovante." };
});

const devolver = (pool, papeis, chave, { dados, por }) => agir(pool, { papeis, chave, acoes: ["DEVOLVER"] }, async ({ pedir, f, hoje, papel }) => {
  const motivo = R.lerMotivo(dados.motivo);
  if (!motivo) return nao("Escreva o motivo da devolução (até 300 letras).");
  const ate = R.devolvidoAte(hoje);
  await mudarSituacao(pedir, f.relatorioId, "DEVOLVIDO", ate);
  await registrarPasso(pedir, f.relatorioId, { nivel: papel, acao: "DEVOLVEU", comentario: motivo, por });
  return { sucesso: true, mensagem: `Devolvido à Geral do departamento, até ${ate.slice(8)}/${ate.slice(5, 7)}.` };
});

const aceitar = (pool, papeis, chave, { por }) => agir(pool, { papeis, chave, acoes: ["ACEITAR"] }, async ({ pedir, f, papel }) => {
  if (!Object.values(partesDe(f)).every((s) => PARTE_OK.includes(s))) return conflito("O aceite espera a Tesouraria Geral conferir o comprovante.");
  await mudarSituacao(pedir, f.relatorioId, "ACEITO");
  await registrarPasso(pedir, f.relatorioId, { nivel: papel, acao: "ACEITOU", por });
  return { sucesso: true, mensagem: "Aceito: ninguém muda mais." };
});

module.exports = { DESTINOS, NOME_DO_DESTINO, PARTE_OK, mesDaChave, anoEMes, campoDoBanco, regraDoBanco, prazoDoBanco, valorDoBanco, ler, partesDe, registrarPasso, alcanca, relatorio,
  guardar, anexar, enviar, confirmar, corrigir, devolver, aceitar };
