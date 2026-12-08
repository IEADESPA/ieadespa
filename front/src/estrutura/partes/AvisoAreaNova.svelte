<!-- O aviso da congregação nova na área (rodada 35, r35IgArea, aprovada): "Congregação nova na sua área: Nova Carajás (nº 46), aberta hoje pela
     Secretaria Geral. A diretoria começa vaga." — na ficha da área, para quem alcança a área inteira, nos 30 dias depois da abertura. "Pôr o dirigente"
     abre a diretoria da congregação nova. Avisa a ficha quais são as novas (a linha da lista ganha a marca "nova"). -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Mais from "./Mais.svelte";
  import { pedir } from "../../comum/api";
  import { ir } from "../estado.svelte";
  import { abertaQuando, type AvisosDaArea } from "../igrejas";

  interface Props { areaId: number; onnovas?: (ids: ReadonlySet<number>) => void }
  let { areaId, onnovas }: Props = $props();

  let dados = $state<AvisosDaArea | null>(null);
  $effect(() => {
    const id = areaId;
    const ctl = new AbortController();
    dados = null;
    void (async () => {
      // o aviso é parte da ficha, não a ficha: se não puder ser lido, a ficha abre sem ele
      const r = await pedir<AvisosDaArea>(`/estrutura-igrejas/area/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted || !r.ok) return;
      dados = r.dados;
      onnovas?.(new Set(r.dados.novas.map((n) => n.id)));
    })();
    return () => ctl.abort();
  });
</script>

{#if dados}
  {#each dados.novas as n (n.id)}
    <Aviso tom="alerta">
      <strong>Congregação nova na sua área:</strong> {n.nome}{n.numero !== null ? ` (nº ${n.numero})` : ""}, {abertaQuando(n.abertaEm, dados.hoje)} pela Secretaria Geral.{n.semDirigente ? " A diretoria começa vaga." : ""}
      {#snippet acao()}{#if n.semDirigente}<Mais onclick={() => ir({ tela: "ficha", congregacaoId: n.id, aba: "diretoria" })}>Pôr o dirigente</Mais>{/if}{/snippet}
    </Aviso>
  {/each}
{/if}
