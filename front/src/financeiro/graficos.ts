// "Monte o seu gráfico" (parte 12, issue #128; rodada 20, "r20-relatorios", opção 3: a aba "Meus gráficos" da Visão geral): o pedido ao servidor, as
// contas e os textos como o desenho escreve. O servidor manda os valores de cada congregação do escopo, mês a mês, nos 13 meses até o mês escolhido
// (a regra pura em api/shared/finGraficos.js); aqui a tela soma pelo período (o mês, 6 meses, o ano), pelo agrupamento do alto (mês, trimestre, ano)
// e por quem (a Igreja toda, por área, por congregação), e calcula o desenho (as barras, as linhas, as faixas) e a tabela. Valores em centavos.
import { pedir } from "../comum/api";
import { porNumero } from "../comum/ordem";
import type { ChaveDoNumero, GraficoGuardado, JeitoDoGrafico, MontagemDoGrafico, NivelDoGrafico, PeriodoDoGrafico, PorDoGrafico, RespostaDosGraficos } from "./tipos";
import { emReais, NomeDoMes, nomeDoMes } from "./lancamentos";

const BASE = "/financeiro/graficos";

export const lerGraficos = (ate: string | null) => pedir<RespostaDosGraficos & { sucesso: true }>(ate && /^\d{4}-\d{2}$/.test(ate) ? `${BASE}?ate=${ate}` : BASE);
export const guardarGrafico = (nome: string, montagem: MontagemDoGrafico) =>
  pedir<{ sucesso: true; guardado: GraficoGuardado; guardados: readonly GraficoGuardado[]; mensagem: string }>(`${BASE}/guardar`, { metodo: "POST", corpo: { nome, montagem } });
export const apagarGrafico = (id: number) =>
  pedir<{ sucesso: true; guardados: readonly GraficoGuardado[]; mensagem: string }>(`${BASE}/apagar`, { metodo: "POST", corpo: { id } });

/** as abas da Visão geral (o desenho); só "Meus gráficos" (a opção 3, a aprovada) está construída */
export type AbaDaVisao = "caminho" | "tendencias" | "meus";
export const ABAS_DA_VISAO: readonly { readonly chave: AbaDaVisao; readonly rotulo: string }[] = [
  { chave: "caminho", rotulo: "Para onde vai o dinheiro" }, { chave: "tendencias", rotulo: "Tendências" }, { chave: "meus", rotulo: "Meus gráficos" }
];
export const JEITOS: readonly { readonly chave: JeitoDoGrafico; readonly rotulo: string }[] = [
  { chave: "barras", rotulo: "Barras" }, { chave: "linhas", rotulo: "Linhas" }, { chave: "faixas", rotulo: "Faixas" }
];
export const PERIODOS: readonly { readonly chave: PeriodoDoGrafico; readonly rotulo: string }[] = [
  { chave: "mes", rotulo: "Mês" }, { chave: "6meses", rotulo: "6 meses" }, { chave: "ano", rotulo: "Ano" }
];
/** o agrupamento do alto (o tamanho de cada barra): o mês, o trimestre ou o ano do calendário */
export type Agrupamento = "mes" | "trimestre" | "ano";
export const AGRUPAMENTOS: readonly { readonly chave: Agrupamento; readonly rotulo: string }[] = [
  { chave: "mes", rotulo: "Mês" }, { chave: "trimestre", rotulo: "Trimestre" }, { chave: "ano", rotulo: "Ano" }
];
const ROTULO_DO_AGRUPAMENTO: Record<Agrupamento, string> = { mes: "Mês", trimestre: "Trimestre", ano: "Ano" };

/** o "4. Por": a Geral vê a Igreja toda, por área ou por congregação; a área, ela toda (com o nome dela) ou por congregação; a congregação não tem */
export function opcoesDoPor(nivel: NivelDoGrafico, rotulo: string, por: readonly PorDoGrafico[]): readonly { readonly chave: PorDoGrafico; readonly rotulo: string }[] {
  if (nivel === "local") return [];
  const nome: Record<PorDoGrafico, string> = { total: nivel === "area" ? rotulo : "Igreja toda", area: "Área", congregacao: "Congregação" };
  return por.map((chave) => ({ chave, rotulo: nome[chave] }));
}

