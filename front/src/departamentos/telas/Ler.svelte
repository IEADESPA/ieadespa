<!-- O relatório só para ler (r39-chancelas): em construção na 2ª fatia. -->
<script lang="ts">
  import EmConstrucao from "../../comum/EmConstrucao.svelte";
  import type { RelatorioDoMes } from "../tipos";
  let { r }: { r: RelatorioDoMes; celular: boolean; ontitulo: (t: string) => void; onmudou: (r: RelatorioDoMes) => void } = $props();
</script>
<EmConstrucao titulo="Relatório de {r.departamento.sigla}" texto="Só leitura: a próxima parte." />
