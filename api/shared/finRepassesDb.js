// shared/finRepassesDb.js (FASE 10, Financeiro, parte 5, 02/12/2026) — as CONSULTAS do REPASSE e do recibo do repasse (migração 207). A regra pura
// está em shared/finRepasses.js; a rota é FinRepasses (financeiro/repasses). Tela aprovada: rodada 27, "r27-repasse", opção 1 (versão única).
//
// - MANDAR (a congregação, ou a Geral por ela): soma as folhas lançadas do mês do repasse que ainda não foram em repasse (travadas, para a conta
//   do repasse ser exatamente a das folhas que ele leva), guarda o período (o sistema continua de onde parou), quanto vai em espécie e se é o
//   último do mês. O último manda o relatório junto (FinRelatoriosMes: dali em diante o mês não recebe lançamento). Um só esperando por
//   congregação; sem ligar cada dízimo por Pix, não se manda (a trava do r22).
// - ACEITAR (só a Tesouraria Geral): a espécie contada na hora, o recibo do ano (sequência única, com a trava de aplicação) e o código do QR.
//   O último do mês fecha o relatório: sai do saldo da congregação na Geral só a parte da Geral (60% do líquido).
// - A DESPESA FIXA paga sai do repasse no aceite, antes de dividir (#217, migração 235): FinRepasses.Fixas guarda quanto, e FinDespesasCobertas, de
//   qual despesa. O repasse já aceito não se refaz.
// - O SALDO da congregação na Geral é o do extrato dela (shared/finSaldosDb.js, r26: o saldo de abertura que vale, o Pix lançado, a espécie
//   entregue, menos a parte da Geral de cada relatório fechado): um número só nas duas telas (o I4 do portão de 03/12/2026).
//   "Com ela": a espécie lançada e ainda não entregue.
// - Fora do escopo e o que não existe têm a mesma resposta.
const { sql } = require("./db");
const auth = require("./auth");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const { hojeBrasilia } = require("./dataBrasilia");
const ambiente = require("./ambiente");
const { obterTrava } = require("./financeiroSeguro");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const L = require("./finLancamentos");
const regra = require("./finRepasses");
const { parteDoRepasse } = require("./finRateio");
const { saldoDaCongregacao } = require("./finSaldosDb");
const { primeiroMesAberto, marcadasSemNome } = require("./finLancamentosDb");
const { ordemPorNumero } = require("./ordemCongregacoes");

const MUDOU = (mensagem) => ({ sucesso: false, conflito: true, mensagem });
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const c = (v) => L.centavosDoBanco(v) || 0;
const dec = (x) => L.decimalDoBanco(x);
const ehVerdade = (v) => v === true || Number(v) === 1;
const paraLigarTexto = (n) => (n === 1 ? "Há 1 dízimo por Pix para ligar" : `Há ${n} dízimos por Pix para ligar`);

// ---- o que se lê de uma congregação ----

// A espécie com a congregação (lançada e ainda não entregue), lida dentro da transação de mandar e de aceitar (a tela lê o saldo do extrato)
async function especieComEla(pedirSql, congregacaoId) {
  const x = (await pedirSql().input("c", sql.Int, congregacaoId).query(`
    SELECT (SELECT SUM(l.Valor + ISNULL(l.Voluntaria, 0)) FROM FinLancamentos l WHERE l.CongregacaoId = @c AND l.Forma = 'ESPECIE') AS Especie,
           (SELECT SUM(r.Entregue) FROM FinRepasses r WHERE r.CongregacaoId = @c AND r.Situacao = 'ACEITO') AS Entregue`)).recordset[0];
  return c(x.Especie) - c(x.Entregue);
}

// O mês do repasse: o mais antigo ainda sem o relatório (todo mês tem de vir; o mesmo do lançamento, finLancamentosDb); senão o de agora
async function mesDoRepasse(pedirSql, congregacaoId, hoje) {
  return regra.mesDoRepasse({ hoje, primeiroAberto: await primeiroMesAberto(pedirSql, congregacaoId, hoje) });
}

// As folhas lançadas do mês que ainda não foram em repasse (`travar`: dentro da transação de mandar, com a linha travada)
async function pendentes(pedirSql, congregacaoId, mes, { travar = false } = {}) {
  const r = await pedirSql().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes).query(`
    SELECT l.LancamentoId, l.Folha, l.Tipo, l.Forma, l.Valor, l.Voluntaria
    FROM FinLancamentos l ${travar ? "WITH (UPDLOCK, ROWLOCK)" : ""}
    WHERE l.CongregacaoId = @c AND l.MesSoma = @m AND l.Valor IS NOT NULL AND l.RepasseId IS NULL`);
  return r.recordset;
}

