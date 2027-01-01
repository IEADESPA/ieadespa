// shared/finCentros.js (FASE 10, Financeiro, issue #86, 03/12/2026) — a REGRA PURA do LIVRO dos centros de custo dos DEPARTAMENTOS e das
// SECRETARIAS (migração 212; as consultas em shared/finCentrosDb.js, a rota FinCentrosCusto). Aprovado por ele em 03/12/2026:
//
// - Em janeiro, só os centros GERAIS: os departamentos e as secretarias do catálogo (Missões é secretaria, com caixa próprio). Os das congregações e
//   das áreas esperam o módulo de Departamentos e Secretarias.
// - O dinheiro está todo nas contas da Geral. A Tesouraria Geral lança, na conta geral, as entradas (a oferta dos cultos deles, as mensalidades de
//   quem apoia, outra entrada) e as saídas (a Geral lança e aprova; sempre com a foto da nota ou do recibo). O livro separa quanto é de cada um.
// - Fora do 60/40: nada disto passa pelo lançamento das folhas, pelo repasse nem pelo rateio.
// - Nada se apaga: o erro se corrige com ESTORNO (o movimento contrário, com o motivo), uma vez só. O livro pode ficar negativo (em vermelho).
// Telas: o painel é o r21-tesouro (op. 1), o livro é o extrato do r27 e o cartão de lançar é o do r21-caixa, passo 3. Valores em centavos.
const L = require("./finLancamentos");

/** as categorias da entrada, na ordem do formulário */
const CATEGORIAS = [["OFERTA_CULTO", "Oferta de culto"], ["MENSALIDADES", "Mensalidades"], ["OUTRA", "Outra entrada"], ["ANTERIOR", "Saldo anterior"]];
const NOME_CATEGORIA = new Map(CATEGORIAS);
/** #339: nos centros do tesouro e no caixa da congregação a entrada à mão é só a "outra" ou o saldo anterior (o que o centro tinha antes de o sistema
 *  começar): o dízimo e a oferta da congregação passam pela folha, pelo repasse e pelo rateio */
const CATEGORIAS_DA_GERAL = ["OUTRA", "ANTERIOR"];
const TIPOS_DO_DEPARTAMENTO = ["DEPARTAMENTO", "SECRETARIA"];
const MAX_DESCRICAO = 300;

const inteiro = (v) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
const ehDoDepartamento = (tipo) => TIPOS_DO_DEPARTAMENTO.includes(tipo);

/** o dia do movimento (sem dia = hoje): o mês de agora ou o anterior, nunca depois de hoje, e nunca antes de 01/01/2027: o que é de 2026 já está no
 *  saldo de abertura (a regra da virada, L.jaNoSaldoDeAbertura: na produção, também em dezembro de 2026; na homologação, o de 2026 vale até a virada) */
function diaDoMovimento(dia, hoje, { homologacao = false } = {}) {
  const d = dia === undefined || dia === null || dia === "" ? hoje : dia;
  if (!L.dataValida(d)) return { ok: false, mensagem: "Confira o dia." };
  if (d > hoje) return { ok: false, mensagem: "Depois de hoje: confira a data." };
  if (L.jaNoSaldoDeAbertura(d, hoje, { homologacao })) return { ok: false, mensagem: L.NO_SALDO_DE_ABERTURA };
  const agora = L.mesDe(hoje), antes = L.mesAnterior(agora), mes = L.mesDe(d);
  if (mes !== agora && mes !== antes) return { ok: false, mensagem: `Só se lança no mês de agora ou no anterior (${L.nomeDoMes(antes)}).` };
  return { ok: true, dia: d };
}

/** o centro que recebe o movimento: um departamento ou uma secretaria, ativo (a parte 9, o tesouro: um dos 3 centros da Geral, pelos tipos) */
function centroDoMovimento(d, centros, tipos = TIPOS_DO_DEPARTAMENTO) {
  const id = inteiro(d.centro);
  const x = id ? centros.get(id) : null;
  return x && x.ativo && tipos.includes(x.tipo) ? id : null;
}
/** a descrição: o texto aparado (vazio = null) ou false quando passa do limite ou não é texto */
function descricaoDe(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return false;
  const t = v.trim();
  if (t.length > MAX_DESCRICAO) return false;
  return t || null;
}

const MSG_CENTRO = "Escolha o departamento ou a secretaria.";
const MSG_DESCRICAO_LONGA = `A descrição passa de ${MAX_DESCRICAO} letras.`;

/** "Outra entrada" escrita "Saldo anterior" é o saldo anterior (#339, como o responsável disse que faria): o texto que fala, em qualquer posição, em
 *  saldo ligado a anterior, inicial, abertura, dezembro, 2026 ou ano passado, sem ligar para acento, maiúscula nem espaço. O saldo de outra coisa ("o
 *  saldo da festa de dezembro") e a devolução não são. A tela tem a mesma regra (front/src/financeiro/departamentos.ts) */