const ano = (mes: string): string => mes.slice(0, 4);
/** "Igreja toda · os últimos 13 meses, até outubro de 2026 · você escolhe os números" */
export const subtituloDaVisao = (rotulo: string, ate: string): string => `${rotulo} · os últimos 13 meses, até ${nomeDoMes(ate)} de ${ano(ate)} · você escolhe os números`;
/** o mês do botão: "Outubro de 2026"; no celular, "Outubro" */
export const mesDoBotao = (ate: string, celular: boolean): string => (celular ? NomeDoMes(ate) : `${NomeDoMes(ate)} de ${ano(ate)}`);

const somarMeses = (mes: string, n: number): string => {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 10);
};
/** os meses do botão: do de hoje para trás, 24 meses ("2026-12" → "Dezembro de 2026") */
export function mesesParaEscolher(hoje: string, quantos = 24): readonly { readonly valor: string; readonly rotulo: string }[] {
  return Array.from({ length: quantos }, (_, i) => {
    const m = somarMeses(hoje, -i);
    return { valor: m.slice(0, 7), rotulo: `${NomeDoMes(m)} de ${ano(m)}` };
  });
}

export const MAX_NUMEROS = 4;
/** a montagem de quando a tela abre: os marcados do desenho, barras, 6 meses, a Igreja toda (ou a área toda) */
export const montagemInicial = (r: RespostaDosGraficos): MontagemDoGrafico => ({ numeros: [...r.padrao], jeito: "barras", periodo: "6meses", por: "total" });
/** pode marcar mais este número? (na soma, até 4; por área ou congregação, marcar troca) */
export const podeMarcar = (m: MontagemDoGrafico, chave: ChaveDoNumero): boolean => m.por !== "total" || m.numeros.includes(chave) || m.numeros.length < MAX_NUMEROS;
/** marcar ou desmarcar um número (o último marcado não sai; por área ou congregação, um de cada vez) */
export function marcarNumero(m: MontagemDoGrafico, chave: ChaveDoNumero): MontagemDoGrafico {
  if (m.por !== "total") return { ...m, numeros: [chave] };
  if (m.numeros.includes(chave)) return m.numeros.length > 1 ? { ...m, numeros: m.numeros.filter((x) => x !== chave) } : m;
  return m.numeros.length < MAX_NUMEROS ? { ...m, numeros: [...m.numeros, chave] } : m;
}
/** trocar o "por": por área ou congregação fica só o primeiro número marcado */
export const trocarPor = (m: MontagemDoGrafico, por: PorDoGrafico): MontagemDoGrafico => ({ ...m, por, numeros: por === "total" ? m.numeros : m.numeros.slice(0, 1) });
export const mesmaMontagem = (a: MontagemDoGrafico, b: MontagemDoGrafico): boolean =>
  a.jeito === b.jeito && a.periodo === b.periodo && a.por === b.por && a.numeros.length === b.numeros.length && a.numeros.every((x, i) => x === b.numeros[i]);

// ===== os baldes: cada barra (ou cada ponto) do gráfico =====
export interface Balde { readonly chave: string; readonly curto: string; readonly longo: string; readonly meses: readonly string[] }
const CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_NO_PERIODO: Record<PeriodoDoGrafico, number> = { mes: 1, "6meses": 6, ano: 13 };
const listaDeMeses = (ms: readonly string[]): string => {
  const n = ms.map(nomeDoMes);
  return n.length === 1 ? `só ${n[0]}` : n.length === 2 ? `${n[0]} e ${n[1]}` : `${n[0]} a ${n[n.length - 1]}`;
};
/** os baldes do período: cada mês, cada trimestre ou cada ano do calendário (o pedaço de trimestre ou de ano diz os meses dele). O ano curto ("/26")
 *  vai no último, em janeiro e no primeiro quando o período atravessa o ano (o desenho: "out/25", "nov", "dez", "jan/26" ... "out/26") */