// a soma das folhas: os dízimos, a oferta de culto, a voluntária (sozinha ou junto do dízimo); em Pix e em espécie; as folhas
function somar(folhas) {
  const t = { dizimos: 0, ofertaCulto: 0, ofertaVoluntaria: 0, pix: 0, nPix: 0, especie: 0, nFolhas: folhas.length, primeiraFolha: null, ultimaFolha: null };
  for (const l of folhas) {
    const v = c(l.Valor), vol = c(l.Voluntaria), f = Number(l.Folha);
    if (l.Tipo === "DIZIMO") t.dizimos += v; else if (l.Tipo === "OFERTA_CULTO") t.ofertaCulto += v; else t.ofertaVoluntaria += v;
    t.ofertaVoluntaria += vol;
    if (l.Forma === "PIX") { t.pix += v + vol; t.nPix += 1; } else t.especie += v + vol;
    if (t.primeiraFolha === null || f < t.primeiraFolha) t.primeiraFolha = f;
    if (t.ultimaFolha === null || f > t.ultimaFolha) t.ultimaFolha = f;
  }
  t.lancado = t.dizimos + t.ofertaCulto + t.ofertaVoluntaria;
  return t;
}

// a linha de FinRepasses como a tela recebe
const repasseDaLinha = (r) => ({
  id: Number(r.RepasseId), numero: Number(r.Numero), mes: iso(r.Mes), de: iso(r.De), ate: iso(r.Ate), periodo: regra.periodoTexto(iso(r.De), iso(r.Ate)),
  dizimos: c(r.Dizimos), ofertaCulto: c(r.OfertaCulto), ofertaVoluntaria: c(r.OfertaVoluntaria), lancado: c(r.Dizimos) + c(r.OfertaCulto) + c(r.OfertaVoluntaria),
  pix: c(r.Pix), nPix: Number(r.NPix), especie: c(r.Especie), nFolhas: Number(r.NFolhas),
  primeiraFolha: r.PrimeiraFolha === null ? null : Number(r.PrimeiraFolha), ultimaFolha: r.UltimaFolha === null ? null : Number(r.UltimaFolha),
  vaiLevar: c(r.VaiLevar), ultimo: ehVerdade(r.Ultimo), situacao: r.Situacao, mandadoPor: r.MandadoPorNome || null,
  mandadoEm: r.MandadoEm ? new Date(r.MandadoEm).toISOString() : null, pelaGeral: ehVerdade(r.MandadoPelaGeral),
  entregue: r.Entregue === null || r.Entregue === undefined ? null : c(r.Entregue),
  recebido: r.Situacao === "ACEITO" ? c(r.Pix) + c(r.Entregue) : null, fixas: c(r.Fixas),
  recibo: r.ReciboNumero ? regra.numeroDoRecibo(Number(r.ReciboAno), Number(r.ReciboNumero)) : null,
  aceitoPor: r.AceitoPorNome || null, aceitoEm: r.AceitoEm ? new Date(r.AceitoEm).toISOString() : null,
  fechamento: r.ParteGeral === null || r.ParteGeral === undefined ? null
    : { arrecadado: c(r.Arrecadado), despesas: c(r.Despesas), liquido: c(r.Liquido), parteGeral: c(r.ParteGeral), provisorio: ehVerdade(r.FechamentoProvisorio) }
});
const COLUNAS = `r.*, mp.Nome AS MandadoPorNome, ap.Nome AS AceitoPorNome`;
const JUNTAS = `LEFT JOIN MembroReferencia mp ON mp.MembroId = r.MandadoPor LEFT JOIN MembroReferencia ap ON ap.MembroId = r.AceitoPor`;

async function repassesDoMes(pedirSql, congregacaoId, mes) {
  const r = await pedirSql().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes)
    .query(`SELECT ${COLUNAS} FROM FinRepasses r ${JUNTAS} WHERE r.CongregacaoId = @c AND r.Mes = @m ORDER BY r.Numero`);
  return r.recordset.map(repasseDaLinha);
}

