<!-- A lista "o que acontece" dos cartões de Fichas repetidas (r37-repetidas, o r28Vai do desenho): o ícone no quadrinho azul e o texto, uma linha embaixo da
     outra. Usada em "Desfazer a junção" e em "Marcar duas fichas". -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";

  interface Props { itens: readonly { readonly icone: string; readonly texto: string }[]; celular?: boolean }
  let { itens, celular = false }: Props = $props();
</script>

<ul class="vai" class:celular>
  {#each itens as x, i (i)}
    <li><span class="ic"><Icone nome={x.icone} tam={15} traco={2} /></span><span class="t">{x.texto}</span></li>
  {/each}
</ul>

<style>
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .ic { width: 26px; height: 26px; border-radius: 8px; flex: none; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; }
  .t { flex: 1; min-width: 0; font-size: 13px; line-height: 1.35; color: var(--sv-texto); padding-top: 3px; }
  .celular li { padding: 6px 0; }
  .celular .t { font-size: 12.5px; }
</style>
