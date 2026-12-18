<!-- Os números do alto no celular (r29Nums / r32Num): caixinhas lado a lado, o número grande e o que ele conta embaixo ("9 áreas", "46 o próximo nº"). -->
<script lang="ts">
  interface Props { itens: readonly { readonly n: string | number; readonly rotulo: string }[] }
  let { itens }: Props = $props();
</script>

<div class="nums">
  {#each itens as x, i (i)}<div><strong>{typeof x.n === "number" ? x.n.toLocaleString("pt-BR") : x.n}</strong><small>{x.rotulo}</small></div>{/each}
</div>

<style>
  .nums { display: flex; gap: 8px; }
  .nums div { flex: 1; min-width: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 7px 10px; line-height: 1.2; display: flex; flex-direction: column; }
  .nums strong { font-size: 19px; color: var(--sv-titulo); }
  /* o rótulo quebra em vez de cortar com "…" (#163: a 360 px, "termos de 2026" e "não aceitos em 2025" não cabem numa linha) */
  .nums small { font-size: 11.5px; color: var(--sv-suave); line-height: 1.25; overflow-wrap: anywhere; }
</style>
