// shared/estruturaPedidosAvisos.js (#235, decisão dele de 22/12/2026) — os avisos dos PEDIDOS DE MUDANÇA da congregação, o dos cultos e o do endereço:
//  - o pedido novo avisa quem responde na Secretaria Geral; o aviso SOME do sino quando o pedido deixa de esperar (aceito, recusado, atendido pela mudança
//    direta da ficha ou recusado porque a congregação fechou);
//  - quem pediu recebe a resposta.
// Tudo depois de gravado e por melhor esforço: a falha do aviso fica no log e não desfaz o pedido nem a resposta. As regras (NotificacaoRegras) são das
// migrações 225 e 228: nascem na hora, sem detector na rodada horária e sem e-mail.
const { sql } = require("./db");
const { resolverDestinatariosPorPermissao, criarNotificacao } = require("./notificacoes");
const { enviarCanaisNotificacao } = require("./notificacaoMotor");

const CATEGORIA = "ESTRUTURA";
const REGRA_NOVO = "ESTRUTURA_PEDIDO_NOVO"; // migração 228
// o que se pede e, da resposta, a regra e o texto de cada pedido: p = { CongNome, CultoTexto }
const RESPOSTAS = {
  EstruturaEnderecoPedidos: { pedido: "endereço", regra: "ENDERECO_PEDIDO_RESPONDIDO", // migração 225
    aceito: (p) => ({ titulo: `O endereço de ${p.CongNome} mudou`, mensagem: `A Secretaria Geral atendeu o pedido: o endereço de ${p.CongNome} já mudou na ficha e no site.` }),
    recusado: (p, motivo) => ({ titulo: `O pedido do endereço de ${p.CongNome} foi recusado`, mensagem: `A Secretaria Geral recusou a mudança do endereço de ${p.CongNome}: ${motivo}` }) },
  EstruturaAgendaPedidos: { pedido: "culto", regra: "CULTO_PEDIDO_RESPONDIDO", // migração 228
    aceito: (p) => ({ titulo: `O pedido do culto de ${p.CongNome} foi aceito`, mensagem: `A Secretaria Geral aceitou a mudança que ${p.CongNome} pediu: ${p.CultoTexto}. O site acompanha.` }),
    recusado: (p, motivo) => ({ titulo: `O pedido do culto de ${p.CongNome} foi recusado`, mensagem: `A Secretaria Geral recusou a mudança que ${p.CongNome} pediu (${p.CultoTexto}): ${motivo}` }) }
};
const conhecida = (tabela) => { if (!Object.hasOwn(RESPOSTAS, tabela)) throw new Error("tabela de pedido desconhecida"); return RESPOSTAS[tabela]; };
const melhorEsforco = async (oQue, fn) => { try { await fn(); } catch (e) { console.error(`[ESTRUTURA] ${oQue}:`, e && e.message); } };

async function avisar(pool, aviso) {
  const r = await criarNotificacao(pool, aviso);
  if (r.criada) await enviarCanaisNotificacao(pool, { ...aviso, notificacaoId: r.notificacaoId });
}

// tira do sino da Geral o aviso do pedido que não espera mais (o que ainda espera fica); repetir não muda nada
const tirarDoSino = (pool, tabela, pedidoId) => melhorEsforco("o aviso do pedido respondido não saiu do sino da Geral", () => pool.request()
  .input("regra", sql.NVarChar(60), REGRA_NOVO).input("tabela", sql.NVarChar(60), tabela).input("id", sql.Int, pedidoId)
  .query(`UPDATE n SET Arquivada = 1, ArquivadaEm = SYSUTCDATETIME() FROM Notificacoes n
    WHERE n.RegraChave = @regra AND n.ReferenciaTabela = @tabela AND n.ReferenciaId = @id AND n.Arquivada = 0
      AND NOT EXISTS (SELECT 1 FROM ${tabela} p WHERE p.PedidoId = @id AND p.Estado = N'PENDENTE')`));

// chegou um pedido: um aviso para cada um que responde (a mesma régua do exigirGeral da rota: "estrutura" no nível geral, com escopo de todas), fora quem
// pediu. `oQue`: o que se pede, em uma frase sem ponto final.
async function pedidoNovo(pool, visao, { tabela, pedidoId, congNome, oQue }) {
  const { pedido } = conhecida(tabela);
  await melhorEsforco("o aviso do pedido novo à Geral não saiu", async () => {
    const quem = (await resolverDestinatariosPorPermissao(pool, { permissao: "estrutura", nivel: "GLOBAL", soEscopoGeral: true }))
      .filter((d) => Number(d.membroId) !== Number(visao.membroId));
    await Promise.all(quem.map((d) => melhorEsforco("o aviso do pedido novo a uma pessoa da Geral não saiu", () => avisar(pool, { regraChave: REGRA_NOVO,
      destinatarioMembroId: d.membroId, categoria: CATEGORIA, titulo: `Pedido de mudança de ${pedido} de ${congNome}`,
      mensagem: `${congNome} pediu uma mudança. ${oQue}. Responda em Estrutura › Agenda padrão › Pedidos de mudança.`, referenciaTabela: tabela, referenciaId: pedidoId }))));
  });
  // a Geral pode ter respondido enquanto os avisos saíam: o de pedido que já não espera não fica esquecido no sino
  await tirarDoSino(pool, tabela, pedidoId);
}

// o pedido deixou de esperar: p = { Tabela, PedidoId, PedidoPor, RespondidoPor, CongNome, CultoTexto (nos cultos) }. Quem respondeu o próprio pedido já sabe
async function pedidoRespondido(pool, p, aceitou, motivo) {
  const resposta = conhecida(p.Tabela);
  await tirarDoSino(pool, p.Tabela, p.PedidoId);
  if (!p.PedidoPor || Number(p.PedidoPor) === Number(p.RespondidoPor)) return;
  await melhorEsforco("o aviso da resposta a quem pediu não saiu", () => avisar(pool, { regraChave: resposta.regra, destinatarioMembroId: Number(p.PedidoPor), categoria: CATEGORIA,
    ...(aceitou ? resposta.aceito(p) : resposta.recusado(p, motivo)), referenciaTabela: p.Tabela, referenciaId: p.PedidoId }));
}

module.exports = { pedidoNovo, pedidoRespondido };
