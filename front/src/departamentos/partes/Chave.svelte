<!-- A chave de ligar e desligar (r38Chave) com o rótulo ao lado. -->
<script lang="ts">
  let { ligada, rotulo, desligado = false, onmudar }: { ligada: boolean; rotulo: string; desligado?: boolean; onmudar: (v: boolean) => void } = $props();
</script>

<button type="button" role="switch" aria-checked={ligada} disabled={desligado} onclick={() => onmudar(!ligada)}><span class="trilho"><span class="bola"></span></span>{rotulo}</button>

<style>
  button { display: inline-flex; align-items: center; gap: 7px; min-height: 28px; border: 0; padding: 0; background: transparent; cursor: pointer; font-size: 12px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; position: relative; }
  button:disabled { cursor: default; }
  @media (pointer: coarse) { button::after { content: ""; position: absolute; inset: -8px 0; } }
  .trilho { width: 38px; height: 22px; border-radius: 11px; background: var(--sv-campo-borda); padding: 2px; transition: background-color .15s ease; }
  .bola { display: block; width: 18px; height: 18px; border-radius: 9px; background: #FFFFFF; transition: transform .15s ease; }
  [aria-checked="true"] .trilho { background: #0F766E; }
  [aria-checked="true"] .bola { transform: translateX(16px); }
</style>
