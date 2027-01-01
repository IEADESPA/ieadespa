// shared/depConsolidado.js (#194, 22/12/2026) — a REGRA PURA do consolidado dos relatórios ACEITOS (r39-consolidado e as observações da aprovação).
// - "Cultos realizados" não é campo: é a soma dos eventos. O mesmo evento conta UMA vez: o local é de uma congregação só, e soma em qualquer nível. O da
//   área e o geral o relatório só diz QUANTOS, nunca quais: 5 congregações no mesmo congresso informam 5. Por isso não entram nos cultos: são as IDAS das
//   congregações a eles (idasArea, idasGeral), com o nome certo.
// - O centro é a comparação com o mês anterior. Sem relatório aceito naquele mês é "sem dado" (null), nunca zero.
const CHAVES = ["emComunhao", "semComunhao", "congregados", "casas", "evangelizados", "integracao", "total", "geral", "local"];

/** a soma de uma lista de relatórios (uma linha por relatório; o dinheiro em centavos) */
function somar(linhas) {
  const s = { relatorios: linhas.length, pessoas: 0 }, soma = (k) => linhas.reduce((t, x) => t + (x[k] || 0), 0);
  for (const k of CHAVES) s[k] = soma(k);
  s.pessoas = s.emComunhao + s.semComunhao + s.congregados;
  Object.assign(s, { cultos: soma("eventosLocal"), idasArea: soma("eventosArea"), idasGeral: soma("eventosGeral") });
  s.presentesEmMedia = Math.round(linhas.reduce((t, x) => t + (x.aulas ? x.presentes / x.aulas : 0), 0));   // a EBD
  return s;
}

function agrupar(linhas, id, nome) {
  const g = new Map();
  for (const x of linhas) { const k = x[id]; if (!g.has(k)) g.set(k, { id: k, nome: x[nome], linhas: [] }); g.get(k).linhas.push(x); }
  return g;
}
/** as linhas de agora, por departamento, congregação ou área, cada uma com o mês anterior ao lado */
function lado(agora, antes, id, nome) {
  const velhas = agrupar(antes, id, nome);
  return [...agrupar(agora, id, nome).values()].map((g) => ({ id: g.id, nome: g.nome, congregacoes: new Set(g.linhas.map((x) => x.congregacaoId)).size,
    agora: somar(g.linhas), antes: velhas.has(g.id) ? somar(velhas.get(g.id).linhas) : null }));
}
function consolidar({ agora, antes, nivel }) {
  return { nivel, agora: somar(agora), antes: antes.length ? somar(antes) : null, porDepartamento: lado(agora, antes, "departamentoId", "sigla"),
    porCongregacao: lado(agora, antes, "congregacaoId", "congregacao"), porArea: lado(agora, antes, "areaId", "area") };
}

/** o nível da vista: uma congregação, uma área inteira ou o campo */
function nivelDaVista(congregacoes) {
  if (congregacoes.length === 1) return "congregacao";
  const areas = new Set(congregacoes.map((c) => c.areaId));
  return areas.size === 1 && !areas.has(0) ? "area" : "geral";
}

module.exports = { somar, consolidar, nivelDaVista };
