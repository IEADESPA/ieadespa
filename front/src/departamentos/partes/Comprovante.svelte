<!-- Um comprovante anexado (r39Comp): o nome do arquivo, o valor e o dia, e o "Ver", que abre a foto noutra aba. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { emReais } from "../../financeiro/lancamentos";
  import { quando } from "../relatorio";
  import { verFoto } from "../acoes";
  import type { ComprovanteDoMes } from "../tipos";
  let { c, parte }: { c: ComprovanteDoMes; parte: number | null } = $props();
  const nota = $derived(c.situacao === "NAO_BATE" ? `não bateu: na foto, ${emReais(c.valorVisto)}` : `${emReais(c.valor ?? parte)} · ${quando(c.enviadoEm).slice(0, 5)}${c.situacao === "CONFERIDO" ? " · conferido" : ""}`);
</script>

<div class="comp" class:ruim={c.situacao === "NAO_BATE"}>
  <span class="ic"><Icone nome="recibo" tam={18} traco={1.9} /></span>
  <span class="tx"><strong>{c.arquivo}</strong><small>{nota}</small></span>
  <button type="button" aria-label="Ver o comprovante {c.arquivo}" onclick={() => void verFoto(c.id)}>Ver</button>
</div>

<style>
  .comp { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 4px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); min-width: 0; }
  .ruim { border-color: var(--sv-atr); }
  .ic { width: 36px; height: 36px; border-radius: 8px; background: var(--dep-azul-fundo); color: var(--dep-azul); display: flex; align-items: center; justify-content: center; flex: none; }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  strong { font-size: 13px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; line-height: 1.25; }
  small { font-size: 12px; color: var(--sv-suave); }
  button { flex: none; min-width: 44px; min-height: 36px; border: 0; background: transparent; cursor: pointer; font-size: 13px; font-weight: 700; color: var(--sv-link); }
</style>
