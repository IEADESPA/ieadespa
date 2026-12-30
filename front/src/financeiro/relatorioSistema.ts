// O relatório do mês fechado, a aba "Relatório do sistema" do Relatório do mês (parte 11b, issue #135; rodada 37, "r37-relatorio", versão única):
// a congregação vê o relatório dela (o dinheiro do mês, os repasses e como fechou); a área e a Geral, a lista das congregações (e o relatório de
// cada uma, numa linha); o Conselho Fiscal, o relatório de cada congregação, com o caminho para pedir a reabertura do último mês fechado. O pedido
// ao servidor e os textos como o desenho escreve (testados em api/shared/__tests__/finRelatorioSistemaTela.test.js); o servidor monta os números
// (api/shared/finRelatorioMesDb.js).
import { pedir, qs } from "../comum/api";
import { porNumero } from "../comum/ordem";
import type { ItemDoRelatorio, ListaDoRelatorio, NivelDoRelatorio, RelatorioDoSistema, RepasseDoRelatorio } from "./tipos";
import { emReais, nomeDoMes, NomeDoMes } from "./lancamentos";

export type TomDoSistema = "" | "verde" | "ouro" | "verm" | "azul";
export type Ordem = "todas" | "area";

// ---- o pedido ao servidor ----
/** sem congregação: a lista (a área, a Geral e o Conselho Fiscal) ou o relatório da congregação (a congregação); com ela, o relatório dela */
export const lerRelatorioDoSistema = (o: { mes?: string | null; congregacao?: number | null; conselho: boolean }) =>
  pedir<(RelatorioDoSistema | ListaDoRelatorio) & { sucesso: true }>(`/financeiro/relatorio-mes${qs({ mes: o.mes ?? undefined,
    congregacao: o.congregacao ?? undefined, nivel: o.conselho ? "conselho" : undefined })}`);
export const ehLista = (r: RelatorioDoSistema | ListaDoRelatorio): r is ListaDoRelatorio => "itens" in r;

// ---- os dias e os números ----
/** "2027-02-01" → "01/02" */
const dm = (iso: string | null | undefined): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
/** "2027-02-17" → "17/02/2027" */
const dma = (iso: string | null | undefined): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
/** 70051 → "70.051" */
const milhar = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const mesDoAno = (mes: string): string => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;
const proximo = (mes: string): string => {
  const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};
