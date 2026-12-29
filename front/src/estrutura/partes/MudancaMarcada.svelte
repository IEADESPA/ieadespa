<!-- A mudança que já está marcada para a congregação (F10b; PARA CONFERIR, fora do desenho r35-mudar): mudar de área ou fechar, em que dia, e
     "Desmarcar" (só a Geral). Marcar de novo vale por cima da marcada. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Mais from "./Mais.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../agenda";
  import type { MudancaMarcada } from "../igrejas";

  interface Props { congregacaoId: number; marcada: MudancaMarcada; hoje: string; ondesmarcada: () => void }
  let { congregacaoId, marcada, hoje, ondesmarcada }: Props = $props();

  const quando = $derived(marcada.em === hoje ? "hoje" : `em ${dataBr(marcada.em)}`);
  let enviando = $state(false);
  async function desmarcar() {
    if (enviando) return;
    enviando = true;
    const r = await pedir<{ tipo: string; em: string }>(`/estrutura-igrejas/desmarcar/${congregacaoId}`, { metodo: "POST", corpo: {} });
    enviando = false;
    if (!r.ok) { ponte().avisar(r.mensagem, "erro"); avisarFalha(r); return; }
    ponte().avisar("Desmarcado: nada muda nesta congregação.", "sucesso");
    ondesmarcada();
  }
</script>

<Aviso tom="alerta">
  {#if marcada.tipo === "AREA"}
    <strong>Já está marcado: passa para a {marcada.area?.nome ?? "outra área"} {quando}.</strong> Marcar de novo vale por cima.
  {:else}
    <strong>Já está marcado: fecha e se junta a {marcada.recebe?.nome ?? "outra congregação"} {quando}.</strong> Marcar de novo vale por cima.
  {/if}
  {#snippet acao()}<Mais onclick={() => void desmarcar()} rotulo="Desmarcar a mudança">{enviando ? "Desmarcando…" : "Desmarcar"}</Mais>{/snippet}
</Aviso>
