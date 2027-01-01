// shared/depRegrasDb.js (#194, 22/12/2026) — AS REGRAS dos relatórios dos departamentos (r39-campos, aprovada em 18/12/2026): os campos de cada um, a
// mensalidade e o rateio, e os quatro limites. Só a Secretaria Geral muda, pela tela; os outros veem as do que alcançam.
// O que já começou não muda: o campo e o prazo novos valem do mês de agora (ou do seguinte, se alguém já começou o relatório dele), e o rateio que já
// serviu a um relatório enviado nunca é regravado.
const { sql } = require("./db");
const datas = require("./dataBrasilia");
const L = require("./finLancamentos");
const D = require("./depDinheiro");
const R = require("./depRelatorios");
const { abrirTransacao, pedidoNaTransacao, fecharTransacao } = require("./finBlocosDb");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { campoDoBanco, regraDoBanco, prazoDoBanco } = require("./depFichaDb");

const nao = (mensagem, mais = {}) => ({ sucesso: false, mensagem, ...mais });
const NAO_EXISTE = nao("", { naoExiste: true });
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const desde = (mes) => `Vale a partir do relatório de ${L.nomeDoMes(mes)} de ${mes.slice(0, 4)}.`;
const DEPARTAMENTOS = `SELECT d.DepartamentoId, d.Nome, d.Sigla, d.Tipo FROM Departamentos d WHERE d.Ativo = 1
  AND EXISTS (SELECT 1 FROM SchemasRelatorioDepartamental s WHERE s.DepartamentoId = d.DepartamentoId AND s.DataVigenciaFim = '99991231')`;
/** o que se muda num campo que já existe: nem o do cadastro, nem o que é conta, nem o de cada domingo, nem os contribuintes */
const mudavel = (c) => R.digitavel(c) && !c.semanal && c.nome !== "contribuintes";

/** de que mês vale o rateio que se cadastrar agora: o primeiro, desde janeiro de 2027; o que ninguém usou ainda se corrige no lugar; o usado fica, e o novo vale do mês de agora */
const mesDoRateio = (ultima) => (!ultima ? R.COMECO : Number(ultima.Usada) === 0 ? iso(ultima.ValeDesde) : R.mesDaMudanca(datas.hojeBrasilia(), false));

/** os campos, o rateio e os prazos: o que vale agora e o que já está marcado para depois */
async function ler(pool, papeis) {
  const agora = R.mesDaMudanca(datas.hojeBrasilia(), false);
  const [deps, versoes, campos, regras, prazos, comecaram] = (await pool.request().input("a", sql.Int, Number(agora.slice(0, 4))).input("m", sql.Int, Number(agora.slice(5, 7))).query(`
    ${DEPARTAMENTOS} ORDER BY d.Numero, d.DepartamentoId;
    SELECT SchemaRelatorioId, DepartamentoId, DataVigenciaInicio FROM SchemasRelatorioDepartamental WHERE DataVigenciaFim = '99991231';
    SELECT c.SchemaRelatorioId, c.CampoFormularioId, c.NomeCampo, c.Rotulo, c.Grupo, c.Comportamento, c.TipoDado, c.PermiteSemanal FROM CamposFormularioDepartamental c
      JOIN SchemasRelatorioDepartamental s ON s.SchemaRelatorioId = c.SchemaRelatorioId WHERE s.DataVigenciaFim = '99991231' ORDER BY c.Ordem, c.CampoFormularioId;
    SELECT g.RegraId, g.DepartamentoId, g.ValeDesde, g.Mensalidade, g.Tipo, g.Percentual, g.ValorPorContribuinte, CASE WHEN EXISTS (SELECT 1 FROM RelatoriosDepartamentais r WHERE r.RegraId = g.RegraId) THEN 1 ELSE 0 END AS Usada
      FROM DepRegrasRateio g ORDER BY g.ValeDesde DESC;
    SELECT ValeDesde, DiaLocal, DiaArea, DiaGeral, DiaSecretaria FROM DepPrazos ORDER BY ValeDesde DESC;
    SELECT DISTINCT DepartamentoId FROM RelatoriosDepartamentais WHERE AnoReferencia = @a AND MesReferencia = @m`)).recordsets;
  const alcanca = (id) => papeis.some((p) => !p.departamentoId || p.departamentoId === id);
  const versao = (v, d) => v && { valeDesde: v.valeDesde.slice(0, 7), campos: campos.filter((c) => c.SchemaRelatorioId === v.id).map((c) => campoDoBanco(c, d.Tipo))
    .map((c) => ({ nome: c.nome, rotulo: c.rotulo, grupo: c.grupo, tipo: c.tipo, porDomingo: c.semanal, vem: c.automatico ? "CADASTRO" : !R.digitavel(c) ? "CONTA" : c.comportamento === "ESTADO" ? "MES_ANTERIOR" : "ANOTA", mudavel: mudavel(c) })) };
  return { sucesso: true, editar: papeis.some((p) => p.papel === "SECRETARIA"), /** de que mês vale o que se mudar agora: os prazos aqui; os campos e o rateio, em cada um */ prazosDe: agora.slice(0, 7), prazos: prazos.map(prazoDoBanco).map((p) => ({ ...p, valeDesde: p.valeDesde.slice(0, 7) })),
    departamentos: deps.filter((d) => alcanca(Number(d.DepartamentoId))).map((d) => {
      const lista = versoes.filter((v) => v.DepartamentoId === d.DepartamentoId).map((v) => ({ id: v.SchemaRelatorioId, valeDesde: iso(v.DataVigenciaInicio) }));
      return { id: Number(d.DepartamentoId), nome: d.Nome, sigla: R.siglaNaTela(d.Sigla, d.Nome), tipo: d.Tipo, formulario: versao(R.vigente(lista, agora), d), camposDe: R.mesDaMudanca(datas.hojeBrasilia(), comecaram.some((x) => x.DepartamentoId === d.DepartamentoId)).slice(0, 7),
        rateioDe: mesDoRateio(regras.find((r) => r.DepartamentoId === d.DepartamentoId)).slice(0, 7), depois: versao(lista.find((v) => v.valeDesde > agora), d) || null,
        rateios: regras.filter((r) => r.DepartamentoId === d.DepartamentoId).map(regraDoBanco).map((r) => ({ ...r, valeDesde: r.valeDesde.slice(0, 7), texto: D.textoDaRegra(r) })) };
    }) };
}

