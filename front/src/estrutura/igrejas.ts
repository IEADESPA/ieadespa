// As áreas, os números e as congregações (F10; desenho aprovado: r35-igrejas): os tipos do que a API devolve (api/EstruturaIgrejas) e os textos
// pequenos que as telas dividem.

export interface CongregacaoDaArea {
  readonly id: number;
  readonly nome: string;
  readonly numero: number | null;
  readonly abertaEm: string | null;
  readonly dirigente: string | null;
}
export interface AreaComNumero {
  readonly id: number;
  readonly nome: string;
  readonly numero: number | null;
  readonly pastor: string | null;
  readonly congregacoes: readonly CongregacaoDaArea[];
}
export interface AreasDaGeral {
  readonly hoje: string;
  readonly numeros: { readonly areas: number; readonly congregacoes: number; readonly proximo: number; readonly proximaArea: number };
  readonly areas: readonly AreaComNumero[];
  readonly semArea: readonly CongregacaoDaArea[];
  readonly niveisAcima: { readonly ligados: number };
}

export interface PontoQuePodeVirar {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly bairroId: number | null;
  readonly congregacao: { readonly id: number; readonly nome: string };
  readonly areaId: number | null;
}
export interface FormNova {
  readonly hoje: string;
  readonly areas: readonly { readonly id: number; readonly nome: string; readonly numero: number | null }[];
  readonly proximoNumero: number;
  readonly pontos: readonly PontoQuePodeVirar[];
}
export interface NovaCadastrada {
  readonly congregacaoId: number;
  readonly nome: string;
  readonly numero: number;
  readonly slug: string;
  readonly area: string;
  readonly membrosDoPonto: number;
  readonly mae: string | null;
}

export interface PontoDaCongregacao {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly bairroId: number | null;
  readonly dia: number | null;
  readonly hora: string | null;
  readonly endereco: string | null;
  readonly responsavel: { readonly membroId: number; readonly nome: string } | null;
}
export interface FormPonto {
  readonly hoje: string;
  readonly congregacao: { readonly id: number; readonly nome: string };
  readonly pontos: readonly PontoDaCongregacao[];
}
export interface PessoaAchada { readonly membroId: number; readonly nome: string }

export interface AvisosDaArea {
  readonly hoje: string;
  readonly novas: readonly { readonly id: number; readonly nome: string; readonly numero: number | null; readonly abertaEm: string; readonly semDirigente: boolean }[];
}

/** "1 congregação" / "12 congregações" */
export const congregacoes = (n: number): string => `${n} ${n === 1 ? "congregação" : "congregações"}`;
/** "aberta hoje" / "aberta em 02/02" */
export function abertaQuando(abertaEm: string, hoje: string): string {
  if (abertaEm === hoje) return "aberta hoje";
  return `aberta em ${abertaEm.slice(8, 10)}/${abertaEm.slice(5, 7)}`;
}
