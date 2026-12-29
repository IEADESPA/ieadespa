<!-- A caixa do resultado (r31Caixa): o ✓ verde e "Assinado" / "Este termo é verdadeiro", com a linha de baixo. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";

  interface Props { titulo: string; sub: string }
  let { titulo, sub }: Props = $props();
</script>

<div class="caixa" role="status">
  <span class="ok" aria-hidden="true"><Icone nome="check" tam={18} traco={3} /></span>
  <div class="txt"><strong>{titulo}</strong><span>{sub}</span></div>
</div>

<style>
  .caixa { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 14px; background: var(--sv-ok-caixa); border: 1px solid var(--sv-ok-borda); flex: none; }
  .ok { width: 32px; height: 32px; border-radius: 16px; flex: none; background: var(--sv-ok); color: #FFFFFF; display: flex; align-items: center; justify-content: center; }
  .txt { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
  strong { font-size: 16px; font-weight: 800; color: var(--sv-titulo); }
  span { font-size: 12.5px; color: var(--sv-texto); }
</style>
