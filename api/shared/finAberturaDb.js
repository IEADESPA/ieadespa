// shared/finAberturaDb.js (FASE 10, Financeiro, parte 7, 03/12/2026) — as CONSULTAS dos SALDOS DE ABERTURA (migração 209; a regra pura em
// shared/finAbertura.js; a rota FinCentrosCusto, financeiro/centros-custo). Tela aprovada: rodada 27, "r27-saldos-abertura", opção 1 (versão única).
//
// - A Tesouraria Geral LANÇA o que cada centro de custo tinha em 31/12/2026, com o comprovante (no container privado, "abr-…"), e manda ao Conselho
//   Fiscal. Um saldo por centro (o que espera ou o que vale); o devolvido fica guardado e o centro pode receber outro.
// - O Conselho Fiscal VOTA: os titulares com assento ativo no órgão Conselho Fiscal (a Estrutura). Vale com 2 confirmações: nasce o movimento
//   ABERTURA no livro do centro (FinMovimentosCentro), no 1º dia de 2027 (o zero não tem movimento). Uma devolução, com o motivo, volta à Geral.
//   Quem lançou não vota. A trava de aplicação "fin-abertura" faz um lançamento ou um voto por vez: o 2º voto nunca vale duas vezes.
// - A área ACOMPANHA as congregações dela: quem já começou no sistema, quem espera o Conselho Fiscal, quem ainda não começou.
const { sql } = require("./db");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const { hojeBrasilia } = require("./dataBrasilia");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { obterTrava } = require("./financeiroSeguro");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const L = require("./finLancamentos");
const regra = require("./finAbertura");

const TRAVA = "fin-abertura";
const RX_COMPROVANTE = /^abr-\d{10,16}-[a-z0-9]{1,16}$/;
const c = (v) => L.centavosDoBanco(v) || 0;
const dia = (em) => (em ? regra.diaEHora(em).dia : null);
// os gerais na ordem da tela (o Tesouro Geral e a Convenção, como no desenho; o Presidente depois)
const ORDEM_GERAIS = `CASE cc.Codigo WHEN 'GERAL_TESOURO' THEN 1 WHEN 'GERAL_CONVENCAO' THEN 2 WHEN 'GERAL_PRESIDENTE' THEN 3 ELSE 4 END`;
// o saldo de cada centro: o que espera ou vale; senão, o último devolvido
const SALDO_DO_CENTRO = `OUTER APPLY (SELECT TOP 1 x.* FROM FinSaldosAbertura x WHERE x.CentroCustoId = cc.CentroCustoId
                 ORDER BY CASE WHEN x.Situacao = N'DEVOLVIDO' THEN 1 ELSE 0 END, x.SaldoAberturaId DESC) s`;
const COLUNAS_DO_SALDO = `s.SaldoAberturaId, s.Valor, s.Situacao, s.ComprovanteArquivo, s.LancadoPor, s.LancadoEm, s.ValeEm, s.DevolvidoEm, s.Motivo,
           (SELECT COUNT(*) FROM FinSaldosAberturaVotos v WHERE v.SaldoAberturaId = s.SaldoAberturaId AND v.Voto = N'CONFIRMA') AS Confirmacoes`;

/** os titulares do Conselho Fiscal com assento ativo (os que votam), na ordem dos cargos */
async function conselheiros(pedirSql, hoje = hojeBrasilia()) {
  const r = await pedirSql().input("h", sql.Date, hoje).query(`
    SELECT a.MembroId, m.Nome, MIN(a.CargoOuFuncao) AS Cargo FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE o.Sigla = N'CONSELHO_FISCAL' AND a.CargoOuFuncao IN (N'TITULAR_1', N'TITULAR_2', N'TITULAR_3') AND a.DataFim IS NULL
      AND (a.DataTerminoPrevisao IS NULL OR a.DataTerminoPrevisao >= @h)
    GROUP BY a.MembroId, m.Nome ORDER BY MIN(a.CargoOuFuncao)`);
  return r.recordset.map((x) => ({ id: Number(x.MembroId), nome: x.Nome }));
}

/** o saldo como a tela o mostra (null: o centro nunca recebeu saldo) */
function saldoDaLinha(x) {
  if (!x.SaldoAberturaId) return null;
  const s = { id: Number(x.SaldoAberturaId), situacao: x.Situacao, valor: c(x.Valor), arquivo: x.ComprovanteArquivo, confirmacoes: Number(x.Confirmacoes) || 0,
    lancadoEm: dia(x.LancadoEm), valeEm: dia(x.ValeEm), devolvidoEm: dia(x.DevolvidoEm), motivo: x.Motivo || null };
  return { ...s, ...regra.situacaoTexto(s) };
}
const nomeDoCentro = (x) => (x.Tipo === "CONGREGACAO" && x.Congregacao ? x.Congregacao : x.Nome);

