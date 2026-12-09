<!-- O aviso da congregação nova na área (rodada 35, r35IgArea, aprovada): "Congregação nova na sua área: Nova Carajás (nº 46), aberta hoje pela
     Secretaria Geral. A diretoria começa vaga." — na ficha da área, para quem alcança a área inteira, nos 30 dias depois da abertura. "Pôr o dirigente"
     abre a diretoria da congregação nova. Avisa a ficha quais são as novas (a linha da lista ganha a marca "nova").
     F10b (r35MuArea, aprovada): a congregação que chega numa mudança de área marcada — "Recanto (nº 30) passa para a sua área em 01/03/2027. Os relatórios
     de antes continuam com a Área 2; os de março em diante vêm para você." (a Geral, que vê a ficha de qualquer área, lê o nome da área). -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Mais from "./Mais.svelte";
  import { pedir } from "../../comum/api";
  import { ir, inicio } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { abertaQuando, comNumero, diaMes, mesDe, type AvisosDaArea, type Chegando } from "../igrejas";

  interface Props { areaId: number; areaNome?: string; onnovas?: (ids: ReadonlySet<number>) => void; onchegando?: (lista: readonly Chegando[]) => void }
  let { areaId, areaNome = "", onnovas, onchegando }: Props = $props();
  const geral = $derived(inicio.dados?.nivel === "geral");
  /** "março" quando começa no dia 1º; senão, "01/03" */
  const depois = (em: string) => (em.slice(8, 10) === "01" ? mesDe(em) : diaMes(em));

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
      onchegando?.(r.dados.chegando ?? []);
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
  {#each dados.chegando ?? [] as x (x.id)}
    <Aviso tom="alerta">
      <strong>{comNumero(x.nome, x.numero)} passa para {geral && areaNome ? `a ${areaNome}` : "a sua área"} em {dataBr(x.em)}.</strong>
      {x.de ? `Os relatórios de antes continuam com a ${x.de}` : "Os relatórios de antes continuam onde estavam"}; os de {depois(x.em)} em diante vêm para {geral && areaNome ? "ela" : "você"}.
    </Aviso>
  {/each}
{/if}
