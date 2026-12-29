// shared/finAbertura.js (FASE 10, Financeiro, parte 7, 03/12/2026) — a REGRA PURA dos SALDOS DE ABERTURA (migração 209; as consultas em
// shared/finAberturaDb.js, a rota FinCentrosCusto). Tela aprovada: rodada 27, "r27-saldos-abertura", opção 1 (versão única).
//
// - O ano de 2026 não vem para o sistema: entra só o que cada centro de custo tinha em 31/12/2026 (positivo: tinha; negativo: devia).
// - A Tesouraria Geral lança, com o comprovante anexado, e o saldo VALE na hora (decisão do responsável, 29/12/2026, #313; antes, esperava o voto do
//   Conselho Fiscal): entra no tesouro, no livro do centro ou no extrato da congregação (a 1ª linha). O Conselho Fiscal vê, sem votar.
// - Sem prazo (#313): cada centro de custo recebe o seu em qualquer dia, um por vez; os que faltam não travam nada.
// - Um saldo por centro de custo. O valor errado se corrige com ESTORNO e o motivo: nada se apaga, e o centro pode receber o saldo certo.
// - DEVOLVIDO é de antes da #313 (o Conselho Fiscal devolveu): fica guardado.
// Valores em centavos.
const L = require("./finLancamentos");
const { motivoDoEstorno } = require("./finCentros");

const SALDO_EM = "31/12/2026";
/** o dia em que o saldo de abertura entra no extrato (o 1º do ano novo): o da virada, em shared/finLancamentos.js */
const { DIA_DA_ABERTURA } = L;
/** o centro está sem saldo de abertura (nunca teve, ou o último foi devolvido ou estornado): pode receber um */
const semSaldo = (s) => !s || s.situacao === "DEVOLVIDO" || s.situacao === "ESTORNADO";
const SINAIS = ["POSITIVO", "NEGATIVO"];
const ZERO = /^\s*(R\$\s*)?0+(,0{1,2})?\s*$/;
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const inteiro = (v) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

/** lançar: o centro de custo (ativo e ainda sem saldo lançado), o valor (zero vale) e o sinal */
function validarLancamento(d, { centros, comAbertura }) {
  const id = inteiro(d.centro);
  const centro = id ? centros.get(id) : null;
  if (!centro || !centro.ativo) return { ok: false, mensagem: "Escolha o centro de custo." };
  const v = typeof d.valor === "string" && ZERO.test(d.valor) ? 0 : typeof d.valor === "string" ? L.lerValor(d.valor) : null;
  if (v === null) return { ok: false, mensagem: `Digite quanto tinha em ${SALDO_EM}, como 2.450,00.` };
  if (!SINAIS.includes(d.sinal)) return { ok: false, mensagem: "Diga se o saldo é positivo (tinha) ou negativo (devia)." };
  if (comAbertura.has(id)) return { ok: false, conflito: true, mensagem: "Este centro de custo já tem o saldo de abertura lançado." };
  return { ok: true, centro: id, valor: d.sinal === "NEGATIVO" && v ? -v : v };
}

/** o estorno do saldo que vale, uma vez só, com o motivo */
function validarEstorno(d, { saldo }) {
  if (!saldo) return { naoExiste: true };
  if (saldo.situacao !== "VALE") return { ok: false, conflito: true, mensagem: "Este saldo de abertura já não vale." };
  return motivoDoEstorno(d);
}

/** a etiqueta e a linha de baixo do saldo (null: o centro ainda não começou no sistema) */
function situacaoTexto(x) {
  if (!x || !x.situacao) return { etiqueta: "Ainda não começou", tom: "cinza", detalhe: "" };
  const lancado = `lançado em ${dm(x.lancadoEm)}`;
  if (x.situacao === "VALE") return { etiqueta: "Vale", tom: "verde", detalhe: lancado };
  if (x.situacao === "ESTORNADO") return { etiqueta: "Estornado", tom: "verm", detalhe: `estornado em ${dm(x.estornadoEm)}: ${x.motivo}` };
  if (x.situacao === "DEVOLVIDO") return { etiqueta: "Devolvido", tom: "verm", detalhe: `devolvido em ${dm(x.devolvidoEm)}: ${x.motivo}` };
  // CONSELHO: só o que o código de antes gravar durante a publicação; a migração 237 o faz valer
  return { etiqueta: "Ainda não vale", tom: "ouro", detalhe: lancado };
}

/** os 2 números da área: quantas já têm o saldo de abertura e quantas faltam (o r27 tinha "No Conselho Fiscal" no meio, que acabou com o voto) */
function numerosDaArea(itens) {
  const comecaram = itens.filter((x) => !semSaldo(x.situacao && x)).length;
  return [
    { valor: `${comecaram} de ${itens.length}`, rotulo: "Já começaram no sistema", sub: "com o saldo de abertura lançado" },
    { valor: String(itens.length - comecaram), rotulo: "Ainda não começaram", sub: "sem o saldo de abertura" }
  ];
}

/** o nome do arquivo que a Tesouraria anexou (para achar o papel): sem a pasta e sem caractere de controle, até 120
 *  letras; null quando não sobra nome */
function nomeDoArquivo(nome) {
  if (typeof nome !== "string") return null;
  const limpo = nome.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return limpo ? limpo.slice(0, 120) : null;
}
/** "No sistema", na lista da área: começou no dia em que o saldo foi lançado ; senão, "ainda sem data" (a data em que
 *  vai começar não é guardada: o desenho diz "começa em fevereiro" só quando se sabe) */
function noSistemaTexto(x) {
  return !semSaldo(x) ? `começou em ${dm(x.lancadoEm)}` : "ainda sem data";
}

const DESLOCAMENTO_BRASILIA_MS = 3 * 3600 * 1000;
/** o dia e a hora de Brasília de um instante em UTC: { dia: "2027-01-05", hora: "10h05" } */
function diaEHora(em) {
  const d = new Date(new Date(em).getTime() - DESLOCAMENTO_BRASILIA_MS);
  return { dia: d.toISOString().slice(0, 10), hora: `${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}` };
}
module.exports = { SALDO_EM, DIA_DA_ABERTURA, semSaldo, validarLancamento, validarEstorno, situacaoTexto, numerosDaArea, nomeDoArquivo, diaEHora, noSistemaTexto };
