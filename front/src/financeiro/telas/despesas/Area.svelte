<!-- A área acompanha as despesas das congregações dela (rodada 38, "r38-acompanhar", perfil "area"): os 4 números do mês, a tabela (as despesas no
     mês, as que esperam a Geral ou estão no Presidente, as sem a nota e o caixa a recompor), a linha das que não têm despesa e o aviso. Tocar numa
     linha abre as despesas da congregação; "Despesa nova, por uma congregação" cadastra em nome dela. No celular: o seletor, 2 números, o botão e a
     lista (com "em dia" ou quantas estão sem a nota). -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { nomeDoMes } from "../../lancamentos";
  import { negTexto, type CongregacaoDaArea } from "../../despesas";
  import Valor from "./Valor.svelte";

  interface Props {
    celular: boolean;
    mes: string;
    congregacoes: readonly CongregacaoDaArea[];
    areaNome: string;
    hojeTexto: string;
    cadastra: boolean;
    seletor: Snippet;
    onver: (id: number) => void;
    onnova: () => void;
  }
  let { celular, mes, congregacoes, areaNome, hojeTexto, cadastra, seletor, onver, onnova }: Props = $props();

  const nomeMes = $derived(nomeDoMes(mes));
  const comAlgo = $derived(congregacoes.filter((c) => c.noMes || c.esperando || c.noPresidente || c.semNota || c.aRecompor));
  const semNada = $derived(congregacoes.length - comAlgo.length);
  const soma = (f: (c: CongregacaoDaArea) => number): number => congregacoes.reduce((t, c) => t + f(c), 0);
  const total = $derived(soma((c) => c.noMes));
  const esperando = $derived(soma((c) => c.esperando + c.noPresidente));
  const noPresidente = $derived(soma((c) => c.noPresidente));
  const semNota = $derived(soma((c) => c.semNota));
  const comSemNota = $derived(congregacoes.filter((c) => c.semNota).length);
  const negativas = $derived(congregacoes.filter((c) => c.aRecompor > 0));
  const aRecompor = $derived(soma((c) => c.aRecompor));
  const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;
</script>

{#snippet numeros(quantos: number)}
  {@const itens = [
    { rot: `Despesas em ${nomeMes}`, val: String(total), sub: `nas ${plural(congregacoes.length, "congregação", "congregações")}`, verm: false },
    { rot: "Esperando a Geral", val: String(esperando), sub: noPresidente ? `${noPresidente} ${noPresidente === 1 ? "delas" : "delas"} no Presidente` : "a Tesouraria Geral aceita", verm: false },
    { rot: "Falta a nota", val: String(semNota), sub: comSemNota ? `em ${plural(comSemNota, "congregação", "congregações")}` : "nenhuma", verm: semNota > 0 },
    { rot: "A recompor", val: negTexto(-aRecompor), sub: negativas.length === 1 ? `o caixa de ${negativas[0]?.nome}` : negativas.length ? `em ${negativas.length} congregações` : "nenhum caixa negativo", verm: aRecompor > 0 }
  ].slice(0, quantos)}
  <div class="numeros" style:grid-template-columns="repeat({quantos}, minmax(0, 1fr))">
    {#each itens as x (x.rot)}<section class="num" aria-label={x.rot}><span>{x.rot}</span><strong class:verm={x.verm}>{x.val}</strong><em>{x.sub}</em></section>{/each}
  </div>
{/snippet}

{#if celular}
  {@render seletor()}
  {@render numeros(2)}
  {#if cadastra}<button type="button" class="bt-ouro" onclick={onnova}><Icone nome="mais" tam={18} traco={2.2} />Despesa nova, por uma congregação</button>{/if}
  <div class="lista-cel">
    {#each comAlgo as c (c.id)}
      <button type="button" class="lc" onclick={() => onver(c.id)}>
        <span class="t"><strong>{c.nome}</strong><span>{plural(c.noMes, "despesa", "despesas")}{c.esperando ? ` · ${c.esperando} esperando` : ""}{c.aRecompor ? ` · caixa ${negTexto(c.caixa)}` : ""}</span></span>
        {#if c.semNota}<span class="etq verm"><Icone nome="camera" tam={12} traco={2.4} />{c.semNota} sem nota</span>{:else}<span class="etq verde">em dia</span>{/if}
      </button>
    {:else}<p class="vazio">Nenhuma despesa em {nomeMes}.</p>{/each}
  </div>
{:else}
  <header class="cab-pag">
    <div class="textos"><h1>As despesas da {areaNome}</h1><p>a área acompanha e cadastra em nome de uma congregação · {hojeTexto}</p></div>
    <div class="acoes">{@render seletor()}{#if cadastra}<button type="button" class="bt-ouro" onclick={onnova}><Icone nome="mais" tam={18} traco={2.2} />Despesa nova, por uma congregação</button>{/if}</div>
  </header>
  {@render numeros(4)}
  <div class="tab" role="table" aria-label="As despesas das congregações">
    <div class="fila cab" role="row"><span role="columnheader">Congregação</span><span role="columnheader">Em {nomeMes}</span><span role="columnheader">Esperando a Geral</span>
      <span role="columnheader">Falta a nota</span><span role="columnheader">Caixa a recompor</span></div>
    {#each comAlgo as c (c.id)}
      <button type="button" class="fila" role="row" onclick={() => onver(c.id)}>
        <span class="nome" role="cell">{c.nome}</span><span role="cell">{plural(c.noMes, "despesa", "despesas")}</span>
        <span role="cell">{#if c.noPresidente}<span class="etq roxo">no Presidente</span>{:else if c.esperando}<span class="etq ouro">{c.esperando} esperando</span>{:else}<span class="traco">—</span>{/if}</span>
        <span role="cell">{#if c.semNota}<span class="etq verm"><Icone nome="camera" tam={12} traco={2.4} />{c.semNota}</span>{:else}<span class="traco">—</span>{/if}</span>
        <span role="cell">{#if c.aRecompor}<Valor c={c.caixa} tam={13} />{:else}<span class="traco">—</span>{/if}</span>
      </button>
    {:else}<p class="vazio">Nenhuma despesa em {nomeMes}.</p>{/each}
  </div>
  {#if semNada > 0}<p class="resto">+ {plural(semNada, "congregação", "congregações")} sem despesa em {nomeMes} · toque numa linha para abrir as despesas dela</p>{/if}
  <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>A área cadastra em nome de uma congregação dela e lembra quem está com a nota faltando. Quem aceita, marca fixa ou comum e paga é a Tesouraria Geral.</p></div>
{/if}

<style>
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .fila { display: grid; grid-template-columns: minmax(0, 1.3fr) 120px 150px 120px 150px; gap: 10px; padding: 0 16px; min-height: 44px; align-items: center; width: 100%;
    border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; font-size: 13.5px; color: var(--sv-texto); }
  .fila > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fila.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  button.fila:hover { background: var(--sv-fundo); }
  button.fila:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .nome { font-weight: 600; color: var(--sv-titulo); }
  .traco { color: var(--sv-suave); }
  .resto { font-size: 12.5px; color: var(--sv-suave); padding: 0 4px; }
  .vazio { padding: 14px 16px; font-size: 13.5px; color: var(--sv-suave); }
  .lista-cel { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 0 12px; }
  .lc { display: flex; align-items: center; gap: 10px; min-height: 52px; width: 100%; border: 0; background: transparent; text-align: left; padding: 6px 0; }
  .lc + .lc { border-top: 1px solid var(--sv-linha); }
  .lc .t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .lc .t strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lc .t span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
