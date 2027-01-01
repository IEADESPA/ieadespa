// shared/finRepasses.js (FASE 10, Financeiro, parte 5, 02/12/2026) — a REGRA PURA do REPASSE e do recibo do repasse (migração 207). As consultas
// estão em shared/finRepassesDb.js; a rota é FinRepasses (financeiro/repasses). Tela aprovada: rodada 27, "r27-repasse", opção 1 (versão única).
//
// - A tesouraria da congregação MANDA o repasse: o sistema continua de onde parou (o período começa no dia depois do anterior) e soma o que foi
//   lançado no bloco e ainda não foi em repasse; ela diz quanto leva em espécie e se é o último do mês (o relatório vai junto). O mês pode ter
//   QUALQUER número de repasses (a regra dele na aprovação da 27).
// - A Tesouraria Geral RECEBE: confere o lançado, o Pix e a espécie (contada na hora), aceita e dá o recibo, numa via só, com o QR.
// - O último repasse do mês (ou o único) fecha o relatório: do saldo da congregação na Geral sai só a parte da Geral, 60% do líquido (o
//   arrecadado menos as despesas congregacionais); o resto já é dela. Nada de adiantado esperando (a regra da rodada 25).
const crypto = require("crypto");
const L = require("./finLancamentos");

/** o repasse de 2026 (a virada: shared/finLancamentos.js, jaNoSaldoDeAbertura) */
const NO_SALDO_DE_ABERTURA = "O que é de 2026 não se lança aqui: mande o repasse a partir de 01/01/2027.";
/** a parte da Geral, em porcentagem do líquido (a regra de 19/11: 60% da Geral, 40% da congregação, sempre do que sobrou) */
const PARTE_DA_GERAL = 60;
const ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";   // sem 0/O, 1/I/L: o código se digita sem confusão
const ESPECIE = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/;
const tem = (v) => v !== undefined && v !== null && v !== "";
const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** o relatório do mês que fecha: o líquido (nunca negativo) e a parte da Geral, arredondada ao centavo mais perto (meio centavo sobe) */
function fechamento({ arrecadado, despesas }) {
  const liquido = Math.max(0, arrecadado - despesas);
  return { arrecadado, despesas, liquido, parteGeral: Math.floor((liquido * PARTE_DA_GERAL + 50) / 100) };
}

/** o fechamento do mês que o último repasse grava, com as despesas congregacionais (a fixa: o aluguel, o lote) que saíram dos repasses dele antes de
 *  dividir (a #217, o sim dele em 22/12/2026). O provisório (FinRepasses.FechamentoProvisorio, migração 210) era o de antes de elas entrarem no
 *  sistema: nenhum fechamento novo é provisório; os que já estão gravados assim seguem dizendo isso nas telas */
function fechamentoDoMes(arrecadado, despesas = 0) {
  return { ...fechamento({ arrecadado, despesas }), provisorio: false };
}

/** a despesa FIXA paga sai antes de dividir os 60% e 40% (#217): vai consumindo os repasses na ordem, até ser coberta (a regra de 19/11); o repasse
 *  que ela consome inteiro não dá nada a ninguém. trouxe: o que o repasse trouxe; pendentes: [{ id, falta }] das fixas pagas e ainda não cobertas, na
 *  ordem do pagamento. Devolve o total que sai deste repasse e quanto cobre de cada uma (centavos) */
function cobrirFixas({ trouxe, pendentes }) {
  const partes = [];
  let resta = trouxe;
  for (const p of pendentes) {
    const valor = Math.min(resta, p.falta);
    if (valor > 0) partes.push({ id: p.id, valor });
    resta -= Math.max(valor, 0);
  }
  return { total: trouxe - resta, partes };
}

/** o mês reaberto que fica menor que as fixas dele: a sobra (volta) deixa de estar coberta e espera o próximo repasse, da última coberta para a
 *  primeira. cobertas: [{ id, valor }] do mês, na ordem em que foram cobertas */
