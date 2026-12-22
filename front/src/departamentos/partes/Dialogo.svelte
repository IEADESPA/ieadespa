<!-- A janela por cima da tela (r39Dialogo): o título, o conteúdo e os botões. Esc e o fundo fecham; o foco fica dentro e volta para onde estava. -->
<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  let { titulo, onfechar, children, botoes }: { titulo: string; onfechar: () => void; children: Snippet; botoes: Snippet } = $props();
  let janela: HTMLDialogElement | undefined = $state();
  onMount(() => { janela?.showModal(); });
</script>

<dialog bind:this={janela} aria-label={titulo} oncancel={(e) => { e.preventDefault(); onfechar(); }} onclick={(e) => { if (e.target === janela) onfechar(); }}>
  <div class="dentro">
    <h2>{titulo}</h2>
    {@render children()}
    <div class="botoes">{@render botoes()}</div>
  </div>
</dialog>

<style>
  dialog { width: min(540px, calc(100vw - 28px)); max-height: calc(100dvh - 28px); overflow: auto; padding: 0; border: 0; border-radius: 16px; background: var(--sv-sup); color: var(--sv-texto); box-shadow: 0 20px 50px rgba(10, 35, 66, .3); }
  dialog::backdrop { background: rgba(10, 35, 66, .45); }
  .dentro { display: flex; flex-direction: column; gap: 14px; padding: 22px; }
  h2 { font-size: 18px; font-weight: 700; color: var(--sv-titulo); }
  .botoes { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
  @media (max-width: 640px) { .dentro { padding: 16px; } .botoes > :global(.b) { flex: 1; } }
</style>
