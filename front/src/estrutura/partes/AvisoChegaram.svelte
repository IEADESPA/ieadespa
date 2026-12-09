<!-- O aviso dos que chegaram (F10b; o aviso do r35MuLocal, no resumo da ficha da congregação que recebeu): "64 membros chegaram de Monte Sião em
     28/02/2027, quando ela fechou e se juntou a Vila Nova." e "Ver quem chegou" (a tela r35MuLocal). Só nos 30 dias depois do fechamento; sem
     chegada, nada aparece. O aviso é parte da ficha: se não puder ser lido, a ficha abre sem ele. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Mais from "./Mais.svelte";
  import { pedir } from "../../comum/api";
  import { ir } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { chegaramQuantos, type Chegada } from "../igrejas";

  interface Props { congregacaoId: number }
  let { congregacaoId }: Props = $props();

  let dados = $state<Chegada | null>(null);
  $effect(() => {
    const id = congregacaoId;
    const ctl = new AbortController();
    dados = null;
    void (async () => {
      const r = await pedir<Chegada>(`/estrutura-igrejas/chegaram/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted || !r.ok) return;
      dados = r.dados;
    })();
    return () => ctl.abort();
  });
</script>

{#if dados?.chegada}
  {@const ch = dados.chegada}
  {@const n = ch.pessoas.length}
  <Aviso tom="alerta">
    <strong>{chegaramQuantos(ch.membros, n - ch.membros)} {n === 1 ? "chegou" : "chegaram"} de {ch.de.nome} em {dataBr(ch.em)}</strong>, quando ela fechou e se juntou
    a {ch.recebe}.
    {#snippet acao()}<Mais onclick={() => ir({ tela: "chegaram", congregacaoId })}>Ver quem chegou</Mais>{/snippet}
  </Aviso>
{/if}
