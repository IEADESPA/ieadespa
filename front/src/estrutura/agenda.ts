// A agenda da Estrutura (F8: r34-cultos, r35-agenda e a ceia geral no sábado de r36): os tipos do que a rota /api/estrutura-agenda devolve e o
// jeito de escrever dias, horas e datas como no desenho ("Quinta, 19h30", "06/12", "1º domingo").

export type ParaQuem = "TODAS" | "SEDE" | "CONG";
export type OQue = "HORA" | "DIA" | "TIPO_DOMINGO" | "NAO_FAZER";
export type Repete = "SEMANA" | "1" | "2" | "3" | "4" | "ULTIMO" | "1_3" | "2_4";
export type Qual = "1" | "2" | "3" | "4" | "ULTIMO";
export const QUAIS: readonly Qual[] = ["1", "2", "3", "4", "ULTIMO"];

export interface CultoPadrao {
  readonly chave: string;
  readonly dia: number;
  /** "hh:mm" */
  readonly hora: string;
  readonly nome: string;
  readonly paraQuem: ParaQuem;
  /** o culto que muda de tipo a cada domingo do mês (o das 18h) */
  readonly porDomingo: boolean;
}
export interface PedidoAberto {
  readonly pedidoId: number;
  readonly oQue: OQue;
  readonly etiqueta: string;
  readonly resumo: string;
  readonly pedidoEm: string | null;
}
export interface CultoDaIgreja extends CultoPadrao {
  readonly eraHora: string;
  readonly eraDia: number;
  /** a Geral aceitou mudar a hora ou o dia só nesta igreja */
  readonly mudou: boolean;
  /** a Geral aceitou que esta igreja não faça este culto */
  readonly naoFaz: boolean;
  /** os tipos de domingo aceitos só nesta igreja */
  readonly tipos: Readonly<Partial<Record<Qual, string>>>;
  readonly pedido: PedidoAberto | null;
  readonly recusa: { readonly resumo: string; readonly motivo: string; readonly em: string | null } | null;
}
export interface Domingo {
  readonly data: string;
  readonly qual: Qual;
  readonly hora: string;
  readonly nome: string;
  readonly mudado: boolean;
  /** o domingo depois da ceia geral: o culto local comum, sem a ceia local */
  readonly alternativo: boolean;
  readonly ceiaGeral: { readonly sabado: string; readonly hora: string; readonly onde: string } | null;
  readonly tarde: { readonly hora: string; readonly nome: string } | null;
}
export interface Mes { readonly mes: string; readonly curto: string; readonly domingos: readonly Domingo[] }
export interface Acrescentado {
  readonly id: number;
  readonly dia: number;
  readonly hora: string;
  readonly nome: string;
  readonly repete: Repete;
  readonly repeteTexto: string;
  readonly criadoEm: string | null;
}
export interface PontoDeCulto {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly dia: number | null;
  readonly hora: string | null;
  readonly endereco: string | null;
  readonly responsavel: { readonly membroId: number; readonly nome: string } | null;
}
export interface CultosCongregacao {
  readonly hoje: string;
  readonly congregacao: {
    readonly id: number; readonly nome: string; readonly numero: number | null; readonly ehSede: boolean; readonly conferidoEm: string | null;
    readonly area: { readonly id: number; readonly nome: string } | null; readonly site: string | null;
  };
  readonly temAgenda: boolean;
  readonly valeDesde: string | null;
  readonly padrao: readonly CultoDaIgreja[];
  readonly fora: readonly { readonly dia: number; readonly nome: string }[];
  readonly mes: Mes;
  readonly proximos: readonly Mes[];
  readonly fds: Domingo | null;
  /** a próxima ceia geral que não tira a ceia local (a regra noutro dia), se vem antes do fim de semana `fds` */
  readonly ceiaAvulsa: Ceia | null;
  readonly acrescentados: readonly Acrescentado[];
  readonly pontos: readonly PontoDeCulto[];
  readonly site: string | null;
}
export interface CultosArea {
  readonly hoje: string;
  readonly area: { readonly id: number; readonly nome: string };
  readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly numero: number | null; readonly acrescentados: number; readonly pendentes: number; readonly aceito: string | null }[];
}
export interface TipoDomingo { readonly sede: string; readonly cong: string; readonly tardeHora: string | null; readonly tardeNome: string | null }
export interface Mudanca { readonly chave?: string; readonly qual?: Qual; readonly tipo: string; readonly era?: string; readonly texto: string }
/** uma ceia geral: `sabado` é o dia dela (o nome antigo do campo; desde a r36-agenda, qualquer dia); `domingo`, o último domingo que fica sem a ceia local,
 *  ou null (noutra semana, a ceia local continua); `daRegra`: a regra marcou; `movida`: a Geral mudou à mão (a troca de regra não mexe) */
