// shared/finTesouro.js (FASE 10, Financeiro, parte 9, issue #126, 08/12/2026) — a REGRA PURA do TESOURO: os 3 centros de custo da Geral, que
// recebem o que o rateio divide dos 60% (shared/finRateio.js) e pagam as saídas. As consultas em shared/finTesouroDb.js (o painel) e em
// shared/finCentrosDb.js (o livro de cada centro, o mesmo dos departamentos, com o conjunto "tesouro"); a rota FinTesouro (financeiro/tesouro).
//
// - O Presidente (a prebenda: os 30% menos o dízimo do pastor), o Tesouro Geral (a Sede administrativa: os 60%) e a Convenção (o fundo de 10% e o
//   dízimo do pastor). O dinheiro está nas contas da Geral; o livro de cada centro separa quanto é de cada um.
// - O que entra é o rateio e, à mão (#339, 31/12/2026), o saldo anterior ou outra entrada, com a mesma regra dos departamentos. A saída sai com a foto da nota ou do recibo (a mesma regra da saída dos departamentos, issue #86);
//   o erro se corrige com estorno, com o motivo. A linha do rateio se corrige no próprio rateio ("Corrigir com estorno").
// Tela aprovada: rodada 21, "r21-tesouro", opção 1 (versão única). Valores em centavos.
const L = require("./finLancamentos");
const C = require("./finCentros");

const CODIGOS = ["GERAL_PRESIDENTE", "GERAL_TESOURO", "GERAL_CONVENCAO"];
const TIPOS_DO_TESOURO = ["GERAL"];
const NOMES = {
  GERAL_PRESIDENTE: { nome: "Presidente (prebenda)", sub: "30%, menos o dízimo do pastor", curto: "Presidente", de: "do Presidente" },
  GERAL_TESOURO: { nome: "Tesouro Geral (Sede administrativa)", sub: "60%", curto: "Tesouro Geral", de: "do Tesouro Geral" },
  GERAL_CONVENCAO: { nome: "Convenção", sub: "10% + dízimo do pastor", curto: "Convenção", de: "da Convenção" }
};
const MSG_CENTRO = "Escolha o centro de custo da Geral.";

/** o nome do centro e a linha de baixo, como o "Cada centro de custo" do r21-tesouro; o centro fechado à mão diz "fechado" */
function nomeDoCentro({ codigo, ativo = true }) {
  const n = NOMES[codigo] || { nome: codigo, sub: "" };
  return { nome: n.nome, sub: [n.sub, ativo ? "" : "fechado"].filter(Boolean).join(" · ") };
}
const curto = (codigo) => (NOMES[codigo] || { curto: codigo }).curto;
const doCentro = (codigo) => (NOMES[codigo] || { de: `de ${codigo}` }).de;

/** a linha de baixo da Convenção no painel: o fundo e o dízimo do pastor que entraram hoje; sem rateio hoje, os percentuais */
function subDaConvencao({ fundo, dizimoPastor }) {
  if (!fundo && !dizimoPastor) return NOMES.GERAL_CONVENCAO.sub;
  return `fundo convencional R$ ${L.reais(fundo)} + dízimo do pastor R$ ${L.reais(dizimoPastor)} hoje`;
}

/** a entrada à mão num dos 3 centros (#339): o saldo anterior ou outra, com a mesma regra da entrada dos departamentos */
const validarEntrada = (d, { centros, hoje, homologacao = false }) =>
  C.validarEntrada(d, { centros, hoje, homologacao, tipos: TIPOS_DO_TESOURO, mensagemCentro: MSG_CENTRO, categorias: C.CATEGORIAS_DA_GERAL });

/** a saída de um dos 3 centros: a mesma regra da saída dos departamentos (o valor, o que foi pago, o dia), com os centros da Geral */
const validarSaida = (d, { centros, hoje, homologacao = false }) => C.validarSaida(d, { centros, hoje, homologacao, tipos: TIPOS_DO_TESOURO, mensagemCentro: MSG_CENTRO });

/** o estorno no livro do tesouro: a saída (uma vez, com o motivo); a linha do rateio se corrige no rateio */
function validarEstorno(d, { movimento }) {
  if (movimento && movimento.tipo === "RATEIO") return { ok: false, mensagem: "A linha do rateio se corrige no próprio rateio (Corrigir com estorno)." };
  if (movimento && movimento.tipo === "ACERTO") return { ok: false, mensagem: "A linha do acerto vem do novo fechamento do mês reaberto: ela não se corrige pelo livro." };
  return C.validarEstorno(d, { movimento });
}

/** os 3 números do alto (o r21-tesouro): o que está nos centros agora, o que entrou hoje pelo rateio e o que saiu hoje (`saidasHoje`: o código do
 *  centro de cada saída de hoje que vale) */
function numerosDoTesouro({ saldo, entrouHoje, repassesHoje, saiuHoje, saidasHoje }) {
  const n = saidasHoje.length;
  const centros = [...new Set(saidasHoje)];
  const deQuem = centros.length === 1 ? doCentro(centros[0]) : "dos centros da Geral";
  return [
    { valor: saldo, rotulo: "Nos centros de custo da Geral", sub: "agora", tom: saldo < 0 ? "verm" : "verde" },
    { valor: entrouHoje, rotulo: "Entrou hoje pelo rateio", sub: repassesHoje ? `os 60% de ${repassesHoje} ${repassesHoje === 1 ? "repasse" : "repasses"}` : "nenhum rateio hoje", tom: "azul" },
    { valor: saiuHoje, rotulo: "Saiu hoje", sub: n ? `${n} ${n === 1 ? "saída" : "saídas"} ${deQuem}` : "nenhuma saída hoje", tom: "ouro" }
  ];
}

module.exports = { CODIGOS, TIPOS_DO_TESOURO, nomeDoCentro, curto, doCentro, subDaConvencao, validarEntrada, validarSaida, validarEstorno, numerosDoTesouro };
