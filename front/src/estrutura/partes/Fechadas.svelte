<!-- AS FECHADAS (#333, 30/12/2026; só a Geral, em "Áreas e números", e só quando há), no jeito das "Excluídas": a que fechou e a que já estava inativa guardam o
     número delas, e daqui a Geral chega à tela de excluir. Reabrir uma fechada é a #277. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Linha from "./Linha.svelte";
  import { ir } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import type { AreasDaGeral } from "../igrejas";

  interface Props { lista: AreasDaGeral["fechadas"] }
  let { lista }: Props = $props();
</script>

<Cartao titulo={`Fechadas · ${lista.length}`}>
  <ul class="lista">
    {#each lista as c (c.id)}
      <Linha num={c.numero === null ? "—" : String(c.numero)} titulo={c.nome} sub={c.fechadaEm ? `fechada em ${dataBr(c.fechadaEm)}` : "fechada"} alt={44}>
        {#snippet direita()}<Botao tipo="linha" tam="pequeno" rotulo={`Excluir ${c.nome}`} onclick={() => ir({ tela: "excluir", congregacaoId: c.id })}>Excluir</Botao>{/snippet}
      </Linha>
    {/each}
  </ul>
</Cartao>

<style>
  .lista { list-style: none; margin: 0; padding: 0; }
</style>
