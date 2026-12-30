// As leituras do Painel de Finanças (#323), nos formatos do servidor, com nomes e valores inventados. "meio": 12/01/2027, com trabalho em cada nível;
// "zerado": 01/01/2027, o primeiro dia (o bloco na mão, nada lançado, os saldos de abertura por lançar). O dinheiro em centavos.
const ATAQUE = "<img src=x onerror=__xss()>";
const AGORA = { meio: "2027-01-12T13:00:00Z", zerado: "2027-01-01T13:00:00Z" };
const NOMES = [[2, "Vila Nova"], [3, "Betel"], [4, "Monte Sião"], [5, "Rosa de Saron"], [6, `Boa Esperança ${ATAQUE}`], [7, "Cidade Jardim"], [8, "Filadélfia"], [9, "Vale de Bênçãos"]];
const cong = (id, nome, o = {}) => ({ id, nome, ultimoLancamento: "2027-01-10", lancadoNoMes: 320000, folhasNoMes: 14, agora: { bloco: 1401, folha: 70065 }, precisa: [], entrega: null, ...o });
const DO_MEIO = { 4: { agora: null, folhasNoMes: 0, lancadoNoMes: 0 }, 5: { precisa: ["2 folhas sem destino", "1 dízimo por Pix para ligar"] }, 6: { agora: null } };

function lancamentos(quando, so) {
  const congregacoes = NOMES.filter(([id]) => !so || id === so).map(([id, nome]) => cong(id, nome, quando === "zerado"
    ? { ultimoLancamento: null, lancadoNoMes: 0, folhasNoMes: 0, agora: id < 7 ? { bloco: 1401, folha: 70051 } : null } : so ? { precisa: ["1 dízimo por Pix para ligar"] } : DO_MEIO[id]));
  return { corpo: { sucesso: true, mes: "2027-01-01", congregacoes, resumo: { congregacoes: congregacoes.length, lancaram: congregacoes.filter((c) => c.folhasNoMes).length,
    total: congregacoes.reduce((s, c) => s + c.lancadoNoMes, 0), precisam: congregacoes.filter((c) => c.precisa.length).length } } };
}
function repassesDaArea(quando) {
  const sit = quando === "zerado" ? {} : { 2: ["falta o último", "azul"], 3: ["esperando a Geral", "ouro"], 7: ["esperando a Geral", "ouro"] };
  return { corpo: { sucesso: true, mes: "2027-01-01", hoje: AGORA[quando].slice(0, 10), congregacoes: NOMES.map(([id, nome]) => {
    const [texto, tom] = sit[id] || ["nenhum repasse ainda", "neutro"];
    return { id, nome, comoRepassa: null, repasses: "0", situacao: { texto, tom }, recebidoNoMes: 0, comEla: 0, aConferir: tom === "ouro" };
  }) } };
}
const repasses = (quando) => ({ corpo: { sucesso: true, congregacao: { id: 2, nome: "Vila Nova", area: "Área 2" }, podeMandar: true, podeReceber: false, hoje: AGORA[quando].slice(0, 10), mes: "2027-01-01",
  paraLigar: 0, comoRepassa: null, repasses: [], fechado: false, esperando: null, ...(quando === "zerado" ? { naGeral: 1009800, comEla: 0, proximo: { lancado: 0, periodo: "" } }
    : { naGeral: 1187040, comEla: 98000, proximo: { lancado: 246050, periodo: "01 a 12/01" } }) } });
const blocos = (nivel, livres) => ({ corpo: { sucesso: true, blocos: [], total: 0, pagina: 1, porPagina: 40, resumo: nivel === "local" ? { tipo: "seus", emUsoOuEsperando: 1, folhasLivres: livres } : { tipo: "lote", lote: null },
  escopo: { geral: false, congregacoes: nivel === "local" ? 1 : NOMES.length, area: "Área 2", congregacao: nivel === "local" ? "Vila Nova" : null } } });
const despesa = (id, congregacao) => ({ id, congregacaoId: 3, congregacao, area: "Área 2", tipoId: 1, tipo: "Energia", detalhe: "", valor: 18000, dia: "2027-01-08", mes: "2027-01-01", quemPaga: "GERAL", situacao: "ESPERANDO", situacaoTexto: "" });
const fila = (quando) => ({ corpo: { sucesso: true, limite: null, feitas: [], ehPresidente: false, ...(quando === "zerado" ? { aceitar: [], presidente: [], pagar: [] }
  : { aceitar: [despesa(1, "Betel"), despesa(2, "Vila Nova")], presidente: [despesa(3, "Filadélfia")], pagar: [despesa(4, "Betel")] }) } });
const aberturas = (quando) => ({ corpo: { sucesso: true, nivel: "geral", hoje: AGORA[quando].slice(0, 10), saldoEm: "31/12/2026", congregacoes: [], departamentos: [], gerais: [], faltam: quando === "zerado" ? 8 : 0,
  opcoes: [...(quando === "zerado" ? [...["Tesouro Geral", "Convenção", "Presidente"].map((nome) => ["GERAL", nome]), ...NOMES.map(([, nome]) => ["CONGREGACAO", nome])] : []), ["DEPARTAMENTO", "Missões"]]
    .map(([tipo, nome], i) => ({ centro: i + 1, tipo, nome })) } });
const nota = (possoConferir) => ({ estado: "conferencia", possoConferir, esperaNota: false });
const fechamento = (quando) => ({ corpo: { sucesso: true, nivel: "conselho", hoje: AGORA[quando].slice(0, 10), mes: "2027-01", estado: "aberto", fechadoEm: null, rodada: 1, maioria: 2, conselheiros: [], souConselheiro: true,
  notas: quando === "zerado" ? [] : [nota(true), nota(true), nota(true), nota(false), { estado: "travada", possoConferir: false, esperaNota: false }],
  correcoesPedidas: quando === "zerado" ? [] : [{ id: 1, possoVotar: true }], final: { acabou: false, votos: [], possoVotar: false }, ultimoFechado: null } });

const F = "/api/financeiro";
/** as respostas de cada leitura do Painel para um nível ("geral", "area", "local" ou "conselho") */
function respostasDoPainel(nivel, quando) {
  if (nivel === "conselho") return { [`${F}/fechamento`]: fechamento(quando) };
  if (nivel === "geral") return { [`${F}/lancamentos/area`]: lancamentos(quando), [`${F}/repasses/area`]: repassesDaArea(quando), [`${F}/despesas/fila`]: fila(quando), [`${F}/centros-custo`]: aberturas(quando) };
  if (nivel === "area") return { [`${F}/lancamentos/area`]: lancamentos(quando), [`${F}/repasses/area`]: repassesDaArea(quando), [`${F}/blocos`]: blocos("area") };
  return { [`${F}/lancamentos/area`]: lancamentos(quando, 2), [`${F}/repasses`]: repasses(quando), [`${F}/blocos`]: blocos("local", quando === "zerado" ? 50 : 8) };
}
module.exports = { respostasDoPainel, AGORA_PAINEL: AGORA };
