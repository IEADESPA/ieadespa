<!-- Os 3 passos de cada dízimo por Pix (o r20Passos3 das rodadas 20 a 22): Informado, Recibo de papel e Conferido no extrato (no celular,
     Informado, Recibo e Extrato). O feito tem o ✓ verde, o de agora o número no ouro e o que falta o número no contorno; o fio entre eles fica
     verde quando o passo de antes foi feito. Peça comum: a tesouraria (Finanças) e o membro (Minha vida, "Meus dízimos") usam a mesma. -->
<script lang="ts">
  import Icone from "./Icone.svelte";

  interface Props {
    /** quantos passos já foram feitos (1: informado; 2: o recibo de papel ligado; 3: conferido no extrato) */
    feitos: number;
    celular?: boolean;
  }
  let { feitos, celular = false }: Props = $props();

  const nomes = $derived(celular ? ["Informado", "Recibo", "Extrato"] : ["Informado", "Recibo de papel", "Conferido no extrato"]);
</script>

<ol class="passos" class:cel={celular} aria-label="Os passos do dízimo por Pix">
  {#each nomes as nome, i (nome)}
    {#if i}<li class="fio" class:feito={i < feitos} aria-hidden="true"></li>{/if}
    <li class="passo" class:feito={i < feitos} aria-current={i === feitos ? "step" : undefined}>
      {#if i < feitos}<span class="bola ok"><Icone nome="check" tam={11} traco={3} /></span>
      {:else}<span class="bola" class:agora={i === feitos}>{i + 1}</span>{/if}
      {nome}
    </li>
  {/each}
</ol>

<style>
  .passos { display: flex; align-items: center; gap: 6px; list-style: none; margin: 0; padding: 0; }
  .passo { display: flex; align-items: center; gap: 5px; white-space: nowrap; font-size: 12px; font-weight: 500; color: var(--sv-suave); }
  .passo.feito { font-weight: 700; color: var(--sv-titulo); }
  .cel .passo { font-size: 11.5px; }
  .fio { flex: 1; min-width: 8px; height: 2px; background: var(--sv-linha); }
  .fio.feito { background: var(--sv-ok); }
  .bola { width: 20px; height: 20px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 800;
    border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); box-sizing: border-box; }
  .cel .bola { width: 18px; height: 18px; }
  .bola.agora { border: 0; background: #FFB800; color: #0A2342; }
  .bola.ok { border: 0; background: var(--sv-ok); color: #FFFFFF; }
  :global(html[data-tema="escuro"]) .bola.ok { color: #0B1F3A; }
</style>
