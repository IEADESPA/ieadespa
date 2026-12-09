<!-- Os fatos de um termo, rótulo e valor em linhas (r31Fatos): "O cargo", "Mandato", "Deu a posse", "Depois"... -->
<script lang="ts">
  interface Props { linhas: readonly (readonly [string, string])[]; celular?: boolean }
  let { linhas, celular = false }: Props = $props();
</script>

<dl class="fatos" class:celular>
  <!-- pela posição: dois fatos podem ter o mesmo rótulo ("Quem mudou o endereço": duas mudanças no mesmo dia) -->
  {#each linhas as [rotulo, valor], i (i)}
    <div><dt>{rotulo}</dt><dd>{valor}</dd></div>
  {/each}
</dl>

<style>
  .fatos { display: flex; flex-direction: column; margin: 0; }
  .fatos div { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
  .celular div { grid-template-columns: 96px minmax(0, 1fr); padding: 5px 0; }
  .fatos div + div { border-top: 1px solid var(--sv-linha); }
  dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.4; min-width: 0; overflow-wrap: anywhere; }
</style>
