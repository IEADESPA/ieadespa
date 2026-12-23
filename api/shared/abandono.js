// shared/abandono.js (FASE 10, Membros, missão B, fatia 4, #78; r29-abandono e r31-abandono) — a regra pura do abandono: a congregação pede, a pessoa tem 15
// dias para se manifestar, a Geral confere (quem pediu não confere) e o caso só vale depois de aprovado na reunião da Câmara de liderança; no sistema fica só a
// data e o número da ata. Até lá a pessoa continua no rol. O banco: shared/abandonoDb.js. As rotas: api/Abandono e api/MeuAvisoAbandono.
const estatuto = require("./estatuto");
const { inicioPrazoDefesa, somarDias, dataIsoValida } = require("./abandonoDigital");
const { dataBr } = require("./saidaMembro");

const ABERTOS = Object.freeze(["NOTIFICADO", "CONFERIDO"]);
const RESULTADOS = Object.freeze(["APROVADO", "NAO_APROVADO", "OUTRA"]);
const MOTIVO_MAX = 500;
const CASOS_POR_REUNIAO = 50;
const ATA = /^[\p{L}\p{N}][\p{L}\p{N}./ -]{0,19}$/u;

const listaDoJson = (texto) => {
  try { const l = JSON.parse(texto || "[]"); return Array.isArray(l) ? l.filter((x) => typeof x === "string") : []; } catch (_) { return []; }
};

/**
 * o caso como as telas usam. `onde`: PRAZO (os 15 dias correndo; o último dia ainda é da pessoa), GERAL (esperando a conferência), CAMARA, APROVADO, DEVOLVIDO,
 * NAO_APROVADO ou ARQUIVADO.
 */
function montarCaso(l, hoje) {
  const inicio = inicioPrazoDefesa({ dataNotificacao: l.DataNotificacao, abertoEmBrasilia: l.AbertoEm, dataEdital: l.DataEdital });
  const prazoAte = inicio ? somarDias(inicio, Number(l.PrazoDias) || estatuto.DIAS_PRAZO_DEFESA_ABANDONO) : null;
  const onde = l.Status === "NOTIFICADO" ? (prazoAte && hoje > prazoAte ? "GERAL" : "PRAZO") : l.Status === "CONFERIDO" ? "CAMARA" : l.Status === "HOMOLOGADO" ? "APROVADO" : l.Status;
  const aprovado = onde === "APROVADO";
  const fim = l.DataHomologacao || l.EncerradoEm || hoje;
  return {
    id: l.ProcedimentoId, onde, membroId: l.MembroId, nome: l.Nome, sexo: l.Sexo || null, departamento: l.Departamento || null,
    congregacao: l.Congregacao || null, area: l.Area || null,
    semComunhaoDesde: l.DataAfastamento || null, diasSemComunhao: l.DataAfastamento ? estatuto.diasDesde(l.DataAfastamento, fim) : null,
    pedidoPorId: l.AbertoPor == null ? null : Number(l.AbertoPor), pedidoPor: l.PedidoPor || null, pedidoOnde: l.PedidoOnde || null, pedidoEm: l.DataNotificacao, prazoAte,
    resposta: l.RespostaMembro || null, respondidoEm: l.RespondidoEm || null,
    conferidoPor: l.ConferidoPor || null, conferidoEm: l.ConferidoEm || null,
    reuniao: aprovado ? l.DataHomologacao || null : onde === "NAO_APROVADO" ? l.EncerradoEm || null : null, ata: l.AtaNumero || null,
    registradoPor: aprovado ? l.HomologadoPor || null : onde === "NAO_APROVADO" ? l.EncerradoPor || null : null,
    // o recurso conta da ciência da pessoa (Estatuto, art. 11, § 3º, IV); nos homologados de antes, sem ela, da reunião
    cienciaEm: l.CienciaEm || null, recursoAte: aprovado && (l.CienciaEm || l.DataHomologacao) ? somarDias(l.CienciaEm || l.DataHomologacao, estatuto.DIAS_RECURSO_ASSEMBLEIA) : null,
    motivoDevolucao: l.MotivoDevolucao || null, encerradoEm: l.EncerradoEm || null, motivoEncerramento: l.MotivoEncerramento || null,
    cargos: listaDoJson(l.CargosNaSaida),
    noRol: l.StatusMembro === "ATIVO", 
    // o abandono digital é de quem não responde aos contatos: não depende de estar marcado sem comunhão
    semComunhao: l.Tipo === "DIGITAL" || l.SituacaoMembro === "SEM_COMUNHAO"
  };
}

