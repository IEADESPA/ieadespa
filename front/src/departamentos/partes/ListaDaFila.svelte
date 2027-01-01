<!-- A fila de quem confere (r38Lista): cada relatório que espera, com o que chama a atenção nele; o aberto fica marcado. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import Botao from "../../comum/Botao.svelte";
  import { pontoTexto, PREENCHEU, quando, SITUACAO } from "../relatorio";
  import type { ItemDaFila } from "../tipos";
  import Etiqueta from "./Etiqueta.svelte";
  let { itens, mes, aberto, comSigla, onabrir }: { itens: readonly ItemDaFila[]; mes: string; aberto: string; comSigla: boolean; onabrir: (i: ItemDaFila) => void } = $props();
  let quantos = $state(30);
  const daArea = (i: ItemDaFila) => (i.mudancasDaArea ? `${i.mudancasDaArea} ${i.mudancasDaArea === 1 ? "correção" : "correções"} da área` : "");
  const corrigiu = (i: ItemDaFila) => i.pontos.some((p) => p.tipo === "CORRIGIDO");
  function sub(i: ItemDaFila): string {
    if (i.acao === "ACEITAR") return [i.preenchidoPor && i.preenchidoPor !== "LOCAL" ? PREENCHEU[i.preenchidoPor] : "", i.pontos.length ? i.pontos.map((p) => pontoTexto(p, mes)).join("; ") : "nada para olhar", daArea(i)].filter(Boolean).join(" · ");
    const em = quando(i.enviadoEm).slice(0, 5);
    if (i.preenchidoPor && i.preenchidoPor !== "LOCAL") return `${PREENCHEU[i.preenchidoPor]} em ${em}`;
    return i.mudancasDaArea ? `corrigido pela área · ${i.mudancasDaArea} ${i.mudancasDaArea === 1 ? "mudança" : "mudanças"}` : `enviado em ${em} · ${corrigiu(i) ? "o local corrigiu o dinheiro" : "sem mudança"}`;
  }
</script>

<ul>
  {#each itens.slice(0, quantos) as i (`${i.departamento}/${i.congregacao}`)}
    {@const olhar = i.acao === "ACEITAR" ? i.pontos.length : 0}
    <li><button type="button" class:sel={aberto === `${i.departamento}/${i.congregacao}`} aria-current={aberto === `${i.departamento}/${i.congregacao}` ? "true" : undefined} onclick={() => onabrir(i)}>
      <span class="ic" class:verm={olhar} class:ouro={!olhar && i.acao === "CONFIRMAR" && corrigiu(i)}><Icone nome={olhar || (i.acao === "CONFIRMAR" && corrigiu(i)) ? "alerta" : i.acao === "ACEITAR" ? "check" : "doc"} tam={17} traco={2} /></span>
      <span class="tx"><strong>{comSigla ? `${i.sigla} · ` : ""}{i.congregacaoNome}</strong><small>{sub(i)}</small></span>
      {#if i.acao === "ACEITAR"}<Etiqueta tom={olhar ? "verm" : "verde"}>{olhar ? `${olhar} ${olhar === 1 ? "ponto" : "pontos"}` : "pronto"}</Etiqueta>
      {:else if i.situacao === "DEVOLVIDO"}<Etiqueta tom="verm">devolvido</Etiqueta>
      {:else if i.preenchidoPor && i.preenchidoPor !== "LOCAL"}<Etiqueta tom="azul">{PREENCHEU[i.preenchidoPor]}</Etiqueta>
      {:else}<Etiqueta tom={SITUACAO[i.situacao].tom}>{SITUACAO[i.situacao].rotulo}</Etiqueta>{/if}
    </button></li>
  {/each}
</ul>
{#if itens.length > quantos}<div><Botao tipo="texto" onclick={() => (quantos += 60)}>Ver mais {itens.length - quantos}</Botao></div>{/if}

<style>
  ul { list-style: none; margin: 0 -16px; padding: 0; }
  li + li { border-top: 1px solid var(--sv-linha); }
  button { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 47px; padding: 6px 16px 6px 13px; border: 0; border-left: 3px solid transparent; background: transparent; text-align: left; cursor: pointer; }
  button:hover { background: var(--sv-campo); }
  .sel, .sel:hover { background: var(--sv-alerta-fundo); border-left-color: var(--sv-ouro); }
  .ic { width: 32px; height: 32px; border-radius: 8px; flex: none; display: flex; align-items: center; justify-content: center; background: var(--sv-ok-fundo); color: var(--sv-ok); }
  .verm { background: var(--sv-atr-fundo); color: var(--sv-atr); }
  .ouro { background: var(--sv-pend-fundo); color: var(--sv-pend); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  small { font-size: 12px; color: var(--sv-suave); }
</style>
