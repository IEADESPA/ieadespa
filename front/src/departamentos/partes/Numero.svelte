<!-- Um número do relatório (r39Grade): o rótulo, a marca de onde ele vem e a caixa. Travado, a caixa é tracejada e não se digita. O dinheiro mostra
     "R$ 60,00" e, com o dedo dentro, só o que se digita. `antes`: o valor antigo, riscado, de quem está corrigindo. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { lerDigitado, mostrar } from "../relatorio";
  import type { CampoDoMes } from "../tipos";
  import OrigemDe, { type Origem } from "./Origem.svelte";

  interface Props {
    rotulo: string; tipo?: CampoDoMes["tipo"]; valor: number; de?: Origem | undefined; travado?: boolean; cadeado?: boolean; antes?: number | undefined;
    /** o texto que a pessoa digitou e ainda não virou número guardado (null = mostra o valor) */
    texto?: string | null;
    /** sem nada digitado, a caixa fica em branco (os domingos), no lugar do zero */
    vazio?: boolean; ondigitar?: (t: string) => void; onsair?: () => void;
  }
  let { rotulo, tipo = "INTEIRO", valor, de, travado = false, cadeado = true, antes, texto = null, vazio = false, ondigitar, onsair }: Props = $props();

  const uid = `n-${Math.random().toString(36).slice(2, 9)}`;
  let dentro = $state(false);
  const cru = $derived(tipo === "MOEDA" ? (valor / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, useGrouping: false }) : String(valor));
  const lido = $derived(texto === null ? valor : lerDigitado({ tipo }, texto));
  const naCaixa = $derived(dentro ? texto ?? cru : vazio && texto === "" ? "" : lido === null ? texto ?? "" : mostrar(tipo, lido));
  function entrar(ev: FocusEvent) { dentro = true; const el = ev.currentTarget as HTMLInputElement; setTimeout(() => el.select(), 0); }
</script>

<div class="n">
  <span class="cab"><label for={uid}>{rotulo}</label>{#if de}<OrigemDe {de} curta />{/if}</span>
  {#if travado}
    <output id={uid} class="caixa trava" class:moeda={tipo === "MOEDA"}>{#if cadeado}<Icone nome="cadeado" tam={13} traco={2} />{/if}<strong>{mostrar(tipo, valor)}</strong></output>
  {:else}
    <span class="caixa campo" class:ruim={lido === null && !dentro}>
      {#if antes !== undefined && antes !== lido}<s>{mostrar(tipo, antes)}</s>{/if}
      <input id={uid} type="text" inputmode={tipo === "MOEDA" ? "decimal" : "numeric"} autocomplete="off" maxlength={tipo === "MOEDA" ? 14 : 6} value={naCaixa} aria-invalid={lido === null && !dentro ? true : undefined}
        onfocus={entrar} onblur={() => { dentro = false; onsair?.(); }} oninput={(e) => ondigitar?.(e.currentTarget.value)} />
    </span>
  {/if}
</div>

<style>
  .n { display: flex; flex-direction: column; gap: 4px; min-width: 0; justify-content: flex-end; }
  .cab { display: flex; align-items: center; gap: 6px; min-height: 20px; }
  label { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); line-height: 1.25; }
  .caixa { height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-variant-numeric: tabular-nums; font-size: 14px; color: var(--sv-titulo); min-width: 0; }
  .trava { border: 1px dashed var(--sv-campo-borda); padding: 0 10px; color: var(--sv-suave); }
  .trava strong { margin-left: auto; font-weight: 800; color: var(--sv-titulo); white-space: nowrap; }
  .campo { border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); }
  .campo:focus-within { border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  .ruim { border-color: var(--sv-atr); }
  s { padding-left: 10px; font-size: 13px; color: var(--sv-suave); white-space: nowrap; }
  input { flex: 1; width: 0; height: 100%; border: 0; background: transparent; padding: 0 10px; text-align: right; font: inherit; font-weight: 600; color: inherit; border-radius: 8px; }
  input:focus { outline: none; }
  @media (max-width: 640px) { .caixa { height: 38px; } input { font-size: 16px; } }
</style>
