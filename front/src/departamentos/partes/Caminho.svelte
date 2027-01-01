<!-- Os 5 passos do relatório (r39Janelas): a bola verde (feito), dourada (agora) ou vazia (depois), o que se faz e até quando. -->
<script lang="ts">
  import type { PassoDoCaminho } from "../relatorio";
  let { passos }: { passos: readonly PassoDoCaminho[] } = $props();
</script>

<ol>
  {#each passos as p, i (i)}
    <li class={p.estado}><span class="bola" aria-hidden="true">{i + 1}</span><span class="rot">{p.rotulo}{#if p.estado === "agora"}<span class="sv-escondido"> (agora)</span>{/if}</span>{#if p.nota}<span class="nota">{p.nota}</span>{/if}</li>
  {/each}
</ol>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: center; gap: 10px; min-height: 34px; padding: 3px 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.35; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .bola { width: 22px; height: 22px; border-radius: 11px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11.5px; font-weight: 800; border: 1px solid var(--sv-campo-borda); color: var(--sv-suave); }
  .feito .bola { background: #166534; border-color: #166534; color: #FFFFFF; }
  .agora .bola { background: var(--sv-ouro); border-color: var(--sv-ouro); color: var(--sv-ouro-texto); }
  .agora { font-weight: 800; }
  .rot { flex: 1; min-width: 0; }
  .nota { flex: none; max-width: 55%; text-align: right; font-size: 12px; font-weight: 400; color: var(--sv-suave); }
</style>
