<!-- A lista das despesas da congregação (rodada 38, "r38-acompanhar"): cada uma com o ícone do tipo, o tipo e o detalhe, a data, a marca da Geral
     (fixa ou comum), a repetição e o que aconteceu; à direita, "falta a nota", o valor e a situação. Pela data, a mais nova primeiro; a que nasceu (a que
     repete, no dia 1º com o último valor) entra no dia 1º, com "confira e mande", depois das outras do mesmo dia. No celular, a linha de baixo diz só o
     que aconteceu e a situação sai (como o desenho). -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";
  import { dm } from "../../saldos";
  import { ETIQUETA_NASCEU, etiquetaDaSituacao, iconeDoTipo, marcasDa, oQueAconteceu, tituloDa, type Despesa, type Nasceu } from "../../despesas";
  import Valor from "./Valor.svelte";

  interface Props {
    celular: boolean;
    titulo: string;
    despesas: readonly Despesa[];
    nasceram: readonly Nasceu[];
    /** a linha aberta à direita (a despesa pelo id; a que nasceu pela série) */
    aberta?: { readonly id?: number; readonly serieId?: number } | null;
    onabrir: (d: Despesa) => void;
    onnasceu: (n: Nasceu) => void;
    /** o caixa da congregação: zerado ou negativo, a que espera a Geral espera também o dinheiro */
    caixa?: number | undefined;
    /** a lista ao lado da despesa aberta (no notebook): as linhas curtas do celular, sem a data e sem a situação (o desenho) */
    curta?: boolean;
  }
  let { celular, titulo, despesas, nasceram, aberta = null, onabrir, onnasceu, caixa, curta = false }: Props = $props();
  const curto = $derived(celular || curta);
  const total = $derived(despesas.length + nasceram.length);
  // uma lista só, pela data (a mais nova primeiro); no mesmo dia, a despesa antes da que nasceu (a ordem do servidor fica entre as despesas)
  type Item = { k: "d"; dia: string; d: Despesa } | { k: "n"; dia: string; n: Nasceu };
  const itens = $derived.by((): Item[] => {
    const todos: Item[] = [...despesas.map((d) => ({ k: "d" as const, dia: d.dia, d })), ...nasceram.map((n) => ({ k: "n" as const, dia: n.serieMes, n }))];
    return todos.map((x, i) => ({ x, i })).sort((a, b) => (a.x.dia === b.x.dia ? a.i - b.i : a.x.dia < b.x.dia ? 1 : -1)).map((y) => y.x);
  });
</script>

<section class="car" aria-label={titulo}>
  <div class="car-topo"><h2>{titulo}</h2><span class="etq azul">{total}</span></div>
  {#each itens as it (it.k === "d" ? `d${it.d.id}` : `s${it.n.serieId}`)}
    {#if it.k === "n"}
    {@const n = it.n}
    <button type="button" class="pes" class:sel={aberta?.serieId === n.serieId} style:min-height="{celular ? 48 : 47}px" onclick={() => onnasceu(n)}>
      <span class="ic"><Icone nome={iconeDoTipo(n.tipo)} tam={17} traco={2} /></span>
      <span class="t"><strong>{tituloDa(n.tipo, n.detalhe, curto)}</strong><span>{curto ? "nasceu com o último valor" : `${dm(n.serieMes)} · repete · nasceu com o último valor`}</span></span>
      <span class="dir"><Valor c={n.valor} />{#if !curto}<span class="sit"><span class="etq {ETIQUETA_NASCEU.tom}">{ETIQUETA_NASCEU.texto}</span></span>{/if}</span>
    </button>
    {:else}
    {@const d = it.d}
    {@const e = etiquetaDaSituacao(d)}
    {@const marcas = marcasDa(d)}
    <button type="button" class="pes" class:sel={aberta?.id === d.id} style:min-height="{celular ? 48 : 47}px" onclick={() => onabrir(d)}>
      <span class="ic" class:verm={d.faltaNota}><Icone nome={iconeDoTipo(d.tipo)} tam={17} traco={2} /></span>
      <span class="t"><strong>{tituloDa(d.tipo, d.detalhe, curto)}</strong><span>{curto ? oQueAconteceu(d, caixa) : `${dm(d.dia)} · ${marcas ? `${marcas} · ` : ""}${oQueAconteceu(d, caixa)}`}</span></span>
      <span class="dir">
        {#if d.faltaNota}<span class="etq verm"><Icone nome="camera" tam={12} traco={2.4} />{curto ? "sem nota" : "falta a nota"}</span>{/if}
        <Valor c={d.valor} />
        {#if !curto}<span class="sit"><span class="etq {e.tom}">{e.texto}</span></span>{/if}
      </span>
    </button>
    {/if}
  {:else}
    <p class="vazio">Nenhuma despesa neste mês.</p>
  {/each}
</section>

<style>
  .dir { display: flex; align-items: center; gap: 8px; flex: none; }
  .sit { width: 128px; display: flex; justify-content: flex-end; }
  .vazio { padding: 12px 0; font-size: 13.5px; color: var(--sv-suave); }
</style>
