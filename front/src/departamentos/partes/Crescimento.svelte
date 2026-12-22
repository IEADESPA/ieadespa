<!-- O centro do consolidado, como ele pediu ao aprovar a r39 (18/12/2026): o mês × o mês passado, o que cresceu e o que caiu, em quem mais caiu e a chamada
     à ação. Cada número na escala dele: as duas barras comparam só entre si. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { mesLongo } from "../../comum/formato";
  import { mudou } from "../painel";
  import { crescimento, maiuscula } from "../resultados";
  import type { Consolidado } from "../tipos";
  import Etiqueta from "./Etiqueta.svelte";
  import Legenda from "./Legenda.svelte";

  let { d, onver, onpainel }: { d: Consolidado; onver: (id: number) => void; onpainel: () => void } = $props();
  const c = $derived(crescimento(d)), n = (v: number) => v.toLocaleString("pt-BR");
  const FOI = { subiu: ["cresceu", "verde"], caiu: ["caiu", "verm"], igual: ["igual", "neutro"] } as const;
</script>

<Cartao titulo={c.titulo}>
  {#if c.movimentos.length}
    <Legenda nomes={[maiuscula(mesLongo(d.mes)), maiuscula(mesLongo(d.mesAnterior))]} />
    <ul>
      {#each c.movimentos as m (m.medida)}
        {@const max = Math.max(m.agora, m.antes)}
        <li>
          <span class="rot">{m.rotulo}</span>
          <span class="par"><span class="linha"><span class="barra a" style:width="{(m.agora / max) * 82}%" aria-hidden="true"></span><strong>{n(m.agora)}</strong></span>
            <span class="linha"><span class="barra b" style:width="{(m.antes / max) * 82}%" aria-hidden="true"></span><small>{n(m.antes)}</small></span></span>
          <span class="foi"><Etiqueta tom={FOI[m.foi][1]}>{FOI[m.foi][0]}{m.foi === "igual" ? "" : ` ${mudou(m.agora, m.antes)}`}</Etiqueta></span>
          <span class="quem">{#if m.quem}<span>mais em {m.quem.nome}: de {n(m.quem.antes)} para {n(m.quem.agora)}</span><button type="button" aria-label="Ver {m.quem.nome}: {m.rotulo}" onclick={() => onver(m.quem?.id ?? 0)}>Ver</button>{/if}</span>
        </li>
      {/each}
    </ul>
  {/if}
  <Aviso tom={c.movimentos.some((m) => m.foi === "caiu") ? "alerta" : c.movimentos.length ? "ok" : "info"}>{c.chamada}
    {#snippet acao()}{#if c.faltam}<Botao tipo="texto" onclick={onpainel}>Ver o que falta</Botao>{/if}{/snippet}</Aviso>
</Cartao>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 124px minmax(0, 1.2fr) 104px minmax(0, 1fr); gap: 12px; align-items: center; padding: 7px 0; min-height: 44px; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .rot { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .par { display: flex; flex-direction: column; gap: 1px; min-width: 0; border-left: 1px solid var(--sv-borda); }
  .linha { display: flex; align-items: center; gap: 7px; height: 15px; }
  .barra { height: 9px; border-radius: 0 4px 4px 0; flex: none; }
  .a { background: var(--dep-g1); } .b { background: var(--dep-g2); }
  strong { font-size: 13px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; } small { font-size: 12px; color: var(--sv-suave); font-variant-numeric: tabular-nums; }
  .quem { display: flex; align-items: center; justify-content: flex-end; gap: 8px; font-size: 12.5px; color: var(--sv-suave); line-height: 1.35; text-align: right; }
  button { border: 0; background: transparent; color: var(--sv-link); font-size: 13.5px; font-weight: 700; padding: 12px 8px; margin: -8px; cursor: pointer; }
  :global(.celular) li { grid-template-columns: minmax(0, 1fr) auto; gap: 5px 10px; padding: 9px 0; }
  :global(.celular) .par { grid-column: 1 / -1; grid-row: 2; }
  :global(.celular) .quem { grid-column: 1 / -1; justify-content: space-between; text-align: left; }
  :global(.celular) .quem:empty { display: none; }
</style>
