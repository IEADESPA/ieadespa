// shared/finGraficos.js (FASE 10, Financeiro, parte 12, issue #128, 08/12/2026) — a REGRA PURA de "Monte o seu gráfico" (as consultas em
// shared/finGraficosDb.js, a rota FinGraficos, financeiro/graficos). Tela aprovada: rodada 20, "r20-relatorios", opção 3 (aprovada em 20/11/2026:
// "os relatórios (opção 3, Monte o seu gráfico)"), a aba "Meus gráficos" da Visão geral.
//
// - Quem vê escolhe os números (até 4, as 4 cores do desenho), o jeito (barras, linhas, faixas), o período (o mês, 6 meses, o ano: os 13 meses até o
//   mês escolhido) e por quem (a Igreja toda, por área, por congregação). O servidor manda os valores de cada congregação do escopo, mês a mês; a
//   tela soma e desenha (front/src/financeiro/graficos.ts).
// - Cada nível vê o que é dele: a Tesouraria Geral e o Conselho Fiscal, a Igreja toda (e só eles, os 3 centros da Geral, do rateio); a área, as
//   congregações dela; a congregação, a dela.
// - Os números saem dos repasses ACEITOS pela Geral (o mês é o do relatório): o arrecadado (o dízimo e as ofertas), o que chegou à Geral (o Pix e a
//   espécie entregue), o retido (o arrecadado que não chegou: a espécie que ficou na congregação; nunca negativo), as despesas congregacionais (as
//   do fechamento, no último repasse do mês). Na Geral, do rateio sem estorno: o Tesouro Geral, o Presidente e a Convenção (o fundo e o dízimo do
//   pastor).
// - "Guardar este gráfico": a montagem (os números, o jeito, o período, por quem) com um nome, até 8 por pessoa (migração 214).
// Valores em centavos.
const L = require("./finLancamentos");

const NUMEROS = Object.freeze({
  geral: [["tesouro", "Tesouro Geral"], ["presidente", "Presidente"], ["convencao", "Convenção"], ["retido", "Retido nas congregações"], ["arrecadado", "Arrecadado"],
    ["chegou", "Chegou à Geral"]],
  area: [["arrecadado", "Arrecadado"], ["chegou", "Chegou à Geral"], ["retido", "Retido nas congregações"], ["despesas", "Despesas congregacionais"], ["dizimos", "Dízimos"],
    ["ofertas", "Ofertas"]],
  local: [["arrecadado", "Arrecadado"], ["chegou", "Entregue à Geral"], ["retido", "Retido na congregação"], ["despesas", "Despesas congregacionais"], ["dizimos", "Dízimos"],
    ["ofertas", "Ofertas"]]
});
/** os marcados quando a tela abre (o desenho) */
const PADRAO = Object.freeze({ geral: ["tesouro", "presidente", "convencao"], area: ["arrecadado", "chegou", "despesas"], local: ["arrecadado", "chegou", "despesas"] });
const JEITOS = Object.freeze(["barras", "linhas", "faixas"]);
const PERIODOS = Object.freeze(["mes", "6meses", "ano"]);
/** "4. Por": a Geral vê a Igreja toda, por área ou por congregação; a área, ela toda ou por congregação; a congregação não tem a escolha */
const POR = Object.freeze({ geral: ["total", "area", "congregacao"], area: ["total", "congregacao"], local: ["total"] });
const MAX_NUMEROS = 4;
const MAX_GUARDADOS = 8;
const MAX_NOME = 40;
const MAX_CONFIG = 400;
const MESES_NA_JANELA = 13;

const numerosDo = (nivel) => (NUMEROS[nivel] || []).map(([chave, rotulo]) => ({ chave, rotulo }));

/** o nível da tela: a Tesouraria Geral e o Conselho Fiscal, a Igreja toda; a tesouraria da área, a área; senão, a congregação */
function nivelDaVisao({ daGeral, conselho, nivel }) {
  if (daGeral || conselho) return "geral";
  return nivel === "AREA" ? "area" : "local";
}