/** uma mudança por vez nas regras (a trava de aplicação), com a auditoria na mesma transação */
async function mudar(pool, por, fazer) {
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const pedir = () => pedidoNaTransacao(t);
    if (!(await obterTrava(pedir, "dep-regras"))) return nao("Outra pessoa está mudando as regras agora. Tente de novo.", { conflito: true });
    const r = await fazer(pedir);
    if (r.sucesso) await registrarAuditoriaNaTransacao(t, { tabela: "DepRegras", registroId: r.registro, acao: r.acao, usuarioId: por, dadosAntes: r.antes, dadosDepois: r.depois });
    ok = r.sucesso === true;
    return ok ? { sucesso: true, mensagem: r.mensagem, valeDesde: r.valeDesde.slice(0, 7) } : r;
  } finally {
    await fecharTransacao(t, ok);
  }
}
const acharDepartamento = async (pedir, id) => (await pedir().input("d", sql.Int, id).query(`${DEPARTAMENTOS} AND d.DepartamentoId = @d`)).recordset[0];

/** campo novo, campo mudado (o nome e de onde vem) ou campo que sai (`retirar`): sempre numa versão que vale do mês certo em diante */
const campo = (pool, departamentoId, { dados, por }) => mudar(pool, por, async (pedir) => {
  const dep = await acharDepartamento(pedir, departamentoId);
  if (!dep) return NAO_EXISTE;
  const mesDeAgora = R.mesDaMudanca(datas.hojeBrasilia(), false);
  const [ja, versoes, nomes] = (await pedir().input("d", sql.Int, departamentoId).input("a", sql.Int, Number(mesDeAgora.slice(0, 4))).input("m", sql.Int, Number(mesDeAgora.slice(5, 7))).query(`
    SELECT TOP 1 1 AS X FROM RelatoriosDepartamentais WITH (UPDLOCK, HOLDLOCK) WHERE AnoReferencia = @a AND MesReferencia = @m AND DepartamentoId = @d;
    SELECT SchemaRelatorioId, DataVigenciaInicio FROM SchemasRelatorioDepartamental WHERE DepartamentoId = @d AND DataVigenciaFim = '99991231';
    SELECT DISTINCT c.NomeCampo FROM CamposFormularioDepartamental c JOIN SchemasRelatorioDepartamental s ON s.SchemaRelatorioId = c.SchemaRelatorioId WHERE s.DepartamentoId = @d`)).recordsets;
  const mes = R.mesDaMudanca(datas.hojeBrasilia(), ja.length > 0);
  const base = R.vigente(versoes.map((v) => ({ id: Number(v.SchemaRelatorioId), valeDesde: iso(v.DataVigenciaInicio) })), mes);
  const campos = (await pedir().input("s", sql.Int, base.id).query(`SELECT CampoFormularioId, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal FROM CamposFormularioDepartamental WHERE SchemaRelatorioId = @s`))
    .recordset.map((c) => campoDoBanco(c, dep.Tipo));
  let novo = null, alvo = null, muda = null;
  if (dados.campo === undefined || dados.campo === null) {
    const l = R.lerCampoNovo(dados, nomes.map((x) => x.NomeCampo));
    if (!l.ok) return nao(l.mensagem);
    novo = l.campo;
    if (campos.some((c) => c.rotulo.toLowerCase() === novo.rotulo.toLowerCase())) return nao("Este relatório já tem um campo com esse nome.", { conflito: true });
  } else {
    alvo = campos.find((c) => c.nome === dados.campo);
    if (!alvo) return NAO_EXISTE;
    if (!mudavel(alvo)) return nao("Este campo vem do cadastro ou da conta: não se muda aqui.");
    if (dados.retirar !== true) {
      const rotulo = R.lerRotulo(dados.rotulo), vem = R.lerOrigem(dados.vem);
      if (!rotulo || !vem) return nao("Diga o nome do campo e de onde ele vem.");
      if (campos.some((c) => c !== alvo && c.rotulo.toLowerCase() === rotulo.toLowerCase())) return nao("Este relatório já tem um campo com esse nome.", { conflito: true });
      muda = { rotulo, comportamento: vem };
    }
  }
  // a versão que já começa neste mês é mudada no lugar (nenhum relatório a usa: senão o mês seria o seguinte); a mais antiga é copiada
  let schema = base.id;
  if (base.valeDesde !== mes) {
    schema = Number((await pedir().input("s", sql.Int, base.id).input("mes", sql.Date, mes).query(`
      DECLARE @n INT;
      INSERT INTO SchemasRelatorioDepartamental (DepartamentoId, DataVigenciaInicio, DataVigenciaFim, RotuloPapelLocal)
      SELECT DepartamentoId, @mes, '99991231', RotuloPapelLocal FROM SchemasRelatorioDepartamental WHERE SchemaRelatorioId = @s;
      SET @n = CAST(SCOPE_IDENTITY() AS INT);
      INSERT INTO CamposFormularioDepartamental (SchemaRelatorioId, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal, Ordem)
      SELECT @n, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal, Ordem FROM CamposFormularioDepartamental WHERE SchemaRelatorioId = @s;
      SELECT @n AS Id`)).recordset[0].Id);
  }
  const p = pedir().input("s", sql.Int, schema).input("nome", sql.NVarChar(60), novo ? novo.nome : alvo.nome);
  if (novo) {
    // no fim do grupo dele
    await p.input("rotulo", sql.NVarChar(150), novo.rotulo).input("grupo", sql.NVarChar(20), novo.grupo).input("comp", sql.NVarChar(10), novo.comportamento).input("tipo", sql.NVarChar(20), novo.tipo).query(`
      INSERT INTO CamposFormularioDepartamental (SchemaRelatorioId, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal, Ordem)
      SELECT @s, @nome, @rotulo, @grupo, @comp, @tipo, 0, ISNULL(MAX(CASE WHEN Grupo = @grupo THEN Ordem END), MAX(Ordem)) + 1 FROM CamposFormularioDepartamental WHERE SchemaRelatorioId = @s`);
  } else if (muda) {
    await p.input("rotulo", sql.NVarChar(150), muda.rotulo).input("comp", sql.NVarChar(10), muda.comportamento)
      .query(`UPDATE CamposFormularioDepartamental SET Rotulo = @rotulo, Comportamento = @comp WHERE SchemaRelatorioId = @s AND NomeCampo = @nome`);
  } else await p.query(`DELETE FROM CamposFormularioDepartamental WHERE SchemaRelatorioId = @s AND NomeCampo = @nome`);
  return { sucesso: true, registro: schema, acao: novo ? "DEP_CAMPO_NOVO" : muda ? "DEP_CAMPO_MUDADO" : "DEP_CAMPO_RETIRADO", antes: alvo, depois: novo || muda, valeDesde: mes, mensagem: desde(mes) };
});