// os Pix de um repasse (os 4 primeiros, para conferir; o resto em número)
async function pixDoRepasse(pool, repasseId) {
  const r = await pool.request().input("r", sql.Int, repasseId).query(`
    SELECT TOP 4 l.Folha, l.Dia, l.Valor, l.Voluntaria, ISNULL(m.Nome, l.NomeDigitado) AS Quem
    FROM FinLancamentos l LEFT JOIN MembroReferencia m ON m.MembroId = l.MembroId
    WHERE l.RepasseId = @r AND l.Forma = 'PIX' ORDER BY l.Dia, l.Folha`);
  return r.recordset.map((l) => ({ folha: Number(l.Folha), dia: iso(l.Dia), quem: l.Quem || "sem nome", valor: c(l.Valor) + c(l.Voluntaria) }));
}

// o próximo número de recibo do ano
async function proximoRecibo(pedirSql, ano) {
  return Number((await pedirSql().input("a", sql.Int, ano)
    .query(`SELECT ISNULL(MAX(ReciboNumero), 0) + 1 AS n FROM FinRepasses WHERE ReciboAno = @a`)).recordset[0].n);
}
// quantos repasses a congregação fez num mês (o "repassa a cada 10 dias" vem do mês anterior: para conferir)
async function quantosNoMes(pedirSql, congregacaoId, mes) {
  return Number((await pedirSql().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes)
    .query(`SELECT COUNT(*) AS n FROM FinRepasses WHERE CongregacaoId = @c AND Mes = @m`)).recordset[0].n);
}

// As fixas pagas e ainda não cobertas da congregação que cabem no mês do repasse (a do mês seguinte espera o repasse dele), na ordem do pagamento:
// [{ id, falta }] (#217). No aceite, dentro da trava do caixa da congregação: dois aceites nunca tiram a mesma fixa duas vezes
async function fixasPendentes(pedirSql, congregacaoId, mes) {
  return (await pedirSql().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes).query(`
    SELECT x.DespesaId, x.Falta FROM (
      SELECT d.DespesaId, d.PagoDia, d.Valor - ISNULL((SELECT SUM(k.Valor) FROM FinDespesasCobertas k WHERE k.DespesaId = d.DespesaId), 0) AS Falta
      FROM FinDespesas d WHERE d.CongregacaoId = @c AND d.Situacao = N'PAGA' AND d.Jeito = N'FIXA' AND d.Mes <= @m) x
    WHERE x.Falta > 0 ORDER BY x.PagoDia, x.DespesaId`)).recordset.map((x) => ({ id: Number(x.DespesaId), falta: c(x.Falta) }));
}

async function paraLigar(pedirSql, congregacaoId) {
  return Number((await pedirSql().input("c", sql.Int, congregacaoId)
    .query(`SELECT COUNT(*) AS n FROM FinDizimosDigitais WHERE CongregacaoId = @c AND Situacao = 'INFORMADO'`)).recordset[0].n);
}

