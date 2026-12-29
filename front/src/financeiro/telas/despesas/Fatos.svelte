<!-- Os fatos de uma despesa (r31Fatos do desenho): o rótulo à esquerda, apagado, e o valor à direita, em negrito; uma linha entre eles. Usado na
     despesa aberta (Abrir), na fila da Tesouraria Geral e nas mudanças do valor do Presidente (Parâmetros). -->
<script lang="ts">
  interface Props { linhas: readonly (readonly [string, string])[]; celular: boolean }
  let { linhas, celular }: Props = $props();
</script>

<dl class="fatos" class:cel={celular}>{#each linhas as f, i (i)}<div class="f"><dt>{f[0]}</dt><dd>{f[1]}</dd></div>{/each}</dl>

<style>
  .fatos { display: flex; flex-direction: column; margin: 0; }
  .fatos .f { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
  .fatos.cel .f { grid-template-columns: 96px minmax(0, 1fr); padding: 5px 0; }
  .fatos .f + .f { border-top: 1px solid var(--sv-linha); }
  .fatos dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  .fatos dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.4; min-width: 0; }
</style>
