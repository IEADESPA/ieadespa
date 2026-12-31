// shared/finAberturaDb.js (FASE 10, Financeiro, parte 7, 03/12/2026) — as CONSULTAS dos SALDOS DE ABERTURA (migração 209; a regra pura em
// shared/finAbertura.js; a rota FinCentrosCusto, financeiro/centros-custo). Tela aprovada: rodada 27, "r27-saldos-abertura", opção 1 (versão única).
//
// - A Tesouraria Geral LANÇA o que cada centro de custo tinha em 31/12/2026, com o comprovante (no container privado, "abr-…"), e vale na hora (#313,
//   29/12/2026): na mesma transação nasce o movimento ABERTURA no livro do centro (FinMovimentosCentro), no 1º dia de 2027 (o zero não tem movimento).
// - Um saldo por centro. O valor errado se ESTORNA, com o motivo (migração 237): a linha fica guardada e o centro pode receber outro. A trava de
//   aplicação "fin-abertura" faz um lançamento ou um estorno por vez.
// - O Conselho Fiscal VÊ as mesmas listas da Geral, sem lançar. Os votos de antes da #313 ficam em FinSaldosAberturaVotos.
// - A área ACOMPANHA as congregações dela: quem já tem o saldo e quem ainda não.
const { sql } = require("./db");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const { hojeBrasilia, cadeiraComecou } = require("./dataBrasilia");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { obterTrava } = require("./financeiroSeguro");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const L = require("./finLancamentos");
const regra = require("./finAbertura");
const centrosRegra = require("./finCentros");
const centrosDb = require("./finCentrosDb");
const cargosDaGeral = require("./cargosDaGeral");
const { ordemPorNumero } = require("./ordemCongregacoes");

const TRAVA = "fin-abertura";
const RX_COMPROVANTE = /^abr-\d{10,16}-[a-z0-9]{1,16}$/;
const c = (v) => L.centavosDoBanco(v) || 0;
const dia = (em) => (em ? regra.diaEHora(em).dia : null);
// os gerais na ordem da tela (o Tesouro Geral e a Convenção, como no desenho; o Presidente depois)
const ORDEM_GERAIS = `CASE cc.Codigo WHEN 'GERAL_TESOURO' THEN 1 WHEN 'GERAL_CONVENCAO' THEN 2 WHEN 'GERAL_PRESIDENTE' THEN 3 ELSE 4 END`;
// o saldo de cada centro: o que vale; senão, o último devolvido ou estornado
const SEM_SALDO = `Situacao IN (N'DEVOLVIDO', N'ESTORNADO')`;
const SALDO_DO_CENTRO = `OUTER APPLY (SELECT TOP 1 x.* FROM FinSaldosAbertura x WHERE x.CentroCustoId = cc.CentroCustoId
                 ORDER BY CASE WHEN x.${SEM_SALDO} THEN 1 ELSE 0 END, x.SaldoAberturaId DESC) s`;
const COLUNAS_DO_SALDO = `s.SaldoAberturaId, s.Valor, s.Situacao, s.ComprovanteArquivo, s.LancadoEm, s.DevolvidoEm, s.EstornadoEm, s.Motivo`;

/** os titulares do Conselho Fiscal (os que votam no fechamento do mês, finFechamentoMesDb), na ordem dos cargos: quem tem a cadeira aberta em Órgãos e quem foi posto pela Estrutura (#242) */
async function conselheiros(pedirSql, hoje = hojeBrasilia()) {
  const r = await pedirSql().input("h", sql.Date, hoje).query(`
    SELECT a.MembroId, m.Nome, MIN(a.CargoOuFuncao) AS Cargo FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE o.Sigla = N'CONSELHO_FISCAL' AND a.CargoOuFuncao IN (N'TITULAR_1', N'TITULAR_2', N'TITULAR_3') AND a.DataFim IS NULL AND ${cadeiraComecou("a", "@h")}
      AND (a.DataTerminoPrevisao IS NULL OR a.DataTerminoPrevisao >= @h)
    GROUP BY a.MembroId, m.Nome ORDER BY MIN(a.CargoOuFuncao)`);
  const daEstrutura = (await cargosDaGeral.ocupantes(pedirSql, { orgao: cargosDaGeral.CONSELHO, de: hoje })).filter((x) => x.cadeira.startsWith("TITULAR_"));
  const todos = [...r.recordset.map((x) => ({ id: Number(x.MembroId), nome: x.Nome, cadeira: x.Cargo })), ...daEstrutura.map((x) => ({ id: x.membroId, nome: x.nome, cadeira: x.cadeira }))]
    .sort((a, b) => a.cadeira.localeCompare(b.cadeira));
  return todos.filter((x, i) => todos.findIndex((y) => y.id === x.id) === i).map(({ id, nome }) => ({ id, nome }));
}

