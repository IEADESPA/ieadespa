<!-- A marca de um dos 8 (r39Sigla): as letras dele num quadrado na cor do módulo. -->
<script lang="ts">
  import { marca } from "../painel";
  let { sigla, tam = 34 }: { sigla: string; tam?: number } = $props();
</script>

<span class="sigla" style:width="{tam}px" style:height="{tam}px" style:font-size="{tam > 30 ? 10.5 : 9.5}px" aria-hidden="true">{marca(sigla)}</span>

<style>
  .sigla { border-radius: 9px; flex: none; background: var(--dep-marca-fundo, var(--sv-mod-fundo)); color: var(--dep-marca, var(--sv-mod)); display: flex; align-items: center; justify-content: center; font-weight: 800; letter-spacing: -.02em; }
</style>
