// A situação do tesouro (parte 9, issue #126; rodada 21, "r21-tesouro", opção 1, versão única): os pedidos ao servidor e os textos como o desenho
// escreve. A Tesouraria Geral e o Conselho Fiscal veem os 3 centros de custo da Geral (o Presidente, o Tesouro Geral e a Convenção): o que está
// neles, o que entrou hoje pelo rateio, as saídas de hoje e as duas entradas da Convenção. A congregação e a área veem o que os 60% delas levaram a
// cada centro (pela rota do rateio, ../rateio.ts). O livro de cada centro é o mesmo dos departamentos (../departamentos.ts, LIVROS.tesouro). O
// servidor confere tudo de novo (a regra pura em api/shared/finTesouro.js).
import { pedir } from "../comum/api";
import type { HojeEMes, PercentuaisRateio, PainelTesouro, SaidaDoTesouro } from "./tipos";
import { diaComSemana, emReais, nomeDoMes } from "./lancamentos";
import { valorComSinal } from "./departamentos";

const BASE = "/financeiro/tesouro";
export const lerPainelTesouro = () => pedir<PainelTesouro & { sucesso: true }>(BASE);

/** "sexta, 20/11/2026, às 16h40 · os centros de custo da Geral" */
export const subDoTituloTesouro = (hoje: string, hora: string): string => `${diaComSemana(hoje)}, às ${hora} · os centros de custo da Geral`;
export const subDoTituloTesouroDaCongregacao = (x: { readonly nivel: "local" | "area"; readonly nome: string | null }): string =>
  `${x.nome ?? (x.nivel === "local" ? "A sua congregação" : "A área")} · os centros de custo da Geral`;
/** o aviso da congregação e da área, no mês que aparece */
export function avisoDoTesouro(x: { readonly nivel: "local" | "area"; readonly nome: string | null; readonly mes: string }): { readonly forte: string; readonly resto: string } {
  const mes = nomeDoMes(x.mes);
  const resto = x.nivel === "area" ? ` Aqui a área vê o que os 60% das suas congregações levaram a cada centro de custo em ${mes}.`
    : x.nome ? ` Aqui você vê o que os 60% de ${x.nome} levaram a cada um em ${mes}. Os 40% de ${x.nome} são o repasse à congregação: estão em Repasses.`
    : ` Aqui você vê o que os 60% da sua congregação levaram a cada um em ${mes}. Os 40% da sua congregação são o repasse a ela: estão em Repasses.`;
  return { forte: "O tesouro mostra os centros de custo da Tesouraria Geral.", resto };
}

export const botaoDoRateio = (temRateioHoje: boolean): string => (temRateioHoje ? "Ver o rateio de hoje" : "Fazer o rateio");
/** a nota do cartão "O rateio de hoje": o número do último (e quantos mais houve hoje; a divisão soma todos) */
export const notaDoRateioDeHoje = (r: { readonly numero: string; readonly quantos: number }): string =>
  r.quantos > 1 ? `nº ${r.numero} e mais ${r.quantos - 1}` : `nº ${r.numero}`;
export const TITULO_DA_DIVISAO_DE_HOJE = "Entrou: os 60% da Geral";
export const SEM_RATEIO_HOJE = "Nenhum rateio hoje: o que entra nos centros de custo vem do rateio dos 60%.";
export const NOTA_DAS_SAIDAS = "de cada centro de custo";
export const NOTA_DOS_CENTROS = "o saldo e o que entrou hoje";
export const notaDaConvencao = (mes: string): string => `hoje e em ${nomeDoMes(mes)}`;

const ICONES: Readonly<Record<string, string>> = { GERAL_PRESIDENTE: "pessoa", GERAL_TESOURO: "banco", GERAL_CONVENCAO: "igreja" };
export const iconeDoCentroDoTesouro = (codigo: string): string => ICONES[codigo] ?? "pessoa";
/** "+ R$ 4.712,58 hoje" */
export const maisHoje = (v: number): string => `+ ${emReais(v)} hoje`;

export function linhaDaSaidaDoTesouro(s: SaidaDoTesouro): { titulo: string; sub: string; valor: string; estornado: boolean } {
  return { titulo: s.descricao, sub: s.estornado ? `${s.centro} · estornada` : s.centro, valor: valorComSinal(s.valor, "SAIDA"), estornado: s.estornado };
}

export interface EntradaDaConvencao { readonly chave: "fundo" | "dizimo"; readonly rotulo: string; readonly sub: string; readonly hoje: number; readonly mes: number }
/** as duas entradas da Convenção: o fundo convencional (do rateio dos 60%) e o dízimo do pastor (dos 30% do Presidente) */
export function entradasDaConvencao(c: { readonly fundo: HojeEMes; readonly dizimoPastor: HojeEMes }, p: PercentuaisRateio): readonly EntradaDaConvencao[] {
  return [
    { chave: "fundo", rotulo: "Fundo convencional", sub: `${p.convencao}% dos 60% da Geral, pelo rateio`, hoje: c.fundo.hoje, mes: c.fundo.mes },
    { chave: "dizimo", rotulo: "Dízimo do pastor", sub: `${p.dizimoPastor}% dos ${p.presidente}% do Presidente`, hoje: c.dizimoPastor.hoje, mes: c.dizimoPastor.mes }
  ];
}
