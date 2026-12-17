// shared/finContador.js (FASE 10, Financeiro, parte 13, issue #129, 08/12/2026) — a REGRA PURA de "PARA O CONTADOR" (as consultas em
// shared/finContadorDb.js; a rota FinContador, financeiro/contador). Tela aprovada: rodada 21, "r21-contador" (versão única: o ano numa linha e,
// ao mandar, o resumo), com as respostas dele de 08/12/2026 (docs/gestao/MUDANCAS.md):
// - o contador é anual: o pacote do ano se atualiza a cada mês que o Conselho Fiscal fecha e pode ir ao contador durante o ano; o de janeiro
//   fecha o ano que passou. A ECD e a ECF o contador entrega à Receita (no último dia útil de junho e de julho do ano seguinte);
// - o pacote é uma planilha no REGIME DE CAIXA, sem nome de membro: o livro diário (os repasses, as despesas congregacionais, as entradas e as
//   saídas da Geral e o rateio), o razão por centro de custo, um balancete por mês fechado e o resultado do período. Os extratos, os comprovantes
//   e o patrimônio "ainda não estão no sistema";
// - a congregação e a área veem só o que o sistema guarda: os meses que acabaram sem o relatório fechado.
// Valores em centavos (inteiros). Os dias são "AAAA-MM-DD" (o de Brasília).
const { PRIMEIRO_MES, nomeDoMes, mesDe, proximoMes, mesAnterior, mesDaAuditoria } = require("./finFechamentoMes");
const { dataValida } = require("./finLancamentos");

const PRIMEIRO_ANO = Number(PRIMEIRO_MES.slice(0, 4));
const ITENS_ANOTADOS = ["ECD", "ECF", "DEMONSTRACOES"];
const CONTROLE = /[\u0000-\u001f\u007f]/;
const doisDigitos = (n) => String(n).padStart(2, "0");
const mesDoAno = (ano, m) => `${ano}-${doisDigitos(m)}`;
const diaMes = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** o último dia útil (segunda a sexta) de um mês; os feriados não entram (o prazo da Receita é o "último dia útil") */
function ultimoDiaUtil(ano, mes) {
  const d = new Date(Date.UTC(ano, mes, 0));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** os prazos do ano: o pacote em janeiro do ano seguinte; a ECD e a ECF, que o contador envia à Receita */
const prazos = (ano) => ({ pacote: mesDoAno(ano + 1, 1), ecd: ultimoDiaUtil(ano + 1, 6), ecf: ultimoDiaUtil(ano + 1, 7) });

const anoDeHoje = (hoje) => Math.max(PRIMEIRO_ANO, Number(String(hoje).slice(0, 4)));

/** o ano pedido: de 2027 até o de hoje; vazio = o padrão (null); o resto, inválido (false) */
function anoPedido(v, hoje) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}$/.test(v)) return false;
  const ano = Number(v);
  return ano >= PRIMEIRO_ANO && ano <= anoDeHoje(hoje) ? ano : false;
}

/** o ano que a tela abre: o do último mês fechado pelo Conselho Fiscal (em janeiro ainda se manda o ano que passou); sem nenhum, o de hoje */
function anoPadrao(fechados, hoje) {
  const ultimo = [...fechados].sort().pop();
  return ultimo ? Number(ultimo.slice(0, 4)) : anoDeHoje(hoje);
}

/** os 12 meses do ano numa linha: "fechado" pelo Conselho Fiscal; "agora", o 1º que falta fechar; "aberto", outro que já começou; "depois" */
function mesesDoAno(ano, fechados, hoje) {
  const mesHoje = mesDe(hoje);
  let agora = false;
  return Array.from({ length: 12 }, (_, i) => {
    const mes = mesDoAno(ano, i + 1);
    if (fechados.has(mes)) return { mes, estado: "fechado" };
    if (mes > mesHoje || mes < PRIMEIRO_MES) return { mes, estado: "depois" };
    if (!agora) { agora = true; return { mes, estado: "agora" }; }
    return { mes, estado: "aberto" };
  });
}

