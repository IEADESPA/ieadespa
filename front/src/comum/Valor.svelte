<!-- O valor de um campo por escrito. O e-mail que não cabe numa linha quebra depois do "@", não no meio da palavra (#319). No celular, como sempre foi. -->
<script lang="ts">
  let { texto }: { texto: string } = $props();
  const partes = $derived(texto.split("@"));
</script>

{#each partes as p, i (i)}{#if i}@<wbr />{/if}{p}{/each}

<style>
  @media (max-width: 640px) { wbr { display: none; } }
</style>
