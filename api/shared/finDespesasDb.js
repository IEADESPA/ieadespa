// shared/finDespesasDb.js (FASE 10, Financeiro, a 2ª leva, 18/12/2026, issue #137) — as CONSULTAS e os ATOS das DESPESAS DA CONGREGAÇÃO
// (migração 219; a regra pura em shared/finDespesas.js; a rota FinDespesas). O desenho é a rodada 38 (aprovada em 18/12/2026).
//
// - O escopo: a rota confere a congregação pedida; aqui, todo ato e toda leitura de UMA despesa (pelo id ou pela série) da congregação ou da área
//   conferem a congregação dela com auth.estaNoEscopo. Fora do escopo e o que não existe têm a mesma resposta ({ naoExiste }: a rota responde 404).
//   Os atos da Tesouraria Geral e do Presidente vêm de quem a rota já conferiu que é da Geral (vê todas).
// - Cada ato numa transação curta, com SET XACT_ABORT ON (finBlocosDb.pedidoNaTransacao), um pedido por vez, e o shared/transacao.js no fim (a regra 7
//   do api/CLAUDE.md). A linha da despesa é lida com UPDLOCK e a gravação repete a situação esperada no WHERE.
// - O pagar (a comum) lê o caixa da congregação DENTRO da transação (finSaldosDb.livros com o pedido dela), com uma trava de aplicação por
//   congregação: dois pagamentos da mesma congregação não leem o mesmo caixa ao mesmo tempo.
// - O pagar em ESPÉCIE (a resposta de 18/12/2026) sai do caixa único da Geral: pega a trava "fin-caixa" (a mesma do "virar Pix") e só paga com a espécie
//   que está lá agora (finCaixaDb.especieNoCaixa, com o pedido da transação).
// - A nota e o comprovante sobem para o container privado depois de o pedido ser conferido e somem se a transação não grava.
// - Toda ação grava a trilha (AuditLog, na mesma transação). O que é do contador não sai daqui (só a Geral vê, no Contador).
const { sql } = require("./db");
const { desfazerTransacao, fecharTransacao } = require("./transacao");
const auth = require("./auth");
const { hojeBrasilia } = require("./dataBrasilia");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { pedidoNaTransacao } = require("./finBlocosDb");
const { obterTrava } = require("./financeiroSeguro");
const trava = require("./finTravaMes");
const ambiente = require("./ambiente");
const L = require("./finLancamentos");
const regra = require("./finDespesas");
const saldos = require("./finSaldos");
const saldosDb = require("./finSaldosDb");
const caixaDb = require("./finCaixaDb");
const storage = require("./storage");
const { noGenero, ehEla } = require("./estruturaVago");

const RX_NOTA = /^dsn-\d{10,16}-[a-z0-9]{1,16}$/;
const RX_COMPROVANTE = /^dsc-\d{10,16}-[a-z0-9]{1,16}$/;
/** o teto de linhas de cada lista (a congregação, a fila da Geral, as feitas): muito acima do mês de qualquer congregação */
const TETO_LISTA = 300;
const NAO_EXISTE = Object.freeze({ sucesso: false, naoExiste: true });
const MSG = Object.freeze({
  CAIXA_OCUPADO: "Outro pagamento desta congregação está sendo gravado agora. Tente de novo.",
  ESPECIE_OCUPADA: "Outra anotação do caixa da Geral está sendo feita agora. Tente de novo.",
  MES_FECHADO: "Este mês já foi fechado pelo Conselho Fiscal: anote o pagamento com um dia do mês aberto.",
  SEM_PROXIMA: "Não há despesa desta série para conferir agora.",
  NAO_REPETE: "Esta despesa não repete todo mês.",
  JA_TIRADA: "A repetição desta despesa já foi tirada.",
  NOTA_JA: "A nota desta despesa já foi anexada.",
  NOTA_AGORA: "A congregação acabou de anexar a nota desta despesa: confira a nota e anote o pagamento de novo.",
  TIPO_JA_DESLIGADO: "Este tipo já está desligado.",
  TIPO_JA_LIGADO: "Este tipo já está ligado."
});

const c = (v) => L.centavosDoBanco(v) || 0;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const quando = (v) => (v ? new Date(v).toISOString() : null);
const reais = (v) => (v < 0 ? `−R$ ${L.reais(-v)}` : `R$ ${L.reais(v)}`);

/** a transação do ato: o resultado com sucesso false desfaz (nada fica pela metade); o erro desfaz e sobe; o commit recusado também desfaz e sobe */
async function emTransacao(pool, fazer) {
  const t = new sql.Transaction(pool);
  await t.begin();
  let r;
  try {
    r = await fazer(() => pedidoNaTransacao(t), t);
  } catch (e) {
    await desfazerTransacao(t);
    throw e;
  }
  await fecharTransacao(t, !(r && r.sucesso === false));
  return r;
}
/** sobe o arquivo (quando há) e faz o ato; se o ato não gravar, o arquivo some */
async function comArquivo(anexo, guardar, apagar, fazer) {
  const nome = anexo ? await guardar(anexo.buffer, anexo.tipo) : null;
  let r;
  try {
    r = await fazer(nome);
    return r;
  } finally {
    if (nome && !(r && r.sucesso)) await apagar(nome);
  }
}
const auditar = (t, por, id, acao, dadosAntes, dadosDepois, tabela = "FinDespesas") =>
  registrarAuditoriaNaTransacao(t, { tabela, registroId: id, acao, usuarioId: por, dadosAntes, dadosDepois });

// ---------------------------------------------------------------- leituras de apoio ----------------------------------------------------------------

/** os tipos: Map id → { nome, exemplo, ativo } */
async function tiposMap(pedir) {
  const r = await pedir().query(`SELECT TipoId, Nome, Exemplo, Ativo FROM FinDespesaTipos`);
  return new Map(r.recordset.map((x) => [Number(x.TipoId), { nome: x.Nome, exemplo: x.Exemplo, ativo: !!x.Ativo }]));
}
/** os meses fechados pelo Conselho Fiscal (a rodada que vale): não recebem despesa nova */
async function mesesFechados(pedir) {
  const r = await pedir().query(`SELECT Mes FROM FinMesesFechamento WHERE FechadoEm IS NOT NULL AND ReabertoEm IS NULL`);
  return r.recordset.map((x) => iso(x.Mes));
}
/** o valor do Presidente que vale (a última mudança), em centavos, ou null (ainda não definido) */
async function limiteAtual(pedir) {
  const x = (await pedir().query(`SELECT TOP 1 Valor FROM FinDespesasLimites ORDER BY LimiteId DESC`)).recordset[0];
  return x ? c(x.Valor) : null;
}
/** o extrato do caixa de cada congregação (o mesmo do "Caixa da congregação"), pelo pool ou pelo pedido de uma transação */
async function extratos(fonte, ids) {
  const livros = await saldosDb.livros(fonte, ids);
  return new Map(ids.map((id) => [id, saldos.extrato(livros.get(id))]));
}

