<!-- Um passo numerado da Tesouraria Geral (o r27Passo): a bolinha, o título e a linha de baixo, o que vai à direita e o corpo com a conta. O de
     agora tem a borda de ouro. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Bola from "./Bola.svelte";

  interface Props { n: number; estado: "ok" | "agora" | "depois"; titulo: string; sub?: string; dir?: Snippet; children?: Snippet }
  let { n, estado, titulo, sub = "", dir, children }: Props = $props();
</script>

<section class="passo" class:agora={estado === "agora"} aria-label="{n}. {titulo}">
  <div class="topo">
    <Bola {n} {estado} />
    <div class="txt"><h2>{titulo}</h2>{#if sub}<p>{sub}</p>{/if}</div>
    {#if dir}{@render dir()}{/if}
  </div>
  {#if children}{@render children()}{/if}
</section>

<style>
  .passo { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 9px 14px 10px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .passo.agora { border-color: #FFB800; box-shadow: 0 0 0 1px #FFB800; }
  .topo { display: flex; align-items: center; gap: 10px; }
  .txt { flex: 1; min-width: 0; line-height: 1.25; }
  h2 { font-size: 14.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
