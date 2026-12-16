<!-- A conta pronta do desenho (o r27Conta): cada linha com a operação (+, −, ×, =), o rótulo e o valor; o total (=) com o traço em cima. Uma linha
     pode trazer o campo em que se digita (a espécie contada na hora) no lugar do valor, ou um texto (o lote da gráfica: "200", "100 blocos";
     fraco = sem o negrito, como as faixas da chegada na r28). -->
<script lang="ts" module>
  import type { Snippet } from "svelte";
  export interface LinhaConta {
    readonly op: "" | "+" | "−" | "×" | "=";
    readonly rotulo: string;
    readonly valor?: number;
    readonly texto?: string;
    readonly fraco?: boolean;
    readonly campo?: Snippet;
    readonly forte?: boolean;
    readonly cor?: "ouro" | "verde";
  }
</script>

<script lang="ts">
  import { reais } from "../../lancamentos";

  interface Props { linhas: readonly LinhaConta[]; fs?: number; alt?: number }
  let { linhas, fs = 13, alt = 25 }: Props = $props();
  // "R$ 1.110,00"; o negativo com o sinal do desenho ("− R$ 380,00")
  const r = (v: number): string => (v < 0 ? `− R$ ${reais(-v)}` : `R$ ${reais(v)}`);
</script>

<div class="conta" style:--fs="{fs}px" style:--alt="{alt}px">
  {#each linhas as l, i (i)}
    <div class="linha" class:tot={l.op === "="} class:primeira={i === 0}>
      <span class="op">{l.op}</span>
      <span class="rot" class:forte={l.op === "=" || l.forte}>{l.rotulo}</span>
      {#if l.campo}{@render l.campo()}
      {:else if l.texto !== undefined}<span class="val" class:fraco={l.fraco}>{l.texto}</span>
      {:else if l.valor !== undefined}<span class="val {l.cor ?? ''}" class:neg={l.valor < 0} class:zero={l.valor === 0 && !l.cor}>{r(l.valor)}</span>{/if}
    </div>
  {/each}
</div>

<style>
  .conta { display: flex; flex-direction: column; }
  .linha { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; gap: 8px; align-items: center; min-height: var(--alt); border-top: 1px solid var(--sv-linha); font-size: var(--fs); }
  .linha.primeira { border-top: 0; }
  .linha.tot { border-top: 2px solid var(--sv-titulo); margin-top: 2px; }
  .op { font-weight: 800; color: var(--sv-suave); text-align: center; }
  .rot { min-width: 0; color: var(--sv-texto); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rot.forte { color: var(--sv-titulo); font-weight: 700; }
  .val { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 700; color: var(--sv-titulo); }
  .tot .val { font-size: calc(var(--fs) + 1px); }
  .val.zero { color: var(--sv-suave); }
  .val.fraco { font-weight: 400; color: var(--sv-texto); }
  .val.neg { color: #B91C1C; }
  .val.ouro { color: #8A5A00; }
  .val.verde { color: #166534; }
  :global(html[data-tema="escuro"]) .val.neg { color: #FCA5A5; }
  :global(html[data-tema="escuro"]) .val.ouro { color: #FCD34D; }
  :global(html[data-tema="escuro"]) .val.verde { color: #86EFAC; }
</style>