const COLUNAS = `d.DespesaId, d.CongregacaoId, cg.Nome AS Congregacao, ar.Nome AS Area, d.TipoId, t.Nome AS Tipo, d.Detalhe, d.Valor, d.Dia, d.Mes,
  d.ForaDoPrazo, d.QuemPaga, d.Repete, d.SerieId, d.Situacao, d.Jeito, d.PelaArea, d.CriadoEm, d.PeloPresidente, d.PresidenteEm, d.PagoDia, d.PagoDe, d.Motivo,
  d.MotivoPresidente, CASE WHEN d.NotaNome IS NULL THEN 0 ELSE 1 END AS TemNota, CASE WHEN d.ComprovanteNome IS NULL THEN 0 ELSE 1 END AS TemComprovante`;
const DE = `FROM FinDespesas d JOIN FinDespesaTipos t ON t.TipoId = d.TipoId JOIN Congregacoes cg ON cg.CongregacaoId = d.CongregacaoId
  LEFT JOIN Areas ar ON ar.AreaId = cg.AreaId`;

/** a linha do banco para a tela (sem nome de pessoa: os nomes só no "ver"); caixa: o da congregação, para a etiqueta da aceita comum */
function daLinha(x, caixa) {
  const d = {
    id: Number(x.DespesaId), congregacaoId: Number(x.CongregacaoId), congregacao: x.Congregacao, area: x.Area || null, tipoId: Number(x.TipoId),
    tipo: x.Tipo, detalhe: x.Detalhe, valor: c(x.Valor), dia: iso(x.Dia), mes: iso(x.Mes), foraDoPrazo: !!x.ForaDoPrazo, quemPaga: x.QuemPaga,
    repete: !!x.Repete, serieId: x.SerieId == null ? null : Number(x.SerieId), situacao: x.Situacao, jeito: x.Jeito || null, pelaArea: !!x.PelaArea,
    criadoEm: quando(x.CriadoEm), peloPresidente: !!x.PeloPresidente, presidenteEm: quando(x.PresidenteEm), pagoDia: iso(x.PagoDia), pagoDe: x.PagoDe || null,
    motivo: x.Motivo || x.MotivoPresidente || null, temNota: !!x.TemNota, temComprovante: !!x.TemComprovante
  };
  d.faltaNota = regra.faltaNota(d);
  d.situacaoTexto = regra.situacaoTexto(d, { caixa });
  return d;
}

/** a despesa lida (na transação, com UPDLOCK), ou null; fora do escopo de quem pede também null (a mesma resposta). usuario null: a Geral */
async function despesaTravada(pedir, usuario, id) {
  const x = (await pedir().input("id", sql.Int, id).query(`
    SELECT d.DespesaId, d.CongregacaoId, cg.Nome AS Congregacao, d.Situacao, d.Jeito, d.Valor, d.Mes, d.QuemPaga, d.SerieId, d.NotaNome, d.PresidentePor, t.Nome AS Tipo
    FROM FinDespesas d WITH (UPDLOCK, HOLDLOCK) JOIN Congregacoes cg ON cg.CongregacaoId = d.CongregacaoId JOIN FinDespesaTipos t ON t.TipoId = d.TipoId
    WHERE d.DespesaId = @id`)).recordset[0];
  if (!x || (usuario && !auth.estaNoEscopo(usuario, x.Congregacao))) return null;
  return x;
}

/** a última despesa de uma série (a de maior mês), com UPDLOCK, ou null; fora do escopo também null */
async function ultimaDaSerie(pedir, usuario, serieId) {
  const x = (await pedir().input("s", sql.Int, serieId).query(`
    SELECT TOP 1 d.DespesaId, d.SerieId, d.SerieMes, d.Repete, d.Valor, d.Dia, d.TipoId, d.Detalhe, d.QuemPaga, d.CongregacaoId, cg.Nome AS Congregacao
    FROM FinDespesas d WITH (UPDLOCK, HOLDLOCK) JOIN Congregacoes cg ON cg.CongregacaoId = d.CongregacaoId
    WHERE d.SerieId = @s ORDER BY d.SerieMes DESC`)).recordset[0];
  if (!x || !auth.estaNoEscopo(usuario, x.Congregacao)) return null;
  return x;
}
const paraARegra = (x) => ({ serieId: Number(x.SerieId), serieMes: iso(x.SerieMes), repete: !!x.Repete, valor: c(x.Valor), dia: iso(x.Dia),
  tipoId: Number(x.TipoId), detalhe: x.Detalhe, quemPaga: x.QuemPaga });

// ---------------------------------------------------------------- leituras das telas ----------------------------------------------------------------

/** a congregação (a rota já conferiu o escopo): o caixa (com a última despesa que saiu dele), as despesas do mês e as que ainda andam ou esperam a
 *  nota, as que repetem e as que nasceram (a próxima de cada série, para conferir e mandar), e os números do alto */
async function painel(pool, { congregacaoId, mes }) {
  const mesAgora = L.mesDe(hojeBrasilia());
  const doMes = mes || mesAgora;
  const r = await pool.request().input("c", sql.Int, congregacaoId).input("m", sql.Date, doMes).input("teto", sql.Int, TETO_LISTA).query(`
    SELECT Nome FROM Congregacoes WHERE CongregacaoId = @c;
    SELECT TOP (@teto) ${COLUNAS} ${DE}
    WHERE d.CongregacaoId = @c AND d.Situacao <> N'NAO_HOUVE' AND (d.Mes = @m OR d.Situacao IN (N'ESPERA', N'PRESIDENTE', N'ACEITA')
      OR (d.NotaNome IS NULL AND d.Situacao = N'PAGA'))
    ORDER BY d.Dia DESC, d.DespesaId DESC;
    SELECT x.DespesaId, x.SerieId, x.SerieMes, x.Repete, x.Valor, x.Dia, x.TipoId, x.Detalhe, x.QuemPaga, x.Jeito, t.Nome AS Tipo FROM (
      SELECT d.*, ROW_NUMBER() OVER (PARTITION BY d.SerieId ORDER BY d.SerieMes DESC) AS N FROM FinDespesas d WHERE d.CongregacaoId = @c AND d.SerieId IS NOT NULL
    ) x JOIN FinDespesaTipos t ON t.TipoId = x.TipoId WHERE x.N = 1 AND x.Repete = 1 ORDER BY t.Nome, x.SerieId;`);
  const [cong, linhas, series] = r.recordsets;
  if (!cong[0]) return NAO_EXISTE;
  const ext = (await extratos(pool, [congregacaoId])).get(congregacaoId);
  const caixa = ext.saldo;
  // o valor do Presidente (o "Como fica" do cadastro diz que acima dele decide o Presidente): não é segredo, a congregação também vê
  const limite = await limiteAtual(() => pool.request());
  // "paga inteira": a que deixou o caixa negativo (o desenho: "paga inteira em 12/02")
  const inteiras = regra.pagasInteiras(ext.linhas);
  const despesas = linhas.map((x) => ({ ...daLinha(x, caixa), inteira: inteiras.has(Number(x.DespesaId)) }));
  const repetem = series.map((x) => ({ id: Number(x.DespesaId), serieId: Number(x.SerieId), tipo: x.Tipo, detalhe: x.Detalhe, valor: c(x.Valor),
    jeito: x.Jeito || null }));
  const nasceram = series.map((x) => {
    const p = regra.proximaDaSerie(paraARegra(x), mesAgora);
    return p && { ...p, tipo: x.Tipo, ultimaId: Number(x.DespesaId) };
  }).filter(Boolean);
  return {
    sucesso: true, congregacao: { id: congregacaoId, nome: cong[0].Nome }, mes: doMes, limite,
    caixa: regra.caixaDoExtrato(ext),
    numeros: { faltaNota: despesas.filter((d) => d.faltaNota).length, conferir: nasceram.length,
      esperando: despesas.filter((d) => d.situacao === "ESPERA" || d.situacao === "PRESIDENTE").length },
    despesas, repetem, nasceram
  };
}

