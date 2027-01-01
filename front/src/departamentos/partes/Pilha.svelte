<!-- As barras empilhadas (r39Pilha): de que se faz o total de cada linha; as partes separadas por 2 px, a cor nunca sozinha (a legenda e o nome falado). -->
<script lang="ts">
  import Legenda from "./Legenda.svelte";
  let { nomes, itens }: { nomes: readonly string[]; itens: readonly { readonly rotulo: string; readonly partes: readonly number[] }[] } = $props();
  const total = (p: readonly number[]) => p.reduce((s, v) => s + v, 0), n = (v: number) => v.toLocaleString("pt-BR");
  const max = $derived(Math.max(1, ...itens.map((x) => total(x.partes))));
</script>

<Legenda {nomes} />
<ul>
  {#each itens as x (x.rotulo)}
    <li><span class="rot">{x.rotulo}</span>
      <span class="linha"><span class="barra" style:--parte={total(x.partes) / max} aria-hidden="true">{#each x.partes as p, i (i)}{#if p}<span class="p{i + 1}" style:flex-grow={p} title="{nomes[i]}: {n(p)}"></span>{/if}{/each}</span>
        <strong>{n(total(x.partes))}</strong><span class="sv-escondido"> ({x.partes.map((p, i) => `${nomes[i]}: ${n(p)}`).join(", ")})</span></span></li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li { display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 4px; align-items: center; min-height: 20px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; line-height: 1.25; }
  .linha { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 20px; border-left: 1px solid var(--sv-borda); }
  .barra { height: 14px; display: flex; gap: 2px; min-width: 0; border-radius: 0 4px 4px 0; overflow: hidden; flex: none; width: calc((100% - 52px) * var(--parte)); }
  .barra span { min-width: 3px; flex-basis: 0; }
  .p1 { background: var(--dep-g1); } .p2 { background: var(--dep-g2); } .p3 { background: var(--dep-g3); }
  strong { font-size: 12.5px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
</style>
