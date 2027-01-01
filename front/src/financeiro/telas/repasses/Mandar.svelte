<!-- A tesouraria da congregação manda o repasse para a Geral conferir (rodada 27, "r27-repasse", opção 1, o perfil "local"): o sistema continua de
     onde parou e soma o que foi lançado e ainda não foi; o Pix (a Geral confere no extrato) e a espécie (quanto vai levar; o resto fica com a
     congregação e só aparece no recibo, #354); se é o último do mês (o relatório vai junto). À direita, os repasses do mês (o recibo de cada aceito) e o
     que acontece quando a Geral aceitar. No celular, um embaixo do outro (#163; o desenho do celular trazia só o cartão de mandar).
     A Tesouraria Geral também manda pela congregação que trouxe o dinheiro sem ter mandado (fica registrado; a mesma tela, como no dízimo digital:
     para conferir). Depois de mandado, o cartão mostra o que foi e espera a Geral. O servidor confere tudo de novo. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import type { PainelRepasses } from "../../tipos";
  import { emReais, nomeDoMes, reais } from "../../lancamentos";
  import { linhaDoMesLocal, valorDigitado } from "../../repasses";
  import Conta from "./Conta.svelte";

  interface Props {
    celular: boolean;
    painel: PainelRepasses;
    /** a Geral manda pela congregação */
    pelaGeral: boolean;
    /** "quinta, 03/12/2026, 08h30" */
    quando: string;
    seletor: Snippet;
    gravando: boolean;
    erro: string;
    onmandar: (vaiLevar: string, ultimo: boolean | null) => void;
    onrecibo: (id: number) => void;
  }
  let { celular, painel, pelaGeral, quando, seletor, gravando, erro, onmandar, onrecibo }: Props = $props();

  const C = $derived(painel.congregacao?.nome ?? "");
  const mesIso = $derived(painel.mes ?? "");
  const mes = $derived(nomeDoMes(mesIso));
  const P = $derived(painel.proximo ?? null);
  const E = $derived(painel.esperando ?? null);
  const repasses = $derived((painel.repasses ?? []).filter((r) => r.id !== E?.id));
  const paraLigar = $derived(painel.paraLigar ?? 0);
  // o mês que já passou: o repasse dele é o último (o desenho vem com "Sim" marcado); no mês de agora, a pessoa escolhe
  const mesPassado = $derived(!!painel.hoje && mesIso < `${painel.hoje.slice(0, 7)}-01`);
  let vaiLevar = $state("");
  /** o que a pessoa escolheu (undefined: ainda não escolheu e vale o do mês) */
  let escolhido = $state<boolean | undefined>(undefined);
  const ultimo = $derived(escolhido ?? (mesPassado ? true : null));
  const levar = $derived(valorDigitado(vaiLevar));
  const fica = $derived(P ? Math.max(0, P.especie - (levar ?? 0)) : 0);

  function digitar(v: string): void { vaiLevar = v.replace(/[^\d.,]/g, "").slice(0, 14); }
  function escolher(v: boolean): void { escolhido = v; }
</script>

{#snippet contaDoPeriodo(r: { dizimos: number; ofertaCulto: number; ofertaVoluntaria: number; lancado: number; periodo: string })}
  <Conta fs={celular ? 12.5 : 13} alt={celular ? 23 : 25} linhas={[{ op: "", rotulo: "Dízimos", valor: r.dizimos }, { op: "+", rotulo: "Oferta de culto", valor: r.ofertaCulto },
    { op: "+", rotulo: "Oferta voluntária", valor: r.ofertaVoluntaria }, { op: "=", rotulo: `Lançado de ${r.periodo}`, valor: r.lancado }]} />
{/snippet}

{#snippet caixaPix(pix: number, nPix: number)}
  <div class="pix"><Icone nome="banco" tam={18} traco={2.2} /><div class="t"><strong>Em Pix: {emReais(pix)} ({nPix} Pix)</strong>
    <span>{celular ? "a Geral confere cada um no extrato" : "a Geral confere cada um no extrato da conta geral: não precisa mandar comprovante pelo telefone"}</span></div></div>
{/snippet}

{#snippet trava()}
  {#if paraLigar}
    <div class="aviso-alerta" role="status"><Icone nome="cadeado" tam={17} traco={2} /><p><strong>{paraLigar === 1 ? "Há 1 dízimo por Pix para ligar." : `Há ${paraLigar} dízimos por Pix para ligar.`}</strong>
      Ligue cada um à folha do recibo de papel (em Lançamentos, “Dízimos por Pix dos membros”) antes de mandar o repasse.</p></div>
  {/if}
{/snippet}

{#snippet cartaoMandar()}
  {#if E}
    <section class="cartao mandar" aria-label="O {E.numero}º repasse de {mes}">
      <div class="topo"><h2>O {E.numero}º repasse de {mes}: {E.periodo}</h2>{#if !celular}<span>esperando a Geral conferir</span>{/if}</div>
      {@render contaDoPeriodo(E)}
      {@render caixaPix(E.pix, E.nPix)}
      <div class="esp"><div class="l1"><Icone nome="dinheiro" tam={18} traco={2.2} /><strong>Em espécie: {emReais(E.especie)}</strong></div>
        <span>Vai à Geral: <strong>{emReais(E.vaiLevar)}</strong>{E.especie > E.vaiLevar ? ` · ficam ${emReais(E.especie - E.vaiLevar)} aqui` : ""}</span></div>
      <div class="aviso-info"><Icone nome="relogio" tam={17} traco={2} /><p><strong>Mandado{E.mandadoPor ? ` por ${E.mandadoPor}` : ""}{E.pelaGeral ? " (pela Tesouraria Geral)" : ""}.</strong>
        {E.ultimo ? `É o último de ${mes}: o relatório foi junto.` : ""} A Tesouraria Geral confere, conta a espécie e dá o recibo.</p></div>
    </section>
  {:else if P && !painel.podeMandar}
    <section class="cartao mandar" aria-label="O {P.numero}º repasse de {mes}">
      <div class="topo"><h2>O {P.numero}º repasse de {mes}: {P.periodo}</h2>{#if !celular}<span>ainda não foi mandado</span>{/if}</div>
      {@render contaDoPeriodo(P)}
      <p class="nota">Quem manda o repasse é a congregação (ou a Tesouraria Geral por ela); a área acompanha.</p>
    </section>
  {:else if P}
    <section class="cartao mandar" aria-label="O {P.numero}º repasse de {mes}">
      <div class="topo"><h2>O {P.numero}º repasse de {mes}: {P.periodo}</h2>{#if !celular}<span>o sistema continua de onde parou</span>{/if}</div>
      {@render contaDoPeriodo(P)}
      {@render caixaPix(P.pix, P.nPix)}
      <div class="esp">
        <div class="l1"><Icone nome="dinheiro" tam={18} traco={2.2} /><strong>Em espécie: {emReais(P.especie)}</strong></div>
        <label class="l2"><span class="txt">Quanto vai levar à Geral?</span>
          <span class="caixa" style:width="{celular ? 112 : 124}px"><span class="rs" aria-hidden="true">R$</span><input class="entrada" value={vaiLevar} inputmode="decimal" autocomplete="off"
            placeholder="0,00" aria-label="Quanto vai levar à Geral, em espécie" oninput={(e) => digitar((e.currentTarget as HTMLInputElement).value)} /></span></label>
        <span>{fica ? `Ficam ${emReais(fica)} com ${C}: o recibo diz quanto ficou, e o gasto desse dinheiro não se lança.` : "Nada fica aqui: toda a espécie vai à Geral."}</span>
      </div>
      <div class="ult" role="radiogroup" aria-label="É o último repasse de {mes}?">
        <span class="rot">É o último repasse de {mes}?</span>
        <div class="escolha">
          <button type="button" role="radio" aria-checked={ultimo === true} class:ativa={ultimo === true} onclick={() => escolher(true)}>{celular ? "Sim: o relatório vai junto" : `Sim: mandar o relatório de ${mes} junto`}</button>
          <button type="button" role="radio" aria-checked={ultimo === false} class:ativa={ultimo === false} onclick={() => escolher(false)}>Não</button>
        </div>
      </div>
      {@render trava()}
      <button type="button" class="ouro" disabled={gravando || paraLigar > 0} aria-busy={gravando} onclick={() => onmandar(vaiLevar, ultimo)}>
        <Icone nome={paraLigar ? "cadeado" : "envelope"} tam={18} traco={2.2} />Mandar para a Geral conferir</button>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      {#if pelaGeral}<p class="nota">A Tesouraria Geral manda por {C} quando ela trouxe o dinheiro sem ter mandado. Fica registrado que a Geral mandou.</p>{/if}
    </section>
  {:else}
    <section class="cartao mandar" aria-label="O relatório de {mes}">
      <div class="topo"><h2>{painel.fechado ? `O relatório de ${mes} fechou` : `O relatório de ${mes} foi mandado`}</h2></div>
      <p class="nota">{painel.fechado ? `Todos os repasses de ${mes} foram aceitos pela Tesouraria Geral.` : "Falta a Tesouraria Geral aceitar o último repasse."} O próximo repasse é do mês seguinte.</p>
    </section>
  {/if}
{/snippet}

<!-- os repasses do mês (o recibo de cada aceito, "Ver") e o que acontece quando a Geral aceitar: à direita no notebook e, no celular, embaixo
     do cartão (#163, a regra dele de 11/12/2026: toda função do notebook vai ao celular) -->
{#snippet listaDoMes()}
  <section class="cartao lista" aria-label="Os repasses de {mes}">
    <div class="topo"><h2>Os repasses de {mes}</h2></div>
    {#each repasses as r (r.id)}
      {@const x = linhaDoMesLocal(r)}
      <div class="lin"><Icone nome={x.aceito ? "recibo" : "relogio"} tam={18} traco={2} /><div class="t"><strong>{x.titulo}</strong><span>{x.sub}</span></div>
        <span class="v">{emReais(x.valor)}</span>{#if x.aceito}<button type="button" class="ver" onclick={() => onrecibo(r.id)}>Ver</button>{/if}</div>
    {/each}
    {#if E}
      {@const x = linhaDoMesLocal(E)}
      <div class="lin"><Icone nome="relogio" tam={18} traco={2} /><div class="t"><strong>{x.titulo}</strong><span>{x.sub}</span></div><span class="v">{emReais(x.valor)}</span></div>
    {:else if P}
      <div class="lin"><Icone nome="relogio" tam={18} traco={2} /><div class="t"><strong>{P.numero}º · {P.periodo}</strong><span>vai: Pix {reais(P.pix)} + espécie {reais(levar ?? 0)}</span></div>
        <span class="v">{emReais(P.pix + (levar ?? 0))}</span></div>
    {/if}
    {#if !repasses.length && !E && !P}<p class="nota">Nenhum repasse em {mes}.</p>{/if}
  </section>
{/snippet}

{#snippet quandoAceitar()}
  <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>
    {#if E}<strong>Quando a Geral aceitar,</strong> o recibo aparece aqui, numa via só, com o QR.
    {:else if P && ultimo}<strong>Quando a Geral aceitar,</strong> o recibo aparece aqui, numa via só, com o QR. Como é o último de {mes}, o relatório fecha: a parte da Geral do mês é {emReais(P.seUltimo.parteGeral)}; {#if P.seUltimo.despesas}{emReais(P.seUltimo.despesas)} de despesas congregacionais saem antes de dividir;{" "}{/if}do saldo de {C} na Geral sai {P.seUltimo.despesas ? "também" : "só"} a parte da Geral deste repasse. O resto já é de {C}.
    {:else}<strong>Quando a Geral aceitar,</strong> o recibo aparece aqui, numa via só, com o QR. O relatório de {mes} fecha no último repasse do mês; do saldo de {C} na Geral sai só a parte da Geral deste repasse (60% do que ele traz).{/if}
  </p></div>
{/snippet}

{#if celular}
  <div class="pilha">
    {#if pelaGeral}{@render seletor()}{/if}
    {@render cartaoMandar()}
    {@render listaDoMes()}
    {@render quandoAceitar()}
  </div>
{:else}
  <div class="pilha">
    <header class="cab-pag">
      <div class="textos">{#if pelaGeral}<h1>Os repasses de {C}</h1><p>{E ? "esperando a Geral conferir" : "nada esperando a Geral"} · {quando}</p>{:else if !painel.podeMandar}<h1>Os repasses de {C}</h1><p>{mes} · a área acompanha · {quando}</p>{:else}<h1>Mandar o repasse para a Geral</h1><p>{C} · {quando}</p>{/if}</div>
      <div class="acoes">{@render seletor()}</div>
    </header>
    <div class="dois">
      {@render cartaoMandar()}
      <div class="col">
        {@render listaDoMes()}
        {@render quandoAceitar()}
      </div>
    </div>
  </div>
{/if}

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .pilha { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  .dois { display: grid; grid-template-columns: 1.25fr 1fr; gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; display: flex; flex-direction: column; min-width: 0; }
  .mandar { padding: 12px 16px; gap: 9px; }
  :global(.celular) .mandar { padding: 10px 12px; gap: 8px; }
  .lista { padding: 14px 16px; gap: 0; }
  .topo { display: flex; align-items: baseline; gap: 8px; }
  .topo h2 { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .topo span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .lista .topo { margin-bottom: 6px; }
  .pix { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; background: #DDF3EF; }
  .pix > :global(svg) { color: var(--fin-forte); }
  :global(html[data-tema="escuro"]) .pix { background: #0F3D3A; }
  .t { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; }
  .pix .t strong { font-size: 13px; color: var(--sv-titulo); }
  .pix .t span { font-size: 12px; color: var(--sv-texto); }
  .esp { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 10px; background: #FFF4D1; font-size: 12px; color: var(--sv-texto); line-height: 1.35; }
  :global(html[data-tema="escuro"]) .esp { background: #3A2E0B; }
  .esp .l1 { display: flex; align-items: center; gap: 10px; }
  .esp .l1 :global(svg) { color: #8A5A00; }
  :global(html[data-tema="escuro"]) .esp .l1 :global(svg) { color: #FCD34D; }
  .esp .l1 strong { font-size: 13px; color: var(--sv-titulo); }
  .esp strong { color: var(--sv-titulo); }
  .l2 { display: flex; align-items: center; gap: 10px; font-size: 12.5px; }
  .l2 .txt { flex: 1; min-width: 0; }
  /* a caixa da espécie (o r27Entrada): o "R$" fica dentro, junto do número */
  .caixa { height: 32px; border: 1.5px solid #0A2342; border-radius: 8px; background: var(--sv-campo); padding: 0 10px; box-sizing: border-box; flex: none;
    display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; font-size: 14px; font-weight: 700; color: var(--sv-titulo); cursor: text; }
  .caixa:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  :global(html[data-tema="escuro"]) .caixa { border-color: #FFC933; }
  .rs { flex: none; }
  .entrada { field-sizing: content; flex: 0 1 auto; min-width: 3ch; height: 100%; border: 0; background: transparent; padding: 0; text-align: right; font: inherit;
    color: inherit; font-variant-numeric: tabular-nums; outline: none; }
  .entrada::placeholder { color: var(--sv-suave); font-weight: 500; }
  .ult { display: flex; flex-direction: column; gap: 6px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .escolha { display: flex; gap: 6px; flex-wrap: wrap; }
  .escolha button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-borda); background: transparent; display: flex; align-items: center; font-size: 13px;
    font-weight: 600; color: var(--sv-texto); white-space: nowrap; }
  :global(.celular) .escolha button { height: 34px; }
  .escolha button.ativa { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .escolha button.ativa { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .ouro { height: 42px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; white-space: nowrap; }
  :global(.celular) .ouro { height: 44px; }
  .ouro:disabled { opacity: .6; cursor: default; }
  .erro { font-size: 12.5px; font-weight: 600; color: var(--sv-atr); background: var(--sv-atr-fundo); padding: 8px 10px; border-radius: 10px; line-height: 1.4; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .lin { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--sv-linha); }
  .lista .topo + .lin { border-top: 0; }
  .lin > :global(svg) { color: var(--sv-suave); }
  .lin .t strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .lin .t span { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .v { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 700; font-size: 13.5px; color: var(--sv-titulo); }
  .ver { border: 0; background: transparent; padding: 0; font-size: 12.5px; font-weight: 700; color: var(--sv-link); }
  /* no celular (#163): a lista do mês com o "Ver" de 44 px e a linha de baixo que quebra */
  :global(.celular) .lista { padding: 10px 12px; }
  :global(.celular) .ver { min-height: 44px; min-width: 44px; }
  :global(.celular) .lin .t span { white-space: normal; }
  .aviso-alerta, .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .aviso-alerta { background: #FFF8E1; border: 1px solid #F2D27A; }
  .aviso-alerta :global(svg) { color: #7A5800; flex: none; margin-top: 1px; }
  :global(html[data-tema="escuro"]) .aviso-alerta { background: #2A2410; border-color: #5C4A12; }
  .aviso-info { background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-alerta strong, .aviso-info strong { color: var(--sv-titulo); }
</style>
