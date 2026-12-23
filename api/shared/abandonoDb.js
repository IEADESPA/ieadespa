// shared/abandonoDb.js (FASE 10, Membros, missão B, fatia 4, #78) — o abandono no banco: a lista de cada nível, o caso, o pedido da congregação, a conferência da
// Geral, o registro da reunião da Câmara de liderança e a resposta da própria pessoa. A regra pura: shared/abandono.js. O escopo é filtrado no banco.
//
// Todo ato é uma transação curta com as travas sempre nesta ordem, a mesma da saída com carta (shared/saidaRol.js): a trava da escada da pessoa, a ficha e, por
// último, o procedimento. Nada de e-mail nem aviso aqui dentro: quem chama avisa depois do commit (shared/abandonoAvisos.js).
const { sql } = require("./db");
const { emTransacao } = require("./transacaoCurta");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { condicaoSqlEscopoPessoa, ehGeral } = require("./escopoRotas");
const { secretariaLocalDe } = require("./transferencias");
const { diaBrasiliaSql } = require("./dataBrasilia");
const { somarDias } = require("./abandonoDigital");
const estatuto = require("./estatuto");
const vacancia = require("./vacancia");
const licencaCandidatura = require("./licencaCandidatura");
const credencialDb = require("./credencialDb");
const travaPermissoes = require("./travaPermissoes");
const saidaRolDb = require("./saidaRolDb");
const { ROTULO_CARGO } = require("./escada");
const { congregacoesDe } = require("./saidasSecretaria");
const regras = require("./abandono");

const DIAS_NA_LISTA = 365;   // os casos que terminaram ficam um ano na lista
const DIA = (col) => `CONVERT(char(10), ${col}, 23)`;
const OCUPADA = "Outra alteração desta pessoa está em andamento. Tente de novo em instantes.";
const MOTIVO_SAIDA = { MATERIAL: "ABANDONO_MATERIAL", DIGITAL: "ABANDONO_DIGITAL" };

const SELECT_CASO = `
  SELECT pa.ProcedimentoId, pa.MembroId, pa.Tipo, pa.Status, ${DIA("pa.DataNotificacao")} AS DataNotificacao, ${diaBrasiliaSql("pa.CriadoEm")} AS AbertoEm,
         ${DIA("pa.DataEdital")} AS DataEdital, pa.PrazoDias, pa.AbertoPor, ab.Nome AS PedidoPor, pa.PedidoOnde, cf.Nome AS ConferidoPor, ${DIA("pa.ConferidoEm")} AS ConferidoEm,
         ${DIA("pa.DataHomologacao")} AS DataHomologacao, ${DIA("pa.CienciaEm")} AS CienciaEm, hm.Nome AS HomologadoPor, pa.AtaNumero, pa.MotivoDevolucao, ${DIA("pa.EncerradoEm")} AS EncerradoEm,
         en.Nome AS EncerradoPor, pa.MotivoEncerramento, pa.RespostaMembro, ${DIA("pa.RespondidoEm")} AS RespondidoEm, pa.CargosNaSaida,
         m.Nome, m.Sexo, m.Status AS StatusMembro, m.SituacaoMembro, ${DIA("m.DataAfastamento")} AS DataAfastamento, m.CongregacaoId, c.Nome AS Congregacao, a.Nome AS Area,
         d.Nome AS Departamento
    FROM ProcedimentosAbandono pa
    JOIN MembroReferencia m ON m.MembroId = pa.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN Areas a ON a.AreaId = c.AreaId
    LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    LEFT JOIN Departamentos d ON d.DepartamentoId = m.DepartamentoId
    LEFT JOIN MembroReferencia ab ON ab.MembroId = pa.AbertoPor
    LEFT JOIN MembroReferencia cf ON cf.MembroId = pa.ConferidoPor
    LEFT JOIN MembroReferencia hm ON hm.MembroId = pa.HomologadoPor
    LEFT JOIN MembroReferencia en ON en.MembroId = pa.EncerradoPor`;

