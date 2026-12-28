// shared/estruturaMudancasDb.js — mudar uma congregação de área, fechar ou juntar (FASE 10, módulo 3, F10b; desenho aprovado: r35-mudar, 27/11/2026).
// As regras puras em shared/estruturaIgrejas.js; a rota em api/EstruturaIgrejas; a rotina das 7h em api/EstruturaRotina.
//
// As regras dele (23/11/2026): só a Geral muda de área e fecha (a rota passa por exigirGeral), com a senha de quem faz ("com o meu PIN" virou "com a
// minha senha" em 03/12). O PASSADO fica com a área antiga (dbo.VinculoCongregacaoArea) e o dinheiro e o histórico de antes ficam com o nome antigo
// ("Monte Sião (nº 12, fechada em 28/02/2027)"). A congregação que fecha se junta a outra, que a Geral escolhe: todos os membros passam de uma vez, com a
// ficha inteira (quem saiu do rol fica onde estava), o dízimo deles também; o ponto de culto passa; os cargos dela acabam (Motivo FECHAMENTO) e o acesso
// acaba junto; o que estava pendente dela (transferências, pedidos da agenda, cultos acrescentados) é desfeito, e o pedido de bairro passa para a que
// recebe. A numeração desce no DIA SEGUINTE (as que vêm depois descem um número), e o histórico guarda o número de cada época
// (dbo.EstruturaNumeroPeriodos).
// TÊM DATA (de hoje até um ano): ficam marcadas em dbo.EstruturaMudancas (uma por congregação; marcar de novo vale por cima) e valem no dia — na hora,
// quando a data é hoje; senão, a rotina das 7h. Valendo, as sessões caem (menos a de quem fez, quando é na hora): o escopo vai no bilhete pelo NOME das
// congregações, e quem tinha cargo na que fechou perde o acesso na hora (o bilhete levava a concessão; o fim antecipado do mandato derruba a sessão).
// A rotina percorre as mudanças do dia uma a uma, em ordem de data, cada uma na sua transação (são poucas: a fila de um dia, não uma lista que cresce),
// e antes de cada uma desce a numeração dos fechamentos de antes: o número de quem fecha é sempre o do dia em que fecha.
const auth = require("./auth");
const { sql } = require("./db");
const regras = require("./estrutura");
const R = require("./estruturaIgrejas");
const { naTransacao, recusa, NAO_ACHOU } = require("./estruturaMapaDb");
const { congregacaoNoAlcance } = require("./estruturaIgrejasDb");
const { moverDeArea } = require("./estruturaAreasDb");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { pedidoRespondido } = require("./estruturaPedidosAvisos");
const { TERRITORIO_PARADO, congregacaoPresa } = require("./distritoIntervencao");

const ROL = "ISNULL(m.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')";
const E_MEMBRO = "m.SituacaoMembro IN (N'EM_COMUNHAO', N'SEM_COMUNHAO', N'ARROLAMENTO')";
const num = (v) => (v === null || v === undefined ? null : Number(v));
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const violouUnicidade = (e) => !!e && (e.number === 2601 || e.number === 2627);
const porNumero = (a, b) => (a.numero ?? 99999) - (b.numero ?? 99999) || String(a.nome).localeCompare(String(b.nome), "pt-BR", { numeric: true });
const DIAS_DA_CHEGADA = 30;
const MAIS_DE_UMA = "Outra mudança foi marcada agora mesmo para esta congregação. Abra o formulário de novo.";
const MOTIVO_DO_FECHAMENTO = "A congregação fechou e se juntou a outra.";

// ---------- leituras comuns ----------
async function congregacaoAberta(rq, id, { travar = false } = {}) {
  const r = await rq().input("id", sql.Int, id).query(`
    SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome FROM Congregacoes c ${travar ? "WITH (UPDLOCK, ROWLOCK)" : ""}
    LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = @id AND c.Ativa = 1`);
  return r.recordset[0] || null;
}
const congregacaoDe = (c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: num(c.Numero), area: c.AreaId ? { id: c.AreaId, nome: c.AreaNome } : null });

// a mudança marcada (uma por congregação), do jeito que as telas mostram
const SELECT_MARCADA = `SELECT mu.MudancaId, mu.Tipo, mu.CongregacaoId, mu.Em, mu.Motivo, mu.AreaId, a.Nome AS AreaNome, mu.RecebeId, r.Nome AS RecebeNome,
    r.Numero AS RecebeNumero
  FROM EstruturaMudancas mu LEFT JOIN Areas a ON a.AreaId = mu.AreaId LEFT JOIN Congregacoes r ON r.CongregacaoId = mu.RecebeId`;
