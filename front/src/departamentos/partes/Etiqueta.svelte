<!-- A etiqueta arredondada da r39 (a situação, a contagem, "a regra"): as cores são por tom, iguais em todo o módulo. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Tom } from "../relatorio";
  let { tom = "neutro", children }: { tom?: Tom; children: Snippet } = $props();
</script>

<span class="et {tom}">{@render children()}</span>

<style>
  .et { display: inline-flex; align-items: center; gap: 4px; flex: none; font-size: 12px; font-weight: 700; padding: 4px 9px; border-radius: 12px; white-space: nowrap; line-height: 1.3; }
  .azul { background: var(--dep-azul-fundo); color: var(--dep-azul); }
  .verde { background: var(--dep-verde-fundo); color: var(--dep-verde); }
  .ouro { background: var(--sv-pend-fundo); color: var(--sv-pend); }
  .verm { background: var(--sv-atr-fundo); color: var(--sv-atr); }
  .roxo { background: var(--sv-roxo-fundo); color: var(--sv-roxo); }
  .neutro { background: var(--sv-linha); color: var(--sv-suave); }
</style>
