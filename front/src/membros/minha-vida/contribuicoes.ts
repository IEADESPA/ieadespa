// "Minhas contribuições" (FASE 10, Financeiro, parte 11a, issue #134; rodada 37, "r37-contribuicoes", opção 1): a leitura na rota
// minhas-contribuicoes/{matricula} e os textos da tela, como o desenho escreve. O servidor monta os meses (api/shared/finContribuicoes.js); aqui só se
// escreve. Fica na pasta da Minha vida (vai no pedaço dela): nada do Financeiro entra no pedaço de Membros. Testado em
// api/shared/__tests__/minhasContribuicoesTela.test.js.
import { pedir } from "../../comum/api";
import { emReais, numeroPapel } from "./meusDizimos";

export interface Recibo {
  /** o lançamento (número) ou o Pix ligado com a folha ainda não lançada ("p" + o número do Pix) */
  readonly id: number | string;
  /** "AAAA-MM-DD", o dia do recibo */
  readonly dia: string;
  readonly referente: "ESTE_MES" | "MES_POSTERIOR";
  /** "AAAA-MM", o mês em que soma */
  readonly mesSoma: string;
  readonly tipo: "DIZIMO" | "OFERTA_VOLUNTARIA";
  readonly forma: "PIX" | "ESPECIE";
  /** em centavos: o dízimo (ou a oferta) mais a oferta voluntária junto */
  readonly valor: number;
  readonly dizimo: number;
  readonly voluntaria: number;
  readonly folha: number;
  readonly bloco: number | null;
  /** ligado a um Pix que o membro informou */
  readonly pixInformado: boolean;
}
export interface PixEsperando { readonly id: number; readonly valor: number; /** "AAAA-MM-DDTHH:MM", a hora de Brasília */ readonly pixEm: string }
export interface MesDasContribuicoes {
  /** "AAAA-MM" */
  readonly mes: string;
  /** "AAAA-MM-DD", o dia em que o Conselho Fiscal fechou o mês; null, aberto */
  readonly fechadoEm: string | null;
  readonly total: number;
  readonly recibos: readonly Recibo[];
  readonly pix: readonly PixEsperando[];
}
export interface PixNaoConfirmado { readonly id: number; readonly valor: number; readonly pixEm: string; readonly excluidoEm: string | null; readonly motivo: string | null }
export interface MinhasContribuicoes {
  readonly inicio: string;
  readonly hoje: string;
  readonly comecou: boolean;
  readonly ano: number;
  readonly noAno: { readonly total: number; readonly recibos: number; readonly ate: string | null };
  readonly esperando: number;
  readonly meses: readonly MesDasContribuicoes[];
  readonly naoConfirmados: readonly PixNaoConfirmado[];
  readonly congregacao: string | null;
  readonly sexo: "F" | "M" | null;
  readonly conta: string;
}

export const lerContribuicoes = (matricula: string) => pedir<MinhasContribuicoes & { sucesso: true }>(`/minhas-contribuicoes/${encodeURIComponent(matricula)}`);

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "2027-02" → "fevereiro" */
export const nomeDoMes = (mes: string): string => MESES[Number(mes.slice(5, 7)) - 1] ?? "";
/** "2027-02" → "Fevereiro" */
export const NomeDoMes = (mes: string): string => { const n = nomeDoMes(mes); return n.charAt(0).toUpperCase() + n.slice(1); };
/** "2027-01-05" (ou "2027-02-14T20:05") → "05/01" */
export const diaCurto = (dia: string): string => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const diaLongo = (dia: string): string => `${diaCurto(dia)}/${dia.slice(0, 4)}`;

export const NOTA_ANTIGO = "Até 31/12/2026, as contribuições ficaram no sistema antigo.";
export const NOTA_CULTO = "A oferta de culto não tem nome: não aparece aqui. Aparecem o dízimo e a oferta voluntária lançados no seu nome.";
export const VAZIO_ANTES = "A lista começa em 01/01/2027: o que a tesouraria lançar no seu nome a partir daí aparece aqui.";

/** "Dízimo e oferta voluntária", "Dízimo por Pix", "Dízimo de fevereiro, entregue em janeiro", "Oferta voluntária" */
export function rotuloDoRecibo(r: Recibo): string {
  let t = r.tipo === "OFERTA_VOLUNTARIA" ? "Oferta voluntária" : r.voluntaria > 0 ? "Dízimo e oferta voluntária" : "Dízimo";
  if (r.forma === "PIX") t += " por Pix";
  if (r.referente === "MES_POSTERIOR") t += ` de ${nomeDoMes(r.mesSoma)}, entregue em ${nomeDoMes(r.dia)}`;
  return t;
}
/** a nota do recibo (o Pix que o membro informou; o mês posterior) */
export function notaDoRecibo(r: Recibo): string {
  const partes: string[] = [];
  if (r.pixInformado) partes.push("o Pix que você informou, ligado a este recibo");
  if (r.referente === "MES_POSTERIOR") partes.push(`mês posterior: soma em ${nomeDoMes(r.mesSoma)}`);
  return partes.join(" · ");
}
/** "05/01 · recibo nº 70.064 · bloco 1.401" e, no notebook, a nota */
export function linhaDoRecibo(r: Recibo, celular: boolean): string {
  const nota = celular ? "" : notaDoRecibo(r);
  return `${diaCurto(r.dia)} · recibo nº ${numeroPapel(r.folha)}${r.bloco !== null ? ` · bloco ${numeroPapel(r.bloco)}` : ""}${nota ? ` · ${nota}` : ""}`;
}
export const iconeDoRecibo = (r: Recibo): "celular" | "recibo" => (r.forma === "PIX" ? "celular" : "recibo");

