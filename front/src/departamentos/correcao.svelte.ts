// A correção que a pessoa está escrevendo num relatório: os números novos (pela chave do número, relatorio.ts › numerosParaCorrigir) e o motivo. O
// relatório (Leitura) e o cartão de quem confere (Conferencia) mexem na mesma: toca-se no número num lugar e ele aparece no outro.
export class Correcao {
  ligada = $state(false);
  textos = $state<Record<string, string>>({});
  motivo = $state("");
  /** põe o número na correção (com o valor de agora, para mudar) */
  tocar(chave: string, texto: string): void { this.ligada = true; this.textos[chave] ??= texto; }
  tirar(chave: string): void { delete this.textos[chave]; }
  zerar(): void { this.ligada = false; this.textos = {}; this.motivo = ""; }
}
