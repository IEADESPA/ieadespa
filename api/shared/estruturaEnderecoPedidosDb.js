// shared/estruturaEnderecoPedidosDb.js — os PEDIDOS DE MUDANÇA DO ENDEREÇO da congregação (#222, decisão dele de 22/12/2026). O endereço, o bairro, o CEP e o
// telefone vão ao site: só a Secretaria Geral muda. A congregação e a área mandam o pedido, com o porquê; nada muda na ficha nem no site até a Geral aceitar.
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
const enderecoDe = (l) => ({ endereco: l.Endereco || null, bairro: l.Bairro || null, cep: l.Cep || null, telefone: l.Telefone || null });

// POST pedir-endereco/{id}: a congregação ou a área sugere
async function pedir(pool, visao, congregacaoId, corpo) {
  if (ehGeral(visao)) return recusa(400, "A Secretaria Geral muda o endereço direto, em “Guardar”.");
  const c = await agendaDb.lerCongregacao(pool, visao, congregacaoId);
  if (!c) return recusa(404, "Congregação não encontrada.");
  const x = A.validarPedidoDeEndereco(corpo);
  if (x.erro) return recusa(400, x.erro);
  try {
    return await agendaDb.naTransacao(pool, async (t) => {
      const atual = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId)
        .query(`SELECT Endereco, BairroId, Cep, Telefone, Ativa FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId = @id`)).recordset[0];
      if (!atual || !atual.Ativa) return recusa(404, "Congregação não encontrada.");
      if (A.mesmoEndereco(atual, x)) return recusa(400, "Nada mudou: mude o endereço, o bairro, o CEP ou o telefone antes de mandar.");
      const r = (await new sql.Request(t).input("id", sql.Int, c.CongregacaoId).input("end", sql.NVarChar(300), x.endereco).input("b", sql.Int, x.bairroId)
        .input("cep", sql.NVarChar(10), x.cep).input("tel", sql.NVarChar(30), x.telefone).input("motivo", sql.NVarChar(500), x.motivo).input("por", sql.Int, visao.membroId || null)
        .query(`INSERT INTO EstruturaEnderecoPedidos (CongregacaoId, Endereco, BairroId, Bairro, Cep, Telefone, Motivo, PedidoPor)
          OUTPUT INSERTED.PedidoId, INSERTED.Bairro
          SELECT @id, @end, BairroId, Nome, @cep, @tel, @motivo, @por FROM Bairros WHERE BairroId = @b AND Ativo = 1 AND Cidade = N'Parauapebas' AND UF = N'PA'`)).recordset[0];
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
    SELECT TOP 1 p.PedidoId, p.Estado, p.Endereco, p.Bairro, p.Cep, p.Telefone, p.Motivo, p.PedidoEm, p.RespondidoEm, p.MotivoRecusa, m.Nome AS PorNome, m.CargoMinisterial AS PorMinisterial
    FROM EstruturaEnderecoPedidos p LEFT JOIN MembroReferencia m ON m.MembroId = p.PedidoPor
    WHERE p.CongregacaoId = @id AND (p.Estado = N'PENDENTE' OR p.RespondidoEm >= DATEADD(DAY, -@dias, SYSUTCDATETIME()))
    ORDER BY p.PedidoId DESC`)).recordset[0];
  if (!p || p.Estado === "ACEITO") return { pedido: null, recusa: null };
  const pedido = { id: p.PedidoId, ...enderecoDe(p), motivo: p.Motivo, pedidoPor: p.PorNome ? regras.nomeComTitulo(p.PorNome, p.PorMinisterial) : null, pedidoEm: quando(p.PedidoEm) };
  return p.Estado === "PENDENTE" ? { pedido, recusa: null } : { pedido: null, recusa: { motivo: p.MotivoRecusa, em: quando(p.RespondidoEm) } };
}

// GET pedidos (só a Geral): os que esperam, com o endereço de HOJE (lido na hora) e o sugerido, para comparar lado a lado
async function pendentes(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`
    SELECT p.PedidoId, p.CongregacaoId, c.Nome AS CongNome, c.Numero, a.Nome AS AreaNome, p.Endereco, p.Bairro, p.Cep, p.Telefone, p.Motivo, p.PedidoEm,
      c.Endereco AS HojeEndereco, c.Bairro AS HojeBairro, c.Cep AS HojeCep, c.Telefone AS HojeTelefone, m.Nome AS PorNome, m.CargoMinisterial AS PorMinisterial, cargo.Rotulo AS PorCargo
    FROM EstruturaEnderecoPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId LEFT JOIN Areas a ON a.AreaId = c.AreaId
    LEFT JOIN MembroReferencia m ON m.MembroId = p.PedidoPor
    ${agendaDb.CARGO_DE_QUEM_PEDIU}
    WHERE p.Estado = N'PENDENTE' ORDER BY p.PedidoEm, p.PedidoId`);
  return r.recordset.map((p) => ({ id: p.PedidoId, congregacao: { id: p.CongregacaoId, nome: p.CongNome, numero: p.Numero === null || p.Numero === undefined ? null : Number(p.Numero) },
    area: p.AreaNome || null, hoje: enderecoDe({ Endereco: p.HojeEndereco, Bairro: p.HojeBairro, Cep: p.HojeCep, Telefone: p.HojeTelefone }), sugerido: enderecoDe(p),
    motivo: p.Motivo, pedidoPor: p.PorNome ? regras.nomeComTitulo(p.PorNome, p.PorMinisterial) : null, papel: p.PorCargo || null, pedidoEm: quando(p.PedidoEm) }));
}

// quem pediu fica sabendo (o sino e, se ligou os avisos, o celular); a falha do aviso não desfaz a resposta, que já está gravada
async function avisarQuemPediu(pool, p, aceitou, motivo) {
  if (!p.PedidoPor) return;
  const aviso = aceitou ? { titulo: `O endereço de ${p.CongNome} mudou`, mensagem: `A Secretaria Geral aceitou o pedido. O endereço de ${p.CongNome} já mudou na ficha e no site.` }
    : { titulo: `O pedido do endereço de ${p.CongNome} foi recusado`, mensagem: `A Secretaria Geral recusou a mudança do endereço de ${p.CongNome}: ${motivo}` };
  const destino = { regraChave: REGRA_RESPOSTA, destinatarioMembroId: Number(p.PedidoPor), ...aviso, categoria: "ESTRUTURA" };
  try {
    const r = await criarNotificacao(pool, { ...destino, referenciaTabela: "EstruturaEnderecoPedidos", referenciaId: p.PedidoId });
    if (r.criada) await enviarCanaisNotificacao(pool, { ...destino, notificacaoId: r.notificacaoId });
  } catch (_) { /* melhor esforço */ }
}

// POST responder-endereco/{id} (só a Geral): aceitar grava o endereço na mesma transação (a ficha e o site); recusar pede o motivo
async function responder(pool, visao, pedidoIdRota, corpo) {
  const id = auth.idDeRota(pedidoIdRota);
  if (!id || !corpo || typeof corpo.aceitar !== "boolean") return recusa(400, "Pedido inválido.");
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim() : "";
  if (!corpo.aceitar && (!motivo || motivo.length > 500)) return recusa(400, "Escreva o motivo da recusa (até 500 letras): a secretaria da congregação vê.");
  let p = null;
  const r = await agendaDb.naTransacao(pool, async (t) => {
    p = (await new sql.Request(t).input("id", sql.Int, id).query(`
      SELECT p.PedidoId, p.Estado, p.CongregacaoId, p.Endereco, p.BairroId, p.Cep, p.Telefone, p.PedidoPor, c.Nome AS CongNome, c.Ativa
      FROM EstruturaEnderecoPedidos p WITH (UPDLOCK, HOLDLOCK) JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId WHERE p.PedidoId = @id`)).recordset[0];
    if (!p) return recusa(404, "Pedido não encontrado.");
    if (p.Estado !== "PENDENTE") return recusa(409, "Este pedido já foi respondido.");
    if (corpo.aceitar) {
      if (!p.Ativa) return recusa(409, "Esta congregação foi fechada: o endereço dela não muda mais.");
      const g = await agendaDb.gravarEndereco(t, visao, p.CongregacaoId, { endereco: p.Endereco, bairroId: p.BairroId, cep: p.Cep, telefone: p.Telefone }, { pedidoId: p.PedidoId });
      if (g.erro) return recusa(409, "O bairro do pedido saiu da lista da cidade. Recuse o pedido e diga o porquê.");
    }
    const estado = corpo.aceitar ? "ACEITO" : "RECUSADO";
    await new sql.Request(t).input("id", sql.Int, id).input("estado", sql.NVarChar(10), estado).input("por", sql.Int, visao.membroId || null)
      .input("motivo", sql.NVarChar(500), corpo.aceitar ? null : motivo)
      .query(`UPDATE EstruturaEnderecoPedidos SET Estado = @estado, RespondidoEm = SYSUTCDATETIME(), RespondidoPor = @por, MotivoRecusa = @motivo WHERE PedidoId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaEnderecoPedidos", registroId: id, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { estado: "PENDENTE" }, dadosDepois: { estado, motivoRecusa: corpo.aceitar ? null : motivo } });
    return { status: 200, body: { sucesso: true, estado } };
  });
  if (!r.erro) await avisarQuemPediu(pool, p, corpo.aceitar, motivo);
  return r;
}

module.exports = { pedir, daCongregacao, pendentes, responder };
