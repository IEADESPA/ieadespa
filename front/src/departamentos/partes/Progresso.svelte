<!-- Quantos dos relatórios já foram enviados (r39Prog): a barra e "30 de 45 enviados". -->
<script lang="ts">
  let { n, de, texto = "enviados" }: { n: number; de: number; texto?: string } = $props();
</script>

<div class="prog"><span class="trilho" aria-hidden="true"><span class="cheio" style:width="{de ? (n / de) * 100 : 0}%"></span></span><span class="tx"><strong>{n} de {de}</strong>{texto ? ` ${texto}` : ""}</span></div>

<style>
  .prog { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .trilho { height: 8px; border-radius: 4px; background: var(--sv-linha); overflow: hidden; }
  .cheio { display: block; height: 100%; background: var(--sv-mod); border-radius: 0 4px 4px 0; }
  .tx { font-size: 12.5px; color: var(--sv-suave); }
  strong { color: var(--sv-titulo); }
</style>
