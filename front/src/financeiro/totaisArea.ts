// Os textos e as contas da tela "Totais da área" (issue #330, decisão do responsável de 30/12/2026): o pastor de área vê quanto entrou e quanto saiu no mês
// em cada congregação da área dele, e mais nada. O servidor manda só as somas (api/FinTotaisArea).
import { pedir, qs } from "../comum/api";
import { plural } from "./blocos";
import { emReais, mesVizinho, nomeDoMes, NomeDoMes } from "./lancamentos";
import type { TotaisDaArea } from "./tipos";

/** mes: "2027-01"; sem mês, o servidor escolhe o de hoje */
export const lerTotais = (mes: string | null) => pedir<TotaisDaArea>("/financeiro/totais-area" + qs({ mes }));

/** os meses para escolher: do de hoje até o primeiro com movimento */
export function mesesDaLista(d: Pick<TotaisDaArea, "hoje" | "desde">): { valor: string; rotulo: string }[] {
  const meses: { valor: string; rotulo: string }[] = [];
  for (let m = `${d.hoje.slice(0, 7)}-01`; m >= d.desde || !meses.length; m = mesVizinho(m, -1)) meses.push({ valor: m.slice(0, 7), rotulo: `${NomeDoMes(m)} de ${m.slice(0, 4)}` });
  return meses;
}

export const numerosDaArea = (d: Pick<TotaisDaArea, "mes" | "total">): { rotulo: string; valor: string }[] => [
  { rotulo: `Entrou em ${nomeDoMes(d.mes)}`, valor: emReais(d.total.entrou) },
  { rotulo: `Saiu em ${nomeDoMes(d.mes)}`, valor: emReais(d.total.saiu) }
];

/** "Área 2 · 12 congregações" */
export const subDaTela = (d: Pick<TotaisDaArea, "area" | "congregacoes">): string =>
  [d.area, plural(d.congregacoes.length, "congregação", "congregações")].filter(Boolean).join(" · ");
