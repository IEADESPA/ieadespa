<!-- Os 3 números do alto dos painéis (o "r17Quadros" que o r21-tesouro usa): o fundo do tom, o rótulo na cor do tom, o valor grande e, no
     notebook, a linha de baixo. No celular, dois por linha e sem a linha de baixo. Usado pelos departamentos e secretarias (#86) e pelo tesouro
     (parte 9). -->
<script lang="ts">
  import type { NumeroDepartamentos } from "../tipos";
  import { saldoTexto } from "../saldos";

  interface Props { itens: readonly NumeroDepartamentos[]; celular: boolean }
  let { itens, celular }: Props = $props();
</script>

<div class="numeros" class:cel={celular}>
  {#each itens as x (x.rotulo)}
    <section class="numero {x.tom}" aria-label={x.rotulo}><span class="rot">{x.rotulo}</span><strong>{saldoTexto(x.valor)}</strong>{#if !celular}<span class="sub">{x.sub}</span>{/if}</section>
  {/each}
</div>

<style>
  .numeros { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .numeros.cel { grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .numero { border-radius: 14px; padding: 12px 15px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .cel .numero { padding: 9px 11px; }
  .numero .rot { font-size: 12.5px; font-weight: 600; }
  .cel .numero .rot { font-size: 11.5px; }
  .numero strong { font-size: 22px; font-weight: 800; color: #0A2342; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .numero strong { font-size: 17px; }
  .numero .sub { font-size: 12px; }
  .numero.verde { background: #DDF3EF; color: #0F766E; }
  .numero.azul { background: #E3ECFD; color: #1D4ED8; }
  .numero.ouro { background: #FFF4D1; color: #8A5A00; }
  .numero.verm { background: #FDE4E4; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .numero strong { color: #FFFFFF; }
  :global(html[data-tema="escuro"]) .numero.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .numero.azul { background: #13294A; color: #93C5FD; }
  :global(html[data-tema="escuro"]) .numero.ouro { background: #3A2E0B; color: #FCD34D; }
  :global(html[data-tema="escuro"]) .numero.verm { background: #4C1717; color: #FCA5A5; }
</style>
