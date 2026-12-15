<!-- Cada centro de custo dos painéis (o "barras" do r21-tesouro): o ícone, o nome e a linha de baixo, o que entrou (só no notebook), o saldo e a
     barra; tocar abre o livro do centro. Usado pelos departamentos e secretarias (#86: o que entrou no mês) e pelo tesouro (parte 9: o que entrou
     hoje pelo rateio). O quadro em volta ("Cada centro de custo") fica em quem chama. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import type { LinhaCentroDoPainel } from "../tipos";
  import { saldoTexto } from "../saldos";

  interface Props { linhas: readonly LinhaCentroDoPainel[]; barras: readonly number[]; celular: boolean; vazio: string; onabrir: (id: number) => void }
  let { linhas, barras, celular, vazio, onabrir }: Props = $props();
</script>

<ul class="centros" class:cel={celular}>
  {#each linhas as x, i (x.id)}
    <li>
      <button type="button" class="centro" onclick={() => onabrir(x.id)} aria-label={`Abrir o livro de ${x.nome}`}>
        <span class="c-lin">
          <span class="tile" aria-hidden="true"><Icone nome={x.icone} tam={15} traco={2} /></span>
          <span class="oq"><span class="t">{x.nome}</span><span class="s">{x.sub}</span></span>
          {#if !celular && x.mais}<span class="mais"><Icone nome="tendencia" tam={12} traco={2.4} />{x.mais}</span>{/if}
          <strong class="val" class:verm={x.saldo < 0}>{saldoTexto(x.saldo)}</strong>
        </span>
        <span class="trilho" aria-hidden="true"><span class="cheio" style:width={`${barras[i] ?? 3}%`}></span></span>
      </button>
    </li>
  {:else}<li class="vazio">{vazio}</li>{/each}
</ul>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .centros { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .centro { width: 100%; border: 0; background: none; padding: 6px 0; display: flex; flex-direction: column; gap: 4px; text-align: left; color: inherit; border-radius: 8px; }
  .centro:hover .t { text-decoration: underline; text-underline-offset: 2px; }
  .centro:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .c-lin { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .tile { width: 28px; height: 28px; border-radius: 8px; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; flex: none; }
  .oq { min-width: 0; line-height: 1.3; display: flex; flex-direction: column; flex: 1; }
  .oq .t { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; width: 116px; text-align: right; font-size: 13.5px; }
  .cel .val { width: 100px; }
  .val.verm { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .val.verm { color: #FCA5A5; }
  .mais { align-self: center; display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 11px; background: #DCFCE7; color: #166534;
    font-size: 11.5px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
  :global(html[data-tema="escuro"]) .mais { background: #14532D; color: #BBF7D0; }
  .trilho { display: flex; height: 7px; border-radius: 4px; background: var(--sv-linha); overflow: hidden; }
  .cheio { height: 100%; background: var(--fin-forte); }
  .vazio { padding: 10px 0; font-size: 13px; color: var(--sv-suave); list-style: none; }
</style>