function devolverFixas({ volta, cobertas }) {
  const partes = [];
  let resta = volta;
  for (const x of [...cobertas].reverse()) {
    const valor = Math.min(resta, x.valor);
    if (valor > 0) partes.push({ id: x.id, valor });
    resta -= valor;
  }
  if (resta > 0) throw new Error("a volta passa do que o mês tinha coberto");
  return partes;
}

/** a mensagem de quem aceitou o repasse (o recibo; no último, o relatório que fechou). parte: a parte da Geral DESTE repasse (centavos), que sai do
 *  saldo da congregação no aceite (a decisão de 11/12/2026, com o rateio por repasse: finSaldos.partesDosRepasses); fixas: o que saiu dele antes de
 *  dividir (#217) */
function mensagemDoAceite({ recibo, mes, congregacao, fechamento: f, parte = 0, fixas = 0 }) {
  const desta = parte > 0 ? `a parte da Geral deste repasse, R$ ${L.reais(parte)}.` : "";
  const antes = fixas > 0 ? ` Antes de dividir, saíram deste repasse R$ ${L.reais(fixas)} de despesas congregacionais.` : "";
  if (!f) return `Recibo ${recibo}: a espécie entrou no saldo de ${congregacao} na Geral${desta ? `, e saiu dele ${desta}` : "."}${antes}`;
  const saiu = desta ? ` Do saldo de ${congregacao} saiu agora ${desta}` : "";
  return `Recibo ${recibo}. O relatório de ${L.nomeDoMes(mes)} fechou: a parte da Geral do mês é R$ ${L.reais(f.parteGeral)}.${saiu}${antes}`;
}

/** o mês do repasse: o mais antigo ainda sem o relatório (L.primeiroMesAberto: todo mês tem de vir, do 1º movimento da congregação até o
 * anterior); senão o de agora. Os meses fecham na ordem. */
function mesDoRepasse({ hoje, primeiroAberto }) {
  return primeiroAberto || L.mesDe(hoje);
}

/** o período do repasse: do dia depois do anterior (ou do dia 1) até hoje, sem passar do fim do mês; o 2º no mesmo dia fica naquele dia */
function periodo({ mes, hoje, ultimoAte }) {
  const fim = L.ultimoDia(mes);
  const ate = hoje < fim ? hoje : fim;
  let de = ultimoAte ? somarDias(ultimoAte, 1) : mes;
  if (de > ate) de = ate;
  return { de, ate };
}
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** "21 a 30/11"; o dia só ("10/11") */
const periodoTexto = (de, ate) => (de === ate ? dm(de) : de.slice(5, 7) === ate.slice(5, 7) ? `${de.slice(8, 10)} a ${dm(ate)}` : `${dm(de)} a ${dm(ate)}`);
const ordinal = (n) => `${n}º`;

/** a espécie digitada em centavos; o zero vale (o repasse todo em Pix); null quando não vale (lixo, negativo, mais de 2 casas) */
function lerEspecie(v) {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0) return null;
    const c = Math.round(v * 100);
    if (Math.abs(v * 100 - c) > 1e-6 || c > L.MAX_CENTAVOS) return null;
    return c;
  }
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/^R\$\s*/, "");
  if (!ESPECIE.test(t)) return null;
  const [inteiro, frac = ""] = t.split(",");
  const c = Number(inteiro.replace(/\./g, "")) * 100 + Number(frac.padEnd(2, "0"));
  return c <= L.MAX_CENTAVOS ? c : null;
}

/** mandar: { vaiLevar, ultimo } → a espécie que vai e se é o último. comEla: a espécie a entregar, a que a recusa diz; teto: o mais que pode ir, com o que
 *  ficou com ela antes (#354: pode trazer, mas a recusa não mostra o acumulado, que está fora das contas) */
function validarMandar(d, { comEla, teto = comEla, congregacao = "a congregação" }) {
  const corpo = d && typeof d === "object" && !Array.isArray(d) ? d : {};
  const vaiLevar = lerEspecie(corpo.vaiLevar);
  if (vaiLevar === null) return { ok: false, mensagem: "Diga quanto vai levar em espécie (pode ser 0,00)." };
  if (typeof corpo.ultimo !== "boolean") return { ok: false, mensagem: "Diga se é o último repasse do mês." };
  // #159 (o M1 do portão): a espécie com ela negativa (a folha corrigida para menos já tinha ido à Geral) é o que falta acertar; não trava
  if (vaiLevar > Math.max(teto, 0)) return { ok: false, mensagem: `Em espécie, ${congregacao} tem R$ ${L.reais(Math.max(comEla, 0))} para levar: confira o valor.` };
  return { ok: true, vaiLevar, ultimo: corpo.ultimo };
}

