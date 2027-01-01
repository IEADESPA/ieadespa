<!-- AS FECHADAS (só a Geral, em "Áreas e números", e só quando há): a que fechou e a que já estava inativa, com o nome, o número que cada uma guarda e o
     dia. Congregação não se exclui (decisão dele de 30/12/2026: o registro das filiais fica): o "Reabrir" (#277) a traz de volta com o mesmo número. -->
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
        {#snippet direita()}<Botao tipo="linha" tam="pequeno" rotulo={`Reabrir ${c.nome}`} onclick={() => ir({ tela: "reabrir", congregacaoId: c.id })}>Reabrir</Botao>{/snippet}
      </Linha>
    {/each}
  </ul>
</Cartao>

<style>
  .lista { list-style: none; margin: 0; padding: 0; }
</style>