/** de onde veio o pedido, quando não foi da congregação da pessoa ("Secretaria Geral": o procedimento aberto pela tela antiga); senão null */
const pedidoDeFora = (onde, congregacao) => (onde && onde !== `secretaria de ${congregacao}` ? onde : null);

const MUDOU = "Este caso já mudou enquanto você olhava. Abra de novo.";
const voltou = (c) => `${c.nome} voltou à comunhão: arquive o pedido.`;

const PROPRIO = "Ninguém decide o próprio caso: outra pessoa da Secretaria Geral faz isso.";
const ehDoProprio = (c, quem) => c.membroId === Number(quem);

/** por que a Geral ainda não pode conferir; null se pode */
function recusaDaConferencia(c, quem) {
  if (ehDoProprio(c, quem)) return PROPRIO;
  if (c.onde !== "PRAZO" && c.onde !== "GERAL") return MUDOU;
  if (!c.noRol) return `${c.nome} já saiu do rol de membros: não há o que conferir.`;
  if (c.pedidoPorId !== null && c.pedidoPorId === Number(quem)) return "Quem pediu não confere: outra pessoa da Secretaria Geral confere este caso.";
  if (c.onde === "PRAZO") return `A pessoa ainda pode se manifestar${c.prazoAte ? ` até ${dataBr(c.prazoAte)}` : ""}. A conferência é depois do prazo.`;
  return c.semComunhao ? null : voltou(c);
}

/** o registro da reunião: { ok, data, ata, casos } só com os decididos ("Outra reunião" fica esperando), ou { ok: false, mensagem } */
function validarReuniao(corpo, hoje) {
  const { data, ata, casos } = corpo && typeof corpo === "object" ? corpo : {};
  const nao = (mensagem) => ({ ok: false, mensagem });
  if (!dataIsoValida(data)) return nao("Escolha a data da reunião.");
  if (data > hoje) return nao("A data da reunião não pode ser depois de hoje.");
  if (typeof ata !== "string" || !ATA.test(ata.trim())) return nao("Escreva o número da ata, como 47 ou 47/2026.");
  if (!Array.isArray(casos) || !casos.length || casos.length > CASOS_POR_REUNIAO) return nao("Marque o resultado de cada caso.");
  if (casos.some((c) => !c || !Number.isSafeInteger(c.id) || c.id < 1 || !RESULTADOS.includes(c.resultado))) return nao("Marque o resultado de cada caso.");
  if (new Set(casos.map((c) => c.id)).size !== casos.length) return nao("Marque o resultado de cada caso.");
  const decididos = casos.filter((c) => c.resultado !== "OUTRA").map((c) => ({ id: c.id, resultado: c.resultado }));
  if (!decididos.length) return nao("Todos os casos ficaram para outra reunião: não há o que registrar.");
  return { ok: true, data, ata: ata.trim(), casos: decididos };
}

/** por que o resultado não vale para o caso; null se vale. `quem`: quem registra a reunião */
function recusaDoResultado(c, { resultado }, data, quem) {
  if (ehDoProprio(c, quem)) return PROPRIO;
  if (c.onde !== "CAMARA" || !c.noRol) return `O caso de ${c.nome} já mudou enquanto você olhava. Abra a tela de novo.`;
  if (c.conferidoEm && data < c.conferidoEm) return `A reunião não pode ser antes da conferência da Geral (${c.nome}: ${dataBr(c.conferidoEm)}).`;
  return resultado === "APROVADO" && !c.semComunhao ? voltou(c) : null;
}

module.exports = { pedidoDeFora, ABERTOS, MOTIVO_MAX, MUDOU, PROPRIO, ehDoProprio, montarCaso, recusaDaConferencia, validarReuniao, recusaDoResultado };