const n = (v) => (Number.isFinite(v) ? Math.round(v) : 0);
/** os valores de um mês de uma congregação: as somas dos repasses aceitos dela no mês (centavos) */
function valoresDoMes({ dizimos, ofertaCulto, ofertaVoluntaria, pix, entregue, despesas } = {}) {
  const d = n(dizimos), ofertas = n(ofertaCulto) + n(ofertaVoluntaria), arrecadado = d + ofertas, chegou = n(pix) + n(entregue);
  return { arrecadado, dizimos: d, ofertas, chegou, retido: Math.max(0, arrecadado - chegou), despesas: n(despesas) };
}

/** o mês pedido ("2026-10"): vazio = o de hoje; o dia 1 dele, de 2020 até o de hoje; false = inválido */
function mesPedido(v, hoje) {
  if (v === undefined || v === null || v === "") return L.mesDe(hoje);
  return (typeof v === "string" && L.mesDaTela(v, hoje)) || false;
}

/** os 13 meses até o mês ("2026-10-01" → de "2025-10-01" a "2026-10-01") */
function janela(ate) {
  const ano = Number(ate.slice(0, 4)), mes = Number(ate.slice(5, 7)) - 1;
  return Array.from({ length: MESES_NA_JANELA }, (_, i) => new Date(Date.UTC(ano, mes - (MESES_NA_JANELA - 1) + i, 1)).toISOString().slice(0, 10));
}

const objeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
/** a montagem que se guarda: até 4 números do nível, sem repetir; o jeito, o período e por quem, das listas */
function lerMontagem(corpo, nivel) {
  if (!objeto(corpo)) return { ok: false, mensagem: "Escolha de 1 a 4 números da lista." };
  const validos = new Set((NUMEROS[nivel] || []).map(([c]) => c));
  const nums = corpo.numeros;
  if (!Array.isArray(nums) || !nums.length || nums.length > MAX_NUMEROS || new Set(nums).size !== nums.length || !nums.every((x) => typeof x === "string" && validos.has(x))) {
    return { ok: false, mensagem: "Escolha de 1 a 4 números da lista." };
  }
  if (!JEITOS.includes(corpo.jeito)) return { ok: false, mensagem: "Escolha o jeito: barras, linhas ou faixas." };
  if (!PERIODOS.includes(corpo.periodo)) return { ok: false, mensagem: "Escolha o período: mês, 6 meses ou ano." };
  if (!(POR[nivel] || []).includes(corpo.por)) return { ok: false, mensagem: "Escolha por quem ver o gráfico." };
  return { ok: true, montagem: { numeros: nums.slice(), jeito: corpo.jeito, periodo: corpo.periodo, por: corpo.por } };
}
/** o texto que vai para o banco (FinGraficosGuardados.Config) */
const paraGuardar = (montagem) => JSON.stringify({ numeros: montagem.numeros, jeito: montagem.jeito, periodo: montagem.periodo, por: montagem.por });
/** a montagem que volta do banco, conferida de novo (estragada ou de outro nível: null, e o gráfico some da lista) */
function doGuardado(texto, nivel) {
  if (typeof texto !== "string") return null;
  let v;
  try { v = JSON.parse(texto); } catch (_) { return null; }
  const r = lerMontagem(v, nivel);
  return r.ok ? r.montagem : null;
}

/** o nome do gráfico guardado: de 1 a 40 letras, os espaços juntos, sem caractere de controle nem o invisível que vira o texto (bidi) */
function lerNome(v) {
  if (typeof v !== "string") return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(v)) return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t && t.length <= MAX_NOME ? t : null;
}

module.exports = {
  NUMEROS, PADRAO, JEITOS, PERIODOS, POR, MAX_NUMEROS, MAX_GUARDADOS, MAX_NOME, MAX_CONFIG, MESES_NA_JANELA,
  numerosDo, nivelDaVisao, valoresDoMes, mesPedido, janela, lerMontagem, paraGuardar, doGuardado, lerNome
};
