<!-- A etiqueta do grau de parentesco (r41-familia): "casal" no cônjuge, "1º grau" e "2º grau"; o vínculo criado à mão, sem grau, fica sem etiqueta.
     A mesma na lista das Configurações e na ficha da pessoa. -->
<script lang="ts">
  import Chip from "./Chip.svelte";

  interface Props { codigo: string; grau: number | null }
  let { codigo, grau }: Props = $props();
</script>

{#if codigo === "CONJUGE"}<Chip tom="ok">casal</Chip>{:else if grau}<Chip tom={grau === 1 ? "info" : "pendente"}>{grau}º grau</Chip>{/if}
