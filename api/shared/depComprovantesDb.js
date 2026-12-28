// shared/depComprovantesDb.js (#194, 22/12/2026) — a TESOURARIA GERAL confere os comprovantes dos departamentos (r39-dinheiro; P4 a P7 na issue).
//
// - Confere assim que chega. Bate com a conta: uma ENTRADA por comprovante, hoje, no centro de custo que o Financeiro já tem: o geral do departamento (a
//   parte da Geral) ou o dele naquela congregação (o que ficou no local, na conta da igreja), que nasce no primeiro.
// - Não bate: nada entra. Ficam o motivo e o valor visto, e o aviso vai ao líder local, ao dirigente, ao líder geral e à Secretaria Geral.
// - O estorno é o do livro dos centros (finCentrosDb.estornar): o comprovante volta à fila.
// A ordem das travas é a do livro: a do fechamento do mês, depois o relatório.
const { sql } = require("./db");
const datas = require("./dataBrasilia");
const L = require("./finLancamentos");
const D = require("./depDinheiro");
const R = require("./depRelatorios");
const trava = require("./finTravaMes");
const livros = require("./finCentrosDb");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { criarNotificacao } = require("./notificacoes");
const { registrarPasso, NOME_DO_DESTINO, anoEMes, regraDoBanco } = require("./depFichaDb");
const { donosDosRelatorios, donosNaGeral } = require("./depQuemCuida");

const nao = (mensagem, mais = {}) => ({ sucesso: false, mensagem, ...mais });
const conflito = (mensagem) => nao(mensagem, { conflito: true });
const NAO_EXISTE = nao("", { naoExiste: true });
const RX_ARQUIVO = /^ccm-\d{10,16}-[a-z0-9]{1,16}$/;
const mesDoRelatorio = (x) => `${x.AnoReferencia}-${String(x.MesReferencia).padStart(2, "0")}-01`;
/** o departamento nos textos: a sigla que as telas mostram */
const doDep = (x) => R.siglaNaTela(x.Sigla, x.DepNome);
const parteDe = (x) => L.centavosDoBanco(x.Destino === "GERAL" ? x.ValorParaGeral : x.NaContaDaIgreja ? x.ValorParaLocal : 0) || 0;

const COLUNAS = `k.ComprovanteId, k.RelatorioDepartamentalId, k.Destino, k.Situacao, k.Valor, k.ValorVisto, k.Motivo, k.ArquivoNome, k.ArquivoTipo, k.Arquivo, k.MovimentoId, k.EnviadoEm, k.ConferidoEm,
  r.MesReferencia, r.AnoReferencia, r.Status, r.TotalDoMes, r.ValorParaGeral, r.ValorParaLocal, r.NaContaDaIgreja, r.DepartamentoId, r.CongregacaoId, d.Nome AS DepNome, d.Sigla, d.Tipo AS DepTipo, c.Nome AS CongNome`;
/** a mais, só para mostrar: a regra da conta, os contribuintes, quem enviou o relatório, quem conferiu e até que dia o local mexe */
const DETALHES = `g.RegraId, g.Mensalidade, g.Tipo, g.Percentual, g.ValorPorContribuinte, quem.Nome AS QuemConferiu, env.Nome AS EnviouNome, env.NivelAprovador AS EnviouNivel, env.CriadoEm AS EnviouEm, pz.DiaLocal,
  (SELECT MAX(v.Valor) FROM ValoresCampoRelatorioDepartamental v JOIN CamposFormularioDepartamental f ON f.CampoFormularioId = v.CampoFormularioId
    WHERE v.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND f.NomeCampo = N'contribuintes' AND v.NumeroDomingo IS NULL) AS Contribuintes`;
const DE_DETALHES = `LEFT JOIN DepRegrasRateio g ON g.RegraId = r.RegraId LEFT JOIN MembroReferencia quem ON quem.MembroId = k.ConferidoPor
  OUTER APPLY (SELECT TOP 1 m.Nome, p.NivelAprovador, p.CriadoEm FROM AprovacoesRelatorioDepartamental p JOIN MembroReferencia m ON m.MembroId = p.MembroId
    WHERE p.RelatorioDepartamentalId = r.RelatorioDepartamentalId AND p.Acao = 'ENVIOU' ORDER BY p.AprovacaoId DESC) env
  OUTER APPLY (SELECT TOP 1 z.DiaLocal FROM DepPrazos z WHERE z.ValeDesde <= DATEFROMPARTS(r.AnoReferencia, r.MesReferencia, 1) ORDER BY z.ValeDesde DESC) pz`;
