<!-- As camadas do mapa (r32Pils, aprovadas): cada pílula liga e desliga uma parte do desenho ("Congregação", "Pontos de culto", "Membros", "3 km";
     "Congregações", "Por bairro"). Ligada: o fundo azul-escuro; desligada: só a borda. A que não liga nada (`fixa`: "Parauapebas ▾", a cidade da lista)
     fica sempre escura. -->
<script lang="ts">
  interface Camada { readonly chave: string; readonly rotulo: string; readonly fixa?: boolean }
  interface Props { camadas: readonly Camada[]; ligadas: ReadonlySet<string>; ontrocar: (chave: string) => void }
  let { camadas, ligadas, ontrocar }: Props = $props();
</script>

<div class="camadas" role="group" aria-label="O que o mapa mostra">
  {#each camadas as c (c.chave)}
    {#if c.fixa}<span class="pil on">{c.rotulo}</span>
    {:else}<button type="button" class="pil" class:on={ligadas.has(c.chave)} aria-pressed={ligadas.has(c.chave)} onclick={() => ontrocar(c.chave)}>{c.rotulo}</button>{/if}
  {/each}
</div>

<style>
  .camadas { display: flex; gap: 6px; flex: none; overflow-x: auto; scrollbar-width: none; }
  .camadas::-webkit-scrollbar { display: none; }
  .pil { font: inherit; height: 28px; padding: 0 10px; border-radius: 16px; display: inline-flex; align-items: center; font-size: 12.5px; font-weight: 600; white-space: nowrap;
    border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); cursor: pointer; flex: none; box-sizing: border-box; }
  .pil.on { background: #0A2342; border-color: #0A2342; color: #FFFFFF; }
  span.pil { cursor: default; }
  button.pil:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  /* no celular as quatro cabem numa linha, como no desenho (r33MapaLocal) */
  @media (max-width: 420px) { .pil { padding: 0 8px; font-size: 12px; } }
</style>
