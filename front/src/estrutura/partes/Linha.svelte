<!-- Uma linha das listas do desenho (r28Pes): o ícone na caixinha (r32Ic) ou o número do domingo (r35Num), o título, a linha de baixo e, à direita,
     o que a tela puser (a etiqueta, o lápis, o "Pedir mudança"). `sel`: a linha marcada (o fundo dourado com a faixa à esquerda). Com `onabrir`, a
     linha inteira é um botão (no celular, tocar na linha abre). No celular, o título e a linha de baixo quebram em vez de cortar com "…" (#163, como
     no Financeiro; o título desde o I-4 do portão, com os nomes do tamanho real). -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../comum/Icone.svelte";
  import { tela } from "../../comum/tela.svelte";

  interface Props {
    titulo: string;
    /** o fim do título em vermelho ("Área 4 · sem líder") */
    tituloVerm?: string;
    sub?: string;
    /** a linha de baixo em vermelho ("sem líder local") */
    subVerm?: boolean;
    icone?: string;
    tom?: "verde" | "ouro" | "verm";
    /** no lugar do ícone, o número do domingo ("1º", "Último", "Sáb", "31") */
    num?: string;
    alt?: number;
    /** o título quebra em duas linhas em vez de cortar com "…" (os atalhos do mapa) */
    quebra?: boolean;
    sel?: boolean;
    /** o título em dourado (a ceia geral) */
    ouro?: boolean;
    onabrir?: (() => void) | undefined;
    rotulo?: string;
    direita?: Snippet;
  }
  let { titulo, tituloVerm = "", sub = "", subVerm = false, icone, tom = "verde", num, alt = 44, sel = false, ouro = false, quebra = false, onabrir, rotulo, direita }: Props = $props();
</script>

{#snippet corpo()}
  {#if num !== undefined}<span class="num" class:ouro={tom === "ouro"}>{num}</span>
  {:else if icone}<span class="ic {tom}" aria-hidden="true"><Icone nome={icone} tam={17} traco={2} /></span>{/if}
  <span class="txt"><strong class:ouro class:quebra={quebra || tela.celular}>{titulo}{#if tituloVerm}<span class="verm">{tituloVerm}</span>{/if}</strong>{#if sub}<small class:quebra={tela.celular} class:subVerm>{sub}</small>{/if}</span>
{/snippet}

<li class="linha" class:sel style:min-height="{alt}px">
  {#if onabrir}
    <button type="button" class="abre" aria-label={rotulo} onclick={onabrir}>{@render corpo()}</button>
  {:else}
    {@render corpo()}
  {/if}
  {#if direita}<span class="dir">{@render direita()}</span>{/if}
</li>

<style>
  .linha { display: flex; align-items: center; gap: 10px; list-style: none; }
  .linha + :global(.linha) { border-top: 1px solid var(--sv-linha); }
  .sel { background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; margin: 0 -14px; padding: 0 14px; }
  .abre { font: inherit; flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; background: transparent; border: 0; padding: 4px 0; text-align: left; cursor: pointer; color: inherit; align-self: stretch; }
  .abre:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 8px; }
  .ic { width: 32px; height: 32px; border-radius: 9px; flex: none; display: flex; align-items: center; justify-content: center; background: #DCFCE7; color: #15803D; }
  .ic.ouro { background: #FFF4D1; color: #8A5A00; }
  .ic.verm { background: #FDE4E4; color: #B91C1C; }
  .num { min-width: 46px; height: 28px; padding: 0 6px; border-radius: 8px; flex: none; box-sizing: border-box; background: #DCFCE7; color: #15803D; font-size: 12.5px; font-weight: 800;
    display: flex; align-items: center; justify-content: center; }
  .num.ouro { background: #FFF4D1; color: #8A5A00; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt strong.quebra { white-space: normal; overflow-wrap: anywhere; line-height: 1.3; }
  .txt strong.ouro { color: #8A5A00; font-weight: 700; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt .verm { color: #B91C1C; }
  .txt small.subVerm { color: #B91C1C; }
  .txt small.quebra { white-space: normal; overflow-wrap: anywhere; line-height: 1.3; }
  .dir { display: flex; align-items: center; gap: 8px; flex: none; }
</style>