const DE = `FROM DepComprovantes k JOIN RelatoriosDepartamentais r ON r.RelatorioDepartamentalId = k.RelatorioDepartamentalId
  JOIN Departamentos d ON d.DepartamentoId = r.DepartamentoId JOIN Congregacoes c ON c.CongregacaoId = r.CongregacaoId`;

const detalhes = (x) => ({
  conta: D.textoDaConta(x.Destino, { total: L.centavosDoBanco(x.TotalDoMes) || 0, geral: L.centavosDoBanco(x.ValorParaGeral) || 0, contribuintes: Number(x.Contribuintes) || 0, regra: regraDoBanco(x.RegraId ? x : null) }),
  enviado: x.EnviouEm ? { em: x.EnviouEm, por: x.EnviouNome, nivel: x.EnviouNivel } : null, limiteDoLocal: R.limites(mesDoRelatorio(x), { local: x.DiaLocal }).local });

/** as linhas do banco juntas por relatório e parte: a conta e os comprovantes dela */
function porParte(linhas) {
  const partes = new Map();
  for (const x of linhas) {
    const k = `${x.RelatorioDepartamentalId}/${x.Destino}`;
    if (!partes.has(k)) {
      partes.set(k, { mes: mesDoRelatorio(x).slice(0, 7), destino: x.Destino, departamento: { id: Number(x.DepartamentoId), nome: x.DepNome, sigla: doDep(x) },
        congregacao: { id: Number(x.CongregacaoId), nome: x.CongNome }, total: L.centavosDoBanco(x.TotalDoMes) || 0, parte: parteDe(x), comprovantes: [], ...(x.DiaLocal ? detalhes(x) : {}) });
    }
    partes.get(k).comprovantes.push({ id: Number(x.ComprovanteId), situacao: x.Situacao, valor: L.centavosDoBanco(x.Valor), valorVisto: L.centavosDoBanco(x.ValorVisto), motivo: x.Motivo,
      arquivo: x.Arquivo, tipoDoArquivo: x.ArquivoTipo, enviadoEm: x.EnviadoEm, conferidoEm: x.ConferidoEm, conferidoPor: x.QuemConferiu || null });
  }
  return [...partes.values()].map((p) => {
    const v = D.valoresParaLancar(p.parte, p.comprovantes);
    // quanto se espera ver em cada foto que falta conferir
    return { ...p, situacao: D.situacaoDaParte(p.parte, p.comprovantes), comprovantes: p.comprovantes.map((c) => ({ ...c, esperado: (v.itens.find((i) => i.id === c.id) || {}).valor || c.valor })) };
  });
}

/** a fila (o que espera e o que não bateu, de qualquer mês, o mais antigo primeiro) e o que já foi lançado no mês pedido */
async function painel(pool, mes) {
  const { ano, numero } = anoEMes(mes);
  const [fila, lancados] = (await pool.request().input("ano", sql.Int, ano).input("m", sql.Int, numero).query(`
    SELECT ${COLUNAS}, ${DETALHES} ${DE} ${DE_DETALHES} WHERE r.Status <> N'RASCUNHO' AND k.Situacao IN ('PENDENTE', 'NAO_BATE', 'CONFERIDO')
      AND EXISTS (SELECT 1 FROM DepComprovantes e WHERE e.RelatorioDepartamentalId = k.RelatorioDepartamentalId AND e.Destino = k.Destino AND e.Situacao IN ('PENDENTE', 'NAO_BATE'))
      ORDER BY k.ComprovanteId;
    SELECT ${COLUNAS}, ${DETALHES} ${DE} ${DE_DETALHES} WHERE r.AnoReferencia = @ano AND r.MesReferencia = @m AND k.Situacao = 'CONFERIDO' ORDER BY k.ConferidoEm DESC, k.ComprovanteId DESC;`)).recordsets;
  const soma = (destino) => lancados.filter((x) => x.Destino === destino).reduce((s, x) => s + L.centavosDoBanco(x.Valor), 0);
  return { sucesso: true, hoje: datas.hojeBrasilia(), mes: mes.slice(0, 7), fila: porParte(fila), lancados: porParte(lancados), numeros: { esperam: fila.filter((x) => x.Situacao === "PENDENTE").length,
    naoBatem: fila.filter((x) => x.Situacao === "NAO_BATE").length, lancados: lancados.length, nosGerais: soma("GERAL"), nosLocais: soma("LOCAL") } };
}

