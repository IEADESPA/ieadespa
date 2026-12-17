// shared/finMural.js (FASE 10, Financeiro, parte 10, issue #127, 08/12/2026) — a REGRA PURA da FOLHA DO MURAL. Depois que a Tesouraria Geral
// aceita o último repasse do mês (o fechamento, shared/finRepasses.js), a congregação imprime a folha que vai para o mural da igreja:
//
// - a lista contínua das folhas do mês, como a planilha (finLancamentos.montarPlanilha): o bloco, a folha e o nome do dizimista, SEM VALOR. A folha
//   de outro mês fica só com a linha ("referente ao mês posterior" ou "anterior"), a que não virou lançamento fica "folha cancelada" (arrancada,
//   extraviada, inexistente), e a oferta sem nome, "Oferta de culto (sem nome)";
// - 50 nomes por folha, sem cortar; na última, as contas do mês (o fechamento: o total, as despesas, o líquido, 60% para a Geral e 40% para o
//   centro de custo da congregação), as 3 assinaturas e o QR. Se a última tiver linhas demais para caber as contas, elas vão numa folha só delas;
// - cada folha tem o seu código: o do recibo que fechou o mês (FinRepasses.Codigo, "R4VN-27KD") com o número da folha ("R4VN-27KD-2"). Nada de
//   tabela nova: a página pública (conferir-financeiro.html, rota ConferirDocumentoFin) refaz o mural na hora e mostra o mínimo, nunca os nomes.
//
// As consultas em shared/finMuralDb.js; a rota FinMural (financeiro/mural). Tela aprovada: rodada 26, "r26-folha-mural", opção 1 (versão única).
// Valores em centavos.
const L = require("./finLancamentos");
const { ALFABETO, PARTE_DA_GERAL } = require("./finRepasses");

const POR_FOLHA = 50;
/** a última folha cabe as contas, as 3 assinaturas e o QR com até 28 linhas (o papel A4 do desenho); com mais, as contas vão para a seguinte */
const MAX_COM_CONTAS = 28;
const MAX_FOLHAS = 999;
const milhar = (x) => Number(x).toLocaleString("pt-BR");
const tem = (v) => typeof v === "string" && v.trim() !== "";
const DESTINO = { CANCELADA: "cancelada", ARRANCADA: "arrancada", EXTRAVIADA: "extraviada", INEXISTENTE: "inexistente" };
const SEM_NOME = { OFERTA_CULTO: "Oferta de culto (sem nome)", OFERTA_VOLUNTARIA: "Oferta voluntária (sem nome)" };

/** uma linha da planilha → a linha do mural (o nome, nunca o valor); marca: nome | semNome | posterior | anterior | folha */
function linhaDoMural(l) {
  const base = { bloco: milhar(l.bloco), folha: milhar(l.folha) };
  switch (l.situacao) {
    case "lancada": case "preencher": {
      const nome = tem(l.membro) ? l.membro : tem(l.nome) ? l.nome : null;
      return nome ? { ...base, texto: nome, marca: "nome" } : { ...base, texto: SEM_NOME[l.tipo] || "sem nome", marca: "semNome" };
    }
    case "posterior": case "depois": return { ...base, texto: "referente ao mês posterior", marca: "posterior" };
    case "anterior": return { ...base, texto: "referente ao mês anterior", marca: "anterior" };
    case "excecao": return { ...base, texto: `folha ${DESTINO[l.destino] || String(l.destino || "").toLowerCase()}`, marca: "folha" };
    default: return { ...base, texto: "folha sem lançamento", marca: "folha" };
  }
}

/** as linhas em folhas de 50; a última leva as contas (com até MAX_COM_CONTAS linhas; senão, uma folha a mais só com elas) */
function folhasDoMural(linhas) {
  const folhas = [];
  for (let i = 0; i < linhas.length; i += POR_FOLHA) folhas.push(linhas.slice(i, i + POR_FOLHA));
  if (!folhas.length || folhas[folhas.length - 1].length > MAX_COM_CONTAS) folhas.push([]);
  return folhas;
}

/** os números em faixas ("70.090 e 70.163 a 70.224") */
function faixasTexto(numeros) {
  const n = [...new Set(numeros.map(Number))].sort((a, b) => a - b), faixas = [];
  for (const x of n) {
    const ult = faixas[faixas.length - 1];
    if (ult && x === ult[1] + 1) ult[1] = x; else faixas.push([x, x]);
  }
  const t = faixas.map(([a, b]) => (a === b ? milhar(a) : `${milhar(a)} a ${milhar(b)}`));
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t[0] || "";
}