const marcadaDe = (x) => (x ? { mudancaId: x.MudancaId, tipo: x.Tipo, em: iso(x.Em), motivo: x.Motivo || null,
  area: x.AreaId ? { id: x.AreaId, nome: x.AreaNome } : null, recebe: x.RecebeId ? { id: x.RecebeId, nome: x.RecebeNome, numero: num(x.RecebeNumero) } : null } : null);
async function marcadaDa(rq, id) {
  return marcadaDe((await rq().input("id", sql.Int, id).query(`${SELECT_MARCADA} WHERE mu.CongregacaoId = @id AND mu.AplicadaEm IS NULL`)).recordset[0]);
}

// marcar de novo vale por cima: a marcada de antes sai (e vai para a trilha de quem marcou a nova)
async function tirarMarcada(rq, id) {
  const r = await rq().input("id", sql.Int, id).query(`DELETE FROM EstruturaMudancas
    OUTPUT DELETED.MudancaId, DELETED.Tipo, DELETED.AreaId, DELETED.RecebeId, CONVERT(char(10), DELETED.Em, 23) AS Em
    WHERE CongregacaoId = @id AND AplicadaEm IS NULL`);
  const x = r.recordset[0];
  return x ? { mudancaId: x.MudancaId, tipo: x.Tipo, areaId: x.AreaId || null, recebeId: x.RecebeId || null, em: x.Em } : null;
}

async function marcar(rq, { tipo, congregacaoId, areaDeId, areaId = null, recebeId = null, em, motivo = null, por }) {
  const r = await rq().input("tipo", sql.NVarChar(10), tipo).input("c", sql.Int, congregacaoId).input("de", sql.Int, areaDeId || null)
    .input("a", sql.Int, areaId).input("r", sql.Int, recebeId).input("em", sql.Date, em).input("mot", sql.NVarChar(500), motivo).input("por", sql.Int, por)
    .query(`INSERT INTO EstruturaMudancas (Tipo, CongregacaoId, AreaDeId, AreaId, RecebeId, Em, Motivo, PorMembroId)
            OUTPUT INSERTED.MudancaId VALUES (@tipo, @c, @de, @a, @r, @em, @mot, @por)`);
  return r.recordset[0].MudancaId;
}