/** a Tesouraria Geral: os gerais, as congregações que já começaram (ou foram devolvidas), quantas faltam e os centros que podem receber o saldo */
async function painelGeral(pool) {
  const r = await pool.request().query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, cg.Nome AS Congregacao, ${COLUNAS_DO_SALDO}
    FROM FinCentrosCusto cc LEFT JOIN Congregacoes cg ON cg.CongregacaoId = cc.CongregacaoId
    ${SALDO_DO_CENTRO}
    WHERE cc.Ativo = 1 AND (cc.Tipo = 'GERAL' OR (cc.Tipo = 'CONGREGACAO' AND cg.Ativa = 1))
    ORDER BY ${ORDEM_GERAIS}, ISNULL(cg.Nome, cc.Nome)`);
  const linhas = r.recordset.map((x) => ({ centro: Number(x.CentroCustoId), codigo: x.Codigo, tipo: x.Tipo, nome: nomeDoCentro(x), saldo: saldoDaLinha(x) }));
  const livre = (x) => !x.saldo || x.saldo.situacao === "DEVOLVIDO";
  const congregacoes = linhas.filter((x) => x.tipo === "CONGREGACAO" && x.saldo)
    .sort((a, b) => (a.saldo.id < b.saldo.id ? 1 : -1));
  return {
    sucesso: true, nivel: "geral", hoje: hojeBrasilia(), saldoEm: regra.SALDO_EM,
    gerais: linhas.filter((x) => x.tipo === "GERAL"),
    congregacoes,
    faltam: linhas.filter((x) => x.tipo === "CONGREGACAO" && !x.saldo).length,
    opcoes: linhas.filter(livre).map((x) => ({ centro: x.centro, nome: x.nome, tipo: x.tipo }))
  };
}

/** o Conselho Fiscal: o que espera a conferência (com os votos de cada conselheiro) e o que já vale */
async function painelConselho(pool, eu) {
  const hoje = hojeBrasilia();
  const cons = await conselheiros(() => pool.request(), hoje);
  const r = await pool.request().query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, cg.Nome AS Congregacao, ${COLUNAS_DO_SALDO}
    FROM FinSaldosAbertura s JOIN FinCentrosCusto cc ON cc.CentroCustoId = s.CentroCustoId LEFT JOIN Congregacoes cg ON cg.CongregacaoId = cc.CongregacaoId
    WHERE s.Situacao IN (N'CONSELHO', N'VALE')
    ORDER BY s.LancadoEm, s.SaldoAberturaId;
    SELECT v.SaldoAberturaId, v.MembroId, v.Voto, v.Em FROM FinSaldosAberturaVotos v JOIN FinSaldosAbertura s ON s.SaldoAberturaId = v.SaldoAberturaId
    WHERE s.Situacao = N'CONSELHO' ORDER BY v.Em`);
  const [saldos, todosVotos] = r.recordsets;
  const votosDe = (id) => todosVotos.filter((v) => Number(v.SaldoAberturaId) === id).map((v) => ({ membro: Number(v.MembroId), voto: v.Voto, em: dia(v.Em) }));
  const souConselheiro = cons.some((x) => x.id === eu);
  const paraConferir = saldos.filter((x) => x.Situacao === "CONSELHO").map((x) => {
    const id = Number(x.SaldoAberturaId), votos = votosDe(id), nome = nomeDoCentro(x), valor = c(x.Valor);
    return {
      id, nome, tipo: regra.tipoTexto({ codigo: x.Codigo, tipo: x.Tipo }), lancado: regra.lancadoTexto(x.LancadoEm, hoje), valor, arquivo: x.ComprovanteArquivo,
      quem: regra.quemConferiu({ votos, eu, conselheiros: cons }), confirmacoes: votos.filter((v) => v.voto === "CONFIRMA").length,
      sinal: regra.sinalTexto({ valor, codigo: x.Codigo, nome }), votos: regra.votosDoCartao({ votos, eu, conselheiros: cons }),
      possoVotar: souConselheiro && Number(x.LancadoPor) !== eu && !votos.some((v) => v.membro === eu)
    };
  });
  const jaValem = saldos.filter((x) => x.Situacao === "VALE").map((x) => {
    const s = saldoDaLinha(x);
    return { id: s.id, nome: nomeDoCentro(x), arquivo: s.arquivo, valor: s.valor, detalhe: s.detalhe };
  });
  return { sucesso: true, nivel: "conselho", hoje, saldoEm: regra.SALDO_EM, maioria: regra.MAIORIA, conselheiros: regra.CONSELHEIROS, souConselheiro,
    paraConferir, jaValem };
}