/** a foto. `papeis`: quem é do departamento vê só o que alcança; null: a Tesouraria Geral */
async function foto(pool, id, papeis, { urlAssinada }) {
  const x = (await pool.request().input("id", sql.Int, id).query(`SELECT ${COLUNAS} ${DE} WHERE k.ComprovanteId = @id AND k.Situacao <> 'SUBSTITUIDO'`)).recordset[0];
  if (!x || !RX_ARQUIVO.test(x.ArquivoNome)) return NAO_EXISTE;
  if (papeis ? !R.papeisNoRelatorio(papeis, { departamentoId: x.DepartamentoId, congregacaoNome: x.CongNome }).length : x.Status === "RASCUNHO") return NAO_EXISTE;
  const url = urlAssinada(x.ArquivoNome);
  return url ? { sucesso: true, url, tipo: x.ArquivoTipo, arquivo: x.Arquivo } : NAO_EXISTE;
}

/** os comprovantes da mesma parte do mesmo relatório, com a linha do relatório travada */
async function parteTravada(pedir, id) {
  // primeiro o relatório, só depois o comprovante, como em toda gravação: numa consulta só, o "não bate" junto com o "conferir" se travavam (e2e-220)
  const de = (await pedir().input("id", sql.Int, id).query(`
    DECLARE @r INT, @d NVARCHAR(10);
    SELECT @r = RelatorioDepartamentalId, @d = Destino FROM DepComprovantes WHERE ComprovanteId = @id;
    SELECT RelatorioDepartamentalId AS Id, @d AS Destino FROM RelatoriosDepartamentais WITH (UPDLOCK, HOLDLOCK) WHERE RelatorioDepartamentalId = @r AND Status <> N'RASCUNHO'`)).recordset[0];
  if (!de) return null;
  const linhas = (await pedir().input("r", sql.Int, de.Id).input("d", sql.NVarChar(10), de.Destino).query(`
    SELECT ${COLUNAS} ${DE} WHERE k.RelatorioDepartamentalId = @r AND k.Destino = @d AND k.Situacao <> 'SUBSTITUIDO' ORDER BY k.ComprovanteId`)).recordset;
  const este = linhas.find((x) => Number(x.ComprovanteId) === id);   // sumiu daqui: trocado por outra foto
  return este ? { linhas, este, parte: porParte(linhas)[0] } : null;
}

async function centroDaParte(pedir, x) {
  const local = x.Destino === "LOCAL";
  const achar = async () => (await pedir().input("d", sql.Int, x.DepartamentoId).input("c", sql.Int, local ? x.CongregacaoId : null).query(`
    SELECT CentroCustoId FROM FinCentrosCusto WHERE DepartamentoId = @d AND AreaId IS NULL AND ((@c IS NULL AND CongregacaoId IS NULL) OR CongregacaoId = @c)`)).recordset[0];
  const achado = await achar();
  if (achado || !local) return achado ? Number(achado.CentroCustoId) : null;
  // o centro do departamento nesta congregação nasce agora (a trava do fechamento, já pega, põe em fila as duas Tesourarias que chegarem juntas)
  const r = await pedir().input("d", sql.Int, x.DepartamentoId).input("c", sql.Int, x.CongregacaoId).input("cod", sql.NVarChar(30), `DEP_${x.DepartamentoId}_C_${x.CongregacaoId}`)
    .input("nome", sql.NVarChar(150), `${doDep(x)} · ${x.CongNome}`.slice(0, 150)).input("tipo", sql.NVarChar(20), x.DepTipo === "DEPARTAMENTO" ? "DEPARTAMENTO" : "SECRETARIA").query(`
      INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, CongregacaoId, DepartamentoId) OUTPUT INSERTED.CentroCustoId VALUES (@cod, @nome, @tipo, @c, @d)`);
  return Number(r.recordset[0].CentroCustoId);
}

