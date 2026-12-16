<!-- A bolinha de um passo (o r27Bola do desenho): feito (verde), agora (ouro) e depois (só o contorno), sempre com o número. Nos cartões do mês,
     no alto, o feito leva o ✓ no lugar do número (o r27Check): `marca`. -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";

  interface Props { n: number; estado: "ok" | "agora" | "depois"; tam?: number; marca?: boolean }
  let { n, estado, tam = 26, marca = false }: Props = $props();
</script>

<span class="bola {estado}" style:--t="{tam}px" style:--f="{tam > 24 ? 13 : 12}px" aria-hidden="true">
  {#if estado === "ok" && marca}<Icone nome="check" tam={Math.round(tam * 0.6)} traco={3} />{:else}{n}{/if}
</span>

<style>
  .bola { width: var(--t); height: var(--t); border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: var(--f); font-weight: 800; }
  .ok { background: #166534; color: #FFFFFF; }
  .agora { background: #FFB800; color: #0A2342; }
  .depois { border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); }
  :global(html[data-tema="escuro"]) .ok { background: #86EFAC; color: #0B1F3A; }
</style>
