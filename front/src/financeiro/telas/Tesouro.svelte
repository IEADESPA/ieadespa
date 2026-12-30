<!-- A situação do tesouro (parte 9, issue #126; rodada 21, "r21-tesouro", opção 1, versão única).
     - A TESOURARIA GERAL e o CONSELHO FISCAL: os 3 números de hoje (o que está nos centros de custo da Geral, o que entrou hoje pelo rateio e o
       que saiu hoje); à esquerda, o rateio de hoje (os 60% divididos) e as saídas de hoje; à direita, cada centro (o Presidente, o Tesouro Geral e
       a Convenção) com o saldo, o que entrou hoje e a barra, e as duas entradas da Convenção, hoje e no mês. Tocar num centro abre o livro dele
       (o mesmo dos departamentos, Departamentos.svelte com conjunto="tesouro"). No celular, os números, os centros e a Convenção. Só a Geral tem
       o botão do rateio (o Conselho Fiscal confere, não rateia).
     - A CONGREGAÇÃO e a ÁREA: o aviso e o que os 60% delas levaram a cada centro (pela rota do rateio): a congregação, o que foi
       rateado no mês de agora; a área, o rateio de hoje, como o desenho (ele, 11/12/2026).
     O servidor confere tudo de novo; os textos estão em ../tesouro.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import CentrosDoPainel from "../partes/CentrosDoPainel.svelte";
  import DivisaoDos60 from "../partes/DivisaoDos60.svelte";
  import NumerosDoPainel from "../partes/NumerosDoPainel.svelte";
  import Quadro from "../partes/Quadro.svelte";
  import { ir, nivelDaSessao } from "../estado.svelte";
  import type { LinhaCentroDoPainel, PainelTesouro, RateioDaCongregacao } from "../tipos";
  import { emReais } from "../lancamentos";
  import { horaAgora } from "../saldos";
  import { avisoDaLista, barrasDosCentros } from "../departamentos";
  import { lerRateioDaCongregacao, PERCENTUAIS_PADRAO, tituloDaDivisao } from "../rateio";
  import { avisoDoTesouro, botaoDoRateio, entradasDaConvencao, iconeDoCentroDoTesouro, lerPainelTesouro, linhaDaSaidaDoTesouro, maisHoje, NOTA_DAS_SAIDAS,
    NOTA_DOS_CENTROS, notaDaConvencao, notaDoRateioDeHoje, SEM_RATEIO_HOJE, subDoTituloTesouro, subDoTituloTesouroDaCongregacao, TITULO_DA_DIVISAO_DE_HOJE } from "../tesouro";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const nivel = nivelDaSessao();
  /** a Geral e o Conselho Fiscal veem o painel; a congregação e a área, os 60% delas */
  const doPainel = nivel === "geral" || nivel === "conselho";

  let painel = $state.raw<PainelTesouro | null>(null);
  let doLocal = $state.raw<RateioDaCongregacao | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let escolhida = $state<number | null>(null);
  let seletorAberto = $state(false);
  let pedido = 0;

  const barras = $derived(painel ? barrasDosCentros(painel.centros) : []);
  const linhasDosCentros = $derived<readonly LinhaCentroDoPainel[]>(painel ? painel.centros.map((x) => ({ id: x.id, nome: x.nome, sub: x.sub,
    icone: iconeDoCentroDoTesouro(x.codigo), saldo: x.saldo, mais: x.hoje ? maisHoje(x.hoje) : null })) : []);
  const convencao = $derived(painel ? entradasDaConvencao(painel.convencao, painel.percentuais) : []);
  const avisoDasSaidas = $derived(painel ? avisoDaLista(painel.saidas.length, painel.totalSaidas) : "");
  const congregacoesDoSeletor = $derived<readonly CongregacaoDoSeletor[]>(!doLocal ? [] : doLocal.nivel === "local"
    ? (doLocal.congregacaoId ? [{ id: doLocal.congregacaoId, nome: doLocal.congregacao ?? "", area: null }] : [])
    : doLocal.congregacoes.map((x) => ({ id: x.id, nome: x.nome, numero: x.numero, area: doLocal?.area ?? null })));
  const nomeLocal = $derived(doLocal ? (doLocal.nivel === "local" ? doLocal.congregacao
    : escolhida !== null ? (doLocal.congregacoes.find((x) => x.id === escolhida)?.nome ?? null) : doLocal.area) : null);

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = doPainel ? await lerPainelTesouro() : await lerRateioDaCongregacao(escolhida);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    if ("centros" in r.dados) painel = r.dados; else doLocal = r.dados;
  }
  $effect(() => { untrack(() => void carregar()); });

  function escolherCongregacao(c: number | null): void {
    escolhida = c;
    seletorAberto = false;
    void carregar();
  }

  function abrirRateio(): void {
    const id = painel?.rateioHoje?.id;
    ir(id ? { tela: "rateio", id } : { tela: "rateio" });
  }
