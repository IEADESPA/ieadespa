<!-- As barras em par (r39Par): o mês em azul e o mês de antes em rosa, com o número e quanto mudou. Sem o mês de antes, só a azul. -->
<script lang="ts">
  import { mudou } from "../painel";
  import Legenda from "./Legenda.svelte";
  interface Props { nomes: readonly [string, string]; itens: readonly { readonly nome: string; readonly agora: number; readonly antes: number | null }[]; texto?: (v: number) => string; dif?: (agora: number, antes: number) => string }
  let { nomes, itens, texto = (v) => v.toLocaleString("pt-BR"), dif = mudou }: Props = $props();
  const max = $derived(Math.max(1, ...itens.flatMap((x) => [x.agora, x.antes ?? 0]))), comPar = $derived(itens.some((x) => x.antes !== null));
  // a barra mais comprida deixa sempre o lugar do texto; o texto comprido (o dinheiro) põe a diferença na linha de baixo
  const letras = $derived(itens.reduce((m, x) => [Math.max(m[0], texto(x.agora).length), Math.max(m[1], x.antes === null ? 0 : dif(x.agora, x.antes).length)] as [number, number], [0, 0] as [number, number]));
  const embaixo = $derived(letras[0] + letras[1] > 14), folga = $derived(`${12 + 7.4 * (embaixo ? Math.max(...letras) : letras[0] + letras[1] + 1)}px`);
</script>

<Legenda nomes={comPar ? nomes : [nomes[0]]} />
<ul style:--folga={folga}>
  {#each itens as x (x.nome)}
    <li><span class="rot">{x.nome}</span>
      <span class="linhas"><span class="linha"><span class="barra a" style:--parte={x.agora / max} aria-hidden="true"></span><strong>{texto(x.agora)}</strong>{#if x.antes !== null && !embaixo}<small>{dif(x.agora, x.antes)}</small>{/if}</span>
        {#if x.antes !== null}<span class="linha" class:baixa={!embaixo}><span class="barra b" style:--parte={x.antes / max} title="{nomes[1]}: {texto(x.antes)}"><span class="sv-escondido">{nomes[1]}: {texto(x.antes)}</span></span>{#if embaixo}<small>{dif(x.agora, x.antes)}</small>{/if}</span>{/if}</span></li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: fit-content(118px) minmax(0, 1fr); gap: 6px 4px; }
  /* a coluna dos nomes é uma só: todas as barras começam na mesma linha */
  li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; line-height: 1.25; }
  .linhas { display: flex; flex-direction: column; min-width: 0; border-left: 1px solid var(--sv-borda); }
  .linha { display: flex; align-items: center; gap: 6px; height: 14px; min-width: 0; white-space: nowrap; }
  .baixa { height: 9px; }
  .barra { height: 9px; border-radius: 0 4px 4px 0; flex: none; width: calc((100% - var(--folga)) * var(--parte)); }
  .a { background: var(--dep-g1); } .b { background: var(--dep-g2); }
  strong { font-size: 12.5px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; } small { font-size: 12px; color: var(--sv-suave); }
</style>
