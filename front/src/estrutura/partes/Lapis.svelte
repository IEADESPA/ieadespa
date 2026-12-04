<!-- O lápis do fim da linha (r32Lapis): muda o que a linha mostra. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";

  interface Props { rotulo: string; onclick: () => void }
  let { rotulo, onclick }: Props = $props();
</script>

<button type="button" class="lapis" aria-label={rotulo} title={rotulo} {onclick}><Icone nome="lapis" tam={15} traco={2} /></button>

<style>
  .lapis { width: 30px; height: 30px; border-radius: 8px; flex: none; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-icone, #5B6B82); display: flex;
    align-items: center; justify-content: center; cursor: pointer; padding: 0; }
  .lapis:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  @media (hover: hover) { .lapis:hover { background: var(--sv-linha); } }
</style>
