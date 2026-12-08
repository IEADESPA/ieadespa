<!-- Um campo dos formulários da agenda, no jeito do desenho (r17Campo, r33Texto): o rótulo pequeno em cima (com a nota cinza ao lado), a caixa com o
     ícone à esquerda e o controle dentro (o <input>, o <select> ou o <textarea> que a tela põe). `fixo`: a caixa só mostra (o cadeado do "O culto do
     padrão"). r37 (08/12): `obrig` (o asterisco vermelho), `dica` (a linha cinza embaixo) e `erro` (a borda e a linha vermelhas, no lugar da dica). -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../comum/Icone.svelte";

  interface Props { rotulo: string; para?: string; nota?: string; icone?: string; fixo?: boolean; texto?: boolean; obrig?: boolean; dica?: string; erro?: string; children: Snippet }
  let { rotulo, para, nota, icone, fixo = false, texto = false, obrig = false, dica, erro, children }: Props = $props();
</script>

<div class="campo">
  {#if para}<label class="rot" for={para}>{rotulo}{#if obrig}<span class="obrig" aria-hidden="true">*</span>{/if}{#if nota}<span class="nota">{` · ${nota}`}</span>{/if}</label>
  {:else}<span class="rot">{rotulo}{#if obrig}<span class="obrig" aria-hidden="true">*</span>{/if}{#if nota}<span class="nota">{` · ${nota}`}</span>{/if}</span>{/if}
  <div class="caixa" class:fixo class:texto class:com-erro={!!erro}>
    {#if icone}<span class="ic" aria-hidden="true"><Icone nome={icone} tam={16} traco={2} /></span>{/if}
    {@render children()}
  </div>
  {#if erro}<span class="erro" role="alert"><Icone nome="alerta" tam={13} traco={2.2} />{erro}</span>
  {:else if dica}<span class="dica">{dica}</span>{/if}
</div>

<style>
  .campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .nota { font-weight: 400; color: var(--sv-suave); }
  .obrig { color: var(--sv-atr); }
  .caixa.com-erro { border: 1.5px solid var(--sv-atr); }
  .erro { display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--sv-atr); }
  .dica { font-size: 11.5px; line-height: 1.35; color: var(--sv-suave); }
  .caixa { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); color: var(--sv-suave); }
  .caixa:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  .caixa.fixo { color: var(--sv-suave); border-style: dashed; background: transparent; }
  .caixa.texto { align-items: stretch; padding: 0; }
  .ic { display: flex; flex: none; }
  .caixa :global(input), .caixa :global(select), .caixa :global(textarea) { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; padding: 9px 0; }
  .caixa :global(select) { cursor: pointer; }
  .caixa :global(textarea) { padding: 8px 11px; line-height: 1.4; resize: vertical; min-height: 58px; }
  .caixa :global(.valor) { font-size: 13.5px; color: var(--sv-texto); padding: 9px 0; }
  /* no celular, a letra de 16 px: o navegador não dá zoom ao tocar */
  @media (max-width: 640px) { .caixa :global(input), .caixa :global(select), .caixa :global(textarea) { font-size: 16px; } .caixa { min-height: 44px; } }
</style>
