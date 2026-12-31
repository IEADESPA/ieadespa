<!-- A tela "Caixa da congregação" com as despesas (rodada 38, "r38-depois", a tesoureira de Vila Nova): o que saiu do caixa no mês, com o caixa depois
     de cada despesa; a fixa diz que sai do repasse, antes de dividir (#217); ao lado, o aviso e o cartão do caixa. No celular: os dois números, a lista curta e o aviso. O
     que mais mexeu no caixa ganha uma linha própria: a conta fecha sempre (#354). O extrato inteiro e o saldo de abertura (r26 e r27) continuam embaixo:
     `esquerda` e `direita`, da tela Saldos.svelte. A conta é do
     servidor. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import type { DespesasNoCaixa } from "../../tipos";
  import { emReais, nomeDoMes } from "../../lancamentos";
  import { comSinal, contaDoCaixa, dm, ENTROU_NO_MEIO } from "../../saldos";
  import { negTexto, tituloNoMes } from "../../despesas";
  import CaixaCartao from "./CaixaCartao.svelte";

  interface Props { celular: boolean; congregacao: string; despesas: DespesasNoCaixa; esquerda?: Snippet; direita?: Snippet }
  let { celular, congregacao, despesas, esquerda, direita }: Props = $props();
  const mes = $derived(nomeDoMes(despesas.mes));
  const espera = $derived(despesas.esperando);
  const conta = $derived(contaDoCaixa(despesas));
</script>

{#snippet lista()}
  <section class="car" aria-label={celular ? "As despesas no caixa" : `O caixa em ${mes}: as despesas`}>
    <div class="car-topo"><h2>{celular ? "As despesas no caixa" : `O caixa em ${mes}: as despesas`}</h2>{#if !celular}<span class="dica">sai · fica</span>{/if}</div>
    <div class="lin inicio"><span class="r">O caixa de {congregacao} em {dm(despesas.mes)}</span><span class="v" class:verm={despesas.inicio < 0}>{negTexto(despesas.inicio)}</span></div>
    {#each conta as c, i (c.despesa?.id ?? `entrou-${i}`)}
      {@const l = c.despesa}
      {#if !l}
        <div class="mov">
          <span class="dia"></span>
          <span class="oq"><span class="t">{ENTROU_NO_MEIO}</span></span>
          <span class="sai">{comSinal(c.valor)}</span>
          {#if !celular}<span class="fica" class:verm={c.fica < 0}>{negTexto(c.fica)}</span>{/if}
        </div>
      {:else}
      <div class="mov">
        <span class="dia">{dm(l.dia)}</span>
        <span class="oq"><span class="t">{tituloNoMes(l, congregacao, celular)}</span>
          {#if l.jeito === "FIXA"}<span class="s">sai do repasse, antes de dividir os 60% e os 40%</span>
          {:else if l.fica < 0}<span class="s verm">o caixa ficou negativo: recompõe com o que entrar</span>{/if}</span>
        {#if l.jeito === "FIXA"}<span class="sai parado">no repasse</span>{:else}<span class="sai">− {emReais(l.valor)}</span>{/if}
        {#if !celular}<span class="fica" class:verm={l.fica < 0}>{negTexto(l.fica)}</span>{/if}
      </div>
      {/if}
    {/each}
    {#if !despesas.linhas.length}<p class="nota">Nenhuma despesa paga em {mes}.</p>{/if}
  </section>
{/snippet}

<div class="nocaixa" class:cel={celular}>
  {#if celular}
    <div class="numeros">
      <section class="num" aria-label="O caixa hoje"><span>O caixa hoje</span><strong class:verm={despesas.caixa.saldo < 0}>{negTexto(despesas.caixa.saldo)}</strong>
        <em>{despesas.caixa.saldo < 0 ? "a recompor" : "a despesa comum sai daqui"}</em></section>
      <section class="num" aria-label="Esperando"><span>Esperando</span><strong>{espera.n}</strong>
        <em>{espera.n ? `${espera.tipo ?? "somam"}${espera.tipo ? "," : ""} ${emReais(espera.valor)}` : "nenhuma despesa"}</em></section>
    </div>
    {@render lista()}
    <div class="aviso"><Icone nome="ajudaQ" tam={17} traco={2} /><p>A fixa sai do repasse, antes de dividir os 60% e os 40%.</p></div>
    {@render esquerda?.()}{@render direita?.()}
  {:else}
    <div class="dois">
      <div class="col">{@render lista()}{@render esquerda?.()}</div>
      <div class="col">
        <div class="aviso"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>A comum sai deste caixa no dia em que é paga; a fixa sai do repasse, antes de dividir.</strong> A fixa (o aluguel) é tirada do que a congregação arrecadou, e só o resto se divide: 60% da Geral e 40% da congregação.</p></div>
        <CaixaCartao {celular} {congregacao} caixa={despesas.caixa} mes={despesas.mes} />
        {@render direita?.()}
      </div>
    </div>
  {/if}
</div>

<style>
  .nocaixa { display: flex; flex-direction: column; gap: 12px; }
  .nocaixa.cel { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  /* os números (r16aNum) */
  .numeros { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .num span { font-size: 12px; color: var(--sv-suave); }
  .num strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .num em { font-style: normal; font-size: 11.5px; color: var(--sv-suave); }
  /* o cartão (r32Car) e a linha de conta (r38Lin): também os do cartão do caixa (CaixaCartao.svelte) */
  .nocaixa :global(.car) { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 11px 14px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .nocaixa.cel :global(.car) { padding: 8px 12px; }
  .nocaixa :global(.car-topo) { display: flex; align-items: center; gap: 8px; min-height: 24px; margin-bottom: 6px; }
  .nocaixa :global(.car-topo h2) { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; }
  .nocaixa :global(.etq.verm) { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; background: #FDE4E4; color: #B91C1C; }
  .nocaixa :global(.car .lin) { display: flex; align-items: center; gap: 10px; min-height: 30px; font-size: 13px; }
  .nocaixa :global(.car .lin + .lin) { border-top: 1px solid var(--sv-linha); }
  .nocaixa :global(.car .lin.soma) { border-top: 1.5px solid var(--sv-borda); }
  .nocaixa :global(.car .lin .r) { flex: 1; min-width: 0; line-height: 1.3; font-weight: 500; color: var(--sv-titulo); }
  .nocaixa :global(.car .lin .v) { font-weight: 600; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nocaixa :global(.car .lin:is(.soma, .falta, .inicio) .r) { font-weight: 700; }
  .nocaixa :global(.car .lin:is(.soma, .falta, .inicio) .v) { font-weight: 800; }
  .nocaixa :global(.car .lin.falta .r), .nocaixa :global(.car .lin.falta .v) { color: #B91C1C; }
  .nocaixa :global(.car .nota) { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .dica { font-size: 12px; color: var(--sv-suave); }
  /* cada despesa (r38Extrato): o dia, o que foi, quanto sai e quanto fica */
  .mov { display: flex; align-items: center; gap: 10px; min-height: 48px; }
  .cel .mov { min-height: 50px; }
  .mov + .mov { border-top: 1px solid var(--sv-linha); }
  .dia { width: 46px; flex: none; font-size: 12.5px; color: var(--sv-suave); font-variant-numeric: tabular-nums; }
  .cel .dia { width: 40px; }
  .oq { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; overflow-wrap: anywhere; }
  .oq .t { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); }
  .sai { width: 100px; flex: none; text-align: right; font-size: 13px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .sai { width: auto; min-width: 84px; }
  .sai.parado { color: var(--sv-suave); }
  .fica { width: 96px; flex: none; text-align: right; font-size: 13px; color: var(--sv-suave); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fica.verm { font-weight: 700; }
  .verm, .oq .s.verm, .num strong.verm, .lin .v.verm { color: #B91C1C; }
  .aviso { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.45; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso strong { color: var(--sv-titulo); }
  .aviso :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
</style>