/** o saldo como a tela o mostra (null: o centro nunca recebeu saldo) */
function saldoDaLinha(x) {
  if (!x.SaldoAberturaId) return null;
  const s = { id: Number(x.SaldoAberturaId), situacao: x.Situacao, valor: c(x.Valor), arquivo: x.ComprovanteArquivo, lancadoEm: dia(x.LancadoEm),
    devolvidoEm: dia(x.DevolvidoEm), estornadoEm: dia(x.EstornadoEm), motivo: x.Motivo || null };
  return { ...s, ...regra.situacaoTexto(s) };
}
// o nome que a tela mostra: o da congregação, o do catálogo (o departamento ou a secretaria, o de agora) ou o do centro
const nomeDoCentro = (x) => (x.Tipo === "CONGREGACAO" && x.Congregacao ? x.Congregacao : x.Departamento || x.Nome);

/** a Tesouraria Geral e o Conselho Fiscal (nivel "conselho": só vê): os gerais, as congregações com saldo lançado (também o devolvido e o estornado),
 *  quantas faltam e os centros que podem receber o saldo */
async function painelGeral(pool, nivel = "geral") {
  const r = await pool.request().query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, cg.Nome AS Congregacao, ${COLUNAS_DO_SALDO}
    FROM FinCentrosCusto cc LEFT JOIN Congregacoes cg ON cg.CongregacaoId = cc.CongregacaoId
    ${SALDO_DO_CENTRO}
    WHERE cc.Ativo = 1 AND (cc.Tipo = 'GERAL' OR (cc.Tipo = 'CONGREGACAO' AND cg.Ativa = 1))
    ORDER BY ${ORDEM_GERAIS}, ${ordemPorNumero("cg")}, cc.Nome`);
  const linhas = r.recordset.map((x) => ({ centro: Number(x.CentroCustoId), codigo: x.Codigo, tipo: x.Tipo, nome: nomeDoCentro(x), saldo: saldoDaLinha(x) }));
  const congregacoes = linhas.filter((x) => x.tipo === "CONGREGACAO" && x.saldo)
    .sort((a, b) => (a.saldo.id < b.saldo.id ? 1 : -1));
  const departamentos = await departamentosGerais(pool);
  return {
    sucesso: true, nivel, hoje: hojeBrasilia(), saldoEm: regra.SALDO_EM,
    gerais: linhas.filter((x) => x.tipo === "GERAL"),
    congregacoes,
    faltam: linhas.filter((x) => x.tipo === "CONGREGACAO" && !x.saldo).length,
    // issue #86: os centros gerais dos departamentos e das secretarias (a 3ª lista); #313: cada um se lança sozinho, como os outros
    departamentos,
    opcoes: [...linhas, ...departamentos].filter((x) => regra.semSaldo(x.saldo)).map((x) => ({ centro: x.centro, nome: x.nome, tipo: x.tipo }))
  };
}

/** issue #86: os centros gerais dos departamentos e das secretarias, abertos, na ordem do catálogo, com o saldo de cada um. O tipo e o "aberto" vêm do
 *  catálogo de agora (M2 do portão, finCentrosDb) */
async function departamentosGerais(pool) {
  const r = await pool.request().query(`
    SELECT cc.CentroCustoId, cc.Codigo, ${centrosDb.TIPO_DO_CATALOGO} AS Tipo, d.Nome, d.Sigla, ${COLUNAS_DO_SALDO}
    FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    ${SALDO_DO_CENTRO}
    WHERE ${centrosDb.DOS_DEPARTAMENTOS} AND ${centrosDb.ABERTO} = 1
    ORDER BY ${centrosDb.ORDEM}`);
  return r.recordset.map((x) => ({ centro: Number(x.CentroCustoId), codigo: x.Codigo, tipo: x.Tipo,
    ...centrosRegra.nomeDoCentro({ nome: x.Nome, sigla: x.Sigla, tipo: x.Tipo }), saldo: saldoDaLinha(x) }));
}

/** a área: as congregações dela, com a situação do saldo de cada uma */
async function painelArea(pool, usuario) {
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "cg.CongregacaoId");
  let linhas = [];
  if (cond !== "") {
    const r = await pedido.query(`
      SELECT cg.CongregacaoId, cg.Nome AS Congregacao, cg.Numero, ar.Nome AS Area, cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, ${COLUNAS_DO_SALDO}
      FROM Congregacoes cg LEFT JOIN Areas ar ON ar.AreaId = cg.AreaId
      LEFT JOIN FinCentrosCusto cc ON cc.CongregacaoId = cg.CongregacaoId AND cc.Tipo = 'CONGREGACAO'
      ${SALDO_DO_CENTRO}
      WHERE cg.Ativa = 1 ${cond ? "AND " + cond : ""} ORDER BY ${ordemPorNumero("cg")}`);
    linhas = r.recordset.map((x) => {
      const s = saldoDaLinha(x);
      return { id: Number(x.CongregacaoId), nome: x.Congregacao, numero: x.Numero ?? null, noSistema: regra.noSistemaTexto(s), valor: regra.semSaldo(s) ? null : s.valor,
        situacao: s ? s.situacao : null, etiqueta: s ? s.etiqueta : regra.situacaoTexto(null).etiqueta, tom: s ? s.tom : regra.situacaoTexto(null).tom, lancadoEm: s ? s.lancadoEm : null, area: x.Area || "Sem área" };
    });
  }
  // as congregações do seletor, só pelo número
  const congregacoes = linhas.map((x) => ({ id: x.id, nome: x.nome, numero: x.numero, area: x.area }));
  // as que têm saldo em cima, pelo dia; depois as que não têm; no empate, o número
  const tem = (x) => !!x.situacao && !regra.semSaldo(x);
  linhas.sort((a, b) => (tem(a) !== tem(b) ? (tem(a) ? -1 : 1)
    : tem(a) && a.lancadoEm !== b.lancadoEm ? (a.lancadoEm < b.lancadoEm ? -1 : 1) : 0));
  // a área no título ("Saldos de abertura: Área 2") e as congregações no seletor "Vendo · Trocar"
  const areas = [...new Set(linhas.map((x) => x.area))];
  return { sucesso: true, nivel: "area", hoje: hojeBrasilia(), saldoEm: regra.SALDO_EM, area: areas.length === 1 ? areas[0] : null, numeros: regra.numerosDaArea(linhas),
    lista: linhas.map(({ area: _a, numero: _n, ...x }) => x), congregacoes };
}

/** os centros de custo (os gerais, as congregações e os departamentos e secretarias gerais) e quais já têm saldo, para conferir o
 *  lançamento */
async function centrosParaLancar(pedirSql) {
  const r = await pedirSql().query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, cg.Nome AS Congregacao, d.Nome AS Departamento,
           CASE cc.Tipo WHEN 'GERAL' THEN cc.Ativo WHEN 'CONGREGACAO' THEN cc.Ativo & cg.Ativa ELSE ${centrosDb.ABERTO} END AS Aberto,
           CASE WHEN EXISTS (SELECT 1 FROM FinSaldosAbertura s WHERE s.CentroCustoId = cc.CentroCustoId AND NOT s.${SEM_SALDO}) THEN 1 ELSE 0 END AS Tem
    FROM FinCentrosCusto cc LEFT JOIN Congregacoes cg ON cg.CongregacaoId = cc.CongregacaoId LEFT JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    WHERE cc.Tipo IN ('GERAL', 'CONGREGACAO') OR (${centrosDb.DOS_DEPARTAMENTOS})`);
  const centros = new Map(), comAbertura = new Set();
  for (const x of r.recordset) {
    const id = Number(x.CentroCustoId);
    centros.set(id, { id, codigo: x.Codigo, tipo: x.Tipo, nome: nomeDoCentro(x), ativo: Number(x.Aberto) === 1 });
    if (Number(x.Tem) === 1) comAbertura.add(id);
  }
  return { centros, comAbertura };
}

