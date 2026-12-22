<!-- O CAMINHO em passos (r27; a importação e o pedido da carta): no notebook, as caixas lado a lado (a de agora em dourado); no celular, as bolinhas
     ligadas por um traço e "Passo X de N: ...". A bola tem sempre o número: verde (feito), dourada (agora) ou só o contorno (depois).
     `passos`: [título, subtítulo] de cada um; `agora`: o passo de agora, contando de 1; `onvoltar`: o passo 1, quando já feito, abre de novo (só ele): no notebook, a caixa
     do passo 1 vira botão; no celular, o "Voltar ao passo 1" (portão de 15/12, B-1: as bolinhas são pequenas demais para o dedo). -->
<script lang="ts">
  import Icone from "./Icone.svelte";
  interface Props { passos: readonly (readonly [string, string])[]; agora: number; celular: boolean; rotulo: string; onvoltar?: (() => void) | null }
  let { passos, agora, celular, rotulo, onvoltar = null }: Props = $props();

  const estado = (i: number): "ok" | "agora" | "depois" => (i + 1 < agora ? "ok" : i + 1 === agora ? "agora" : "depois");
  const atual = $derived(passos[agora - 1] ?? passos[0] ?? ["", ""]);
</script>

{#if celular}
  <div class="caminho cel">
    <ol class="bolas" aria-hidden="true">
      {#each passos as _, i (i)}
        {#if i}<li class="traco" class:feito={estado(i) !== "depois"}></li>{/if}
        <li class="bola p22 {estado(i)}">{i + 1}</li>
      {/each}
    </ol>
    <p class="onde"><strong>Passo {agora} de {passos.length}:</strong> {atual[0]} · {atual[1]}</p>
    {#if onvoltar && agora > 1}
      <button type="button" class="voltar" onclick={onvoltar} aria-label="Voltar ao passo 1: {passos[0]?.[0]}"><Icone nome="voltar" tam={15} traco={2.2} />Voltar ao passo 1</button>
    {/if}
  </div>
{:else}
  <ol class="caminho caixas" aria-label={rotulo}>
    {#each passos as p, i (i)}
      {@const e = estado(i)}
      <li class="caixa {e}" aria-current={e === "agora" ? "step" : undefined}>
        {#if e === "ok" && i === 0 && onvoltar}
          <button type="button" class="abrir" onclick={onvoltar} aria-label="Voltar ao passo 1: {p[0]}">
            <span class="bola p22 ok">1</span><span class="txt"><span class="t">{p[0]}</span><span class="s">{p[1]}</span></span>
          </button>
        {:else}
          <span class="bola p22 {e}">{i + 1}</span><span class="txt"><span class="t">{p[0]}</span><span class="s">{p[1]}</span></span>
        {/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  /* as cores do desenho (r27): o verde do feito e o dourado claro da caixa de agora */
  .caminho { --cam-verde: #166534; --cam-verde-texto: #FFFFFF; --cam-agora-fundo: #FFF4D1; }
  :global(html[data-tema="escuro"]) .caminho { --cam-verde: #86EFAC; --cam-verde-texto: #0B1F3A; --cam-agora-fundo: #3A2E0B; }
  .caixas { list-style: none; margin: 0; padding: 0; display: flex; align-items: stretch; gap: 6px; flex: none; }
  .caixa { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-radius: 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); }
  .caixa.agora { background: var(--cam-agora-fundo); border-color: var(--sv-ouro); }
  .abrir { all: unset; display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; cursor: pointer; border-radius: 8px; }
  .abrir:focus-visible { outline: 3px solid var(--sv-ouro); outline-offset: 2px; }
  @media (hover: hover) { .abrir:hover .t { text-decoration: underline; } }
  .txt { min-width: 0; line-height: 1.2; display: flex; flex-direction: column; }
  .t { font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .s { font-size: 11.5px; color: var(--sv-suave); }
  .bola { flex: none; display: flex; align-items: center; justify-content: center; font-weight: 800; border-radius: 50%; }
  .p22 { width: 22px; height: 22px; font-size: 12px; }
  .bola.ok { background: var(--cam-verde); color: var(--cam-verde-texto); }
  .bola.agora { background: var(--sv-ouro); color: #0A2342; }
  .bola.depois { border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); }
  .cel { display: flex; flex-direction: column; gap: 6px; flex: none; }
  .bolas { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 4px; }
  .traco { flex: 1; height: 2px; background: var(--sv-borda); }
  .traco.feito { background: var(--cam-verde); }
  .onde { font-size: 12.5px; color: var(--sv-texto); line-height: 1.35; }
  .onde strong { color: var(--sv-titulo); }
  .voltar { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; min-height: 44px;
    font-size: 13px; font-weight: 700; color: var(--sv-link); cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .voltar:focus-visible { outline: 3px solid var(--sv-ouro); outline-offset: 2px; border-radius: 6px; }
</style>