export function baldesDoGrafico(meses: readonly string[], periodo: PeriodoDoGrafico, agrupamento: Agrupamento): readonly Balde[] {
  const janela = meses.slice(-MESES_NO_PERIODO[periodo]);
  const grupos: { chave: string; meses: string[] }[] = [];
  for (const m of janela) {
    const tri = Math.floor((Number(m.slice(5, 7)) - 1) / 3) + 1;
    const chave = agrupamento === "mes" ? m : agrupamento === "trimestre" ? `${ano(m)}-T${tri}` : ano(m);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === chave) ultimo.meses.push(m); else grupos.push({ chave, meses: [m] });
  }
  const variosAnos = janela.length > 0 && ano(janela[0]!) !== ano(janela[janela.length - 1]!);
  return grupos.map((g, i) => {
    const m0 = g.meses[0]!, a = ano(m0), mesN = Number(m0.slice(5, 7));
    const comAno = i === grupos.length - 1 || (i === 0 && variosAnos);
    if (agrupamento === "mes") {
      return { chave: g.chave, curto: `${CURTOS[mesN - 1]}${comAno || mesN === 1 ? `/${a.slice(2)}` : ""}`, longo: `${nomeDoMes(m0)} de ${a}`, meses: g.meses };
    }
    if (agrupamento === "trimestre") {
      const tri = Math.floor((mesN - 1) / 3) + 1;
      return { chave: g.chave, curto: `${tri}º tri${comAno || tri === 1 ? `/${a.slice(2)}` : ""}`,
        longo: `${tri}º trimestre de ${a}${g.meses.length < 3 ? ` (${listaDeMeses(g.meses)})` : ""}`, meses: g.meses };
    }
    return { chave: g.chave, curto: a, longo: `${a}${g.meses.length < 12 ? ` (${listaDeMeses(g.meses)})` : ""}`, meses: g.meses };
  });
}

// ===== o gráfico montado =====
export interface Serie { readonly nome: string; readonly valores: readonly number[]; readonly ultimo: number }
export interface GraficoMontado {
  readonly titulo: string; readonly intervalo: string; readonly baldes: readonly Balde[]; readonly series: readonly Serie[]; readonly vazio: boolean;
}
export const VAZIO_DO_GRAFICO = "Nenhum valor nestes meses. O gráfico sai dos repasses aceitos pela Tesouraria Geral e, na Igreja toda, do rateio dos 60%.";
const MAX_GRUPOS = 4;

/** "maio a outubro de 2026 · em reais"; "outubro de 2025 a outubro de 2026"; "outubro de 2026" */
function intervaloDe(baldes: readonly Balde[]): string {
  const meses = baldes.flatMap((b) => b.meses);
  if (!meses.length) return "em reais";
  const a = meses[0]!, b = meses[meses.length - 1]!;
  const txt = a === b ? `${nomeDoMes(a)} de ${ano(a)}` : ano(a) === ano(b) ? `${nomeDoMes(a)} a ${nomeDoMes(b)} de ${ano(b)}` : `${nomeDoMes(a)} de ${ano(a)} a ${nomeDoMes(b)} de ${ano(b)}`;
  return `${txt} · em reais`;
}

/** monta as séries: na soma, uma por número (até 4); por área ou por congregação, um número, uma série por grupo (as 3 maiores e "As outras", com mais
 *  de 4). `congregacao`: a escolhida no seletor da área (null: todas) */