/** até que mês (1 a 12) o pacote está pronto: os meses fechados seguidos desde janeiro (0: nenhum) */
function ateMes(meses) {
  let n = 0;
  while (n < meses.length && meses[n].estado === "fechado") n++;
  return n;
}

/** o pacote do ano (r20 R20_PAC): o que já está pronto até o mês, o que sai depois de dezembro e o que ainda não está no sistema */
function situacaoDoPacote(ate) {
  const livro = ate > 0 ? "pronto" : "nenhum";
  const itens = [["diario", livro], ["razao", livro], ["balancetes", livro], ["base", ate === 12 ? "pronto" : "depois"],
    ["extratos", "ainda-nao"], ["comprovantes", "ainda-nao"], ["patrimonio", "ainda-nao"]].map(([chave, estado]) => ({ chave, estado }));
  return { itens, emDia: itens.filter((x) => x.estado === "pronto").length };
}

// ---- o pacote: o livro diário, o resultado, o razão e os balancetes ----
// repasses: [{ id, mes, dia, congregacao, numero, de, ate, recibo, dizimos, ofertas }] (os aceitos dos meses fechados)
// despesas: [{ dia, congregacao, mes, valor }] (as despesas congregacionais do relatório fechado de cada congregação)
// movimentos: [{ id, dia, tipo, categoria?, valor (com sinal), descricao, centro, centroId, grupo: "tesouro"|"departamentos"|"outro", estornoDe? }]

// a coluna de cada tipo de movimento da Geral: a entrada, a saída (o valor da saída é negativo) e o que só muda de centro
// (#159: o ACERTO da reabertura nos 3 centros da Geral também só muda de centro: a parte da Geral volta à congregação ou sai dela)
const COLUNA = { ENTRADA: "entrada", SAIDA: "saida", RATEIO: "entreCentros", REPASSE: "entreCentros", ACERTO: "entreCentros" };
const NOME_DO_TIPO = { ENTRADA: "Entrada", SAIDA: "Saída", RATEIO: "Rateio", REPASSE: "Repasse ao centro", ABERTURA: "Saldo de abertura", ACERTO: "Acerto da reabertura" };
const tipoDoMovimento = (x) => (x.tipo === "ESTORNO" ? `Estorno de ${(NOME_DO_TIPO[x.estornoDe] || "movimento").toLowerCase()}` : NOME_DO_TIPO[x.tipo] || x.tipo);
const tipoReal = (x) => (x.tipo === "ESTORNO" ? x.estornoDe : x.tipo);

/** #159: o relatório refeito no novo fechamento de um mês reaberto. linhas: [{ id, congregacaoId, congregacao, mes, dia, dizimos, ofertas,
 *  dizimosRecibo, ofertasRecibo }] (cada linha do acerto, com os dízimos e as ofertas refeitos e os dos recibos do mês). Devolve os acertos do
 *  pacote (o que mudou desde o fechamento anterior: o 1º, desde os recibos; o que não mudou nada não faz linha) e os meses refeitos (o dia do
 *  último novo fechamento de cada mês) */
function acertosDoPacote(linhas) {
  const antes = new Map(), acertos = [], refeitos = new Map();
  for (const x of [...linhas].sort((a, b) => a.id - b.id)) {
    const chave = `${x.congregacaoId}|${x.mes}`;
    const a = antes.get(chave) || { dizimos: x.dizimosRecibo, ofertas: x.ofertasRecibo };
    const d = { dizimos: x.dizimos - a.dizimos, ofertas: x.ofertas - a.ofertas };
    if (d.dizimos || d.ofertas) acertos.push({ id: x.id, dia: x.dia, mes: x.mes, congregacao: x.congregacao, ...d });
    antes.set(chave, { dizimos: x.dizimos, ofertas: x.ofertas });
    if (!refeitos.has(x.mes) || refeitos.get(x.mes) < x.dia) refeitos.set(x.mes, x.dia);
  }
  return { acertos, refeitos: [...refeitos.entries()].sort().map(([mes, dia]) => ({ mes, dia })) };
}

