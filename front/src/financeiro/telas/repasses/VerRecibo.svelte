<!-- O recibo inteiro, por cima da tela ("Ver o recibo inteiro ›" do 4º passo e o "Ver" da lista da congregação): o papel do tamanho de verdade (no
     celular, do tamanho da tela). Esc ou "Fechar" volta. O recibo aceito tem "Imprimir" (#155): a folha A4, com o código impresso; a prévia não
     imprime (o número é o previsto e o código ainda não existe). -->
<script lang="ts">
  import { onMount } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import type { DadosDoRecibo } from "../../tipos";
  import ReciboPapel from "./ReciboPapel.svelte";
  import { imprimirRecibo } from "./imprimirRecibo";

  interface Props { d: DadosDoRecibo; previa: boolean; celular: boolean; onfechar: () => void }
  let { d, previa, celular, onfechar }: Props = $props();

  let botao = $state<HTMLButtonElement | null>(null);
  const largura = $derived(celular ? Math.min(420, Math.max(280, (typeof window === "undefined" ? 390 : window.innerWidth) - 28)) : 420);
  onMount(() => { botao?.focus(); });
  let imprimindo = $state(false);
  async function imprimir(): Promise<void> {
    imprimindo = true;
    try { await imprimirRecibo(d); } finally { imprimindo = false; }
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === "Escape") onfechar(); }} />

<div class="fundo" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onfechar(); }}>
  <div class="janela" role="dialog" aria-modal="true" aria-label={previa ? "A prévia do recibo" : `O recibo do repasse nº ${d.numero}`}>
    <div class="topo">
      <strong>{previa ? "Assim sai o recibo" : `Recibo nº ${d.numero}`}</strong>
      {#if !previa}<button type="button" class="fechar" disabled={imprimindo} aria-busy={imprimindo} onclick={() => void imprimir()}><Icone nome="impressora" tam={16} traco={2} />Imprimir</button>{/if}
      <button bind:this={botao} type="button" class="fechar" onclick={onfechar}><Icone nome="fechar" tam={16} traco={2.2} />Fechar</button>
    </div>
    {#if previa}<p class="nota">O número é o próximo do ano; o QR e o código saem ao aceitar.</p>{/if}
    <ReciboPapel {d} {largura} />
  </div>
</div>

<style>
  .fundo { position: fixed; inset: 0; z-index: 60; background: rgba(10, 35, 66, .45); display: flex; align-items: flex-start; justify-content: center; overflow: auto; padding: 24px 14px; }
  .janela { background: var(--sv-sup); border-radius: 14px; padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 8px; box-shadow: 0 20px 50px rgba(10, 35, 66, .3); }
  .topo { display: flex; align-items: center; gap: 10px; }
  .topo strong { flex: 1; font-size: 15px; color: var(--sv-titulo); }
  .fechar { font: inherit; cursor: pointer; height: 34px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo);
    font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
  .fechar:disabled { opacity: .6; cursor: default; }
  .nota { font-size: 12px; color: var(--sv-suave); }
</style>
