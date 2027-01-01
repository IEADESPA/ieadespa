// Os resultados (#194): o consolidado e o mês a mês dos relatórios aceitos. O centro é o que ele pediu ao aprovar a r39 (18/12/2026): o mês × o mês passado,
// se cresceu ou caiu, a chamada à ação e o gráfico que cada um monta. As somas vêm prontas do servidor (api/shared/depConsolidado.js); aqui estão os
// textos e a ordem. depPainelTela.test.js prova.
import { mesCurto, mesLongo } from "../comum/formato";
import { emReais } from "../financeiro/lancamentos";
import { mudou, quais } from "./painel";
import type { CampoContado, Consolidado, Lado, MesAMes, Soma } from "./tipos";

export type Medida = "pessoas" | "emComunhao" | "congregados" | "semComunhao" | "cultos" | "casas" | "evangelizados" | "integracao" | "total" | "geral" | "local";
interface SobreAMedida { readonly rotulo: string; readonly pela?: string; readonly dinheiro?: true }
export const MEDIDAS: Readonly<Record<Medida, SobreAMedida>> = {
  pessoas: { rotulo: "Pessoas", pela: "pelas pessoas" }, emComunhao: { rotulo: "Em comunhão" }, congregados: { rotulo: "Congregados" }, semComunhao: { rotulo: "Sem comunhão" },
  cultos: { rotulo: "Cultos realizados", pela: "pelos cultos" }, casas: { rotulo: "Casas visitadas", pela: "pelas casas visitadas" }, evangelizados: { rotulo: "Evangelizados", pela: "pelo evangelismo" },
  integracao: { rotulo: "Integração", pela: "pela integração" }, total: { rotulo: "Entradas", dinheiro: true }, geral: { rotulo: "Para a Geral", dinheiro: true }, local: { rotulo: "No local", dinheiro: true }
};
export const escrever = (m: Medida, v: number): string => (MEDIDAS[m].dinheiro ? emReais(v) : v.toLocaleString("pt-BR"));
/** quanto mudou, na medida de cada número: "+2" ou "+R$ 20,00" */
export const diferenca = (m: Medida, agora: number, antes: number): string => (!MEDIDAS[m].dinheiro || agora === antes ? mudou(agora, antes) : `${agora > antes ? "+" : "−"}${emReais(Math.abs(agora - antes))}`);
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const n = (v: number) => v.toLocaleString("pt-BR");
export const aceitos = (q: number): string => (q === 1 ? "1 relatório aceito" : `${n(q)} relatórios aceitos`);

// ---- por quem se olha ----

export type Por = "departamento" | "congregacao" | "area" | "mes";
/** as linhas da vista: a congregação e o campo por departamento; a área, pelas congregações dela; com um departamento só, pelo lugar */
export function linhasDaVista(d: Consolidado): { por: Exclude<Por, "mes">; itens: readonly Lado[] } {
  if (d.nivel === "area") return { por: "congregacao", itens: d.porCongregacao };
  return d.departamentos.length > 1 || d.nivel === "congregacao" ? { por: "departamento", itens: d.porDepartamento } : { por: "area", itens: d.porArea };
}

// ---- cresceu ou caiu ----

export interface Movimento { readonly medida: Medida; readonly rotulo: string; readonly agora: number; readonly antes: number; readonly foi: "subiu" | "caiu" | "igual"; /** em quem mais caiu */ readonly quem: { readonly id: number; readonly nome: string; readonly agora: number; readonly antes: number } | null }
export interface Crescimento { readonly titulo: string; readonly chamada: string; readonly movimentos: readonly Movimento[]; /** quantos relatórios faltam aceitar para alcançar o mês de antes */ readonly faltam: number }

