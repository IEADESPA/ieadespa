<!-- Um passo numerado (r27Passo do desenho): a bola com o número, o título, a linha de baixo e o conteúdo. O de agora tem a borda dourada. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props { n: number; titulo: string; sub?: string; agora?: boolean; acima?: boolean; children: Snippet }
  let { n, titulo, sub = "", agora = false, acima = false, children }: Props = $props();
</script>

<section class="passo" class:agora class:acima>
  <div class="topo"><span class="bola">{n}</span><span class="tit"><strong>{titulo}</strong>{#if sub}<small>{sub}</small>{/if}</span></div>
  {@render children()}
</section>

<style>
  .passo { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 10px 14px 12px; border: 1px solid var(--sv-borda); border-radius: 14px; background: var(--sv-sup); }
  .passo.agora { border-color: var(--sv-ouro); box-shadow: 0 0 0 1px var(--sv-ouro); }
  /* o passo com uma lista que abre por cima do de baixo (a cidade) */
  .acima { position: relative; z-index: 3; }
  .topo { display: flex; align-items: center; gap: 10px; }
  .bola { width: 26px; height: 26px; border-radius: 13px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; background: #166534; color: #FFFFFF; }
  .agora .bola { background: var(--sv-ouro); color: #0A2342; }
  .tit { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
</style>