// ---------- a leitura ----------
/** quem passou de 90 dias sem comunhão nas congregações em que quem olha é a secretaria local, sem pedido aberto; `quisVoltarEm`: o dia em que respondeu a um pedido anterior */
async function lerRadar(pool, visao, congregacoes, hoje) {
  const ids = congregacoes.filter((c) => secretariaLocalDe(visao, c.nome)).map((c) => c.id);
  if (!ids.length) return [];
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("eu", sql.Int, Number(visao.membroId))
    .input("limite", sql.Date, somarDias(hoje, -estatuto.DIAS_ABANDONO_MATERIAL))
    .query(`SELECT m.MembroId, m.Nome, d.Nome AS Departamento, c.Nome AS Congregacao, ${DIA("m.DataAfastamento")} AS Desde,
                   (SELECT ${DIA("MAX(v.RespondidoEm)")} FROM ProcedimentosAbandono v WHERE v.MembroId = m.MembroId AND v.RespostaMembro = N'VOLTAR' AND v.RespondidoEm >= m.DataAfastamento) AS QuisVoltarEm
              FROM MembroReferencia m
              JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
              LEFT JOIN Departamentos d ON d.DepartamentoId = m.DepartamentoId
             WHERE m.Status = N'ATIVO' AND m.SituacaoMembro = N'SEM_COMUNHAO' AND m.DataAfastamento <= @limite AND m.MembroId <> @eu
               AND m.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))
               AND NOT EXISTS (SELECT 1 FROM ProcedimentosAbandono pa WHERE pa.MembroId = m.MembroId AND pa.Status IN (N'NOTIFICADO', N'CONFERIDO'))
             ORDER BY m.DataAfastamento, m.Nome`);
  return (r.recordset || []).map((l) => ({ membroId: l.MembroId, nome: l.Nome, departamento: l.Departamento || null, congregacao: l.Congregacao, desde: l.Desde,
    dias: estatuto.diasDesde(l.Desde, hoje), quisVoltarEm: l.QuisVoltarEm || null }));
}

/** a lista de cada nível: os casos no escopo (os abertos de quem ainda está no rol e os que terminaram há até um ano) e, para a secretaria local, o radar */
async function lerPainel(pool, visao, hoje) {
  const pedido = pool.request().input("desde", sql.Date, somarDias(hoje, -DIAS_NA_LISTA));
  const escopo = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "e.Nome");
  const linhas = escopo === "" ? [] : (await pedido.query(`${SELECT_CASO}
     WHERE ((pa.Status IN (N'NOTIFICADO', N'CONFERIDO') AND m.Status = N'ATIVO')
            OR (pa.Status NOT IN (N'NOTIFICADO', N'CONFERIDO') AND COALESCE(pa.DataHomologacao, pa.EncerradoEm, pa.DataNotificacao) >= @desde))${escopo ? ` AND ${escopo}` : ""}
     ORDER BY pa.ProcedimentoId DESC`)).recordset || [];
  const congregacoes = await congregacoesDe(pool, visao);
  return { casos: linhas.map((l) => regras.montarCaso(l, hoje)), congregacoes: congregacoes.map(({ nome, area }) => ({ nome, area })),
    radar: ehGeral(visao) ? [] : await lerRadar(pool, visao, congregacoes, hoje) };
}

async function lerTentativas(pool, membroId, desde) {
  const r = await pool.request().input("m", sql.Int, membroId).input("desde", sql.Date, desde || null)
    .query(`SELECT c.Nome AS Canal, ${DIA("t.DataTentativa")} AS Dia FROM TentativasContatoAbandono t JOIN CanaisOficiaisComunicacao c ON c.CanalId = t.CanalId
             WHERE t.MembroId = @m AND (@desde IS NULL OR t.DataTentativa >= @desde) ORDER BY t.DataTentativa, t.TentativaId`);
  return (r.recordset || []).map((t) => ({ canal: t.Canal, dia: t.Dia }));
}
// os cargos e a função que ficam vagos na saída, com os nomes da carta
async function lerCargos(executor, membroId, hoje) {
  const f = await saidaRolDb.lerFontesDaCarta(executor, sql, membroId, hoje);
  if (!f) return [];
  const m = (await executor.request().input("m", sql.Int, membroId).query(`SELECT CargoMinisterial FROM MembroReferencia WHERE MembroId = @m`)).recordset[0];
  const funcao = m && m.CargoMinisterial && m.CargoMinisterial !== "MEMBRO" ? [ROTULO_CARGO[m.CargoMinisterial] || m.CargoMinisterial] : [];
  return [...f.cargos.filter((c) => c.ativo).map((c) => c.nome), ...funcao];
}