const CENTRO: readonly Medida[] = ["pessoas", "cultos", "casas", "evangelizados", "integracao"];
export function crescimento(d: Consolidado): Crescimento {
  const mes = mesLongo(d.mes), Mes = maiuscula(mes), passado = mesLongo(d.mesAnterior), { por, itens } = linhasDaVista(d), antes = d.antes, agora = d.agora;
  const sem = (titulo: string, chamada: string, faltam = 0): Crescimento => ({ titulo, chamada, movimentos: [], faltam });
  if (!agora.relatorios) return sem(`${Mes} ainda não tem relatório aceito`, "O resultado aparece aqui assim que a Secretaria Geral aceita o primeiro.");
  if (!antes) return sem(`${Mes} ainda não tem com o que comparar`, "A comparação começa no mês que vem, com os relatórios aceitos.");
  // com menos relatórios que no mês passado, a soma menor não quer dizer que caiu
  const faltam = antes.relatorios - agora.relatorios;
  if (faltam > 0) return sem(`${Mes} ainda tem ${aceitos(agora.relatorios)}; ${passado} teve ${n(antes.relatorios)}`, faltam === 1 ? "Os números sobem quando o outro for aceito." : `Os números sobem quando os outros ${n(faltam)} forem aceitos.`, faltam);
  const movimentos = CENTRO.filter((m) => agora[m] || antes[m]).map((medida): Movimento => {
    const a = agora[medida], b = antes[medida], foi = a > b ? "subiu" : a < b ? "caiu" : "igual";
    const queda = (x: Lado) => (x.antes ? x.antes[medida] - x.agora[medida] : 0);
    const pior = foi === "caiu" && itens.length > 1 ? itens.reduce((p, x) => (queda(x) > queda(p) ? x : p)) : null;
    return { medida, rotulo: MEDIDAS[medida].rotulo, agora: a, antes: b, foi, quem: pior && pior.antes && queda(pior) > 0 ? { id: pior.id, nome: pior.nome, agora: pior.agora[medida], antes: pior.antes[medida] } : null };
  });
  const quantos = (foi: Movimento["foi"]) => movimentos.filter((m) => m.foi === foi).length, subiram = quantos("subiu"), cairam = quantos("caiu"), de = movimentos.length;
  const SEMPRE = "a igreja tem que estar em constante crescimento";
  if (!subiram && !cairam) return { titulo: `${Mes} ficou igual a ${passado}`, chamada: `${maiuscula(SEMPRE)}: escolham juntos um número para crescer.`, movimentos, faltam: 0 };
  if (!cairam) return { titulo: `${Mes} cresceu em ${subiram} de ${de} e não caiu em nenhum`, chamada: `Continue assim: ${SEMPRE}.`, movimentos, faltam: 0 };
  // por onde começar: a maior queda, em proporção
  const pior = movimentos.filter((m) => m.foi === "caiu").reduce((p, x) => (x.agora / x.antes < p.agora / p.antes ? x : p)), q = pior.quem ?? pior;
  const deQuem = pior.quem ? ` ${por === "congregacao" ? "de" : "da"} ${pior.quem.nome}` : "";
  return { titulo: subiram ? `${Mes} cresceu em ${subiram} de ${de} e caiu em ${cairam}` : `${Mes} caiu em ${cairam} de ${de}`,
    chamada: `${maiuscula(SEMPRE)}: comece ${MEDIDAS[pior.medida].pela ?? ""}${deQuem}, de ${n(q.antes)} para ${n(q.agora)}.`, movimentos, faltam: 0 };
}

// ---- os números e as listas ----

