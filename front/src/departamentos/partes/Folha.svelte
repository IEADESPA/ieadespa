<!-- Um formulário curto (r39Dialogo e r39-campos-novo no celular): no notebook, a janela por cima; no celular, a tela inteira, com o título e o ← na barra do
     alto e o botão largo no fim. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { sobreposta } from "../../comum/tela.svelte";
  import Dialogo from "./Dialogo.svelte";
  let { titulo, tituloCelular, celular, onfechar, children, botoes }: { titulo: string; tituloCelular: string; celular: boolean; onfechar: () => void; children: Snippet; /** `cheio`: no celular */ botoes: Snippet<[boolean]> } = $props();
  $effect(() => {
    if (!celular) return undefined;
    sobreposta.titulo = tituloCelular; sobreposta.fechar = onfechar;
    return () => { sobreposta.titulo = null; sobreposta.fechar = null; };
  });
</script>

{#if celular}
  <section class="folha sem-pilulas" aria-label={titulo}>{@render children()}<div class="botoes">{@render botoes(true)}</div></section>
{:else}
  <Dialogo {titulo} {onfechar}>{@render children()}{#snippet botoes()}{@render acoes()}{/snippet}</Dialogo>
{/if}
{#snippet acoes()}{@render botoes(false)}{/snippet}

<style>
  .folha { display: flex; flex-direction: column; gap: 14px; }
  .botoes { display: flex; flex-direction: column-reverse; gap: 8px; }
  .botoes > :global(.b) { width: 100%; }
</style>
