<!-- Um campo de texto curto dos formulários das regras: o rótulo, a caixa e, dentro dela, o que vem antes ou depois ("R$", "%"). -->
<script lang="ts">
  let { rotulo, valor, oninput, obrigatorio = false, antes = "", depois = "", numero = false, maximo = 80, nota = "", ruim = false }: { rotulo: string; valor: string; oninput: (v: string) => void; obrigatorio?: boolean; antes?: string; depois?: string;
    numero?: boolean; maximo?: number; nota?: string; ruim?: boolean } = $props();
  const uid = `t-${Math.random().toString(36).slice(2, 9)}`;
</script>

<div class="t">
  <label for={uid}>{rotulo}{#if obrigatorio}<span aria-hidden="true">*</span>{/if}</label>
  <span class="caixa" class:ruim>{#if antes}<span class="lado">{antes}</span>{/if}<input id={uid} class:numero autocomplete="off" inputmode={numero ? "decimal" : "text"} maxlength={maximo} required={obrigatorio} aria-invalid={ruim} aria-describedby={nota ? `${uid}n` : undefined} value={valor} oninput={(e) => oninput(e.currentTarget.value)} />{#if depois}<span class="lado">{depois}</span>{/if}</span>
  {#if nota}<small id="{uid}n">{nota}</small>{/if}
</div>

<style>
  .t { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  label { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  label span { color: var(--sv-atr); }
  .caixa { display: flex; align-items: center; gap: 6px; height: 42px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 8px; background: var(--sv-campo); }
  .caixa:focus-within { border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  .ruim { border-color: var(--sv-atr); }
  .lado { font-size: 13.5px; color: var(--sv-suave); }
  input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; padding: 0; font: inherit; font-size: 13.5px; color: var(--sv-titulo); }
  /* a caixa é que mostra o foco: o anel da casca, no campo de dentro, ficaria dobrado */
  input:focus { outline: none; box-shadow: none; }
  .numero { font-weight: 700; font-variant-numeric: tabular-nums; }
  small { font-size: 12px; color: var(--sv-suave); }
  @media (max-width: 640px) { input { font-size: 16px; } }
</style>
