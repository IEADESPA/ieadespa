// shared/estruturaEnderecoPedidosDb.js — os PEDIDOS DE MUDANÇA DO ENDEREÇO da congregação (#222, decisão dele de 22/12/2026). O endereço, o bairro, o CEP e o
// telefone vão ao site: só a Secretaria Geral muda. A congregação e a área mandam o pedido, com o porquê; nada muda na ficha nem no site até a Geral aceitar.
// O pedido guarda a ficha da hora em que foi feito e vale SÓ para os campos que quem pediu mudou (A.lerPedidoDeEndereco): a mudança direta da Geral não é
// desfeita por um pedido de antes. A ORDEM DAS TRAVAS é a do fechamento (shared/estruturaMudancasDb.js): primeiro a congregação, depois o pedido.
// O mesmo caminho dos pedidos dos cultos (shared/estruturaAgendaDb.js), numa tabela própria (migração 225): lá o pedido é de um culto da agenda.
// A rota é api/EstruturaAgenda. ESCOPO: a VISÃO da permissão "estrutura"; a congregação de fora responde igual à que não existe.
const auth = require("./auth");
const { sql } = require("./db");
const { ehGeral } = require("./escopoRotas");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { criarNotificacao } = require("./notificacoes");
const { enviarCanaisNotificacao } = require("./notificacaoMotor");
const regras = require("./estrutura");
const A = require("./estruturaAgenda");
const agendaDb = require("./estruturaAgendaDb");

const REGRA_RESPOSTA = "ENDERECO_PEDIDO_RESPONDIDO"; // migração 225
const DIAS_DA_RECUSA = 60; // como na recusa do pedido dos cultos: depois disso, some da ficha
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const quando = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);
// o endereço de uma linha: o do pedido (sem prefixo), o de quando pediram (Antes) ou o da ficha agora (Hoje)
const enderecoDe = (l, de = "") => ({ endereco: l[`${de}Endereco`] || null, bairroId: l[`${de}BairroId`] ? Number(l[`${de}BairroId`]) : null, bairro: l[`${de}Bairro`] || null,
  cep: l[`${de}Cep`] || null, telefone: l[`${de}Telefone`] || null });
const DO_PEDIDO = "p.Endereco, p.BairroId, p.Bairro, p.Cep, p.Telefone, p.AntesEndereco, p.AntesBairroId, p.AntesBairro, p.AntesCep, p.AntesTelefone";
const DE_HOJE = "c.Endereco AS HojeEndereco, c.BairroId AS HojeBairroId, c.Bairro AS HojeBairro, c.Cep AS HojeCep, c.Telefone AS HojeTelefone";
const ler = (p, hoje) => A.lerPedidoDeEndereco({ antes: enderecoDe(p, "Antes"), hoje, pedido: enderecoDe(p) });
const travarFicha = async (t, congregacaoId) => (await new sql.Request(t).input("id", sql.Int, congregacaoId)
  .query(`SELECT c.Nome, c.Ativa, ${DE_HOJE} FROM Congregacoes c WITH (UPDLOCK, ROWLOCK) WHERE c.CongregacaoId = @id`)).recordset[0];

