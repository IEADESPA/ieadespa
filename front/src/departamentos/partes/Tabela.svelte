<!-- As tabelas dos resultados: a primeira coluna é o nome, as outras são números; os grupos ("Departamentos", "Secretarias") e o total. No celular, os números rolam
     para o lado e o nome fica. -->
<script lang="ts" module>
  export interface LinhaDaTabela { readonly nome: string; readonly valores: readonly string[]; readonly grupo?: boolean; readonly abrir?: () => void }
</script>
<script lang="ts">
  let { rotulo, canto = "", colunas, linhas, total = null, forte = false }: { rotulo: string; canto?: string; colunas: readonly string[]; linhas: readonly LinhaDaTabela[]; total?: LinhaDaTabela | null; /** a última coluna em negrito */ forte?: boolean } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex — a caixa que rola precisa receber o foco do teclado -->
<div class="quadro" class:forte tabindex="0" role="region" aria-label={rotulo}>
  <table>
    <thead><tr><th scope="col">{#if canto}{canto}{:else}<span class="sv-escondido">Nome</span>{/if}</th>{#each colunas as c (c)}<th scope="col">{c}</th>{/each}</tr></thead>
    <tbody>
      {#each linhas as l (l.nome)}
        {#if l.grupo}<tr class="grupo"><th scope="colgroup" colspan={colunas.length + 1}>{l.nome}</th></tr>
        {:else}<tr><th scope="row">{#if l.abrir}<button type="button" onclick={l.abrir}>{l.nome}</button>{:else}{l.nome}{/if}</th>{#each l.valores as v, i (i)}<td>{v}</td>{/each}</tr>{/if}
      {/each}
    </tbody>
    {#if total}<tfoot><tr><th scope="row">{total.nome}</th>{#each total.valores as v, i (i)}<td>{v}</td>{/each}</tr></tfoot>{/if}
  </table>
</div>

<style>
  .quadro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow-x: auto; min-width: 0; }
  table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; color: var(--sv-texto); }
  th, td { padding: 4px 9px; height: 28px; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th:first-child { text-align: left; padding-left: 14px; position: sticky; left: 0; background: var(--sv-sup); }
  thead th, thead th:first-child { height: 35px; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  /* no notebook, o título comprido quebra em duas linhas antes de a tabela rolar */
  @media (min-width: 700px) { thead th { white-space: normal; } }
  tbody th { font-weight: 600; color: var(--sv-titulo); }
  tbody tr > * { border-top: 1px solid var(--sv-linha); }
  .grupo th { font-weight: 800; color: var(--sv-suave); font-size: 12.5px; }
  tfoot th, tfoot td, tfoot th:first-child { border-top: 1px solid var(--sv-borda); background: var(--sv-fundo); font-weight: 800; color: var(--sv-titulo); }
  th:last-child, td:last-child { padding-right: 14px; }
  .forte td:last-child { font-weight: 800; color: var(--sv-titulo); }
  button { border: 0; background: transparent; padding: 0; font-weight: 600; color: var(--sv-link); cursor: pointer; text-align: left; }
</style>
