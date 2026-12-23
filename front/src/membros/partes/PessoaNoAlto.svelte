<!-- A pessoa de quem a tela trata, no alto (r28Quem do desenho): o círculo, o nome, a linha de baixo e, no notebook, a etiqueta da situação. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Avatar from "../../comum/Avatar.svelte";

  interface Props { nome: string; sub: string; cor: string; celular: boolean; children?: Snippet }
  let { nome, sub, cor, celular, children }: Props = $props();
</script>

<div class="pessoa" class:celular>
  <Avatar {nome} tam={celular ? 32 : 36} {cor} />
  <span class="tit"><strong>{nome}</strong><small>{sub}</small></span>
  {#if !celular && children}{@render children()}{/if}
</div>

<style>
  .pessoa { display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 4px 14px; border: 1px solid var(--sv-borda); border-radius: 14px; background: var(--sv-sup); }
  .celular { min-height: 50px; padding: 4px 12px; }
  .tit { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
  .celular small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