// ---------- valer: mudar de área ----------
// mu = { mudancaId, congregacaoId, areaDeId, areaId, em, porMembroId }; `exceto` = a sessão de quem fez na hora (a rotina não tem)
// Na transação, um pedido por vez (a issue #197: o mssql 12 recusa o 2º pedido em paralelo, e o Promise.all daqui deixou a transação aberta na produção).
async function aplicarArea(t, mu, { exceto, via }) {
  const rq = () => new sql.Request(t);
  const cong = await congregacaoAberta(rq, mu.congregacaoId, { travar: true });
  const area = (await rq().input("a", sql.Int, mu.areaId).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @a AND Ativa = 1`)).recordset[0] || null;
  if (!cong || !area) return naoAplicada(t, mu, !cong ? "A congregação não está mais aberta." : "A área não está mais ativa.");
  // marcada antes, com o Distrito hoje sob intervenção (#233): o território não muda
  if (await congregacaoPresa(rq, [mu.congregacaoId], mu.areaId)) return naoAplicada(t, mu, TERRITORIO_PARADO);
  await moverDeArea(rq, [mu.congregacaoId], mu.areaId, mu.em);
  const resultado = { aplicada: true, areaDe: cong.AreaNome || null, area: area.Nome };
  await rq().input("id", sql.Int, mu.mudancaId).input("res", sql.NVarChar(2000), JSON.stringify(resultado))
    .query(`UPDATE EstruturaMudancas SET AplicadaEm = SYSUTCDATETIME(), Resultado = @res WHERE MudancaId = @id`);
  await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: mu.congregacaoId, acao: "MUDANCA_DE_AREA_APLICADA", usuarioId: mu.porMembroId,
    dadosAntes: { areaId: cong.AreaId || null }, dadosDepois: { mudancaId: mu.mudancaId, areaId: mu.areaId, desde: mu.em, via } });
  // o escopo vai no bilhete pelo nome das congregações: o pastor da área antiga deixa de ver, o da nova passa a ver
  const sessoesEncerradas = await auth.revogarTodasAsSessoes({ request: rq }, sql, { exceto });
  return { aplicada: true, tipo: "AREA", sessoesEncerradas };
}

// a mudança que não pôde valer (a congregação ou a área deixou de existir no caminho, ou o Distrito está sob intervenção): sai da fila, com o porquê, e fica na trilha
async function naoAplicada(t, mu, motivo) {
  await new sql.Request(t).input("id", sql.Int, mu.mudancaId).input("res", sql.NVarChar(2000), JSON.stringify({ aplicada: false, motivo }))
    .query(`UPDATE EstruturaMudancas SET AplicadaEm = SYSUTCDATETIME(), Resultado = @res WHERE MudancaId = @id`);
  await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: mu.congregacaoId, acao: "MUDANCA_NAO_APLICADA", usuarioId: mu.porMembroId,
    dadosDepois: { mudancaId: mu.mudancaId, motivo } });
  return { aplicada: false, motivo };
}

// ---------- valer: fechar e juntar ----------
// mu = { mudancaId, congregacaoId, recebeId, em, porMembroId }
async function aplicarFechamento(t, mu, { exceto, via }) {
  const rq = () => new sql.Request(t);
  const lados = (await rq().input("x", sql.Int, mu.congregacaoId).input("y", sql.Int, mu.recebeId).query(`
    SELECT CongregacaoId, Nome, Numero, Ativa FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId IN (@x, @y)`)).recordset;
  const x = lados.find((c) => c.CongregacaoId === mu.congregacaoId), y = lados.find((c) => c.CongregacaoId === mu.recebeId);
  if (!x || !x.Ativa) return naoAplicada(t, mu, "A congregação não está mais aberta.");
  if (!y || !y.Ativa) return naoAplicada(t, mu, "A congregação que ia receber não está mais aberta.");
  const r = await rq().input("x", sql.Int, mu.congregacaoId).input("y", sql.Int, mu.recebeId).input("d", sql.Date, mu.em).input("por", sql.Int, mu.porMembroId)
    .input("mu", sql.Int, mu.mudancaId).input("motivo", sql.NVarChar(500), MOTIVO_DO_FECHAMENTO).query(`
      DECLARE @movidos TABLE (MembroId INT PRIMARY KEY);
      DECLARE @recusados TABLE (Tabela NVARCHAR(60), PedidoId INT, PedidoPor INT, CultoTexto NVARCHAR(160));
      DECLARE @pontos INT, @cargos INT, @acessos INT, @transferencias INT, @pedidos INT, @cultos INT, @bairros INT;
      -- todos os do rol passam de uma vez, com a ficha inteira (o ponto de culto passa junto, então a ligação com ele fica); quem saiu do rol fica
      UPDATE m SET CongregacaoId = @y OUTPUT INSERTED.MembroId INTO @movidos FROM MembroReferencia m WHERE m.CongregacaoId = @x AND ${ROL};
      INSERT INTO EstruturaMembrosJuntados (MudancaId, MembroId) SELECT @mu, MembroId FROM @movidos;
      UPDATE d SET CongregacaoId = @y FROM Dizimistas d JOIN @movidos mv ON mv.MembroId = d.MembroId WHERE d.CongregacaoId = @x AND d.Ativo = 1;
      UPDATE ExtensoesTenda SET CongregacaoMaeId = @y WHERE CongregacaoMaeId = @x AND Ativa = 1 AND EmancipadaEm IS NULL;
      SET @pontos = @@ROWCOUNT;
      -- os cargos acabam no dia (o marcado para depois, no dia em que começaria) e o acesso acaba junto
      UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @d THEN Inicio ELSE @d END, Motivo = N'FECHAMENTO', EncerradoPor = @por
      WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @x AND EncerradoEm IS NULL AND Fim >= @d;
      SET @cargos = @@ROWCOUNT;
      UPDATE Lideranca SET AtivoAte = DATEADD(DAY, -1, @d) WHERE EscopoTipo = 'CONGREGACAO' AND EscopoId = @x AND (AtivoAte IS NULL OR AtivoAte >= @d);
      SET @acessos = @@ROWCOUNT;
      -- o que estava pendente dela
      UPDATE TransferenciasCongregacao SET Situacao = N'CANCELADA', CanceladoPor = @por, CanceladoEm = SYSUTCDATETIME()
      WHERE Situacao = N'PENDENTE' AND (CongregacaoOrigemId = @x OR CongregacaoDestinoId = @x);
      SET @transferencias = @@ROWCOUNT;
      UPDATE EstruturaAgendaPedidos SET Estado = N'RECUSADO', MotivoRecusa = @motivo, RespondidoPor = @por, RespondidoEm = SYSUTCDATETIME()
      OUTPUT N'EstruturaAgendaPedidos', INSERTED.PedidoId, INSERTED.PedidoPor, INSERTED.CultoTexto INTO @recusados
      WHERE CongregacaoId = @x AND Estado = N'PENDENTE';
      SET @pedidos = @@ROWCOUNT;
      UPDATE EstruturaEnderecoPedidos SET Estado = N'RECUSADO', MotivoRecusa = @motivo, RespondidoPor = @por, RespondidoEm = SYSUTCDATETIME()
      OUTPUT N'EstruturaEnderecoPedidos', INSERTED.PedidoId, INSERTED.PedidoPor, NULL INTO @recusados
      WHERE CongregacaoId = @x AND Estado = N'PENDENTE';
      SET @pedidos += @@ROWCOUNT;
      UPDATE EstruturaCultosAcrescentados SET Ativo = 0, TiradoEm = SYSUTCDATETIME(), TiradoPor = @por WHERE CongregacaoId = @x AND Ativo = 1;
      SET @cultos = @@ROWCOUNT;
      -- o bairro que ela pediu continua faltando na lista: o pedido passa para a que recebe
      UPDATE EstruturaBairroPedidos SET CongregacaoId = @y WHERE CongregacaoId = @x AND Estado = N'PENDENTE';
      SET @bairros = @@ROWCOUNT;
      -- fecha: o nome e o número ficam para o passado; a área e o número de cada época acabam no dia
      UPDATE Congregacoes SET Ativa = 0, FechadaEm = @d, JuntadaAId = @y WHERE CongregacaoId = @x;
      UPDATE VinculoCongregacaoArea SET DataFim = CASE WHEN DataInicio > @d THEN DataInicio ELSE @d END WHERE CongregacaoId = @x AND DataFim IS NULL;
      UPDATE EstruturaNumeroPeriodos SET Ate = CASE WHEN Desde > @d THEN Desde ELSE @d END WHERE CongregacaoId = @x AND Ate IS NULL;
      SELECT (SELECT COUNT(*) FROM @movidos) AS Pessoas,
             (SELECT COUNT(*) FROM @movidos mv JOIN MembroReferencia m ON m.MembroId = mv.MembroId WHERE ${E_MEMBRO}) AS Membros,
             @pontos AS Pontos, @cargos AS Cargos, @acessos AS Acessos, @transferencias AS Transferencias, @pedidos AS Pedidos, @cultos AS Cultos,
             @bairros AS Bairros;
      SELECT Tabela, PedidoId, PedidoPor, CultoTexto FROM @recusados;`);
  const n = r.recordset[0];
  const resultado = { aplicada: true, pessoas: n.Pessoas, membros: n.Membros, pontos: n.Pontos, cargos: n.Cargos, acessos: n.Acessos,
    transferencias: n.Transferencias, pedidos: n.Pedidos, cultos: n.Cultos, bairros: n.Bairros };
  await rq().input("id", sql.Int, mu.mudancaId).input("res", sql.NVarChar(2000), JSON.stringify(resultado))
    .query(`UPDATE EstruturaMudancas SET AplicadaEm = SYSUTCDATETIME(), Resultado = @res WHERE MudancaId = @id`);
  await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: mu.congregacaoId, acao: "CONGREGACAO_FECHADA", usuarioId: mu.porMembroId,
    dadosDepois: { mudancaId: mu.mudancaId, recebeId: mu.recebeId, em: mu.em, via,
      nomeDoPassado: R.nomeDoPassado({ nome: x.Nome, numero: num(x.Numero), fechadaEm: mu.em }), ...resultado } });
  // os cargos dela acabaram: quem os tinha perde o acesso NA HORA (o bilhete levava a concessão), e o escopo de todos muda de nome
  const sessoesEncerradas = await auth.revogarTodasAsSessoes({ request: rq }, sql, { exceto });
  return { ...resultado, tipo: "FECHAR", sessoesEncerradas, pedidosRecusados: r.recordsets[1].map((p) => ({ ...p, CongNome: x.Nome, RespondidoPor: mu.porMembroId })) };
}
// quem pediu uma mudança (o endereço ou o culto) à que fechou fica sabendo, e o aviso sai do sino da Geral; depois de gravado, e só do que valeu
async function avisarPedidosRecusados(pool, feito) {
  for (const p of (feito && feito.pedidosRecusados) || []) await pedidoRespondido(pool, p, false, MOTIVO_DO_FECHAMENTO);   // poucos: um por culto e um do endereço
}

// ---------- a numeração que desce no dia seguinte ----------
// os fechamentos já valendo, de antes de `dia`, cuja numeração ainda não desceu — na ordem certa (R.ordemDosFechamentos), cada um na sua transação
async function renumerarAte(pool, dia) {
  const r = await pool.request().input("dia", sql.Date, dia).query(`
    SELECT mu.MudancaId, CONVERT(char(10), mu.Em, 23) AS Em, c.Numero, mu.CongregacaoId, mu.PorMembroId FROM EstruturaMudancas mu
    JOIN Congregacoes c ON c.CongregacaoId = mu.CongregacaoId
    WHERE mu.Tipo = N'FECHAR' AND mu.AplicadaEm IS NOT NULL AND mu.RenumeradaEm IS NULL AND mu.Em < @dia AND c.Ativa = 0 AND c.FechadaEm IS NOT NULL`);
  const fila = R.ordemDosFechamentos(r.recordset.map((x) => ({ mudancaId: x.MudancaId, em: x.Em, numero: num(x.Numero), congregacaoId: x.CongregacaoId,
    porMembroId: x.PorMembroId })));
  let desceram = 0;
  for (const f of fila) {
    desceram += await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      const ainda = (await rq().input("id", sql.Int, f.mudancaId)
        .query(`SELECT MudancaId FROM EstruturaMudancas WITH (UPDLOCK, ROWLOCK) WHERE MudancaId = @id AND RenumeradaEm IS NULL`)).recordset[0];
      if (!ainda) return 0;   // outra rotina já desceu
      const x = await rq().input("id", sql.Int, f.mudancaId).input("n", sql.Int, f.numero).input("d", sql.Date, f.em).query(`
        DECLARE @mov TABLE (CongregacaoId INT PRIMARY KEY, Para INT NOT NULL);
        IF @n IS NOT NULL
          UPDATE Congregacoes SET Numero = Numero - 1 OUTPUT INSERTED.CongregacaoId, INSERTED.Numero INTO @mov WHERE Ativa = 1 AND Numero > @n;
        -- o número de cada época: o de antes vale até o dia do fechamento e o novo desde o dia seguinte; a congregação que abriu depois muda no lugar
        UPDATE p SET Numero = mv.Para FROM EstruturaNumeroPeriodos p JOIN @mov mv ON mv.CongregacaoId = p.CongregacaoId WHERE p.Ate IS NULL AND p.Desde > @d;
        UPDATE p SET Ate = @d FROM EstruturaNumeroPeriodos p JOIN @mov mv ON mv.CongregacaoId = p.CongregacaoId WHERE p.Ate IS NULL AND p.Desde <= @d;
        INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde)
        SELECT mv.CongregacaoId, mv.Para, DATEADD(DAY, 1, @d) FROM @mov mv
        WHERE NOT EXISTS (SELECT 1 FROM EstruturaNumeroPeriodos p WHERE p.CongregacaoId = mv.CongregacaoId AND p.Ate IS NULL);
        UPDATE EstruturaMudancas SET RenumeradaEm = SYSUTCDATETIME() WHERE MudancaId = @id;
        SELECT COUNT(*) AS Desceram FROM @mov;`);
      const n = x.recordset[0].Desceram;
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: f.congregacaoId, acao: "NUMERACAO_DESCEU", usuarioId: f.porMembroId,
        dadosDepois: { mudancaId: f.mudancaId, saiu: f.numero, desde: R.somaDias(f.em, 1), desceram: n } });
      return n;
    });
  }
  return desceram;
}

// ---------- a rotina das 7h (e a mudança marcada para hoje) ----------
// valem as mudanças até `hoje`, em ordem de data; uma que falhe não segura as outras (a falha volta contada, e a rotina fica vermelha)
async function aplicarMudancas(pool, hoje, { log } = {}) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`
    SELECT MudancaId, Tipo, CongregacaoId, AreaDeId, AreaId, RecebeId, CONVERT(char(10), Em, 23) AS Em, PorMembroId FROM EstruturaMudancas
    WHERE AplicadaEm IS NULL AND Em <= @hoje ORDER BY Em, MudancaId`);
  const resumo = { areas: 0, fechadas: 0, naoAplicadas: 0, desceram: 0, falhas: 0 };
  for (const x of r.recordset) {
    const mu = { mudancaId: x.MudancaId, tipo: x.Tipo, congregacaoId: x.CongregacaoId, areaDeId: x.AreaDeId, areaId: x.AreaId, recebeId: x.RecebeId, em: x.Em,
      porMembroId: x.PorMembroId };
    try {
      resumo.desceram += await renumerarAte(pool, mu.em);
      const feito = await naTransacao(pool, async (t) => {
        const ainda = (await new sql.Request(t).input("id", sql.Int, mu.mudancaId)
          .query(`SELECT MudancaId FROM EstruturaMudancas WITH (UPDLOCK, ROWLOCK) WHERE MudancaId = @id AND AplicadaEm IS NULL`)).recordset[0];
        if (!ainda) return { pulada: true };   // desmarcada ou já valendo
        return mu.tipo === "AREA" ? aplicarArea(t, mu, { via: "ROTINA" }) : aplicarFechamento(t, mu, { via: "ROTINA" });
      });
      if (feito.pulada) continue;
      await avisarPedidosRecusados(pool, feito);
      if (!feito.aplicada) resumo.naoAplicadas += 1;
      else if (feito.tipo === "AREA") resumo.areas += 1;
      else resumo.fechadas += 1;
    } catch (e) {
      resumo.falhas += 1;
      if (log && log.error) log.error("[EstruturaRotina] a mudança", mu.mudancaId, "falhou:", e && e.message);
    }
  }
  try {
    resumo.desceram += await renumerarAte(pool, hoje);
  } catch (e) {
    resumo.falhas += 1;
    if (log && log.error) log.error("[EstruturaRotina] a numeração falhou:", e && e.message);
  }
  return resumo;
}

// ---------- mudar de área (r35Mudar; só a Geral) ----------
async function formMudar(pool, idRota, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const rq = () => pool.request();
  const [c, areas, marcada] = await Promise.all([
    congregacaoAberta(rq, id),
    rq().query(`SELECT AreaId, Nome, Numero FROM Areas WHERE Ativa = 1`),
    marcadaDa(rq, id)
  ]);
  if (!c) return NAO_ACHOU;
  return {
    hoje,
    congregacao: congregacaoDe(c),
    areas: areas.recordset.filter((a) => a.AreaId !== c.AreaId).map((a) => ({ id: a.AreaId, nome: a.Nome, numero: num(a.Numero) })).sort(porNumero),
    marcada
  };
}

async function marcarMudanca(pool, visao, idRota, corpo, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const v = R.validarMudanca(corpo, hoje);
  if (!v.ok) return recusa(400, v.mensagem);
  if (!(await congregacaoAberta(() => pool.request(), id))) return NAO_ACHOU;
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const d = v.dados;
  try {
    return await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      const cong = await congregacaoAberta(rq, id, { travar: true });
      if (!cong) return NAO_ACHOU;
      const area = (await rq().input("a", sql.Int, d.areaId).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @a AND Ativa = 1`)).recordset[0];
      if (!area) return recusa(400, "Escolha a área da lista.");
      if (area.AreaId === cong.AreaId) return recusa(400, `${cong.Nome} já está na ${area.Nome}.`);
      if (await congregacaoPresa(rq, [id], area.AreaId)) return recusa(409, TERRITORIO_PARADO);
      const antes = await tirarMarcada(rq, id);
      const mudancaId = await marcar(rq, { tipo: "AREA", congregacaoId: id, areaDeId: cong.AreaId, areaId: area.AreaId, em: d.desde, motivo: d.motivo, por: visao.membroId });
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "MUDANCA_DE_AREA_MARCADA", usuarioId: visao.membroId || null,
        dadosDepois: { mudancaId, areaDeId: cong.AreaId || null, areaId: area.AreaId, desde: d.desde, motivo: d.motivo, via: conferida.via, ...(antes ? { substituiu: antes } : {}) } });
      let feito = null;
      if (d.desde === hoje) {
        feito = await aplicarArea(t, { mudancaId, congregacaoId: id, areaDeId: cong.AreaId, areaId: area.AreaId, em: hoje, porMembroId: visao.membroId },
          { exceto: visao.sid, via: "NA_HORA" });
      }
      return { status: 201, body: { sucesso: true, mudancaId, aplicada: !!(feito && feito.aplicada), congregacao: cong.Nome, area: area.Nome, desde: d.desde } };
    });
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, MAIS_DE_UMA);
    throw e;
  }
}

