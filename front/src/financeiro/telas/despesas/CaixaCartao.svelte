<!-- O caixa da congregação na Geral (o saldo dos comprovantes, antes do repasse), no cartão da rodada 38 ("r38-acompanhar"): quanto tinha antes da
     última despesa que saiu dele, essa despesa, o que mais mexeu nele depois (#354: a conta fecha sempre) e o caixa de hoje. Negativo, fica "a recompor": recompõe sozinho com o que entrar no caixa (sem botão
     especial) e, enquanto isso, a Geral não paga outra despesa comum. No celular, só o caixa de hoje e a nota curta. -->
<script lang="ts">
  import { mesVizinho, nomeDoMes } from "../../lancamentos";
  import { comSinal, dm, ENTROU_NO_MEIO } from "../../saldos";
  import { negTexto } from "../../despesas";
  import type { CaixaDaCongregacao } from "../../tipos";

  interface Props { celular: boolean; congregacao: string; caixa: CaixaDaCongregacao; mes: string }
  let { celular, congregacao, caixa, mes }: Props = $props();
  const negativo = $derived(caixa.saldo < 0);
  const ultima = $derived(caixa.ultimaDespesa);
  const proximo = $derived(nomeDoMes(mesVizinho(mes, 1)));
</script>

<section class="car" aria-label="O caixa de {congregacao}">
  <div class="car-topo"><h2>O caixa de {congregacao}</h2>{#if negativo}<span class="etq verm">a recompor</span>{/if}</div>
  {#if !celular && ultima}
    <div class="lin"><span class="r">Tinha em {dm(ultima.dia)}</span><span class="v">{negTexto(ultima.antes)}</span></div>
    <div class="lin"><span class="r">{ultima.titulo}</span><span class="v">− {negTexto(ultima.valor)}</span></div>
    {#if caixa.saldo !== ultima.depois}<div class="lin"><span class="r">{ENTROU_NO_MEIO}</span><span class="v">{comSinal(caixa.saldo - ultima.depois)}</span></div>{/if}
  {/if}
  <div class="lin" class:falta={negativo} class:soma={!negativo}><span class="r">O caixa hoje</span><span class="v">{negTexto(caixa.saldo)}</span></div>
  {#if negativo}
    <span class="nota">{celular ? `Recompõe com o que entrar: uma contribuição extra ou as entradas de ${proximo}.`
      : `Recompõe sozinho com o que entrar no caixa: uma contribuição extra ou as entradas de ${proximo}. Enquanto estiver negativo, a Geral não paga outra despesa comum de ${congregacao}.`}</span>
  {:else}
    <span class="nota">{celular ? "A despesa comum sai deste caixa." : "A despesa comum sai deste caixa, o saldo dos comprovantes na Geral, antes do repasse. A fixa sai do repasse, antes de dividir os 60% da Geral e os 40% da congregação."}</span>
  {/if}
</section>
