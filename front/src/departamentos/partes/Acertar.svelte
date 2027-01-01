<!-- O comprovante que não bateu ou que falta depois de enviado (r39CompCorrige, "Mandar o Pix que falta"): a foto do que falta completa a que veio com menos;
     sem valor para completar, a foto certa entra no lugar. Serve a quem pode acertar agora (o local, no prazo; depois, a área e a Geral). -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { lerArquivo } from "../../financeiro/caixa";
  import { emReais } from "../../financeiro/lancamentos";
  import { anexar } from "../acoes";
  import type { Problema } from "../relatorio";
  import type { RelatorioDoMes } from "../tipos";

  let { r, p, onmudou }: { r: RelatorioDoMes; p: Problema; onmudou: (r: RelatorioDoMes) => void } = $props();
  let mandando = $state(false), erro = $state("");
  let completa = false, entrada: HTMLInputElement | undefined = $state();
  const de = $derived(p.destino === "GERAL" ? "da Geral" : "do local");
  function abrir(c: boolean) { completa = c; entrada?.click(); }
  async function foto(ev: Event) {
    const el = ev.currentTarget as HTMLInputElement, f = el.files?.[0];
    el.value = "";
    if (!f) return;
    mandando = true;
    const a = await lerArquivo(f);
    if (typeof a === "string") erro = a;
    else {
      const x = await anexar({ departamento: r.departamento.id, congregacao: r.congregacao.id, mes: r.mes }, p.destino, a, completa);
      if (x.ok) { erro = ""; ponte().avisar(x.dados.mensagem); onmudou(x.dados.relatorio); } else { erro = x.mensagem; avisarFalha(x); }
    }
    mandando = false;
  }
</script>

<div class="a">
  {#if p.completa}<Botao tam="pequeno" icone="camera" largo ocupado={mandando} onclick={() => abrir(true)}>Mandar o Pix de {emReais(p.falta)}</Botao>{/if}
  <Botao tam="pequeno" icone="clipe" largo ocupado={mandando} onclick={() => abrir(false)}>{p.visto === null ? `Mandar o comprovante ${de}` : "Trocar a foto pela certa"}</Botao>
  <input bind:this={entrada} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="sv-escondido" tabindex="-1" aria-label="Foto do comprovante {de}" onchange={(e) => void foto(e)} />
  {#if erro}<p role="alert">{erro}</p>{/if}
</div>

<style>
  .a { display: flex; flex-direction: column; gap: 8px; }
  p { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
