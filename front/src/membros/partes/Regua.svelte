<!-- A RÉGUA DO QUE FICA GUARDADO (r29-guardado): a saída, os 30 dias, 1 ano e o que fica depois (o nome e a matrícula). No notebook, quatro cartões; no celular, uma linha de cima para baixo. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import type { ParteDaRegua } from "../guardado";

  interface Props { partes: readonly ParteDaRegua[]; celular: boolean }
  let { partes, celular }: Props = $props();
</script>

{#snippet itens(p: ParteDaRegua)}
  <ul class="itens" aria-label={p.sai ? "É apagado" : "Fica"}>{#each p.itens as t (t)}<li class:sai={p.sai}>{#if p.sai}<Icone nome="fechar" tam={11} traco={2.4} />{/if}{t}</li>{/each}</ul>
{/snippet}

<div class="regua" class:celular>
  {#each partes as p (p.titulo)}
    {#if celular}
      <section class="parte"><span class="trilho" aria-hidden="true"><i class={p.tom}></i></span>
        <div class="dentro"><h2><strong>{p.titulo}</strong> <span>· {p.quando}</span></h2>{@render itens(p)}</div></section>
    {:else}
      <section class="cartao {p.tom}"><h2><strong>{p.titulo}</strong></h2><b>{p.quando}</b><p>{p.texto}</p>{@render itens(p)}</section>
    {/if}
  {/each}
</div>

<style>
  .regua { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  .regua.celular { display: flex; flex-direction: column; gap: 0; }
  h2 { margin: 0; font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .cartao { display: flex; flex-direction: column; gap: 7px; min-width: 0; padding: 11px 13px; border: 1px solid var(--sv-borda); border-top-width: 4px; border-radius: 14px; background: var(--sv-sup); }
  .cartao.azul { border-top-color: var(--sv-mod); } .cartao.ouro { border-top-color: var(--sv-ouro); } .cartao.verde { border-top-color: #166534; }
  .cartao b { font-size: 12.5px; font-weight: 700; color: var(--sv-texto); }
  .cartao p { margin: 0; min-height: 32px; font-size: 12px; line-height: 1.35; color: var(--sv-suave); }
  .itens { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 5px; }
  li { display: inline-flex; align-items: center; gap: 5px; min-height: 24px; padding: 2px 9px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-fundo); font-size: 12px; font-weight: 600; line-height: 1.3; color: var(--sv-titulo); }
  li.sai { color: var(--sv-suave); }
  .parte { display: flex; gap: 10px; }
  .trilho { flex: none; width: 14px; display: flex; flex-direction: column; align-items: center; }
  .trilho i { flex: none; width: 12px; height: 12px; margin-top: 4px; border-radius: 6px; }
  .trilho i.azul { background: var(--sv-mod); } .trilho i.ouro { background: var(--sv-ouro); } .trilho i.verde { background: #166534; }
  .parte:not(:last-child) .trilho::after { content: ""; flex: 1; width: 2px; background: var(--sv-borda); }
  .dentro { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; padding-bottom: 10px; }
  .dentro h2 { font-size: 13.5px; }
  .dentro h2 span { font-size: 12px; font-weight: 400; color: var(--sv-suave); }
</style>
