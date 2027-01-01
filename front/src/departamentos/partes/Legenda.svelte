<!-- As cores de um gráfico (r39Leg): 1 azul, 2 rosa, 3 cinza, sempre com o nome ao lado. -->
<script lang="ts">
  let { nomes }: { nomes: readonly string[] } = $props();
</script>

<ul>{#each nomes as nome, i (nome)}<li><span class="q q{i + 1}" aria-hidden="true"></span>{nome}</li>{/each}</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; }
  li { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--sv-texto); }
  .q { width: 10px; height: 10px; border-radius: 3px; flex: none; }
  .q1 { background: var(--dep-g1); } .q2 { background: var(--dep-g2); } .q3 { background: var(--dep-g3); }
</style>