// A tela de uma congregação (já conferida no escopo pela rota): os repasses do mês, o que espera a Geral (com o que se confere em cada passo) ou o
// próximo a mandar (o que foi lançado e ainda não foi), o saldo na Geral e a espécie com ela.
async function painel(pool, { congregacaoId, podeMandar, podeReceber }) {
  const cg = (await pool.request().input("c", sql.Int, congregacaoId).query(`
    SELECT c.CongregacaoId, c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @c`)).recordset[0];
  if (!cg) return { naoExiste: true };
  const hoje = hojeBrasilia(), pedir = () => pool.request();
  const esperando = (await pool.request().input("c", sql.Int, congregacaoId)
    .query(`SELECT ${COLUNAS} FROM FinRepasses r ${JUNTAS} WHERE r.CongregacaoId = @c AND r.Situacao = 'MANDADO'`)).recordset.map(repasseDaLinha)[0] || null;
  const mes = esperando ? esperando.mes : await mesDoRepasse(pedir, congregacaoId, hoje);
  const [repasses, s, pl, nAnterior] = await Promise.all([repassesDoMes(pedir, congregacaoId, mes), saldoDaCongregacao(pool, congregacaoId), paraLigar(pedir, congregacaoId),
    quantosNoMes(pedir, congregacaoId, L.mesAnterior(mes))]);
  const pendentesFixas = await fixasPendentes(pedir, congregacaoId, mes);
  // o que já saiu antes de dividir nos repasses aceitos do mês, com o que sairia do que ainda não foi aceito (#217)
  const jaSaiu = repasses.reduce((t, r) => t + r.fixas, 0);
  const fechado = repasses.some((r) => r.ultimo && r.situacao === "ACEITO");
  const resposta = {
    sucesso: true, congregacao: { id: Number(cg.CongregacaoId), nome: cg.Nome, area: cg.Area || null }, hoje, mes,
    podeMandar, podeReceber, paraLigar: pl, naGeral: s.naGeral, comEla: s.comEla, comoRepassa: regra.comoRepassa(nAnterior), repasses, fechado,
    esperando: null, proximo: null
  };
  if (esperando) {
    const doMes = repasses.reduce((t, r) => t + r.lancado, 0);
    const fixas = regra.cobrirFixas({ trouxe: esperando.lancado, pendentes: pendentesFixas }).total;
    const f = esperando.ultimo ? regra.fechamentoDoMes(doMes, jaSaiu + fixas) : null;
    // o número que o recibo vai ter (a Geral vê no 4º passo; se outro recibo sair antes, o aceito leva o seguinte)
    const previsto = podeReceber ? regra.numeroDoRecibo(Number(hoje.slice(0, 4)), await proximoRecibo(pedir, Number(hoje.slice(0, 4)))) : null;
    // os Pix com o nome e o valor só para quem recebe (a Geral confere no extrato); a congregação e a área não precisam (LGPD; o portão de 03/12, M4)
    // a parte da Geral deste repasse, que sai do saldo da congregação no aceite (a decisão de 11/12/2026; a mesma conta do rateio e do extrato)
    const antes = repasses.filter((r) => r.numero < esperando.numero).reduce((t, r) => t + r.lancado - r.fixas, 0);
    const parteGeral = parteDoRepasse({ antes, trouxe: esperando.lancado - fixas });
    resposta.esperando = { ...esperando, fixas, pixes: podeReceber ? await pixDoRepasse(pool, esperando.id) : [], fechamento: f, parteGeral, reciboPrevisto: previsto };
    return resposta;
  }
  const mandado = !!(await pool.request().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes)
    .query(`SELECT 1 AS x FROM FinRelatoriosMes WHERE CongregacaoId = @c AND Mes = @m`)).recordset[0];
  if (!mandado) {
    const t = somar(await pendentes(pedir, congregacaoId, mes));
    const ultimoAte = repasses.length ? repasses[repasses.length - 1].ate : null;
    const p = regra.periodo({ mes, hoje, ultimoAte });
    // se for o último: o relatório que fecharia (o arrecadado no mês, com este, menos as despesas congregacionais, #217)
    const fixas = regra.cobrirFixas({ trouxe: t.lancado, pendentes: pendentesFixas }).total;
    const seUltimo = regra.fechamentoDoMes(repasses.reduce((x, r) => x + r.lancado, 0) + t.lancado, jaSaiu + fixas);
    resposta.proximo = { numero: repasses.length + 1, ...p, periodo: regra.periodoTexto(p.de, p.ate), ...t, seUltimo };
  }
  return resposta;
}

// ---- mandar (a congregação, ou a Geral por ela) ----