/** a área: as congregações dela, quem já começou no sistema e a situação de cada saldo */
async function painelArea(pool, usuario) {
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "cg.CongregacaoId");
  let linhas = [];
  if (cond !== "") {
    const r = await pedido.query(`
      SELECT cg.CongregacaoId, cg.Nome AS Congregacao, ar.Nome AS Area, cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, ${COLUNAS_DO_SALDO}
      FROM Congregacoes cg LEFT JOIN Areas ar ON ar.AreaId = cg.AreaId
      LEFT JOIN FinCentrosCusto cc ON cc.CongregacaoId = cg.CongregacaoId AND cc.Tipo = 'CONGREGACAO'
      ${SALDO_DO_CENTRO}
      WHERE cg.Ativa = 1 ${cond ? "AND " + cond : ""}`);
    linhas = r.recordset.map((x) => {
      const s = saldoDaLinha(x);
      return { id: Number(x.CongregacaoId), nome: x.Congregacao, noSistema: regra.noSistemaTexto(s), valor: s && s.situacao !== "DEVOLVIDO" ? s.valor : null,
        situacao: s ? s.situacao : null, confirmacoes: s ? s.confirmacoes : 0, etiqueta: s ? s.etiqueta : regra.situacaoTexto(null).etiqueta,
        tom: s ? s.tom : regra.situacaoTexto(null).tom, lancadoEm: s ? s.lancadoEm : null, area: x.Area || "Sem área" };
    });
  }
  // quem começou primeiro, em cima; depois as que ainda não começaram, pelo nome
  const comecou = (x) => x.situacao === "VALE" || x.situacao === "CONSELHO";
  linhas.sort((a, b) => (comecou(a) !== comecou(b) ? (comecou(a) ? -1 : 1)
    : comecou(a) && a.lancadoEm !== b.lancadoEm ? (a.lancadoEm < b.lancadoEm ? -1 : 1) : a.nome.localeCompare(b.nome, "pt-BR")));
  // a área no título ("Saldos de abertura: Área 2") e as congregações no seletor "Vendo · Trocar"
  const areas = [...new Set(linhas.map((x) => x.area))];
  const congregacoes = linhas.map((x) => ({ id: x.id, nome: x.nome, area: x.area }));
  return { sucesso: true, nivel: "area", hoje: hojeBrasilia(), saldoEm: regra.SALDO_EM, area: areas.length === 1 ? areas[0] : null, numeros: regra.numerosDaArea(linhas),
    lista: linhas.map(({ area: _a, ...x }) => x), congregacoes };
}

/** os centros de custo e quais já têm saldo (o que espera ou o que vale), para conferir o lançamento */
async function centrosParaLancar(pedirSql) {
  const r = await pedirSql().query(`
    SELECT cc.CentroCustoId, cc.Codigo, cc.Nome, cc.Tipo, cc.Ativo, cg.Ativa, cg.Nome AS Congregacao,
           CASE WHEN EXISTS (SELECT 1 FROM FinSaldosAbertura s WHERE s.CentroCustoId = cc.CentroCustoId AND s.Situacao <> N'DEVOLVIDO') THEN 1 ELSE 0 END AS Tem
    FROM FinCentrosCusto cc LEFT JOIN Congregacoes cg ON cg.CongregacaoId = cc.CongregacaoId WHERE cc.Tipo IN ('GERAL', 'CONGREGACAO')`);
  const centros = new Map(), comAbertura = new Set();
  for (const x of r.recordset) {
    const id = Number(x.CentroCustoId);
    const ativo = x.Ativo === true || Number(x.Ativo) === 1;
    const congregacaoAtiva = x.Tipo === "GERAL" || x.Ativa === true || Number(x.Ativa) === 1;
    centros.set(id, { id, codigo: x.Codigo, tipo: x.Tipo, nome: nomeDoCentro(x), ativo: ativo && congregacaoAtiva });
    if (Number(x.Tem) === 1) comAbertura.add(id);
  }
  return { centros, comAbertura };
}

/** lançar: confere antes de guardar o comprovante (nada sobe com o pedido errado) e de novo dentro da trava */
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
    const r = await pedir().input("cc", sql.Int, v.centro).input("v", sql.Decimal(14, 2), L.decimalDoBanco(v.valor)).input("nome", sql.NVarChar(60), nome)
      .input("tipo", sql.NVarChar(40), comprovante.tipo).input("arq", sql.NVarChar(120), arquivo).input("por", sql.Int, por).query(`
        INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor)
        OUTPUT INSERTED.SaldoAberturaId VALUES (@cc, @v, @nome, @tipo, @arq, @por)`);
    const id = Number(r.recordset[0].SaldoAberturaId);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinSaldosAbertura", registroId: id, acao: "FIN_ABERTURA_LANCADA", usuarioId: por,
      dadosDepois: { centro: v.centro, valor: v.valor, arquivo } });
    ok = true;
    return { sucesso: true, id, mensagem: `Lançado: o saldo de ${ctx.centros.get(v.centro).nome} foi ao Conselho Fiscal. Só vale depois que a maioria confirmar.` };
  } finally {
    await fecharTransacao(t, ok);
    if (!ok) await apagar(nome);
  }
}