/** aceitar: { entregue } → a espécie contada agora (comEla e teto: como no mandar) */
function validarAceitar(d, { comEla, teto = comEla, congregacao }) {
  const corpo = d && typeof d === "object" && !Array.isArray(d) ? d : {};
  const entregue = lerEspecie(corpo.entregue);
  if (entregue === null) return { ok: false, mensagem: "Digite quanto foi entregue em espécie, contado agora (pode ser 0,00)." };
  // a negativa (o M1 do portão da #159) não trava
  if (entregue > Math.max(teto, 0)) return { ok: false, mensagem: `${congregacao} tem R$ ${L.reais(Math.max(comEla, 0))} em espécie para entregar: confira o valor contado.` };
  return { ok: true, entregue };
}

/** o número do recibo: o ano e a sequência do ano, com 4 algarismos ("2026-0438") */
const numeroDoRecibo = (ano, n) => `${ano}-${String(n).padStart(4, "0")}`;
/** o código do QR e da conferência ("R4VN-27KD"): 8 letras e números de um alfabeto sem os que se confundem */
function codigoDoRecibo(bytes = crypto.randomBytes(8)) {
  const s = [...bytes.subarray(0, 8)].map((b) => ALFABETO[b % ALFABETO.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

/** como a congregação repassa, pelo número de repasses do mês anterior (para conferir: não há cadastro do jeito de cada uma) */
function comoRepassa(n) {
  if (!n) return null;
  return n === 1 ? "uma vez no mês" : n === 2 ? "a cada 15 dias" : n === 3 ? "a cada 10 dias" : "toda semana";
}
/** A coluna "Entrega" dos lançamentos da área (o r24: "Parcial", "Mensal · 30/11"): o jeito do repasse no mês (`nMes` repasses mandados;
 * `ultimoDia`: o dia do último, quando já foi) ou, sem nenhum no mês, o do mês anterior. A "obra liberada" do desenho ainda não existe no sistema. */
function entregaTexto({ nMes, nAnterior, ultimoDia }) {
  if (nMes > 1 || (nMes === 1 && !ultimoDia)) return "Parcial";
  if (nMes === 1) return `Mensal · ${dm(ultimoDia)}`;
  if (nAnterior > 1) return "Parcial";
  return nAnterior === 1 ? "Mensal" : null;
}
/** "3 de 3" quando fechou; "1 de 2" pelo jeito do mês anterior; só "2" sem saber quantos vêm */
function contagemTexto({ feitos, fechado, anteriores }) {
  if (fechado) return `${feitos} de ${feitos}`;
  return anteriores && feitos <= anteriores ? `${feitos} de ${anteriores}` : String(feitos);
}
/** a situação do relatório do mês de uma congregação (a coluna da área) */
function situacaoDoRelatorio({ mes, hoje, fechadoEm, esperando, aceitos }) {
  if (fechadoEm) return { texto: `fechado em ${dm(fechadoEm)}`, tom: "verde" };
  if (esperando) return { texto: "esperando a Geral", tom: "ouro" };
  if (aceitos) return { texto: "falta o último", tom: "azul" };
  if (mes < L.mesDe(hoje)) return { texto: "atrasado", tom: "verm" };
  return { texto: "nenhum repasse ainda", tom: "neutro" };
}

module.exports = {
  NO_SALDO_DE_ABERTURA, PARTE_DA_GERAL, ALFABETO, fechamento, fechamentoDoMes, cobrirFixas, devolverFixas, mensagemDoAceite, mesDoRepasse, periodo, periodoTexto, ordinal, lerEspecie, validarMandar, validarAceitar,
  numeroDoRecibo, codigoDoRecibo, comoRepassa, entregaTexto, contagemTexto, situacaoDoRelatorio, tem
};