/** o caso aberto na tela, com as tentativas de contato; null se não existe ou está fora do escopo (a mesma resposta) */
async function lerCaso(pool, visao, id, hoje) {
  const pedido = pool.request().input("id", sql.Int, id);
  const escopo = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "e.Nome");
  if (escopo === "") return null;
  const l = ((await pedido.query(`${SELECT_CASO} WHERE pa.ProcedimentoId = @id${escopo ? ` AND ${escopo}` : ""}`)).recordset || [])[0];
  if (!l) return null;
  const c = regras.montarCaso(l, hoje);
  return { ...c, tentativas: await lerTentativas(pool, c.membroId, c.semComunhaoDesde),
    cargosDeHoje: c.onde === "PRAZO" || c.onde === "GERAL" || c.onde === "CAMARA" ? await lerCargos(pool, c.membroId, hoje) : [] };
}

/** o que a secretaria vê antes de pedir (r29-abandono, local). `alvo`: a pessoa já conferida no escopo */
async function lerPrevia(pool, alvo, hoje) {
  const l = (await pool.request().input("m", sql.Int, alvo.membroId)
    .query(`SELECT m.Nome, m.Sexo, m.Status, m.SituacaoMembro, ${DIA("m.DataAfastamento")} AS DataAfastamento, d.Nome AS Departamento,
                   (SELECT COUNT(*) FROM ProcedimentosAbandono pa WHERE pa.MembroId = m.MembroId AND pa.Status IN (N'NOTIFICADO', N'CONFERIDO')) AS Abertos
              FROM MembroReferencia m LEFT JOIN Departamentos d ON d.DepartamentoId = m.DepartamentoId WHERE m.MembroId = @m`)).recordset[0];
  const recusa = recusaDoPedido(l, hoje);
  if (recusa) return { ok: false, mensagem: recusa };
  return { ok: true, pessoa: { membroId: alvo.membroId, nome: l.Nome, sexo: l.Sexo || null, departamento: l.Departamento || null, congregacao: alvo.congregacaoNome },
    semComunhaoDesde: l.DataAfastamento, dias: estatuto.diasDesde(l.DataAfastamento, hoje), tentativas: await lerTentativas(pool, alvo.membroId, l.DataAfastamento),
    cargos: await lerCargos(pool, alvo.membroId, hoje), prazoAte: somarDias(hoje, estatuto.DIAS_PRAZO_DEFESA_ABANDONO) };
}
function recusaDoPedido(l, hoje) {
  if (!l || l.Status !== "ATIVO") return "Esta pessoa já não está no rol de membros.";
  if (Number(l.Abertos) > 0) return "Já existe um pedido de abandono desta pessoa em andamento.";
  return estatuto.elegivelAbandonoMaterial({ situacaoMembro: l.SituacaoMembro, dataAfastamento: l.DataAfastamento }, hoje) ? null
    : `O pedido é só para quem está há ${estatuto.DIAS_ABANDONO_MATERIAL} dias ou mais sem comunhão.`;
}

// ---------- os atos ----------
const recusar = (desistir) => async (mensagem) => { await desistir(); return { ok: false, mensagem }; };

/** o pedido da congregação: nasce NOTIFICADO, com os 15 dias contando de hoje. Devolve { ok, id, prazoAte, pessoa } */
async function pedir(pool, { alvo, quem, onde, hoje }) {
  return emTransacao(pool, async ({ rq, transacao, desistir }) => {
    const nao = recusar(desistir);
    if (!(await obterTrava(rq, `escada_${alvo.membroId}`))) return nao(OCUPADA);
    const l = (await rq().input("m", sql.Int, alvo.membroId)
      .query(`SELECT m.Nome, m.Email, m.Status, m.SituacaoMembro, ${DIA("m.DataAfastamento")} AS DataAfastamento, c.Nome AS Congregacao
                FROM MembroReferencia m WITH (UPDLOCK, HOLDLOCK) LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @m`)).recordset[0];
    if (!l || l.Congregacao !== alvo.congregacaoNome) return nao(regras.MUDOU);
    const abertos = (await rq().input("m", sql.Int, alvo.membroId)
      .query(`SELECT COUNT(*) AS N FROM ProcedimentosAbandono WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m AND Status IN (N'NOTIFICADO', N'CONFERIDO')`)).recordset[0];
    const recusa = recusaDoPedido({ ...l, Abertos: abertos.N }, hoje);
    if (recusa) return nao(recusa);
    const id = (await rq().input("m", sql.Int, alvo.membroId).input("hoje", sql.Date, hoje).input("por", sql.Int, quem).input("onde", sql.NVarChar(200), onde)
      .input("prazo", sql.Int, estatuto.DIAS_PRAZO_DEFESA_ABANDONO)
      .query(`INSERT INTO ProcedimentosAbandono (MembroId, Tipo, Status, DataNotificacao, PrazoDias, AbertoPor, PedidoOnde)
              OUTPUT INSERTED.ProcedimentoId VALUES (@m, N'MATERIAL', N'NOTIFICADO', @hoje, @prazo, @por, @onde)`)).recordset[0].ProcedimentoId;
    await registrarAuditoriaNaTransacao(transacao, { tabela: "ProcedimentosAbandono", registroId: id, acao: "Pediu o registro de abandono", usuarioId: quem,
      dadosDepois: { membroId: alvo.membroId, dataNotificacao: hoje, onde } });
    return { ok: true, id, prazoAte: somarDias(hoje, estatuto.DIAS_PRAZO_DEFESA_ABANDONO), pessoa: { membroId: alvo.membroId, nome: l.Nome, email: l.Email || null, congregacao: l.Congregacao } };
  });
}