/** o livro diário do período, por dia: os repasses (entram), as despesas congregacionais (saem), os acertos da reabertura (#159: o relatório
 *  refeito, na entrada) e os movimentos da Geral; o saldo de abertura não é movimento do período (fica no razão) */
function diario({ repasses, despesas, movimentos, acertos = [] }) {
  const linhas = [];
  for (const x of repasses) {
    linhas.push({ ordem: [x.dia, 0, x.id], dia: x.dia, tipo: "Repasse", historico: `Repasse nº ${x.numero} de ${x.congregacao} (${diaMes(x.de)} a ${diaMes(x.ate)})${x.recibo ? `, recibo ${x.recibo}` : ""}`,
      onde: x.congregacao, entrada: x.dizimos + x.ofertas, saida: 0, entreCentros: 0 });
  }
  despesas.forEach((x, i) => {
    if (!x.valor) return;
    linhas.push({ ordem: [x.dia, 1, i], dia: x.dia, tipo: "Despesas congregacionais", historico: `Despesas congregacionais de ${x.congregacao} (${nomeDoMes(x.mes)} de ${x.mes.slice(0, 4)})`,
      onde: x.congregacao, entrada: 0, saida: x.valor, entreCentros: 0 });
  });
  for (const x of acertos) {
    linhas.push({ ordem: [x.dia, 2, x.id], dia: x.dia, tipo: NOME_DO_TIPO.ACERTO,
      historico: `Acerto da reabertura: o relatório de ${nomeDoMes(x.mes)} de ${x.mes.slice(0, 4)} de ${x.congregacao} refeito pelas folhas`,
      onde: x.congregacao, entrada: x.dizimos + x.ofertas, saida: 0, entreCentros: 0 });
  }
  for (const x of movimentos) {
    const col = COLUNA[tipoReal(x)];
    if (!col) continue;
    const l = { ordem: [x.dia, 3, x.id], dia: x.dia, tipo: tipoDoMovimento(x), historico: x.descricao || tipoDoMovimento(x), onde: x.centro, entrada: 0, saida: 0, entreCentros: 0 };
    l[col] = col === "saida" ? -x.valor : x.valor;
    linhas.push(l);
  }
  linhas.sort((a, b) => (a.ordem[0] < b.ordem[0] ? -1 : a.ordem[0] > b.ordem[0] ? 1 : a.ordem[1] - b.ordem[1] || a.ordem[2] - b.ordem[2]));
  return linhas.map(({ ordem, ...l }) => l);
}

// a linha do resultado de um movimento: os departamentos e as secretarias juntos; o resto, pelo nome do centro
const GRUPO_ORDEM = { tesouro: 1, departamentos: 2, outro: 3 };
const rotuloDoGrupo = (x) => (x.grupo === "departamentos" ? "Departamentos e secretarias" : x.centro);

/** o resultado do período (a demonstração do superávit ou do déficit, no regime de caixa); os acertos da reabertura (#159) refazem os dízimos e
 *  as ofertas */
