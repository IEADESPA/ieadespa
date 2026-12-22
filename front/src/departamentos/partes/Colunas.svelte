<!-- As colunas em pé: empilhadas (r39Colunas: para a Geral em azul embaixo, no local em rosa em cima) ou lado a lado (o mês e o de antes). Muitas rolam para o lado. -->
<script lang="ts">
  import Legenda from "./Legenda.svelte";
  interface Props { nomes: readonly string[]; itens: readonly { readonly nome: string; readonly valores: readonly number[]; readonly alto: string }[]; empilhadas?: boolean; texto: (v: number) => string }
  let { nomes, itens, empilhadas = false, texto }: Props = $props();
  const soma = (v: readonly number[]) => v.reduce((s, x) => s + x, 0);
  const max = $derived(Math.max(1, ...itens.map((x) => (empilhadas ? soma(x.valores) : Math.max(...x.valores)))));
</script>

<Legenda {nomes} />
<div class="rola"><ul class:empilhadas>
  {#each itens as x (x.nome)}
    <li><span class="torre" aria-hidden="true"><strong>{x.alto}</strong><span class="corpo" style:height="{((empilhadas ? soma(x.valores) : Math.max(...x.valores)) / max) * 116}px">{#each x.valores as v, i (i)}{#if v}<span class="v{i + 1}" style:flex-grow={empilhadas ? v : undefined} style:height={empilhadas ? undefined : `${(v / Math.max(...x.valores)) * 100}%`} title="{nomes[i]}: {texto(v)}"></span>{/if}{/each}</span></span>
      <span class="rot">{x.nome}</span><span class="sv-escondido">: {x.valores.map((v, i) => `${nomes[i]}, ${texto(v)}`).join("; ")}</span></li>
  {/each}
</ul></div>

<style>
  .rola { overflow-x: auto; margin-top: 8px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; min-width: min-content; }
  li { flex: 1 0 54px; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .torre { height: 138px; width: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 3px; border-bottom: 1px solid var(--sv-borda); }
  .corpo { display: flex; align-items: flex-end; justify-content: center; gap: 2px; width: 38px; }
  .corpo span { flex: 1 1 0; border-radius: 4px 4px 0 0; min-height: 2px; }
  .empilhadas .corpo { flex-direction: column-reverse; align-items: stretch; }
  .empilhadas .corpo span { flex-basis: 0; border-radius: 0; } .empilhadas .corpo span:last-child { border-radius: 4px 4px 0 0; }
  .v1 { background: var(--dep-g1); } .v2 { background: var(--dep-g2); }
  strong { font-size: 11.5px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rot { font-size: 12px; color: var(--sv-suave); text-align: center; line-height: 1.25; overflow-wrap: anywhere; padding: 0 3px; }
</style>
