<!-- O gráfico pronto (parte 12, issue #128; rodada 20, "r20-relatorios", opção 3): as barras (com a ponta redonda), as linhas ou as faixas, a grade
     com as 4 marcas em "mil" e os meses embaixo (as contas do desenho, r20Barras, em ../graficos.ts); embaixo, a legenda (a cor, o nome e o valor
     do último mês: a cor nunca fala sozinha). "Ver como tabela" troca o desenho pela tabela. Sem nenhum valor no período, o aviso. -->
<script lang="ts">
  import { emReais } from "../lancamentos";
  import { desenhoDoGrafico, tabelaDoGrafico, VAZIO_DO_GRAFICO, type Agrupamento, type GraficoMontado } from "../graficos";
  import type { JeitoDoGrafico } from "../tipos";

  interface Props { grafico: GraficoMontado; jeito: JeitoDoGrafico; agrupamento: Agrupamento; celular: boolean; tabela: boolean }
  let { grafico, jeito, agrupamento, celular, tabela }: Props = $props();

  const d = $derived(desenhoDoGrafico(grafico, jeito, celular ? { largura: 320, altura: 190, celular: true } : { largura: 580, altura: 300, celular: false }));
  const t = $derived(tabelaDoGrafico(grafico, agrupamento));
</script>

<div class="graf" class:cel={celular}>
  {#if grafico.vazio}
    <p class="vazio">{VAZIO_DO_GRAFICO}</p>
  {:else if tabela}
    <div class="rolar">
      <table>
        <caption class="so-leitor">{grafico.titulo}, {grafico.intervalo}</caption>
        <thead><tr>{#each t.cabecalho as c, i (i)}<th scope="col" class:num={i > 0}>{c}</th>{/each}</tr></thead>
        <tbody>
          {#each t.linhas as l, j (j)}<tr>{#each l as c, i (i)}{#if i === 0}<th scope="row">{c}</th>{:else}<td class="num">{c}</td>{/if}{/each}</tr>{/each}
        </tbody>
      </table>
    </div>
  {:else}
    <svg viewBox="0 0 {d.largura} {d.altura}" role="img" aria-label="{grafico.titulo}, {grafico.intervalo}">
      {#each d.grade as g (g.rotulo + g.y)}
        <line class="grade" x1="40" x2={d.largura} y1={g.y} y2={g.y} />
        <text class="marca" x="34" y={g.y + 4} text-anchor="end">{g.rotulo}</text>
      {/each}
      <line class="base" x1="40" x2={d.largura} y1={d.base} y2={d.base} />
      {#each d.faixas as f (f.serie)}<path class="faixa s{f.serie}" d={f.d} />{/each}
      {#each d.linhas as l (l.serie)}<polyline class="linha s{l.serie}" points={l.pontos} />{/each}
      {#each d.pontos as p, i (i)}<circle class="ponto s{p.serie}" cx={p.cx} cy={p.cy} r={celular ? 2.5 : 3.5}><title>{p.rotulo}</title></circle>{/each}
      {#each d.barras as b, i (i)}<path class="barra s{b.serie}" d={b.d}><title>{b.rotulo}</title></path>{/each}
      {#each d.eixoX as x (x.rotulo + x.x)}<text class="mes" x={x.x} y={d.altura - 6} text-anchor="middle">{x.rotulo}</text>{/each}
    </svg>
  {/if}
  {#if !grafico.vazio}
    <ul class="legenda" aria-label="Legenda">
      {#each grafico.series as s, k (s.nome)}
        <li><span class="q s{k}" aria-hidden="true"></span><strong>{s.nome}</strong> {emReais(s.ultimo)}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .graf { display: flex; flex-direction: column; gap: 10px; min-width: 0;
    --c0: #2a78d6; --c1: #eb6834; --c2: #1baf7a; --c3: #eda100; }
  :global(html[data-tema="escuro"]) .graf { --c0: #3987e5; --c1: #d95926; --c2: #199e70; --c3: #c98500; }
  .cel { gap: 8px; }
  .s0 { --c: var(--c0); } .s1 { --c: var(--c1); } .s2 { --c: var(--c2); } .s3 { --c: var(--c3); }
  svg { display: block; width: 100%; height: auto; font-family: inherit; overflow: visible; }
  .grade { stroke: var(--sv-linha); }
  .base { stroke: var(--sv-campo-borda); }
  .marca { font-size: 10.5px; fill: var(--sv-suave); }
  .mes { font-size: 11px; fill: var(--sv-suave); }
  .barra { fill: var(--c); }
  .linha { fill: none; stroke: var(--c); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
  .faixa { fill: var(--c); fill-opacity: .2; }
  :global(html[data-tema="escuro"]) .faixa { fill-opacity: .32; }
  .ponto { fill: var(--c); stroke: var(--sv-sup); stroke-width: 2; }
  .legenda { list-style: none; margin: 0; padding: 0; display: flex; gap: 8px 18px; flex-wrap: wrap; }
  .cel .legenda { gap: 6px 12px; }
  .legenda li { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--sv-texto); white-space: nowrap; }
  .legenda strong { color: var(--sv-titulo); }
  .q { width: 12px; height: 12px; border-radius: 3px; background: var(--c); flex: none; }
  .vazio { font-size: 13px; line-height: 1.45; color: var(--sv-suave); padding: 36px 12px; text-align: center; background: var(--sv-fundo, transparent); border-radius: 10px; }
  .rolar { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; color: var(--sv-texto); }
  th, td { padding: 7px 10px; border-bottom: 1px solid var(--sv-linha); text-align: left; white-space: nowrap; }
  thead th { font-size: 12px; font-weight: 700; color: var(--sv-suave); }
  tbody th { font-weight: 600; color: var(--sv-titulo); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
