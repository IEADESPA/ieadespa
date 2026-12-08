<!-- A troca do pastor de área marcada, na ficha da congregação (rodada 36, r36AreaLocal, aprovada em 08/12): o aviso "A partir de 01/03, o pastor da
     Área 5 é o Pr. Elton Freitas. Os pedidos que sobem para a área passam a ir para ele nesse dia." e "A área da congregação" (a área, o pastor até a
     véspera e o que vem a partir do dia). Só aparece quando há troca marcada; se não puder ser lido, a ficha abre sem ele. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Fatos from "./Fatos.svelte";
  import { pedir } from "../../comum/api";
  import { congregacoes, diaMes, comArtigo, type TrocaDaCongregacao } from "../igrejas";

  interface Props { congregacaoId: number; titulo: string; celular: boolean }
  let { congregacaoId, titulo, celular }: Props = $props();

  let dados = $state<TrocaDaCongregacao | null>(null);
  $effect(() => {
    const id = congregacaoId;
    const ctl = new AbortController();
    dados = null;
    void (async () => {
      const r = await pedir<TrocaDaCongregacao>(`/estrutura-igrejas/troca/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted || !r.ok) return;
      dados = r.dados;
    })();
    return () => ctl.abort();
  });
  const fatos = $derived.by((): (readonly [string, string])[] => {
    const t = dados?.troca;
    if (!t) return [];
    return [
      ["Área", `${t.area.nome} · ${congregacoes(t.area.congregacoes)}`],
      ["Pastor da área", t.pastor ? `${t.pastor.nome}, até ${diaMes(t.pastor.ate)}` : "sem pastor"],
      [`A partir de ${diaMes(t.proximo.desde)}`, t.proximo.nome]
    ];
  });
</script>

{#if dados?.troca}
  {@const t = dados.troca}
  <Aviso tom="info"><strong>A partir de {diaMes(t.proximo.desde)}, o pastor da {t.area.nome} é {comArtigo(t.proximo.nome).split(" ")[0]} {t.proximo.nome}.</strong> Os pedidos que sobem para a área passam a ir para ele nesse dia.</Aviso>
  {#if celular}
    <Cartao {titulo}><Fatos linhas={fatos} celular /></Cartao>
  {:else}
    <div class="dois">
      <Cartao titulo="A área da congregação"><Fatos linhas={fatos} /></Cartao>
      <p class="nota">A troca do pastor de área é da Geral. Para a congregação, nada muda além do nome.</p>
    </div>
  {/if}
{/if}

<style>
  .dois { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
