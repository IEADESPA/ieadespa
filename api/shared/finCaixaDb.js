// shared/finCaixaDb.js (FASE 10, Financeiro, parte 6, 02/12/2026) — as CONSULTAS do CAIXA ÚNICO (migração 208). A regra pura está em
// shared/finCaixa.js; a rota é FinCaixa (financeiro/caixa), só da Tesouraria Geral. Tela aprovada: rodada 21, "r21-caixa", opção 1.
//
// - O PAINEL do dia: o livro de hoje (os repasses aceitos hoje, com a espécie entregue e o Pix, e as vezes que a espécie virou Pix), a espécie no
//   caixa (de qualquer dia: o que não virou Pix continua lá), o Pix na conta geral hoje e o passo do dia.
// - VIRAR PIX: a espécie toda do caixa vira Pix, com a foto do comprovante (guardada antes, no container privado; se a anotação não vingar, o
//   arquivo sai de novo). Uma por vez (a trava de aplicação "fin-caixa"); o valor da tela tem de ser a espécie de agora (senão, conflito).
// - O COMPROVANTE: o endereço assinado e curto da foto, só para a Tesouraria Geral.
// - A DESPESA paga (ou reposta) em ESPÉCIE (#137, a resposta de 18/12/2026; migração 219): sai do caixa único, e a linha entra no livro do dia. O
//   pagar dela (shared/finDespesasDb.js) pega a mesma trava "fin-caixa" e confere a espécie de agora.
const { sql } = require("./db");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { hojeBrasilia } = require("./dataBrasilia");
const { obterTrava } = require("./financeiroSeguro");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const L = require("./finLancamentos");
const regra = require("./finCaixa");
const repasses = require("./finRepasses");

const c = (v) => L.centavosDoBanco(v) || 0;
const RX_COMPROVANTE = /^cxa-\d{10,16}-[a-z0-9]{1,16}$/;

/** a espécie no caixa: a entregue nos repasses aceitos menos a que virou Pix e a das despesas pagas em espécie */
async function especieNoCaixa(pedirSql) {
  const x = (await pedirSql().query(`
    SELECT (SELECT SUM(Entregue) FROM FinRepasses WHERE Situacao = 'ACEITO') AS Entregue, (SELECT SUM(Valor) FROM FinCaixaViradas) AS Virou,
           (SELECT SUM(Valor) FROM FinDespesas WHERE Situacao = N'PAGA' AND PagoDe = N'ESPECIE') AS Despesas`)).recordset[0];
  return c(x.Entregue) - c(x.Virou) - c(x.Despesas);
}

/** o livro de um dia de Brasília */
async function livroDoDia(pedirSql, dia) {
  const { de, ate } = regra.diaEmUtc(dia);
  const r = await pedirSql().input("de", sql.DateTime2, new Date(de)).input("ate", sql.DateTime2, new Date(ate)).query(`
    SELECT r.RepasseId, r.AceitoEm, r.Entregue, r.Pix, r.Especie, r.ReciboAno, r.ReciboNumero, cg.Nome AS Congregacao, m.Nome AS Quem
    FROM FinRepasses r JOIN Congregacoes cg ON cg.CongregacaoId = r.CongregacaoId LEFT JOIN MembroReferencia m ON m.MembroId = r.MandadoPor
    WHERE r.Situacao = 'ACEITO' AND r.AceitoEm >= @de AND r.AceitoEm < @ate;
    SELECT ViradaId, AnotadoEm, Valor, Como FROM FinCaixaViradas WHERE AnotadoEm >= @de AND AnotadoEm < @ate;
    SELECT d.DespesaId, d.PagoEm, d.Valor, d.QuemPaga, cg.Nome AS Congregacao, t.Nome AS Tipo
    FROM FinDespesas d JOIN Congregacoes cg ON cg.CongregacaoId = d.CongregacaoId JOIN FinDespesaTipos t ON t.TipoId = d.TipoId
    WHERE d.Situacao = N'PAGA' AND d.PagoDe = N'ESPECIE' AND d.PagoEm >= @de AND d.PagoEm < @ate;`);
  const [reps, virs, desps] = r.recordsets;
  return regra.livro(
    reps.map((x) => ({ id: Number(x.RepasseId), em: new Date(x.AceitoEm).toISOString(), congregacao: x.Congregacao, quem: x.Quem || null,
      recibo: repasses.numeroDoRecibo(Number(x.ReciboAno), Number(x.ReciboNumero)), entregue: c(x.Entregue), pix: c(x.Pix), especie: c(x.Especie) })),
    virs.map((x) => ({ id: Number(x.ViradaId), em: new Date(x.AnotadoEm).toISOString(), como: x.Como, valor: c(x.Valor) })),
    (desps || []).map((x) => ({ id: Number(x.DespesaId), em: new Date(x.PagoEm).toISOString(), congregacao: x.Congregacao, tipo: x.Tipo, valor: c(x.Valor),
      repor: x.QuemPaga === "CONGREGACAO" })));
}

