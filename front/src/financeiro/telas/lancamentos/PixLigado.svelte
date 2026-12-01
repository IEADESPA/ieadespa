<!-- O chip "Pix ligado" (r23Ligado do desenho, usado no r24): o cadeado e o texto, na cor do Financeiro. A folha veio de um dízimo por Pix ligado
     ao recibo de papel: o nome e o valor vieram sozinhos. -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";
</script>

<span class="pix-ligado"><Icone nome="cadeado" tam={11} traco={2.4} />Pix ligado</span>

<style>
  .pix-ligado {
    display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border-radius: 10px; font-size: 11px; font-weight: 700; white-space: nowrap; flex: none;
    background: var(--sv-mod-fundo); color: var(--fin-forte);
  }
</style>
