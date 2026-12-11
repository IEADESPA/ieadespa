// O rateio dos 60% da Geral (parte 8, issue #125; rodada 21, "r21-rateio", opção 1, versão única): os pedidos ao servidor e os textos como o
// desenho escreve. A página 1 escolhe o que vai ratear (o período e os repasses conferidos ainda não rateados, cada um com os 60% dele: ele,
// 10/12/2026, "O rateio é por repasse, não do mês"); a página 2 é o rateio feito, com o estorno; a congregação e a área veem para onde foram os
// 60% delas. O servidor confere tudo de novo (a regra pura em api/shared/finRateio.js).
import { pedir, qs } from "../comum/api";
import type { DivisaoRateio, PaginaUmRateio, PercentuaisRateio, RateioDaCongregacao, RateioFeito } from "./tipos";
import { diaComSemana, emReais, NomeDoMes, nomeDoMes } from "./lancamentos";
import { dm } from "./saldos";

const BASE = "/financeiro/rateio";
export const lerPaginaUm = (de: string, ate: string) => pedir<PaginaUmRateio & { sucesso: true }>(`${BASE}${qs({ de, ate })}`);
export const lerRateio = (id: number) => pedir<RateioFeito & { sucesso: true }>(`${BASE}/ver${qs({ id })}`);
export const lerRateioDaCongregacao = (mes: string | null, congregacao: number | null) =>
  pedir<RateioDaCongregacao & { sucesso: true }>(`${BASE}${qs({ mes: mes ?? undefined, congregacao: congregacao ?? undefined })}`);
export const ratearRepasses = (repasses: readonly number[]) =>
  pedir<{ sucesso: true; id: number; numero: string; mensagem: string }>(`${BASE}/ratear`, { metodo: "POST", corpo: { repasses } });
export const estornarLinhas = (rateio: number, linhas: readonly number[], motivo: string) =>
  pedir<{ sucesso: true; mensagem: string }>(`${BASE}/estornar`, { metodo: "POST", corpo: { rateio, linhas, motivo } });

const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const somarDias = (dia: string, n: number): string => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const plural = (n: number, um: string, varios: string): string => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

export type ChavePeriodo = "hoje" | "semana" | "mes" | "outro";
export interface PeriodoDoRateio { readonly chave: ChavePeriodo; readonly rotulo: string; readonly de: string | null; readonly ate: string | null }
/** as escolhas do período (o desenho: "Hoje, 20/11", "Esta semana", "Novembro até hoje", "Outro período"; no celular, curtas). A semana começa
 *  no domingo. "Outro" abre os dois dias. */
export function periodosDoRateio(hoje: string, celular: boolean): readonly PeriodoDoRateio[] {
  const semana = new Date(Date.parse(`${hoje}T12:00:00Z`)).getUTCDay();
  return [
    { chave: "hoje", rotulo: celular ? "Hoje" : `Hoje, ${dm(hoje)}`, de: hoje, ate: hoje },
    { chave: "semana", rotulo: celular ? "Semana" : "Esta semana", de: somarDias(hoje, -semana), ate: hoje },
    { chave: "mes", rotulo: celular ? "Mês" : `${NomeDoMes(`${hoje.slice(0, 7)}-01`)} até hoje`, de: `${hoje.slice(0, 7)}-01`, ate: hoje },
    { chave: "outro", rotulo: celular ? "Outro" : "Outro período", de: null, ate: null }
  ];
}
export const subDaPaginaUm = (hoje: string, hora: string): string => `${diaComSemana(hoje)}, às ${hora} · escolha o que vai ratear`;
/** "2026-11-20T09:10" → "sex 20/11, 09h10" */
export function quandoConferido(iso: string): string {
  const dia = iso.slice(0, 10);
  const semana = SEMANA_CURTA[new Date(Date.parse(`${dia}T12:00:00Z`)).getUTCDay()] ?? "";
  return `${semana} ${dm(dia)}, ${iso.slice(11, 13)}h${iso.slice(14, 16)}`;
}
/** no celular, embaixo do nome: "16 a 19/11 · às 09h10" */
export const subDoCandidatoCelular = (x: { readonly periodo: string; readonly conferidoEm: string }): string =>
  `${x.periodo} · às ${x.conferidoEm.slice(11, 13)}h${x.conferidoEm.slice(14, 16)}`;