/** os blocos ("bloco 1.398", "blocos 1.403 e 1.404", "blocos 1.401 a 1.403", "blocos 1.401, 1.403 e 1.404") */
function blocosTexto(numeros) {
  const n = [...new Set(numeros.map(Number))].sort((a, b) => a - b);
  if (n.length === 1) return `bloco ${milhar(n[0])}`;
  if (n.length === 2) return `blocos ${milhar(n[0])} e ${milhar(n[1])}`;
  if (n[n.length - 1] - n[0] === n.length - 1) return `blocos ${milhar(n[0])} a ${milhar(n[n.length - 1])}`;
  return `blocos ${n.slice(0, -1).map(milhar).join(", ")} e ${milhar(n[n.length - 1])}`;
}

/** o nome da congregação no papel: "Congregação Vila Nova" (o nome que já começa com "Congregação" fica como está) */
const nomeNoPapel = (nome) => (/^congrega[çc][ãa]o\b/i.test(String(nome).trim()) ? String(nome).trim() : `Congregação ${String(nome).trim()}`);
const mesPorExtenso = (mes) => `${L.nomeDoMes(mes)} de ${mes.slice(0, 4)}`;

/** o alto de cada folha: "Congregação Vila Nova · relatório de novembro de 2026" e "blocos 1.401 a 1.403 · folhas 70.063 a 70.164" */
function cabecalho({ congregacao, mes, linhas }) {
  const titulo = `${nomeNoPapel(congregacao)} · relatório de ${mesPorExtenso(mes)}`;
  if (!linhas.length) return { titulo, sub: "nenhuma folha neste mês" };
  const folhas = linhas.map((l) => l.folha);
  return { titulo, sub: `${blocosTexto(linhas.map((l) => l.bloco))} · ${folhas.length > 1 ? "folhas" : "folha"} ${faixasTexto(folhas)}` };
}

/** o quadro das contas (o r25): o fechamento gravado no aceite do último repasse. O provisório (as despesas congregacionais ainda fora do sistema,
 *  finRepasses.DESPESAS_NO_FECHAMENTO) diz isso na linha das despesas */
function contasDoMural({ fechamento: f, congregacao, mes }) {
  const despesas = f.provisorio ? "(−) Despesas congregacionais: ainda não entram no sistema"
    : f.despesas === 0 ? "(−) Despesas congregacionais: nenhuma neste mês" : "(−) Despesas congregacionais";
  return {
    titulo: `As contas de ${L.nomeDoMes(mes)}`,
    linhas: [
      { rotulo: "Total arrecadado (dízimos e ofertas)", valor: f.arrecadado, forte: true },
      { rotulo: despesas, valor: f.despesas, forte: false },
      { rotulo: "(=) Líquido, para dividir", valor: f.liquido, forte: true },
      { rotulo: `Geral (${PARTE_DA_GERAL}%)`, valor: f.parteGeral, forte: false },
      { rotulo: `Congregação (${100 - PARTE_DA_GERAL}%): vai para o centro de custo de ${congregacao}`, valor: f.liquido - f.parteGeral, forte: false }
    ],
    // #159 (o I2 do portão): o mês refeito no novo fechamento de um mês reaberto leva a marca do relatório
    refeito: f.refeitoEm ? `Refeito em ${dataBr(f.refeitoEm)}, depois da reabertura` : null
  };
}

/** o código de cada folha: o do mural do mês (FinRepasses.CodigoMural, a 217), com o número da folha */
const codigoDaFolha = (codigo, n) => `${codigo}-${n}`;

const LETRA = `[${ALFABETO}]`;
const CODIGO = new RegExp(`^(${LETRA}{4})-?(${LETRA}{4})(?:-([1-9]\\d{0,2}))?$`);
/** o código digitado ou lido no QR → { codigo: "R4VN-27KD", folha: 2 | null }; o que não é código, null (a rota responde o mesmo 404) */
function lerCodigo(texto) {
  if (typeof texto !== "string" || texto.length > 40) return null;
  const limpo = texto.trim().toUpperCase().replace(/\s+/g, "-");
  const x = CODIGO.exec(limpo);
  if (!x) return null;
  return { codigo: `${x[1]}-${x[2]}`, folha: x[3] ? Number(x[3]) : null };
}

