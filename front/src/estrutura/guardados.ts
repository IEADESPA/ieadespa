// OS TERMOS GUARDADOS (F10c, r35-guardados) — o que a tela recebe de GET /api/termos-posse/guardados (api/shared/estruturaTermosGuardadosDb.js): a Geral
// (todos os anos, com os filtros, em páginas de 50), a área (por congregação e por ano) e a congregação (por ano, e os termos de um ano).
import { dataBr } from "../comum/formato";

export type ChaveSituacao = "VALENDO" | "ESPERANDO" | "ENCERRADO" | "NAO_ACEITO";
export type FiltroSituacao = "VALENDO" | "ENCERRADOS" | "NAO_ACEITOS";

export interface SituacaoGuardada {
  readonly chave: ChaveSituacao;
  /** "valendo", "encerrado no fim do ano", "encerrado: outro foi posto", "não aceito por ele"… */
  readonly texto: string;
  readonly tom: "verde" | "ouro" | "azul" | "verm";
  /** o dia em que acaba (o que vale) ou em que acabou */
  readonly data: string | null;
}
export interface TermoGuardado {
  readonly termoId: number;
  readonly ano: number;
  readonly pessoa: string;
  readonly rotulo: string;
  readonly onde: string;
  readonly situacao: SituacaoGuardada;
  /** a etiqueta da tabela: "encerrado no fim do ano · 31/12" */
  readonly etiqueta: string;
  /** baixa o PDF (os quatro da r34, depois do aceite) */
  readonly pdf: boolean;
  /** abre a tela do termo ("Só o QR") */
  readonly qr: boolean;
}
interface Base { readonly hoje: string; readonly nivel: "geral" | "area" | "local"; readonly guardaAnos: number }
export interface GuardadosGeral extends Base {
  readonly vista: "geral";
  readonly anos: readonly number[];
  readonly anoAtual: number;
  readonly numeros: { readonly doAno: number; readonly encerradosAnoPassado: number; readonly naoAceitosAnoPassado: number };
  readonly todos: number;
  readonly total: number;
  readonly pagina: number;
  readonly porPagina: number;
  readonly lista: readonly TermoGuardado[];
}
export interface LinhaDaArea {
  readonly id: number;
  readonly nome: string;
  readonly numero: number | null;
  readonly fechadaEm: string | null;
  readonly porAno: Readonly<Record<string, number>>;
  readonly obs: string;
}
export interface GuardadosArea extends Base {
  readonly vista: "area";
  readonly nome: string;
  /** [o ano passado, este ano] */
  readonly anos: readonly [number, number];
  readonly numeros: { readonly doAno: number; readonly doAnoPassado: number; readonly meus: number };
  readonly diretorias: readonly { readonly areaId: number; readonly nome: string; readonly porAno: Readonly<Record<string, number>>; readonly obs: string }[];
  readonly congregacoes: readonly LinhaDaArea[];
}
export interface GuardadosCongregacao extends Base {
  readonly vista: "congregacao";
  readonly lugar: { readonly id: number; readonly nome: string; readonly numero: number | null; readonly fechadaEm: string | null } | null;
  readonly porAno: readonly { readonly ano: number; readonly total: number; readonly resumo: string }[];
  readonly ano: number;
  /** todos os termos do ano acabaram */
  readonly encerrado: boolean;
  /** até que ano ficam guardados (o ano encerrado) */
  readonly guardadoAte: number | null;
  readonly lista: readonly TermoGuardado[];
}
export type Guardados = GuardadosGeral | GuardadosArea | GuardadosCongregacao;

/** o pedido: o caminho com a query (só o que tem valor) */
export function caminhoDosGuardados(p: { ano?: number | null; situacao?: FiltroSituacao | null; q?: string; pagina?: number; congregacaoId?: number | null }): string {
  const qs = new URLSearchParams();
  if (p.ano) qs.set("ano", String(p.ano));
  if (p.situacao) qs.set("situacao", p.situacao);
  if (p.q && p.q.trim()) qs.set("q", p.q.trim().slice(0, 80));
  if (p.pagina && p.pagina > 1) qs.set("pagina", String(p.pagina));
  if (p.congregacaoId) qs.set("congregacaoId", String(p.congregacaoId));
  const s = qs.toString();
  return `/termos-posse/guardados${s ? `?${s}` : ""}`;
}

/** a linha de baixo da lista da congregação: "valendo · até 31/12/2028", "encerrado no fim do ano · 31/12/2027" */
export function linhaDaSituacao(s: SituacaoGuardada): string {
  if (!s.data) return s.texto;
  return s.chave === "VALENDO" || s.chave === "ESPERANDO" ? `${s.texto} · até ${dataBr(s.data)}` : `${s.texto} · ${dataBr(s.data)}`;
}

/** "Vila Nova (7)": o nome com o número, como na tabela da área */
export const nomeComNumero = (nome: string, numero: number | null): string => (numero !== null ? `${nome} (${numero})` : nome);