// o caso relido com as travas, na ordem do alto do arquivo; null se não existe, false se a pessoa está ocupada
async function travarCaso(rq, { id, membroId, hoje }) {
  if (!(await obterTrava(rq, `escada_${membroId}`))) return false;
  await rq().input("m", sql.Int, membroId).query(`SELECT MembroId FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m`);
  await rq().input("id", sql.Int, id).query(`SELECT ProcedimentoId FROM ProcedimentosAbandono WITH (UPDLOCK, HOLDLOCK) WHERE ProcedimentoId = @id`);
  const l = ((await rq().input("id", sql.Int, id).query(`${SELECT_CASO} WHERE pa.ProcedimentoId = @id`)).recordset || [])[0];
  return l ? { ...regras.montarCaso(l, hoje), tipo: l.Tipo } : null;
}
// quem é a pessoa de cada caso, para pegar as travas em ordem de matrícula
async function pessoasDosCasos(pool, ids) {
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .query(`SELECT ProcedimentoId, MembroId FROM ProcedimentosAbandono WHERE ProcedimentoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) ORDER BY MembroId, ProcedimentoId`);
  return (r.recordset || []).map((l) => ({ id: l.ProcedimentoId, membroId: l.MembroId }));
}
/** um ato da Geral sobre um caso: `conferir(caso)` diz por que não (ou null) e `gravar({ rq, caso })` grava. { ok }, { ok: false, mensagem } ou null se o caso não existe */
async function atoDaGeral(pool, { id, quem, hoje, conferir, gravar, acao, depois = {} }) {
  const [alvo] = await pessoasDosCasos(pool, [id]);
  if (!alvo) return null;
  return emTransacao(pool, async ({ rq, transacao, desistir }) => {
    const nao = recusar(desistir);
    const caso = await travarCaso(rq, { ...alvo, hoje });
    if (caso === false) return nao(OCUPADA);
    const recusa = !caso ? regras.MUDOU : regras.ehDoProprio(caso, quem) ? regras.PROPRIO : conferir(caso);
    if (recusa) return nao(recusa);
    await gravar(rq().input("id", sql.Int, id).input("hoje", sql.Date, hoje).input("por", sql.Int, quem));
    await registrarAuditoriaNaTransacao(transacao, { tabela: "ProcedimentosAbandono", registroId: id, acao, usuarioId: quem, dadosDepois: { membroId: alvo.membroId, ...depois } });
    return { ok: true, nome: caso.nome };
  });
}
const conferir = (pool, { id, quem, hoje }) => atoDaGeral(pool, { id, quem, hoje, acao: "Conferiu o pedido de abandono e levou à Câmara de liderança",
  conferir: (c) => regras.recusaDaConferencia(c, quem),
  gravar: (p) => p.query(`UPDATE ProcedimentosAbandono SET Status = N'CONFERIDO', ConferidoPor = @por, ConferidoEm = @hoje WHERE ProcedimentoId = @id`) });
const devolver = (pool, { id, quem, hoje, motivo }) => atoDaGeral(pool, { id, quem, hoje, acao: "Devolveu o pedido de abandono à congregação", depois: { motivo },
  conferir: (c) => (c.onde === "GERAL" || c.onde === "PRAZO" ? null : regras.MUDOU),
  gravar: (p) => p.input("motivo", sql.NVarChar(regras.MOTIVO_MAX), motivo)
    .query(`UPDATE ProcedimentosAbandono SET Status = N'DEVOLVIDO', MotivoDevolucao = @motivo, EncerradoEm = @hoje, EncerradoPor = @por WHERE ProcedimentoId = @id`) });