const idas = (s: Soma): number => s.idasArea + s.idasGeral;
const sobre = (agora: number, antes: number | null, passado: string) => (antes === null ? `sem ${passado} para comparar` : agora === antes ? `igual a ${passado}` : `${mudou(agora, antes)} sobre ${passado}`);
export interface NumeroComparado { readonly rotulo: string; readonly valor: string; readonly nota: string }
function numeros(d: Consolidado, quais: readonly Medida[], comIdas = false): NumeroComparado[] {
  const passado = mesLongo(d.mesAnterior), antes = d.antes, faltam = !!antes && antes.relatorios > d.agora.relatorios;
  // com relatórios por aceitar, a soma menor não quer dizer que caiu: mostra só o número do mês de antes
  const nota = (agora: number, velho: number | null, texto: string) => (faltam ? `${passado}: ${texto}` : sobre(agora, velho, passado));
  const lista = quais.map((m) => ({ rotulo: MEDIDAS[m].rotulo, valor: escrever(m, d.agora[m]), nota: nota(d.agora[m], antes ? antes[m] : null, antes ? escrever(m, antes[m]) : "") }));
  if (comIdas) lista.push({ rotulo: "Idas a eventos", valor: n(idas(d.agora)), nota: nota(idas(d.agora), antes ? idas(antes) : null, antes ? n(idas(antes)) : "") });
  return lista;
}
export const temPessoas = (d: Consolidado): boolean => d.agora.pessoas > 0 || (d.antes?.pessoas ?? 0) > 0;
export const numerosDasAcoes = (d: Consolidado): NumeroComparado[] => numeros(d, ["cultos", "casas", "evangelizados", "integracao"], true);
/** os 6 do alto (r39Alto); uma secretaria sozinha não reúne pessoas: os 5 das ações */
export const numerosDoAlto = (d: Consolidado): NumeroComparado[] => (!temPessoas(d) ? numerosDasAcoes(d)
  : numeros(d, d.nivel === "geral" ? ["pessoas", "emComunhao", "congregados", "semComunhao", "cultos", "integracao"] : ["pessoas", "emComunhao", "congregados", "cultos", "casas", "integracao"]));

const EVANGELIZADOS = ["criancasEvangelizadas", "jovensEvangelizados", "pessoasEvangelizadas"];
export const COLUNAS_DAS_ACOES = ["Cultos", "Casas visitadas", "Evangelizados", "Integração", "Idas a eventos"] as const;
/** a tabela das ações: um por linha; null: esse departamento não conta isso */
export function tabelaDasAcoes(d: Consolidado): { id: number; nome: string; secretaria: boolean; valores: (number | null)[] }[] {
  const linha = (id: number, nome: string, s: Soma | null, secretaria = false, tem = { casas: true, evangelizados: true }) =>
    ({ id, nome, secretaria, valores: s ? [s.cultos, tem.casas ? s.casas : null, tem.evangelizados ? s.evangelizados : null, s.integracao, idas(s)] : [null, null, null, null, null] });
  if (d.departamentos.length === 1) return linhasDaVista(d).itens.map((x) => linha(x.id, x.nome, x.agora));
  return d.departamentos.map((x) => {
    const campos = d.contam.find((c) => c.departamento === x.id)?.campos ?? [];
    return linha(x.id, x.sigla, d.porDepartamento.find((l) => l.id === x.id)?.agora ?? null, x.tipo === "SECRETARIA", { casas: campos.some((c) => c.nome === "casasVisitadas"), evangelizados: campos.some((c) => EVANGELIZADOS.includes(c.nome)) });
  });
}

/** as ações uma a uma (as orações, as tardes de louvor, os evangelismos...), com quem fez; a maior queda primeiro */
export function acoesUmaAUma(d: Consolidado): { rotulo: string; quem: string; agora: number; antes: number | null }[] {
  const mapa = new Map<string, { rotulo: string; siglas: string[]; agora: number; antes: number | null }>();
  for (const dep of d.contam) for (const c of dep.campos) {
    if (c.grupo !== "ACOES" || c.tipo === "MOEDA") continue;
    const k = c.rotulo.toLowerCase(), x = mapa.get(k) ?? { rotulo: c.rotulo, siglas: [], agora: 0, antes: null };
    x.siglas.push(dep.sigla); x.agora += c.agora; if (c.antes !== null) x.antes = (x.antes ?? 0) + c.antes;
    mapa.set(k, x);
  }
  return [...mapa.values()].filter((x) => x.agora || x.antes).map(({ siglas, ...x }) => ({ rotulo: x.rotulo, quem: quais(siglas) || `${siglas.length} dos ${d.departamentos.length}`, agora: x.agora, antes: x.antes }))
    .sort((a, b) => (a.agora - (a.antes ?? a.agora)) - (b.agora - (b.antes ?? b.agora)) || b.agora - a.agora);
}