const MSG_VOTO = {
  VALE: "Confirmado: o saldo vale e entra no livro do centro de custo.",
  CONSELHO: "Confirmado. Falta 1 voto para o saldo valer.",
  DEVOLVIDO: "Devolvido à Tesouraria Geral, com o motivo."
};

/** o voto do conselheiro: confirma ou devolve; com 2 confirmações vale (nasce o movimento ABERTURA), com uma devolução volta à Geral */
async function votar(pool, { id, dados, eu }) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, TRAVA))) return { sucesso: false, conflito: true, mensagem: "Outro voto está sendo gravado agora. Tente de novo." };
    const cons = await conselheiros(pedir);
    // quem não é do Conselho Fiscal recebe a mesma resposta, exista o saldo ou não
    if (!cons.some((x) => x.id === eu)) return { sucesso: false, proibido: true, mensagem: "Só o Conselho Fiscal confere o saldo de abertura." };
    const s = (await pedir().input("id", sql.Int, id).query(`
      SELECT s.SaldoAberturaId, s.CentroCustoId, s.Valor, s.Situacao, s.LancadoPor FROM FinSaldosAbertura s WHERE s.SaldoAberturaId = @id`)).recordset[0];
    if (!s) return { naoExiste: true };
    const votos = (await pedir().input("id", sql.Int, id).query(`SELECT MembroId, Voto FROM FinSaldosAberturaVotos WHERE SaldoAberturaId = @id`))
      .recordset.map((v) => ({ membro: Number(v.MembroId), voto: v.Voto }));
    const v = regra.validarVoto(dados, { abertura: { situacao: s.Situacao, lancadoPor: Number(s.LancadoPor) }, eu, conselheiros: cons, votos });
    if (!v.ok) return { sucesso: false, proibido: !!v.proibido, conflito: !!v.conflito, mensagem: v.mensagem };
    await pedir().input("id", sql.Int, id).input("m", sql.Int, eu).input("voto", sql.NVarChar(8), v.voto).input("motivo", sql.NVarChar(300), v.motivo).query(`
      INSERT INTO FinSaldosAberturaVotos (SaldoAberturaId, MembroId, Voto, Motivo) VALUES (@id, @m, @voto, @motivo)`);
    const nova = regra.apurar([...votos, { membro: eu, voto: v.voto }]);
    const valor = c(s.Valor);
    let movimento = null;
    if (nova === "VALE") {
      if (valor !== 0) {
        movimento = Number((await pedir().input("cc", sql.Int, Number(s.CentroCustoId)).input("v", sql.Decimal(14, 2), L.decimalDoBanco(valor))
          .input("d", sql.Date, regra.DIA_DA_ABERTURA).input("desc", sql.NVarChar(300), `Saldo de abertura (${regra.SALDO_EM}), conferido pelo Conselho Fiscal`)
          .input("por", sql.Int, eu).query(`
            INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor)
            OUTPUT INSERTED.MovimentoId VALUES (@cc, 'ABERTURA', @v, @d, @desc, @por)`)).recordset[0].MovimentoId);
      }
      await pedir().input("id", sql.Int, id).input("mov", sql.Int, movimento).query(`
        UPDATE FinSaldosAbertura SET Situacao = N'VALE', ValeEm = SYSUTCDATETIME(), MovimentoId = @mov WHERE SaldoAberturaId = @id AND Situacao = N'CONSELHO'`);
    } else if (nova === "DEVOLVIDO") {
      await pedir().input("id", sql.Int, id).input("motivo", sql.NVarChar(300), v.motivo).query(`
        UPDATE FinSaldosAbertura SET Situacao = N'DEVOLVIDO', DevolvidoEm = SYSUTCDATETIME(), Motivo = @motivo WHERE SaldoAberturaId = @id AND Situacao = N'CONSELHO'`);
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "FinSaldosAbertura", registroId: id, acao: "FIN_ABERTURA_VOTO", usuarioId: eu,
      dadosDepois: { voto: v.voto, situacao: nova, movimento } });
    ok = true;
    return { sucesso: true, id, situacao: nova, mensagem: MSG_VOTO[nova] };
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

module.exports = { conselheiros, painelGeral, painelConselho, painelArea, lancar, votar, comprovante };
