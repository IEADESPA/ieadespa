<!-- A carta de mudança na tela, como o papel da r31 (a mesma do PDF, shared/cartaMudancaPdf.js): os textos vêm prontos do servidor (api/MinhasCartas), tirados
     só do conteúdo guardado na saída. O QR é desenhado dos traços que o servidor manda (nada de HTML vindo de fora). -->
<script lang="ts">
  import type { Carta } from "./saida";

  interface Props { carta: Carta }
  let { carta }: Props = $props();
  const t = $derived(carta.textos);
</script>

<article class="papel" aria-label="A carta de mudança de {carta.nome}">
  <header class="cab">
    <img class="logo" src="icones/icone-192.png" alt="" />
    <div class="igreja">
      <strong>{t.cabecalho.igreja}</strong>
      {#if t.cabecalho.congregacao}<span>{t.cabecalho.congregacao}</span>{/if}
    </div>
    <div class="protocolo"><span>Protocolo</span><strong>{t.cabecalho.protocolo}</strong></div>
  </header>
  <h2 class="titulo">{t.titulo}</h2>
  <p>{t.local}</p>
  <p>{t.saudacao}</p>
  <p>{#each t.apresentacao as p, i (i)}{#if typeof p === "string"}{p}{:else}<strong>{p.forte}</strong>{/if}{/each}</p>
  <p><strong>{t.situacao.membro ? "(X)" : "( )"}</strong> Membro &nbsp; <strong>{t.situacao.congregado ? "(X)" : "( )"}</strong> Congregado{#if t.situacao.texto}&nbsp;·&nbsp;Situação: <strong>{t.situacao.texto}.</strong>{/if}</p>
  {#if t.situacao.frase}<p>{t.situacao.frase}</p>{/if}
  <p>{t.recomendacao}</p>
  <section class="historico">
    <h3>O HISTÓRICO NA IEADESPA</h3>
    <dl>
      {#each t.historico as [rotulo, valor] (rotulo)}
        <div class="linha"><dt>{rotulo}</dt><dd>{valor}</dd></div>
      {/each}
    </dl>
  </section>
  {#if t.acompanham}<p>{t.acompanham}</p>{/if}
  <footer class="pe">
    <p class="emitida">{t.emitida}</p>
    <p class="vale">{t.valeSemAssinatura}</p>
    <p class="assinaturas">
      {#each t.assinaturas as a, i (i)}<span>{#if a.nome}<strong>{a.nome}</strong>{" · "}{/if}{a.rotulo}</span>{/each}
    </p>
    <div class="qr">
      <svg viewBox="0 0 {carta.qr.lado} {carta.qr.lado}" shape-rendering="crispEdges" role="img" aria-label="QR para conferir a carta">
        <rect width={carta.qr.lado} height={carta.qr.lado} fill="#FFFFFF" /><path d={carta.qr.caminho} fill="#000000" />
      </svg>
      <p>{#each t.qr.pedacos as p, i (i)}{#if typeof p === "string"}{p}{:else}<strong>{p.forte}</strong>{/if}{/each}</p>
    </div>
  </footer>
</article>

<style>
  /* o papel é branco nos dois temas (é o que sai impresso) */
  .papel { background: #FFFFFF; color: #1F2937; border: 1px solid var(--sv-borda); border-radius: 6px; padding: 22px 20px 18px; font-size: 11px; line-height: 1.45;
    display: flex; flex-direction: column; gap: 6px; min-height: 560px; box-sizing: border-box; }
  .cab { display: flex; align-items: center; gap: 8px; padding-bottom: 6px; border-bottom: 2px solid #0F1B33; }
  .logo { width: 22px; height: 22px; border-radius: 50%; flex: none; }
  .igreja { display: flex; flex-direction: column; flex: 1; min-width: 0; line-height: 1.25; }
  .igreja strong { font-size: 11.5px; color: #0F1B33; }
  .igreja span { font-size: 9.5px; color: #5A6270; }
  .protocolo { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.2; }
  .protocolo span { font-size: 8.5px; color: #5A6270; }
  .protocolo strong { font-size: 10.5px; color: #1F2937; }
  .titulo { margin: 6px 0 2px; text-align: center; font-size: 14px; font-weight: 800; color: #0F1B33; letter-spacing: .02em; }
  p { margin: 0; }
  .historico { border: 1px solid #D5DAE1; border-radius: 6px; padding: 8px 10px; }
  h3 { margin: 0 0 4px; font-size: 9px; font-weight: 800; color: #0F1B33; letter-spacing: .03em; }
  dl { margin: 0; }
  .linha { display: grid; grid-template-columns: 34% 1fr; gap: 8px; padding: 4px 0; border-top: 1px solid #E6E9EE; }
  .linha:first-child { border-top: none; }
  dt { color: #5A6270; }
  dd { margin: 0; white-space: pre-line; }
  .pe { margin-top: auto; padding-top: 8px; border-top: 1px solid #D5DAE1; display: flex; flex-direction: column; gap: 3px; font-size: 9.5px; }
  .emitida { color: #5A6270; }
  .vale { font-weight: 700; }
  .assinaturas { display: flex; gap: 18px; flex-wrap: wrap; color: #5A6270; }
  .assinaturas strong { color: #1F2937; }
  .qr { display: flex; align-items: center; gap: 12px; margin-top: 6px; padding: 8px 10px; border: 1px solid #D5DAE1; border-radius: 6px; color: #5A6270; }
  .qr svg { width: 48px; height: 48px; flex: none; }
  .qr strong { color: #1F2937; }
</style>
