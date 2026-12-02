<!-- A bolinha de um passo (o r27Bola e o r27Check do desenho): feito (verde, com o ✓), agora (ouro, com o número) e depois (só o contorno). -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";

  interface Props { n: number; estado: "ok" | "agora" | "depois"; tam?: number }
  let { n, estado, tam = 26 }: Props = $props();
</script>

<span class="bola {estado}" style:--t="{tam}px" aria-hidden="true">
  {#if estado === "ok"}<Icone nome="check" tam={Math.round(tam * 0.6)} traco={3} />{:else}{n}{/if}
</span>

<style>
  .bola { width: var(--t); height: var(--t); border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 800; }
  .ok { background: #166534; color: #FFFFFF; }
  .agora { background: #FFB800; color: #0A2342; }
  .depois { border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); }
  :global(html[data-tema="escuro"]) .ok { background: #86EFAC; color: #0B1F3A; }
</style>