/** a mensalidade e o rateio, a partir do mês certo (mesDoRateio) */
const rateio = (pool, departamentoId, { dados, por }) => mudar(pool, por, async (pedir) => {
  if (!(await acharDepartamento(pedir, departamentoId))) return NAO_EXISTE;
  const l = D.lerRegra(dados);
  if (!l.ok) return nao(l.mensagem);
  const ultima = (await pedir().input("d", sql.Int, departamentoId).query(`
    SELECT TOP 1 g.RegraId, g.ValeDesde, g.Mensalidade, g.Tipo, g.Percentual, g.ValorPorContribuinte,
           CASE WHEN EXISTS (SELECT 1 FROM RelatoriosDepartamentais r WITH (UPDLOCK, HOLDLOCK) WHERE r.RegraId = g.RegraId) THEN 1 ELSE 0 END AS Usada
    FROM DepRegrasRateio g WHERE g.DepartamentoId = @d ORDER BY g.ValeDesde DESC`)).recordset[0];
  const noLugar = ultima && Number(ultima.Usada) === 0;
  const mes = mesDoRateio(ultima);
  const g = l.regra, dec = (v) => (v === null ? null : L.decimalDoBanco(v));
  const p = pedir().input("mens", sql.Decimal(14, 2), dec(g.mensalidade)).input("tipo", sql.NVarChar(20), g.tipo).input("pct", sql.Decimal(5, 2), dec(g.percentual)).input("cada", sql.Decimal(14, 2), dec(g.valorPorContribuinte))
    .input("por", sql.Int, por);
  // a regra usada que já vale deste mês (só acontece se um relatório deste mês já foi enviado, o que o calendário não deixa) bate no índice único: 409
  const id = noLugar ? Number(ultima.RegraId) : null;
  if (noLugar) await p.input("id", sql.Int, id).query(`UPDATE DepRegrasRateio SET Mensalidade = @mens, Tipo = @tipo, Percentual = @pct, ValorPorContribuinte = @cada, CriadoPor = @por, CriadoEm = SYSUTCDATETIME() WHERE RegraId = @id`);
  const novo = noLugar ? id : Number((await p.input("d", sql.Int, departamentoId).input("mes", sql.Date, mes).query(`
    INSERT INTO DepRegrasRateio (DepartamentoId, ValeDesde, Mensalidade, Tipo, Percentual, ValorPorContribuinte, CriadoPor) OUTPUT INSERTED.RegraId VALUES (@d, @mes, @mens, @tipo, @pct, @cada, @por)`)).recordset[0].RegraId);
  return { sucesso: true, registro: novo, acao: "DEP_RATEIO", antes: ultima ? regraDoBanco(ultima) : null, depois: { ...g, valeDesde: mes }, valeDesde: mes, mensagem: desde(mes) };
});