/** o que cada secretaria conta: o número dela, com o detalhe embaixo e a diferença sobre o mês de antes */
export function asSecretarias(d: Consolidado): { id: number; sigla: string; valor: string; nota: string; mudou: string }[] {
  return d.contam.flatMap(({ departamento, sigla, campos }) => {
    if (d.departamentos.find((x) => x.id === departamento)?.tipo !== "SECRETARIA") return [];
    const c = (nome: string) => campos.find((x) => x.nome === nome), v = (nome: string) => n(c(nome)?.agora ?? 0), presentes = d.porDepartamento.find((x) => x.id === departamento)?.agora.presentesEmMedia ?? 0;
    const linha = (l: readonly (CampoContado | undefined)[], texto: string, nota: string) => {
      const usados = l.filter((x) => x !== undefined), agora = usados.reduce((s, x) => s + x.agora, 0), antes = usados.some((x) => x.antes === null) ? null : usados.reduce((s, x) => s + (x.antes ?? 0), 0);
      return [{ id: departamento, sigla, valor: `${n(agora)} ${texto}`, nota, mudou: antes === null ? "" : mudou(agora, antes) }];
    };
    if (c("pessoasDiscipuladoI")) return linha([c("pessoasDiscipuladoI"), c("pessoasDiscipuladoII")], "no discipulado", `${v("pessoasDiscipuladoI")} no I · ${v("pessoasDiscipuladoII")} no II`);
    if (c("alunosMatriculados")) return linha([c("alunosMatriculados")], "matriculados", `${n(presentes)} presentes em média`);
    if (c("familiasCrentes")) return linha([c("familiasCrentes")], "famílias crentes", `${v("familiasComMembrosNaoCrentes")} com alguém não crente`);
    if (c("cestas")) return linha([c("cestas")], "cestas", c("saidaDeAlimentos") ? `${v("saidaDeAlimentos")} kg de alimentos entregues` : "");
    const primeiro = campos.find((x) => x.tipo !== "MOEDA");
    return primeiro ? linha([primeiro], primeiro.rotulo.charAt(0).toLowerCase() + primeiro.rotulo.slice(1), "") : [];
  });
}

// ---- o gráfico que cada um monta ----

export type Jeito = "barras" | "colunas" | "linha";
export interface Montagem { readonly medida: Medida; readonly por: Por; readonly jeito: Jeito; readonly comparar: boolean }
export interface PontoDoGrafico { readonly nome: string; readonly agora: number; readonly antes: number | null }
const COMUM: Montagem = { medida: "cultos", por: "departamento", jeito: "barras", comparar: true };
export const NOME_DO_POR: Readonly<Record<Por, string>> = { departamento: "Departamento", area: "Área", congregacao: "Congregação", mes: "Mês a mês" };

