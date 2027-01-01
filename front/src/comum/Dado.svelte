<!-- Uma linha "rótulo | valor" dos cartões da ficha (o valor em negrito; a nota e a ação à direita). -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Valor from "./Valor.svelte";

  interface Props { rotulo: string; valor?: string | null; nota?: string; vazio?: string; children?: Snippet; acao?: Snippet; sub?: string }
  let { rotulo, valor = null, nota, vazio = "—", children, acao, sub }: Props = $props();
</script>

<div class="dado">
  <span class="rot">{rotulo}</span>
  <div class="val">
    {#if children}{@render children()}{:else}<strong class:nada={!valor}><Valor texto={valor || vazio} /></strong>{#if nota}<span class="nota">{nota}</span>{/if}{/if}
    {#if sub}<span class="sub">{sub}</span>{/if}
  </div>
  {#if acao}<div class="acao">{@render acao()}</div>{/if}
</div>

<style>
  .dado { display: flex; align-items: center; gap: 12px; min-height: 50px; padding: 8px 0; border-top: 1px solid var(--sv-linha); }
  .rot { width: 140px; flex: none; font-size: 14px; color: var(--sv-suave); }
  .val { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  strong { font-size: 15px; font-weight: 700; color: var(--sv-titulo); overflow-wrap: anywhere; }
  .nada { font-weight: 500; color: var(--sv-suave); }
  .nota { font-size: 12.5px; color: var(--sv-suave); }
  .sub { font-size: 12.5px; color: var(--sv-suave); }
  .acao { flex: none; }
  /* no celular, a ação desce para a linha de baixo quando o valor ficaria com menos de 140 px (o nome da congregação ao lado do "Pedir
     transferência" quebrava letra a letra; o CPF mascarado partia ao meio: portão de 15/12, I-2 e M-2) */
  :global(:where(.sv.celular)) .dado { flex-wrap: wrap; gap: 4px 12px; }
  :global(:where(.sv.celular)) .rot { width: 110px; font-size: 13.5px; }
  :global(:where(.sv.celular)) .val { flex: 1 1 140px; }
  :global(:where(.sv.celular)) .acao { margin-left: auto; }
  /* no tablet com o menu aberto (#319), o rótulo em cima do valor */
  @media (min-width: 641px) { :global(:where(.sv.celular)) .rot { width: 100%; } }
</style>