/** a área acompanha as congregações dela (a Geral, todas): quantas no mês, quantas esperam a Geral, no Presidente, sem a nota, e o caixa */
async function area(pool, congregacoes, mes) {
  const doMes = mes || L.mesDe(hojeBrasilia());
  const ids = congregacoes.map((x) => x.id);
  const contas = new Map();
  if (ids.length) {
    const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("m", sql.Date, doMes).query(`
      SELECT d.CongregacaoId, SUM(CASE WHEN d.Mes = @m AND d.Situacao <> N'NAO_HOUVE' THEN 1 ELSE 0 END) AS NoMes,
             SUM(CASE WHEN d.Situacao = N'ESPERA' THEN 1 ELSE 0 END) AS Esperando, SUM(CASE WHEN d.Situacao = N'PRESIDENTE' THEN 1 ELSE 0 END) AS NoPresidente,
             SUM(CASE WHEN d.NotaNome IS NULL AND d.Situacao IN (N'ESPERA', N'PRESIDENTE', N'ACEITA', N'PAGA') THEN 1 ELSE 0 END) AS SemNota
      FROM FinDespesas d WHERE d.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) GROUP BY d.CongregacaoId`);
    for (const x of r.recordset) contas.set(Number(x.CongregacaoId), x);
  }
  const ext = await extratos(pool, ids);
  const lista = congregacoes.map((cg) => {
    const x = contas.get(cg.id) || {};
    const caixa = ext.get(cg.id).saldo;
    return { id: cg.id, nome: cg.nome, numero: cg.numero ?? null, area: cg.area || null, noMes: Number(x.NoMes) || 0, esperando: Number(x.Esperando) || 0,
      noPresidente: Number(x.NoPresidente) || 0, semNota: Number(x.SemNota) || 0, caixa, aRecompor: caixa < 0 ? -caixa : 0 };
  });
  return { sucesso: true, mes: doMes, congregacoes: lista };
}

/** a fila da Tesouraria Geral (e do Presidente): para aceitar, no Presidente, para pagar ou repor (com o caixa de cada congregação e se ele deixa
 *  pagar) e as feitas no ano. por: quem está vendo (a que ele mesmo autorizou, outra pessoa paga: a tela não oferece o botão) */
async function fila(pool, { por }) {
  const ano = `${hojeBrasilia().slice(0, 4)}-01-01`;
  const r = await pool.request().input("teto", sql.Int, TETO_LISTA).input("ano", sql.Date, ano).query(`
    SELECT TOP (@teto) ${COLUNAS}, d.PresidentePor ${DE} WHERE d.Situacao IN (N'ESPERA', N'PRESIDENTE', N'ACEITA') ORDER BY d.CriadoEm, d.DespesaId;
    SELECT TOP (@teto) ${COLUNAS} ${DE} WHERE d.Situacao IN (N'PAGA', N'NAO_ACEITA', N'NAO_AUTORIZADA') AND d.Mes >= @ano
    ORDER BY COALESCE(d.PagoEm, d.PresidenteEm, d.DecididoEm) DESC, d.DespesaId DESC;`);
  const [abertas, feitas] = r.recordsets;
  const ids = [...new Set(abertas.map((x) => Number(x.CongregacaoId)))];
  const ext = await extratos(pool, ids);
  const limite = await limiteAtual(() => pool.request());
  const todas = abertas.map((x) => {
    const caixa = ext.get(Number(x.CongregacaoId)).saldo;
    const d = daLinha(x, caixa);
    d.caixa = caixa;
    d.vaiAoPresidente = d.situacao === "ESPERA" && regra.vaiAoPresidente(d.valor, limite);
    if (d.situacao === "ACEITA") {
      d.podePagar = regra.caixaPermite({ jeito: d.jeito, caixa }).ok;
      d.autorizeiEu = d.peloPresidente && Number(x.PresidentePor) === por;
    }
    return d;
  });
  return { sucesso: true, limite, aceitar: todas.filter((d) => d.situacao === "ESPERA"), presidente: todas.filter((d) => d.situacao === "PRESIDENTE"),
    pagar: todas.filter((d) => d.situacao === "ACEITA"), feitas: feitas.map((x) => daLinha(x, 0)) };
}

/** uma despesa por inteiro (o cartão da Geral, do Presidente e da congregação): a trilha com os nomes, o caixa e como ele fica; na que repete,
 *  desde quando e por quem (a primeira da série: "Repete: desde 03/11/2026, marcado por Rute Santos", o "Conferir e mandar" do desenho) */
