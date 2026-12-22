<!-- Os números do alto (r39Nums): o rótulo, o número grande e a nota. No notebook, até 4 lado a lado; no celular, 2 por linha. -->
<script lang="ts">
  export interface UmNumero { readonly rotulo: string; readonly valor: string; readonly nota?: string; readonly tom?: "ouro" | "verm" | "verde" | "" }
  let { itens, celular, colunas = 4 }: { itens: readonly UmNumero[]; celular: boolean; colunas?: number } = $props();
</script>

<div class="nums" style:--colunas={celular ? 2 : colunas}>
  {#each itens as x (x.rotulo)}<div class="num"><span class="rot">{x.rotulo}</span><strong class={x.tom ?? ""}>{x.valor}</strong>{#if x.nota}<small>{x.nota}</small>{/if}</div>{/each}
</div>

<style>
  .nums { display: grid; grid-template-columns: repeat(var(--colunas), minmax(0, 1fr)); gap: 10px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); padding: 10px 13px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .rot { font-size: 12.5px; color: var(--sv-suave); }
  strong { font-size: 19px; font-weight: 800; line-height: 1.3; color: var(--sv-titulo); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  small { font-size: 12.5px; color: var(--sv-suave); line-height: 1.35; overflow-wrap: anywhere; }
  .ouro { color: var(--sv-pend); } .verm { color: var(--sv-atr); } .verde { color: var(--sv-ok); }
  @media (max-width: 640px) { strong { font-size: 18px; } }
</style>