const nomeDe = (p) => (p && tem(p.nome) ? p.nome.trim() : "");
const TRATAMENTO = { PASTOR: "Pr.", PRESBITERO: "Pb.", EVANGELISTA: "Ev." };
/** o nome com o tratamento do cargo ministerial ("Pr. Daniel Matos", "Pb. Natanael Costa"); os outros cargos, só o nome */
const nomeComTratamento = (p) => { const n = nomeDe(p); return n && TRATAMENTO[p.cargoMinisterial] ? `${TRATAMENTO[p.cargoMinisterial]} ${n}` : n; };
/** as 3 assinaturas do fim: o Tesoureiro Geral, a tesouraria local (tesoureira ou tesoureiro pelo cadastro; sem o dado, "tesouraria") e o dirigente,
 *  com o tratamento. Quem falta, a linha em branco. Cada um: { nome, sexo?, cargoMinisterial? } */
function assinaturasDoMural({ tesoureiroGeral, tesourariaLocal, dirigente } = {}, congregacao) {
  const local = nomeDe(tesourariaLocal), sexo = tesourariaLocal && tesourariaLocal.sexo;
  return [
    { nome: nomeDe(tesoureiroGeral), papel: "Tesoureiro Geral" },
    { nome: local, papel: `${local && sexo === "F" ? "tesoureira" : local && sexo === "M" ? "tesoureiro" : "tesouraria"} · ${congregacao}` },
    { nome: nomeComTratamento(dirigente), papel: `dirigente · ${congregacao}` }
  ];
}

/** as folhas de outro mês (o quadro "Antes de imprimir" da tela): as que vieram marcadas "mês posterior" do mês anterior e somam aqui, as que são
 *  do mês seguinte (só a linha) e as que somaram no anterior (só a tarja) */
function marcasDoMural(linhas) {
  const de = (f) => linhas.filter(f).map((l) => milhar(l.folha));
  return {
    veio: de((l) => (l.situacao === "lancada" || l.situacao === "preencher") && l.veioDoMesAnterior === true),
    posterior: de((l) => l.situacao === "posterior" || l.situacao === "depois"),
    anterior: de((l) => l.situacao === "anterior")
  };
}

/** o mural inteiro de um mês fechado: o cabeçalho, as folhas (cada uma com o código, quantas linhas e a primeira e a última folha), as contas e as
 *  assinaturas. `linhas`: as da planilha do mês, na ordem; `codigo`: o do mural do mês (FinRepasses.CodigoMural) */
function montarMural({ congregacao, mes, linhas, fechamento, codigo, assinaturas }) {
  const doMural = linhas.map(linhaDoMural);
  const folhas = folhasDoMural(doMural).slice(0, MAX_FOLHAS).map((ls, i) => ({
    n: i + 1, codigo: codigoDaFolha(codigo, i + 1), linhas: ls, quantas: ls.length,
    primeira: ls.length ? ls[0].folha : null, ultima: ls.length ? ls[ls.length - 1].folha : null
  }));
  return {
    congregacao, mes, mesNome: L.nomeDoMes(mes), cabecalho: cabecalho({ congregacao, mes, linhas }), total: folhas.length, folhas,
    contas: contasDoMural({ fechamento, congregacao, mes }), assinaturas: assinaturasDoMural(assinaturas, congregacao), marcas: marcasDoMural(linhas)
  };
}

/** o que a página pública mostra de uma folha do mural: a congregação, o mês, "folha 2 de 3", quantas linhas e de qual a qual, e na última as
 *  contas. Nunca os nomes (os dizimistas nem quem assina). A folha que não existe, null */
function conferenciaDaFolha(mural, n) {
  const f = Number.isInteger(n) && n >= 1 ? mural.folhas[n - 1] : null;
  if (!f) return null;
  return {
    tipo: "mural", congregacao: mural.congregacao, mes: mural.mes, mesNome: mesPorExtenso(mural.mes), folha: f.n, de: mural.total,
    quantas: f.quantas, primeira: f.primeira, ultima: f.ultima, contas: f.n === mural.total ? mural.contas : null
  };
}

const dataBr = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
/** o que a página pública mostra de um recibo de repasse: o número, a congregação, o mês, o dia do aceite, a espécie entregue e se fechou o mês */
function conferenciaDoRecibo({ numero, congregacao, mes, aceitoEm, entregue, ultimo }) {
  return { tipo: "recibo", numero, congregacao, mes, mesNome: mesPorExtenso(mes), aceitoEm: dataBr(aceitoEm), entregue, fechouOMes: !!ultimo };
}

module.exports = {
  POR_FOLHA, MAX_COM_CONTAS, linhaDoMural, folhasDoMural, faixasTexto, blocosTexto, nomeNoPapel, cabecalho, contasDoMural, codigoDaFolha, lerCodigo,
  nomeComTratamento, assinaturasDoMural, marcasDoMural, montarMural, conferenciaDaFolha, conferenciaDoRecibo
};