async function mandar(pool, usuario, { congregacaoId, dados, por, pelaGeral }) {
  const hoje = hojeBrasilia();
  // a virada (o F1 do portão de 10/12/2026): o repasse é do dia em que é mandado, e o de 2026 já está no saldo de abertura. Na produção, nenhum antes
  // de 01/01/2027 (dá o mesmo que olhar o mês: sem lançamento de 2026, não há mês de 2026); na homologação, vale até a virada, e depois dela o mês
  // de 2026 que ficou aberto ainda fecha (olhar o mês deixaria a congregação presa)
  if (L.jaNoSaldoDeAbertura(hoje, hoje, { homologacao: await ambiente.ehHomologacao(pool) })) return { sucesso: false, mensagem: regra.NO_SALDO_DE_ABERTURA };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    // a congregação travada: dois "mandar" ao mesmo tempo não passam juntos
    const cg = (await pedidoNaTransacao(t).input("c", sql.Int, congregacaoId)
      .query(`SELECT CongregacaoId, Nome FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId = @c`)).recordset[0];
    if (!cg) return { sucesso: false, naoExiste: true };
    const pedir = () => pedidoNaTransacao(t);
    if ((await pedir().input("c", sql.Int, congregacaoId).query(`SELECT 1 AS x FROM FinRepasses WHERE CongregacaoId = @c AND Situacao = 'MANDADO'`)).recordset[0]) {
      return MUDOU("O repasse anterior ainda espera a Tesouraria Geral conferir: o próximo vai depois que ele for aceito.");
    }
    const pl = await paraLigar(pedir, congregacaoId);
    if (pl) return { sucesso: false, paraLigar: pl, mensagem: `${paraLigarTexto(pl)}: ligue cada um à folha do recibo de papel (ou exclua com o motivo) antes de mandar o repasse.` };
    const mes = await mesDoRepasse(pedir, congregacaoId, hoje);
    if ((await pedir().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes).query(`SELECT 1 AS x FROM FinRelatoriosMes WHERE CongregacaoId = @c AND Mes = @m`)).recordset[0]) {
      return MUDOU(`O relatório de ${L.nomeDoMes(mes)} já foi mandado: o próximo repasse é do mês seguinte.`);
    }
    const v = regra.validarMandar(dados, { comEla: await especieComEla(pedir, congregacaoId), congregacao: cg.Nome });
    if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
    // o último fecha o mês: a folha marcada "mês posterior" que soma nele ainda sem o nome e o valor ficaria presa (o I1 do portão de 03/12/2026)
    if (v.ultimo) {
      const semNome = await marcadasSemNome(pedir, congregacaoId, mes);
      if (semNome.length) return { sucesso: false, mensagem: L.recusaDoUltimoComMarcadas(semNome, mes) };
    }
    const folhas = await pendentes(pedir, congregacaoId, mes, { travar: true });
    if (!folhas.length && !v.ultimo) return { sucesso: false, mensagem: `Nada lançado em ${L.nomeDoMes(mes)} desde o último repasse: lance as folhas antes de mandar.` };
    const tot = somar(folhas);
    const ant = (await pedir().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes)
      .query(`SELECT COUNT(*) AS n, MAX(Ate) AS ate FROM FinRepasses WHERE CongregacaoId = @c AND Mes = @m`)).recordset[0];
    const p = regra.periodo({ mes, hoje, ultimoAte: ant.ate ? iso(ant.ate) : null });
    const numero = Number(ant.n) + 1;
    const id = Number((await pedir().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes).input("n", sql.Int, numero)
      .input("de", sql.Date, p.de).input("ate", sql.Date, p.ate)
      .input("diz", sql.Decimal(14, 2), dec(tot.dizimos)).input("oc", sql.Decimal(14, 2), dec(tot.ofertaCulto)).input("ov", sql.Decimal(14, 2), dec(tot.ofertaVoluntaria))
      .input("pix", sql.Decimal(14, 2), dec(tot.pix)).input("npix", sql.Int, tot.nPix).input("esp", sql.Decimal(14, 2), dec(tot.especie))
      .input("nf", sql.Int, tot.nFolhas).input("pf", sql.Int, tot.primeiraFolha).input("uf", sql.Int, tot.ultimaFolha)
      .input("vai", sql.Decimal(14, 2), dec(v.vaiLevar)).input("ult", sql.Bit, v.ultimo ? 1 : 0).input("por", sql.Int, por).input("g", sql.Bit, pelaGeral ? 1 : 0)
      .query(`
        INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, PrimeiraFolha,
                                 UltimaFolha, VaiLevar, Ultimo, MandadoPor, MandadoPelaGeral)
        OUTPUT INSERTED.RepasseId
        VALUES (@c, @m, @n, @de, @ate, @diz, @oc, @ov, @pix, @npix, @esp, @nf, @pf, @uf, @vai, @ult, @por, @g)`)).recordset[0].RepasseId);
    if (folhas.length) {
      const u = await pedir().input("r", sql.Int, id).input("ids", sql.NVarChar(sql.MAX), JSON.stringify(folhas.map((l) => Number(l.LancamentoId)))).query(`
        UPDATE FinLancamentos SET RepasseId = @r WHERE LancamentoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND RepasseId IS NULL`);
      if (u.rowsAffected[0] !== folhas.length) return MUDOU("As folhas mudaram enquanto o repasse era montado. Confira e mande de novo.");
    }
    // o último manda o relatório do mês junto: dali em diante o mês não recebe lançamento
    if (v.ultimo) {
      await pedir().input("c", sql.Int, congregacaoId).input("m", sql.Date, mes).input("por", sql.Int, por)
        .query(`INSERT INTO FinRelatoriosMes (CongregacaoId, Mes, RegistradoPor) VALUES (@c, @m, @por)`);
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "FinRepasses", registroId: id, acao: "FIN_REPASSE_MANDADO", usuarioId: por,
      dadosDepois: { congregacaoId, mes, numero, de: p.de, ate: p.ate, lancado: tot.lancado, pix: tot.pix, especie: tot.especie, vaiLevar: v.vaiLevar, ultimo: v.ultimo, pelaGeral: !!pelaGeral } });
    ok = true;
    return { sucesso: true, id, mensagem: `${regra.ordinal(numero)} repasse de ${L.nomeDoMes(mes)} mandado: a Tesouraria Geral confere e dá o recibo.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// ---- aceitar e dar o recibo (só a Tesouraria Geral) ----

async function aceitar(pool, { dados, por }) {
  const id = Number.isInteger(dados.id) && dados.id > 0 && dados.id <= 2147483647 ? dados.id : null;
  if (!id) return { naoExiste: true };
  const hoje = hojeBrasilia();
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const r = (await pedidoNaTransacao(t).input("id", sql.Int, id).query(`
      SELECT r.*, cg.Nome AS Congregacao FROM FinRepasses r WITH (UPDLOCK, ROWLOCK) JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId
      WHERE r.RepasseId = @id`)).recordset[0];
    if (!r) return { sucesso: false, naoExiste: true };
    if (r.Situacao !== "MANDADO") return MUDOU(`Este repasse já foi aceito: recibo ${regra.numeroDoRecibo(Number(r.ReciboAno), Number(r.ReciboNumero))}.`);
    const pedir = () => pedidoNaTransacao(t);
    const congregacaoId = Number(r.CongregacaoId);
    const pl = await paraLigar(pedir, congregacaoId);
    if (pl) return { sucesso: false, paraLigar: pl, mensagem: `${paraLigarTexto(pl)} em ${r.Congregacao}: ligue cada um (ou exclua com o motivo) antes de aceitar o repasse.` };
    const v = regra.validarAceitar(dados, { comEla: await especieComEla(pedir, congregacaoId), congregacao: r.Congregacao });
    if (!v.ok) return { sucesso: false, mensagem: v.mensagem };
    // o número do recibo: um por vez na Igreja inteira (a trava de aplicação), a sequência do ano
    if (!(await obterTrava(pedir, "fin-recibo-repasse"))) return MUDOU("Outro recibo está saindo agora. Tente de novo.");
    const ano = Number(hoje.slice(0, 4));
    const numero = await proximoRecibo(pedir, ano);
    const codigo = regra.codigoDoRecibo();
    // a folha do mural do mês tem o código dela, sorteado no aceite do último repasse (a 217; A8 do portão de 09/12)
    const codigoMural = ehVerdade(r.Ultimo) ? regra.codigoDoRecibo() : null;
    // a despesa fixa paga sai deste repasse antes de dividir (#217): um por vez em cada congregação (a mesma trava do pagamento da despesa)
    if (!(await obterTrava(pedir, `fin-despesa-caixa-${congregacaoId}`))) return MUDOU("Um pagamento desta congregação está sendo anotado agora. Tente de novo.");
    const trouxe = c(r.Dizimos) + c(r.OfertaCulto) + c(r.OfertaVoluntaria);
    const fixas = regra.cobrirFixas({ trouxe, pendentes: await fixasPendentes(pedir, congregacaoId, iso(r.Mes)) });
    let f = null;
    if (ehVerdade(r.Ultimo)) {
      const x = (await pedir().input("c", sql.Int, congregacaoId).input("m", sql.Date, iso(r.Mes)).query(`
        SELECT SUM(Dizimos + OfertaCulto + OfertaVoluntaria) AS Arrecadado, SUM(Fixas) AS Fixas FROM FinRepasses WHERE CongregacaoId = @c AND Mes = @m`)).recordset[0];
      f = regra.fechamentoDoMes(c(x.Arrecadado), c(x.Fixas) + fixas.total);
    }
    const u = await pedir().input("id", sql.Int, id).input("ent", sql.Decimal(14, 2), dec(v.entregue)).input("por", sql.Int, por)
      .input("ano", sql.Int, ano).input("num", sql.Int, numero).input("cod", sql.NVarChar(9), codigo).input("codm", sql.NVarChar(9), codigoMural)
      .input("arr", sql.Decimal(14, 2), f ? dec(f.arrecadado) : null).input("desp", sql.Decimal(14, 2), f ? dec(f.despesas) : null)
      .input("liq", sql.Decimal(14, 2), f ? dec(f.liquido) : null).input("pg", sql.Decimal(14, 2), f ? dec(f.parteGeral) : null)
      .input("prov", sql.Bit, f ? f.provisorio : false).input("fix", sql.Decimal(14, 2), dec(fixas.total)).query(`
        UPDATE FinRepasses SET Situacao = 'ACEITO', Entregue = @ent, AceitoPor = @por, AceitoEm = SYSUTCDATETIME(), ReciboAno = @ano, ReciboNumero = @num,
               Codigo = @cod, CodigoMural = @codm, Arrecadado = @arr, Despesas = @desp, Liquido = @liq, ParteGeral = @pg, FechamentoProvisorio = @prov, Fixas = @fix
        WHERE RepasseId = @id AND Situacao = 'MANDADO'`);
    if (u.rowsAffected[0] !== 1) return MUDOU("Este repasse acabou de mudar. Confira a lista.");
    if (fixas.partes.length) {
      await pedir().input("r", sql.Int, id).input("j", sql.NVarChar(sql.MAX), JSON.stringify(fixas.partes.map((p) => ({ d: p.id, v: dec(p.valor) })))).query(`
        INSERT INTO FinDespesasCobertas (DespesaId, RepasseId, Valor)
        SELECT j.d, @r, j.v FROM OPENJSON(@j) WITH (d INT '$.d', v DECIMAL(14,2) '$.v') j`);
    }
    const recibo = regra.numeroDoRecibo(ano, numero);
    // a parte da Geral deste repasse sai agora do saldo da congregação (a decisão de 11/12/2026; a mesma conta do rateio e do extrato)
    const ant = (await pedir().input("c", sql.Int, congregacaoId).input("m", sql.Date, iso(r.Mes)).input("n", sql.Int, Number(r.Numero)).query(`
      SELECT SUM(Dizimos + OfertaCulto + OfertaVoluntaria - Fixas) AS Antes FROM FinRepasses WHERE CongregacaoId = @c AND Mes = @m AND Numero < @n`)).recordset[0];
    const parte = parteDoRepasse({ antes: c(ant && ant.Antes), trouxe: trouxe - fixas.total });
    await registrarAuditoriaNaTransacao(t, { tabela: "FinRepasses", registroId: id, acao: "FIN_REPASSE_ACEITO", usuarioId: por,
      dadosDepois: { congregacaoId, mes: iso(r.Mes), numero: Number(r.Numero), entregue: v.entregue, recibo, parteGeral: parte, fechamento: f, ...(fixas.total ? { fixas } : {}) } });
    ok = true;
    return { sucesso: true, id, recibo, mensagem: regra.mensagemDoAceite({ recibo, mes: iso(r.Mes), congregacao: r.Congregacao, fechamento: f, parte, fixas: fixas.total }) };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// ---- o recibo (uma via só, com o QR) ----

// `urlDoCodigo` e `qrDoCodigo` vêm da rota (o endereço público e o caminho do QR). Fora do escopo, o que não existe e o que ainda não foi aceito: a
// mesma resposta.
async function recibo(pool, usuario, { geral, id, urlDoCodigo, qrDoCodigo }) {
  const r = (await pool.request().input("id", sql.Int, id).query(`
    SELECT ${COLUNAS}, cg.Nome AS Congregacao, a.Nome AS Area
    FROM FinRepasses r ${JUNTAS} JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId LEFT JOIN Areas a ON a.AreaId = cg.AreaId
    WHERE r.RepasseId = @id AND r.Situacao = 'ACEITO'`)).recordset[0];
  if (!r || (!geral && !auth.estaNoEscopo(usuario, r.Congregacao))) return { naoExiste: true };
  const rep = repasseDaLinha(r);
  const doMes = await repassesDoMes(() => pool.request(), Number(r.CongregacaoId), rep.mes);
  const url = urlDoCodigo(r.Codigo);
  return {
    sucesso: true, congregacao: { nome: r.Congregacao, area: r.Area || null }, repasse: rep, codigo: r.Codigo, url, qr: qrDoCodigo(url),
    doMes: doMes.map((x) => ({ numero: x.numero, periodo: x.periodo, recebido: x.recebido, recibo: x.recibo, situacao: x.situacao, ultimo: x.ultimo }))
  };
}

// ---- a área acompanha ----

// O mês da área: o anterior enquanto alguma congregação do escopo tem movimento nele e o relatório não fechou; senão o de agora.
async function area(pool, usuario) {
  const hoje = hojeBrasilia(), agora = L.mesDe(hoje), anterior = L.mesAnterior(agora), antes = L.mesAnterior(anterior);
  const pedido = pool.request().input("agora", sql.Date, agora).input("ant", sql.Date, anterior).input("antes", sql.Date, antes);
  const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "c.CongregacaoId");
  if (cond === "") return { sucesso: true, mes: agora, hoje, congregacoes: [] };
  const onde = `c.Ativa = 1 ${cond ? "AND " + cond : ""}`;
  const r = await pedido.query(`
    SELECT c.CongregacaoId, c.Nome, m.Mes, m.Feitos, m.Aceitos, m.Esperando, m.Recebido, m.FechadoEm
    FROM Congregacoes c
    CROSS JOIN (VALUES (@ant), (@agora), (@antes)) AS q(Mes)
    OUTER APPLY (SELECT q.Mes AS Mes, COUNT(*) AS Feitos, SUM(CASE WHEN r.Situacao = 'ACEITO' THEN 1 ELSE 0 END) AS Aceitos,
                        SUM(CASE WHEN r.Situacao = 'MANDADO' THEN 1 ELSE 0 END) AS Esperando,
                        SUM(CASE WHEN r.Situacao = 'ACEITO' THEN r.Pix + r.Entregue ELSE 0 END) AS Recebido,
                        MAX(CASE WHEN r.Ultimo = 1 AND r.Situacao = 'ACEITO' THEN r.AceitoEm END) AS FechadoEm
                 FROM FinRepasses r WHERE r.CongregacaoId = c.CongregacaoId AND r.Mes = q.Mes) m
    WHERE ${onde}
    ORDER BY ${ordemPorNumero("c")};
    SELECT c.CongregacaoId,
           CASE WHEN EXISTS (SELECT 1 FROM FinLancamentos l WHERE l.CongregacaoId = c.CongregacaoId AND l.MesSoma = @ant AND l.Valor IS NOT NULL) THEN 1 ELSE 0 END AS MovAnterior
    FROM Congregacoes c WHERE ${onde};`);
  const [linhas, movs] = r.recordsets;
  const porCong = new Map();
  for (const x of linhas) {
    const id = Number(x.CongregacaoId);
    if (!porCong.has(id)) porCong.set(id, { id, nome: x.Nome, meses: {} });
    porCong.get(id).meses[iso(x.Mes)] = { feitos: Number(x.Feitos) || 0, aceitos: Number(x.Aceitos) || 0, esperando: Number(x.Esperando) || 0,
      recebido: c(x.Recebido), fechadoEm: x.FechadoEm ? hojeBrasilia(new Date(x.FechadoEm)) : null };
  }
  const movAnt = new Set(movs.filter((m) => Number(m.MovAnterior) === 1).map((m) => Number(m.CongregacaoId)));
  const vazio = { feitos: 0, aceitos: 0, esperando: 0, recebido: 0, fechadoEm: null };
  const abertoAnterior = [...porCong.values()].some((x) => {
    const m = x.meses[anterior] || vazio;
    return !m.fechadoEm && (m.feitos > 0 || movAnt.has(x.id));
  });
  const mes = abertoAnterior ? anterior : agora, mesAntes = L.mesAnterior(mes);
  const comEla = new Map();
  if (porCong.size) {
    const pe = pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify([...porCong.keys()]));
    const x = await pe.query(`
      SELECT c.CongregacaoId,
             (SELECT SUM(l.Valor + ISNULL(l.Voluntaria, 0)) FROM FinLancamentos l WHERE l.CongregacaoId = c.CongregacaoId AND l.Forma = 'ESPECIE') AS Especie,
             (SELECT SUM(r.Entregue) FROM FinRepasses r WHERE r.CongregacaoId = c.CongregacaoId AND r.Situacao = 'ACEITO') AS Entregue
      FROM Congregacoes c WHERE c.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`);
    for (const y of x.recordset) comEla.set(Number(y.CongregacaoId), c(y.Especie) - c(y.Entregue));
  }
  const congregacoes = [...porCong.values()].map((x) => {
    const m = x.meses[mes] || vazio, ma = x.meses[mesAntes] || vazio;
    return {
      id: x.id, nome: x.nome, comoRepassa: regra.comoRepassa(ma.feitos),
      repasses: regra.contagemTexto({ feitos: m.feitos, fechado: !!m.fechadoEm, anteriores: ma.feitos }),
      situacao: regra.situacaoDoRelatorio({ mes, hoje, fechadoEm: m.fechadoEm, esperando: m.esperando > 0, aceitos: m.aceitos }),
      recebidoNoMes: m.recebido, comEla: comEla.get(x.id) || 0,
      // #323: o repasse que espera a Geral, de qualquer um dos meses lidos (a situação é só a do mês da tabela)
      aConferir: Object.values(x.meses).some((y) => y.esperando > 0)
    };
  });
  return { sucesso: true, mes, hoje, congregacoes };
}

// fixasPendentes sai só para o teste
module.exports = { painel, mandar, aceitar, recibo, area, somar, fixasPendentes };
