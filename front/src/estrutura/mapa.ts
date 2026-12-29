// O mapa da Estrutura (F9; desenho aprovado: r32-mapa e r33-mapa): os tipos do que a API devolve (api/EstruturaMapa) e a conta do desenho (o
// lugar de cada ponto no quadro, e a volta: o lugar onde a secretaria soltou o alfinete).

import type { Lugar } from "../comum/projecao";
export { PARAUAPEBAS, projetar, temLugar, type Lugar } from "../comum/projecao";
export type OrigemDoPonto = "CASA" | "MEIO_BAIRRO" | "SEM_BAIRRO" | "BAIRRO_SEM_PONTO";

export interface MembroNoMapa {
  readonly membroId: number;
  readonly nome: string;
  readonly casa: string | null;
  readonly bairro: string | null;
  readonly lat: number | null;
  readonly lng: number | null;
  readonly origem: OrigemDoPonto;
}
export interface MapaCongregacao {
  readonly congregacao: { readonly id: number; readonly nome: string; readonly lat: number | null; readonly lng: number | null };
  readonly membros: readonly MembroNoMapa[];
  /** quem não vê o cadastro (Membros) da congregação recebe o mapa sem os membros, só a contagem (o portão da Estrutura, I-4) */
  readonly membrosOcultos?: boolean;
  readonly resumo: { readonly total: number; readonly naCasa: number; readonly meioDoBairro: number; readonly semBairro: number; readonly bairroSemPonto: number };
  readonly pontos: readonly { readonly id: number; readonly nome: string; readonly bairro: string | null; readonly lat: number | null; readonly lng: number | null }[];
  readonly igrejas: readonly { readonly id: number; readonly nome: string; readonly lat: number; readonly lng: number }[];
  readonly raioKm: number;
  /** os nomes dos bairros no lugar deles (só o desenho) */
  readonly bairros: readonly { readonly nome: string; readonly lat: number | null; readonly lng: number | null }[];
}

export interface BairroContado {
  readonly bairroId: number;
  readonly nome: string;
  readonly lat: number | null;
  readonly lng: number | null;
  readonly membros: number;
  readonly distanciaKm: number | null;
  readonly igrejaMaisPerto: string | null;
  readonly longe: boolean;
  readonly temPonto: boolean;
}
export interface Contagem {
  readonly nivel: "local" | "area" | "geral";
  readonly raioKm: number;
  readonly bairros: readonly BairroContado[];
  readonly unidades: readonly { readonly chave: string; readonly tipo: "CONGREGACAO" | "EXTENSAO"; readonly nome: string; readonly lat: number; readonly lng: number; readonly nossa: boolean }[];
  readonly congregacoes: { readonly total: number; readonly naCidade: number };
  readonly semBairro: number;
  readonly escritos: number;
  readonly membros: number;
  readonly ondeFalta: readonly { readonly nome: string; readonly membros: number; readonly distanciaKm: number | null; readonly temPonto: boolean }[];
}

export interface BairroDaLista {
  readonly bairroId: number;
  readonly nome: string;
  readonly lat: number | null;
  readonly lng: number | null;
  readonly versao: number;
  readonly rural: boolean;
  readonly membros: number;
  readonly posto: boolean;
}
export interface Parecido { readonly bairroId: number; readonly nome: string }
export interface BairrosDaGeral {
  readonly bairros: readonly BairroDaLista[];
  readonly pedidos: readonly { readonly id: number; readonly nome: string; readonly congregacao: { readonly id: number; readonly nome: string }; readonly pedidoEm: string | null; readonly parece: Parecido | null }[];
  readonly escritos: readonly { readonly textos: readonly string[]; readonly fichas: number; readonly parece: Parecido | null }[];
  readonly totais: { readonly naLista: number; readonly pedidos: number; readonly aMao: number; readonly semPonto: number };
}

export interface BairroParaEscolher { readonly bairroId: number; readonly nome: string; readonly rural: boolean }
export interface PontoDeUmMembro {
  readonly membro: { readonly membroId: number; readonly nome: string; readonly lat: number | null; readonly lng: number | null; readonly origem: OrigemDoPonto };
  readonly bairro: { readonly bairroId: number; readonly nome: string; readonly lat: number | null; readonly lng: number | null } | null;
  readonly bairros: readonly { readonly bairroId: number; readonly nome: string; readonly lat: number; readonly lng: number }[];
}

/** "0,4 km", "3,4 km" */
export const km = (n: number | null): string => (n === null ? "" : `${n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`);
/** "1 membro", "64 membros" */
export const membros = (n: number): string => (n === 1 ? "1 membro" : `${n.toLocaleString("pt-BR")} membros`);
