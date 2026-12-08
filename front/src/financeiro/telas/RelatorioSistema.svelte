<!-- O relatório do mês fechado, a aba "Relatório do sistema" do Relatório do mês (parte 11b, issue #135; rodada 37, "r37-relatorio", versão única).
     - A congregação: o relatório dela (os 5 passos do mês, o dinheiro, os repasses e como fechou), com o botão para baixar para a prestação de contas.
     - A área e a Geral: a lista das congregações (os números, a tabela e o aviso); a linha (ou o seletor da área) abre o relatório de cada uma, com o
       voltar na barra do alto. A Geral ordena pelo número de abertura ou por área.
     - O Conselho Fiscal: o relatório de cada congregação (o seletor troca), com o cartão para pedir a reabertura do último mês fechado (leva ao
       Fechamento do mês, em "Reabrir").
     No celular, o resumo do desenho: o dinheiro sem as linhas de baixo, o botão grande e a lista com a data de cada relatório. A barra de abas do
     Relatório do mês entra embaixo do título (a prop `abas`). Os textos estão em ../relatorioSistema.ts; o servidor monta os números. -->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import Bola from "./repasses/Bola.svelte";
  import { barra, ir, nivelDaSessao } from "../estado.svelte";
  import { imprimirRelatorio } from "../impressaoMural";
  import { cabecaCelular, comoFechou, ehLista, etiquetaDaLinha, etiquetaDoDinheiro, lerRelatorioDoSistema, linhaDoRepasse, linhasDoDinheiro, nomeNaLinha,
    numerosDaLista, ordemDaLista, passosDoRelatorio, reabrirDoRelatorio, restoDaLista, rodapeDoRelatorio, semDinheiroTexto, subDaLinhaCelular, subDaLista,
    subDoRelatorio, tituloDaLista, tituloDoDinheiro, tituloDoRelatorio, avisoDaLista, type Ordem, type TomDoSistema } from "../relatorioSistema";
  import { emReais, nomeDoMes } from "../lancamentos";
  import type { ListaDoRelatorio, RelatorioDoSistema } from "../tipos";

  interface Props { celular: boolean; abas: Snippet }
  let { celular, abas }: Props = $props();

  const VISIVEIS = 6;
  const doConselho = nivelDaSessao() === "conselho";

  let lista = $state.raw<ListaDoRelatorio | null>(null);
  let relatorio = $state.raw<RelatorioDoSistema | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let aviso = $state("");
  let ordem = $state<Ordem>("todas");
  let todas = $state(false);
  let seletorAberto = $state(false);
  let imprimindo = $state(false);
  let pedido = 0;

  const areaDaLista = $derived(lista?.nivel === "area" ? (lista.itens.find((x) => x.area)?.area ?? null) : null);
  const itens = $derived(lista ? ordemDaLista(lista.itens, ordem) : []);
  const vistos = $derived(todas ? itens : itens.slice(0, VISIVEIS));
  const doSeletor = $derived(lista ? lista.itens.map((x) => ({ id: x.id, nome: x.nome, area: x.area })) : []);

  /** sem congregação: a lista (a área e a Geral), ou o relatório da congregação; o Conselho Fiscal abre a 1ª da lista */
  async function carregar(congregacao: number | null): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerRelatorioDoSistema({ congregacao, conselho: doConselho });
    if (n !== pedido) return;
    if (!r.ok) { carregando = false; falha = r.mensagem; avisarFalha(r); return; }
    if (ehLista(r.dados)) {
      lista = r.dados;
      relatorio = null;
      const primeira = r.dados.itens[0];
      if (r.dados.nivel === "conselho" && primeira) { void carregar(primeira.id); return; }
    } else relatorio = r.dados;
    carregando = false;
  }
  $effect(() => { untrack(() => void carregar(null)); });

  /** a área e a Geral abrem o relatório de uma congregação: o passo a mais na barra do alto volta para a lista */
  function abrir(id: number): void {
    seletorAberto = false;
    void carregar(id);
  }
  $effect(() => {
    const r = relatorio, l = lista;
    barra.passo = r && l && l.nivel !== "conselho" ? { rotulo: r.congregacao.nome, voltar: () => { relatorio = null; } } : null;
  });
  $effect(() => () => { barra.passo = null; });

  async function baixar(): Promise<void> {
    if (!relatorio || imprimindo) return;
    imprimindo = true;
    aviso = "";
    const r = await imprimirRelatorio(relatorio);
    imprimindo = false;
    if (!r.ok) aviso = r.motivo;
  }