/** lançar: confere antes de guardar o comprovante (nada sobe com o pedido errado) e de novo dentro da trava. O saldo nasce valendo, com o movimento */
async function lancar(pool, { dados, por, comprovante, arquivo, guardar, apagar }) {
  const antes = regra.validarLancamento(dados, await centrosParaLancar(() => pool.request()));
  if (!antes.ok) return { sucesso: false, conflito: !!antes.conflito, mensagem: antes.mensagem };
  const nome = await guardar(comprovante.buffer, comprovante.tipo);
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, TRAVA))) return { sucesso: false, conflito: true, mensagem: "Outro saldo de abertura está sendo gravado agora. Tente de novo." };
    const ctx = await centrosParaLancar(pedir);
    const v = regra.validarLancamento(dados, ctx);
    if (!v.ok) return { sucesso: false, conflito: !!v.conflito, mensagem: v.mensagem };
    const movimento = await movimentoDaAbertura(pedir, { centro: v.centro, valor: v.valor, por });
    const r = await pedir().input("cc", sql.Int, v.centro).input("v", sql.Decimal(14, 2), L.decimalDoBanco(v.valor)).input("nome", sql.NVarChar(60), nome)
      .input("tipo", sql.NVarChar(40), comprovante.tipo).input("arq", sql.NVarChar(120), arquivo).input("por", sql.Int, por).input("mov", sql.Int, movimento).query(`
        INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, Situacao, ValeEm, MovimentoId, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor)
        OUTPUT INSERTED.SaldoAberturaId VALUES (@cc, @v, N'VALE', SYSUTCDATETIME(), @mov, @nome, @tipo, @arq, @por)`);
    const id = Number(r.recordset[0].SaldoAberturaId);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinSaldosAbertura", registroId: id, acao: "FIN_ABERTURA_LANCADA", usuarioId: por,
      dadosDepois: { centro: v.centro, valor: v.valor, arquivo, movimento } });
    ok = true;
    return { sucesso: true, id, mensagem: `Lançado: o saldo de ${ctx.centros.get(v.centro).nome} já vale.` };
  } finally {
    await fecharTransacao(t, ok);
    if (!ok) await apagar(nome);
  }
}

