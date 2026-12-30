<!-- Blocos de recibo (rodada 17, opção 1 de cada aba): "Blocos" (r17-blocos), "Folhas do bloco" (r17-blocos-folhas) e "Livro de entrada e saída"
     (r17-blocos-livro). Cada aba é uma peça em blocos/; o alto comum (título, nível e as abas) está em blocos/Cabecalho.svelte.
     Por cima das abas, o lote da gráfica (#155, só a Tesouraria Geral): cadastrar (r27-lote-grafica), a chegada e os blocos que vieram
     (r28-lote-chegada); e o registro dos blocos que já estão com uma congregação (#316). -->
<script lang="ts">
  import { nav, type AbaBlocos } from "../estado.svelte";
  import Lista from "./blocos/Lista.svelte";
  import Folhas from "./blocos/Folhas.svelte";
  import Livro from "./blocos/Livro.svelte";
  import LoteCadastrar from "./blocos/LoteCadastrar.svelte";
  import LoteChegada from "./blocos/LoteChegada.svelte";
  import LotePronto from "./blocos/LotePronto.svelte";
  import JaEntregues from "./blocos/JaEntregues.svelte";

  interface Props { aba: AbaBlocos; celular: boolean }
  let { aba, celular }: Props = $props();
  const lote = $derived(nav.rota.tela === "blocos" ? (nav.rota.lote ?? null) : null);
</script>

{#if lote?.parte === "cadastrar"}
  <LoteCadastrar {celular} />
{:else if lote?.parte === "ja-estavam"}
  <JaEntregues {celular} />
{:else if lote?.parte === "chegada"}
  {#key lote.id}<LoteChegada id={lote.id} {celular} />{/key}
{:else if lote?.parte === "blocos"}
  {#key lote.id}<LotePronto id={lote.id} feito={lote.feito} {celular} />{/key}
{:else if aba === "folhas"}
  <Folhas {celular} />
{:else if aba === "livro"}
  <Livro {celular} />
{:else}
  <Lista {celular} />
{/if}
