<!-- O relatório do mês, aba "Folha do mural" (parte 10, issue #127; rodada 26, "r26-folha-mural", opção 1, versão única).
     - As folhas como saem da impressora, em retrato (partes/FolhaMural.svelte): 50 nomes por folha, sem valor; na última as contas do mês, as 3
       assinaturas e o QR. Com 3 folhas ou mais, lado a lado e, embaixo, o quadro do que vai em cada uma; com 1 ou 2, ao lado, o cartão "Antes de
       imprimir". O botão dourado manda tudo para a impressora (A4, uma folha por página).
     - A congregação vê a sua (o cadeado); a área e a Geral trocam (o seletor); o Conselho Fiscal confere. A folha é a do último mês fechado: ela
       só existe depois que a Tesouraria Geral aceita o último repasse do mês.
     - No celular, uma folha por vez ("Folha 1", "Folha 2", "Folha 3 (contas)") e o botão grande de imprimir.
     A aba "Relatório do sistema" (a primeira, a que abre; parte 11b, issue #135, rodada 37) está em RelatorioSistema.svelte; a barra de abas entra
     embaixo do título dela. A aba "Parâmetros da congregação" ainda vai ser construída. O servidor monta o mural; os textos estão em ../mural.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import EmConstrucao from "../../comum/EmConstrucao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import FolhaMural from "../partes/FolhaMural.svelte";
  import RelatorioSistema from "./RelatorioSistema.svelte";
  import { barra, nivelDaSessao } from "../estado.svelte";
  import { imprimirMural } from "../impressaoMural";
  import { ABAS_DO_RELATORIO, abasDasFolhas, botaoDeImprimir, LEGENDA, lerMural, notasDoMural, subDoCartao, subDoTituloMural, temLegenda, vazioDoMural, type AbaDoRelatorio } from "../mural";
  import type { RespostaDoMural } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const sessao = nivelDaSessao();
  /** o seletor: a congregação tem o cadeado; o Conselho Fiscal escolhe como a Geral */
  const nivel: "geral" | "area" | "local" = sessao === "conselho" ? "geral" : sessao;

  let dados = $state.raw<RespostaDoMural | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let aviso = $state("");
  let aba = $state<AbaDoRelatorio>("sistema");
  let escolhida = $state<number | null>(null);
  let folhaCel = $state(0);
  let seletorAberto = $state(false);
  let imprimindo = $state(false);
  let pedido = 0;

  const mural = $derived(dados?.mural ?? null);
  const nomeDaCongregacao = $derived(dados?.congregacao.nome ?? "");
  const congregacoesDoSeletor = $derived<readonly CongregacaoDoSeletor[]>(!dados ? [] : dados.congregacoes.length
    ? dados.congregacoes.map((c) => ({ id: c.id, nome: c.nome, numero: c.numero, area: c.area }))
    : [{ id: dados.congregacao.id, nome: dados.congregacao.nome, area: dados.congregacao.area }]);
  const rotuloDoSeletor = $derived(dados?.congregacao.area ? `Congregação da ${dados.congregacao.area}` : "Congregação");
  const notas = $derived(mural ? notasDoMural({ congregacao: mural.congregacao, mes: mural.mes, total: mural.total, primeira: mural.folhas[0]?.primeira ?? null,
    ultima: [...mural.folhas].reverse().find((f) => f.ultima)?.ultima ?? null, marcas: mural.marcas }) : []);
  const folhaDoCelular = $derived(mural ? (mural.folhas[Math.min(folhaCel, mural.folhas.length - 1)] ?? null) : null);
  /** a largura de cada folha na tela (o desenho: 316 com 3 lado a lado, 322 com 2, 392 com 1; no celular, 318) */
  const largura = $derived(!mural ? 316 : mural.total >= 3 ? 316 : mural.total === 2 ? 322 : 392);

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerMural(escolhida);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    dados = r.dados;
    folhaCel = 0;
  }
  // o mural só é pedido quando a aba dele abre (a tela abre no relatório do sistema)
  let muralPedido = false;
  $effect(() => {
    if (aba !== "mural" || muralPedido) return;
    muralPedido = true;
    untrack(() => void carregar());
  });
  // no celular, o título da barra do alto é o da aba
  $effect(() => {
    barra.tituloCelular = aba === "mural" ? "Folha do mural" : null;
    return () => { barra.tituloCelular = null; };
  });

  function escolherCongregacao(c: number | null): void {
    if (c === null) return;
    escolhida = c;
    seletorAberto = false;
    void carregar();
  }

  async function imprimir(): Promise<void> {
    if (!mural || !dados || imprimindo) return;
    imprimindo = true;
    aviso = "";
    const r = await imprimirMural(mural, dados.endereco);
    imprimindo = false;
    if (!r.ok) aviso = r.motivo;
  }
</script>

{#snippet seletor()}
  <SeletorCongregacao {nivel} rotulo={rotuloDoSeletor} congregacoes={congregacoesDoSeletor} atual={dados?.congregacao.id ?? null} {celular} bind:aberto={seletorAberto}
    semEscolha={nomeDaCongregacao || "Escolha a congregação"} onescolher={escolherCongregacao} />
{/snippet}

{#snippet botaoImprimir(grande: boolean)}
  {#if mural}
    <button type="button" class="ouro" class:grande disabled={imprimindo} aria-busy={imprimindo} onclick={() => void imprimir()}>
      <Icone nome="impressora" tam={grande ? 20 : 18} traco={2} />{botaoDeImprimir(mural.total)}
    </button>
  {/if}
{/snippet}

{#snippet legenda()}
  <div class="legenda">
    {#each LEGENDA as x (x.marca)}
      <span class="ref" class:ant={x.marca === "anterior"} class:pos={x.marca === "posterior"}><Icone nome={x.marca === "anterior" ? "voltar" : "seta"} tam={12} traco={2.4} />{x.rotulo}</span>
    {/each}
  </div>
{/snippet}

{#snippet itens()}
  {#each notas as x (x.icone)}
    <div class="nota-it"><span class="ic {x.icone}"><Icone nome={x.icone} tam={16} traco={2.2} /></span><span>{x.texto}</span></div>
  {/each}
{/snippet}

{#snippet abasBarra()}
  <nav class="abas" aria-label="Partes do relatório do mês">
    {#each ABAS_DO_RELATORIO as a (a.chave)}
      <button type="button" class:ativa={a.chave === aba} aria-current={a.chave === aba ? "page" : undefined} onclick={() => (aba = a.chave)}>{a.rotulo}</button>
    {/each}
  </nav>
{/snippet}

{#snippet abasCel()}
  <nav class="abas-cel" aria-label="Partes do relatório do mês">
    {#each ABAS_DO_RELATORIO as a (a.chave)}
      <button type="button" class:ativa={a.chave === aba} aria-current={a.chave === aba ? "page" : undefined} onclick={() => (aba = a.chave)}>{a.curto}</button>
    {/each}
  </nav>
{/snippet}

<div class="relatorio" class:cel={celular}>
  {#if aba === "sistema"}
    {#if celular}{@render abasCel()}{/if}
    <RelatorioSistema {celular} abas={abasBarra} />
  {:else}
  {#if !celular}
    <header class="cab-pag">
      <div class="textos"><h1>Relatório do mês</h1><p>{dados ? subDoTituloMural({ mes: dados.mes && mural ? dados.mes : null, congregacao: nomeDaCongregacao }) : ""}</p></div>
      <div class="acoes">{#if dados}{@render seletor()}{/if}{#if aba === "mural"}{@render botaoImprimir(false)}{/if}</div>
    </header>
    {@render abasBarra()}
  {:else}
    {#if dados && nivel !== "local"}{@render seletor()}{/if}
    {#if !seletorAberto}{@render abasCel()}{/if}
  {/if}

  {#if celular && seletorAberto}<!-- o seletor cobre a tela -->
  {:else if aba !== "mural"}
    <EmConstrucao titulo={ABAS_DO_RELATORIO.find((a) => a.chave === aba)?.rotulo ?? ""} texto="Esta parte do relatório do mês ainda vai ser construída, na ordem do desenho aprovado." />
  {:else if carregando && !dados}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !dados}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if dados && !mural}
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>{vazioDoMural(nomeDaCongregacao)}</p></div>
  {:else if dados && mural}
    {#if aviso}<div class="aviso-erro" role="alert"><Icone nome="alerta" tam={17} traco={2} /><p>{aviso}</p></div>{/if}
    {#if celular}
      {@const abas = abasDasFolhas(mural.total)}
      <div class="pilulas" role="radiogroup" aria-label="Qual folha">
        {#each abas as rot, i (rot)}
          <button type="button" role="radio" aria-checked={i === folhaCel} class:marcada={i === folhaCel} onclick={() => (folhaCel = i)}>{rot}</button>
        {/each}
      </div>
      {#if folhaDoCelular}<div class="centro"><FolhaMural {mural} folha={folhaDoCelular} endereco={dados.endereco} largura={318} /></div>{/if}
      {@render botaoImprimir(true)}
    {:else if mural.total >= 3}
      <div class="folhas">{#each mural.folhas as f (f.n)}<FolhaMural {mural} folha={f} endereco={dados.endereco} {largura} />{/each}</div>
      <div class="quadro-baixo">{@render itens()}{#if temLegenda(mural.marcas)}{@render legenda()}{/if}</div>
    {:else}
      <div class="folhas">
        {#each mural.folhas as f (f.n)}<FolhaMural {mural} folha={f} endereco={dados.endereco} {largura} />{/each}
        <section class="cartao" aria-label="Antes de imprimir">
          <div class="cartao-cab"><strong>Antes de imprimir</strong><span>{subDoCartao({ mes: mural.mes, total: mural.total })}</span></div>
          {#if temLegenda(mural.marcas)}{@render legenda()}{/if}
          {@render itens()}
        </section>
      </div>
    {/if}
  {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .relatorio { display: flex; flex-direction: column; gap: 12px; }
  .relatorio.cel { gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  /* as abas (o traço dourado embaixo da escolhida) */
  .abas { display: flex; gap: 24px; border-bottom: 1px solid var(--sv-borda); }
  .abas button { border: 0; background: transparent; padding: 0 2px 10px; font-size: 14.5px; font-weight: 500; color: var(--sv-suave); white-space: nowrap; }
  .abas button.ativa { font-weight: 700; color: var(--sv-titulo); box-shadow: inset 0 -3px 0 #FFB800; }
  .abas-cel { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; flex: none; }
  .abas-cel::-webkit-scrollbar { display: none; }
  .abas-cel button { flex: none; height: 34px; padding: 0 14px; border-radius: 17px; border: 1px solid var(--sv-borda); background: transparent; font-size: 13.5px; font-weight: 600;
    color: var(--sv-texto); white-space: nowrap; }
  .abas-cel button.ativa { background: var(--fin-forte); border-color: var(--fin-forte); color: var(--fin-forte-texto); font-weight: 700; }
  /* o botão dourado */
  button.ouro { height: 42px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: inline-flex;
    align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: none; }
  button.ouro.grande { height: 44px; width: 100%; font-size: 15px; }
  button.ouro[disabled] { opacity: .6; }
  /* as folhas lado a lado e o que vai em cada uma */
  .folhas { display: flex; gap: 12px; align-items: flex-start; }
  .quadro-baixo { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px 18px; }
  .cartao { flex: 1; min-width: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; }
  .cartao-cab { display: flex; align-items: baseline; gap: 8px; }
  .cartao-cab strong { font-size: 15px; color: var(--sv-titulo); flex: 1; }
  .cartao-cab span { font-size: 12px; color: var(--sv-suave); }
  .nota-it { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; line-height: 1.4; color: var(--sv-texto); }
  .ic { flex: none; display: flex; color: var(--sv-icone); }
  .ic.calendario { color: #6D28D9; }
  .ic.seta { color: #1D4ED8; }
  .ic.qr, .ic.banco { color: var(--sv-mod); }
  :global(html[data-tema="escuro"]) .ic.calendario { color: #C4B5FD; }
  :global(html[data-tema="escuro"]) .ic.seta { color: #93C5FD; }
  .legenda { display: flex; gap: 8px; flex-wrap: wrap; align-items: flex-start; }
  .ref { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .ref.ant { background: #EFE7FD; color: #6D28D9; }
  .ref.pos { background: #E3ECFD; color: #1D4ED8; }
  :global(html[data-tema="escuro"]) .ref.ant { background: #2A1D4A; color: #C4B5FD; }
  :global(html[data-tema="escuro"]) .ref.pos { background: #13294A; color: #93C5FD; }
  /* o celular: uma folha por vez */
  .pilulas { display: flex; gap: 6px; flex-wrap: wrap; }
  .pilulas button { height: 30px; padding: 0 12px; border-radius: 15px; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .centro { display: flex; justify-content: center; }
  .aviso-info, .aviso-erro { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .aviso-info { background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-erro { background: #FEF2F2; border: 1px solid #FECACA; color: #7F1D1D; }
  .aviso-erro :global(svg) { color: #B91C1C; flex: none; margin-top: 1px; }
  :global(html[data-tema="escuro"]) .aviso-erro { background: #3B1212; border-color: #7F1D1D; color: #FECACA; }
  .abas button:focus-visible, .abas-cel button:focus-visible, .pilulas button:focus-visible, button.ouro:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