async function ver(pool, usuario, id) {
  const r = await pool.request().input("id", sql.Int, id).query(`
    SELECT ${COLUNAS}, mc.Nome AS CriadoPorNome, mc.Sexo AS CriadoPorSexo, cc.Cargo AS CriadoPorCargo, d.DecididoEm, md.Nome AS DecididoPorNome, d.PresidenteEm, mp.Nome AS PresidentePorNome, d.PagoEm,
           mg.Nome AS PagoPorNome, d.NotaEm, d.NotaArquivo, d.ComprovanteArquivo, d.SerieMes
    ${DE} LEFT JOIN MembroReferencia mc ON mc.MembroId = d.CriadoPor LEFT JOIN MembroReferencia md ON md.MembroId = d.DecididoPor
    LEFT JOIN MembroReferencia mp ON mp.MembroId = d.PresidentePor LEFT JOIN MembroReferencia mg ON mg.MembroId = d.PagoPor
    OUTER APPLY (SELECT TOP 1 ec.Nome AS Cargo FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE d.PelaArea = 0 AND em.MembroId = d.CriadoPor AND em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = d.CongregacaoId
        AND CAST(DATEADD(HOUR, -3, d.CriadoEm) AS DATE) BETWEEN em.Inicio AND ISNULL(em.EncerradoEm, em.Fim) ORDER BY ec.Ordem) cc
    WHERE d.DespesaId = @id;
    SELECT TOP 1 f.CriadoEm, m.Nome AS CriadoPorNome FROM FinDespesas f LEFT JOIN MembroReferencia m ON m.MembroId = f.CriadoPor
    WHERE f.SerieId = (SELECT SerieId FROM FinDespesas WHERE DespesaId = @id) ORDER BY f.SerieMes, f.DespesaId;`);
  const x = r.recordsets[0][0];
  if (!x || !auth.estaNoEscopo(usuario, x.Congregacao)) return NAO_EXISTE;
  const primeira = r.recordsets[1][0];
  const caixa = (await extratos(pool, [Number(x.CongregacaoId)])).get(Number(x.CongregacaoId)).saldo;
  const d = daLinha(x, caixa);
  return { sucesso: true, despesa: { ...d, caixa, comoFica: regra.contaDoCaixa({ caixa, valor: d.valor }), serieMes: iso(x.SerieMes),
    cadastrada: { em: quando(x.CriadoEm), por: x.CriadoPorNome || null,
      // o cargo dela na congregação no dia em que cadastrou ("dirigente", "tesoureira"); sem cargo lá, ou pela área, null
      cargo: x.CriadoPorCargo ? noGenero(x.CriadoPorCargo.toLowerCase(), ehEla(x.CriadoPorSexo, x.CriadoPorNome)) : null },
    decidida: x.DecididoEm ? { em: quando(x.DecididoEm), por: x.DecididoPorNome || null } : null,
    presidente: x.PresidenteEm ? { em: quando(x.PresidenteEm), por: x.PresidentePorNome || null } : null,
    paga: x.PagoEm ? { em: quando(x.PagoEm), por: x.PagoPorNome || null, dia: iso(x.PagoDia), de: x.PagoDe } : null,
    nota: x.NotaArquivo ? { arquivo: x.NotaArquivo, em: quando(x.NotaEm) } : null,
    comprovante: x.ComprovanteArquivo ? { arquivo: x.ComprovanteArquivo } : null,
    serie: primeira ? { desde: quando(primeira.CriadoEm), por: primeira.CriadoPorNome || null } : null } };
}

/** o endereço assinado e curto da nota ou do comprovante (para quem vê a despesa) */
async function arquivo(pool, usuario, id, qual) {
  return enderecoDoAnexo(pool, id, qual, (x) => auth.estaNoEscopo(usuario, x.Congregacao));
}
/** #218: o mesmo para o Conselho Fiscal e a Tesouraria Geral, na fila do fechamento do mês: de qualquer congregação, só da despesa paga */
const arquivoDaPaga = (pool, id, qual) => enderecoDoAnexo(pool, id, qual, (x) => x.Situacao === "PAGA");
async function enderecoDoAnexo(pool, id, qual, pode) {
  const x = (await pool.request().input("id", sql.Int, id).query(`
    SELECT d.NotaNome, d.NotaTipo, d.ComprovanteNome, d.ComprovanteTipo, d.Situacao, cg.Nome AS Congregacao
    FROM FinDespesas d JOIN Congregacoes cg ON cg.CongregacaoId = d.CongregacaoId WHERE d.DespesaId = @id`)).recordset[0];
  if (!x || !pode(x)) return NAO_EXISTE;
  const [nome, tipo, rx] = qual === "nota" ? [x.NotaNome, x.NotaTipo, RX_NOTA] : [x.ComprovanteNome, x.ComprovanteTipo, RX_COMPROVANTE];
  if (!nome || !rx.test(nome)) return NAO_EXISTE;
  const url = storage.urlDocumentoComSas(nome);
  return url ? { sucesso: true, url, tipo } : NAO_EXISTE;
}

// ---------------------------------------------------------------- os atos da congregação (e da área por ela) ----------------------------------------------------------------

const INSERIR = `
  INSERT INTO FinDespesas (CongregacaoId, TipoId, Detalhe, Valor, Dia, Mes, ForaDoPrazo, QuemPaga, Repete, SerieId, SerieMes, PelaArea, CriadoPor,
                           NotaNome, NotaTipo, NotaArquivo, NotaPor, NotaEm)
  OUTPUT INSERTED.DespesaId
  VALUES (@c, @tipo, @det, @v, @dia, @mes, @fora, @quem, @rep, @s, @sm, @area, @por, @nn, @nt, @na, CASE WHEN @nn IS NULL THEN NULL ELSE @por END,
          CASE WHEN @nn IS NULL THEN NULL ELSE SYSUTCDATETIME() END)`;
/** grava uma despesa (a nova ou a da série), com a nota quando veio */
async function inserir(pedir, { congregacaoId, tipoId, detalhe, valor, dia, mes, foraDoPrazo, quemPaga, repete, serieId, serieMes, pelaArea, por, blob, nota,
  nomeArquivo }) {
  const r = await pedir().input("c", sql.Int, congregacaoId).input("tipo", sql.Int, tipoId).input("det", sql.NVarChar(120), detalhe)
    .input("v", sql.Decimal(14, 2), L.decimalDoBanco(valor)).input("dia", sql.Date, dia).input("mes", sql.Date, mes).input("fora", sql.Bit, !!foraDoPrazo)
    .input("quem", sql.NVarChar(11), quemPaga).input("rep", sql.Bit, !!repete).input("s", sql.Int, serieId || null).input("sm", sql.Date, serieMes || null)
    .input("area", sql.Bit, !!pelaArea).input("por", sql.Int, por)
    .input("nn", sql.NVarChar(60), blob || null).input("nt", sql.NVarChar(40), blob ? nota.tipo : null).input("na", sql.NVarChar(120), blob ? nomeArquivo : null)
    .query(INSERIR);
  return Number(r.recordset[0].DespesaId);
}

/** cadastrar (a congregação, ou a área em nome dela): confere antes de subir a nota e de novo dentro da transação (o tipo desligado no meio, o mês
 *  fechado no meio). nota: { buffer, tipo } já conferida pela rota; arquivo: o nome do arquivo de quem mandou */
async function cadastrar(pool, { congregacaoId, dados, por, pelaArea, nota = null, arquivo: nomeArquivo = null, guardar, apagar }) {
  const hoje = hojeBrasilia();
  const homologacao = await ambiente.ehHomologacao(pool);
  const validar = async (pedir) => regra.validarCadastro(dados, { hoje, homologacao, tipos: await tiposMap(pedir), fechados: await mesesFechados(pedir) });
  const antes = await validar(() => pool.request());
  if (!antes.ok) return { sucesso: false, mensagem: antes.mensagem };
  return comArquivo(nota, guardar, apagar, (blob) => emTransacao(pool, async (pedir, t) => {
    // a trava do fechamento antes de olhar o mês: o voto que fecha pega a mesma (a regra do livro dos centros)
    if (!(await trava.pegarTravaDoFechamento(pedir))) return { sucesso: false, conflito: true, mensagem: trava.OCUPADO };
    const v = await validar(pedir);
    if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
    const id = await inserir(pedir, { ...v, congregacaoId, repete: false, pelaArea, por, blob, nota, nomeArquivo });
    // "Repete todo mês": a série começa nela (o mês dela na série é o mês do relatório)
    if (v.repete) await pedir().input("id", sql.Int, id).query(`UPDATE FinDespesas SET Repete = 1, SerieId = DespesaId, SerieMes = Mes WHERE DespesaId = @id`);
    await auditar(t, por, id, "FIN_DESPESA_CADASTRAR", null, { congregacaoId, tipoId: v.tipoId, valor: v.valor, dia: v.dia, mes: v.mes,
      foraDoPrazo: v.foraDoPrazo, quemPaga: v.quemPaga, repete: v.repete, pelaArea: !!pelaArea, nota: blob ? nomeArquivo : null });
    const prazo = v.foraDoPrazo ? ` Passou do dia 5: entra em ${L.nomeDoMes(v.mes)}, com advertência.` : "";
    return { sucesso: true, id, mensagem: `Despesa mandada à Tesouraria Geral.${prazo}${blob ? "" : " Sem a nota, fica “falta a nota” até ela chegar."}` };
  }));
}