export function montarGrafico(r: RespostaDosGraficos, m: MontagemDoGrafico, agrupamento: Agrupamento, congregacao: number | null): GraficoMontado {
  const baldes = baldesDoGrafico(r.meses, m.periodo, agrupamento);
  const indice = new Map<string, number>();
  baldes.forEach((b, i) => b.meses.forEach((x) => indice.set(x, i)));
  const rotulo = new Map(r.numeros.map((n) => [n.chave, n.rotulo]));
  const numeros = m.numeros.filter((x) => rotulo.has(x)).slice(0, m.por === "total" ? MAX_NUMEROS : 1);
  const linhas = r.linhas.filter((l) => indice.has(l.mes) && (congregacao === null || l.congregacaoId === congregacao));
  const zeros = (): number[] => baldes.map(() => 0);
  let series: Serie[];
  let titulo: string;
  if (m.por === "total" || !numeros.length) {
    series = numeros.map((chave) => {
      const v = zeros();
      for (const l of linhas) v[indice.get(l.mes)!]! += l[chave] ?? 0;
      return { nome: rotulo.get(chave)!, valores: v, ultimo: v[v.length - 1] ?? 0 };
    });
    titulo = numeros.map((x) => rotulo.get(x)!).join(" × ");
  } else {
    const chave = numeros[0]!;
    const cong = new Map(r.congregacoes.map((c) => [c.id, c]));
    const grupoDe = (id: number): string => {
      const c = cong.get(id);
      return m.por === "area" ? (c?.area ?? "Sem área") : (c?.nome ?? "Outra congregação");
    };
    const porGrupo = new Map<string, number[]>();
    for (const l of linhas) {
      const g = grupoDe(l.congregacaoId);
      if (!porGrupo.has(g)) porGrupo.set(g, zeros());
      porGrupo.get(g)![indice.get(l.mes)!]! += l[chave] ?? 0;
    }
    const soma = (v: readonly number[]): number => v.reduce((a, x) => a + x, 0);
    const ordem = [...porGrupo.entries()].sort((a, b) => soma(b[1]) - soma(a[1]) || porNumero({ nome: a[0] }, { nome: b[0] }));
    const mostrados = ordem.length <= MAX_GRUPOS ? ordem : [...ordem.slice(0, MAX_GRUPOS - 1), ["As outras", ordem.slice(MAX_GRUPOS - 1).reduce((acc, [, v]) => acc.map((x, i) => x + (v[i] ?? 0)), zeros())] as [string, number[]]];
    series = mostrados.map(([nome, v]) => ({ nome, valores: v, ultimo: v[v.length - 1] ?? 0 }));
    titulo = `${rotulo.get(chave)} por ${m.por === "area" ? "área" : "congregação"}`;
  }
  const vazio = !series.length || series.every((s) => s.valores.every((x) => x === 0));
  return { titulo, intervalo: intervaloDe(baldes), baldes, series, vazio };
}

// ===== a escala e o desenho (as contas do desenho aprovado: r20Barras) =====
/** as 4 marcas do eixo: 25%, 50%, 75% e o maior valor; em mil a partir de R$ 10.000 ("279 mil"), senão em reais ("1.875") */
export function escalaDoGrafico(maior: number): { readonly topo: number; readonly marcas: readonly { readonly valor: number; readonly rotulo: string }[] } {
  if (!(maior > 0)) return { topo: 1, marcas: [] };
  const emMil = maior >= 1000000;
  const marcas = [0.25, 0.5, 0.75, 1].map((f) => {
    const valor = maior * f, r = valor / 100;
    return { valor, rotulo: emMil ? `${Math.round(r / 1000).toLocaleString("pt-BR")} mil` : Math.round(r).toLocaleString("pt-BR") };
  });
  return { topo: maior * 1.1, marcas };
}

export interface DesenhoDoGrafico {
  readonly largura: number; readonly altura: number; readonly base: number;
  readonly grade: readonly { readonly y: number; readonly rotulo: string }[];
  readonly eixoX: readonly { readonly x: number; readonly rotulo: string }[];
  readonly barras: readonly { readonly serie: number; readonly d: string; readonly rotulo: string }[];
  readonly linhas: readonly { readonly serie: number; readonly pontos: string }[];
  readonly faixas: readonly { readonly serie: number; readonly d: string }[];
  readonly pontos: readonly { readonly serie: number; readonly cx: number; readonly cy: number; readonly rotulo: string }[];
}
const f1 = (n: number): string => n.toFixed(1);
/** o desenho do gráfico no tamanho dado (o desenho: 580 × 300 no notebook, 320 × 190 no celular): a grade com as 4 marcas, os meses embaixo e as
 *  barras (com a ponta redonda), as linhas ou as faixas (a área embaixo de cada linha, por cima uma da outra, sem empilhar) */