export interface Ceia {
  readonly ceiaId: number; readonly sabado: string; readonly hora: string; readonly onde: string; readonly domingo: string | null;
  readonly daRegra: boolean; readonly movida: boolean;
}
export type PosicaoCeia = "PRIMEIRO" | "SEGUNDO" | "TERCEIRO" | "QUARTO" | "ULTIMO" | "ANTES_ULTIMO";
/** a regra das ceias gerais (r36-agenda): a gravada, ou o padrão aprovado (salva: false) */
export interface RegraCeias {
  readonly regraId: number | null; readonly porAno: number; readonly mesInicial: number; readonly diaSemana: number; readonly posicao: PosicaoCeia;
  readonly hora: string; readonly onde: string; readonly valeDesde: string | null; readonly salva: boolean;
  /** "4 por ano, a cada 3 meses, desde fevereiro · no sábado antes do último domingo · às 19h, na Sede" */
  readonly texto: string;
}
export interface AgendaPadrao {
  readonly hoje: string;
  readonly rascunho: boolean;
  readonly semana: readonly (CultoPadrao & { readonly mudanca: Mudanca | null })[];
  readonly domingos: Readonly<Partial<Record<Qual, TipoDomingo>>>;
  readonly mudancas: readonly Mudanca[];
  readonly ultimaMandada: { readonly versaoId: number; readonly valeDesde: string; readonly mandadaEm: string | null } | null;
  /** se a Geral mandar hoje, vale a partir deste domingo */
  readonly valeDesde: string;
  readonly pedidos: number;
  readonly igrejas: { readonly sede: boolean; readonly congregacoes: number };
  readonly ceias: readonly Ceia[];
  readonly regra: RegraCeias;
  readonly comoFica: readonly Mes[];
}
export interface PedidoDaGeral {
  readonly id: number;
  readonly congregacao: { readonly id: number; readonly nome: string; readonly numero: number | null };
  readonly area: string | null;
  readonly doPadrao: string;
  readonly oQue: OQue;
  readonly novaHora: string | null;
  readonly novoDia: number | null;
  readonly domingo: Qual | null;
  readonly novoNome: string | null;
  readonly eraNome: string | null;
  readonly resumo: string;
  readonly motivo: string;
  readonly pedidoPor: string | null;
  readonly papel: string | null;
  readonly pedidoEm: string | null;
}
/** o endereço da congregação num pedido de mudança (#222): o de hoje e o sugerido */
export interface EnderecoNoPedido { readonly endereco: string | null; readonly bairroId: number | null; readonly bairro: string | null; readonly cep: string | null; readonly telefone: string | null }
export interface PedidoDeEndereco {
  readonly id: number;
  readonly congregacao: PedidoDaGeral["congregacao"];
  readonly area: string | null;
  readonly hoje: EnderecoNoPedido;
  readonly sugerido: EnderecoNoPedido;
  readonly motivo: string;
  readonly pedidoPor: string | null;
  readonly papel: string | null;
  readonly pedidoEm: string | null;
}
export interface PedidosDaGeral {
  readonly hoje: string;
  readonly enderecos: readonly PedidoDeEndereco[];
  readonly pedidos: readonly PedidoDaGeral[];
  readonly acrescentadosDaSemana: readonly { readonly id: number; readonly congregacao: string; readonly area: string | null; readonly dia: number; readonly hora: string; readonly nome: string; readonly criadoEm: string | null }[];
}

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
export const DIAS_MIN = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
const DIAS_PLURAL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"] as const;

