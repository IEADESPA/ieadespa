<!-- A Visão geral, aba "Meus gráficos" (parte 12, issue #128; rodada 20, "r20-relatorios", opção 3, aprovada em 20/11/2026: "Monte o seu gráfico").
     - À esquerda, o quadro de montar (partes/MontarGrafico.svelte): os números, o jeito, o período e por quem. À direita, o gráfico pronto
       (partes/GraficoFin.svelte), com "Guardar este gráfico" e "Ver como tabela"; embaixo, "Meus gráficos" (os guardados: um toque monta de novo; o
       que está na tela mostra o ✕ para apagar).
     - No alto, o mês até onde vai (os 13 meses até ele), o tamanho de cada barra (mês, trimestre, ano) e, na área, o "Vendo" (uma congregação dela
       ou todas); a congregação tem o cadeado; a Igreja toda (a Tesouraria Geral e o Conselho Fiscal) não troca.
     - No celular, o gráfico, "Mudar os números e o jeito" (o quadro de montar cobre a tela, com o Guardar) e os guardados; e, pela regra dele de
       11/12 (#163: toda função do notebook vai ao celular), o Mês/Trimestre/Ano e, na área, o "Vendo". O "Ver como tabela" fica só no notebook:
       a tabela dos 13 meses não cabe no telefone.
     As abas "Para onde vai o dinheiro" e "Tendências" (as opções 1 e 2 da rodada, não aprovadas) ficam em construção. O servidor manda os valores
     de cada congregação, mês a mês; as contas estão em ../graficos.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import EmConstrucao from "../../comum/EmConstrucao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import { sobreposta } from "../../comum/tela.svelte";
  import GraficoFin from "../partes/GraficoFin.svelte";
  import MontarGrafico from "../partes/MontarGrafico.svelte";
  import { barra } from "../estado.svelte";
  import {
    ABAS_DA_VISAO, AGRUPAMENTOS, apagarGrafico, guardarGrafico, lerGraficos, mesDoBotao, mesesParaEscolher, mesmaMontagem, montagemInicial, montarGrafico, nomeSugerido,
    opcoesDoPor, subtituloDaVisao, type AbaDaVisao, type Agrupamento
  } from "../graficos";
  import type { GraficoGuardado, MontagemDoGrafico, RespostaDosGraficos } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state.raw<RespostaDosGraficos | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let aba = $state<AbaDaVisao>("meus");
  let ate = $state<string | null>(null);
  let mesDeHoje = $state<string | null>(null);
  let montagem = $state.raw<MontagemDoGrafico | null>(null);
  let agrupamento = $state<Agrupamento>("mes");
  let congregacao = $state<number | null>(null);
  let guardados = $state.raw<readonly GraficoGuardado[]>([]);
  let tabela = $state(false);
  let seletorAberto = $state(false);
  let montarAberto = $state(false);
  let pedindoNome = $state(false);
  let nomeNovo = $state("");
  let gravando = $state(false);
  let aviso = $state("");
  let erroGuardar = $state("");
  let campoNome = $state<HTMLInputElement | null>(null);
  let pedido = 0;

  const nivel = $derived(dados?.nivel ?? "local");
  const grafico = $derived(dados && montagem ? montarGrafico(dados, montagem, agrupamento, congregacao) : null);
  const opcoesPor = $derived(dados ? opcoesDoPor(dados.nivel, dados.rotulo, dados.por) : []);
  const congregacaoEscolhida = $derived(dados && congregacao !== null ? (dados.congregacoes.find((c) => c.id === congregacao) ?? null) : null);
  const rotulo = $derived(congregacaoEscolhida?.nome ?? dados?.rotulo ?? "");
  const meses = $derived(mesDeHoje ? mesesParaEscolher(mesDeHoje).map((m) => ({ valor: m.valor, rotulo: celular ? m.rotulo.replace(/ de \d{4}$/, "") : m.rotulo })) : []);
  const guardadoNaTela = $derived(montagem ? (guardados.find((g) => mesmaMontagem(g.montagem, montagem!)) ?? null) : null);
  const semEscolhaArea = $derived(dados ? `As ${dados.congregacoes.length} da área` : "");

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerGraficos(ate);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    dados = r.dados;
    guardados = r.dados.guardados;
    if (!mesDeHoje) mesDeHoje = r.dados.ate;
    if (!montagem) montagem = montagemInicial(r.dados);
    if (congregacao !== null && !r.dados.congregacoes.some((c) => c.id === congregacao)) congregacao = null;
  }
  $effect(() => { untrack(() => void carregar()); });
  // no celular, o título da barra do alto é o da aba ("Meus gráficos")
  $effect(() => {
    barra.tituloCelular = aba === "meus" ? "Meus gráficos" : null;
    return () => { barra.tituloCelular = null; };
  });
  // o quadro de montar cobre a tela no celular: o título dele e o voltar na barra do alto
  $effect(() => {
    if (!montarAberto) return;
    sobreposta.titulo = "Mudar os números e o jeito";
    sobreposta.fechar = fecharMontar;
    return () => { sobreposta.titulo = null; sobreposta.fechar = null; };
  });

  function fecharMontar(): void { montarAberto = false; pedindoNome = false; erroGuardar = ""; }
  function escolherMes(v: string | null): void {
    if (!v || v === ate) return;
    ate = v;
    void carregar();
  }
  function mudar(m: MontagemDoGrafico): void { montagem = m; aviso = ""; }
  function usarGuardado(g: GraficoGuardado): void { montagem = g.montagem; tabela = false; aviso = ""; pedindoNome = false; }
  function pedirNome(): void {
    if (!grafico) return;
    nomeNovo = nomeSugerido(grafico.titulo);
    erroGuardar = "";
    aviso = "";
    pedindoNome = true;
    queueMicrotask(() => { campoNome?.focus(); campoNome?.select(); });
  }
  async function guardar(ev: SubmitEvent): Promise<void> {
    ev.preventDefault();
    if (!montagem || gravando) return;
    gravando = true;
    erroGuardar = "";
    const r = await guardarGrafico(nomeNovo, montagem);
    gravando = false;
    if (!r.ok) { erroGuardar = r.mensagem; return; }
    guardados = r.dados.guardados;
    pedindoNome = false;
    aviso = r.dados.mensagem;
    if (celular) montarAberto = false;
  }
  async function apagar(g: GraficoGuardado): Promise<void> {
    if (gravando) return;
    gravando = true;
    const r = await apagarGrafico(g.id);
    gravando = false;
    if (!r.ok) { aviso = r.mensagem; return; }
    guardados = r.dados.guardados;
    aviso = r.dados.mensagem;
  }
</script>

{#snippet mesBotao()}
  {#if dados}
    <span class="mes-botao" class:cel={celular}>
      <Escolha rotulo="O mês" opcoes={meses} valor={dados.ate.slice(0, 7)} icone="calendario" estilo="campo" onescolher={escolherMes} />
    </span>
  {/if}
{/snippet}

{#snippet cadaBarra()}
  <div class="pilulas" class:alto={!celular} role="radiogroup" aria-label="Cada barra é">
    {#each AGRUPAMENTOS as a (a.chave)}
      <button type="button" role="radio" aria-checked={agrupamento === a.chave} class:marcada={agrupamento === a.chave} onclick={() => (agrupamento = a.chave)}>{a.rotulo}</button>
    {/each}
  </div>
{/snippet}

{#snippet vendoNaArea(d: RespostaDosGraficos)}
  <SeletorCongregacao nivel="area" rotulo="Vendo" congregacoes={d.congregacoes} atual={congregacao} {celular} bind:aberto={seletorAberto}
    semEscolha={semEscolhaArea} onescolher={(id) => { seletorAberto = false; congregacao = id; }} />
  {#if congregacao !== null && !(celular && seletorAberto)}<button type="button" class="link" onclick={() => (congregacao = null)}>Ver {semEscolhaArea.toLowerCase()}</button>{/if}
{/snippet}

{#snippet guardarLinha()}
  {#if pedindoNome}
    <form class="nome" onsubmit={guardar}>
      <label class="so-leitor" for="nome-grafico">Nome do gráfico</label>
      <input id="nome-grafico" bind:this={campoNome} bind:value={nomeNovo} maxlength="40" autocomplete="off" placeholder="O nome do gráfico" />
      <button type="submit" class="ouro" disabled={gravando} aria-busy={gravando}><Icone nome="check" tam={18} traco={2.4} />Guardar</button>
      <button type="button" class="linha-b" onclick={() => { pedindoNome = false; erroGuardar = ""; }}>Cancelar</button>
      {#if erroGuardar}<p class="erro" role="alert">{erroGuardar}</p>{/if}
    </form>
  {:else}
    <div class="botoes">
      <button type="button" class="ouro" class:grande={celular} onclick={pedirNome}><Icone nome="check" tam={18} traco={2.4} />Guardar este gráfico</button>
      {#if !celular}
        <button type="button" class="linha-b" aria-pressed={tabela} onclick={() => (tabela = !tabela)}>
          <Icone nome={tabela ? "grafico" : "planilha"} tam={18} traco={2} />{tabela ? "Ver como gráfico" : "Ver como tabela"}
        </button>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet meusGraficos()}
  <div class="guardados">
    <span class="rot-g">Meus gráficos:</span>
    {#each guardados as g (g.id)}
      {@const naTela = guardadoNaTela?.id === g.id}
      <span class="chip" class:marcado={naTela}>
        <button type="button" class="chip-b" aria-pressed={naTela} onclick={() => usarGuardado(g)}>{g.nome}</button>
        {#if naTela}<button type="button" class="chip-x" aria-label="Apagar “{g.nome}” de Meus gráficos" disabled={gravando} onclick={() => void apagar(g)}><Icone nome="fechar" tam={13} traco={2.6} /></button>{/if}
      </span>
    {:else}
      <span class="nenhum">nenhum guardado ainda</span>
    {/each}
  </div>
  <p class="aviso" role="status" aria-live="polite">{aviso}</p>
{/snippet}

{#snippet cartaoDoGrafico()}
  {#if grafico && montagem}
    <section class="cartao graf" class:cel={celular} aria-label="O gráfico">
      <div class="graf-cab"><h2>{grafico.titulo}</h2>{#if !celular}<span>{grafico.intervalo}</span>{/if}</div>
      <GraficoFin {grafico} jeito={montagem.jeito} {agrupamento} {celular} tabela={tabela && !celular} />
      {#if !celular}{@render guardarLinha()}{/if}
    </section>
  {/if}
{/snippet}

<div class="visao" class:cel={celular}>
  {#if !celular}
    <header class="cab-pag">
      <div class="textos"><h1>Monte o seu gráfico</h1><p>{dados ? subtituloDaVisao(rotulo, dados.ate) : ""}</p></div>
      <div class="acoes">
        {@render mesBotao()}
        {@render cadaBarra()}
        {#if dados && nivel === "area"}
          {@render vendoNaArea(dados)}
        {:else if dados && nivel === "local"}
          <SeletorCongregacao nivel="local" rotulo="A sua congregação" congregacoes={dados.congregacoes} atual={dados.congregacoes[0]?.id ?? null} {celular}
            bind:aberto={seletorAberto} semEscolha={dados.rotulo} onescolher={() => (seletorAberto = false)} />
        {/if}
      </div>
    </header>
    <nav class="abas" aria-label="Partes da visão geral">
      {#each ABAS_DA_VISAO as a (a.chave)}
        <button type="button" class:ativa={a.chave === aba} aria-current={a.chave === aba ? "page" : undefined} onclick={() => (aba = a.chave)}>{a.rotulo}</button>
      {/each}
    </nav>
  {:else if !montarAberto}
    {#if !seletorAberto}
      <nav class="abas-cel" aria-label="Partes da visão geral">
        {#each ABAS_DA_VISAO as a (a.chave)}
          <button type="button" class:ativa={a.chave === aba} aria-current={a.chave === aba ? "page" : undefined} onclick={() => (aba = a.chave)}>{a.rotulo}</button>
        {/each}
      </nav>
    {/if}
    {#if aba === "meus"}
      {#if !seletorAberto}
        <div class="mes-cel">{@render mesBotao()}<span>você escolhe os números</span></div>
        <div class="cada-cel"><span>Cada barra é</span>{@render cadaBarra()}</div>
      {/if}
      {#if dados && nivel === "area"}<div class="vendo-cel">{@render vendoNaArea(dados)}</div>{/if}
    {/if}
  {/if}

  {#if celular && seletorAberto}<!-- o seletor cobre a tela -->
  {:else if aba !== "meus"}
    <EmConstrucao titulo={ABAS_DA_VISAO.find((a) => a.chave === aba)?.rotulo ?? ""} texto="Esta parte da visão geral ainda vai ser construída. Por enquanto, monte o seu gráfico em “Meus gráficos”." />
  {:else if carregando && !dados}<Estado tipo="carregando" linhas={5} />
  {:else if falha && !dados}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if dados && montagem}
    {#if falha}<div class="aviso-erro" role="alert"><Icone nome="alerta" tam={17} traco={2} /><p>{falha}</p></div>{/if}
    {#if celular && montarAberto}
      <MontarGrafico numeros={dados.numeros} {montagem} {opcoesPor} {celular} onmudar={mudar} />
      {@render guardarLinha()}
      <button type="button" class="linha-b larga" onclick={fecharMontar}><Icone nome="grafico" tam={18} traco={2} />Ver o gráfico</button>
    {:else if celular}
      {@render cartaoDoGrafico()}
      <button type="button" class="linha-b larga" onclick={() => (montarAberto = true)}><Icone nome="filtro" tam={18} traco={2} />Mudar os números e o jeito</button>
      {@render meusGraficos()}
    {:else}
      <div class="dois">
        <MontarGrafico numeros={dados.numeros} {montagem} {opcoesPor} {celular} onmudar={mudar} />
        <div class="col">{@render cartaoDoGrafico()}{@render meusGraficos()}</div>
      </div>
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .visao { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  /* o mês (r20Mes2): o campo de 40 px com o calendário */
  .mes-botao :global(.botao.campo) { height: 40px; padding: 0 12px; font-size: 13.5px; font-weight: 600; }
  .mes-botao.cel :global(.botao.campo) { height: 38px; }
  .mes-cel { display: flex; gap: 8px; align-items: center; }
  .mes-cel > span:last-child { font-size: 12.5px; color: var(--sv-suave); }
  .cada-cel { display: flex; gap: 10px; align-items: center; }
  .cada-cel > span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .vendo-cel { display: flex; flex-direction: column; gap: 6px; }
  .vendo-cel .link { align-self: flex-start; min-height: 32px; }
  /* as abas (o traço dourado embaixo da escolhida) */
  .abas { display: flex; gap: 24px; border-bottom: 1px solid var(--sv-borda); }
  .abas button { border: 0; background: transparent; padding: 0 2px 10px; font-size: 14.5px; font-weight: 500; color: var(--sv-suave); white-space: nowrap; }
  .abas button.ativa { font-weight: 700; color: var(--sv-titulo); box-shadow: inset 0 -3px 0 #FFB800; }
  .abas-cel { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; flex: none; }
  .abas-cel::-webkit-scrollbar { display: none; }
  .abas-cel button { flex: none; height: 34px; padding: 0 14px; border-radius: 17px; border: 1px solid var(--sv-borda); background: transparent; font-size: 13.5px; font-weight: 600;
    color: var(--sv-texto); white-space: nowrap; }
  .abas-cel button.ativa { background: var(--fin-forte); border-color: var(--fin-forte); color: var(--fin-forte-texto); font-weight: 700; }
  /* o mês, trimestre, ano do alto (r18Escolha) */
  .pilulas { display: flex; gap: 6px; flex-wrap: wrap; }
  .pilulas button { height: 34px; padding: 0 12px; border-radius: 17px; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .alto { flex-wrap: nowrap; }
  /* as duas colunas: o quadro de montar (1) e o gráfico com os guardados (2) */
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .graf { padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .graf.cel { padding: 10px 12px; gap: 8px; }
  .graf-cab { display: flex; align-items: baseline; gap: 10px; }
  .graf-cab h2 { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; color: var(--sv-titulo); line-height: 1.35; }
  .graf-cab span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  /* os botões: o dourado e o de linha (m8Ouro e m8Linha) */
  .botoes { display: flex; align-items: center; gap: 10px; padding-top: 4px; }
  button.ouro { height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: inline-flex;
    align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: none; }
  button.ouro.grande { height: 44px; width: 100%; font-size: 15px; }
  button.ouro[disabled] { opacity: .6; }
  .linha-b { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px; font-weight: 600;
    display: inline-flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: none; }
  .linha-b.larga { width: 100%; height: 44px; font-size: 14.5px; }
  .nome { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 4px; }
  .nome input { flex: 1; min-width: 180px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); color: var(--sv-titulo);
    font: inherit; font-size: 16px; }
  .erro { flex-basis: 100%; font-size: 12.5px; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .erro { color: #FCA5A5; }
  /* Meus gráficos: os guardados */
  .guardados { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .rot-g { font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  .nenhum { font-size: 12.5px; color: var(--sv-suave); }
  .chip { display: inline-flex; align-items: center; height: 30px; border-radius: 15px; border: 1px solid var(--sv-borda); background: transparent; }
  .chip-b { height: 100%; padding: 0 12px; border: 0; background: transparent; border-radius: 15px; font-size: 12.5px; font-weight: 600; color: var(--sv-texto); white-space: nowrap; }
  .chip.marcado { background: #0A2342; border-color: #0A2342; }
  .chip.marcado .chip-b { color: #FFFFFF; font-weight: 700; padding-right: 4px; }
  .chip-x { width: 26px; height: 26px; margin-right: 2px; border: 0; border-radius: 13px; background: transparent; color: #FFFFFF; display: flex; align-items: center; justify-content: center; }
  :global(html[data-tema="escuro"]) .chip.marcado { background: #FFB800; border-color: #FFB800; }
  :global(html[data-tema="escuro"]) .chip.marcado .chip-b, :global(html[data-tema="escuro"]) .chip-x { color: #0A2342; }
  .aviso { font-size: 12.5px; color: var(--sv-suave); min-height: 1px; }
  .aviso:empty { display: none; }
  .link { border: 0; background: transparent; padding: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-link); text-decoration: underline; white-space: nowrap; }
  .aviso-erro { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; background: #FEF2F2; border: 1px solid #FECACA; color: #7F1D1D; }
  :global(html[data-tema="escuro"]) .aviso-erro { background: #3B1212; border-color: #7F1D1D; color: #FECACA; }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .abas button:focus-visible, .abas-cel button:focus-visible, .pilulas button:focus-visible, button.ouro:focus-visible, .linha-b:focus-visible, .chip-b:focus-visible,
  .chip-x:focus-visible, .link:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