/** conferir e mandar a que nasceu (a próxima da série): o valor deste mês, a data e a marca; o resto vem da série */
async function conferir(pool, usuario, { serieId, dados, por, pelaArea, nota = null, arquivo: nomeArquivo = null, guardar, apagar }) {
  const hoje = hojeBrasilia();
  const homologacao = await ambiente.ehHomologacao(pool);
  const proximaDe = async (pedir) => {
    const ultima = await ultimaDaSerie(pedir, usuario, serieId);
    if (!ultima) return { r: NAO_EXISTE };
    const proxima = regra.proximaDaSerie(paraARegra(ultima), L.mesDe(hoje));
    if (!proxima) return { r: { sucesso: false, conflito: true, mensagem: MSG.SEM_PROXIMA } };
    const v = regra.validarConferir(dados, { proxima, hoje, homologacao, fechados: await mesesFechados(pedir) });
    if (!v.ok) return { r: { sucesso: false, mensagem: v.mensagem } };
    return { ultima, proxima, v };
  };
  const antes = await proximaDe(() => pool.request());
  if (antes.r) return antes.r;
  return comArquivo(nota, guardar, apagar, (blob) => emTransacao(pool, async (pedir, t) => {
    if (!(await trava.pegarTravaDoFechamento(pedir))) return { sucesso: false, conflito: true, mensagem: trava.OCUPADO };
    const { r, ultima, proxima, v } = await proximaDe(pedir);
    if (r) return r;
    const id = await inserir(pedir, { congregacaoId: Number(ultima.CongregacaoId), tipoId: proxima.tipoId, detalhe: proxima.detalhe, valor: v.valor, dia: v.dia,
      mes: v.mes, foraDoPrazo: v.foraDoPrazo, quemPaga: proxima.quemPaga, repete: v.repete, serieId, serieMes: proxima.serieMes, pelaArea, por, blob, nota,
      nomeArquivo });
    await auditar(t, por, id, "FIN_DESPESA_CONFERIR", { serieId, ultimoValor: proxima.valor }, { valor: v.valor, dia: v.dia, mes: v.mes,
      serieMes: proxima.serieMes, repete: v.repete, pelaArea: !!pelaArea, nota: blob ? nomeArquivo : null });
    const parou = v.repete ? "" : " A repetição parou nesta.";
    return { sucesso: true, id, mensagem: `Despesa de ${L.nomeDoMes(proxima.serieMes)} mandada à Tesouraria Geral.${parou}` };
  }));
}

/** "não houve este mês": a série anda (a próxima nasce no mês seguinte), nada a pagar */
async function naoHouve(pool, usuario, { serieId, por }) {
  const hoje = hojeBrasilia();
  return emTransacao(pool, async (pedir, t) => {
    const ultima = await ultimaDaSerie(pedir, usuario, serieId);
    if (!ultima) return NAO_EXISTE;
    const proxima = regra.proximaDaSerie(paraARegra(ultima), L.mesDe(hoje));
    if (!proxima) return { sucesso: false, conflito: true, mensagem: MSG.SEM_PROXIMA };
    const r = await pedir().input("c", sql.Int, Number(ultima.CongregacaoId)).input("tipo", sql.Int, proxima.tipoId).input("det", sql.NVarChar(120), proxima.detalhe)
      .input("v", sql.Decimal(14, 2), L.decimalDoBanco(proxima.valor)).input("dia", sql.Date, proxima.dia).input("sm", sql.Date, proxima.serieMes)
      .input("quem", sql.NVarChar(11), proxima.quemPaga).input("s", sql.Int, serieId).input("por", sql.Int, por).query(`
        INSERT INTO FinDespesas (CongregacaoId, TipoId, Detalhe, Valor, Dia, Mes, QuemPaga, Repete, SerieId, SerieMes, Situacao, CriadoPor)
        OUTPUT INSERTED.DespesaId VALUES (@c, @tipo, @det, @v, @dia, @sm, @quem, 1, @s, @sm, N'NAO_HOUVE', @por)`);
    const id = Number(r.recordset[0].DespesaId);
    await auditar(t, por, id, "FIN_DESPESA_NAO_HOUVE", null, { serieId, serieMes: proxima.serieMes });
    return { sucesso: true, id, mensagem: `Anotado: não houve em ${L.nomeDoMes(proxima.serieMes)}. A série continua no mês seguinte.` };
  });
}

/** guarda a nota na despesa (já travada e sem nota), na transação */
async function gravarNota(pedir, t, { id, blob, nota, nomeArquivo, por }) {
  await pedir().input("id", sql.Int, id).input("nn", sql.NVarChar(60), blob).input("nt", sql.NVarChar(40), nota.tipo).input("na", sql.NVarChar(120), nomeArquivo)
    .input("por", sql.Int, por).query(`
      UPDATE FinDespesas SET NotaNome = @nn, NotaTipo = @nt, NotaArquivo = @na, NotaPor = @por, NotaEm = SYSUTCDATETIME() WHERE DespesaId = @id AND NotaNome IS NULL`);
  await auditar(t, por, id, "FIN_DESPESA_NOTA", null, { arquivo: nomeArquivo });
}

/** anexar a nota que chegou depois: confere antes de subir (o que não existe, fora do escopo ou encerrado não sobe nada) e de novo na transação */
async function anexarNota(pool, usuario, { id, nota, arquivo: nomeArquivo, por, guardar, apagar }) {
  const recusa = (x) => {
    if (!x) return NAO_EXISTE;
    const p = regra.podeNaSituacao("anexarNota", x.Situacao);
    if (!p.ok) return { sucesso: false, conflito: true, mensagem: p.mensagem };
    return x.NotaNome ? { sucesso: false, conflito: true, mensagem: MSG.NOTA_JA } : null;
  };
  const antes = recusa(await despesaTravada(() => pool.request(), usuario, id));
  if (antes) return antes;
  return comArquivo(nota, guardar, apagar, (blob) => emTransacao(pool, async (pedir, t) => {
    const r = recusa(await despesaTravada(pedir, usuario, id));
    if (r) return r;
    await gravarNota(pedir, t, { id, blob, nota, nomeArquivo, por });
    return { sucesso: true, mensagem: "Nota guardada: a despesa saiu de “falta a nota”." };
  }));
}