/** "19:30" → "19h30"; "18:00" → "18h"; "08:30" → "8h30" */
export function horaBr(h: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(h ?? "");
  if (!m) return "";
  return `${Number(m[1])}h${m[2] === "00" ? "" : m[2]}`;
}
/** "2026-12-06" → "06/12/2026" (curto: "06/12") */
export function dataBr(iso: string | null | undefined, curto = false): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  return curto ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
/** "1" → "1º"; "ULTIMO" → "Último" */
export const rotuloQual = (q: Qual): string => (q === "ULTIMO" ? "Último" : `${q}º`);
/** "1º domingo", "último domingo" */
export const qualDomingo = (q: Qual): string => (q === "ULTIMO" ? "último domingo" : `${q}º domingo`);
export const quando = (dia: number, hora: string): string => `${DIAS[dia] ?? ""}, ${horaBr(hora)}`;

/** as escolhas do "Repete" de um culto acrescentado, com o dia dele ("1º e 3º sábados") */
export function opcoesRepete(dia: number): { valor: Repete; rotulo: string }[] {
  const s = DIAS_MIN[dia] ?? "dia";
  const pl = DIAS_PLURAL[dia] ?? "dias";
  return [
    { valor: "SEMANA", rotulo: "Toda semana" }, { valor: "1", rotulo: `1º ${s} do mês` }, { valor: "2", rotulo: `2º ${s} do mês` },
    { valor: "3", rotulo: `3º ${s} do mês` }, { valor: "4", rotulo: `4º ${s} do mês` }, { valor: "ULTIMO", rotulo: `Último ${s} do mês` },
    { valor: "1_3", rotulo: `1º e 3º ${pl}` }, { valor: "2_4", rotulo: `2º e 4º ${pl}` }
  ];
}

/** o sábado antes do último domingo do mês (aaaa-mm), em aaaa-mm-dd: a data da ceia geral */
export function sabadoDaCeia(ano: number, mes: number): string {
  const fim = new Date(Date.UTC(ano, mes, 0));
  fim.setUTCDate(fim.getUTCDate() - fim.getUTCDay() - 1);
  return fim.toISOString().slice(0, 10);
}
/** 0 = domingo … 6 = sábado */
export const diaDaSemana = (iso: string): number => new Date(`${iso}T12:00:00Z`).getUTCDay();
/** o último domingo que fica sem a ceia local por causa de uma ceia geral neste dia (até 6 dias antes dele, ou no mesmo dia); null: a ceia local continua */
export function domingoSemCeiaLocal(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const domingo = somaDias(iso, (7 - diaDaSemana(iso)) % 7);
  return somaDias(domingo, 7).slice(5, 7) !== domingo.slice(5, 7) ? domingo : null;
}
/** "Sáb", "Sex": o dia curto, no número das linhas */
export const diaCurto = (iso: string): string => { const d = DIAS[diaDaSemana(iso)] ?? ""; return d.slice(0, 3); };
/** "no sábado, 27/02", "na sexta, 26/02" */
export const noDiaEData = (iso: string): string => { const d = diaDaSemana(iso); return `${d >= 1 && d <= 5 ? "na" : "no"} ${DIAS_MIN[d] ?? ""}, ${dataBr(iso, true)}`; };
/** "sempre no sábado", "sempre na sexta" */
export const sempreNo = (dia: number): string => `sempre ${dia >= 1 && dia <= 5 ? "na" : "no"} ${DIAS_MIN[dia] ?? "dia"}`;
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"] as const;
/** as escolhas da regra: quantas por ano e qual daquele dia no mês (curtas: cabem na caixa; a frase inteira vem do servidor) */
export const POR_ANO: readonly { valor: number; rotulo: string }[] = [
  { valor: 1, rotulo: "1 por ano" }, { valor: 2, rotulo: "2 por ano" }, { valor: 3, rotulo: "3 por ano" }, { valor: 4, rotulo: "4 por ano" }, { valor: 6, rotulo: "6 por ano" },
  { valor: 12, rotulo: "Todo mês" }
];
export function opcoesPosicao(dia: number): { valor: PosicaoCeia; rotulo: string }[] {
  const fem = dia >= 1 && dia <= 5;
  const o = fem ? "ª" : "º";
  return [
    { valor: "PRIMEIRO", rotulo: `1${o} do mês` }, { valor: "SEGUNDO", rotulo: `2${o} do mês` }, { valor: "TERCEIRO", rotulo: `3${o} do mês` },
    { valor: "QUARTO", rotulo: `4${o} do mês` }, { valor: "ULTIMO", rotulo: `${fem ? "Última" : "Último"} do mês` },
    { valor: "ANTES_ULTIMO", rotulo: "Antes do último domingo" }
  ];
}
export const somaDias = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
