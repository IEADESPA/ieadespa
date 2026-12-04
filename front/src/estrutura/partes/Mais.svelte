<!-- O link curto do canto do cartão (r28Mais): "+ Acrescentar culto", "Pedir mudança", "Mudar ›", "Marcar ›". -->
<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props { onclick: () => void; rotulo?: string; children: Snippet }
  let { onclick, rotulo, children }: Props = $props();
</script>

<button type="button" class="mais" aria-label={rotulo} {onclick}>{@render children()}</button>

<style>
  .mais { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; background: transparent; border: 0; padding: 6px 2px; cursor: pointer; flex: none; }
  .mais:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 6px; }
  @media (hover: hover) { .mais:hover { text-decoration: underline; } }
</style>
