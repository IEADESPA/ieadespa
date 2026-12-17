<!-- O TERMO EM PDF (r34-termo, "Dirigente de Vila Nova · o PDF"): as duas folhas A4 com o QR, iguais ao PDF, com "Baixar" e "Imprimir". Só para os
     quatro que baixam o PDF (a pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral), depois do aceite: o servidor confere de novo.
     No celular: o nome do arquivo com "Baixar" e uma folha por vez ("‹ Folha 1 · Folha 2 de 2"). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr } from "../../comum/formato";
  import FolhaTermo from "../partes/FolhaTermo.svelte";
  import { baixarPdf, imprimirPdf } from "../termos";
  import { inicio } from "../estado.svelte";
  import type { TermoAberto } from "../tipos";

  interface Props { termoId: number; celular: boolean; onnome: (n: string) => void }
  let { termoId, celular, onnome }: Props = $props();

  let termo = $state<TermoAberto | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<{ termo: TermoAberto }>(`/termos-posse/termo/${termoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { termo = r.dados.termo; onnome(r.dados.termo.pessoa); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // "você baixa porque deu a posse" (r34: "porque a pôs no cargo"); o Presidente e o Secretário Geral baixam todos
  const porque = $derived(inicio.dados?.assinante === "PRESIDENTE" ? "você baixa como Presidente"
    : inicio.dados?.assinante === "SECRETARIO" ? "você baixa como Secretário Geral" : "você baixa porque deu a posse");
  let folha = $state<1 | 2>(2);
  let ocupado = $state<"" | "baixar" | "imprimir">("");
  let erroPdf = $state("");
  async function baixar() {
    if (ocupado) return;
    ocupado = "baixar"; erroPdf = "";
    erroPdf = await baixarPdf(termoId);
    ocupado = "";
  }
  async function imprimir() {
    if (ocupado) return;
    ocupado = "imprimir"; erroPdf = "";
    erroPdf = await imprimirPdf(termoId);
    ocupado = "";
  }
</script>

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !termo}
  <Estado tipo="carregando" linhas={6} />
{:else if !termo.pdf}
  <Estado tipo="vazio" texto="O PDF deste termo (com o CPF e o endereço) é só da própria pessoa, de quem a pôs no cargo, do Presidente e do Secretário Geral, e só depois do aceite." />
{:else}
  {@const t = termo}
  <div class="pdf" class:celular>
    {#if celular}
      <div class="arq"><strong>{t.arquivo ?? `termo-${t.ano}.pdf`}</strong><button type="button" class="link" disabled={!!ocupado} onclick={() => void baixar()}>Baixar</button></div>
      {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
      <div class="uma"><FolhaTermo termo={t} {folha} largura={358} /></div>
      <div class="nav-folha">
        <button type="button" class="link" disabled={folha === 1} onclick={() => (folha = 1)}>‹ Folha 1</button>
        <strong>Folha {folha} de 2</strong>
        <button type="button" class="link" disabled={folha === 2} onclick={() => (folha = 2)}>Folha 2 ›</button>
      </div>
    {:else}
      <Cabecalho titulo="O termo de {t.ano} de {t.pessoa}" sub="em PDF, duas folhas A4, com o QR · {porque} · {dataBr(inicio.dados?.hoje ?? '')}">
        {#snippet acoes()}
          <Botao tipo="linha" icone="doc" ocupado={ocupado === "baixar"} onclick={() => void baixar()}>Baixar</Botao>
          <Botao tipo="linha" icone="impressora" ocupado={ocupado === "imprimir"} onclick={() => void imprimir()}>Imprimir</Botao>
        {/snippet}
      </Cabecalho>
      {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
      <div class="folhas"><FolhaTermo termo={t} folha={1} /><FolhaTermo termo={t} folha={2} /></div>
    {/if}
  </div>
{/if}

<style>
  .pdf { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .folhas { display: flex; gap: 16px; align-items: flex-start; justify-content: center; flex-wrap: wrap; }
  .arq { display: flex; align-items: center; gap: 8px; }
  .arq strong { flex: 1; min-width: 0; font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .uma { align-self: center; border-radius: 6px; overflow: hidden; box-shadow: 0 2px 10px rgba(0, 0, 0, .18); }
  .nav-folha { display: flex; align-items: center; justify-content: center; gap: 14px; font-size: 13px; color: var(--sv-texto); }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 6px 2px; }
  .link:disabled { color: var(--sv-suave); cursor: default; font-weight: 400; }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
</style>