</script>

<!-- o rateio de hoje: os 60% que entraram, divididos (a soma das linhas que valem dos rateios de hoje) -->
{#snippet rateioDeHoje(p: PainelTesouro)}
  <Quadro titulo="O rateio de hoje" nota={p.rateioHoje ? notaDoRateioDeHoje(p.rateioHoje) : undefined} {celular} rotulo="O rateio de hoje">
    {#if p.rateioHoje}
      <DivisaoDos60 titulo={TITULO_DA_DIVISAO_DE_HOJE} total={p.rateioHoje.total} percentuais={p.percentuais} compacto solta />
    {:else}<p class="vazio">{SEM_RATEIO_HOJE}</p>{/if}
  </Quadro>
{/snippet}

<!-- as saídas de hoje dos 3 centros (a estornada fica riscada) -->
{#snippet saidasDeHoje(p: PainelTesouro)}
  <Quadro titulo="As saídas de hoje" nota={NOTA_DAS_SAIDAS} {celular} rotulo="As saídas de hoje">
    <ul class="movs">
      {#each p.saidas as s (s.id)}
        {@const l = linhaDaSaidaDoTesouro(s)}
        <li class="mov" class:estornado={l.estornado}>
          <span class="tile" aria-hidden="true"><Icone nome="saida" tam={15} traco={2} /></span>
          <span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}</span></span>
          <strong class="val">{l.valor}</strong>
        </li>
      {:else}<li class="vazio">Nenhuma saída hoje.</li>{/each}
    </ul>
    {#if avisoDasSaidas}<p class="mais-lista">{avisoDasSaidas}</p>{/if}
  </Quadro>
{/snippet}

<!-- cada centro: o saldo e o que entrou hoje; tocar abre o livro -->
{#snippet centros()}
  <Quadro titulo="Cada centro de custo" nota={NOTA_DOS_CENTROS} {celular} rotulo="Cada centro de custo">
    <CentrosDoPainel linhas={linhasDosCentros} {barras} {celular} vazio="Os centros de custo da Geral ainda não estão no catálogo."
      onabrir={(id) => ir({ tela: "situacao-tesouro", centro: id })} />
  </Quadro>
{/snippet}

<!-- a Convenção: o fundo convencional e o dízimo do pastor, o que entrou hoje e no mês -->
{#snippet duasEntradas(p: PainelTesouro)}
  <Quadro titulo="Convenção: as duas entradas" nota={notaDaConvencao(p.mes)} {celular} rotulo="Convenção: as duas entradas">
    <ul class="conv">
      {#each convencao as x (x.chave)}
        <li class="c-ent">
          <span class="oq"><span class="t">{x.rotulo}</span><span class="s">{x.sub}</span></span>
          {#if x.hoje}<span class="mais"><Icone nome="tendencia" tam={12} traco={2.4} />{maisHoje(x.hoje)}</span>{/if}
          <strong class="val">{emReais(x.mes)}</strong>
        </li>
      {/each}
    </ul>
  </Quadro>
{/snippet}

<div class="tesouro" class:cel={celular}>
  {#if carregando && !painel && !doLocal}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !painel && !doLocal}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />

  {:else if doPainel && painel}
    <!-- ===== a Geral e o Conselho Fiscal: o painel de hoje ===== -->
    {#if !celular}
      <header class="cab-pag">
        <div class="textos"><h1>Situação do tesouro</h1><p>{subDoTituloTesouro(painel.hoje, horaAgora())}</p></div>
        {#if nivel === "geral"}<button type="button" class="contorno" onclick={abrirRateio}><Icone nome="balanca" tam={17} traco={2} />{botaoDoRateio(!!painel.rateioHoje)}</button>{/if}
      </header>
    {/if}
    <NumerosDoPainel itens={painel.numeros} {celular} />
    {#if celular}
      {@render centros()}
      {@render duasEntradas(painel)}
    {:else}
      <div class="dois">
        <div class="pilha">{@render rateioDeHoje(painel)}{@render saidasDeHoje(painel)}</div>
        <div class="pilha">{@render centros()}{@render duasEntradas(painel)}</div>
      </div>
    {/if}

  {:else if !doPainel && doLocal}
    <!-- ===== a congregação e a área: o que os 60% levaram a cada centro ===== -->
    {@const lado = doLocal.nivel}
    {#snippet seletor()}
      <SeletorCongregacao nivel={lado} rotulo="Vendo" congregacoes={congregacoesDoSeletor} atual={lado === "local" ? doLocal?.congregacaoId ?? null : escolhida} {celular}
        bind:aberto={seletorAberto} semEscolha={lado === "local" ? (doLocal?.congregacao ?? "A sua congregação") : celular ? `As ${doLocal?.congregacoes.length ?? 0} da ${doLocal?.area ?? "área"}` : `As ${doLocal?.congregacoes.length ?? 0} da área`}
        onescolher={escolherCongregacao} />
    {/snippet}
    {#if celular}
      {#if lado === "area"}{@render seletor()}{/if}
    {:else}
      <header class="cab-pag"><div class="textos"><h1>Situação do tesouro</h1><p>{subDoTituloTesouroDaCongregacao({ nivel: lado, nome: lado === "local" ? doLocal.congregacao : doLocal.area })}</p></div>{@render seletor()}</header>
    {/if}
    {#if !(celular && seletorAberto)}
      {@const aviso = avisoDoTesouro({ nivel: lado, nome: lado === "local" ? doLocal.congregacao : doLocal.area, mes: doLocal.mes })}
      <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>{aviso.forte}</strong>{aviso.resto}</p></div>
      <DivisaoDos60 titulo={tituloDaDivisao({ nivel: lado, nome: nomeLocal, mes: doLocal.mes })} total={doLocal.total} percentuais={PERCENTUAIS_PADRAO} compacto={celular} />
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .tesouro { display: flex; flex-direction: column; gap: 12px; }
  .tesouro.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: none; }
  .contorno :global(svg) { color: var(--sv-suave); }
  .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .dois { display: grid; grid-template-columns: 1fr 1.15fr; gap: 14px; align-items: start; }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .vazio { padding: 6px 0; font-size: 13px; color: var(--sv-suave); list-style: none; }
  /* as linhas das saídas e da Convenção */
  .movs, .conv { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .tile { width: 28px; height: 28px; border-radius: 8px; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; flex: none; }
  .oq { min-width: 0; line-height: 1.3; display: flex; flex-direction: column; flex: 1; }
  .oq .t { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; font-size: 13.5px; }
  .mov { display: flex; align-items: center; gap: 10px; min-height: 44px; border-top: 1px solid var(--sv-linha); }
  .mov:first-child { border-top: 0; }
  .mov.estornado .t, .mov.estornado .val { text-decoration: line-through; color: var(--sv-suave); }
  .mais-lista { display: flex; align-items: center; min-height: 40px; border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-suave); }
  .c-ent { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 2px 0; border-top: 1px solid var(--sv-linha); }
  .c-ent:first-child { border-top: 0; }
  .cel .c-ent .t { white-space: normal; }
  .mais { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 11px; background: #DCFCE7; color: #166534;
    font-size: 11.5px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; flex: none; }
  :global(html[data-tema="escuro"]) .mais { background: #14532D; color: #BBF7D0; }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
</style>