// POST pedir-endereco/{id}: a congregação ou a área sugere
async function pedir(pool, visao, congregacaoId, corpo) {
  if (ehGeral(visao)) return recusa(400, "A Secretaria Geral muda o endereço direto, em “Guardar”.");
  const c = await agendaDb.lerCongregacao(pool, visao, congregacaoId);
  if (!c) return recusa(404, "Congregação não encontrada.");
  const x = A.validarPedidoDeEndereco(corpo);
  const { visto, erro } = x.erro ? x : A.validarVisto(corpo.visto);
  if (erro) return recusa(400, erro);
  try {
    return await agendaDb.naTransacao(pool, async (t) => {
      const ficha = await travarFicha(t, c.CongregacaoId);
      if (!ficha || !ficha.Ativa) return recusa(404, "Congregação não encontrada.");
      const atual = enderecoDe(ficha, "Hoje");
      if (visto && A.camposDoEndereco(atual, visto).length) return recusa(409, "A ficha mudou enquanto você escrevia. Confira o de hoje e mande de novo.");
      if (!A.camposDoEndereco(atual, x).length) return recusa(400, "Nada mudou: mude o endereço, o bairro, o CEP ou o telefone antes de mandar.");
      const r = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId).input("end", sql.NVarChar(300), x.endereco).input("b", sql.Int, x.bairroId)
        .input("cep", sql.NVarChar(10), x.cep).input("tel", sql.NVarChar(30), x.telefone).input("motivo", sql.NVarChar(500), x.motivo).input("por", sql.Int, visao.membroId || null)
        .input("aEnd", sql.NVarChar(300), atual.endereco).input("aB", sql.Int, atual.bairroId).input("aBairro", sql.NVarChar(150), atual.bairro)
        .input("aCep", sql.NVarChar(10), atual.cep).input("aTel", sql.NVarChar(30), atual.telefone)
        .query(`INSERT INTO EstruturaEnderecoPedidos (CongregacaoId, Endereco, BairroId, Bairro, Cep, Telefone, AntesEndereco, AntesBairroId, AntesBairro, AntesCep, AntesTelefone,
            Motivo, PedidoPor)
          OUTPUT INSERTED.PedidoId, INSERTED.Bairro
          SELECT @id, @end, BairroId, Nome, @cep, @tel, @aEnd, @aB, @aBairro, @aCep, @aTel, @motivo, @por FROM Bairros WHERE BairroId = @b AND Ativo = 1 AND Cidade = N'Parauapebas' AND UF = N'PA'`)).recordset[0];
      if (!r) return recusa(400, "Escolha o bairro da lista. Se ele não estiver lá, peça à Geral.");
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaEnderecoPedidos", registroId: r.PedidoId, acao: "INSERT", usuarioId: visao.membroId || null,
        dadosDepois: { congregacaoId: c.CongregacaoId, endereco: x.endereco, bairroId: x.bairroId, bairro: r.Bairro, cep: x.cep, telefone: x.telefone, motivo: x.motivo } });
      return { status: 201, body: { sucesso: true, pedidoId: r.PedidoId } };
    });
  } catch (e) {
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, "Já há um pedido de endereço desta congregação esperando a Geral.");
    throw e;
  }
}

// GET endereco/{id}: o pedido que espera e a última recusa (o motivo da Geral), junto do formulário. A congregação já foi conferida no alcance por quem chama.
async function daCongregacao(pool, congregacaoId) {
  const p = (await pool.request().input("id", sql.Int, congregacaoId).input("dias", sql.Int, DIAS_DA_RECUSA).query(`
    SELECT TOP 1 p.PedidoId, p.Estado, ${DO_PEDIDO}, ${DE_HOJE}, p.Motivo, p.PedidoEm, p.RespondidoEm, p.MotivoRecusa, m.Nome AS PorNome, m.CargoMinisterial AS PorMinisterial
    FROM EstruturaEnderecoPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId LEFT JOIN MembroReferencia m ON m.MembroId = p.PedidoPor
    WHERE p.CongregacaoId = @id AND (p.Estado = N'PENDENTE' OR p.RespondidoEm >= DATEADD(DAY, -@dias, SYSUTCDATETIME()))
    ORDER BY p.PedidoId DESC`)).recordset[0];
  if (!p || p.Estado === "ACEITO") return { pedido: null, recusa: null };
  const pedido = { id: p.PedidoId, ...ler(p, enderecoDe(p, "Hoje")).vale, motivo: p.Motivo, pedidoPor: p.PorNome ? regras.nomeComTitulo(p.PorNome, p.PorMinisterial) : null, pedidoEm: quando(p.PedidoEm) };
  return p.Estado === "PENDENTE" ? { pedido, recusa: null } : { pedido: null, recusa: { motivo: p.MotivoRecusa, em: quando(p.RespondidoEm) } };
}