</script>

{#snippet etiqueta(texto: string, tom: TomDoSistema, cadeado = false)}
  <span class="etiqueta {tom}" class:com-ic={cadeado}>{#if cadeado}<Icone nome="cadeado" tam={12} traco={2.4} />{/if}{texto}</span>
{/snippet}

{#snippet seletor(nivel: "area" | "geral", semEscolha: string, atual: number | null)}
  <SeletorCongregacao {nivel} rotulo="Vendo" congregacoes={doSeletor} {atual} {celular} bind:aberto={seletorAberto} {semEscolha}
    onescolher={(id) => { if (id !== null) abrir(id); else { seletorAberto = false; relatorio = null; } }} />
{/snippet}

{#snippet botaoBaixar(largo: boolean)}
  <button type="button" class="contorno" class:largo disabled={imprimindo} aria-busy={imprimindo} onclick={() => void baixar()}>
    <Icone nome="impressora" tam={17} traco={2} />Baixar para a prestação de contas</button>
{/snippet}

{#snippet dinheiro(r: RelatorioDoSistema)}
  {@const et = etiquetaDoDinheiro(r)}
  <section class="cartao dinheiro" aria-label={tituloDoDinheiro(r, celular)}>
    <div class="c-cab pad"><h2>{tituloDoDinheiro(r, celular)}</h2>{@render etiqueta(et.texto, et.tom, et.cadeado)}</div>
    {#if r.dinheiro}
      <dl class="contas">
        {#each linhasDoDinheiro(r, celular) as l (l.rotulo)}
          <div class="conta {l.tipo}"><dt><span class="rot">{l.rotulo}</span>{#if l.sub}<span class="sub">{l.sub}</span>{/if}</dt><dd>{l.valor}</dd></div>
        {/each}
      </dl>
    {:else}
      <p class="vazio">{semDinheiroTexto(r)}</p>
    {/if}
  </section>
{/snippet}

{#snippet repasses(r: RelatorioDoSistema)}
  <section class="cartao bloco" aria-label="Os repasses do mês">
    <div class="c-cab"><h2>Os repasses de {nomeDoMes(r.mes)}</h2><span class="conta-n">{r.repasses.length}</span></div>
    {#each r.repasses as x (x.numero)}
      {@const l = linhaDoRepasse(x)}
      <div class="rep"><span class="ic-rep"><Icone nome="recibo" tam={18} traco={2} /></span><span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}</span></span><strong>{l.valor}</strong></div>
    {:else}<p class="peq">Nenhum repasse aceito pela Geral neste mês.</p>{/each}
  </section>
{/snippet}

{#snippet relatorioVista(r: RelatorioDoSistema)}
  {@const reab = reabrirDoRelatorio(r)}
  {#if celular}
    {@const c = cabecaCelular(r)}
    {#if doConselho && lista}{@render seletor("geral", r.congregacao.nome, r.congregacao.id)}{/if}
    {#if !seletorAberto}
      <div class="cab-cel"><strong>{c.titulo}</strong>{@render etiqueta(c.etiqueta, c.tom)}</div>
      {@render dinheiro(r)}
      {#if reab}
        <button type="button" class="contorno largo" onclick={() => ir({ tela: "fechamento", vista: "reabrir" })}><Icone nome="chave" tam={17} traco={2} />{reab.botao}</button>
        <p class="nota">{reab.celular}</p>
      {:else}
        {#if r.dinheiro}{@render botaoBaixar(true)}{/if}
        <p class="nota">{rodapeDoRelatorio(r, true)}</p>
      {/if}
    {/if}
  {:else}
    <header class="cab-pag">
      <div class="textos"><h1>{tituloDoRelatorio(r)}</h1><p>{subDoRelatorio(r, doConselho)}</p></div>
      <div class="acoes">{#if doConselho && lista}{@render seletor("geral", r.congregacao.nome, r.congregacao.id)}{/if}{#if r.dinheiro}{@render botaoBaixar(false)}{/if}</div>
    </header>
    {@render abas()}
    <ol class="passos" aria-label="Os 5 passos do mês">
      {#each passosDoRelatorio(r) as p, i (p.titulo)}
        <li class="passo {p.estado}"><Bola n={i + 1} estado={p.estado} tam={24} /><span class="tx"><strong>{p.titulo}</strong><span>{p.sub}</span></span></li>
      {/each}
    </ol>
    <div class="dois">
      <div class="pilha">
        {@render dinheiro(r)}
        {#if reab}
          <section class="cartao bloco" aria-label={reab.titulo}>
            <div class="c-cab"><h2>{reab.titulo}</h2></div>
            <p class="texto">{reab.texto}</p>
            <button type="button" class="contorno largo" onclick={() => ir({ tela: "fechamento", vista: "reabrir" })}><Icone nome="chave" tam={17} traco={2} />{reab.botao}</button>
          </section>
        {/if}
      </div>
      <div class="pilha">
        {@render repasses(r)}
        <section class="cartao bloco" aria-label="Como fechou">
          <div class="c-cab"><h2>Como fechou</h2></div>
          <dl class="fatos">{#each comoFechou(r) as [rot, texto] (rot)}<div><dt>{rot}</dt><dd>{texto}</dd></div>{/each}</dl>
        </section>
        {#if !reab}<p class="nota">{rodapeDoRelatorio(r, false)}</p>{/if}
      </div>
    </div>
  {/if}
{/snippet}

{#snippet numeros(l: ListaDoRelatorio)}
  {@const ns = numerosDaLista(l, areaDaLista, celular)}
  <div class="numeros" style:--colunas={ns.length}>
    {#each ns as x (x.rotulo)}
      <div class="numero"><span class="rot">{x.rotulo}</span><strong class={x.tom}>{x.valor}</strong>{#if x.sub}<span class="sub">{x.sub}</span>{/if}</div>
    {/each}
  </div>
{/snippet}

{#snippet resto(l: ListaDoRelatorio)}
  {#if !todas && itens.length > VISIVEIS}
    <button type="button" class="resto" onclick={() => (todas = true)}>{restoDaLista(itens.length - VISIVEIS, l.nivel, areaDaLista)}</button>
  {/if}
{/snippet}

{#snippet listaVista(l: ListaDoRelatorio)}
  {@const av = avisoDaLista(l)}
  {@const geral = l.nivel !== "area"}
  {#if celular}
    {@render numeros(l)}
    <section class="cartao lista" aria-label="As congregações">
      {#each vistos as x (x.id)}
        {@const et = etiquetaDaLinha(x, true)}
        <button type="button" class="lin-cel" onclick={() => abrir(x.id)}><span class="oq"><span class="t">{nomeNaLinha(x, l.nivel)}</span><span class="s">{subDaLinhaCelular(x, l.mes)}</span></span>{@render etiqueta(et.texto, et.tom)}</button>
      {:else}<p class="vazio">Nenhuma congregação no seu alcance.</p>{/each}
    </section>
    {@render resto(l)}
  {:else}
    <header class="cab-pag">
      <div class="textos"><h1>{tituloDaLista(l, areaDaLista)}</h1><p>{subDaLista(l)}</p></div>
      <div class="acoes">
        {#if l.nivel === "area"}{@render seletor("area", `As ${l.itens.length} da ${areaDaLista ?? "área"}`, null)}
        {:else}
          <div class="chips" role="radiogroup" aria-label="A ordem da tabela">
            <button type="button" role="radio" class="chip" class:marcado={ordem === "todas"} aria-checked={ordem === "todas"} onclick={() => (ordem = "todas")}>Todas{#if ordem === "todas"}<Icone nome="fechar" tam={13} traco={2.4} />{/if}</button>
            <button type="button" role="radio" class="chip" class:marcado={ordem === "area"} aria-checked={ordem === "area"} onclick={() => (ordem = "area")}>Por área{#if ordem === "area"}<Icone nome="fechar" tam={13} traco={2.4} />{/if}</button>
          </div>
        {/if}
      </div>
    </header>
    {@render abas()}
    {@render numeros(l)}
    <section class="cartao tabela" aria-label="Os relatórios das congregações">
      <div class="fila cab" class:com-area={geral} role="row"><span>Congregação</span>{#if geral}<span>Área</span>{/if}<span>Arrecadado</span><span>Líquido</span><span>Parte da Geral</span><span>O relatório</span></div>
      {#each vistos as x (x.id)}
        {@const et = etiquetaDaLinha(x, false)}
        <button type="button" class="fila" class:com-area={geral} onclick={() => abrir(x.id)}>
          <span class="t">{x.nome}</span>{#if geral}<span>{x.area ?? "—"}</span>{/if}
          <span class="v">{x.arrecadado === null ? "—" : emReais(x.arrecadado)}</span><span class="v">{x.liquido === null ? "—" : emReais(x.liquido)}</span>
          <span class="v ouro-n">{x.parteGeral === null ? "—" : emReais(x.parteGeral)}</span><span>{@render etiqueta(et.texto, et.tom)}</span>
        </button>
      {:else}<p class="vazio">Nenhuma congregação no seu alcance.</p>{/each}
    </section>
    {@render resto(l)}
    {#if av}<div class="aviso-info" class:alerta={av.tipo === "atencao"}><Icone nome={av.tipo === "atencao" ? "alerta" : "ajudaQ"} tam={17} traco={2} /><p>{#if av.forte}<strong>{av.forte}</strong>{" "}{/if}{av.texto}</p></div>{/if}
  {/if}
{/snippet}

<div class="sistema" class:cel={celular}>
  {#if aviso}<div class="aviso-erro" role="alert"><Icone nome="alerta" tam={17} traco={2} /><p>{aviso}</p></div>{/if}
  {#if relatorio}
    {@render relatorioVista(relatorio)}
  {:else if lista && lista.nivel !== "conselho"}
    {@render listaVista(lista)}
  {:else if falha}
    {#if !celular}{@render abas()}{/if}<Estado tipo="erro" texto={falha} ontentar={() => void carregar(null)} />
  {:else if !carregando}
    {#if !celular}{@render abas()}{/if}<p class="vazio">Nenhuma congregação no seu alcance.</p>
  {:else}
    {#if !celular}{@render abas()}{/if}<Estado tipo="carregando" linhas={4} />
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .sistema { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: start; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .bloco { padding: 11px 14px; display: flex; flex-direction: column; gap: 8px; }
  .c-cab { display: flex; align-items: center; gap: 8px; min-height: 24px; }
  .c-cab.pad { padding: 11px 14px 4px; }
  .cel .c-cab.pad { padding: 10px 12px 4px; }
  .vazio { padding: 10px 14px 14px; font-size: 13px; color: var(--sv-suave); line-height: 1.4; }
  .peq { font-size: 12.5px; color: var(--sv-suave); }
  .texto { font-size: 13px; color: var(--sv-texto); line-height: 1.45; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  /* as etiquetas */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .etiqueta.verde { background: #DCFCE7; color: #166534; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.verm { background: #FEE2E2; color: #B91C1C; }
  .etiqueta.azul { background: #E8EEFF; color: #1D4ED8; }
  .conta-n { min-width: 24px; height: 24px; padding: 0 7px; border-radius: 12px; background: #E8EEFF; color: #1D4ED8; font-size: 12px; font-weight: 800; display: inline-flex;
    align-items: center; justify-content: center; }
  /* os 5 passos */
  .passos { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 0; padding: 0; }
  .passo { display: flex; align-items: center; gap: 10px; padding: 7px 12px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); min-width: 0; }
  .passo.agora { background: #FFF4D1; border-color: #FFB800; }
  :global(html[data-tema="escuro"]) .passo.agora { background: #3A2E0B; }
  .passo .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
  .passo strong { font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .passo .tx span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* o dinheiro do mês */
  .contas { margin: 0; display: flex; flex-direction: column; }
  .conta { display: flex; align-items: center; gap: 12px; padding: 5px 14px; border-top: 1px solid var(--sv-linha); }
  .conta:first-child { border-top: 0; }
  .cel .conta { padding: 8px 12px; }
  .conta dt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .conta .rot { font-size: 13.5px; color: var(--sv-titulo); }
  .conta .sub { font-size: 12px; color: var(--sv-suave); }
  .conta dd { margin: 0; font-size: 14px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .conta.soma .rot, .conta.resto .rot { font-weight: 700; }
  .conta.soma dd, .conta.resto dd { font-size: 15.5px; font-weight: 800; }
  .conta.soma { border-top-color: var(--sv-campo-borda); }
  .conta.geral { background: #FFF8E1; }
  .conta.geral .rot { font-weight: 700; }
  .conta.geral dd { color: #8A5A00; font-size: 15.5px; font-weight: 800; }
  :global(html[data-tema="escuro"]) .conta.geral { background: #3A2E0B; }
  :global(html[data-tema="escuro"]) .conta.geral dd { color: #FFC933; }
  /* os repasses */
  .rep { display: flex; align-items: center; gap: 10px; min-height: 44px; border-top: 1px solid var(--sv-linha); }
  .c-cab + .rep { border-top: 0; }
  .ic-rep { width: 32px; height: 32px; border-radius: 8px; background: #DCFCE7; color: #166534; display: flex; align-items: center; justify-content: center; flex: none; }
  .rep .oq { flex: 1; }
  .rep strong { font-size: 14px; color: var(--sv-titulo); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .oq { min-width: 0; line-height: 1.25; display: flex; flex-direction: column; text-align: left; }
  .oq .t { font-size: 14px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* como fechou */
  .fatos { margin: 0; display: flex; flex-direction: column; }
  .fatos div { display: grid; grid-template-columns: 128px minmax(0, 1fr); gap: 10px; padding: 7px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; line-height: 1.4; }
  .fatos div:first-child { border-top: 0; }
  .fatos dt { color: var(--sv-suave); }
  .fatos dd { margin: 0; min-width: 0; color: var(--sv-titulo); font-weight: 600; }
  /* os números e a tabela da lista */
  .numeros { display: grid; grid-template-columns: repeat(var(--colunas), 1fr); gap: 10px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12.5px; color: var(--sv-suave); }
  .numero strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .numero strong.verm { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .numero strong.verm { color: #FCA5A5; }
  .numero .sub { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fila { display: grid; grid-template-columns: minmax(0, 2fr) 140px 140px 150px minmax(0, 1.1fr); gap: 12px; padding: 0 16px; min-height: 45px; align-items: center;
    border: 0; border-top: 1px solid var(--sv-linha); background: transparent; width: 100%; text-align: left; font-size: 13.5px; color: var(--sv-texto); }
  .fila.com-area { grid-template-columns: minmax(0, 1.8fr) 90px 130px 130px 140px minmax(0, 1.1fr); }
  .fila.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); cursor: default; }
  button.fila:hover { background: var(--sv-fundo); }
  .fila .t { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fila .v { font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fila .ouro-n { color: #8A5A00; }
  :global(html[data-tema="escuro"]) .fila .ouro-n { color: #FFC933; }
  .resto { border: 0; background: transparent; padding: 0 4px; text-align: left; font-size: 12.5px; color: var(--sv-suave); align-self: flex-start; }
  .resto:hover { color: var(--sv-link); }
  .lista { display: flex; flex-direction: column; }
  .lin-cel { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 12px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; width: 100%; }
  .lin-cel:first-child { border-top: 0; }
  .lin-cel .oq { flex: 1; }
  .chips { display: flex; gap: 6px; }
  .chip { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600;
    display: inline-flex; align-items: center; gap: 6px; }
  .chip.marcado { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .chip.marcado { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  /* o celular */
  .cab-cel { display: flex; align-items: center; gap: 8px; }
  .cab-cel strong { flex: 1; min-width: 0; font-size: 16px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* os botões */
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; }
  .contorno.largo { width: 100%; }
  .cel .contorno { height: 44px; }
  .contorno[disabled] { opacity: .6; cursor: default; }
  .aviso-info, .aviso-erro { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .aviso-info { background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info.alerta { background: #FFF8E1; border-color: #F5D68A; }
  .aviso-info.alerta :global(svg) { color: #8A5A00; }
  :global(html[data-tema="escuro"]) .aviso-info.alerta { background: #3A2E0B; border-color: #6B5310; }
  .aviso-info strong { color: var(--sv-titulo); }
  .aviso-erro { background: #FEF2F2; border: 1px solid #FECACA; color: #7F1D1D; }
  .aviso-erro :global(svg) { color: #B91C1C; flex: none; margin-top: 1px; }
  :global(html[data-tema="escuro"]) .aviso-erro { background: #3B1212; border-color: #7F1D1D; color: #FECACA; }
  .contorno:focus-visible, .chip:focus-visible, .fila:focus-visible, .lin-cel:focus-visible, .resto:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
