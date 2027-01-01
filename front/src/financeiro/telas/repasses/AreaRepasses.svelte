<!-- A área acompanha os repasses do mês (rodada 27, "r27-repasse", opção 1, o perfil "area"): os 3 números (os relatórios fechados, os esperando,
     os atrasados), a tabela (a congregação, como repassa, os repasses, o relatório do mês, o recebido no mês e a espécie com ela) e o aviso. As
     fechadas além de 6 linhas viram uma linha só. No celular: os 3 números (o primeiro na largura inteira), a lista (com o recebido no mês e a
     espécie com ela, desde a #163) e o aviso. "Como repassa" vem do número de repasses do mês
     anterior (não há cadastro do jeito de cada uma: para conferir). A Tesouraria Geral vê a mesma tabela com a Igreja toda. No celular, sem o
     seletor (como o desenho): tocar numa congregação abre a dela. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import type { AreaRepasses } from "../../tipos";
  import { emReais, mesVizinho, nomeDoMes } from "../../lancamentos";
  import { linhasDaArea, resumoDaArea, textoEsperando } from "../../repasses";
  import { comElaTexto } from "../../saldos";

  interface Props {
    celular: boolean;
    area: AreaRepasses;
    /** "Área 2" (a Geral: null, a Igreja toda) */
    areaNome: string | null;
    /** "quinta, 03/12/2026" */
    hojeTexto: string;
    seletor: Snippet;
    onver: (id: number) => void;
  }
  let { celular, area, areaNome, hojeTexto, seletor, onver }: Props = $props();

  const mes = $derived(nomeDoMes(area.mes));
  const r = $derived(resumoDaArea(area.congregacoes));
  const tab = $derived(linhasDaArea(area.congregacoes, 6));
  const onde = $derived(areaNome ? `da ${areaNome}` : "da Igreja");
  const atrasoTexto = $derived(r.atrasadas.length === 1 ? `${r.atrasadas[0]}: vai junto com ${nomeDoMes(mesVizinho(area.mes, 1))}` : r.atrasadas.length ? r.atrasadas.join(", ") : "nenhuma");
</script>

{#snippet numeros()}
  <div class="numeros" class:cel={celular}>
    <div class="num"><span>Relatórios de {mes} fechados</span><strong>{r.fechadas} de {r.total}</strong><em>pela Tesouraria Geral</em></div>
    <div class="num"><span>Esperando</span><strong>{r.esperando}</strong><em>{textoEsperando(r.aConferir, r.faltaUltimo) || "nenhum"}</em></div>
    <div class="num"><span>{r.atrasadas.length === 1 ? "Atrasado" : "Atrasados"}</span><strong class:verm={r.atrasadas.length > 0}>{r.atrasadas.length}</strong><em>{atrasoTexto}</em></div>
  </div>
{/snippet}

{#snippet etiqueta(s: { texto: string; tom: string })}<span class="etq {s.tom}">{s.texto}</span>{/snippet}

{#if celular}
  <div class="pilha">
    {@render numeros()}
    <div class="cartao lista-cel">
      {#each tab.linhas as c (c.id)}
        <button type="button" class="lc" onclick={() => onver(c.id)}>
          <span class="t"><strong>{c.nome}</strong><span>{c.comoRepassa ?? "sem repasse no mês anterior"} · {c.repasses} repasses</span>
            <span>recebido no mês {emReais(c.recebidoNoMes)}</span>
            {#if c.ficouNoMes}<span>ficou com ela {emReais(c.ficouNoMes)}</span>{/if}
            {#if c.comEla}<span class:verm={c.comEla < 0}>{c.comEla < 0 ? comElaTexto(c.comEla) : `ainda a entregar ${emReais(c.comEla)}`}</span>{/if}</span>
          {@render etiqueta(c.situacao)}
        </button>
      {:else}<p class="vazio">Nenhuma congregação.</p>{/each}
    </div>
    {#if tab.resto}<p class="resto">+ {tab.resto} com o relatório de {mes} fechado</p>{/if}
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>A área acompanha. O dinheiro vai direto de cada congregação para o caixa da Geral.</p></div>
  </div>
{:else}
  <div class="pilha">
    <header class="cab-pag">
      <div class="textos"><h1>Os repasses {onde}</h1><p>{mes} de {area.mes.slice(0, 4)} · {areaNome ? "a área acompanha" : "a Tesouraria Geral"} · {hojeTexto}</p></div>
      <div class="acoes">{@render seletor()}</div>
    </header>
    {@render numeros()}
    <div class="tab" role="table" aria-label="Os repasses das congregações">
      <div class="fila cab" role="row"><span role="columnheader">Congregação</span><span role="columnheader">Como repassa</span><span role="columnheader">Repasses</span>
        <span role="columnheader">Relatório de {mes}</span><span role="columnheader">Recebido no mês</span><span role="columnheader">Ficou com ela</span><span role="columnheader">A entregar</span></div>
      {#each tab.linhas as c (c.id)}
        <button type="button" class="fila" onclick={() => onver(c.id)}>
          <span class="nome">{c.nome}</span><span class:suave={!c.comoRepassa}>{c.comoRepassa ?? "—"}</span><span>{c.repasses}</span>
          <span>{@render etiqueta(c.situacao)}</span><span class="val" class:zero={!c.recebidoNoMes}>{emReais(c.recebidoNoMes)}</span>
          <span class="val" class:zero={!c.ficouNoMes}>{emReais(c.ficouNoMes)}</span>
          <span class="val" class:zero={!c.comEla} class:verm={c.comEla < 0}>{comElaTexto(c.comEla)}</span>
        </button>
      {:else}<p class="vazio">Nenhuma congregação.</p>{/each}
    </div>
    {#if tab.resto}<p class="resto">+ {tab.resto} {tab.resto === 1 ? "congregação" : "congregações"} {onde}, {tab.resto === 1 ? "com o relatório" : "todas com o relatório"} de {mes} fechado</p>{/if}
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>A área acompanha.</strong> Cada congregação entrega direto no caixa da Geral: a área não carrega dinheiro. Umas repassam toda semana ou a cada 10 ou 15 dias; outras, uma vez no mês. O último repasse do mês fecha o relatório. “Ficou com ela” é só informação; “A entregar” é a espécie lançada que ainda não tem recibo.</p></div>
  </div>
{/if}

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .pilha { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  .numeros { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .numeros.cel { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .numeros.cel .num:first-child { grid-column: 1 / -1; }
  .numeros.cel .num em { white-space: normal; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .num span { font-size: 12px; color: var(--sv-suave); }
  .num strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .num strong.verm { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .num strong.verm { color: #FCA5A5; }
  .num em { font-style: normal; font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .fila { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 74px minmax(0, 1.15fr) 116px 104px 104px; gap: 10px; padding: 0 16px; min-height: 44px; align-items: center; width: 100%;
    border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; font-size: 13.5px; color: var(--sv-texto); }
  .fila > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fila.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  button.fila:hover { background: var(--sv-fundo); }
  button.fila:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .nome { font-weight: 600; color: var(--sv-titulo); }
  .suave { color: var(--sv-suave); }
  .val { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--sv-titulo); }
  .val.zero { color: var(--sv-suave); }
  .val.verm { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .val.verm { color: #FCA5A5; }
  .etq { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .etq.verde { background: #DDF3EF; color: #0F766E; }
  .etq.azul { background: #E3ECFD; color: #1D4ED8; }
  .etq.ouro { background: #FFF4D1; color: #8A5A00; }
  .etq.verm { background: #FDE4E4; color: #B91C1C; }
  .etq.neutro { border: 1px solid var(--sv-borda); color: var(--sv-suave); }
  :global(html[data-tema="escuro"]) .etq.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .etq.azul { background: #13294A; color: #93C5FD; }
  :global(html[data-tema="escuro"]) .etq.ouro { background: #3A2E0B; color: #FCD34D; }
  :global(html[data-tema="escuro"]) .etq.verm { background: #4C1717; color: #FCA5A5; }
  .resto { font-size: 12.5px; color: var(--sv-suave); padding: 0 4px; }
  .vazio { padding: 14px 16px; font-size: 13.5px; color: var(--sv-suave); }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .lista-cel { padding: 0 12px; }
  .lc { display: flex; align-items: center; gap: 10px; min-height: 52px; width: 100%; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; padding: 0; }
  .lc:first-child { border-top: 0; }
  .lc .t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .lc .t strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); }
  .lc .t span { font-size: 12px; color: var(--sv-suave); }
  .lc .t span.verm { color: #B91C1C; }
  .lc { padding: 6px 0; }
</style>