/** os quatro limites, os mesmos para os 8: valem do relatório do mês de agora em diante */
const prazos = (pool, { dados, por }) => mudar(pool, por, async (pedir) => {
  const l = R.lerPrazos(dados);
  if (!l.ok) return nao(l.mensagem);
  const mes = R.mesDaMudanca(datas.hojeBrasilia(), false), p = l.prazos;
  const r = await pedir().input("mes", sql.Date, mes).input("l", sql.TinyInt, p.local).input("a", sql.TinyInt, p.area).input("g", sql.TinyInt, p.geral).input("s", sql.TinyInt, p.secretaria).input("por", sql.Int, por).query(`
    UPDATE DepPrazos SET DiaLocal = @l, DiaArea = @a, DiaGeral = @g, DiaSecretaria = @s, CriadoPor = @por, CriadoEm = SYSUTCDATETIME() WHERE ValeDesde = @mes;
    IF @@ROWCOUNT = 0 INSERT INTO DepPrazos (ValeDesde, DiaLocal, DiaArea, DiaGeral, DiaSecretaria, CriadoPor) VALUES (@mes, @l, @a, @g, @s, @por);
    SELECT PrazoId FROM DepPrazos WHERE ValeDesde = @mes`);
  return { sucesso: true, registro: Number(r.recordset[0].PrazoId), acao: "DEP_PRAZOS", antes: null, depois: { ...p, valeDesde: mes }, valeDesde: mes, mensagem: desde(mes) };
});

module.exports = { ler, campo, rateio, prazos };
