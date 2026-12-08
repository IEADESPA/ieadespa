<!-- A etiqueta pequena do desenho (r18Etiq), nas quatro cores das rodadas 32 a 36: verde ("nas congregações"), azul ("veio da Geral"), ouro ("pedido: 20h")
     e roxo ("Só a Sede"); vermelho ("não aceito por ele", r35-guardados). -->
<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props { tom?: "verde" | "azul" | "ouro" | "roxo" | "verm"; children: Snippet }
  let { tom = "verde", children }: Props = $props();
</script>

<span class="etiq {tom}">{@render children()}</span>

<style>
  .etiq { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .verde { background: #DDF3EF; color: #0F766E; }
  .azul { background: #E3ECFD; color: #1D4ED8; }
  .ouro { background: #FFF4D1; color: #8A5A00; }
  .roxo { background: #EFE7FD; color: #6D28D9; }
  .verm { background: #FDE4E4; color: #B91C1C; }
</style>