const e = (nomes: readonly string[]): string => (nomes.length <= 1 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`);
const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;
const fechado = (c: { readonly estado: string }): boolean => c.estado === "fechado";

// ---- o relatório de uma congregação ----
export const tituloDoRelatorio = (r: Pick<RelatorioDoSistema, "mes" | "congregacao">): string => `Relatório de ${mesDoAno(r.mes)} · ${r.congregacao.nome}`;
/** o Conselho Fiscal não tem o dia de hoje na linha (o desenho) */
export function subDoRelatorio(r: Pick<RelatorioDoSistema, "mes" | "hoje" | "conselho">, doConselho: boolean): string {
  const s = fechado(r.conselho) ? `Fechado em ${dma(r.conselho.fechadoEm)} pelo Conselho Fiscal, por maioria`
    : `${NomeDoMes(r.mes)} ainda aberto: o Conselho Fiscal fecha o mês no voto final`;
  return doConselho ? s : `${s} · ${dma(r.hoje)}`;
}
export interface PassoDoRelatorio { readonly titulo: string; readonly sub: string; readonly estado: "ok" | "agora" | "depois" }
export function passosDoRelatorio(r: Pick<RelatorioDoSistema, "mes" | "repasses" | "fechou" | "conselho">): PassoDoRelatorio[] {
  const n = r.repasses.length;
  const notas = r.conselho.notas ?? 0, travadas = r.conselho.travadas ?? 0;
  const todas = travadas === notas;
  const p3: PassoDoRelatorio["estado"] = r.fechou ? "ok" : n ? "agora" : "depois";
  const p4: PassoDoRelatorio["estado"] = todas && r.fechou ? "ok" : r.fechou ? "agora" : "depois";
  return [
    { titulo: "Aberto", sub: `01/${r.mes.slice(5, 7)}`, estado: "ok" },
    { titulo: "Repasses", sub: n ? `${n} ${n === 1 ? "mandado e aceito" : "mandados e aceitos"}` : "nenhum aceito ainda", estado: n ? "ok" : "agora" },
    { titulo: "O relatório fechou", sub: r.fechou ? `${dm(r.fechou.dia)}, o ${r.fechou.numero}º repasse` : "no último repasse", estado: p3 },
    { titulo: "Notas travadas", sub: todas ? "2 de 3 em cada" : `${travadas} de ${notas} travadas`, estado: p4 },
    { titulo: "O mês fechado", sub: fechado(r.conselho) ? `Conselho, ${dm(r.conselho.fechadoEm)}` : "no voto final", estado: fechado(r.conselho) ? "ok" : p4 === "ok" ? "agora" : "depois" }
  ];
}
export const tituloDoDinheiro = (r: Pick<RelatorioDoSistema, "mes">, celular: boolean): string => `O dinheiro de ${celular ? nomeDoMes(r.mes) : mesDoAno(r.mes)}`;
export function etiquetaDoDinheiro(r: Pick<RelatorioDoSistema, "fechou" | "conselho">): { texto: string; tom: TomDoSistema; cadeado: boolean } {
  if (fechado(r.conselho)) return { texto: "fechado", tom: "verde", cadeado: true };
  return r.fechou ? { texto: "o Conselho ainda não fechou", tom: "ouro", cadeado: false } : { texto: "em andamento", tom: "azul", cadeado: false };
}
export interface LinhaDoDinheiro { readonly rotulo: string; readonly sub: string; readonly valor: string; readonly tipo: "" | "soma" | "geral" | "resto" }
/** as linhas do dinheiro do mês (o desenho); no celular, sem as linhas de baixo. O resto da congregação: 40% do líquido (as despesas congregacionais saíram
 *  antes de dividir, #217) */
export function linhasDoDinheiro(r: Pick<RelatorioDoSistema, "mes" | "congregacao" | "dinheiro" | "fechou">, celular: boolean): LinhaDoDinheiro[] {
  const d = r.dinheiro;
  if (!d) return [];
  const nome = r.congregacao.nome;
  const sub = (s: string): string => (celular ? "" : s);
  // #159: o relatório refeito no novo fechamento de um mês reaberto (pelas folhas; o recibo de cada repasse não muda)
  const refeito = !!d.refeitoEm;
  return [
    { rotulo: "Dízimos", sub: sub(`${plural(d.nDizimos, "folha lançada", "folhas lançadas")} no mês`), valor: emReais(d.dizimos), tipo: "" },
    { rotulo: "Oferta de culto", sub: sub(plural(d.nCulto, "lançamento", "lançamentos")), valor: emReais(d.ofertaCulto), tipo: "" },
    { rotulo: "Oferta voluntária", sub: sub(`junto do dízimo, ${plural(d.nVoluntaria, "folha", "folhas")}`), valor: emReais(d.ofertaVoluntaria), tipo: "" },
    { rotulo: `Arrecadado em ${nomeDoMes(r.mes)}`, sub: sub(refeito ? "refeito pelas folhas na reabertura" : d.nRepasses === 1 ? "no repasse" : `nos ${d.nRepasses} repasses`),
      valor: emReais(d.arrecadado), tipo: "soma" },
    { rotulo: "Despesas congregacionais", sub: sub(d.provisorio ? "ainda fora do sistema: o fechamento é provisório" : "saem antes de dividir"),
      valor: d.despesas ? `– ${emReais(d.despesas)}` : emReais(0), tipo: "" },
    { rotulo: "Líquido", sub: "", valor: emReais(d.liquido), tipo: "soma" },
    { rotulo: "A parte da Geral (60% do líquido)",
      sub: sub(refeito ? `saiu do saldo de ${nome} na Geral nos repasses; a diferença, no acerto da reabertura` : `saiu do saldo de ${nome} na Geral a cada repasse conferido`),
      valor: emReais(d.parteGeral), tipo: "geral" },
    { rotulo: `O resto, de ${nome}`, sub: sub("40% do líquido"), valor: emReais(d.liquido - d.parteGeral), tipo: "resto" }
  ];
}
/** #159: a marca do relatório refeito no novo fechamento de um mês reaberto ("Refeito em 12/03/2027, depois da reabertura"); sem ela, null */
export const marcaDoRefeito = (r: Pick<RelatorioDoSistema, "dinheiro">): string | null =>
  (r.dinheiro && r.dinheiro.refeitoEm ? `Refeito em ${dma(r.dinheiro.refeitoEm)}, depois da reabertura` : null);
/** o relatório que ainda não fechou (sem o dinheiro), ou o que vai junto com o do mês seguinte */
export function semDinheiroTexto(r: Pick<RelatorioDoSistema, "mes" | "congregacao" | "vaiCom">): string {
  const mes = nomeDoMes(r.mes), nome = r.congregacao.nome;
  if (r.vaiCom) return `${nome} não fechou o relatório de ${mes}: ele vai junto com o de ${nomeDoMes(r.vaiCom)}, “referente aos meses de ${mes} e ${nomeDoMes(r.vaiCom)}”.`;
  return `O relatório de ${mes} de ${nome} ainda não fechou: os números aparecem quando a Geral aceitar o último repasse do mês.`;
}
export function linhaDoRepasse(x: RepasseDoRelatorio): { titulo: string; sub: string; valor: string } {
  return { titulo: `${x.numero}º repasse · ${x.de ? x.de.slice(8, 10) : "?"} a ${dm(x.ate)}`, sub: `aceito em ${dm(x.aceitoEm)}${x.recibo ? ` · recibo ${x.recibo}` : ""}`,
    valor: emReais(x.valor) };
}
/** como fechou: as folhas, o relatório, o Conselho Fiscal e a prestação de contas ([rótulo, texto]) */
export function comoFechou(r: Pick<RelatorioDoSistema, "mes" | "congregacao" | "folhas" | "fechou" | "conselho" | "vaiCom">): [string, string][] {
  const f = r.folhas, c = r.conselho;
  const seguinte = nomeDoMes(proximo(r.mes));
  const folhas = !f ? "nenhuma folha lançada no mês"
    : `da ${milhar(f.primeira)} a ${milhar(f.ultima)}${f.posterior ? ` · ${f.posterior === 1 ? "1 marcada “mês posterior” soma" : `${f.posterior} marcadas “mês posterior” somam`} em ${seguinte}` : ""}`;
  const relatorio = r.fechou ? `${dm(r.fechou.dia)}, quando a Geral aceitou o ${r.fechou.numero}º repasse${r.fechou.recibo ? ` (recibo ${r.fechou.recibo})` : ""}`
    : r.vaiCom ? `não fechou: vai junto com o de ${nomeDoMes(r.vaiCom)}` : "ainda não: fecha quando a Geral aceitar o último repasse do mês";
  const notas = c.notas ?? 0, travadas = c.travadas ?? 0;
  const quantas = notas && travadas === notas ? (notas === 1 ? "travada" : "todas travadas") : travadas ? `${travadas} travadas` : "nenhuma travada ainda";
  const mesFechado = fechado(c) ? ` · o mês fechado em ${dm(c.fechadoEm)}${c.votos?.length ? `, com os votos de ${e(c.votos)}` : ""}` : " · o mês ainda aberto";
  return [["As folhas", folhas], ["O relatório fechou", relatorio],
    ["O Conselho Fiscal", `${plural(notas, "nota", "notas")} de ${r.congregacao.nome}, ${quantas}${mesFechado}`],
    ["A prestação de contas", c.prestacaoEm ? dma(c.prestacaoEm) : "ainda sem data"]];
}
export function rodapeDoRelatorio(r: Pick<RelatorioDoSistema, "mes" | "conselho">, celular: boolean): string {
  const mes = nomeDoMes(r.mes);
  if (!fechado(r.conselho)) return `${NomeDoMes(r.mes)} ainda aberto: o relatório pode mudar até o Conselho Fiscal fechar o mês.`;
  return celular ? `Fechado: nada mais muda em ${mes}.`
    : `Fechado, nada mais muda em ${mes}: o que chegar depois cai em ${nomeDoMes(proximo(r.mes))}. Reabrir, só a maioria do Conselho Fiscal com a autorização do Ministério.`;
}
export function cabecaCelular(r: Pick<RelatorioDoSistema, "mes" | "congregacao" | "conselho">): { titulo: string; etiqueta: string; tom: TomDoSistema } {
  return { titulo: `${r.congregacao.nome} · ${mesDoAno(r.mes)}`, etiqueta: fechado(r.conselho) ? `fechado em ${dm(r.conselho.fechadoEm)}` : "aberto",
    tom: fechado(r.conselho) ? "verde" : "ouro" };
}
/** o cartão "Reabrir?" do Conselho Fiscal: só no último mês fechado (o único que reabre), para pedir ou ver o pedido */
export function reabrirDoRelatorio(r: Pick<RelatorioDoSistema, "mes" | "nivel" | "reabrir" | "conselho">): { titulo: string; texto: string; botao: string; celular: string } | null {
  if (r.nivel !== "conselho" || !fechado(r.conselho) || !r.reabrir || (!r.reabrir.podePedir && !r.reabrir.pedido)) return null;
  const mes = nomeDoMes(r.mes);
  return { titulo: `Reabrir ${mes}?`,
    texto: `Só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data da reunião. Enquanto faltar uma das duas, ${mes} continua fechado.`,
    botao: r.reabrir.pedido ? `Ver o pedido de reabertura de ${mes}` : `Pedir a reabertura de ${mes}`,
    celular: "Reabrir: a maioria do Conselho e a autorização do Ministério." };
}

// ---- a lista das congregações (a área e a Geral) ----
export const tituloDaLista = (l: Pick<ListaDoRelatorio, "mes" | "numeros">, area: string | null): string =>
  `Relatórios de ${mesDoAno(l.mes)} · ${area ?? `as ${l.numeros.total} congregações`}`;
export function subDaLista(l: Pick<ListaDoRelatorio, "mes" | "hoje" | "nivel" | "conselho">): string {
  const f = fechado(l.conselho);
  if (l.nivel === "area") return `a área acompanha · ${f ? `o mês fechado em ${dma(l.conselho.fechadoEm)} pelo Conselho Fiscal, por maioria` : `${nomeDoMes(l.mes)} ainda aberto no Conselho Fiscal`} · ${dma(l.hoje)}`;
  return `${f ? `Fechado em ${dma(l.conselho.fechadoEm)} pelo Conselho Fiscal, por maioria` : `${NomeDoMes(l.mes)} ainda aberto no Conselho Fiscal`} · ${dma(l.hoje)}`;
}
export interface NumeroDaLista { readonly rotulo: string; readonly valor: string; readonly sub: string; readonly tom: TomDoSistema }
export function numerosDaLista(l: Pick<ListaDoRelatorio, "mes" | "nivel" | "numeros" | "conselho">, area: string | null, celular: boolean): NumeroDaLista[] {
  const mes = nomeDoMes(l.mes), seguinte = nomeDoMes(proximo(l.mes));
  const n = l.numeros, f = fechado(l.conselho);
  const fechados = `${n.fechados} de ${n.total}`;
  const atraso = String(n.vaiCom.length), tomAtraso: TomDoSistema = n.vaiCom.length ? "verm" : "";
  const quem = n.vaiCom.length ? e(n.vaiCom.map((x) => (l.nivel === "area" || !x.area ? x.nome : `${x.nome}, ${x.area}`))) : "nenhuma";
  const fechouEm = f ? dm(l.conselho.fechadoEm) : "ainda não";
  if (celular) {
    return l.nivel === "area" ? [{ rotulo: "fechados", valor: fechados, sub: "", tom: "" }, { rotulo: `vai com ${seguinte}`, valor: atraso, sub: "", tom: tomAtraso }]
      : [{ rotulo: "fechados", valor: fechados, sub: "", tom: "" }, { rotulo: "o mês fechado", valor: fechouEm, sub: "", tom: "" }];
  }
  const relatorios = { rotulo: `Relatórios de ${mes} fechados`, valor: fechados, tom: "" as TomDoSistema };
  const vai = { rotulo: `Vai com ${seguinte}`, valor: atraso, sub: quem, tom: tomAtraso };
  if (l.nivel === "area") {
    return [{ ...relatorios, sub: `na ${area ?? "área"}` }, { rotulo: `O Conselho fechou ${mes}`, valor: fechouEm, sub: f ? "por maioria" : "no voto final", tom: "" }, vai];
  }
  return [{ ...relatorios, sub: n.ultimoAceito ? `o último aceito em ${dm(n.ultimoAceito)}` : "nenhum aceito ainda" },
    { rotulo: "O mês fechado", valor: fechouEm, sub: f ? "pelo Conselho Fiscal" : "no voto final do Conselho Fiscal", tom: "" },
    { rotulo: "A prestação de contas", valor: l.conselho.prestacaoEm ? dm(l.conselho.prestacaoEm) : "sem data", sub: `de ${mes}`, tom: "" }, vai];
}
export function etiquetaDaLinha(x: Pick<ItemDoRelatorio, "fechouEm" | "vaiCom" | "refeitoEm">, celular: boolean): { texto: string; tom: TomDoSistema } {
  // #159: o relatório refeito no novo fechamento de um mês reaberto
  const refeito = x.refeitoEm ? (celular ? " · refeito" : ` · refeito em ${dm(x.refeitoEm)}`) : "";
  if (x.fechouEm) return { texto: `${celular ? dm(x.fechouEm) : `fechou em ${dm(x.fechouEm)}`}${refeito}`, tom: "verde" };
  // #328: sem o mês seguinte, o mês ainda está em curso
  if (!x.vaiCom) return { texto: celular ? "em curso" : "ainda não fechou", tom: "azul" };
  const m = nomeDoMes(x.vaiCom);
  return { texto: celular ? m : `vai com ${m}`, tom: "verm" };
}
export const subDaLinhaCelular = (x: Pick<ItemDoRelatorio, "fechouEm" | "vaiCom" | "parteGeral">, mes: string): string =>
  (x.fechouEm ? `parte da Geral ${emReais(x.parteGeral)}` : `${x.vaiCom ? "" : "ainda "}não fechou ${nomeDoMes(mes)}`);
/** na Geral (e no Conselho Fiscal), o nome com a área */
export const nomeNaLinha = (x: Pick<ItemDoRelatorio, "nome" | "area">, nivel: NivelDoRelatorio): string => (nivel !== "area" && x.area ? `${x.nome} · ${x.area}` : x.nome);
export function avisoDaLista(l: Pick<ListaDoRelatorio, "mes" | "nivel" | "numeros">): { tipo: "atencao" | "info"; forte: string; texto: string } | null {
  if (l.nivel !== "area") {
    return { tipo: "info", forte: "", texto: "A parte da Geral de cada repasse sai do saldo da congregação quando a Geral o confere. O rateio divide só a parte da Geral." };
  }
  const v = l.numeros.vaiCom;
  if (!v.length) return null;
  const mes = nomeDoMes(l.mes), seguinte = nomeDoMes(proximo(l.mes));
  const um = v.length === 1;
  return { tipo: "atencao", forte: `${e(v.map((x) => x.nome))} ${um ? "não fechou" : "não fecharam"} o relatório de ${mes}.`,
    texto: `${um ? "Ele vai" : "Eles vão"} junto com o de ${seguinte}, “referente aos meses de ${mes} e ${seguinte}”.` };
}
export function restoDaLista(n: number, nivel: NivelDoRelatorio, area: string | null): string {
  const q = plural(n, "congregação", "congregações");
  return nivel === "area" ? `+ ${q} da ${area ?? "área"} · toque numa linha para abrir o relatório` : `+ ${q} · a ordem é pelo número de abertura`;
}
/** a ordem da tabela: a do servidor (o número de abertura) ou por área (Área 1, Área 2, ... Área 11) */
export function ordemDaLista<I extends Pick<ItemDoRelatorio, "area">>(itens: readonly I[], ordem: Ordem): I[] {
  if (ordem === "todas") return [...itens];
  return itens.map((x, i) => ({ x, i })).sort((a, b) => porNumero({ nome: a.x.area ?? "" }, { nome: b.x.area ?? "" }) || a.i - b.i).map((y) => y.x);
}