const emPalavras = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/saldo(?=anterior|inicial)/, "saldo ").trim();
const LIGA = "(?: (?:de|do|da|dos|das|em|no|na|o|a|que|tinha|havia|ficou|sobrou|caixa|conta|ano|mes|fim|final|dia|igreja|congregacao))*";
const DE_ANTES = "(?:anterior|anteriores|inicial|iniciais|abertura|dezembro|2026|passado|31 12)";
const RX_SALDO_ANTERIOR = new RegExp(`(?:^| )saldos?${LIGA} ${DE_ANTES}(?: |$)|(?:^| )${DE_ANTES}${LIGA} saldos?${LIGA}$`);
const RX_DEVOLUCAO = /(?:^| )(?:devol|reembols)/;
const ehSaldoAnterior = (texto) => {
  const t = typeof texto === "string" ? emPalavras(texto) : "";
  return RX_SALDO_ANTERIOR.test(t) && !RX_DEVOLUCAO.test(t);
};
/** o texto que só repetiria o título da linha não fica na descrição */
const soOTitulo = (texto) => emPalavras(texto) === "saldo anterior";

const MSG_TIPO_DA_GERAL = "Escolha o tipo da entrada: outra entrada ou saldo anterior.";

/** a entrada: o centro, o tipo (a oferta de culto, as mensalidades, outra ou o saldo anterior), o valor, o dia e a descrição (obrigatória em "outra").
 *  A "outra" escrita "Saldo anterior" vira saldo anterior. O tesouro e a congregação (#339) usam a mesma regra: `tipos`, `mensagemCentro` e
 *  `categorias` */
function validarEntrada(d, { centros, hoje, homologacao = false, tipos = TIPOS_DO_DEPARTAMENTO, mensagemCentro = MSG_CENTRO, categorias = null }) {
  const centro = centroDoMovimento(d, centros, tipos);
  if (!centro) return { ok: false, mensagem: mensagemCentro };
  if (categorias && !categorias.includes(d.categoria)) return { ok: false, mensagem: MSG_TIPO_DA_GERAL };
  if (!NOME_CATEGORIA.has(d.categoria)) return { ok: false, mensagem: "Escolha o tipo da entrada: oferta de culto, mensalidades, outra ou saldo anterior." };
  const valor = L.lerValor(d.valor);
  if (valor === null) return { ok: false, mensagem: "Digite o valor da entrada, como 300,00." };
  const descricao = descricaoDe(d.descricao);
  if (descricao === false) return { ok: false, mensagem: MSG_DESCRICAO_LONGA };
  if (d.categoria === "OUTRA" && !descricao) return { ok: false, mensagem: "Diga de onde veio a entrada." };
  const dia = diaDoMovimento(d.dia, hoje, { homologacao });
  if (!dia.ok) return dia;
  if (d.categoria === "OUTRA" && ehSaldoAnterior(descricao)) return { ok: true, centro, dia: dia.dia, categoria: "ANTERIOR", valor, descricao: soOTitulo(descricao) ? null : descricao };
  return { ok: true, centro, dia: dia.dia, categoria: d.categoria, valor, descricao };
}

/** a entrada no caixa da congregação (#339), lançada só pela Geral: fora da folha de recibo, do relatório do mês e da divisão 60/40 */
const validarEntradaDaCongregacao = (d, { centros, hoje, homologacao = false }) =>
  validarEntrada(d, { centros, hoje, homologacao, tipos: ["CONGREGACAO"], mensagemCentro: "Escolha a congregação.", categorias: CATEGORIAS_DA_GERAL });

/** a saída: o centro, o valor (sai com o sinal de menos), o dia e o que foi pago (obrigatório). O comprovante a rota confere. A parte 9 (o tesouro)
 *  usa a mesma regra com os centros da Geral: `tipos` e `mensagemCentro` (shared/finTesouro.js) */
function validarSaida(d, { centros, hoje, homologacao = false, tipos = TIPOS_DO_DEPARTAMENTO, mensagemCentro = MSG_CENTRO }) {
  const centro = centroDoMovimento(d, centros, tipos);
  if (!centro) return { ok: false, mensagem: mensagemCentro };
  const valor = L.lerValor(d.valor);
  if (valor === null) return { ok: false, mensagem: "Digite o valor da saída, como 120,00." };
  const descricao = descricaoDe(d.descricao);
  if (descricao === false) return { ok: false, mensagem: MSG_DESCRICAO_LONGA };
  if (!descricao) return { ok: false, mensagem: "Diga o que foi pago (a nota ou o recibo)." };
  const dia = diaDoMovimento(d.dia, hoje, { homologacao });
  if (!dia.ok) return dia;
  return { ok: true, centro, dia: dia.dia, valor: -valor, descricao };
}

