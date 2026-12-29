<!-- Os três passos do aceite do termo (r33Passos, com a 1ª parte "O cargo" da r34): a parte lida tem o ✓ e se abre de novo; a de agora, em ouro;
     a que falta, com o número. No celular, os nomes curtos (Cargo, LGPD, Acesso). -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { PARTES } from "../termos";

  interface Props { atual: number; celular: boolean; onir?: (i: number) => void }
  let { atual, celular, onir }: Props = $props();
</script>

<ol class="passos" class:celular aria-label="As três partes do termo">
  {#each PARTES as p, i (p.nome)}
    {@const lida = i < atual}
    <li class:lida class:agora={i === atual} aria-current={i === atual ? "step" : undefined}>
      {#if lida && onir}
        <button type="button" onclick={() => onir(i)} aria-label="Ler de novo: {p.nome}">
          <span class="circ"><Icone nome="check" tam={celular ? 12 : 13} traco={3} /></span><span class="nome">{celular ? p.curto : p.nome}</span>
        </button>
      {:else}
        <span class="caixa">
          <span class="circ">{#if lida}<Icone nome="check" tam={celular ? 12 : 13} traco={3} />{:else}{i + 1}{/if}</span><span class="nome">{celular ? p.curto : p.nome}</span>
        </span>
      {/if}
    </li>
  {/each}
</ol>

<style>
  .passos { display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; flex: none; }
  .celular { gap: 4px; }
  li { flex: 1; min-width: 0; display: flex; }
  .caixa, button { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--sv-borda);
    background: var(--sv-sup); font: inherit; text-align: left; }
  .celular .caixa, .celular button { padding: 6px 7px; }
  button { cursor: pointer; }
  button:hover { border-color: var(--sv-campo-borda); }
  button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .agora .caixa { background: #FFF8E1; border: 2px solid #FFB800; padding: 7px 9px; }
  .celular .agora .caixa { padding: 5px 6px; }
  .circ { width: 20px; height: 20px; border-radius: 10px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800;
    border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); box-sizing: border-box; }
  .celular .circ { width: 18px; height: 18px; }
  .agora .circ { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .lida .circ { background: var(--sv-ok); border-color: var(--sv-ok); color: #FFFFFF; }
  .nome { font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .celular .nome { font-size: 11.5px; }
  .agora .nome { color: #0A2342; }
</style>
