<!-- Os 60% da Geral divididos (o r21Divide da rodada 21): o título e o valor, a barra das 3 partes e os 3 blocos (o Presidente, os 30% menos o
     dízimo do pastor; o Tesouro Geral, os 60%; a Convenção, os 10% mais o dízimo do pastor). Usado pelo rateio (parte 8: as duas páginas, a
     congregação e a área) e pelo tesouro (parte 9: "O rateio de hoje" e o que a congregação e a área veem). `compacto`: os blocos do celular (o
     nome curto e a linha de baixo cortada), que o cartão "O rateio de hoje" do r21-tesouro usa também no notebook. `solta`: sem o cartão (dentro de
     outro cartão). `extra`: o que vai à direita do valor (as setas do mês). Os textos estão em ../rateio.ts. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../comum/Icone.svelte";
  import type { DivisaoRateio, PercentuaisRateio } from "../tipos";
  import { emReais } from "../lancamentos";
  import { blocosDaDivisao } from "../rateio";

  interface Props { titulo: string; total: DivisaoRateio; percentuais: PercentuaisRateio; compacto: boolean; solta?: boolean; extra?: Snippet }
  let { titulo, total, percentuais, compacto, solta = false, extra }: Props = $props();
  const ICONES = ["pessoa", "banco", "igreja"];
</script>

<section class="divide" class:cartao={!solta} class:cel={compacto} aria-label={titulo}>
  <div class="d-cab"><span class="d-tit">{titulo}</span><strong class="d-val">{emReais(total.parteGeral)}</strong>{#if extra}{@render extra()}{/if}</div>
  <div class="barra" aria-hidden="true">
    <span class="b1" style:flex-grow={total.presidente || (total.parteGeral ? 0 : 3)}></span><span class="b2" style:flex-grow={total.tesouro || (total.parteGeral ? 0 : 6)}></span><span class="b3" style:flex-grow={total.convencao || (total.parteGeral ? 0 : 1)}></span>
  </div>
  <div class="blocos">
    {#each blocosDaDivisao(total, percentuais, compacto) as b, i (b.chave)}
      <div class="bloco b-{b.chave}">
        <span class="b-rot">{#if !compacto}<span class="tile" aria-hidden="true"><Icone nome={ICONES[i] ?? "pessoa"} tam={14} traco={2} /></span>{/if}<span class="b-nome">{b.rotulo}</span></span>
        <strong>{emReais(b.valor)}</strong>
        <span class="b-sub">{b.sub}</span>
      </div>
    {/each}
  </div>
</section>

<style>
  .divide { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .divide.cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 12px 16px; }
  .divide.cartao.cel { padding: 10px 12px; }
  .d-cab { display: flex; align-items: baseline; gap: 10px; }
  .d-tit { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .cel .d-tit { font-size: 12.5px; }
  .d-val { font-size: 22px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; flex: 1; white-space: nowrap; }
  .cel .d-val { font-size: 18px; }
  .barra { display: flex; height: 8px; border-radius: 4px; overflow: hidden; gap: 2px; }
  .barra span { flex-basis: 0; min-width: 0; }
  .b1 { background: #0F766E; }
  .b2 { background: #14B8A6; }
  .b3 { background: #115E59; }
  :global(html[data-tema="escuro"]) .b1 { background: #5EEAD4; }
  :global(html[data-tema="escuro"]) .b2 { background: #2DD4BF; }
  :global(html[data-tema="escuro"]) .b3 { background: #99F6E4; }
  .blocos { display: flex; gap: 10px; }
  .cel .blocos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .bloco { min-width: 0; border-radius: 12px; padding: 10px 13px; background: #DDF3EF; display: flex; flex-direction: column; gap: 2px; line-height: 1.3; }
  .cel .bloco { padding: 8px 10px; }
  .b-presidente { flex: 4.6 1 0; }
  .b-tesouro { flex: 7.6 1 0; }
  .b-convencao { flex: 2.6 1 0; }
  :global(html[data-tema="escuro"]) .bloco { background: #0F3D3A; }
  .b-rot { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .b-nome { font-size: 12.5px; font-weight: 700; color: #0F766E; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cel .b-nome { font-size: 11.5px; }
  :global(html[data-tema="escuro"]) .b-nome { color: #5EEAD4; }
  .bloco strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .bloco strong { font-size: 15px; }
  .b-sub { font-size: 11.5px; color: var(--sv-suave); }
  .cel .b-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile { width: 26px; height: 26px; border-radius: 7px; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; flex: none; }
</style>