/** o motivo de um estorno: obrigatório, até 300 letras (também o do saldo de abertura, shared/finAbertura.js) */
function motivoDoEstorno(d) {
  const motivo = typeof d.motivo === "string" ? d.motivo.trim() : "";
  if (!motivo) return { ok: false, mensagem: "Diga o motivo do estorno." };
  if (motivo.length > MAX_DESCRICAO) return { ok: false, mensagem: `O motivo passa de ${MAX_DESCRICAO} letras.` };
  return { ok: true, motivo };
}

/** o estorno de uma entrada ou de uma saída, uma vez só, com o motivo: o valor contrário */
function validarEstorno(d, { movimento }) {
  if (!movimento) return { naoExiste: true };
  if (movimento.tipo !== "ENTRADA" && movimento.tipo !== "SAIDA") return { ok: false, mensagem: "Só se estorna aqui uma entrada ou uma saída." };
  if (movimento.estornado) return { ok: false, conflito: true, mensagem: "Este movimento já foi estornado." };
  const m = motivoDoEstorno(d);
  return m.ok ? { ok: true, valor: -movimento.valor, motivo: m.motivo } : m;
}

/** o título e a linha de baixo de cada linha do livro */
function linhaDoLivro({ tipo, categoria, descricao }) {
  if (tipo === "ABERTURA") return { titulo: "Saldo anterior", sub: "lançado pela Tesouraria Geral" };   // vale direto desde a #313
  if (tipo === "ENTRADA") return { titulo: NOME_CATEGORIA.get(categoria) || "Entrada", sub: descricao || "" };
  if (tipo === "SAIDA") return { titulo: descricao || "Saída", sub: "saída · com o comprovante" };
  if (tipo === "ESTORNO") return { titulo: "Estorno", sub: descricao || "" };
  // a parte 9: a parte de cada centro da Geral no rateio dos 60% (a descrição diz o rateio, a congregação e o mês)
  if (tipo === "RATEIO") return { titulo: descricao || "Rateio", sub: "pelo rateio dos 60%" };
  // #159: a diferença da parte da Geral no novo fechamento de um mês reaberto (a descrição diz o mês e a congregação)
  if (tipo === "ACERTO") return { titulo: descricao || "Acerto da reabertura", sub: "o relatório refeito, na proporção do rateio" };
  return { titulo: descricao || tipo, sub: "" };
}

/** o nome do centro (o do catálogo, sempre o de agora) e a linha de baixo: a sigla, se é departamento ou secretaria e, se fechou, "fechado" (o
 *  livro e o saldo ficam; M2 e M3 do portão) */
function nomeDoCentro({ nome, sigla, tipo, ativo = true }) {
  return { nome, sub: [siglaLegivel(sigla), tipo === "SECRETARIA" ? "secretaria" : "departamento", ativo ? "" : "fechado"].filter(Boolean).join(" · ") };
}
/** a sigla como a tela mostra (M6 do portão, 03/12/2026): o código do catálogo não vai à tela. A Ação Social é a "Ação da Fé" (o culto dela no
 *  calendário, migração 114); outro código com "_" some, e a linha começa pelo tipo */
const SIGLAS_LEGIVEIS = new Map([["ACAO_DA_FE", "Ação da Fé"]]);
function siglaLegivel(sigla) {
  if (typeof sigla !== "string" || !sigla.trim()) return "";
  return SIGLAS_LEGIVEIS.get(sigla) ?? (sigla.includes("_") ? "" : sigla);
}

const quantas = (n, um, varios, nenhum) => (n === 0 ? nenhum : `${n} ${n === 1 ? um : varios}`);
/** os 3 números do alto do painel (o r21-tesouro, no mês): o que está nos centros, o que entrou e o que saiu. O saldo anterior (#339) está no saldo e
 *  não no "Entrou": `anteriores` diz se há algum no mês */
function numerosDoPainel({ saldo, entrou, saiu, nEntradas, nSaidas, mes, anteriores = false }) {
  const nomeMes = L.nomeDoMes(mes);
  return [
    { valor: saldo, rotulo: "Nos departamentos e secretarias", sub: "na conta geral, agora", tom: saldo < 0 ? "verm" : "verde" },
    { valor: entrou, rotulo: `Entrou em ${nomeMes}`, sub: quantas(nEntradas, "entrada", "entradas", "nenhuma entrada") + (anteriores ? ", fora o saldo anterior" : ""), tom: "azul" },
    { valor: saiu, rotulo: `Saiu em ${nomeMes}`, sub: quantas(nSaidas, "saída", "saídas", "nenhuma saída"), tom: "ouro" }
  ];
}

module.exports = { CATEGORIAS, CATEGORIAS_DA_GERAL, TIPOS_DO_DEPARTAMENTO, MAX_DESCRICAO, ehDoDepartamento, diaDoMovimento, ehSaldoAnterior, validarEntrada, validarEntradaDaCongregacao, validarSaida, motivoDoEstorno, validarEstorno,
  linhaDoLivro, nomeDoCentro, numerosDoPainel };