/** a foto bate com a conta: lança a parte inteira no centro de custo */
async function conferir(pool, { id, por }) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await trava.pegarTravaDoFechamento(pedir))) return conflito(trava.OCUPADO);
    const p = await parteTravada(pedir, id);
    if (!p) return NAO_EXISTE;
    if (p.este.Situacao !== "PENDENTE") return conflito("Este comprovante já foi conferido.");
    const v = D.valoresParaLancar(p.parte.parte, p.parte.comprovantes);
    if (!v.ok) return conflito("Os comprovantes desta parte não somam a conta do relatório. Marque o que não bate.");
    const hoje = datas.hojeBrasilia();
    if (await trava.mesFechadoNoDia(pedir, hoje)) return conflito("Este mês já foi fechado pelo Conselho Fiscal.");
    const centro = await centroDaParte(pedir, p.este);
    if (!centro) return conflito("Este departamento ainda não tem centro de custo.");
    const mes = L.nomeDoMes(mesDoRelatorio(p.este));
    const descricao = p.este.Destino === "GERAL" ? `repasse de ${p.este.CongNome}, ${mes}` : `o que ficou no local, ${mes}`;
    const linhas = v.itens.map((i) => { const x = p.linhas.find((l) => Number(l.ComprovanteId) === i.id); return { id: i.id, valor: L.decimalDoBanco(i.valor), nome: x.ArquivoNome, tipo: x.ArquivoTipo, arquivo: x.Arquivo }; });
    const r = await pedir().input("cc", sql.Int, centro).input("dia", sql.Date, hoje).input("desc", sql.NVarChar(300), descricao).input("por", sql.Int, por).input("j", sql.NVarChar(sql.MAX), JSON.stringify(linhas)).query(`
      DECLARE @novos TABLE (MovimentoId INT, Nome NVARCHAR(60));
      INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, Categoria, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, CriadoPor)
      OUTPUT INSERTED.MovimentoId, INSERTED.ComprovanteNome INTO @novos (MovimentoId, Nome)
      SELECT @cc, 'ENTRADA', valor, @dia, @desc, 'OUTRA', nome, tipo, arquivo, @por FROM OPENJSON(@j) WITH (valor DECIMAL(14,2), nome NVARCHAR(60), tipo NVARCHAR(40), arquivo NVARCHAR(120));
      UPDATE k SET Situacao = 'CONFERIDO', Valor = j.valor, MovimentoId = n.MovimentoId, Motivo = NULL, ValorVisto = NULL, ConferidoPor = @por, ConferidoEm = SYSUTCDATETIME()
      FROM DepComprovantes k JOIN OPENJSON(@j) WITH (id INT, valor DECIMAL(14,2), nome NVARCHAR(60)) j ON j.id = k.ComprovanteId JOIN @novos n ON n.Nome = j.nome;
      SELECT MovimentoId FROM @novos`);
    if (r.recordset.length !== linhas.length) throw new Error("a conferência não lançou todos os comprovantes");
    await registrarPasso(pedir, p.este.RelatorioDepartamentalId, { nivel: "TESOURARIA", acao: "CONFERIU", comentario: `Comprovante conferido e lançado: ${NOME_DO_DESTINO[p.este.Destino]}, R$ ${L.reais(p.parte.parte)}`, por });
    await registrarAuditoriaNaTransacao(t, { tabela: "FinMovimentosCentro", registroId: Number(r.recordset[0].MovimentoId), acao: "FIN_CENTRO_COMPROVANTE_DEPARTAMENTO", usuarioId: por,
      dadosDepois: { centro, dia: hoje, relatorio: Number(p.este.RelatorioDepartamentalId), comprovantes: v.itens } });
    ok = true;
    return { sucesso: true, mensagem: `Conferido: R$ ${L.reais(p.parte.parte)} no centro de custo ${p.este.Destino === "GERAL" ? `de ${doDep(p.este)}` : `de ${doDep(p.este)} em ${p.este.CongNome}`}.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

/** quem recebe o aviso do que não bate (P7): o líder local, o dirigente, o líder geral do departamento e a Secretaria Geral (o Presidente vê
 *  tudo no painel, mas não recebe cada aviso); do cargo (o da Estrutura e o de
 *  Permissões), nunca de lista de nomes */
async function quemAvisar(pool, { departamentoId, congregacaoId }) {
  const r = await pool.request().input("dep", sql.Int, departamentoId).input("cong", sql.Int, congregacaoId).input("hoje", sql.Date, datas.hojeBrasilia()).query(`
    SELECT DISTINCT l.MembroId FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId JOIN MembroReferencia m ON m.MembroId = l.MembroId
    WHERE m.Status = 'ATIVO' AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje) AND (',' + p.Permissoes + ',') LIKE N'%,relatorios_departamentais,%'
      AND ((p.Nivel = N'CONGREGACAO' AND l.EscopoTipo = N'CONGREGACAO' AND l.EscopoId = @cong AND (l.DepartamentoId IS NULL OR l.DepartamentoId = @dep))
        OR (p.Nivel = N'DEPARTAMENTO' AND ((l.EscopoTipo = N'DEPARTAMENTO' AND l.EscopoId = @dep) OR ((l.EscopoTipo IS NULL OR l.EscopoTipo = N'GLOBAL') AND l.DepartamentoId = @dep)))
        OR (p.Nivel = N'GLOBAL' AND (l.EscopoTipo IS NULL OR l.EscopoTipo = N'GLOBAL') AND l.DepartamentoId IS NULL AND p.Nome <> N'Presidente'))`);
  const daEstrutura = (await donosDosRelatorios(pool.request(), [congregacaoId])).filter((x) => !x.departamentoId || x.departamentoId === departamentoId);
  const naGeral = await donosNaGeral(pool.request(), departamentoId, datas.hojeBrasilia());
  return [...new Set([...r.recordset.map((x) => Number(x.MembroId)), ...daEstrutura.map((x) => x.membroId), ...naGeral])];
}

/** a foto não bate: nada entra; o motivo, o valor visto e o aviso (que sai depois da transação: a falha dele não desfaz a marca) */
async function naoBate(pool, { id, dados, por, avisar = criarNotificacao }) {
  const motivo = R.lerMotivo(dados.motivo);
  if (!motivo) return nao("Escreva o que não bateu (até 300 letras).");
  const visto = dados.valorVisto === undefined || dados.valorVisto === null || dados.valorVisto === "" ? null : D.lerDinheiro(dados.valorVisto);
  if (visto === null) return nao("Diga o valor que está na foto (zero, se não é um comprovante).");
  const t = await abrirTransacao(pool);
  let ok = false, p = null, passo = null;
  try {
    const pedir = () => pedidoNaTransacao(t);
    p = await parteTravada(pedir, id);
    if (!p) return NAO_EXISTE;
    if (p.este.Situacao !== "PENDENTE") return conflito("Este comprovante já foi conferido.");
    if (p.este.Status === "ACEITO") return conflito("Este relatório já foi aceito pela Secretaria Geral.");
    if ((p.parte.comprovantes.find((c) => c.id === id) || {}).esperado === visto) return nao("Este valor bate com a conta: confira e lance.");
    await pedir().input("id", sql.Int, id).input("m", sql.NVarChar(300), motivo).input("v", sql.Decimal(14, 2), L.decimalDoBanco(visto)).input("por", sql.Int, por).query(`
      UPDATE DepComprovantes SET Situacao = 'NAO_BATE', Motivo = @m, ValorVisto = @v, ConferidoPor = @por, ConferidoEm = SYSUTCDATETIME() WHERE ComprovanteId = @id`);
    passo = await registrarPasso(pedir, p.este.RelatorioDepartamentalId, { nivel: "TESOURARIA", acao: "NAO_BATE", comentario: `${motivo} (na foto, R$ ${L.reais(visto)}; na conta, R$ ${L.reais(p.parte.parte)})`, por });
    ok = true;
  } finally {
    await fecharTransacao(t, ok);
  }
  const x = p.este;
  const texto = `O comprovante de ${L.nomeDoMes(mesDoRelatorio(x))} (${doDep(x)}, ${x.CongNome}) não bate: na foto, R$ ${L.reais(visto)}; na conta, R$ ${L.reais(p.parte.parte)}. ${motivo}`;
  // o aviso é um por passo: a mesma foto que volta a não bater avisa de novo
  let avisados = 0;
  try {
    for (const membro of await quemAvisar(pool, { departamentoId: x.DepartamentoId, congregacaoId: x.CongregacaoId })) {
      const r = await avisar(pool, { regraChave: "DEP_COMPROVANTE_NAO_BATE", destinatarioMembroId: membro, titulo: "O comprovante não bate com a conta", mensagem: texto.slice(0, 1000), categoria: "FINANCEIRO",
        referenciaTabela: "AprovacoesRelatorioDepartamental", referenciaId: passo });
      if (r && r.criada) avisados += 1;
    }
  } catch (e) {
    return { sucesso: true, avisados, mensagem: "Marcado, sem lançar. O aviso não saiu para todos: avise a congregação." };
  }
  return { sucesso: true, avisados, mensagem: "Marcado: nada foi lançado, e a congregação foi avisada." };
}

/** o estorno do que já foi lançado: o do livro dos centros, com o motivo; o comprovante volta à fila (finCentrosDb.estornar) */
async function estornar(pool, { id, dados, por }) {
  const x = (await pool.request().input("id", sql.Int, id).query(`SELECT Destino, MovimentoId FROM DepComprovantes WHERE ComprovanteId = @id AND Situacao = 'CONFERIDO'`)).recordset[0];
  return x ? livros.estornar(pool, { id: Number(x.MovimentoId), dados, por }, x.Destino === "GERAL" ? "departamentos" : "locais") : NAO_EXISTE;
}

module.exports = { painel, foto, conferir, naoBate, estornar, quemAvisar, porParte };