export function opcoesDoPor(d: Consolidado): Por[] {
  const areas = new Set(d.congregacoes.map((c) => c.areaId));
  return [...(d.departamentos.length > 1 ? ["departamento" as const] : []), ...(areas.size > 1 ? ["area" as const] : []), ...(d.congregacoes.length > 1 ? ["congregacao" as const] : []), "mes"];
}
/** o que este aparelho guardou; lixo vira o comum */
export function lerMontagem(texto: string | null): Montagem {
  try {
    const o = JSON.parse(texto ?? "null") as Partial<Montagem> | null;
    if (o && typeof o === "object") return { medida: o.medida && Object.keys(MEDIDAS).includes(o.medida) ? o.medida : COMUM.medida, por: o.por && Object.keys(NOME_DO_POR).includes(o.por) ? o.por : COMUM.por,
      jeito: o.jeito === "colunas" || o.jeito === "linha" ? o.jeito : "barras", comparar: o.comparar !== false };
  } catch { /* o comum */ }
  return COMUM;
}
/** a montagem que esta vista aceita: a linha é só do mês a mês */
export function acertar(m: Montagem, d: Consolidado): Montagem {
  const op = opcoesDoPor(d), por = op.includes(m.por) ? m.por : op[0] ?? "mes";
  return { ...m, por, jeito: m.jeito === "linha" && por !== "mes" ? "barras" : m.jeito };
}
/** os pontos do gráfico: do maior ao menor; no mês a mês, na ordem do tempo */
export function pontosDoGrafico(m: Montagem, d: Consolidado, meses: Pick<MesAMes, "meses"> | null): PontoDoGrafico[] {
  if (m.por === "mes") return (meses?.meses ?? []).map((x) => ({ nome: mesCurto(x.mes), agora: x[m.medida], antes: null }));
  const lados = m.por === "departamento" ? d.porDepartamento : m.por === "area" ? d.porArea : d.porCongregacao;
  return lados.map((x) => ({ nome: x.nome, agora: x.agora[m.medida], antes: m.comparar && x.antes ? x.antes[m.medida] : null })).filter((x) => x.agora || x.antes).sort((a, b) => b.agora - a.agora);
}
/** três marcas redondas da grade (0, a metade e o alto), cobrindo o maior valor */
export function marcas(maior: number): number[] {
  const metade = Math.max(1, maior / 2), base = 10 ** Math.floor(Math.log10(metade)), passo = ([1, 2, 4, 5, 10].find((k) => k * base >= metade) ?? 10) * base;
  return [0, passo, passo * 2];
}

// ---- o mês a mês ----

type MesSomado = MesAMes["meses"][number];
export interface LinhaDosMeses { readonly rotulo: string; readonly dinheiro: boolean; readonly valores: readonly number[] }
export function linhasDosMeses(meses: readonly MesSomado[], gente: string | null): LinhaDosMeses[] {
  const linha = (rotulo: string, m: Medida | "relatorios", dinheiro = false): LinhaDosMeses => ({ rotulo, dinheiro, valores: meses.map((x) => x[m]) });
  return [linha("Relatórios aceitos", "relatorios"), ...(gente ? [linha(gente, "pessoas")] : []), linha("Casas visitadas", "casas"), linha("Cultos realizados", "cultos"), linha("Integração", "integracao"), linha("Para a Geral", "geral", true), linha("No local", "local", true)];
}
/** "Abril: 44 de 45 aceitos (conta em abril quando for aceito)." */
export const notaDosMeses = (meses: readonly MesSomado[], de: number): string => meses.filter((x) => x.relatorios < de)
  .map((x) => `${maiuscula(mesLongo(x.mes))}: ${n(x.relatorios)} de ${n(de)} aceitos (${de - x.relatorios === 1 ? `conta em ${mesLongo(x.mes)} quando for aceito` : `contam em ${mesLongo(x.mes)} quando forem aceitos`}).`).join(" ");
/** a planilha: o dinheiro em reais, como número, para somar */
export const planilhaDosMeses = (meses: readonly MesSomado[], gente: string | null, titulo: string): (string | number)[][] => [[`Mês a mês · ${titulo}`], [], ["", ...meses.map((x) => `${mesCurto(x.mes)}/${x.mes.slice(0, 4)}`)],
  ...linhasDosMeses(meses, gente).map((l) => [l.dinheiro ? `${l.rotulo} (R$)` : l.rotulo, ...l.valores.map((v) => (l.dinheiro ? v / 100 : v))])];
