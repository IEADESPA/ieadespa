<!-- "Totais da área" (issue #330, decisão do responsável de 30/12/2026): o pastor de área vê, no mês, quanto entrou e quanto saiu em cada congregação da
     área dele, na ordem do número, e o total da área. Só isso: a tela não tem nome de quem deu, valor de cada dízimo ou oferta, nem botão de lançar (o
     servidor só manda as somas). O desenho é o da lista do Relatório do mês (RelatorioSistema.svelte). Os textos estão em ../totaisArea.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { escopo } from "../estado.svelte";
  import { emReais } from "../lancamentos";
  import { lerTotais, mesesDaLista, numerosDaArea, subDaTela } from "../totaisArea";
  import type { TotaisDaArea } from "../tipos";

  let { celular }: { celular: boolean } = $props();

  let dados = $state.raw<TotaisDaArea | null>(null);
  let falha = $state("");
  let mesPedido = $state<string | null>(null);
  let pedido = 0;

  async function carregar(mes: string | null): Promise<void> {
    const n = ++pedido;
    mesPedido = mes;
    dados = null;
    falha = "";
    const r = await lerTotais(mes);
    if (n !== pedido) return;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    dados = r.dados;
    // quem também é, por exemplo, o tesoureiro de uma congregação tem o cabeçalho dela, posto pelas outras telas
    escopo.tela = { geral: false, congregacoes: r.dados.congregacoes.length, area: r.dados.area, congregacao: null };
  }
  $effect(() => { untrack(() => void carregar(null)); });
</script>

{#snippet mes(d: TotaisDaArea)}
  <span class="mes-botao"><Escolha rotulo="O mês" opcoes={mesesDaLista(d)} valor={d.mes.slice(0, 7)} icone="calendario" estilo="campo" larga={celular} onescolher={(v) => void carregar(v)} /></span>
{/snippet}

<div class="totais" class:cel={celular}>
  {#if !celular}
    <header class="cab-pag">
      <div class="textos"><h1>Totais da área</h1>{#if dados}<p>{subDaTela(dados)}</p>{/if}</div>
      {#if dados}{@render mes(dados)}{/if}
    </header>
  {:else if dados}
    {@render mes(dados)}
  {/if}
  {#if falha}
    <Estado tipo="erro" texto={falha} ontentar={() => void carregar(mesPedido)} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={4} />
  {:else if !dados.congregacoes.length}
    <p class="vazio">Nenhuma congregação no seu alcance.</p>
  {:else}
    <div class="numeros">
      {#each numerosDaArea(dados) as x (x.rotulo)}
        <div class="numero"><span class="rot">{x.rotulo}</span><strong>{x.valor}</strong><span class="sub">o total da área</span></div>
      {/each}
    </div>
    {#if celular}
      <section class="cartao lista" aria-label="As congregações">
        {#each dados.congregacoes as c, i (i)}
          <div class="lin-cel">
            <span class="t">{c.nome}</span>
            <span class="par"><span>Entrou <strong>{emReais(c.entrou)}</strong></span><span>Saiu <strong>{emReais(c.saiu)}</strong></span></span>
          </div>
        {/each}
      </section>
    {:else}
      <table class="cartao tabela">
        <thead><tr><th scope="col">Congregação</th><th scope="col" class="v">Entrou</th><th scope="col" class="v">Saiu</th></tr></thead>
        <tbody>
          {#each dados.congregacoes as c, i (i)}
            <tr><th scope="row">{c.nome}</th><td class="v">{emReais(c.entrou)}</td><td class="v">{emReais(c.saiu)}</td></tr>
          {/each}
        </tbody>
        <tfoot><tr><th scope="row">Total da área</th><td class="v">{emReais(dados.total.entrou)}</td><td class="v">{emReais(dados.total.saiu)}</td></tr></tfoot>
      </table>
    {/if}
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} />
      <p>Entrou: os dízimos e as ofertas lançados no mês. Saiu: as despesas da congregação já pagas, também as que a Geral pagou.</p></div>
  {/if}
</div>

<style>
  .totais { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); }
  .mes-botao { flex: none; }
  .mes-botao :global(.botao.campo) { height: 40px; padding: 0 12px; font-size: 13.5px; font-weight: 600; }
  .cel .mes-botao :global(.botao.campo) { height: 44px; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .vazio { padding: 10px 0; font-size: 13px; color: var(--sv-suave); }
  .numeros { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12px; color: var(--sv-suave); }
  .numero strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .cel .numero strong { font-size: 16px; }
  .numero .sub { font-size: 11.5px; color: var(--sv-suave); }
  /* a tabela do notebook */
  .tabela { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
  .tabela th, .tabela td { height: 44px; padding: 0 16px; border-top: 1px solid var(--sv-linha); text-align: left; color: var(--sv-titulo); font-weight: 600; }
  .tabela thead th { height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  .tabela .v { width: 180px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .tabela td.v { font-weight: 700; }
  .tabela tfoot th, .tabela tfoot td { border-top: 1.5px solid var(--sv-borda); background: var(--sv-fundo); font-weight: 800; }
  /* a lista do celular */
  .lista { display: flex; flex-direction: column; padding: 0 12px; }
  .lin-cel { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-height: 58px; padding: 8px 0; border-top: 1px solid var(--sv-linha); }
  .lin-cel:first-child { border-top: 0; }
  .lin-cel .t { font-size: 14px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 12.5px; color: var(--sv-suave); }
  .par strong { color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
</style>
