<!-- As que repetem todo mês (rodada 38, "r38-acompanhar"): cada série com o último valor; no dia 1º, a do mês nasce sozinha com esse valor, para
     conferir e mandar a nota. "Tirar" para a repetição (quem só vê não tem o "Tirar"; no celular também, pela regra: toda função do notebook vai ao celular). -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";
  import { iconeDoTipo, subRepete, type Nasceu, type Repete } from "../../despesas";
  import Valor from "./Valor.svelte";

  interface Props { celular: boolean; repetem: readonly Repete[]; nasceram: readonly Nasceu[]; podeTirar: boolean; tirando: number | null; ontirar: (r: Repete) => void }
  let { celular, repetem, nasceram, podeTirar, tirando, ontirar }: Props = $props();
</script>

<section class="car" aria-label="Repetem todo mês">
  <div class="car-topo"><h2>Repetem todo mês</h2><span class="etq azul">{repetem.length}</span></div>
  {#each repetem as r (r.serieId)}
    {@const sub = subRepete(r, nasceram.find((n) => n.serieId === r.serieId))}
    <div class="pes" style:min-height="44px">
      <span class="ic"><Icone nome={iconeDoTipo(r.tipo)} tam={17} traco={2} /></span>
      <span class="t"><strong>{r.tipo}</strong><span class="inteiro">{sub}</span></span>
      <span class="dir"><Valor c={r.valor} />
        {#if podeTirar}<button type="button" class="link" disabled={tirando !== null} aria-label="Tirar a repetição de {r.tipo}" onclick={() => ontirar(r)}>{tirando === r.id ? "tirando…" : "Tirar"}</button>{/if}
      </span>
    </div>
  {/each}
  <span class="nota">{celular ? "No dia 1º, nascem com o último valor: confira e mande a nota."
    : "No dia 1º, cada uma nasce com o último valor e espera você conferir o valor (a luz e a internet mudam) e mandar a nota. “Tirar” para a repetição."}</span>
</section>

<style>
  .dir { display: flex; align-items: center; gap: 10px; flex: none; }
</style>
