<!-- "O que vai acontecer" (r28Vai): cada linha com o ícone azul e o texto; o começo em negrito quando o desenho pede. -->
<script lang="ts">
  import Icone from "./Icone.svelte";

  interface Item { readonly icone: string; readonly forte?: string; readonly texto: string }
  interface Props { itens: readonly Item[]; celular?: boolean }
  let { itens, celular = false }: Props = $props();
</script>

<ul class="vai" class:celular>
  {#each itens as x, i (i)}
    <li><span class="ic" aria-hidden="true"><Icone nome={x.icone} tam={15} traco={2} /></span><span class="t">{#if x.forte}<strong>{x.forte}</strong>{" "}{/if}{x.texto}</span></li>
  {/each}
</ul>

<style>
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .celular li { padding: 6px 0; }
  /* ".vai li .ic": o módulo que tem a sua ".ic" (as despesas, verde) não passa por cima do azul do desenho */
  .vai li .ic { width: 26px; height: 26px; border-radius: 8px; flex: none; background: #E3ECFD; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .t { flex: 1; min-width: 0; font-size: 13px; line-height: 1.35; color: var(--sv-texto); padding-top: 3px; }
  .celular .t { font-size: 12.5px; }
  .t strong { color: var(--sv-titulo); }
</style>
