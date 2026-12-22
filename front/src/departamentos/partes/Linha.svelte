<!-- A linha do mês a mês (r39Linha): a grade com três marcas, os pontos, e o número só no primeiro e no último (os outros, ao tocar). -->
<script lang="ts">
  import { marcas } from "../resultados";
  interface Props { nome: string; itens: readonly { readonly nome: string; readonly valor: number }[]; texto?: (v: number) => string; /** a marca da grade, curta */ marca?: (v: number) => string }
  let { nome, itens, texto = (v) => v.toLocaleString("pt-BR"), marca = texto }: Props = $props();
  const ALTO = 24, CHAO = 160, DIREITA = 26;
  let largura = $state(420);
  const grade = $derived(marcas(Math.max(0, ...itens.map((x) => x.valor)))), topo = $derived(grade.at(-1) ?? 1), esquerda = $derived(16 + 7 * Math.max(...grade.map((g) => marca(g).length)));
  const x = (i: number) => (itens.length < 2 ? (esquerda + largura - DIREITA) / 2 : esquerda + 8 + (i * (largura - DIREITA - esquerda - 8)) / (itens.length - 1)), y = (v: number) => CHAO - (v / topo) * (CHAO - ALTO);
</script>

<div bind:clientWidth={largura}>
  <svg viewBox="0 0 {largura} 184" height="184" role="img" aria-label="{nome}: {itens.map((p) => `${p.nome}, ${texto(p.valor)}`).join('; ')}">
    {#each grade as g (g)}<line class="grade" x1={esquerda} x2={largura - 6} y1={y(g)} y2={y(g)} /><text class="eixo" x={esquerda - 6} y={y(g) + 4} text-anchor="end">{marca(g)}</text>{/each}
    <polyline class="linha" points={itens.map((p, i) => `${x(i)},${y(p.valor)}`).join(" ")} />
    {#each itens as p, i (p.nome)}
      <circle class="ponto" cx={x(i)} cy={y(p.valor)} r="4.5"><title>{p.nome}: {texto(p.valor)}</title></circle>
      {#if i === 0 || i === itens.length - 1}<text class="valor" x={x(i)} y={y(p.valor) - 10} text-anchor={i ? "end" : itens.length > 1 ? "start" : "middle"} dx={i ? 8 : itens.length > 1 ? -8 : 0}>{texto(p.valor)}</text>{/if}
      <text class="eixo" x={x(i)} y="178" text-anchor="middle">{p.nome}</text>
    {/each}
  </svg>
</div>

<style>
  div { min-width: 0; margin-top: 4px; }
  svg { width: 100%; display: block; }
  .grade { stroke: var(--sv-linha); } .linha { fill: none; stroke: var(--dep-g2); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .ponto { fill: var(--dep-g2); stroke: var(--sv-sup); stroke-width: 2; }
  text { font-size: 12px; } .eixo { fill: var(--sv-suave); } .valor { fill: var(--sv-titulo); font-weight: 800; }
</style>