/** tirar a repetição (pelo id de qualquer despesa da série): a última da série deixa de repetir (a do mês que vem não nasce mais) */
async function tirarRepeticao(pool, usuario, { id, por }) {
  return emTransacao(pool, async (pedir, t) => {
    const x = await despesaTravada(pedir, usuario, id);
    if (!x) return NAO_EXISTE;
    if (x.SerieId == null) return { sucesso: false, conflito: true, mensagem: MSG.NAO_REPETE };
    const ultima = await ultimaDaSerie(pedir, usuario, Number(x.SerieId));
    if (!ultima) return NAO_EXISTE;
    if (!ultima.Repete) return { sucesso: false, conflito: true, mensagem: MSG.JA_TIRADA };
    await pedir().input("u", sql.Int, Number(ultima.DespesaId)).query(`UPDATE FinDespesas SET Repete = 0 WHERE DespesaId = @u AND Repete = 1`);
    await auditar(t, por, Number(ultima.DespesaId), "FIN_DESPESA_TIRAR_REPETICAO", { repete: true }, { repete: false, serieId: Number(x.SerieId) });
    return { sucesso: true, mensagem: `A repetição de ${x.Tipo} parou: a do mês que vem não nasce mais.` };
  });
}

// ---------------------------------------------------------------- os atos da Tesouraria Geral e do Presidente ----------------------------------------------------------------

/** o ato que só muda a situação (aceitar, não aceitar, autorizar, não autorizar), com a situação lida e travada */
function decidir(pool, { id, ato, mudar }) {
  return emTransacao(pool, async (pedir, t) => {
    const x = await despesaTravada(pedir, null, id);
    if (!x) return NAO_EXISTE;
    const p = regra.podeNaSituacao(ato, x.Situacao);
    if (!p.ok) return { sucesso: false, conflito: true, mensagem: p.mensagem };
    return mudar({ pedir, t, x });
  });
}

/** aceitar: a Geral marca comum ou fixa; acima do valor do Presidente (ou sem o valor definido), vai a ele */
async function aceitar(pool, { id, dados, por }) {
  const v = regra.validarAceite(dados);
  if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
  return decidir(pool, { id, ato: "aceitar", mudar: async ({ pedir, t, x }) => {
    const limite = await limiteAtual(pedir);
    const situacao = regra.situacaoDoAceite(c(x.Valor), limite);
    await pedir().input("id", sql.Int, id).input("s", sql.NVarChar(14), situacao).input("j", sql.NVarChar(5), v.jeito).input("por", sql.Int, por)
      .input("pp", sql.Bit, situacao === "PRESIDENTE").query(`
        UPDATE FinDespesas SET Situacao = @s, Jeito = @j, DecididoPor = @por, DecididoEm = SYSUTCDATETIME(), PeloPresidente = @pp
        WHERE DespesaId = @id AND Situacao = N'ESPERA'`);
    await auditar(t, por, id, "FIN_DESPESA_ACEITAR", { situacao: "ESPERA" }, { situacao, jeito: v.jeito, limite });
    const jeito = v.jeito === "COMUM" ? "comum (sai do caixa da congregação)" : "fixa (sai antes de dividir os 60% e os 40%)";
    const pres = situacao !== "PRESIDENTE" ? "" : limite === null ? " O valor do Presidente ainda não foi definido: vai a ele." : ` Acima de ${reais(limite)}: vai ao Presidente.`;
    return { sucesso: true, situacao, mensagem: `Aceita como ${jeito}.${pres}` };
  } });
}

/** não aceitar: com o motivo, que a congregação vê */
async function naoAceitar(pool, { id, dados, por }) {
  const motivo = regra.lerMotivo(dados && dados.motivo);
  if (!motivo) return { sucesso: false, mensagem: regra.MSG.MOTIVO };
  return decidir(pool, { id, ato: "naoAceitar", mudar: async ({ pedir, t }) => {
    await pedir().input("id", sql.Int, id).input("m", sql.NVarChar(300), motivo).input("por", sql.Int, por).query(`
      UPDATE FinDespesas SET Situacao = N'NAO_ACEITA', DecididoPor = @por, DecididoEm = SYSUTCDATETIME(), Motivo = @m WHERE DespesaId = @id AND Situacao = N'ESPERA'`);
    await auditar(t, por, id, "FIN_DESPESA_NAO_ACEITAR", { situacao: "ESPERA" }, { situacao: "NAO_ACEITA", motivo });
    return { sucesso: true, situacao: "NAO_ACEITA", mensagem: "Não aceita. A congregação vê o motivo." };
  } });
}

/** o Presidente autoriza (a rota pediu a confirmação reforçada): a Geral paga */
function autorizar(pool, { id, por }) {
  return decidir(pool, { id, ato: "autorizar", mudar: async ({ pedir, t }) => {
    await pedir().input("id", sql.Int, id).input("por", sql.Int, por).query(`
      UPDATE FinDespesas SET Situacao = N'ACEITA', PresidentePor = @por, PresidenteEm = SYSUTCDATETIME() WHERE DespesaId = @id AND Situacao = N'PRESIDENTE'`);
    await auditar(t, por, id, "FIN_DESPESA_AUTORIZAR", { situacao: "PRESIDENTE" }, { situacao: "ACEITA" });
    return { sucesso: true, situacao: "ACEITA", mensagem: "Autorizada. A Tesouraria Geral paga." };
  } });
}

/** o Presidente não autoriza: com o motivo, que a Geral e a congregação veem */
async function naoAutorizar(pool, { id, dados, por }) {
  const motivo = regra.lerMotivo(dados && dados.motivo);
  if (!motivo) return { sucesso: false, mensagem: regra.MSG.MOTIVO };
  return decidir(pool, { id, ato: "naoAutorizar", mudar: async ({ pedir, t }) => {
    await pedir().input("id", sql.Int, id).input("m", sql.NVarChar(300), motivo).input("por", sql.Int, por).query(`
      UPDATE FinDespesas SET Situacao = N'NAO_AUTORIZADA', PresidentePor = @por, PresidenteEm = SYSUTCDATETIME(), MotivoPresidente = @m
      WHERE DespesaId = @id AND Situacao = N'PRESIDENTE'`);
    await auditar(t, por, id, "FIN_DESPESA_NAO_AUTORIZAR", { situacao: "PRESIDENTE" }, { situacao: "NAO_AUTORIZADA", motivo });
    return { sucesso: true, situacao: "NAO_AUTORIZADA", mensagem: "Não autorizada. A Tesouraria Geral e a congregação veem o motivo." };
  } });
}

