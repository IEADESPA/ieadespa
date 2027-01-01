<!-- De onde vem o número (r39Orig): do cadastro, do mês anterior, a soma, dos domingos ou pela regra. `curta`: só o ícone (ao lado do campo). -->
<script lang="ts" module>
  export type Origem = "cad" | "ant" | "soma" | "dom" | "calc";
  const O = { cad: ["do cadastro", "cadeado", "azul"], ant: ["do mês anterior", "relogio", "ouro"], soma: ["soma", "mais", "verde"], dom: ["dos domingos", "calendario", "verde"], calc: ["pela regra", "cadeado", "roxo"] } as const;
</script>
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import Etiqueta from "./Etiqueta.svelte";
  let { de, curta = false }: { de: Origem; curta?: boolean } = $props();
  const o = $derived(O[de]);
</script>

<span class="or" class:curta title={o[0]}><Etiqueta tom={o[2]}><Icone nome={o[1]} tam={11} traco={2.4} />{#if curta}<span class="sv-escondido">{o[0]}</span>{:else}{o[0]}{/if}</Etiqueta></span>

<style>
  .or { display: inline-flex; flex: none; }
  .or :global(.et) { font-size: 11px; padding: 3px 7px; }
  .curta :global(.et) { padding: 3px 6px; }
</style>