export const marcadosTexto = (n: number, de: number): string => `${n} de ${de} ${n === 1 ? "marcado" : "marcados"}`;
export const marcadosCelular = (n: number): string => `${plural(n, "marcado", "marcados")} · os 60%`;
export const botaoRatear = (n: number): string => (n === 0 ? "Marque o que vai ratear" : n === 1 ? "Ratear o repasse" : `Ratear os ${n} repasses`);
export const vaiDividir = (total: number): string => `Vai dividir ${emReais(total)}`;
export const textoDosParametros = (p: PercentuaisRateio): string =>
  `Presidente ${p.presidente}% · Tesouro Geral ${p.tesouro}% · Convenção ${p.convencao}%. O dízimo do pastor sai dos ${p.presidente}% do Presidente e vai para a Convenção.`;

/** os percentuais de sempre (a congregação e a área, que não leem os Parâmetros; os valores vêm prontos do servidor) */
export const PERCENTUAIS_PADRAO: PercentuaisRateio = { presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 };

export type ChaveDoBloco = "presidente" | "tesouro" | "convencao";
export interface BlocoDaDivisao { readonly chave: ChaveDoBloco; readonly rotulo: string; readonly valor: number; readonly sub: string }
/** os 3 blocos da divisão (o r21Divide): o Presidente (os 30% menos o dízimo do pastor), o Tesouro Geral e a Convenção (o fundo + o dízimo) */
export function blocosDaDivisao(t: DivisaoRateio, p: PercentuaisRateio, celular: boolean): readonly BlocoDaDivisao[] {
  if (celular) return [
    { chave: "presidente", rotulo: "Presidente", valor: t.presidente, sub: `${p.presidente}%, menos o dízimo do pastor` },
    { chave: "tesouro", rotulo: "Tesouro Geral", valor: t.tesouro, sub: `${p.tesouro}%` },
    { chave: "convencao", rotulo: "Convenção", valor: t.convencao, sub: `${p.convencao}% + dízimo do pastor` }
  ];
  return [
    { chave: "presidente", rotulo: `Presidente · ${p.presidente}%`, valor: t.presidente, sub: `${emReais(t.presidente + t.dizimoPastor)} − dízimo do pastor ${emReais(t.dizimoPastor)}` },
    { chave: "tesouro", rotulo: `Tesouro Geral · ${p.tesouro}%`, valor: t.tesouro, sub: "Sede administrativa" },
    { chave: "convencao", rotulo: `Convenção · ${p.convencao}%`, valor: t.convencao, sub: `${emReais(t.fundo)} + dízimo do pastor ${emReais(t.dizimoPastor)}` }
  ];
}

/** o subtítulo da página 2: o número, o quando e quantos repasses (os estornados à parte) */
export function subDaPaginaDois(r: Pick<RateioFeito, "ativas"> & { readonly rateio: Pick<RateioFeito["rateio"], "numero" | "feitoEm">; readonly linhas: readonly { readonly estornado: boolean }[] },
  celular: boolean): string {
  const quando = celular ? `${dm(r.rateio.feitoEm.slice(0, 10))}, ${r.rateio.feitoEm.slice(11, 13)}h${r.rateio.feitoEm.slice(14, 16)}`
    : `${diaComSemana(r.rateio.feitoEm.slice(0, 10))}, às ${r.rateio.feitoEm.slice(11, 13)}h${r.rateio.feitoEm.slice(14, 16)}`;
  const estornados = r.linhas.filter((x) => x.estornado).length;
  const quantos = celular ? plural(r.ativas, "repasse", "repasses") : r.ativas === 1 ? "o repasse" : `os ${r.ativas} repasses`;
  return `nº ${r.rateio.numero} · ${quando} · ${quantos}${estornados ? ` · ${plural(estornados, "estornado", "estornados")}` : ""}`;
}
export const quantosRepasses = (n: number): string => plural(n, "repasse", "repasses");
export const botaoEstornar = (n: number): string => (n === 0 ? "Marque o que vai estornar" : n === 1 ? "Estornar 1 linha com o motivo" : `Estornar as ${n} linhas com o motivo`);
export const voltaDoEstorno = (n: number): string => (n === 1 ? "O repasse sai deste rateio e volta para a lista do que ratear."
  : `Os ${n} repasses saem deste rateio e voltam para a lista do que ratear.`);

