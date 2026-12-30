<!-- Os blocos que vieram (#155; rodada 28, "r28-lote-chegada", depois de confirmar, aprovada sem mudança): os números do lote (pedidos, criados,
     pulados e onde começa o próximo lote), a lista dos blocos com cada faixa pulada em vermelho no meio, a régua das folhas e a trilha do lote.
     No celular (#163, a regra dele de 11/12/2026: toda função do notebook vai ao celular), os quatro números em duas colunas, a régua, a lista com
     onde cada bloco está (na linha de baixo) e a trilha. Os pulados não existem: uma folha deles digitada num lançamento é recusada. -->
<script lang="ts">
  import { numero } from "../../../comum/formato";
  import Icone from "../../../comum/Icone.svelte";
  import Aviso from "../../../comum/Aviso.svelte";
  import Estado from "../../../comum/Estado.svelte";
  import { avisoDosPulados, blocoDe, jaEstavamTxt, lerLote, linhasDaTrilha, linhasDosBlocos, trechosDaRegua } from "../../lotes";
  import type { DetalheLote, Faixa } from "../../tipos";
  import Quadro from "../../partes/Quadro.svelte";
  import TituloLote from "./TituloLote.svelte";
  import Regua from "./Regua.svelte";

  interface Props { id: number; celular: boolean; feito?: string }
  let { id, celular, feito = "" }: Props = $props();

  let detalhe = $state.raw<DetalheLote | null>(null);
  let erroLeitura = $state("");

  async function carregar(): Promise<void> {
    const r = await lerLote(id);
    if (!r.ok) { if (!r.cancelado) erroLeitura = r.mensagem; return; }
    erroLeitura = "";
    detalhe = r.dados;
  }
  void carregar();

  const lote = $derived(detalhe?.lote ?? null);
  const pedido = $derived<Faixa | null>(lote ? { primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha } : null);
  // os blocos que existem (os que chegaram e os que ainda esperam): o que não existe no pedido é o pulado
  // e os que já estavam com as congregações (#316)
  const jaEstavam = $derived(detalhe && pedido ? detalhe.jaEstavam.filter((b) => b.ultimaFolha <= pedido.ultimaFolha) : []);
  const trechos = $derived(pedido && detalhe ? trechosDaRegua(pedido, [...detalhe.ilhas, ...jaEstavam]) : []);
  const pulados = $derived(avisoDosPulados(trechos));
  const linhas = $derived(detalhe ? linhasDosBlocos(trechos, [...detalhe.borda, ...jaEstavam]) : []);
  const trilha = $derived(detalhe && pedido ? linhasDaTrilha(detalhe.trilha, pedido, trechos) : []);
  // a folha do exemplo de baixo: uma folha do meio do 1º trecho pulado (no caso real, a 66.200)
  const folhaQueNaoExiste = $derived.by(() => {
    const p = trechos.find((t) => t.tipo === "pulado");
    return p ? Math.min(p.primeiraFolha + 1199, p.ultimaFolha) : null;
  });
  const numeros = $derived(lote && detalhe ? [
      { valor: numero(lote.pedidos), rotulo: "Blocos pedidos", sub: `${numero(lote.primeiraFolha)} a ${numero(lote.ultimaFolha)}`, tom: "" },
      { valor: numero(lote.criados), rotulo: "Blocos criados", sub: jaEstavam.length ? `e ${jaEstavamTxt(jaEstavam.length)}` : "os que vieram de verdade", tom: "verde" },
      { valor: numero(lote.pulados), rotulo: "Números pulados", sub: pulados ? `blocos ${pulados.blocos}` : "nenhum", tom: lote.pulados ? "verm" : "" },
      { valor: numero(detalhe.proximaFolha), rotulo: "O próximo lote", sub: "começa nesta folha", tom: "" }
    ] : []);
</script>

{#snippet trilhaDoLote()}
  <Quadro titulo="A trilha do lote {lote?.serie}" {celular}>
    <div class="trilha">
      {#each trilha as t, i (i)}<div class="item"><strong>{t.quando}</strong><span>{#if t.quem}<strong>{t.quem}</strong>{/if}{t.texto}</span></div>{/each}
    </div>
    {#if folhaQueNaoExiste !== null}<p class="nota">Se um dia alguém digitar a folha {numero(folhaQueNaoExiste)} num lançamento, o sistema recusa: essa folha não existe.</p>{/if}
  </Quadro>
{/snippet}

{#snippet blocos()}
  <section class="cartao" aria-label="Os blocos do lote">
    <div class="topo"><h2>Os blocos do lote {lote?.serie}</h2>{#if !celular && lote && lote.criados}<span class="nota">do {numero(blocoDe(lote.menorFolha))} ao {numero(blocoDe(lote.maiorFolha))}</span>{/if}</div>
    {#each linhas as l, i (i)}
      {#if l.tipo === "mais"}
        <div class="mais" class:primeira={i === 0}>{l.texto}</div>
      {:else if l.tipo === "pulo"}
        <div class="pulo"><Icone nome="alerta" tam={17} traco={2.2} /><div><strong>{l.titulo}</strong><span>{l.texto}</span></div></div>
      {:else}
        <div class="bloco"><strong>Bloco {numero(l.numero)}</strong><span class="fl">{celular ? "" : "folhas "}{l.folhas}</span><span class="onde">{l.onde}</span></div>
      {/if}
    {:else}
      <p class="mais primeira">Nenhum bloco deste lote chegou ainda.</p>
    {/each}
  </section>
{/snippet}

<div class="pagina" class:cel={celular}>
  <TituloLote titulo={lote ? `Lote ${lote.serie}: os blocos que vieram` : "Os blocos que vieram"} tituloCelular={lote ? `Lote ${lote.serie}` : "Lote da gráfica"} {celular} />
  {#if feito}<Aviso tom="ok"><strong>{feito}</strong></Aviso>{/if}
  {#if erroLeitura && !detalhe}
    <Estado tipo="erro" texto={erroLeitura} ontentar={() => void carregar()} />
  {:else if !detalhe || !lote || !pedido}
    <Estado tipo="carregando" linhas={4} />
  {:else}
    <div class="numeros" style:--colunas={celular ? 2 : numeros.length}>
      {#each numeros as n (n.rotulo)}<section class="numero" aria-label={n.rotulo}><span class="rot">{n.rotulo}</span><strong class={n.tom}>{n.valor}</strong>{#if n.sub}<span class="sub">{n.sub}</span>{/if}</section>{/each}
    </div>
    {#if celular}
      <Regua {trechos} {pedido} celular />
      {@render blocos()}
      {@render trilhaDoLote()}
    {:else}
      <div class="dois">
        {@render blocos()}
        <div class="col">
          <Quadro titulo="A régua das folhas"><Regua {trechos} {pedido} celular={false} /></Quadro>
          {@render trilhaDoLote()}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .pagina { display: flex; flex-direction: column; gap: 12px; min-width: 0; --verm: #B91C1C; --verde: #166534; --verm-f: #FDE4E4; }
  :global(html[data-tema="escuro"]) .pagina { --verm: #FCA5A5; --verde: #86EFAC; --verm-f: #3A1414; }
  .pagina.cel { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }

  /* os números (o r16aNum: o rótulo, o número e a linha de baixo) */
  .numeros { display: grid; grid-template-columns: repeat(var(--colunas), minmax(0, 1fr)); gap: 10px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12px; color: var(--sv-suave); }
  .numero strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .numero strong.verde { color: var(--verde); }
  .numero strong.verm { color: var(--verm); }
  .numero .sub { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cel .numero .sub { white-space: normal; }

  /* a lista dos blocos, com o pulo em vermelho no meio */
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; --pad: 14px; }
  .cel .cartao { --pad: 10px; }
  .topo { display: flex; align-items: center; gap: 8px; padding: 10px var(--pad); }
  .topo h2 { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .topo .nota { white-space: nowrap; }
  .mais { padding: 6px var(--pad); border-top: 1px solid var(--sv-linha); font-size: 12px; color: var(--sv-suave); }
  .mais.primeira { border-top: 0; padding-top: 0; }
  .bloco { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 var(--pad); border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); }
  .cel .bloco { min-height: 44px; flex-wrap: wrap; row-gap: 0; padding-block: 5px; }
  .cel .bloco .onde { flex-basis: 100%; padding-left: 98px; font-size: 11.5px; white-space: normal; }
  .bloco strong { width: 88px; flex: none; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .bloco .fl { flex: 1; min-width: 0; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bloco .onde { color: var(--sv-suave); white-space: nowrap; }
  .pulo { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 4px var(--pad); border-top: 1px solid var(--sv-linha); background: var(--verm-f); box-shadow: inset 3px 0 0 var(--verm); }
  .cel .pulo { min-height: 50px; }
  .pulo :global(svg) { color: var(--verm); flex: none; }
  .pulo div { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; }
  .pulo strong { font-size: 13px; font-weight: 700; color: var(--verm); }
  .pulo span { font-size: 11.5px; color: var(--sv-texto); }

  /* a trilha (o r27Trilha: a hora e o que aconteceu) */
  .trilha { display: flex; flex-direction: column; }
  .item { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 5px 0; font-size: 12.5px; line-height: 1.35; }
  .item + .item { border-top: 1px solid var(--sv-linha); }
  .item > strong { color: var(--sv-titulo); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .item span { min-width: 0; color: var(--sv-texto); }
  .item span strong { color: var(--sv-titulo); }
</style>
