<!-- O caixa único (parte 6; rodada 21, "r21-caixa", opção 1: versão única, só da Tesouraria Geral, em 4 passos). No alto, os 4 passos e as duas
     contas (a espécie no caixa e o Pix na conta geral hoje); embaixo, o livro do caixa (a espécie e o Pix em colunas separadas) e o que se faz agora:
     com espécie no caixa, ela vira Pix (levada ao banco ou num Pix, com a foto do comprovante); sem espécie, o fim do dia. Os passos 1 e 2 (a
     congregação traz, o caixa anota e dá o recibo) são o "Receber o repasse" (parte 5): o repasse aceito já é a linha do livro. O livro mostra 7
     linhas e rola (aberto no fim, o mais novo embaixo); a linha que acabou de acontecer fica destacada. No celular (#163, a regra dele de
     11/12/2026: toda função do notebook vai ao celular), o livro vem embaixo do cartão, inteiro, cada linha com a espécie e o Pix escritos.
     O servidor confere tudo de novo; os textos estão em ../caixa.ts. -->
<script lang="ts">
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { barra, soVeOFinanceiro } from "../estado.svelte";
  import type { PainelCaixa } from "../tipos";
  import { diaComSemana, emReais, reais } from "../lancamentos";
  import { quandoFoi } from "../repasses";
  import { deOnde, destaque, estadoDoPasso, horasTexto, lerArquivo, lerCaixa, lerComprovante, PASSOS, sinal, subDoTitulo, textosDasContas,
    virarPix, type ComoVirou, type Comprovante } from "../caixa";
  import Bola from "./repasses/Bola.svelte";

  interface Props { celular: boolean }
  let { celular }: Props = $props();
  /** quem só vê o Financeiro (#142) acompanha o dia: no lugar de "A espécie vira Pix", o cartão do fim do dia */
  const soVe = soVeOFinanceiro();

  let painel = $state.raw<PainelCaixa | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let como = $state<ComoVirou>("BANCO");
  let comprovante = $state.raw<Comprovante | null>(null);
  let lendo = $state(false);
  let gravando = $state(false);
  let erro = $state("");

  const txt = $derived(painel ? textosDasContas(painel) : null);
  const quando = $derived(painel ? quandoFoi(painel.agora) : "");
  const diaCurto = $derived(painel ? diaComSemana(painel.hoje).replace(/\/\d{4}$/, "") : "");
  const novo = $derived(painel ? destaque(painel) : null);
  let corpoLivro = $state<HTMLDivElement | null>(null);

  // o livro abre no fim (o mais novo embaixo, como o desenho mostra as 7 linhas mais novas), a cada vez que ele chega do servidor
  $effect(() => {
    if (painel && corpoLivro) corpoLivro.scrollTop = corpoLivro.scrollHeight;
  });

  $effect(() => { barra.tituloCelular = "Caixa único"; return () => { barra.tituloCelular = null; }; });

  async function carregar(): Promise<void> {
    carregando = true;
    falha = "";
    const r = await lerCaixa();
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    painel = r.dados;
  }
  void carregar();

  async function escolherArquivo(ev: Event): Promise<void> {
    const input = ev.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    lendo = true;
    const r = await lerArquivo(f);
    lendo = false;
    if (typeof r === "string") { erro = r; return; }
    erro = "";
    comprovante = r;
  }

  async function anotar(): Promise<void> {
    if (!painel || gravando || lendo) return;
    if (!comprovante) { erro = "Anexe a foto do comprovante do depósito ou do Pix."; return; }
    gravando = true;
    erro = "";
    const r = await virarPix(como, painel.contas.especie, comprovante);
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erro = r.mensagem; if (r.status === 409) await carregar(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    comprovante = null;
    como = "BANCO";
    await carregar();
  }

  async function verComprovante(id: number): Promise<void> {
    const r = await lerComprovante(id);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
</script>

{#snippet passos(p: PainelCaixa)}
  <ol class="passos" class:cel={celular} aria-label="Os 4 passos do caixa">
    {#each PASSOS as nome, i (nome)}
      {#if i}<li class="traco" class:feito={i < p.passo} aria-hidden="true"></li>{/if}
      <li class="passo" class:atual={i + 1 === p.passo} aria-current={i + 1 === p.passo ? "step" : undefined}>
        <Bola n={i + 1} estado={estadoDoPasso(i, p.passo)} marca tam={celular ? 22 : 24} />{#if !celular}<span>{nome}</span>{:else}<span class="so-leitor">{nome}</span>{/if}
      </li>
    {/each}
  </ol>
{/snippet}

{#snippet contas(p: PainelCaixa)}
  {#if txt}
    <div class="contas" class:cel={celular}>
      <section class="conta esp" aria-label={txt.especieRot}>
        <span class="rot"><Icone nome="dinheiro" tam={17} traco={2} />{txt.especieRot}</span>
        <strong>{emReais(p.contas.especie)}</strong><span class="sub">{txt.especieSub}</span>
      </section>
      <section class="conta pix" aria-label={txt.pixRot}>
        <span class="rot"><Icone nome="banco" tam={17} traco={2} />{txt.pixRot}</span>
        <strong>{emReais(p.contas.pixHoje)}</strong><span class="sub">{txt.pixSub}</span>
      </section>
    </div>
  {/if}
{/snippet}

{#snippet livro(p: PainelCaixa)}
  <section class="livro" aria-label="O livro do caixa">
    <div class="livro-cab"><h2>O livro do caixa</h2><span>{celular ? "hoje" : "hoje · a espécie e o Pix em colunas separadas"}</span></div>
    <div class="tab" role="table" aria-label="Os movimentos de hoje">
      <div class="fila cab" role="row"><span role="columnheader">Hora</span><span role="columnheader">O que aconteceu</span><span role="columnheader" class="dir">Espécie</span><span role="columnheader" class="dir">Pix</span></div>
      <!-- a caixa que rola recebe o foco do teclado, para rolar sem o mouse (a regra das regiões roláveis), só quando passa de 7 linhas -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="corpo" bind:this={corpoLivro} tabindex={!celular && p.livro.length > 7 ? 0 : undefined}>
      {#each p.livro as l (`${l.tipo}-${l.id}`)}
        <div class="fila" class:agora={novo === `${l.tipo}-${l.id}`} role="row">
          <span role="cell" class="hora">{l.hora}</span>
          <span role="cell" class="oq"><span class="t"><span class="tt">{l.titulo}</span>{#if l.tipo === "virada"}<span class="selo"><Icone nome="transferir" tam={12} traco={2.4} />virou Pix</span>{/if}</span>
            <span class="s">{l.sub}{#if l.tipo === "virada"}{" · "}<button type="button" class="link" onclick={() => void verComprovante(l.id)}>comprovante</button>{/if}</span></span>
          <span role="cell" class="dir val esp" class:sai={(l.especie ?? 0) < 0} class:nada={!l.especie}><span class="rot-cel">Espécie </span>{sinal(l.especie)}</span>
          <span role="cell" class="dir val pix" class:entra={(l.pix ?? 0) > 0} class:nada={!l.pix}><span class="rot-cel">Pix </span>{sinal(l.pix)}</span>
        </div>
      {:else}<p class="vazio">Nenhum movimento hoje. O repasse que a Tesouraria Geral recebe em Repasses entra aqui.</p>{/each}
      </div>
    </div>
  </section>
{/snippet}

{#snippet virar(p: PainelCaixa)}
  <section class="cartao acao" aria-label="A espécie vira Pix">
    <div class="ac-cab"><h2>A espécie vira Pix</h2><span>{deOnde(p.livro, p.contas.especie)}</span></div>
    <div class="campo">
      <span class="rotulo" id="cx-como">Como</span>
      <div class="pilulas" role="radiogroup" aria-labelledby="cx-como">
        {#each [["BANCO", "Levou ao banco"], ["PIX", "Fez um Pix com ela"]] as [v, t] (v)}
          <button type="button" role="radio" aria-checked={como === v} class:marcada={como === v} onclick={() => (como = v as ComoVirou)}>{t}</button>
        {/each}
      </div>
    </div>
    <div class="campo">
      <span class="rotulo">Foto do comprovante<span class="obrig" aria-hidden="true">*</span></span>
      <label class="arquivo">
        <Icone nome="camera" tam={16} traco={2} />
        <span class="nome" class:vazio={!comprovante}>{lendo ? "lendo…" : comprovante ? comprovante.nome : "Tirar ou escolher a foto (ou o PDF)"}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="escondido" aria-label="Foto do comprovante" onchange={(e) => void escolherArquivo(e)} />
      </label>
    </div>
    <div class="vai"><span class="menos">Espécie − {reais(p.contas.especie)}</span><Icone nome="seta" tam={13} traco={2} /><span class="mais">Pix + {reais(p.contas.especie)}</span></div>
    <button type="button" class="ouro" disabled={gravando} aria-busy={gravando} onclick={() => void anotar()}><Icone nome="check" tam={18} traco={2.2} />Anotar: virou Pix</button>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  </section>
{/snippet}

{#snippet fimDoDia(p: PainelCaixa)}
  <section class="cartao acao" aria-label="O fim do dia">
    <div class="ac-cab"><h2>O fim do dia</h2><span>{diaCurto}</span></div>
    <div class="zero"><Icone nome="check" tam={20} traco={2.6} /><div><strong>Espécie no caixa: {emReais(p.contas.especie)}</strong><span>o ideal: toda a espécie virou Pix</span></div></div>
    <div class="lin forte"><span><Icone nome="banco" tam={14} traco={2} />No banco: Pix na conta geral</span><span class="v">{emReais(p.contas.pixHoje)}</span></div>
    <div class="lin"><span>Pix direto das congregações</span><span class="v">{emReais(p.contas.pixDireto)}</span></div>
    <div class="lin"><span>Espécie que virou Pix {horasTexto(p.contas.horasViradas)}</span><span class="v">{emReais(p.contas.especieVirou)}</span></div>
    <div class="lin"><span>Recibos dados hoje</span><span class="v">{p.contas.recibos}</span></div>
    <p class="nota">O rateio sai do que está no banco. A espécie não fica guardada: vira Pix no mesmo dia.</p>
  </section>
{/snippet}

<div class="caixa" class:cel={celular}>
  {#if carregando && !painel}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !painel}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if painel}
    {#if celular}
      <p class="data">{quando}</p>
      {@render passos(painel)}
      {@render contas(painel)}
      {#if painel.passo === 3 && !soVe}{@render virar(painel)}{:else}{@render fimDoDia(painel)}{/if}
      {@render livro(painel)}
    {:else}
      <header class="cab-pag">
        <div class="textos"><h1>Caixa único</h1><p>{quando} · {subDoTitulo(painel)}</p></div>
        <span class="chip"><span class="ponto" aria-hidden="true"></span><Icone nome="bandeja" tam={16} traco={2} />Caixa único · Tesouraria Geral</span>
      </header>
      {@render passos(painel)}
      {@render contas(painel)}
      <div class="dois">
        {@render livro(painel)}
        {#if painel.passo === 3 && !soVe}{@render virar(painel)}{:else}{@render fimDoDia(painel)}{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .caixa { display: flex; flex-direction: column; gap: 12px; }
  .caixa.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chip { height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); display: flex; align-items: center; gap: 8px;
    font-size: 13px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; flex: none; }
  .chip .ponto { width: 8px; height: 8px; border-radius: 4px; background: #166534; }
  .data { font-size: 12.5px; color: var(--sv-suave); }
  /* os 4 passos (o r21CxPassos) */
  .passos { list-style: none; display: flex; align-items: center; gap: 8px; margin: 0; padding: 0; }
  .passos.cel { gap: 4px; }
  .passo { display: flex; align-items: center; gap: 6px; white-space: nowrap; font-size: 12.5px; font-weight: 600; color: var(--sv-suave); }
  .passo.atual { font-weight: 800; color: var(--sv-titulo); }
  .traco { flex: 1; min-width: 6px; height: 2px; background: var(--sv-linha); }
  .traco.feito { background: #166534; }
  :global(html[data-tema="escuro"]) .traco.feito { background: #86EFAC; }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  /* as duas contas (o r20Contas) */
  .contas { display: grid; grid-template-columns: 1fr 1.6fr; gap: 12px; }
  .contas.cel { grid-template-columns: 1fr 1.25fr; gap: 8px; }
  .conta { border-radius: 14px; padding: 12px 16px; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .cel .conta { padding: 10px 12px; }
  .conta .rot { display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 700; white-space: nowrap; }
  .conta strong { font-size: 24px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .conta.pix strong { font-size: 28px; }
  .cel .conta strong, .cel .conta.pix strong { font-size: 19px; }
  .conta .sub { font-size: 11.5px; color: var(--sv-suave); line-height: 1.3; }
  .esp { background: #FFF4D1; }
  .esp .rot { color: #8A5A00; }
  .pix { background: #DDF3EF; }
  .pix .rot { color: #166534; }
  :global(html[data-tema="escuro"]) .esp { background: #3A2E0B; }
  :global(html[data-tema="escuro"]) .esp .rot { color: #FCD34D; }
  :global(html[data-tema="escuro"]) .pix { background: #0F3D3A; }
  :global(html[data-tema="escuro"]) .pix .rot { color: #86EFAC; }
  .dois { display: grid; grid-template-columns: 1.45fr 1fr; gap: 14px; align-items: start; }
  /* o livro (o r20Movs) */
  .livro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .livro-cab { display: flex; align-items: baseline; gap: 8px; padding: 10px 14px 8px; }
  .livro-cab h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; }
  .livro-cab span { font-size: 12px; color: var(--sv-suave); }
  .fila { display: grid; grid-template-columns: 62px minmax(0, 1fr) 104px 104px; gap: 10px; padding: 0 14px; min-height: 36px; align-items: center;
    border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); }
  .fila.cab { min-height: 30px; border-top: 0; background: var(--sv-fundo); font-size: 12px; font-weight: 700; color: var(--sv-suave); }
  /* 7 linhas inteiras à vista (36 px cada, a borda dentro), o resto rola */
  .corpo { max-height: calc(7 * 36px); overflow-y: auto; overscroll-behavior: contain; }
  .corpo:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .fila.agora { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .rot-cel { display: none; }
  /* o livro no celular (#163): sem as colunas; a hora, o que aconteceu e, à direita, a espécie e o Pix escritos (o que não mexeu não aparece);
     o cabeçalho fica só para o leitor de tela; o livro inteiro, sem a caixa que rola */
  .cel .livro-cab { padding: 10px 10px 6px; }
  .cel .fila { grid-template-columns: 40px minmax(0, 1fr) auto; grid-template-areas: "hora oq esp" "hora oq pix"; gap: 1px 8px; padding: 6px 10px; min-height: 44px; }
  .cel .fila.cab { position: absolute; width: 1px; height: 1px; min-height: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .cel .hora { grid-area: hora; align-self: start; padding-top: 1px; }
  .cel .oq { grid-area: oq; }
  .cel .oq .t, .cel .oq .s { white-space: normal; flex-wrap: wrap; }
  /* o "comprovante" do livro: 44 px de toque no telefone sem mudar a linha (o enchimento some na margem negativa; o portão da #163, M-3) */
  .cel .oq .s { overflow: visible; }
  .cel .oq .s .link { display: inline-block; position: relative; padding: 15px 0; margin: -15px 0; }
  .cel .val.esp { grid-area: esp; }
  .cel .val.pix { grid-area: pix; }
  .cel .val { white-space: nowrap; font-size: 12.5px; }
  .cel .val.nada { display: none; }
  .cel .rot-cel { display: inline; margin-right: 4px; font-weight: 500; color: var(--sv-suave); font-size: 11.5px; }
  .cel .corpo { max-height: none; overflow: visible; }
  .cel .ac-cab { flex-wrap: wrap; }
  .cel .ac-cab span { white-space: normal; }
  .hora { color: var(--sv-suave); font-size: 12px; }
  .oq { min-width: 0; line-height: 1.28; display: flex; flex-direction: column; }
  .oq .t { display: flex; align-items: center; gap: 6px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; }
  .oq .tt { overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .selo { display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border-radius: 10px; background: #E3ECFD; color: #1D4ED8; font-size: 11.5px;
    font-weight: 700; flex: none; }
  :global(html[data-tema="escuro"]) .selo { background: #13294A; color: #93C5FD; }
  .dir { text-align: right; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); }
  .val.sai { color: #8A5A00; }
  .val.entra { color: #166534; }
  :global(html[data-tema="escuro"]) .val.sai { color: #FCD34D; }
  :global(html[data-tema="escuro"]) .val.entra { color: #86EFAC; }
  .link { border: 0; background: none; padding: 0; color: var(--sv-link); font-size: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
  .vazio { padding: 14px; font-size: 13px; color: var(--sv-suave); }
  /* o cartão do que se faz agora (o r21CxAcao) */
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .acao { padding: 12px 16px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .cel .acao { padding: 10px 13px; gap: 7px; }
  .ac-cab { display: flex; align-items: baseline; gap: 8px; }
  .ac-cab h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; }
  .ac-cab span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .campo { display: flex; flex-direction: column; gap: 5px; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  .pilulas { display: flex; gap: 8px; flex-wrap: wrap; }
  .pilulas button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  .pilulas button:focus-visible, .ouro:focus-visible, .link:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .arquivo { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo);
    font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .arquivo:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo :global(svg) { color: var(--sv-suave); }
  .arquivo .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo .nome.vazio { color: var(--sv-suave); }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  .vai { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 2px 0; }
  .vai :global(svg) { color: var(--sv-suave); }
  .menos { font-weight: 800; color: #8A5A00; }
  .mais { font-weight: 800; color: #166534; }
  :global(html[data-tema="escuro"]) .menos { color: #FCD34D; }
  :global(html[data-tema="escuro"]) .mais { color: #86EFAC; }
  .ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; }
  .ouro[disabled] { opacity: .6; cursor: default; }
  .erro { font-size: 13px; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .erro { color: #FCA5A5; }
  .zero { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #DCFCE7; color: #166534; }
  .zero div { flex: 1; line-height: 1.3; display: flex; flex-direction: column; }
  .zero strong { font-size: 13px; font-weight: 700; color: var(--sv-titulo); }
  .zero span { font-size: 12px; color: #166534; }
  :global(html[data-tema="escuro"]) .zero { background: #14532D; color: #86EFAC; }
  :global(html[data-tema="escuro"]) .zero span { color: #BBF7D0; }
  .lin { display: flex; align-items: center; gap: 10px; min-height: 31px; border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); }
  .lin span:first-child { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; }
  .lin.forte { font-weight: 700; color: var(--sv-titulo); border-top: 0; }
  .lin .v { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
</style>
