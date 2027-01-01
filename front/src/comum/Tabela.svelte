<!-- A tabela do desenho (r40Tab): a caixa branca, a faixa cinza do cabeçalho e as linhas de altura certa. A tela põe os <tr> com as células; a primeira célula
     sai em destaque. `larguras`: uma por coluna ("33%", "118px"; vazia = o que sobrar). -->
<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props { cab: readonly string[]; larguras: readonly string[]; alt?: number; rotulo: string; children: Snippet }
  let { cab, larguras, alt = 43, rotulo, children }: Props = $props();
</script>

<div class="caixa" style:--alt="{alt}px">
  <table aria-label={rotulo}>
    <colgroup>{#each larguras as l, i (i)}<col style:width={l || undefined} />{/each}</colgroup>
    <thead><tr>{#each cab as c, i (i)}<th scope="col">{#if c}{c}{:else}<span class="sv-escondido">O que fazer</span>{/if}</th>{/each}</tr></thead>
    <tbody>{@render children()}</tbody>
  </table>
</div>

<style>
  .caixa { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 13.5px; line-height: 1.25; color: var(--sv-texto); }
  th { height: 36px; padding: 0 5px; text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  table :global(td) { height: var(--alt); padding: 2px 5px; border-top: 1px solid var(--sv-linha); overflow-wrap: anywhere; }
  table :global(td:first-child) { font-weight: 600; color: var(--sv-titulo); }
  th:first-child, table :global(td:first-child) { padding-left: 14px; }
  th:last-child, table :global(td:last-child) { padding-right: 14px; }
  table :global(td small) { display: block; font-size: 11.5px; font-weight: 400; color: var(--sv-suave); }
  table :global(td .sigla) { font-size: 12px; font-weight: 400; color: var(--sv-suave); }
</style>
