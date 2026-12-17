<!-- A escolha de um entre poucos, em botões lado a lado (r33Esc): "A hora", "O dia", "O tipo de um domingo", "Não fazer aqui". O escolhido fica
     dourado com o ✓. Teclado: as setas trocam (radiogroup). -->
<script lang="ts" generics="V extends string">
  import Icone from "../../comum/Icone.svelte";

  interface Props { rotulo: string; opcoes: readonly { readonly valor: V; readonly rotulo: string }[]; valor: V | null; onescolher: (v: V) => void }
  let { rotulo, opcoes, valor, onescolher }: Props = $props();

  function teclado(ev: KeyboardEvent, i: number) {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    const prox = opcoes[(i + (ev.key === "ArrowRight" ? 1 : opcoes.length - 1)) % opcoes.length];
    if (prox) onescolher(prox.valor);
    const pai = (ev.currentTarget as HTMLElement).parentElement;
    queueMicrotask(() => pai?.querySelector<HTMLElement>("[aria-checked='true']")?.focus());
  }
</script>

<div class="esc" role="radiogroup" aria-label={rotulo}>
  {#each opcoes as o, i (o.valor)}
    <button type="button" role="radio" aria-checked={o.valor === valor} tabindex={o.valor === valor || (valor === null && i === 0) ? 0 : -1}
      class:sel={o.valor === valor} onclick={() => onescolher(o.valor)} onkeydown={(e) => teclado(e, i)}>
      {#if o.valor === valor}<Icone nome="check" tam={14} traco={2.6} />{/if}{o.rotulo}
    </button>
  {/each}
</div>

<style>
  .esc { display: flex; gap: 6px; flex-wrap: wrap; }
  button { font: inherit; height: 34px; padding: 0 12px; border-radius: 9px; display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; border: 1px solid var(--sv-campo-borda);
    color: var(--sv-texto); background: var(--sv-sup); cursor: pointer; }
  button.sel { background: #FFF8E1; border: 2px solid #FFB800; color: var(--sv-titulo); padding: 0 11px; }
  button.sel :global(svg) { color: #8A5A00; }
  button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  @media (max-width: 640px) { button { height: 40px; } }
</style>
