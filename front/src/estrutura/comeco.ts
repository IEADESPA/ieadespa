// O "Começa em" do fim de dezembro (#251). Todo cargo vence em 31/12 do ano em que começa: posto em 30/12 com "hoje", acabaria em dois dias. Por isso, de 20 a
// 31/12 a tela já traz 01/01 do ano que vem (dá para mudar) e, com uma data deste ano, avisa quando o cargo acaba. A regra do vencimento não muda.
import { anoDe, dataBr } from "../comum/formato";

const noFimDoAno = (hoje: string) => hoje.slice(5) >= "12-20";

export function comecoSugerido(hoje: string): string {
  return noFimDoAno(hoje) ? `${Number(anoDe(hoje)) + 1}-01-01` : hoje;
}
export function avisoDoFim(hoje: string, inicio: string, fim: string): string {
  return noFimDoAno(hoje) && anoDe(inicio) === anoDe(hoje) && dataBr(fim) ? `Este cargo acaba em ${dataBr(fim)}.` : "";
}
