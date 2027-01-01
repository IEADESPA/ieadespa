<!-- O nome de um grupo de cartões (r39Secao), com a barrinha na cor do módulo e uma nota à direita. -->
<script lang="ts">
  let { titulo, nota = "" }: { titulo: string; nota?: string } = $props();
</script>

<div class="secao"><span class="barra" aria-hidden="true"></span><div class="tit" role="heading" aria-level="2">{titulo}</div>{#if nota}<span class="nota">{nota}</span>{/if}</div>

<style>
  .secao { display: flex; align-items: center; gap: 10px; min-height: 22px; }
  .barra { width: 4px; height: 16px; border-radius: 2px; background: var(--sv-mod); flex: none; }
  .tit { flex: 1; min-width: 0; font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .nota { font-size: 12.5px; color: var(--sv-suave); }
</style>
