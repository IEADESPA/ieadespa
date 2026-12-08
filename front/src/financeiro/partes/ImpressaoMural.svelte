<!-- As folhas do mural na impressora: montadas direto no body só enquanto imprime (../impressaoMural.ts), uma folha A4 em retrato por página, a
     folha inteira (420 × 594) aumentada para caber na página (tokens.css, ".sv-impressao.mural"). Na tela nunca aparece. -->
<script lang="ts">
  import FolhaMural from "./FolhaMural.svelte";
  import type { MuralDoMes } from "../tipos";

  interface Props { mural: MuralDoMes; endereco: string }
  let { mural, endereco }: Props = $props();
</script>

<div class="sv-impressao mural" aria-hidden="true">
  {#each mural.folhas as f (f.n)}<div class="pagina"><FolhaMural {mural} folha={f} {endereco} /></div>{/each}
</div>
