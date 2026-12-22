<!-- As duas partes do dinheiro (r39Divisao): o que vai para a Geral, pela regra, e o que fica no local. Ninguém digita nenhuma das duas; em cada uma, só a
     foto do comprovante. No local, a chave diz se o dinheiro está na conta da igreja: fora dela é só informação, sem comprovante. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { emReais } from "../../financeiro/lancamentos";
  import type { Conta } from "../relatorio";
  import type { Destino, DinheiroDoMes } from "../tipos";
  import Chave from "./Chave.svelte";
  import Comprovante from "./Comprovante.svelte";

  interface Props { d: DinheiroDoMes; conta: Conta; estreita?: boolean; edita: boolean; ocupado?: Destino | null; onfoto?: (d: Destino, f: File) => void; onconta?: (v: boolean) => void }
  let { d, conta, estreita = false, edita, ocupado = null, onfoto, onconta }: Props = $props();

  const ACEITOS = "image/jpeg,image/png,image/webp,application/pdf";
  const entradas: Record<string, HTMLInputElement | undefined> = $state({});
  function escolhido(ev: Event, destino: Destino) {
    const el = ev.currentTarget as HTMLInputElement, f = el.files?.[0];
    el.value = "";
    if (f) onfoto?.(destino, f);
  }
</script>

{#snippet parte(destino: Destino, valor: number | null, nada: string)}
  {@const fotos = d.comprovantes.filter((c) => c.destino === destino)}
  <div class="linha">
    <output class="trava">{#if !estreita}<Icone nome="cadeado" tam={13} traco={2} />{/if}<strong>{valor === null ? "—" : emReais(valor)}</strong></output>
    <div class="foto">
      {#if nada}<span class="nada">{nada}</span>
      {:else}
        {#each fotos as c (c.id)}<Comprovante {c} parte={valor} />{/each}
        {#if edita}
          <div class="botoes">
            <Botao tam="pequeno" icone="camera" largo ocupado={ocupado === destino} onclick={() => entradas[`foto${destino}`]?.click()}>{fotos.length ? "Trocar a foto" : "Tirar a foto"}</Botao>
            {#if !estreita}<Botao tam="pequeno" icone="clipe" desligado={ocupado === destino} onclick={() => entradas[`arq${destino}`]?.click()}>Arquivo</Botao>{/if}
            <input bind:this={entradas[`foto${destino}`]} type="file" accept={ACEITOS} capture={estreita ? undefined : "environment"} class="sv-escondido" tabindex="-1" aria-label="Foto do comprovante" onchange={(e) => escolhido(e, destino)} />
            {#if !estreita}<input bind:this={entradas[`arq${destino}`]} type="file" accept={ACEITOS} class="sv-escondido" tabindex="-1" aria-label="Arquivo do comprovante" onchange={(e) => escolhido(e, destino)} />{/if}
          </div>
        {:else if !fotos.length}<span class="nada">sem comprovante</span>{/if}
      {/if}
    </div>
  </div>
{/snippet}

<div class="partes" class:estreita>
  <section aria-label="Vai para a Geral">
    <header><h4>Vai para a Geral</h4><span class="regra">{d.regra ?? "sem a regra"}</span></header>
    {@render parte("GERAL", conta.geral, conta.geral === null ? "espera a regra da Secretaria Geral" : conta.geral === 0 ? "nada vai para a Geral" : "")}
  </section>
  <section aria-label="Fica no local">
    <header><h4>Fica no local</h4><Chave ligada={d.naContaDaIgreja} rotulo="na conta da igreja" desligado={!edita} onmudar={(v) => onconta?.(v)} /></header>
    {@render parte("LOCAL", conta.local, !d.naContaDaIgreja ? "só informação: não entra na conta" : conta.local === null ? "espera a regra da Secretaria Geral" : conta.local === 0 ? "nada ficou no local" : "")}
  </section>
</div>

<style>
  .partes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .estreita { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  section { border: 1px solid var(--sv-borda); border-radius: 12px; padding: 9px 11px; display: flex; flex-direction: column; gap: 7px; background: var(--sv-fundo); min-width: 0; }
  header { display: flex; align-items: center; gap: 8px; min-height: 28px; }
  h4 { flex: 1; font-size: 13px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .regra { font-size: 12px; color: var(--sv-suave); text-align: right; }
  .linha { display: flex; flex-direction: column; gap: 8px; }
  .estreita .linha { flex-direction: row; align-items: center; }
  .trava { height: 36px; border: 1px dashed var(--sv-campo-borda); border-radius: 8px; display: flex; align-items: center; gap: 6px; padding: 0 10px; color: var(--sv-suave); font-variant-numeric: tabular-nums; }
  .trava strong { margin-left: auto; font-size: 14px; font-weight: 800; color: var(--sv-titulo); white-space: nowrap; }
  .estreita .trava { min-width: 98px; flex: none; }
  .foto { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1; }
  .botoes { display: flex; gap: 8px; }
  .nada { font-size: 12px; color: var(--sv-suave); line-height: 1.35; }
</style>
