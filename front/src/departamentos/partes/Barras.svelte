<!-- As barras simples (r39Barras): uma cor só, sem legenda; o número ao lado de cada uma. -->
<script lang="ts">
  let { itens }: { itens: readonly { readonly rotulo: string; readonly valor: number; readonly nota?: string }[] } = $props();
  const max = $derived(Math.max(1, ...itens.map((x) => x.valor)));
</script>

<ul>
  {#each itens as x (x.rotulo)}<li><span class="rot">{x.rotulo}</span><span class="linha"><span class="barra" style:width="{(x.valor / max) * 78}%" aria-hidden="true"></span><strong>{x.valor.toLocaleString("pt-BR")}</strong>{#if x.nota}<small>{x.nota}</small>{/if}</span></li>{/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  li { display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 10px; align-items: center; min-height: 20px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; line-height: 1.25; }
  .linha { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 20px; border-left: 1px solid var(--sv-borda); }
  .barra { height: 12px; background: var(--sv-mod); border-radius: 0 4px 4px 0; flex: none; min-width: 0; }
  strong { font-size: 12.5px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  small { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
</style>
