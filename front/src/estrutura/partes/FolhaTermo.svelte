<!-- Uma folha A4 do termo na tela (r34Papel1 / r34Papel2, com a linha da assinatura de r35Papel2): o mesmo que o PDF de api/shared/pdfTermoPosse.js.
     Folha 1: o título, a parte 1 (com a qualificação) e a LGPD. Folha 2: o acesso, a frase, as quatro assinaturas, a linha da assinatura eletrônica e o
     QR. O QR vem do servidor em SVG (o mesmo do PDF) e entra como imagem. -->
<script lang="ts">
  import type { TermoAberto } from "../tipos";

  interface Props { termo: TermoAberto; folha: 1 | 2; largura?: number }
  let { termo, folha, largura = 432 }: Props = $props();
  const SECOES = ["PARTE 1 DE 3 · O SERVIÇO DO CARGO", "PARTE 2 DE 3 · PROTEÇÃO DE DADOS PESSOAIS (LGPD)", "PARTE 3 DE 3 · ACESSO AO SISTEMA"];
  const qr = $derived(termo.qrSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(termo.qrSvg)}` : "");
</script>

<div class="folha" style:width="{largura}px" style:height="{Math.round(largura * 1.414)}px" style:--escala={largura / 432} aria-label="Folha {folha} de 2 do termo">
  <header>
    <div class="ident"><strong>IEADESPA · Termo de posse e serviço voluntário</strong><span>{termo.cabecalho ?? ""}</span></div>
    <div class="prot"><span>Protocolo · folha {folha} de 2</span><strong>{termo.protocolo}</strong></div>
  </header>
  {#if folha === 1}
    <div class="titulo">{termo.titulo ?? ""}</div>
    <div class="secao">{SECOES[0]}</div>
    {#each termo.parte1 ?? [] as [tit, x], k (k)}<p>{#if tit}<strong>{tit}</strong>{" "}{/if}{x}</p>{/each}
    <div class="secao">{SECOES[1]}</div>
    <p>{termo.parte2 ?? ""}</p>
    <div class="vao"></div>
    <div class="continua">Continua na folha 2: o acesso ao sistema, as quatro assinaturas e o QR.</div>
  {:else}
    <div class="secao">{SECOES[2]}</div>
    <p>{termo.parte3 ?? ""}</p>
    <p class="frase">{termo.frase ?? ""}</p>
    <div class="quatro">
      <div class="q-tit">AS QUATRO ASSINATURAS</div>
      {#each termo.assinaturas as a (a.papel)}
        <div class="q-lin"><span class="q-papel">{a.papel}</span>
          <span>{#if a.feita}<strong>{a.nome}</strong> · {a.quando}{#if a.como}<br /><small>{a.como}</small>{/if}{:else}<span class="q-falta">ainda não assinou</span>{/if}</span></div>
      {/each}
    </div>
    <div class="quem-baixa">Baixam este PDF, que tem o CPF e o endereço: a própria pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral.</div>
    <div class="vao"></div>
    <div class="base">
      <div class="col">
        <div class="eletronica"><strong>Assinado eletronicamente pelo sistema da IEADESPA</strong> (MP nº 2.200-2/2001, art. 10, § 2º, e Lei nº 14.063/2020), com a senha de cada um.
          Código de conferência: <strong class="cod">{termo.codigo}</strong>. Resumo do texto assinado: <strong class="res">{termo.resumoCurto ?? ""}</strong>.</div>
        <div class="emitido">Emitido pelo sistema da IEADESPA em {termo.emitidoEm ?? ""}. <strong>Vale sem assinatura de caneta: confira pelo QR.</strong></div>
      </div>
      <div class="qr">{#if qr}<img src={qr} alt="QR para conferir este termo" />{/if}<span>Confira se este termo é verdadeiro: aponte a câmera do celular para o código.</span></div>
    </div>
  {/if}
</div>

<style>
  /* as medidas da folha de 432 px do desenho; outra largura escala tudo junto */
  .folha { flex: none; background: #FFFFFF; color: #0A2342; border: 1px solid #D5DBE5; display: flex; flex-direction: column; gap: calc(6px * var(--escala));
    padding: calc(18px * var(--escala)) calc(22px * var(--escala)); box-sizing: border-box; font-size: calc(8.6px * var(--escala)); line-height: 1.45; overflow: hidden; }
  header { display: flex; gap: 8px; align-items: flex-start; border-bottom: calc(1.5px * var(--escala)) solid #FFB800; padding-bottom: calc(5px * var(--escala)); }
  .ident { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .ident strong { font-size: calc(10px * var(--escala)); }
  .ident span { font-size: calc(7.8px * var(--escala)); color: #5B6678; }
  .prot { text-align: right; line-height: 1.3; flex: none; display: flex; flex-direction: column; }
  .prot span { font-size: calc(7.5px * var(--escala)); color: #5B6678; }
  .prot strong { font-size: calc(9px * var(--escala)); }
  .titulo { text-align: center; font-size: calc(10.5px * var(--escala)); font-weight: 800; letter-spacing: .03em; padding-top: calc(3px * var(--escala)); }
  .secao { font-size: calc(8.4px * var(--escala)); font-weight: 800; letter-spacing: .04em; border-bottom: 1px solid #D5DBE5; padding: calc(3px * var(--escala)) 0 calc(2px * var(--escala)); }
  p { margin: 0; text-align: justify; color: #1F2A3D; }
  .frase { font-weight: 700; }
  .quatro { border: 1px solid #D5DBE5; border-radius: 6px; padding: calc(5px * var(--escala)) calc(9px * var(--escala)); margin-top: calc(3px * var(--escala)); }
  .q-tit { font-weight: 800; letter-spacing: .05em; padding-bottom: calc(2px * var(--escala)); }
  .q-lin { display: grid; grid-template-columns: calc(84px * var(--escala)) minmax(0, 1fr); gap: 8px; padding: calc(3px * var(--escala)) 0; border-top: 1px solid #E6EAF0; }
  .q-papel, .q-falta, small { color: #5B6678; }
  small { font-size: calc(7.6px * var(--escala)); }
  .quem-baixa { font-size: calc(8px * var(--escala)); color: #3B4A63; }
  .vao { flex: 1; }
  .continua { font-size: calc(8px * var(--escala)); color: #5B6678; border-top: 1px solid #D5DBE5; padding-top: calc(5px * var(--escala)); }
  .base { display: flex; gap: calc(10px * var(--escala)); align-items: flex-end; }
  .col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: calc(4px * var(--escala)); }
  .eletronica { border: 1.5px solid #0A2342; border-radius: 6px; padding: calc(6px * var(--escala)) calc(9px * var(--escala)); font-size: calc(8px * var(--escala)); line-height: 1.45; background: #F7F9FC; }
  .cod { letter-spacing: .04em; }
  .res { font-family: Consolas, monospace; }
  .emitido { font-size: calc(7.8px * var(--escala)); color: #3B4A63; }
  .emitido strong { color: #0A2342; }
  .qr { width: calc(64px * var(--escala)); flex: none; display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; }
  .qr img { width: calc(56px * var(--escala)); height: calc(56px * var(--escala)); display: block; }
  .qr span { font-size: calc(6.4px * var(--escala)); color: #5B6678; line-height: 1.3; }
</style>
