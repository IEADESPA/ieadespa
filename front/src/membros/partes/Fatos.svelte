<!-- O quadro de fatos dos cartões (r31Fatos do desenho): o rótulo à esquerda e o valor em negrito (ou numa etiqueta, com o tom), uma linha embaixo da outra. -->
<script lang="ts">
  import Chip from "../../comum/Chip.svelte";
  import type { TomChip } from "../../comum/tipos";
  interface Props { fatos: readonly (readonly [string, string, TomChip?])[]; celular?: boolean; estreito?: boolean }
  let { fatos, celular = false, estreito = false }: Props = $props();
</script>

<dl class="fatos" class:celular class:estreito>
  {#each fatos as f, i (i)}<div><dt>{f[0]}</dt><dd>{#if f[2]}<Chip tom={f[2]}>{f[1]}</Chip>{:else}{f[1]}{/if}</dd></div>{/each}
</dl>

<style>
  .fatos { margin: 0; }
  div { display: grid; grid-template-columns: 105px minmax(0, 1fr); gap: 10px; padding: 7px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; line-height: 1.35; }
  div:first-child { border-top: 0; }
  .estreito div { grid-template-columns: 48px minmax(0, 1fr); }
  .celular div { padding: 6px 0; font-size: 12.5px; }
  dt { color: var(--sv-suave); }
  dd { margin: 0; font-weight: 700; color: var(--sv-titulo); overflow-wrap: anywhere; }
</style>