/** pagar (o boleto) ou repor (a congregação já pagou): a comum só com o caixa com saldo, e paga a conta inteira (o caixa pode ficar negativo, a
 *  recompor); a fixa não passa por ele: sai do repasse, antes de dividir (#217). Quem autorizou a despesa não anota o pagamento dela (22/12/2026):
 *  conferido antes e na transação. O dia não cai num mês fechado pelo Conselho Fiscal. comprovante: opcional, já conferido pela rota. nota (#354): a que
 *  faltava, anexada pela Geral; a comum sem nota nenhuma não se paga, e a nota que a congregação já anexou não é trocada */
async function pagar(pool, { id, dados, por, comprovante = null, arquivo: nomeArquivo = null, nota = null, notaArquivo = null, guardar, guardarNota, apagar }) {
  const hoje = hojeBrasilia();
  const v = regra.validarPagamento(dados, { hoje, homologacao: await ambiente.ehHomologacao(pool) });
  if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
  const recusa = (x) => {
    if (!x) return NAO_EXISTE;
    const p = regra.podePagar({ situacao: x.Situacao, autorizadaPor: x.PresidentePor == null ? null : Number(x.PresidentePor), por });
    if (!p.ok) return { sucesso: false, conflito: true, mensagem: p.mensagem };
    if (nota && x.NotaNome) return { sucesso: false, conflito: true, mensagem: MSG.NOTA_AGORA };
    const n = regra.notaPermite({ jeito: x.Jeito, quemPaga: x.QuemPaga, temNota: !!(nota || x.NotaNome) });
    return n.ok ? null : { sucesso: false, mensagem: n.mensagem };
  };
  const antes = recusa(await despesaTravada(() => pool.request(), null, id));
  if (antes) return antes;
  return comArquivo(nota, guardarNota, apagar, (blobNota) => comArquivo(comprovante, guardar, apagar, (blob) => emTransacao(pool, async (pedir, t) => {
    if (!(await trava.pegarTravaDoFechamento(pedir))) return { sucesso: false, conflito: true, mensagem: trava.OCUPADO };
    const x = await despesaTravada(pedir, null, id);
    const r = recusa(x);
    if (r) return r;
    if (await trava.mesFechadoNoDia(pedir, v.dia)) return { sucesso: false, conflito: true, mensagem: MSG.MES_FECHADO };
    const cong = Number(x.CongregacaoId), valor = c(x.Valor);
    // um pagamento por vez em cada congregação: o caixa lido aqui é o que este pagamento muda
    if (!(await obterTrava(pedir, `fin-despesa-caixa-${cong}`))) return { sucesso: false, conflito: true, mensagem: MSG.CAIXA_OCUPADO };
    let conta = null, mes = iso(x.Mes);
    // a fixa não sai mais do repasse de um mês que a congregação já fechou (o último repasse aceito, com a trava do caixa: o aceite pega a mesma): ela
    // passa para o mês seguinte, de onde vai sair. Só o mês em que ela aparece muda: o repasse que a cobre é o mesmo (finRepassesDb.fixasPendentes)
    if (x.Jeito === "FIXA") {
      const fechados = new Set((await pedir().input("c", sql.Int, cong).input("m", sql.Date, mes)
        .query(`SELECT Mes FROM FinRepasses WHERE CongregacaoId = @c AND Mes >= @m AND Ultimo = 1 AND Situacao = N'ACEITO'`)).recordset.map((l) => iso(l.Mes)));
      while (fechados.has(mes)) mes = L.mesSeguinte(mes);
    }
    if (x.Jeito === "COMUM") {
      const caixa = (await extratos({ request: pedir }, [cong])).get(cong).saldo;
      const pode = regra.caixaPermite({ jeito: "COMUM", caixa });
      if (!pode.ok) return { sucesso: false, conflito: true, mensagem: pode.mensagem };
      conta = { caixa, ...regra.contaDoCaixa({ caixa, valor }) };
    }
    // em espécie, sai do caixa único da Geral (a resposta de 18/12/2026): a mesma trava do "virar Pix" (shared/finCaixaDb.js), e só com a espécie de agora
    if (v.de === "ESPECIE") {
      if (!(await obterTrava(pedir, "fin-caixa"))) return { sucesso: false, conflito: true, mensagem: MSG.ESPECIE_OCUPADA };
      const pode = regra.especiePermite({ especie: await caixaDb.especieNoCaixa(pedir), valor });
      if (!pode.ok) return { sucesso: false, mensagem: pode.mensagem };
    }
    if (blobNota) await gravarNota(pedir, t, { id, blob: blobNota, nota, nomeArquivo: notaArquivo, por });
    await pedir().input("id", sql.Int, id).input("por", sql.Int, por).input("dia", sql.Date, v.dia).input("de", sql.NVarChar(12), v.de).input("mes", sql.Date, mes)
      .input("cn", sql.NVarChar(60), blob).input("ct", sql.NVarChar(40), blob ? comprovante.tipo : null).input("ca", sql.NVarChar(120), blob ? nomeArquivo : null)
      .query(`
        UPDATE FinDespesas SET Situacao = N'PAGA', PagoPor = @por, PagoEm = SYSUTCDATETIME(), PagoDia = @dia, PagoDe = @de, Mes = @mes,
               ComprovanteNome = @cn, ComprovanteTipo = @ct, ComprovanteArquivo = @ca
        WHERE DespesaId = @id AND Situacao = N'ACEITA'`);
    const repor = x.QuemPaga === "CONGREGACAO";
    await auditar(t, por, id, repor ? "FIN_DESPESA_REPOR" : "FIN_DESPESA_PAGAR", { situacao: "ACEITA", caixa: conta ? conta.caixa : null },
      { situacao: "PAGA", valor, dia: v.dia, de: v.de, jeito: x.Jeito, ...(mes !== iso(x.Mes) ? { mesAntes: iso(x.Mes), mes } : {}), caixaDepois: conta ? conta.depois : null, comprovante: blob ? nomeArquivo : null });
    const especie = v.de === "ESPECIE" ? ", em espécie, do caixa da Geral" : "";
    const feito = repor ? `Reposição anotada: ${reais(valor)} a ${x.Congregacao}${especie}.` : `Pagamento anotado: ${reais(valor)}${especie}.`;
    const passou = mes !== iso(x.Mes) ? ` O relatório de ${L.nomeDoMes(iso(x.Mes))} já fechou: ela entra no de ${L.nomeDoMes(mes)}.` : "";
    const caixaMsg = !conta ? `${passou} A fixa sai do próximo repasse da congregação, antes de dividir.`
      : ` O caixa de ${x.Congregacao} ficou em ${reais(conta.depois)}${conta.aRecompor ? ", a recompor com o que entrar" : ""}.`;
    return { sucesso: true, situacao: "PAGA", caixa: conta ? conta.depois : null, aRecompor: conta ? conta.aRecompor : 0, mensagem: `${feito}${caixaMsg}` };
  })));
}

// ---------------------------------------------------------------- os tipos (a Geral mantém) e o valor do Presidente (só ele muda) ----------------------------------------------------------------