// GET pedidos (só a Geral): os que esperam, com o endereço de HOJE (lido na hora) e o sugerido, para comparar lado a lado
async function pendentes(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`
    SELECT p.PedidoId, p.CongregacaoId, c.Nome AS CongNome, c.Numero, a.Nome AS AreaNome, ${DO_PEDIDO}, ${DE_HOJE}, p.Motivo, p.PedidoEm,
      m.Nome AS PorNome, m.CargoMinisterial AS PorMinisterial, cargo.Rotulo AS PorCargo
    FROM EstruturaEnderecoPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId LEFT JOIN Areas a ON a.AreaId = c.AreaId
    LEFT JOIN MembroReferencia m ON m.MembroId = p.PedidoPor
    ${agendaDb.CARGO_DE_QUEM_PEDIU}
    WHERE p.Estado = N'PENDENTE' ORDER BY p.PedidoEm, p.PedidoId`);
  return r.recordset.map((p) => {
    const agora = enderecoDe(p, "Hoje");
    return { id: p.PedidoId, congregacao: { id: p.CongregacaoId, nome: p.CongNome, numero: p.Numero === null || p.Numero === undefined ? null : Number(p.Numero) },
      area: p.AreaNome || null, hoje: agora, sugerido: ler(p, agora).vale,
      motivo: p.Motivo, pedidoPor: p.PorNome ? regras.nomeComTitulo(p.PorNome, p.PorMinisterial) : null, papel: p.PorCargo || null, pedidoEm: quando(p.PedidoEm) };
  });
}

// a resposta de um pedido já travado, com a trilha; `extra` diz como ele se encerrou sem o botão
async function gravarResposta(t, visao, pedidoId, estado, motivo, extra = {}) {
  await new sql.Request(t).input("id", sql.Int, pedidoId).input("estado", sql.NVarChar(10), estado).input("por", sql.Int, visao.membroId || null).input("motivo", sql.NVarChar(500), motivo)
    .query(`UPDATE EstruturaEnderecoPedidos SET Estado = @estado, RespondidoEm = SYSUTCDATETIME(), RespondidoPor = @por, MotivoRecusa = @motivo WHERE PedidoId = @id`);
  await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaEnderecoPedidos", registroId: pedidoId, acao: "UPDATE", usuarioId: visao.membroId || null,
    dadosAntes: { estado: "PENDENTE" }, dadosDepois: { estado, motivoRecusa: motivo, ...extra } });
}

// quem pediu fica sabendo (o sino e, se ligou os avisos, o celular); a falha do aviso não desfaz a resposta, que já está gravada
// p = { PedidoId, PedidoPor, CongNome }; também quando a congregação fecha (shared/estruturaMudancasDb.js)
async function avisarQuemPediu(pool, p, aceitou, motivo) {
  if (!p.PedidoPor) return;
  const aviso = aceitou ? { titulo: `O endereço de ${p.CongNome} mudou`, mensagem: `A Secretaria Geral atendeu o pedido: o endereço de ${p.CongNome} já mudou na ficha e no site.` }
    : { titulo: `O pedido do endereço de ${p.CongNome} foi recusado`, mensagem: `A Secretaria Geral recusou a mudança do endereço de ${p.CongNome}: ${motivo}` };
  const destino = { regraChave: REGRA_RESPOSTA, destinatarioMembroId: Number(p.PedidoPor), ...aviso, categoria: "ESTRUTURA" };
  try {
    const r = await criarNotificacao(pool, { ...destino, referenciaTabela: "EstruturaEnderecoPedidos", referenciaId: p.PedidoId });
    if (r.criada) await enviarCanaisNotificacao(pool, { ...destino, notificacaoId: r.notificacaoId });
  } catch (_) { /* melhor esforço */ }
}

