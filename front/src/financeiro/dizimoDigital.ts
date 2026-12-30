// O dízimo digital (incremento 4; rodada 22, "r22-dizimo-digital", opção 1): os pedidos ao servidor e os textos como o desenho escreve. O
// servidor confere tudo (a regra pura está em api/shared/finDizimoDigital.js); aqui só se escreve o que ele mandou.
import { pedir, qs } from "../comum/api";
import type { AreaDigitais, FolhaParaLigar, ListaDigitais } from "./tipos";
import { folhaTxt } from "./lancamentos";

const BASE = "/financeiro/dizimo-digital";
export const lerDigitais = (congregacaoId: number | null) =>
  pedir<ListaDigitais & { sucesso: true }>(`${BASE}${qs({ congregacaoId: congregacaoId ?? undefined })}`);
export const lerAreaDigitais = () => pedir<AreaDigitais & { sucesso: true }>(`${BASE}/area`);
export const conferirFolha = (congregacaoId: number, folha: number, sinal?: AbortSignal) =>
  pedir<FolhaParaLigar & { sucesso: true }>(`${BASE}/folha${qs({ congregacaoId, folha })}`, sinal ? { sinal } : {});
export const ligarPix = (id: number, folha: number) =>
  pedir<{ sucesso: true; mensagem: string; folha: number; bloco: number }>(`${BASE}/ligar`, { metodo: "POST", corpo: { id, folha } });
export const excluirPix = (id: number, motivo: string) =>
  pedir<{ sucesso: true; mensagem: string }>(`${BASE}/excluir`, { metodo: "POST", corpo: { id, motivo } });
/** desligar o Pix da folha com o motivo (a folha ligada não se corrige: desliga, corrige e liga de novo; a decisão dele de 03/12) */
export const desligarPix = (id: number, motivo: string) =>
  pedir<{ sucesso: true; mensagem: string }>(`${BASE}/desligar`, { metodo: "POST", corpo: { id, motivo } });

const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "2026-11-18T21:12" → "qua 18/11, 21h12" (o quando do Pix, na lista e no cartão) */
export function quandoPix(pixEm: string): string {
  const [a, m, d] = pixEm.slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return "";
  const semana = SEMANA_CURTA[new Date(Date.UTC(a, m - 1, d, 12)).getUTCDay()];
  return `${semana} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}, ${pixEm.slice(11, 13)}h${pixEm.slice(14, 16)}`;
}
/** "2026-11-17" → "terça 17/11" (a dica do último lançamento) */
export function diaCurto(iso: string | null | undefined): string {
  if (!iso) return "";
  const [a, m, d] = iso.split("-").map(Number);
  if (!a || !m || !d) return "";
  return `${SEMANA[new Date(Date.UTC(a, m - 1, d, 12)).getUTCDay()]} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}
/** "Há 2 dízimos digitais para ligar." */
export const haParaLigar = (n: number): string => (n === 1 ? "Há 1 dízimo digital para ligar." : `Há ${n} dízimos digitais para ligar.`);
/** "ligar os 2" / "ligar o Pix" (a trava) */
export const ligarOs = (n: number): string => (n === 1 ? "ligar o Pix" : `ligar os ${n}`);
/** a dica embaixo da folha digitada, em três pedaços: no notebook, o número do último lançamento vai em negrito (o r22) */
export interface Dica { readonly antes: string; readonly forte: string; readonly depois: string }
/** a dica embaixo da folha digitada: onde o último lançamento parou e quantos recibos já foram escritos no papel depois dele */
export function dicaDaFolha(ultimo: { folha: number; dia: string | null } | null | undefined, folha: number | null, celular: boolean): Dica {
  const so = (antes: string): Dica => ({ antes, forte: "", depois: "" });
  if (!ultimo) return so(celular ? "Confira no papel a próxima folha em branco do bloco." : "Ainda não há lançamento neste bloco. Confira no papel a próxima folha em branco.");
  const escritos = folha && folha > ultimo.folha + 1 ? folha - ultimo.folha - 1 : 0;
  const recibos = escritos === 1 ? "1 recibo já foi escrito" : `${escritos} recibos já foram escritos`;
  if (celular) return so(`O último lançado foi a ${folhaTxt(ultimo.folha)}${escritos ? `; depois, ${recibos} no papel.` : "."}`);
  const depois = `${ultimo.dia ? ` (${diaCurto(ultimo.dia)})` : ""}. Confira no papel a próxima folha em branco`;
  return { antes: "No sistema, o último lançamento parou na ", forte: folhaTxt(ultimo.folha),
    depois: folha && escritos ? `${depois}: aqui é a ${folhaTxt(folha)}, porque ${recibos} depois do último lançamento.` : `${depois}.` };
}
/** a tabela da área (o r22): as congregações com Pix esperando o recibo de papel no alto, depois as que tiveram Pix no mês; no mais, a ordem do
 *  servidor (o número) */
export function ordemDaArea<T extends { readonly noMes: number; readonly paraLigar: number }>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => b.paraLigar - a.paraLigar || b.noMes - a.noMes);
}
/** o número da folha digitado ("70.097" ou "70097") → 70097; null quando não é número */
export function lerFolha(v: string): number | null {
  const s = v.replace(/\./g, "").trim();
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}
