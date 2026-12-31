// O "Começa em" do fim de dezembro (#251). Todo cargo vence em 31/12 do ano em que começa: posto em 30/12 com "hoje", acabaria em dois dias. Por isso, de 20 a
// 31/12 a tela já traz 01/01 do ano que vem (dá para mudar) e, com uma data deste ano, avisa quando o cargo acaba. A regra do vencimento não muda.
import { anoDe, dataBr } from "../comum/formato";
import type { AlvoPosse } from "./tipos";

const noFimDoAno = (hoje: string) => hoje.slice(5) >= "12-20";

export function comecoSugerido(hoje: string): string {
  return noFimDoAno(hoje) ? `${Number(anoDe(hoje)) + 1}-01-01` : hoje;
}
/** O "Começa em" que a tela traz: o já escrito; o de quem já foi posto na Geral (#325: hoje daria o acesso na hora); hoje, quando o ano que vem já é de alguém (#255); ou o sugerido. */
export function comecoDoCargo(alvo: Pick<AlvoPosse, "inicio" | "proximo" | "jaPosto">, hoje: string): string {
  return alvo.inicio ?? alvo.proximo?.inicio ?? (alvo.jaPosto ? hoje : comecoSugerido(hoje));
}
/** o ano escrito já é de quem foi posto: o servidor recusaria */
export function jaEDeAlguem(proximo: AlvoPosse["proximo"], inicio: string): boolean {
  return !!proximo && anoDe(inicio) === anoDe(proximo.inicio);
}
export function avisoDoFim(hoje: string, inicio: string, fim: string): string {
  return noFimDoAno(hoje) && anoDe(inicio) === anoDe(hoje) && dataBr(fim) ? `Este cargo acaba em ${dataBr(fim)}.` : "";
}
