<!-- "Trocar de bloco" (#316, o I1 do portão): a congregação com mais de um bloco com recibo em branco escolhe em qual lança. Só aparece com mais de um.
     Aberto, cada bloco pela faixa dos recibos e o próximo em branco ("60.151 a 60.200 · próximo 60.180"), com o de agora marcado. Dentro do bloco, os
     recibos continuam na ordem (o servidor confere). Esc e o clique fora fecham. -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";
  import type { BlocoParaLancar } from "../../tipos";
  import { textoFaixa } from "../../blocos";
  import { folhaTxt } from "../../lancamentos";

  interface Props {
    blocos: readonly BlocoParaLancar[];
    /** o primeiro recibo do bloco de agora */
    atual: number;
    celular?: boolean;
    ontrocar: (primeiraFolha: number) => void;
  }
  let { blocos, atual, celular = false, ontrocar }: Props = $props();

  let aberto = $state(false);
  let raiz = $state<HTMLElement | null>(null);
  let botao = $state<HTMLButtonElement | null>(null);

  function fora(e: MouseEvent): void { if (aberto && raiz && !raiz.contains(e.target as Node)) aberto = false; }
  function tecla(e: KeyboardEvent): void { if (aberto && e.key === "Escape") { aberto = false; botao?.focus(); } }
  function escolher(primeiraFolha: number): void {
    aberto = false;
    botao?.focus();
    if (primeiraFolha !== atual) ontrocar(primeiraFolha);
  }
</script>

<svelte:document onclick={fora} onkeydown={tecla} />

{#if blocos.length > 1}
  <div class="trocar" class:cel={celular} bind:this={raiz}>
    <button type="button" class="botao" aria-haspopup="listbox" aria-expanded={aberto} bind:this={botao} onclick={() => (aberto = !aberto)}>Trocar de bloco<Icone nome="setaBaixo" tam={12} traco={2.4} /></button>
    {#if aberto}
      <div class="lista" role="listbox" aria-label="Os blocos com recibo em branco">
        <span class="cab" aria-hidden="true">Em qual bloco lançar</span>
        {#each blocos as b (b.primeiraFolha)}
          <button type="button" role="option" aria-selected={b.primeiraFolha === atual} class:atual={b.primeiraFolha === atual} onclick={() => escolher(b.primeiraFolha)}>
            <span><strong>{textoFaixa(b)}</strong> · próximo {folhaTxt(b.proxima)}</span>
            {#if b.primeiraFolha === atual}<Icone nome="check" tam={16} traco={2.4} />{/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .trocar { position: relative; display: flex; flex: none; }
  .botao { border: 0; background: transparent; padding: 0; display: inline-flex; align-items: center; gap: 2px; font-size: 12px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .botao:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: 2px; border-radius: 4px; }
  .cel .botao { height: 44px; padding: 0 12px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; font-size: 13.5px; }
  /* a lista: como a do seletor de bloco da aba Folhas (r30) */
  .lista {
    position: absolute; top: calc(100% + 6px); left: 0; width: 300px; max-height: min(420px, 60vh); overflow-y: auto; overscroll-behavior: contain; z-index: 5; background: var(--sv-sup);
    border: 1px solid var(--sv-borda); border-radius: 12px; box-shadow: 0 12px 32px rgba(0, 0, 0, .18); padding: 6px; display: flex; flex-direction: column; gap: 2px;
  }
  .cel .lista { left: auto; right: 0; }
  .cab { font-size: 12px; font-weight: 700; color: var(--sv-suave); padding: 6px 10px 4px; }
  .lista button {
    display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 10px; border: 0; border-radius: 9px; background: transparent; text-align: left; flex: none;
    font-size: 13.5px; color: var(--sv-texto);
  }
  .lista button > span { flex: 1; min-width: 0; white-space: nowrap; }
  .lista strong { color: var(--sv-titulo); }
  .lista button.atual { background: #EEF4FF; }
  :global(html[data-tema="escuro"]) .lista button.atual { background: #13294A; }
  @media (hover: hover) { .lista button:not(.atual):hover { background: var(--sv-linha); } }
  .lista button:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: -2px; }
  .lista button :global(svg) { color: var(--sv-link); flex: none; }
</style>