function resultado({ repasses, despesas, movimentos, acertos = [] }) {
  const soma = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const receitas = [{ rotulo: "Dízimos", valor: soma(repasses, (x) => x.dizimos) + soma(acertos, (x) => x.dizimos) },
    { rotulo: "Oferta de culto e oferta voluntária", valor: soma(repasses, (x) => x.ofertas) + soma(acertos, (x) => x.ofertas) }];
  const despesasL = [{ rotulo: "Despesas das congregações", valor: soma(despesas, (x) => x.valor) }];
  const grupos = new Map();
  for (const x of movimentos) {
    const t = tipoReal(x);
    if (t !== "ENTRADA" && t !== "SAIDA") continue;
    const chave = `${t}|${rotuloDoGrupo(x)}`;
    const g = grupos.get(chave) || { lado: t, rotulo: rotuloDoGrupo(x), ordem: [GRUPO_ORDEM[x.grupo] || 3, x.grupo === "tesouro" ? x.centroId : 0], valor: 0 };
    g.valor += t === "SAIDA" ? -x.valor : x.valor;
    grupos.set(chave, g);
  }
  const ordenados = [...grupos.values()].filter((g) => g.valor !== 0)
    .sort((a, b) => a.ordem[0] - b.ordem[0] || a.ordem[1] - b.ordem[1] || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  for (const g of ordenados) (g.lado === "ENTRADA" ? receitas : despesasL).push({ rotulo: g.rotulo, valor: g.valor });
  const totalReceitas = soma(receitas, (x) => x.valor), totalDespesas = soma(despesasL, (x) => x.valor);
  return { receitas, despesas: despesasL, totalReceitas, totalDespesas, superavit: totalReceitas - totalDespesas };
}

/** o razão: cada centro com o saldo de antes do ano, o saldo de abertura primeiro, as linhas com o saldo depois de cada uma e o saldo final.
 *  centros: [{ id, nome }] na ordem; saldosAntes: Map centroId → o saldo antes do 1º dia do ano. O centro sem saldo e sem linha não entra. */
function razao({ centros, movimentos, saldosAntes }) {
  const r = [];
  for (const cc of centros) {
    const doCentro = movimentos.filter((x) => x.centroId === cc.id)
      .sort((a, b) => (a.tipo === "ABERTURA" ? 0 : 1) - (b.tipo === "ABERTURA" ? 0 : 1) || (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.id - b.id));
    const saldoInicial = saldosAntes.get(cc.id) || 0;
    if (!doCentro.length && !saldoInicial) continue;
    let saldo = saldoInicial;
    const linhas = doCentro.map((x) => {
      saldo += x.valor;
      return { dia: x.dia, tipo: tipoDoMovimento(x), historico: x.descricao || tipoDoMovimento(x), valor: x.valor, saldo };
    });
    r.push({ centro: cc.nome, saldoInicial, saldoFinal: saldo, linhas });
  }
  return r;
}

/** um balancete por mês fechado: o resultado do mês (os repasses e as despesas pelo mês do relatório; os movimentos pelo dia) e o saldo de cada
 *  centro no fim do mês */
function balancetes({ meses, repasses, despesas, movimentos, centros, saldosAntes, acertos = [] }) {
  return meses.map((mes) => {
    // o acerto da reabertura (#159) vai com o mês do relatório refeito, como o repasse
    const doMes = { repasses: repasses.filter((x) => x.mes === mes), despesas: despesas.filter((x) => x.mes === mes),
      movimentos: movimentos.filter((x) => x.tipo !== "ABERTURA" && mesDe(x.dia) === mes), acertos: acertos.filter((x) => x.mes === mes) };
    const ate = movimentos.filter((x) => mesDe(x.dia) <= mes || x.tipo === "ABERTURA");
    const saldos = razao({ centros, movimentos: ate, saldosAntes }).map((z) => ({ centro: z.centro, saldo: z.saldoFinal }));
    return { mes, resultado: resultado(doMes), saldos };
  });
}

/** o que falta de uma congregação no ano: os meses que já acabaram sem o relatório fechado (o que o Conselho Fiscal já fechou vai junto com o mês
 *  seguinte). ate: o último mês que já acabou (null: nenhum ainda) */
function faltasDaCongregacao({ ano, hoje, fechadosConselho, relatorios }) {
  const ultimo = mesAnterior(mesDe(hoje));
  const ate = ultimo > mesDoAno(ano, 12) ? mesDoAno(ano, 12) : ultimo;
  const inicio = mesDoAno(ano, 1) < PRIMEIRO_MES ? PRIMEIRO_MES : mesDoAno(ano, 1);
  if (ate < inicio) return { ate: null, pendentes: [] };
  const pendentes = [];
  for (let m = inicio; m <= ate; m = proximoMes(m)) {
    if (!relatorios.has(m)) pendentes.push({ mes: m, vaiCom: fechadosConselho.has(m) ? proximoMes(m) : null });
  }
  return { ate, pendentes };
}

// ---- o que a Geral cadastra e anota ----
function textoLimpo(v, max) {
  if (v === undefined || v === null || v === "") return { ok: true, valor: null };
  if (typeof v !== "string" || CONTROLE.test(v)) return { ok: false };
  const t = v.trim().replace(/\s+/g, " ");
  if (!t) return { ok: true, valor: null };
  return t.length >= 2 && t.length <= max ? { ok: true, valor: t } : { ok: false };
}

/** o escritório de contabilidade (obrigatório) e o contador (se quiser) */
function validarEscritorio(d) {
  const e = textoLimpo(d && d.escritorio, 120), c = textoLimpo(d && d.contador, 120);
  if (!e.ok || !e.valor) return { ok: false, mensagem: "Escreva o nome do escritório (de 2 a 120 letras)." };
  if (!c.ok) return { ok: false, mensagem: "O nome do contador tem de 2 a 120 letras." };
  return { ok: true, escritorio: e.valor, contador: c.valor };
}

/** anotar a ECD, a ECF ou as demonstrações aprovadas de um ano: o dia em que o contador avisou (do ano até hoje, no máximo 2 anos depois) */
function validarAnotacao(d, hoje) {
  const ano = d && d.ano, item = d && d.item, dia = d && d.dia;
  if (!Number.isInteger(ano) || ano < PRIMEIRO_ANO - 1 || ano > anoDeHoje(hoje)) return { ok: false, mensagem: "Confira o ano." };
  if (!ITENS_ANOTADOS.includes(item)) return { ok: false, mensagem: "Confira o que foi entregue." };
  if (!dataValida(dia) || dia < `${ano}-01-01` || dia > hoje || Number(dia.slice(0, 4)) > ano + 2) return { ok: false, mensagem: "Confira o dia: do ano da entrega até hoje." };
  return { ok: true, ano, item, dia };
}

/** mandar o pacote de um ano: anota-se até 2 anos depois dele (a CK_FinContadorEntregas_Dia da 216); depois, a recusa com a explicação (A6 do portão
 *  de 09/12: antes, o banco recusava e a rota dava 500) */
function validarMandar(ano, hoje) {
  return Number(String(hoje).slice(0, 4)) <= ano + 2 ? { ok: true } : { ok: false, mensagem: `O pacote de ${ano} só se anota até 31/12/${ano + 2}.` };
}

/** o repasse vai no pacote só quando o Conselho Fiscal fechou o mês em que ele é conferido: o atrasado de um mês já fechado e o da congregação que
 *  não fechou vão com o fechamento do mês seguinte (a regra 2 de 08/12; A7 do portão de 09/12). rep: { mes, retratoMes }; fechados: Set "AAAA-MM" */
const repasseNoPacote = (rep, fechados) => fechados.has(mesDaAuditoria({ tipo: "REPASSE", mes: rep.mes, retratoMes: rep.retratoMes || null }, fechados));

module.exports = {
  PRIMEIRO_ANO, ITENS_ANOTADOS, ultimoDiaUtil, prazos, anoPedido, anoPadrao, mesesDoAno, ateMes, situacaoDoPacote,
  diario, resultado, razao, balancetes, faltasDaCongregacao, validarEscritorio, validarAnotacao, validarMandar, repasseNoPacote, acertosDoPacote
};
