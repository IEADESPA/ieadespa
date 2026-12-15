<!-- A régua das folhas (r28Regua, a chegada do lote com os números pulados): em ordem, o que veio (verde), o pulado (vermelho) e o que veio fora do
     pedido (azul); em cima, a chave do pedido e o "fora do pedido"; embaixo, a folha de cada ponta. -->
<script lang="ts">
  import { numero } from "../../../comum/formato";
  import { blocoDe, type Trecho } from "../../lotes";
  import type { Faixa } from "../../tipos";

  interface Props { trechos: readonly Trecho[]; pedido: Faixa; celular: boolean }
  let { trechos, pedido, celular }: Props = $props();

  // os grupos da chave de cima: os trechos seguidos do pedido (veio e pulado) e os de fora
  const grupos = $derived.by(() => {
    const g: { fora: boolean; n: number }[] = [];
    for (const t of trechos) {
      const fora = t.tipo === "fora", u = g[g.length - 1];
      if (u && u.fora === fora) u.n++;
      else g.push({ fora, n: 1 });
    }
    return g;
  });
  const blocos = (t: Trecho): string => {
    const a = blocoDe(t.primeiraFolha), b = blocoDe(t.ultimaFolha);
    return `${celular ? "" : "blocos "}${a === b ? numero(a) : `${numero(a)} a ${numero(b)}`}`;
  };
  const marcas = $derived.by(() => {
    const [primeiro] = trechos;
    return primeiro ? [primeiro.primeiraFolha, ...trechos.map((t) => t.ultimaFolha)] : [];
  });
</script>

<div class="regua" class:cel={celular} role="img" aria-label={trechos.map((t) => `${t.tipo === "pulado" ? "pulados" : t.tipo === "fora" ? "veio fora do pedido" : "veio"}: ${numero(t.primeiraFolha)} a ${numero(t.ultimaFolha)}`).join("; ")}>
  <div class="chave">{#each grupos as g, i (i)}<span class:pedido={!g.fora} style:flex={g.n}></span>{/each}</div>
  <div class="rotulos">{#each grupos as g, i (i)}<span style:flex={g.n}>{g.fora ? "fora do pedido" : `o pedido: ${numero(pedido.primeiraFolha)} a ${numero(pedido.ultimaFolha)}`}</span>{/each}</div>
  <div class="trechos">
    {#each trechos as t, i (i)}
      <div class="t {t.tipo}"><strong>{t.tipo === "pulado" ? "pulados" : "veio"}</strong><span>{blocos(t)}</span></div>
    {/each}
  </div>
  <div class="marcas">{#each marcas as m, i (i)}<span>{numero(m)}</span>{/each}</div>
</div>

<style>
  .regua { display: flex; flex-direction: column; gap: 4px; --ok: #166534; --ok-f: #E4F5EA; --no: #B91C1C; --no-f: #FDE4E4; --fo: var(--sv-link); --fo-f: #E3ECFD; }
  :global(html[data-tema="escuro"]) .regua { --ok: #86EFAC; --ok-f: #14321F; --no: #FCA5A5; --no-f: #3A1414; --fo-f: #13294A; }
  .chave { display: flex; gap: 4px; }
  .chave span { height: 8px; }
  .chave span.pedido { border: 1.5px solid var(--sv-campo-borda); border-bottom: 0; border-radius: 6px 6px 0 0; }
  .rotulos { display: flex; gap: 4px; margin-top: -2px; font-size: 11.5px; color: var(--sv-suave); }
  .rotulos span { text-align: center; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .trechos { display: flex; gap: 4px; }
  .t { flex: 1; min-width: 0; height: 46px; border-radius: 8px; border: 1.5px solid; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.15; }
  .cel .t { height: 40px; }
  .t strong { font-size: 12.5px; white-space: nowrap; }
  .cel .t strong { font-size: 11.5px; }
  .t span { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; padding: 0 4px; font-variant-numeric: tabular-nums; }
  .t.veio { color: var(--ok); background: var(--ok-f); border-color: var(--ok); }
  .t.pulado { color: var(--no); background: var(--no-f); border-color: var(--no); }
  .t.fora { color: var(--fo); background: var(--fo-f); border-color: var(--fo); }
  .marcas { display: flex; justify-content: space-between; font-size: 11px; color: var(--sv-suave); font-variant-numeric: tabular-nums; }
</style>
