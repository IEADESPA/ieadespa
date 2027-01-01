// shared/depDinheiro.js (#194, 22/12/2026) — a REGRA PURA do DINHEIRO dos relatórios dos departamentos e das secretarias (r39, aprovada em 18/12/2026).
// O dinheiro é só conta, em centavos inteiros; ninguém digita a mensalidade somada, o total, a parte da Geral nem a do local:
//   mensalidades = contribuintes × a mensalidade do departamento;  total = as entradas do mês;
//   a parte da Geral sai do rateio de cada departamento (uma porcentagem do total, um valor por contribuinte, ou tudo fica no local);
//   local = total − Geral.
// O comprovante que não bate com a conta não lança nada: o local corrige o dinheiro ou manda o que falta (P7).
const L = require("./finLancamentos");

const TIPOS = Object.freeze({ __proto__: null, PERCENTUAL: "uma porcentagem do total", POR_CONTRIBUINTE: "um valor por contribuinte", TUDO_NO_LOCAL: "tudo fica no local" });
const RX_PERCENTUAL = /^\d{1,3}(,\d{1,2})?$/;

/** a conta do mês. `entradas`: a soma das ofertas, campanhas e outros, sem as mensalidades. Sem a regra cadastrada, com dinheiro ou contribuinte, não há
 *  divisão (geral e local null, semRegra): quem envia espera a Secretaria Geral cadastrar */
function contaDoMes({ entradas, contribuintes, regra }) {
  if (!regra) {
    const semRegra = entradas > 0 || contribuintes > 0;
    return { mensalidades: 0, total: entradas, geral: semRegra ? null : 0, local: semRegra ? null : 0, semRegra };
  }
  const mensalidades = contribuintes * regra.mensalidade;
  const total = entradas + mensalidades;
  const geral = regra.tipo === "PERCENTUAL" ? Math.round((total * regra.percentual) / 10000)
    : regra.tipo === "POR_CONTRIBUINTE" ? contribuintes * regra.valorPorContribuinte : 0;
  return { mensalidades, total, geral, local: total - geral, semRegra: false };
}

const vazio = (v) => v === undefined || v === null || v === "";
/** o dinheiro digitado, em centavos: vazio e zero valem 0; null quando é lixo ou negativo */
function lerDinheiro(v) {
  if (vazio(v) || v === 0 || (typeof v === "string" && /^(R\$\s*)?0+(,0{1,2})?$/.test(v.trim()))) return 0;
  return L.lerValor(v);
}

/** a regra digitada pela Secretaria Geral: a mensalidade (vazia = o departamento não tem) e o rateio; a porcentagem em centésimos (25% = 2500) */
function lerRegra(d) {
  const nao = (mensagem) => ({ ok: false, mensagem });
  const tipo = d && typeof d.tipo === "string" && TIPOS[d.tipo] ? d.tipo : null;
  if (!tipo) return nao("Escolha como o dinheiro se divide: uma porcentagem, um valor por contribuinte ou tudo no local.");
  const mensalidade = lerDinheiro(d.mensalidade);
  if (mensalidade === null) return nao("Confira o valor da mensalidade.");
  let percentual = null, valorPorContribuinte = null;
  if (tipo === "PERCENTUAL") {
    const t = typeof d.percentual === "string" || typeof d.percentual === "number" ? String(d.percentual).trim().replace(".", ",") : "";
    if (RX_PERCENTUAL.test(t)) { const [i, f = ""] = t.split(","); percentual = Number(i) * 100 + Number(f.padEnd(2, "0")); }
    if (!percentual || percentual > 10000) return nao("A porcentagem da Geral vai de 0,01% a 100%.");
  }
  if (tipo === "POR_CONTRIBUINTE") {
    valorPorContribuinte = lerDinheiro(d.valorPorContribuinte);
    if (!valorPorContribuinte) return nao("Diga quanto de cada contribuinte vai para a Geral.");
    // a Geral nunca leva mais do que entrou
    if (valorPorContribuinte > mensalidade) return nao("O valor da Geral por contribuinte não pode ser maior que a mensalidade.");
  }
  return { ok: true, regra: { mensalidade, tipo, percentual, valorPorContribuinte } };
}

function textoDaRegra(r) {
  if (!r) return null;
  if (r.tipo === "PERCENTUAL") return `${(r.percentual / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% do total`;
  return r.tipo === "POR_CONTRIBUINTE" ? `R$ ${L.reais(r.valorPorContribuinte)} por contribuinte` : TIPOS.TUDO_NO_LOCAL;
}

/** a conta de uma parte, por extenso, como o relatório a fez: é por ela que a Tesouraria Geral confere a foto. Os valores em centavos */
function textoDaConta(destino, { total, geral, contribuintes, regra }) {
  if (!regra) return "";
  if (destino === "LOCAL") return geral ? `R$ ${L.reais(total)} − R$ ${L.reais(geral)} da Geral` : `R$ ${L.reais(total)}: tudo fica no local`;
  return regra.tipo === "PERCENTUAL" ? textoDaRegra(regra).replace("do total", `de R$ ${L.reais(total)}`)
    : `${contribuintes} × R$ ${L.reais(regra.valorPorContribuinte)}`;
}

// ---- os comprovantes de uma parte (a Geral ou o que ficou no local, na conta da igreja) ----
// Cada um: { id, valor (null = cobre o que falta da conta), situacao: PENDENTE | CONFERIDO | NAO_BATE, valorVisto (o que a Tesouraria viu na foto) }.

const somar = (lista) => lista.reduce((s, x) => s + (x.valor || 0), 0);

/** NAO_PRECISA (a parte é zero) | FALTA | PENDENTE (espera a Tesouraria) | NAO_BATE | CONFERIDO */
function situacaoDaParte(parte, comprovantes) {
  if (!parte) return "NAO_PRECISA";
  if (comprovantes.some((x) => x.situacao === "NAO_BATE")) return "NAO_BATE";
  if (comprovantes.some((x) => x.situacao === "PENDENTE")) return "PENDENTE";
  return comprovantes.length && somar(comprovantes) === parte ? "CONFERIDO" : "FALTA";
}

/** quanto lançar de cada comprovante que espera: só vale se a soma dá exatamente a parte da conta */
function valoresParaLancar(parte, comprovantes) {
  const itens = comprovantes.filter((x) => x.situacao === "PENDENTE");
  const falta = parte - somar(comprovantes);
  const aberto = itens.filter((x) => x.valor === null);
  const bate = itens.length > 0 && !comprovantes.some((x) => x.situacao === "NAO_BATE") && (aberto.length ? aberto.length === 1 && falta > 0 : falta === 0);
  return bate ? { ok: true, itens: itens.map((x) => ({ id: x.id, valor: x.valor === null ? falta : x.valor })) } : { ok: false, itens: [] };
}

module.exports = { TIPOS, contaDoMes, lerDinheiro, lerRegra, textoDaRegra, textoDaConta, situacaoDaParte, valoresParaLancar };