export function desenhoDoGrafico(g: GraficoMontado, jeito: JeitoDoGrafico, { largura: W, altura: H, celular }: { largura: number; altura: number; celular: boolean }): DesenhoDoGrafico {
  const n = g.baldes.length, ns = Math.max(1, g.series.length);
  const maior = Math.max(0, ...g.series.flatMap((s) => s.valores));
  const esc = escalaDoGrafico(maior);
  const base = H - 24, gw = (W - 46) / Math.max(1, n);
  const y = (v: number): number => base - (v / esc.topo) * (base - 10);
  const grade = esc.marcas.map((m) => ({ y: Number(f1(y(m.valor))), rotulo: m.rotulo }));
  const cx = (j: number): number => 46 + j * gw + gw / 2;
  const salto = celular && n > 7 ? 2 : 1;
  const eixoX = g.baldes.map((b, j) => ({ x: Number(f1(cx(j))), rotulo: b.curto })).filter((_, j) => (n - 1 - j) % salto === 0);
  const nomeDe = (k: number, j: number): string => `${g.series[k]?.nome ?? ""}, ${g.baldes[j]?.longo ?? ""}: ${emReais(g.series[k]?.valores[j] ?? 0)}`;
  const barras: { serie: number; d: string; rotulo: string }[] = [];
  const linhas: { serie: number; pontos: string }[] = [];
  const faixas: { serie: number; d: string }[] = [];
  const pontos: { serie: number; cx: number; cy: number; rotulo: string }[] = [];
  if (jeito === "barras") {
    const bw = Math.max(2, Math.min(celular ? 9 : 18, (gw - 14) / ns - 2));
    g.baldes.forEach((_, j) => {
      const x0 = 46 + j * gw + (gw - ns * (bw + 2)) / 2;
      g.series.forEach((s, k) => {
        const v = s.valores[j] ?? 0;
        if (v <= 0) return;
        const topo = y(v), h = base - topo, r = Math.min(4, h, bw / 2), x = x0 + k * (bw + 2);
        barras.push({ serie: k, rotulo: nomeDe(k, j),
          d: `M${f1(x)} ${base}V${f1(topo + r)}q0 -${f1(r)} ${f1(r)} -${f1(r)}h${f1(bw - 2 * r)}q${f1(r)} 0 ${f1(r)} ${f1(r)}V${base}Z` });
      });
    });
  } else {
    g.series.forEach((s, k) => {
      const ps = s.valores.map((v, j) => [cx(j), y(v)] as const);
      linhas.push({ serie: k, pontos: ps.map(([a, b]) => `${f1(a)},${f1(b)}`).join(" ") });
      if (jeito === "faixas" && ps.length) {
        faixas.push({ serie: k, d: `M${f1(ps[0]![0])} ${base}${ps.map(([a, b]) => `L${f1(a)} ${f1(b)}`).join("")}L${f1(ps[ps.length - 1]![0])} ${base}Z` });
      }
      if (n <= 13) ps.forEach(([a, b], j) => pontos.push({ serie: k, cx: Number(f1(a)), cy: Number(f1(b)), rotulo: nomeDe(k, j) }));
    });
  }
  return { largura: W, altura: H, base, grade, eixoX, barras, linhas, faixas, pontos };
}

/** a tabela do gráfico ("Ver como tabela"): o mês (ou o trimestre, o ano) e um valor por série */
export function tabelaDoGrafico(g: GraficoMontado, agrupamento: Agrupamento): { readonly cabecalho: readonly string[]; readonly linhas: readonly (readonly string[])[] } {
  return {
    cabecalho: [ROTULO_DO_AGRUPAMENTO[agrupamento], ...g.series.map((s) => s.nome)],
    linhas: g.baldes.map((b, j) => [b.longo, ...g.series.map((s) => emReais(s.valores[j] ?? 0))])
  };
}

/** o nome que o "Guardar" sugere: o título, até 40 letras (o servidor aceita até 40) */
export const nomeSugerido = (titulo: string): string => (titulo.length <= 40 ? titulo : `${titulo.slice(0, 39).trimEnd()}…`);

/** as 4 cores do desenho (r20Ser), no claro e no escuro: cada série tem sempre a mesma cor e o nome escrito ao lado */
export const CORES = { claro: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100"], escuro: ["#3987e5", "#d95926", "#199e70", "#c98500"] } as const;