/** "Fevereiro · 2 recibos" */
export function rotuloDoMes(m: MesDasContribuicoes): string {
  const n = m.recibos.length;
  return `${NomeDoMes(m.mes)} · ${n === 0 ? "nenhum recibo" : n === 1 ? "1 recibo" : `${n} recibos`}`;
}
export const situacaoDoMes = (m: MesDasContribuicoes): string => (m.fechadoEm ? `fechado pelo Conselho Fiscal em ${diaCurto(m.fechadoEm)}` : "aberto · a tesouraria ainda lança");
export function rodapeDoMes(m: MesDasContribuicoes, congregacao: string | null): string {
  return m.fechadoEm ? `${NomeDoMes(m.mes)} está fechado: estes recibos não mudam mais.`
    : `${NomeDoMes(m.mes)} ainda está aberto: se faltar um recibo, fale com a tesouraria${congregacao ? ` de ${congregacao}` : ""}.`;
}
/** os meses em quadros por ano ("2027, mês a mês"), do mais novo ao mais velho (o servidor já manda nessa ordem) */
export function anosDosMeses(meses: readonly MesDasContribuicoes[]): { ano: number; meses: MesDasContribuicoes[] }[] {
  const r: { ano: number; meses: MesDasContribuicoes[] }[] = [];
  for (const m of meses) {
    const ano = Number(m.mes.slice(0, 4));
    const ultimo = r[r.length - 1];
    if (ultimo && ultimo.ano === ano) ultimo.meses.push(m); else r.push({ ano, meses: [m] });
  }
  return r;
}
export const mesInicial = (c: MinhasContribuicoes): string | null => c.meses[0]?.mes ?? null;

/** "janeiro", "janeiro e fevereiro", "de janeiro a junho" */
export function periodoDoAno(c: MinhasContribuicoes): string {
  if (!c.comecou || !c.noAno.ate) return "começa em 01/01/2027";
  const ate = Number(c.noAno.ate.slice(5, 7));
  return ate === 1 ? "janeiro" : ate === 2 ? "janeiro e fevereiro" : `de janeiro a ${nomeDoMes(c.noAno.ate)}`;
}
/** os números do alto: "Em 2027", "Recibos", "Pix esperando" (o celular, só os 2 primeiros) */
export function numerosDoAlto(c: MinhasContribuicoes, celular: boolean): { valor: string; rotulo: string; sub: string }[] {
  return [{ valor: emReais(c.noAno.total), rotulo: `Em ${c.ano}`, sub: periodoDoAno(c) }, { valor: String(c.noAno.recibos), rotulo: "Recibos", sub: "no seu nome" },
    { valor: String(c.esperando), rotulo: "Pix esperando", sub: "o recibo da tesouraria" }].slice(0, celular ? 2 : 3);
}

export const rotuloDoPix = (p: PixEsperando): string => `Dízimo por Pix · ${emReais(p.valor)}`;
export const linhaDoPix = (p: PixEsperando): string => `${diaCurto(p.pixEm)} · você informou · esperando o recibo da tesouraria`;

/** os fatos do Pix que a tesouraria não confirmou */
export function fatosDoNaoConfirmado(n: PixNaoConfirmado): [string, string][] {
  return [["O Pix", `${diaCurto(n.pixEm)}, ${emReais(n.valor)}`], ["A tesouraria", n.excluidoEm ? `não confirmou em ${diaCurto(n.excluidoEm)}` : "não confirmou"],
    ["O motivo", n.motivo || "não informado"]];
}
export function notaDoNaoConfirmado(sexo: "F" | "M" | null, congregacao: string | null): string {
  return `Você também foi ${sexo === "F" ? "avisada" : sexo === "M" ? "avisado" : "avisado(a)"} no sininho. Não concorda? Fale com a tesouraria${congregacao ? ` de ${congregacao}` : ""}.`;
}

export const subtituloDaPagina = (hoje: string): string => `o que a tesouraria lançou no seu nome · só você vê · ${diaLongo(hoje)}`;
export const subtituloDoPix = (hoje: string): string => `a tesouraria escreve o recibo de papel no bloco · ${diaLongo(hoje)}`;
export const avisoDoPix = (celular: boolean): string => (celular ? "O normal é entregar à tesouraria. Pelo Pix, ela escreve o recibo no bloco, e o número aparece aqui."
  : "O normal é entregar à tesouraria. Mesmo pelo Pix, ela escreve o recibo de papel no bloco, e você vê o número aqui.");