// ---------- fechar ou juntar (r35Juntar; só a Geral) ----------
async function formJuntar(pool, idRota, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const rq = () => pool.request();
  const [c, pessoas, pontos, cargos, congs, marcada, fechando] = await Promise.all([
    congregacaoAberta(rq, id),
    rq().input("id", sql.Int, id).query(`SELECT SUM(CASE WHEN ${E_MEMBRO} THEN 1 ELSE 0 END) AS Membros,
      SUM(CASE WHEN m.SituacaoMembro = N'CONGREGADO' THEN 1 ELSE 0 END) AS Congregados, COUNT(*) AS Pessoas
      FROM MembroReferencia m WHERE m.CongregacaoId = @id AND ${ROL}`),
    rq().input("id", sql.Int, id).query(`SELECT ExtensaoId, Nome, Bairro FROM ExtensoesTenda WHERE CongregacaoMaeId = @id AND Ativa = 1 AND EmancipadaEm IS NULL`),
    rq().input("id", sql.Int, id).input("hoje", sql.Date, hoje).input("dir", sql.NVarChar(80), regras.CARGO_DIRIGENTE).query(`
      SELECT SUM(CASE WHEN em.Inicio <= @hoje THEN 1 ELSE 0 END) AS Hoje,
             SUM(CASE WHEN em.Inicio <= @hoje AND ec.Nome = @dir THEN 1 ELSE 0 END) AS Dirigente
      FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = @id AND em.EncerradoEm IS NULL AND em.Fim >= @hoje`),
    rq().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.AreaId, a.Nome AS AreaNome FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1`),
    marcadaDa(rq, id),
    rq().query(`SELECT mu.CongregacaoId, mu.RecebeId, CONVERT(char(10), mu.Em, 23) AS Em, c.Nome FROM EstruturaMudancas mu
      JOIN Congregacoes c ON c.CongregacaoId = mu.CongregacaoId WHERE mu.Tipo = N'FECHAR' AND mu.AplicadaEm IS NULL`)
  ]);
  if (!c) return NAO_ACHOU;
  const p = pessoas.recordset[0] || {}, k = cargos.recordset[0] || {};
  const fecha = new Map(fechando.recordset.map((x) => [x.CongregacaoId, x.Em]));
  const recebendo = fechando.recordset.find((x) => x.RecebeId === id && x.CongregacaoId !== id);
  const outras = congs.recordset.filter((x) => x.CongregacaoId !== id).map((x) => ({ id: x.CongregacaoId, nome: x.Nome, numero: num(x.Numero) }));
  return {
    hoje,
    congregacao: congregacaoDe(c),
    fatos: {
      membros: Number(p.Membros) || 0, congregados: Number(p.Congregados) || 0, pessoas: Number(p.Pessoas) || 0,
      pontos: pontos.recordset.map((e) => ({ id: e.ExtensaoId, nome: e.Bairro || e.Nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      cargos: Number(k.Hoje) || 0, semDirigente: !(Number(k.Dirigente) > 0)
    },
    recebem: congs.recordset.filter((x) => x.CongregacaoId !== id).map((x) => ({ id: x.CongregacaoId, nome: x.Nome, numero: num(x.Numero),
      area: x.AreaId ? { id: x.AreaId, nome: x.AreaNome } : null, fecha: fecha.get(x.CongregacaoId) || null })).sort(porNumero),
    numeracao: R.renumeracao(outras, num(c.Numero)),
    totalDepois: outras.length,
    marcada,
    vaiReceber: recebendo ? { nome: recebendo.Nome, em: recebendo.Em } : null
  };
}

async function marcarFechamento(pool, visao, idRota, corpo, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const v = R.validarJuntar(corpo, hoje);
  if (!v.ok) return recusa(400, v.mensagem);
  if (!(await congregacaoAberta(() => pool.request(), id))) return NAO_ACHOU;
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const d = v.dados;
  // fecha hoje: antes, a numeração dos fechamentos de antes desce (se a rotina ainda não passou), para o número de quem fecha ser o de hoje
  if (d.em === hoje) await renumerarAte(pool, hoje);
  let feito = null;
  try {
    const r = await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      const lados = (await rq().input("x", sql.Int, id).input("y", sql.Int, d.recebeId).query(`
        SELECT CongregacaoId, Nome, AreaId, Ativa FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId IN (@x, @y)`)).recordset;
      const cong = lados.find((x) => x.CongregacaoId === id && x.Ativa);
      if (!cong) return NAO_ACHOU;
      const y = lados.find((x) => x.CongregacaoId === d.recebeId && x.Ativa);
      // um pedido por vez na transação (a issue #197)
      const fechaTambem = ((await rq().input("y", sql.Int, d.recebeId).query(`SELECT CONVERT(char(10), Em, 23) AS Em FROM EstruturaMudancas
          WHERE CongregacaoId = @y AND Tipo = N'FECHAR' AND AplicadaEm IS NULL`)).recordset[0] || {}).Em || null;
      const vaiReceber = (await rq().input("x", sql.Int, id).query(`SELECT TOP 1 c.Nome, CONVERT(char(10), mu.Em, 23) AS Em FROM EstruturaMudancas mu
          JOIN Congregacoes c ON c.CongregacaoId = mu.CongregacaoId WHERE mu.RecebeId = @x AND mu.AplicadaEm IS NULL`)).recordset[0] || null;
      const erro = R.conferirFechamento({ id, recebe: y ? { id: y.CongregacaoId, nome: y.Nome } : null, fechaTambem,
        vaiReceber: vaiReceber ? { nome: vaiReceber.Nome, em: vaiReceber.Em } : null });
      if (erro) return recusa(erro.status, erro.mensagem);
      const antes = await tirarMarcada(rq, id);
      const mudancaId = await marcar(rq, { tipo: "FECHAR", congregacaoId: id, areaDeId: cong.AreaId, recebeId: y.CongregacaoId, em: d.em, por: visao.membroId });
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "FECHAMENTO_MARCADO", usuarioId: visao.membroId || null,
        dadosDepois: { mudancaId, recebeId: y.CongregacaoId, em: d.em, via: conferida.via, ...(antes ? { substituiu: antes } : {}) } });
      if (d.em === hoje) {
        feito = await aplicarFechamento(t, { mudancaId, congregacaoId: id, recebeId: y.CongregacaoId, em: hoje, porMembroId: visao.membroId },
          { exceto: visao.sid, via: "NA_HORA" });
      }
      const body = { sucesso: true, mudancaId, aplicada: !!(feito && feito.aplicada), congregacao: cong.Nome, recebe: y.Nome, em: d.em };
      if (feito && feito.aplicada) Object.assign(body, { pessoas: feito.pessoas, membros: feito.membros, pontos: feito.pontos, cargos: feito.cargos });
      return { status: 201, body };
    });
    if (!r.erro) await avisarPedidosRecusados(pool, feito);
    return r;
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, MAIS_DE_UMA);
    throw e;
  }
}

// ---------- desmarcar (só a Geral): a mudança marcada sai, e fica na trilha ----------
async function desmarcar(pool, visao, idRota) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  return naTransacao(pool, async (t) => {
    const rq = () => new sql.Request(t);
    const antes = await tirarMarcada(rq, id);
    if (!antes) return recusa(409, "Não há mudança marcada para esta congregação.");
    await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "MUDANCA_DESMARCADA", usuarioId: visao.membroId || null, dadosAntes: antes });
    return { status: 200, body: { sucesso: true, tipo: antes.tipo, em: antes.em } };
  });
}

// ---------- os que chegaram (r35MuLocal; quem alcança a congregação que recebeu): nos 30 dias depois do fechamento ----------
async function chegaram(pool, visao, idRota, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const c = await congregacaoNoAlcance(() => pool.request(), visao, id);
  if (!c) return NAO_ACHOU;
  const mu = (await pool.request().input("id", sql.Int, id).input("desde", sql.Date, R.somaDias(hoje, -DIAS_DA_CHEGADA)).input("hoje", sql.Date, hoje).query(`
    SELECT TOP 1 mu.MudancaId, CONVERT(char(10), mu.Em, 23) AS Em, mu.Resultado, x.CongregacaoId, x.Nome, x.Numero FROM EstruturaMudancas mu
    JOIN Congregacoes x ON x.CongregacaoId = mu.CongregacaoId
    WHERE mu.RecebeId = @id AND mu.Tipo = N'FECHAR' AND mu.AplicadaEm IS NOT NULL AND x.FechadaEm IS NOT NULL AND mu.Em >= @desde AND mu.Em <= @hoje
    ORDER BY mu.Em DESC, mu.MudancaId DESC`)).recordset[0];
  if (!mu) return { hoje, chegada: null };
  // só quem chegou e continua aqui (quem já se transferiu para outra não é mais desta congregação)
  const r = await pool.request().input("mu", sql.Int, mu.MudancaId).input("id", sql.Int, id).query(`
    SELECT TOP 2000 m.MembroId, m.Nome, m.CargoMinisterial, m.DataAdmissao, m.SituacaoMembro FROM EstruturaMembrosJuntados j
    JOIN MembroReferencia m ON m.MembroId = j.MembroId WHERE j.MudancaId = @mu AND m.CongregacaoId = @id AND ${ROL} ORDER BY m.Nome, m.MembroId`);
  let resultado = {};
  try { resultado = JSON.parse(mu.Resultado || "{}") || {}; } catch (_) { resultado = {}; }
  const pessoas = r.recordset.map((m) => ({ membroId: m.MembroId, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), desde: iso(m.DataAdmissao),
    congregado: m.SituacaoMembro === "CONGREGADO" }));
  return {
    hoje,
    chegada: { mudancaId: mu.MudancaId, em: mu.Em, de: { id: mu.CongregacaoId, nome: mu.Nome, numero: num(mu.Numero) }, recebe: c.Nome,
      membros: pessoas.filter((x) => !x.congregado).length, pontos: Number(resultado.pontos) || 0, pessoas }
  };
}

// a congregação que chega à área numa mudança marcada (r35MuArea), para o aviso e a lista da ficha da área
async function chegandoNaArea(pool, areaId, hoje) {
  const r = await pool.request().input("a", sql.Int, areaId).input("hoje", sql.Date, hoje).input("dir", sql.NVarChar(80), regras.CARGO_DIRIGENTE).query(`
    SELECT mu.CongregacaoId, c.Nome, c.Numero, CONVERT(char(10), mu.Em, 23) AS Em, de.Nome AS AreaDe, d.Nome AS Dirigente, d.CargoMinisterial
    FROM EstruturaMudancas mu JOIN Congregacoes c ON c.CongregacaoId = mu.CongregacaoId AND c.Ativa = 1
    LEFT JOIN Areas de ON de.AreaId = c.AreaId
    OUTER APPLY (SELECT TOP 1 m.Nome, m.CargoMinisterial FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nome = @dir
                 JOIN MembroReferencia m ON m.MembroId = em.MembroId
                 WHERE em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = c.CongregacaoId AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje) d
    WHERE mu.Tipo = N'AREA' AND mu.AreaId = @a AND mu.AplicadaEm IS NULL`);
  return r.recordset.map((x) => ({ id: x.CongregacaoId, nome: x.Nome, numero: num(x.Numero), em: x.Em, de: x.AreaDe || null,
    dirigente: x.Dirigente ? regras.nomeComTitulo(x.Dirigente, x.CargoMinisterial) : null })).sort(porNumero);
}

module.exports = { formMudar, marcarMudanca, formJuntar, marcarFechamento, desmarcar, chegaram, chegandoNaArea, aplicarMudancas, renumerarAte };