// POST endereco/{id}: a Geral muda direto; a rota já recusa os outros antes do banco, e aqui de novo. Se a ficha ficou como um pedido que esperava, ele se
// encerra como atendido
async function mudarEndereco(pool, visao, congregacaoId, corpo) {
  if (!ehGeral(visao)) return recusa(403, A.SO_A_GERAL_MUDA_O_ENDERECO);
  const c = await agendaDb.lerCongregacao(pool, visao, congregacaoId);
  if (!c) return recusa(404, "Congregação não encontrada.");
  const x = A.validarEndereco(corpo);
  if (x.erro) return recusa(400, x.erro);
  const link = Object.prototype.hasOwnProperty.call(corpo, "mapsUrl") ? A.validarLinkDoMapa(corpo.mapsUrl) : null;
  if (link && link.erro) return recusa(400, link.erro);
  let atendido = null;
  const r = await agendaDb.naTransacao(pool, async (t) => {
    const g = await agendaDb.gravarEndereco(t, visao, c.CongregacaoId, x, { link });
    if (g.erro) return g;
    const p = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId)
      .query(`SELECT p.PedidoId, p.PedidoPor, ${DO_PEDIDO} FROM EstruturaEnderecoPedidos p WITH (UPDLOCK, ROWLOCK) WHERE p.CongregacaoId = @id AND p.Estado = N'PENDENTE'`)).recordset[0];
    if (p && ler(p, g.body).atendido) {
      await gravarResposta(t, visao, p.PedidoId, "ACEITO", null, { pelaMudancaDireta: true });
      atendido = { ...p, CongNome: c.Nome };
    }
    return g;
  });
  if (!r.erro && atendido) await avisarQuemPediu(pool, atendido, true);
  return r;
}

// POST responder-endereco/{id} (só a Geral): aceitar grava o que foi pedido na mesma transação (a ficha e o site); recusar pede o motivo
async function responder(pool, visao, pedidoIdRota, corpo) {
  const id = auth.idDeRota(pedidoIdRota);
  if (!id || !corpo || typeof corpo.aceitar !== "boolean") return recusa(400, "Pedido inválido.");
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim() : "";
  if (!corpo.aceitar && (!motivo || motivo.length > 500)) return recusa(400, "Escreva o motivo da recusa (até 500 letras): a secretaria da congregação vê.");
  const { visto, erro } = A.validarVisto(corpo.visto);
  if (erro) return recusa(400, erro);
  let p = null;
  const r = await agendaDb.naTransacao(pool, async (t) => {
    // de que congregação é (nunca muda), sem travar; depois a trava dela e, só então, a do pedido
    const alvo = (await new sql.Request(t).input("id", sql.Int, id).query("SELECT CongregacaoId FROM EstruturaEnderecoPedidos WHERE PedidoId = @id")).recordset[0];
    if (!alvo) return recusa(404, "Pedido não encontrado.");
    const ficha = await travarFicha(t, alvo.CongregacaoId);
    p = (await new sql.Request(t).input("id", sql.Int, id)
      .query(`SELECT p.PedidoId, p.Estado, p.PedidoPor, ${DO_PEDIDO} FROM EstruturaEnderecoPedidos p WITH (UPDLOCK, ROWLOCK) WHERE p.PedidoId = @id`)).recordset[0];
    p.CongNome = ficha.Nome;
    if (p.Estado !== "PENDENTE") return recusa(409, "Este pedido já foi respondido.");
    if (corpo.aceitar) {
      if (!ficha.Ativa) return recusa(409, "Esta congregação foi fechada: o endereço dela não muda mais.");
      const agora = enderecoDe(ficha, "Hoje"), { vale, campos, mudou } = ler(p, agora);
      // a Geral mudou depois o mesmo campo: não se grava calado; ela confere o de hoje (que volta em `visto`) e decide de novo
      if (mudou.length && !(visto && !A.camposDoEndereco(agora, visto).length)) return recusa(409, A.fichaMudouDepois(mudou));
      const g = await agendaDb.gravarEndereco(t, visao, alvo.CongregacaoId, vale, { pedidoId: p.PedidoId, mudaBairro: campos.includes("bairro") });
      if (g.erro) return recusa(409, "O bairro do pedido saiu da lista da cidade. Recuse o pedido e diga o porquê.");
    }
    const estado = corpo.aceitar ? "ACEITO" : "RECUSADO";
    await gravarResposta(t, visao, id, estado, corpo.aceitar ? null : motivo);
    return { status: 200, body: { sucesso: true, estado } };
  });
  if (!r.erro) await avisarQuemPediu(pool, p, corpo.aceitar, motivo);
  return r;
}

module.exports = { mudarEndereco, pedir, daCongregacao, pendentes, responder, avisarQuemPediu };