const arquivar = (pool, { id, quem, hoje }) => atoDaGeral(pool, { id, quem, hoje, acao: "Arquivou o pedido de abandono: a pessoa voltou a frequentar",
  conferir: (c) => (["PRAZO", "GERAL", "CAMARA"].includes(c.onde) ? null : regras.MUDOU),
  gravar: (p) => p.query(`UPDATE ProcedimentosAbandono SET Status = N'ARQUIVADO', MotivoEncerramento = N'VOLTOU', EncerradoEm = @hoje, EncerradoPor = @por WHERE ProcedimentoId = @id`) });

// a aprovação de um caso, dentro da transação da reunião: a pessoa sai do rol no dia da reunião e os cargos ficam vagos na hora. A ciência é hoje, quando o aviso sai: dela
// contam o recurso e o apagamento
async function aprovar({ rq, executor, transacao }, caso, { data, ata, quem, hoje }) {
  const motivo = MOTIVO_SAIDA[caso.tipo] || MOTIVO_SAIDA.MATERIAL;
  const cargos = await lerCargos(executor, caso.membroId, hoje);
  await rq().input("id", sql.Int, caso.id).input("data", sql.Date, data).input("ata", sql.NVarChar(20), ata).input("por", sql.Int, quem).input("cargos", sql.NVarChar(sql.MAX), JSON.stringify(cargos)).input("hoje", sql.Date, hoje)
    .query(`UPDATE ProcedimentosAbandono SET Status = N'HOMOLOGADO', DataHomologacao = @data, CienciaEm = @hoje, HomologadoPor = @por, AtaNumero = @ata, CargosNaSaida = @cargos WHERE ProcedimentoId = @id`);
  await vacancia.encerrarVinculos(executor, sql, caso.membroId, motivo, quem);
  const saiu = await rq().input("m", sql.Int, caso.membroId).input("data", sql.Date, data).input("motivo", sql.NVarChar(200), motivo)
    .query(`UPDATE MembroReferencia SET Status = N'DESLIGADO', SituacaoMembro = N'SEM_COMUNHAO', DataSaida = @data, MotivoSaida = @motivo OUTPUT INSERTED.Email WHERE MembroId = @m`);
  await credencialDb.cancelarNoDesligamento(executor, caso.membroId, motivo, quem, transacao);
  await licencaCandidatura.encerrarLicencaAberta(executor, sql, caso.membroId, licencaCandidatura.MOTIVO_SAIDA_DO_ROL, hoje);
  return { motivoSaida: motivo, email: ((saiu.recordset || [])[0] || {}).Email || null };
}

/** o registro da reunião da Câmara: todos os casos decididos numa transação só, ou nenhum. `reuniao`: o que regras.validarReuniao devolveu. `sairam`: quem avisar depois do commit */
async function registrarReuniao(pool, { reuniao, quem, hoje }) {
  const pedidos = new Map(reuniao.casos.map((c) => [c.id, c]));
  const alvos = await pessoasDosCasos(pool, [...pedidos.keys()]);
  if (alvos.length !== pedidos.size) return { ok: false, mensagem: regras.MUDOU };
  return emTransacao(pool, async (t) => {
    const nao = recusar(t.desistir);
    // primeiro todas as travas e conferências (em ordem de matrícula); só depois grava
    const casos = [];
    for (const alvo of alvos) {
      const caso = await travarCaso(t.rq, { ...alvo, hoje });
      if (caso === false) return nao(OCUPADA);
      const recusa = caso ? regras.recusaDoResultado(caso, pedidos.get(alvo.id), reuniao.data, quem) : regras.MUDOU;
      if (recusa) return nao(recusa);
      casos.push(caso);
    }
    const sairam = [];
    for (const caso of casos) {
      const aprovado = pedidos.get(caso.id).resultado === "APROVADO";
      let motivoSaida;
      if (aprovado) {
        // a última pessoa que administra os acessos não sai (a mesma trava do falecimento); conferida caso a caso, depois das saídas de antes na mesma reunião
        const barra = await travaPermissoes.conferirUltimoNaTransacao(t.rq, sql, caso.membroId, hoje);
        if (barra) return nao(barra === "ULTIMO" ? `${caso.nome}: ${travaPermissoes.MENSAGEM_ULTIMO}` : OCUPADA);
        const saida = await aprovar(t, caso, { ...reuniao, quem, hoje });
        motivoSaida = saida.motivoSaida;
        sairam.push({ id: caso.id, membroId: caso.membroId, nome: caso.nome, email: saida.email });
      }
      else await t.rq().input("id", sql.Int, caso.id).input("data", sql.Date, reuniao.data).input("ata", sql.NVarChar(20), reuniao.ata).input("por", sql.Int, quem)
        .query(`UPDATE ProcedimentosAbandono SET Status = N'NAO_APROVADO', AtaNumero = @ata, EncerradoEm = @data, EncerradoPor = @por WHERE ProcedimentoId = @id`);
      await registrarAuditoriaNaTransacao(t.transacao, { tabela: "ProcedimentosAbandono", registroId: caso.id, usuarioId: quem,
        acao: aprovado ? "Registrou o abandono aprovado na reunião da Câmara de liderança" : "Registrou o abandono não aprovado na reunião da Câmara de liderança",
        dadosDepois: { membroId: caso.membroId, reuniao: reuniao.data, ata: reuniao.ata, ...(aprovado ? { motivoSaida, cienciaEm: hoje } : {}) } });
    }
    return { ok: true, aprovados: sairam.length, naoAprovados: casos.length - sairam.length, sairam };
  });
}