async function painel(pool) {
  const hoje = hojeBrasilia();
  const pedir = () => pool.request();
  const [especie, linhas] = await Promise.all([especieNoCaixa(pedir), livroDoDia(pedir, hoje)]);
  return { sucesso: true, hoje, agora: new Date().toISOString(), passo: regra.passo({ especie, linhas }), contas: regra.contas({ especieNoCaixa: especie, linhas }), livro: linhas };
}

/** anotar que a espécie virou Pix. `comprovante` já validado ({ buffer, tipo }); `guardar` e `apagar` vêm da rota (o armazém). */
async function virar(pool, { dados, por, comprovante, guardar, apagar }) {
  // a conferência antes de guardar a foto (sem espécie ou com a tela velha, nada sobe)
  const antes = regra.validarVirada(dados, { especie: await especieNoCaixa(() => pool.request()) });
  if (!antes.ok) return { sucesso: false, conflito: !!antes.conflito, mensagem: antes.mensagem };
  const nome = await guardar(comprovante.buffer, comprovante.tipo);
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, "fin-caixa"))) return { sucesso: false, conflito: true, mensagem: "Outra anotação do caixa está sendo feita agora. Tente de novo." };
    const v = regra.validarVirada(dados, { especie: await especieNoCaixa(pedir) });
    if (!v.ok) return { sucesso: false, conflito: !!v.conflito, mensagem: v.mensagem };
    const r = await pedir().input("v", sql.Decimal(14, 2), L.decimalDoBanco(v.valor)).input("como", sql.NVarChar(5), v.como)
      .input("nome", sql.NVarChar(60), nome).input("tipo", sql.NVarChar(40), comprovante.tipo).input("por", sql.Int, por).query(`
        INSERT INTO FinCaixaViradas (Valor, Como, ComprovanteNome, ComprovanteTipo, AnotadoPor) OUTPUT INSERTED.ViradaId VALUES (@v, @como, @nome, @tipo, @por)`);
    const id = Number(r.recordset[0].ViradaId);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinCaixaViradas", registroId: id, acao: "FIN_CAIXA_VIROU_PIX", usuarioId: por,
      dadosDepois: { valor: v.valor, como: v.como } });
    ok = true;
    return { sucesso: true, id, mensagem: `Anotado: R$ ${L.reais(v.valor)} da espécie viraram Pix na conta geral.` };
  } finally {
    await fecharTransacao(t, ok);
    if (!ok) await apagar(nome);
  }
}

/** o endereço assinado do comprovante (ou o mesmo "não existe") */
async function comprovante(pool, id, { urlAssinada }) {
  const l = (await pool.request().input("id", sql.Int, id).query(`SELECT ComprovanteNome, ComprovanteTipo FROM FinCaixaViradas WHERE ViradaId = @id`)).recordset[0];
  if (!l || !RX_COMPROVANTE.test(l.ComprovanteNome)) return { naoExiste: true };
  const url = urlAssinada(l.ComprovanteNome);
  return url ? { sucesso: true, url, tipo: l.ComprovanteTipo } : { naoExiste: true };
}

module.exports = { painel, virar, comprovante, especieNoCaixa, livroDoDia };
