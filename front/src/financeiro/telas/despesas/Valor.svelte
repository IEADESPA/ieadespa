<!-- O dinheiro da despesa (o r38Val do desenho): em negrito, os números alinhados; o negativo em vermelho, com o sinal de menos à frente. -->
<script lang="ts">
  import { negTexto } from "../../despesas";

  interface Props { c: number; tam?: number }
  let { c, tam = 13.5 }: Props = $props();
</script>

<span class="val" class:neg={c < 0} style:font-size="{tam}px">{negTexto(c)}</span>

<style>
  .val { font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .neg { color: #B91C1C; }
</style>