/** o movimento ABERTURA no livro do centro, no 1º dia de 2027 (o zero não tem movimento: null) */
async function movimentoDaAbertura(pedir, { centro, valor, por }) {
  if (valor === 0) return null;
  return Number((await pedir().input("cc", sql.Int, centro).input("v", sql.Decimal(14, 2), L.decimalDoBanco(valor))
    .input("d", sql.Date, regra.DIA_DA_ABERTURA).input("desc", sql.NVarChar(300), `Saldo de abertura (${regra.SALDO_EM})`).input("por", sql.Int, por).query(`
      INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor)
      OUTPUT INSERTED.MovimentoId VALUES (@cc, 'ABERTURA', @v, @d, @desc, @por)`)).recordset[0].MovimentoId);
}

/** estornar o saldo que vale, com o motivo: o movimento contrário no livro do centro (o zero não tem), e o centro pode receber o saldo certo */
async function estornar(pool, { id, dados, por }) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, TRAVA))) return { sucesso: false, conflito: true, mensagem: "Outro saldo de abertura está sendo gravado agora. Tente de novo." };
    const x = (await pedir().input("id", sql.Int, id).query(`
      SELECT s.CentroCustoId, s.Valor, s.Situacao, s.MovimentoId, cc.Nome, cc.Tipo, cg.Nome AS Congregacao, d.Nome AS Departamento
      FROM FinSaldosAbertura s JOIN FinCentrosCusto cc ON cc.CentroCustoId = s.CentroCustoId LEFT JOIN Congregacoes cg ON cg.CongregacaoId = cc.CongregacaoId
      LEFT JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId WHERE s.SaldoAberturaId = @id`)).recordset[0];
    const v = regra.validarEstorno(dados, { saldo: x && { situacao: x.Situacao } });
    if (v.naoExiste) return { naoExiste: true };
    if (!v.ok) return { sucesso: false, conflito: !!v.conflito, mensagem: v.mensagem };
    const centro = Number(x.CentroCustoId), valor = c(x.Valor);
    const movimento = x.MovimentoId ? await centrosDb.gravarEstorno(pedir, { centro, de: Number(x.MovimentoId), valor: -valor, motivo: v.motivo, por }) : null;
    await pedir().input("id", sql.Int, id).input("por", sql.Int, por).input("motivo", sql.NVarChar(300), v.motivo).query(`
      UPDATE FinSaldosAbertura SET Situacao = N'ESTORNADO', EstornadoEm = SYSUTCDATETIME(), EstornadoPor = @por, Motivo = @motivo WHERE SaldoAberturaId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinSaldosAbertura", registroId: id, acao: "FIN_ABERTURA_ESTORNADA", usuarioId: por,
      dadosDepois: { centro, valor, motivo: v.motivo, movimento } });
    ok = true;
    return { sucesso: true, id, mensagem: `Estornado: o saldo de ${nomeDoCentro(x)} já não vale. Lance o saldo certo quando quiser.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

/** o endereço assinado do comprovante (ou o mesmo "não existe") */
async function comprovante(pool, id, { urlAssinada }) {
  const l = (await pool.request().input("id", sql.Int, id).query(`
    SELECT ComprovanteNome, ComprovanteTipo, ComprovanteArquivo FROM FinSaldosAbertura WHERE SaldoAberturaId = @id`)).recordset[0];
  if (!l || !RX_COMPROVANTE.test(l.ComprovanteNome)) return { naoExiste: true };
  const url = urlAssinada(l.ComprovanteNome);
  return url ? { sucesso: true, url, tipo: l.ComprovanteTipo, arquivo: l.ComprovanteArquivo } : { naoExiste: true };
}

module.exports = { conselheiros, painelGeral, painelArea, lancar, estornar, comprovante };
