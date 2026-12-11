// O caixa único (parte 6; rodada 21, "r21-caixa", opção 1: só da Tesouraria Geral, em 4 passos): os pedidos ao servidor e os textos como o desenho
// escreve. Os passos 1 e 2 (a congregação traz, o caixa anota e dá o recibo) são o "Receber o repasse" (parte 5); aqui, o livro do dia, as duas
// contas, a espécie que vira Pix (passo 3) e o fim do dia (passo 4). O servidor confere tudo de novo (a regra pura em api/shared/finCaixa.js).
import { pedir, qs } from "../comum/api";
import type { LinhaCaixa, PainelCaixa } from "./tipos";
import { emReais, reais } from "./lancamentos";

const BASE = "/financeiro/caixa";
export type ComoVirou = "BANCO" | "PIX";
export interface Comprovante { readonly nome: string; readonly tipo: string; readonly base64: string }

export const lerCaixa = () => pedir<PainelCaixa & { sucesso: true }>(BASE);
export const virarPix = (como: ComoVirou, valor: number, comprovante: Comprovante) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/virar`, { metodo: "POST", corpo: { como, valor, comprovante: { tipo: comprovante.tipo, base64: comprovante.base64 } } });
export const lerComprovante = (id: number) => pedir<{ sucesso: true; url: string; tipo: string }>(`${BASE}/comprovante${qs({ id })}`);

/** os passos do alto, como o desenho os nomeia */
export const PASSOS = ["Traz", "Anota e recibo", "A espécie vira Pix", "O fim do dia"] as const;
/** o estado de cada passo: os de antes feitos, o de agora em ouro, os de depois só no contorno */
export function estadoDoPasso(i: number, passo: number): "ok" | "agora" | "depois" {
  return i + 1 < passo ? "ok" : i + 1 === passo ? "agora" : "depois";
}

/** "+ 1.800,00", "− 11.860,00" ou "—" (as colunas do livro) */
export function sinal(c: number | null): string {
  if (!c) return "—";
  return c > 0 ? `+ ${reais(c)}` : `− ${reais(-c)}`;
}

const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;
/** "Vila Nova", "Vila Nova e Canaã", "Betel, Peniel e Canaã" */
function juntar(nomes: readonly string[]): string {
  return nomes.length <= 1 ? (nomes[0] ?? "") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** de onde veio a espécie que está no caixa: os repasses com espécie depois da última vez que ela virou Pix, hoje (a de outro dia não está no livro) */
export function deOnde(livro: readonly LinhaCaixa[], especie: number): string {
  const nomes: string[] = [];
  for (const l of [...livro].reverse()) {
    if (l.tipo === "virada") break;
    if (l.especie && l.congregacao && !nomes.includes(l.congregacao)) nomes.unshift(l.congregacao);
  }
  return nomes.length ? `${emReais(especie)} de ${juntar(nomes)}` : emReais(especie);
}

/** a linha de baixo do título: a data e a hora, e o que se faz agora */
export function subDoTitulo(p: PainelCaixa): string {
  if (p.passo === 3) return `${emReais(p.contas.especie)} em espécie para virar Pix`;
  return p.passo === 4 ? "o fim do dia" : "nenhum movimento hoje";
}

/** "acabou de acontecer": até 10 minutos antes do "agora" do servidor (o r21-caixa destaca a linha do p2, 15h42, e a do p3, 16h20; a do p1 e a do
 *  p4, não). O tempo é uma escolha simples, para conferir com ele. */
const AGORA_MS = 10 * 60 * 1000;
function recentes(livro: readonly LinhaCaixa[], agora: string): LinhaCaixa[] {
  const t = Date.parse(agora);
  if (!Number.isFinite(t)) return [];
  return livro.filter((l) => { const d = t - Date.parse(l.em); return d >= 0 && d <= AGORA_MS; });
}
/** a chave da linha mais nova do livro, se ela acabou de acontecer (a linha fica destacada); senão, null */
export function destaque(p: Pick<PainelCaixa, "agora" | "livro">): string | null {
  const l = p.livro[p.livro.length - 1];
  return l && recentes([l], p.agora).length ? `${l.tipo}-${l.id}` : null;
}
/** o Pix que acabou de entrar, o mais novo primeiro: "+ R$ 1.100,00 da espécie · + R$ 980,00 de Canaã" (vazio: nada agora) */
function pixAgora(p: Pick<PainelCaixa, "agora" | "livro">): string {
  return recentes(p.livro, p.agora).filter((l) => (l.pix ?? 0) > 0).reverse()
    .map((l) => `+ ${emReais(l.pix ?? 0)} ${l.tipo === "virada" ? "da espécie" : l.congregacao ? `de ${l.congregacao}` : "de um repasse"}`).join(" · ");
}

/** os textos das duas contas (o r20Contas): o nome e a linha de baixo de cada uma */
export function textosDasContas(p: PainelCaixa): { especieRot: string; especieSub: string; pixRot: string; pixSub: string } {
  const k = p.contas;
  if (p.passo === 4) {
    return { especieRot: "Espécie no fim do dia", especieSub: "o ideal: zero", pixRot: "No banco: Pix na conta geral",
      pixSub: k.recibos === 1 ? "o repasse de hoje" : `os ${k.recibos} repasses de hoje` };
  }
  let especieSub = "o ideal: zero";
  if (k.especie > 0) {
    const u = [...p.livro].reverse().find((l) => l.tipo === "repasse" && l.especie);
    especieSub = u && u.congregacao ? `+ ${emReais(u.especie)} de ${u.congregacao}` : "de outro dia: ainda não virou Pix";
  }
  const pixSub = pixAgora(p) || (k.congregacoes || k.viradas
    ? `${plural(k.congregacoes, "congregação", "congregações")} e ${plural(k.viradas, "vez", "vezes")} que a espécie virou Pix` : "nada hoje ainda");
  return { especieRot: "Espécie no caixa", especieSub, pixRot: "Pix na conta geral hoje", pixSub };
}

/** "(12h05 e 16h20)" */
export function horasTexto(horas: readonly string[]): string {
  return horas.length ? `(${juntar(horas)})` : "";
}

/** a foto ou o PDF do comprovante: o tipo, o tamanho (até 5 MB, como o servidor) e o conteúdo em base64; ou a mensagem do que não vale */
export async function lerArquivo(f: File): Promise<Comprovante | string> {
  if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(f.type)) return "O comprovante precisa ser uma foto (JPEG, PNG ou WebP) ou um PDF.";
  if (f.size > 5 * 1024 * 1024) return "O comprovante passa de 5 MB: tire uma foto menor.";
  const base64 = await new Promise<string>((ok) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).replace(/^data:[^,]*,/, ""));
    fr.onerror = () => ok("");
    fr.readAsDataURL(f);
  });
  return base64 ? { nome: f.name, tipo: f.type, base64 } : "Não deu para ler o arquivo: escolha de novo.";
}