export type NivelDoRateio = "geral" | "local" | "area";
/** "Os 60% da Geral", "Os 60% de Vila Nova em novembro", "Os 60% da Área 2 hoje" (a área vê o rateio de hoje, como o desenho: ele, 11/12/2026) */
export function tituloDaDivisao(x: { readonly nivel: NivelDoRateio; readonly nome?: string | null; readonly mes?: string }): string {
  if (x.nivel === "geral") return "Os 60% da Geral";
  if (x.nivel === "local") return `Os 60% de ${x.nome ?? "da congregação"}${x.mes ? ` em ${nomeDoMes(x.mes)}` : ""}`;
  if (!x.nome) return "Os 60% das congregações hoje";
  return `Os 60% ${/^área/i.test(x.nome) ? "da" : "de"} ${x.nome} hoje`;
}
/** a lista vazia: a congregação no mês; a área, hoje */
export const vazioDaCongregacao = (nivel: "local" | "area", mes: string): string =>
  nivel === "local" ? `Nenhum rateio dos 60% em ${nomeDoMes(mes)}.` : "Nenhum rateio dos 60% hoje.";
export const subDoTituloDaCongregacao = (x: { readonly nivel: "local" | "area"; readonly nome: string | null }): string =>
  x.nivel === "local" ? `${x.nome ?? "A sua congregação"} · para onde foram os seus 60%` : `${x.nome ?? "A área"} · para onde foram os 60% das congregações`;
export const avisoDoRateio = (x: { readonly nivel: "local" | "area"; readonly nome: string | null }): { readonly forte: string; readonly resto: string } => ({
  forte: "O rateio é da Tesouraria Geral",
  resto: x.nivel === "local" ? ` e divide só os 60% que chegaram à Geral. Aqui você vê para onde foram os 60% de ${x.nome ?? "a sua congregação"}.`
    : " e divide só os 60% que chegam à Geral. A área vê os 60% das suas congregações e para onde foram."
});
/** a caixa "40% da congregação: separado no repasse." em cada lugar do desenho */
export const QUARENTA = {
  pagina1: "Só os 60% da Geral entram aqui.",
  pagina2: "Por isso não aparece aqui.",
  celular: "Não entra no rateio.",
  local: (nome: string): string => `Os 40% de ${nome} aparecem em Repasses, não aqui.`,
  localCelular: "Veja em Repasses.",
  area: "Os 40% de cada congregação ficam no repasse dela.",
  areaCelular: "Fica no repasse."
} as const;
export const colunasDaCongregacao = (nivel: "local" | "area"): readonly string[] =>
  nivel === "local" ? ["Repasse", "Conferido", "Rateio", "Os 60% da Geral"] : ["Congregação", "Período", "Rateio", "Os 60% da Geral"];
type LinhaDaCongregacao = { readonly congregacao: string; readonly periodo: string; readonly conferido: string | null; readonly rateio: string; readonly rateioDia: string };
const rateioTxt = (x: LinhaDaCongregacao): string => `${x.rateio} · ${dm(x.rateioDia)}`;
export const celulasDaCongregacao = (x: LinhaDaCongregacao, nivel: "local" | "area"): readonly string[] =>
  nivel === "local" ? [x.periodo, `conferido ${dm(x.conferido)}`, rateioTxt(x)] : [x.congregacao, x.periodo, rateioTxt(x)];
export const linhaCelularDaCongregacao = (x: LinhaDaCongregacao, nivel: "local" | "area"): { readonly titulo: string; readonly sub: string } =>
  nivel === "local" ? { titulo: x.periodo, sub: `rateio ${rateioTxt(x)}` } : { titulo: x.congregacao, sub: `${x.periodo} · rateio ${rateioTxt(x)}` };
/** as setas do mês: o mês com rateio antes e o depois do de agora (os meses vêm do mais novo para o mais velho) */
export function mesesVizinhos(meses: readonly string[], mes: string): { readonly antes: string | null; readonly depois: string | null } {
  const antes = meses.find((m) => m < mes) ?? null;
  const depois = [...meses].reverse().find((m) => m > mes) ?? null;
  return { antes, depois };
}
