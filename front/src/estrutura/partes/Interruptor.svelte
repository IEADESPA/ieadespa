<!-- A chave de ligar e desligar (r35Chave), só o desenho: quem a usa põe o papel de "switch" no botão que a contém. -->
<script lang="ts">
  interface Props { ligado: boolean }
  let { ligado }: Props = $props();
</script>

<span class="chave" class:ligado aria-hidden="true"><span class="bola"></span></span>

<style>
  .chave { width: 38px; height: 22px; border-radius: 11px; flex: none; box-sizing: border-box; position: relative; display: inline-block;
    background: var(--sv-fundo); border: 1.5px solid var(--sv-campo-borda); transition: background-color .15s ease, border-color .15s ease; }
  .bola { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 8px; background: var(--sv-campo-borda); transition: transform .15s ease, background-color .15s ease; }
  .ligado { background: #15803D; border-color: #15803D; }
  .ligado .bola { background: #FFFFFF; transform: translateX(15px); }
  @media (prefers-reduced-motion: reduce) { .chave, .bola { transition: none; } }
</style>
