<!-- MINHAS CONTRIBUIÇÕES (FASE 10, Financeiro, parte 11a, issue #134): na Minha vida na igreja, o que a tesouraria lançou no nome do membro. Tela
     aprovada: rodada 37, "r37-contribuicoes", opção 1 (o "Meus dízimos" da r22 cresce; janeiro fechado, fevereiro aberto e a página do Pix).
     - O título, "o que a tesouraria lançou no seu nome · só você vê · hoje", e os números: o ano, os recibos, os Pix esperando (o celular, os 2 primeiros).
     - À esquerda, "2027, mês a mês" (cada mês com os recibos, aberto ou fechado pelo Conselho Fiscal, e o total; tocar escolhe o mês), "Informar um
       dízimo dado por Pix" e a nota da oferta de culto. À direita, "Os recibos de <mês>": cada recibo (o dia, o número, o bloco e, no notebook, a nota)
       e o Pix esperando o recibo; embaixo, se o mês está fechado ou aberto.
     - A página do Pix: o formulário do r22 (FormPix) e cada Pix que a tesouraria não confirmou, com o motivo.
     - Começa em 01/01/2027 (decisão de 08/12): antes disso, a lista diz quando começa.
     Fora do desenho, para conferir: no celular, os meses ficam embaixo do botão (o desenho do celular não tem como trocar de mês); a conta do Pix
     (do r22) continua no formulário; o subtítulo da página do Pix (no desenho, a anotação "como aprovado na rodada 22"). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import FormPix from "./FormPix.svelte";
  import { emReais } from "./meusDizimos";
  import {
    anosDosMeses, fatosDoNaoConfirmado, iconeDoRecibo, lerContribuicoes, linhaDoPix, linhaDoRecibo, mesInicial, nomeDoMes, NOTA_ANTIGO, NOTA_CULTO, notaDoNaoConfirmado,
    numerosDoAlto, rodapeDoMes, rotuloDoMes, rotuloDoPix, rotuloDoRecibo, situacaoDoMes, subtituloDaPagina, subtituloDoPix, VAZIO_ANTES, type MinhasContribuicoes
  } from "./contribuicoes";

  interface Props { celular: boolean; pagina: "lista" | "pix"; onpagina: (p: "lista" | "pix") => void }
  let { celular, pagina, onpagina }: Props = $props();

  const mat = ponte().sessao().matricula;
  let dados = $state.raw<MinhasContribuicoes | null>(null);
  let falha = $state("");
  let escolhido = $state<string | null>(null);

  async function carregar(): Promise<void> {
    falha = "";
    const r = await lerContribuicoes(mat);
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    dados = r.dados;
    if (!escolhido || !r.dados.meses.some((m) => m.mes === escolhido)) escolhido = mesInicial(r.dados);
  }
  onMount(() => { void carregar(); });

  const mes = $derived(dados?.meses.find((m) => m.mes === escolhido) ?? null);
  const anos = $derived(dados ? anosDosMeses(dados.meses) : []);
  function escolher(m: string): void {
    escolhido = m;
    if (celular) document.getElementById("mcRecibos")?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }
  function irPix(): void { onpagina("pix"); document.querySelector(".conteudo")?.scrollTo?.({ top: 0 }); }
</script>

{#snippet numeros(d: MinhasContribuicoes)}
  <div class="numeros" style:--cols={celular ? 2 : 3}>
    {#each numerosDoAlto(d, celular) as n (n.rotulo)}
      <div class="numero"><span class="rot">{n.rotulo}</span><strong class="sv-num">{n.valor}</strong><span class="sub">{n.sub}</span></div>
    {/each}
  </div>
{/snippet}

{#snippet meses(d: MinhasContribuicoes)}
  {#if !anos.length}
    <section class="cartao" aria-labelledby="mcAno"><h2 id="mcAno">{d.ano}, mês a mês</h2><p class="vazio">{VAZIO_ANTES}</p><p class="nota">{NOTA_ANTIGO}</p></section>
  {/if}
  {#each anos as a, i (a.ano)}
    <section class="cartao" aria-labelledby="mcAno{a.ano}">
      <h2 id="mcAno{a.ano}">{a.ano}, mês a mês</h2>
      <ul class="linhas">
        {#each a.meses as m (m.mes)}
          <li>
            <button type="button" class="linha mes" class:sel={m.mes === escolhido} aria-pressed={m.mes === escolhido} onclick={() => escolher(m.mes)}>
              <span class="ic" class:verde={!!m.fechadoEm} class:azul={!m.fechadoEm}><Icone nome={m.fechadoEm ? "cadeado" : "calendario"} tam={16} traco={2} /></span>
              <span class="txt"><span class="tit">{rotuloDoMes(m)}</span><span class="sub2">{situacaoDoMes(m)}</span></span>
              <strong class="valor mesv sv-num">{emReais(m.total)}</strong>
            </button>
          </li>
        {/each}
      </ul>
      {#if i === anos.length - 1}<p class="nota">{NOTA_ANTIGO}</p>{/if}
    </section>
  {/each}
{/snippet}

{#snippet recibos(d: MinhasContribuicoes)}
  {#if mes}
    <section class="cartao" id="mcRecibos" aria-labelledby="mcRecTit">
      <div class="topo">
        <h2 id="mcRecTit">Os recibos de {nomeDoMes(mes.mes)}</h2>
        {#if mes.fechadoEm}<span class="etiq verde"><Icone nome="cadeado" tam={12} traco={2.4} />fechado</span>{:else}<span class="etiq azul">aberto</span>{/if}
      </div>
      {#if !mes.recibos.length && !mes.pix.length}<p class="vazio">Ainda não há recibo no seu nome em {nomeDoMes(mes.mes)}.</p>{/if}
      <ul class="linhas">
        {#each mes.recibos as r (r.id)}
          <li class="linha rec">
            <span class="ic recibo"><Icone nome={iconeDoRecibo(r)} tam={17} traco={2} /></span>
            <span class="txt"><span class="tit">{rotuloDoRecibo(r)}</span><span class="sub2">{linhaDoRecibo(r, celular)}</span></span>
            <strong class="valor sv-num">{emReais(r.valor)}</strong>
          </li>
        {/each}
        {#each mes.pix as p (p.id)}
          <li class="linha rec">
            <span class="ic ouro"><Icone nome="relogio" tam={17} traco={2} /></span>
            <span class="txt"><span class="tit">{rotuloDoPix(p)}</span><span class="sub2">{linhaDoPix(p)}</span></span>
            <span class="etiq ouro">esperando</span>
          </li>
        {/each}
      </ul>
      <p class="nota">{rodapeDoMes(mes, d.congregacao)}</p>
    </section>
  {/if}
{/snippet}

{#snippet botaoPix()}
  <button type="button" class="ouro-btn" class:cel={celular} onclick={irPix}><Icone nome="celular" tam={18} traco={2.2} />Informar um dízimo dado por Pix</button>
{/snippet}

{#snippet naoConfirmados(d: MinhasContribuicoes)}
  {#each d.naoConfirmados as n (n.id)}
    <section class="cartao" aria-label="Um Pix não confirmado">
      <div class="topo"><h2>Um Pix não confirmado</h2><span class="etiq verm">não confirmado</span></div>
      <dl class="fatos">
        {#each fatosDoNaoConfirmado(n) as [rot, val] (rot)}<div><dt>{rot}</dt><dd class="sv-num">{val}</dd></div>{/each}
      </dl>
      <p class="nota">{notaDoNaoConfirmado(d.sexo, d.congregacao)}</p>
    </section>
  {/each}
{/snippet}

<div class="mc" class:cel={celular}>
  {#if falha && !dados}<Estado tipo="erro" texto={falha} ontentar={carregar} />
  {:else if !dados}<Estado tipo="carregando" linhas={5} />
  {:else if pagina === "pix"}
    {#if !celular}
      <header class="cab">
        <div class="tits"><h1>Minhas contribuições · o dízimo por Pix</h1><p>{subtituloDoPix(dados.hoje)}</p></div>
        <button type="button" class="voltar" onclick={() => onpagina("lista")}><Icone nome="voltar" tam={17} traco={2} />Voltar</button>
      </header>
    {:else}
      {@render naoConfirmados(dados)}
    {/if}
    <!-- o formulário fica num lugar só, nos dois desenhos: trocar de desenho não o monta de novo, e o que se digitou fica (#319) -->
    <div class={celular ? "solto" : "dois pix"}>
      <FormPix {celular} conta={dados.conta} oninformado={carregar} />
      {#if !celular && dados.naoConfirmados.length}<div class="col">{@render naoConfirmados(dados)}</div>{/if}
    </div>
  {:else if celular}
    {@render numeros(dados)}
    {@render recibos(dados)}
    {@render botaoPix()}
    {@render meses(dados)}
  {:else}
    <header class="cab"><div class="tits"><h1>Minhas contribuições</h1><p>{subtituloDaPagina(dados.hoje)}</p></div></header>
    {@render numeros(dados)}
    <div class="dois lista">
      <div class="col">
        {@render meses(dados)}
        {@render botaoPix()}
        <p class="nota">{NOTA_CULTO}</p>
      </div>
      {#if mes}<div class="col">{@render recibos(dados)}</div>{/if}
    </div>
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .mc { display: flex; flex-direction: column; gap: 12px; }
  .cab { display: flex; align-items: center; gap: 14px; }
  .tits { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cab p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0; }
  .voltar { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: transparent; color: var(--sv-titulo); display: flex; align-items: center;
    gap: 8px; font-size: 14px; font-weight: 600; white-space: nowrap; flex: none; }
  .voltar :global(svg) { color: var(--sv-icone); }
  .numeros { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 10px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12px; color: var(--sv-suave); }
  .numero strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); }
  .numero .sub { font-size: 11.5px; color: var(--sv-suave); }
  .solto { display: contents; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.lista { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); }
  .dois.pix { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 11px 14px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .cel .cartao { padding: 8px 12px; }
  .topo { display: flex; align-items: center; gap: 8px; min-height: 24px; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.6; }
  .linhas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .linha { display: flex; align-items: center; gap: 10px; min-height: 48px; width: 100%; text-align: left; }
  .cel .linha.rec { min-height: 46px; }
  .linhas li + li > .linha, .linhas li.linha + li.linha { border-top: 1px solid var(--sv-linha); }
  .linha.mes { min-height: 50px; border: 0; background: transparent; padding: 0; color: inherit; }
  .linhas li + li > .linha.mes { border-top: 1px solid var(--sv-linha); }
  .linha.mes.sel { background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; margin: 0 -14px; padding: 0 14px; width: calc(100% + 28px); }
  .cel .linha.mes.sel { margin: 0 -12px; padding: 0 12px; width: calc(100% + 24px); }
  :global(html[data-tema="escuro"]) .linha.mes.sel { background: #3A2E0B; }
  .linha.mes:focus-visible { outline: 2px solid var(--sv-ouro); outline-offset: -2px; }
  .ic { width: 32px; height: 32px; border-radius: 9px; flex: none; display: flex; align-items: center; justify-content: center; }
  .ic.verde { background: #DDF3EF; color: #0F766E; }
  .ic.azul { background: #E3ECFD; color: #1D4ED8; }
  .ic.recibo { background: #DCFCE7; color: #15803D; }
  .ic.ouro { background: #FFF4D1; color: #8A5A00; }
  .txt { flex: 1; min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .tit { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sub2 { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .valor { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .valor.mesv { font-size: 14px; font-weight: 800; }
  .etiq { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .etiq.verde { background: #DDF3EF; color: #0F766E; }
  .etiq.azul { background: #E3ECFD; color: #1D4ED8; }
  .etiq.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiq.verm { background: #FDE4E4; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .etiq.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .etiq.azul { background: #13294A; color: #93C5FD; }
  :global(html[data-tema="escuro"]) .etiq.ouro { background: #3A2E0B; color: #FCD34D; }
  :global(html[data-tema="escuro"]) .etiq.verm { background: #4C1717; color: #FCA5A5; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; margin: 0; padding-top: 4px; }
  .col > .nota { padding: 0; }
  .vazio { font-size: 13px; color: var(--sv-texto); line-height: 1.45; margin: 4px 0; }
  .ouro-btn { display: flex; align-items: center; justify-content: center; gap: 8px; height: 42px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px;
    font-weight: 700; white-space: nowrap; }
  .ouro-btn.cel { height: 44px; }
  .ouro-btn:focus-visible { outline: 3px solid rgba(255, 184, 0, .45); outline-offset: 2px; }
  .fatos { margin: 0; display: flex; flex-direction: column; }
  .fatos div { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
  .cel .fatos div { grid-template-columns: 96px minmax(0, 1fr); padding: 5px 0; }
  .fatos div + div { border-top: 1px solid var(--sv-linha); }
  dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.4; min-width: 0; }
</style>
