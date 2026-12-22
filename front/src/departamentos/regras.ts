// As regras dos relatórios, que a Secretaria Geral muda pela tela (r39-campos): os campos de cada um dos 8, a mensalidade e o rateio, e os quatro limites. O
// servidor confere tudo de novo (api/shared/depRegrasDb.js) e diz de que mês vale o que se mudar agora. O dinheiro vem em centavos.
import { pedir } from "../comum/api";
import { mesLongo } from "../comum/formato";
import { emReais } from "../financeiro/lancamentos";
import { centavos, mesDeAntes, PASSOS, type PassoDoCaminho, type Tom } from "./relatorio";
import type { CampoDoMes, Departamento, Rateio } from "./tipos";

export type Vem = "CADASTRO" | "CONTA" | "MES_ANTERIOR" | "ANOTA";
export interface CampoDaRegra { readonly nome: string; readonly rotulo: string; readonly grupo: CampoDoMes["grupo"]; readonly tipo: CampoDoMes["tipo"]; readonly porDomingo: boolean; readonly vem: Vem; readonly mudavel: boolean }
export interface Formulario { readonly valeDesde: string; readonly campos: readonly CampoDaRegra[] }
export interface RegraDoRateio extends Rateio { readonly id: number; readonly mensalidade: number; readonly valeDesde: string; readonly texto: string }
export interface RegrasDoDepartamento extends Departamento {
  readonly formulario: Formulario; readonly depois: Formulario | null; /** o mais novo primeiro */ readonly rateios: readonly RegraDoRateio[];
  /** de que mês vale o que se mudar agora */ readonly camposDe: string; readonly rateioDe: string;
}
export interface Prazos { readonly valeDesde: string; readonly local: number; readonly area: number; readonly geral: number; readonly secretaria: number }
export interface Regras { readonly editar: boolean; readonly prazosDe: string; readonly prazos: readonly Prazos[]; readonly departamentos: readonly RegrasDoDepartamento[] }

const mandar = (acao: string, corpo: unknown) => pedir<{ mensagem: string; valeDesde: string }>(`/departamentos/${acao}`, { metodo: "POST", corpo });
export const lerRegras = () => pedir<Regras>("/departamentos/regras");
export const guardarCampo = (departamento: number, d: Readonly<Record<string, unknown>>) => mandar("campo", { departamento, ...d });
export const guardarRateio = (departamento: number, d: Readonly<Record<string, unknown>>) => mandar("rateio", { departamento, ...d });
export const guardarPrazos = (dias: readonly number[]) => mandar("prazos", { local: dias[0], area: dias[1], geral: dias[2], secretaria: dias[3] });

export const NOME_DO_GRUPO: Readonly<Record<CampoDoMes["grupo"], string>> = { CONTAGEM: "Quantos são", ACOES: "Ações", FINANCEIRO: "Dinheiro" };
export const NOME_DO_TIPO: Readonly<Record<CampoDoMes["tipo"], string>> = { INTEIRO: "número", MOEDA: "dinheiro" };
export const ORIGEM: Readonly<Record<Vem, { readonly rotulo: string; readonly tom: Tom; readonly icone?: string }>> = {
  CADASTRO: { rotulo: "do cadastro", tom: "azul", icone: "cadeado" }, CONTA: { rotulo: "é conta", tom: "azul", icone: "cadeado" }, MES_ANTERIOR: { rotulo: "do mês anterior", tom: "ouro", icone: "relogio" }, ANOTA: { rotulo: "anota todo mês", tom: "neutro" }
};

/** desde quando vale o que se guardar agora, em negrito, e o que não muda */
export const valeDesde = (mes: string): [string, string] => [`Vale a partir do relatório de ${mesLongo(mes)} de ${mes.slice(0, 4)}.`,
  mes <= "2027-01" ? "É o primeiro mês dos relatórios novos." : `O de ${mesLongo(mesDeAntes(mes))} fica como está; os meses antigos não mudam.`];

const EXEMPLO = 20000;
export const CONTRIBUINTES_DO_EXEMPLO = 12;
/** de R$ 200,00: "o que vai para a Geral · o que fica no local" */
export function exemplo(r: Rateio): string {
  const geral = r.tipo === "PERCENTUAL" ? Math.round((EXEMPLO * (r.percentual ?? 0)) / 10000) : r.tipo === "POR_CONTRIBUINTE" ? CONTRIBUINTES_DO_EXEMPLO * (r.valorPorContribuinte ?? 0) : 0;
  return `${emReais(geral)} · ${emReais(EXEMPLO - geral)}`;
}
export const mensalidade = (r: Pick<RegraDoRateio, "mensalidade">): string => (r.mensalidade ? emReais(r.mensalidade) : "não tem");

export interface RateioDigitado { mensalidade: string; tipo: Rateio["tipo"]; percentual: string; valor: string }
/** o que falta para guardar o rateio; vazio = pode */
export function faltaNoRateio(d: RateioDigitado): string {
  const mens = d.mensalidade.trim() ? centavos(d.mensalidade) : 0, pct = d.percentual.trim(), valor = d.valor.trim() ? centavos(d.valor) : 0;
  if (mens === null) return "Confira o valor da mensalidade.";
  if (d.tipo === "PERCENTUAL") { const n = Number(pct.replace(",", ".")); return /^\d{1,3}(,\d{1,2})?$/.test(pct) && n > 0 && n <= 100 ? "" : "A porcentagem da Geral vai de 0,01% a 100%."; }
  if (d.tipo === "TUDO_NO_LOCAL") return "";
  return !valor ? "Diga quanto de cada contribuinte vai para a Geral." : valor > mens ? "O valor da Geral não pode ser maior que a mensalidade." : "";
}

/** os quatro dias digitados; vazio = pode */
export const faltaNosPrazos = (dias: readonly string[]): string => (dias.every((d, i) => /^\d{1,2}$/.test(d.trim()) && Number(d) >= 1 && Number(d) <= 28 && (i === 0 || Number(d) > Number(dias[i - 1])))
  ? "" : "Os quatro dias vão de 1 a 28, um depois do outro.");
/** como fica o relatório de um mês com esses limites (o mês se confere no seguinte) */
export function passosDosPrazos(mes: string, dias: readonly number[]): PassoDoCaminho[] {
  const seguinte = String((Number(mes.slice(5)) % 12) + 1).padStart(2, "0");
  return PASSOS.map((rotulo, i) => ({ rotulo, nota: dias[i] === undefined ? "" : `até ${String(dias[i]).padStart(2, "0")}/${seguinte}`, estado: "depois" as const }));
}
