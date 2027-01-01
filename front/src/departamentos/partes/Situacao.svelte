<!-- A etiqueta da situação de um relatório (r39Sit): "não começou", "rascunho", "enviado · na área", "a área preencheu", "para corrigir", "aceito"… -->
<script lang="ts">
  import { PREENCHEU, SITUACAO } from "../relatorio";
  import type { ItemDoPainel } from "../tipos";
  import Etiqueta from "./Etiqueta.svelte";
  let { i }: { i: Pick<ItemDoPainel, "comecou" | "situacao" | "naoBate" | "preenchidoPor" | "acoes"> } = $props();
  const e = $derived(!i.comecou ? { rotulo: "não começou", tom: "verm" as const } : i.acoes.includes("CORRIGIR_DINHEIRO") ? { rotulo: "para corrigir", tom: "verm" as const }
    : i.situacao === "NA_GERAL" && i.preenchidoPor && i.preenchidoPor !== "LOCAL" ? { rotulo: PREENCHEU[i.preenchidoPor], tom: "azul" as const } : SITUACAO[i.situacao]);
</script>

<Etiqueta tom={e.tom}>{e.rotulo}</Etiqueta>
