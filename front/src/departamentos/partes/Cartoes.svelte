<!-- Uma escolha em cartões (r39-campos-novo): a bola, o nome e a nota; o escolhido fica dourado. -->
<script lang="ts" generics="V extends string">
  let { rotulo, opcoes, valor, onescolher, colunas = 2 }: { rotulo: string; opcoes: readonly { readonly valor: V; readonly rotulo: string; readonly nota?: string }[]; valor: V | null; onescolher: (v: V) => void; colunas?: number } = $props();
  const nome = `c-${Math.random().toString(36).slice(2, 9)}`;
</script>

<fieldset>
  <legend>{rotulo}<span aria-hidden="true">*</span></legend>
  <div class="op" style:--colunas={colunas}>
    {#each opcoes as o (o.valor)}
      <label class:sel={o.valor === valor}><input type="radio" name={nome} value={o.valor} checked={o.valor === valor} onchange={() => onescolher(o.valor)} /><span class="tx"><strong>{o.rotulo}</strong>{#if o.nota}<small>{o.nota}</small>{/if}</span></label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
  legend { padding: 0 0 4px; font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  legend span { color: var(--sv-atr); }
  .op { display: grid; grid-template-columns: repeat(var(--colunas), minmax(0, 1fr)); gap: 8px; }
  label { display: flex; align-items: flex-start; gap: 9px; min-height: 40px; padding: 9px 11px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); cursor: pointer; }
  .sel { border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); background: var(--sv-alerta-fundo); }
  label:has(:focus-visible) { outline: 2px solid var(--sv-link); outline-offset: 2px; }
  input { appearance: none; flex: none; width: 18px; height: 18px; margin: 0; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-sup); cursor: pointer; }
  input:checked { border: 5px solid var(--sv-escolha); }
  input:focus { outline: none; box-shadow: none; border-radius: 9px; }
  .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
  strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
  @media (max-width: 640px) { small { display: none; } label { align-items: center; } }
</style>
