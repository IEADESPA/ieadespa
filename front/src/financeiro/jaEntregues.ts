// Os blocos que já estavam com as congregações quando o sistema começou (#316, 29/12/2026): a Tesouraria Geral digita um recibo de cada bloco (o
// número que vale é o do recibo; o da capa recomeça a cada ano) e, no bloco já começado, o próximo em branco. Aqui, a faixa achada, para conferir com
// o papel, e os avisos de antes de salvar, com o texto do servidor (api/shared/finBlocos.js, blocosJaEntregues), que confere tudo de novo.
import { pedir, qs } from "../comum/api";
import { numero } from "../comum/formato";
import { plural, posicao, tamanho, textoFaixa } from "./blocos";
import { blocoDe, folhaDigitada } from "./lotes";
import type { BlocoDaCongregacao, Faixa } from "./tipos";

export const MAX_BLOCOS_JUNTOS = 20;

export interface LinhaRecibo { readonly recibo: string; readonly proximo: string }
/** o que uma linha diz: a faixa do bloco e o que o sistema aceita nele, ou o erro (com a linha vazia, nada) */
export interface LinhaConferida { readonly faixa: Faixa | null; readonly texto: string; readonly erro: string }

/** "inteiro: os 50 em branco" ou "começa no 60.180: 21 em branco, 29 usados antes do sistema" */
export function comecoDoBloco(f: Faixa, inicio: number): string {
  const usados = posicao(inicio, f.primeiraFolha) - 1;
  if (!usados) return `inteiro: os ${numero(tamanho(f))} em branco`;
  return `começa no ${numero(inicio)}: ${numero(tamanho(f) - usados)} em branco, ${plural(usados, "usado", "usados")} antes do sistema`;
}

/** cada linha conferida, na ordem. O erro aparece com o número inteiro digitado (tantos algarismos quantos os do bloco), nunca no meio da digitação */
export function conferirRecibos(linhas: readonly LinhaRecibo[]): LinhaConferida[] {
  const vistos: number[] = [];
  return linhas.map((l, i) => {
    const vazia = { faixa: null, texto: "", erro: "" };
    if (!l.recibo.trim()) { vistos.push(-1); return vazia; }
    const recibo = folhaDigitada(l.recibo);
    if (recibo === null) { vistos.push(-1); return { ...vazia, erro: "Confira o número do recibo." }; }
    const bloco = blocoDe(recibo), faixa = { primeiraFolha: bloco * 50 + 1, ultimaFolha: bloco * 50 + 50 };
    const igual = vistos.indexOf(bloco);
    vistos.push(bloco);
    if (igual >= 0) return { faixa, texto: "", erro: `O bloco ${textoFaixa(faixa)} está repetido: é o mesmo da linha ${numero(igual + 1)}.` };
    const proximo = l.proximo.trim() ? folhaDigitada(l.proximo) : faixa.primeiraFolha;
    if (proximo === null) return { faixa, texto: "", erro: "Confira o número do próximo recibo em branco." };
    if (proximo < faixa.primeiraFolha || proximo > faixa.ultimaFolha) {
      if (proximo < faixa.primeiraFolha && String(proximo).length < String(faixa.primeiraFolha).length) return { faixa, texto: "", erro: "" };
      return { faixa, texto: "", erro: `O próximo em branco, ${numero(proximo)}, não é do bloco ${textoFaixa(faixa)}. Se todos os recibos já foram usados, este bloco não precisa ser registrado.` };
    }
    return { faixa, texto: comecoDoBloco(faixa, proximo), erro: "" };
  });
}

/** o que vai ao servidor: as linhas preenchidas; `posicoes` diz de que linha da tela é cada uma (a recusa do servidor traz a posição) */
export function linhasParaMandar(linhas: readonly LinhaRecibo[]): { readonly linhas: { recibo: number; proximo?: number }[]; readonly posicoes: number[] } {
  const mandar: { recibo: number; proximo?: number }[] = [], posicoes: number[] = [];
  linhas.forEach((l, i) => {
    const recibo = folhaDigitada(l.recibo), proximo = folhaDigitada(l.proximo);
    if (recibo === null) return;
    mandar.push(proximo === null ? { recibo } : { recibo, proximo });
    posicoes.push(i);
  });
  return { linhas: mandar, posicoes };
}

export const lerBlocosDaCongregacao = (congregacaoId: string) =>
  pedir<{ readonly congregacao: { readonly id: number; readonly nome: string }; readonly blocos: readonly BlocoDaCongregacao[] }>("/financeiro/blocos/ja-entregues" + qs({ congregacaoId }));
export const registrarJaEntregues = (congregacaoId: number, pessoa: { membroId: number } | { nome: string }, linhas: readonly { recibo: number; proximo?: number }[]) =>
  pedir<{ readonly blocos: number; readonly mensagem: string }>("/financeiro/blocos/ja-entregues", { metodo: "POST", corpo: { congregacaoId, pessoa, linhas } });
export const corrigirJaEntregue = (blocoId: number, motivo: string) =>
  pedir<{ readonly mensagem: string }>("/financeiro/blocos/corrigir-ja-entregue", { metodo: "POST", corpo: { blocoId, motivo } });