/** a carta de mudança arquiva o pedido que estiver aberto (chamada dentro da transação da saída, com a trava da pessoa). `por`: quem pediu a carta, se não foi a própria pessoa */
async function arquivarPelaSaida(rq, { membroId, dia, por = null, motivo }) {
  await rq().input("m", sql.Int, membroId).input("dia", sql.Date, dia).input("por", sql.Int, por).input("motivo", sql.NVarChar(10), motivo)
    .query(`UPDATE ProcedimentosAbandono SET Status = N'ARQUIVADO', MotivoEncerramento = @motivo, EncerradoEm = @dia, EncerradoPor = @por
             WHERE MembroId = @m AND Status IN (N'NOTIFICADO', N'CONFERIDO')`);
}

// ---------- a própria pessoa ----------
/** o aviso aberto da pessoa, ou null: { caso, congregacaoId } */
async function lerAvisoDaPessoa(pool, membroId, hoje) {
  const l = ((await pool.request().input("m", sql.Int, membroId)
    .query(`${SELECT_CASO} WHERE pa.MembroId = @m AND pa.Status IN (N'NOTIFICADO', N'CONFERIDO') AND m.Status = N'ATIVO' ORDER BY pa.ProcedimentoId DESC`)).recordset || [])[0];
  return l ? { caso: regras.montarCaso(l, hoje), congregacaoId: l.CongregacaoId } : null;
}
/** a resposta: VOLTAR arquiva o pedido; PASTOR só fica registrada. Vale até a Câmara decidir */
async function responder(pool, { membroId, resposta, hoje }) {
  const aberto = await lerAvisoDaPessoa(pool, membroId, hoje);
  if (!aberto) return { ok: false, mensagem: "Este aviso não está mais aberto." };
  const { id } = aberto.caso;
  return emTransacao(pool, async ({ rq, transacao, desistir }) => {
    const nao = recusar(desistir);
    const caso = await travarCaso(rq, { id, membroId, hoje });
    if (caso === false) return nao(OCUPADA);
    if (!caso || !["PRAZO", "GERAL", "CAMARA"].includes(caso.onde)) return nao("Este aviso não está mais aberto.");
    await rq().input("id", sql.Int, id).input("hoje", sql.Date, hoje).input("resposta", sql.NVarChar(10), resposta)
      .query(`UPDATE ProcedimentosAbandono SET RespostaMembro = @resposta, RespondidoEm = @hoje${resposta === "VOLTAR"
        ? ", Status = N'ARQUIVADO', MotivoEncerramento = N'VOLTOU', EncerradoEm = @hoje" : ""} WHERE ProcedimentoId = @id`);
    await registrarAuditoriaNaTransacao(transacao, { tabela: "ProcedimentosAbandono", registroId: id, usuarioId: membroId,
      acao: resposta === "VOLTAR" ? "Respondeu ao aviso: quer voltar a frequentar (o pedido foi arquivado)" : "Respondeu ao aviso: quer conversar com o pastor", dadosDepois: { membroId, resposta } });
    return { ok: true, caso, congregacaoId: aberto.congregacaoId };
  });
}

module.exports = { lerPainel, lerCaso, lerPrevia, pedir, conferir, devolver, arquivar, registrarReuniao, lerCargos, arquivarPelaSaida, lerAvisoDaPessoa, responder };