/** a lista de tipos: para a congregação, só os ligados (para escolher); para a Geral, todos, com quantas despesas usaram cada um no ano. A ordem é a
 *  do desenho r38 (a da semente da 219: Luz, Água, Aluguel...; o tipo novo entra no fim), com "Outras" sempre por último */
async function tipos(pool, { todos = false } = {}) {
  const ano = `${hojeBrasilia().slice(0, 4)}-01-01`;
  const r = await pool.request().input("ano", sql.Date, ano).query(`
    SELECT t.TipoId, t.Nome, t.Exemplo, t.Ativo, t.DesligadoEm, t.DesligadoMotivo,
           (SELECT COUNT(*) FROM FinDespesas d WHERE d.TipoId = t.TipoId AND d.Mes >= @ano AND d.Situacao <> N'NAO_HOUVE') AS NoAno
    FROM FinDespesaTipos t ORDER BY CASE WHEN t.Nome = N'Outras' THEN 1 ELSE 0 END, t.TipoId`);
  const lista = r.recordset.filter((x) => todos || x.Ativo).map((x) => (todos
    ? { id: Number(x.TipoId), nome: x.Nome, exemplo: x.Exemplo || null, ativo: !!x.Ativo, noAno: Number(x.NoAno) || 0,
      desligado: x.Ativo ? null : { em: quando(x.DesligadoEm), motivo: x.DesligadoMotivo } }
    : { id: Number(x.TipoId), nome: x.Nome, exemplo: x.Exemplo || null }));
  return { sucesso: true, tipos: lista };
}

/** o tipo novo da lista (o nome não repete: o banco também recusa) */
async function tipoNovo(pool, { dados, por }) {
  return emTransacao(pool, async (pedir, t) => {
    const nomes = (await pedir().query(`SELECT Nome FROM FinDespesaTipos WITH (UPDLOCK, HOLDLOCK)`)).recordset.map((x) => x.Nome);
    const v = regra.validarTipoNovo(dados, { nomes });
    if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
    const r = await pedir().input("n", sql.NVarChar(40), v.nome).input("e", sql.NVarChar(80), v.exemplo).input("por", sql.Int, por).query(`
      INSERT INTO FinDespesaTipos (Nome, Exemplo, CriadoPor) OUTPUT INSERTED.TipoId VALUES (@n, @e, @por)`);
    const id = Number(r.recordset[0].TipoId);
    await auditar(t, por, id, "FIN_DESPESA_TIPO_NOVO", null, { nome: v.nome, exemplo: v.exemplo }, "FinDespesaTipos");
    return { sucesso: true, id, mensagem: `“${v.nome}” entrou na lista das congregações.` };
  });
}

/** desligar um tipo (com o motivo): some da lista das congregações; as despesas que já o usaram ficam com ele */
async function tipoDesligar(pool, { id, dados, por }) {
  const motivo = regra.lerMotivo(dados && dados.motivo);
  if (!motivo) return { sucesso: false, mensagem: regra.MSG.MOTIVO };
  return ligarOuDesligar(pool, { id, por, ligar: false, motivo });
}
/** ligar de novo um tipo desligado */
function tipoLigar(pool, { id, por }) {
  return ligarOuDesligar(pool, { id, por, ligar: true });
}
function ligarOuDesligar(pool, { id, por, ligar, motivo = null }) {
  return emTransacao(pool, async (pedir, t) => {
    const x = (await pedir().input("id", sql.Int, id).query(`SELECT Nome, Ativo FROM FinDespesaTipos WITH (UPDLOCK, HOLDLOCK) WHERE TipoId = @id`)).recordset[0];
    if (!x) return NAO_EXISTE;
    if (!!x.Ativo === ligar) return { sucesso: false, conflito: true, mensagem: ligar ? MSG.TIPO_JA_LIGADO : MSG.TIPO_JA_DESLIGADO };
    await pedir().input("id", sql.Int, id).input("por", sql.Int, por).input("m", sql.NVarChar(300), motivo).input("a", sql.Bit, ligar).query(ligar
      ? `UPDATE FinDespesaTipos SET Ativo = 1, DesligadoPor = NULL, DesligadoEm = NULL, DesligadoMotivo = NULL WHERE TipoId = @id AND Ativo = 0`
      : `UPDATE FinDespesaTipos SET Ativo = 0, DesligadoPor = @por, DesligadoEm = SYSUTCDATETIME(), DesligadoMotivo = @m WHERE TipoId = @id AND Ativo = 1`);
    await auditar(t, por, id, ligar ? "FIN_DESPESA_TIPO_LIGAR" : "FIN_DESPESA_TIPO_DESLIGAR", { ativo: !ligar }, { ativo: ligar, motivo }, "FinDespesaTipos");
    return { sucesso: true, mensagem: ligar ? `“${x.Nome}” voltou à lista das congregações.` : `“${x.Nome}” saiu da lista das congregações. As despesas que já o usaram ficam com ele.` };
  });
}

/** o valor que leva a despesa ao Presidente e as mudanças (com quem e quando; a de partida, sem quem: a decisão dele de 18/12/2026) */
async function limite(pool) {
  const r = await pool.request().query(`
    SELECT TOP 20 l.Valor, l.MudadoEm, l.MudadoPor, m.Nome AS Quem FROM FinDespesasLimites l LEFT JOIN MembroReferencia m ON m.MembroId = l.MudadoPor
    ORDER BY l.LimiteId DESC`);
  const mudancas = r.recordset.map((x) => ({ valor: c(x.Valor), em: quando(x.MudadoEm), por: x.Quem || null, inicial: x.MudadoPor == null }));
  return { sucesso: true, valor: mudancas.length ? mudancas[0].valor : null, mudancas };
}

/** o Presidente muda o valor (a rota pediu a confirmação reforçada) */
async function mudarLimite(pool, { dados, por }) {
  const v = regra.validarLimite(dados);
  if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
  return emTransacao(pool, async (pedir, t) => {
    const antes = await limiteAtual(pedir);
    const r = await pedir().input("v", sql.Decimal(14, 2), L.decimalDoBanco(v.valor)).input("por", sql.Int, por).query(`
      INSERT INTO FinDespesasLimites (Valor, MudadoPor) OUTPUT INSERTED.LimiteId VALUES (@v, @por)`);
    await auditar(t, por, Number(r.recordset[0].LimiteId), "FIN_DESPESA_LIMITE", { valor: antes }, { valor: v.valor }, "FinDespesasLimites");
    return { sucesso: true, valor: v.valor, mensagem: `Guardado: vai ao Presidente toda despesa acima de ${reais(v.valor)}.` };
  });
}

module.exports = { TETO_LISTA, RX_NOTA, RX_COMPROVANTE, MSG, painel, area, fila, ver, arquivo, arquivoDaPaga, cadastrar, conferir, naoHouve, anexarNota, tirarRepeticao, aceitar,
  naoAceitar, autorizar, naoAutorizar, pagar, tipos, tipoNovo, tipoDesligar, tipoLigar, limite, mudarLimite };
