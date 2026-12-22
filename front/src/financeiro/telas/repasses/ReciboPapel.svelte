<!-- O recibo do repasse, numa via só (o r27PapelRec do desenho): quem entregou e o período, o recebido, o que foi lançado, o Pix, a espécie, o
     que ficou com a congregação, as folhas do período, o relatório (no último do mês), os repasses do mês, as assinaturas e o QR para conferir.
     É papel: branco e com as letras escuras também no tema escuro. `largura` encolhe a folha inteira (420 × 594) para a miniatura do 4º passo.
     Antes de aceitar (a miniatura), o número é o previsto e o QR ainda não existe: sai ao aceitar. -->
<script lang="ts">
  import { emReais } from "../../lancamentos";
  import type { DadosDoRecibo } from "../../tipos";

  interface Props { d: DadosDoRecibo; largura?: number }
  let { d, largura = 420 }: Props = $props();

  const recebido = $derived(d.pix + d.entregue);
  const fica = $derived(d.especie - d.entregue);
  const lancado = $derived(d.dizimos + d.ofertaCulto + d.ofertaVoluntaria);
  const escala = $derived(largura / 420);
</script>

{#snippet l(rot: string, v: string, forte = false, ouro = false)}
  <div class="l" class:forte class:ouro><span>{rot}</span><span class="n">{v}</span></div>
{/snippet}

<div class="moldura" class:mini={largura < 420} style:width="{largura}px" style:height="{Math.round(594 * escala)}px">
  <div class="papel" style:transform={largura < 420 ? `scale(${escala})` : null} role="document" aria-label="Recibo do repasse nº {d.numero}">
    <div class="cab">
      <span class="logo"><img src="/icones/icone-192.png" alt="" /></span>
      <div class="cab-txt"><strong>IEADESPA · Tesouraria Geral</strong><span>Sede administrativa · recibo do repasse</span></div>
      <div class="num"><span>Recibo do repasse</span><strong>nº {d.numero}</strong></div>
    </div>
    <div class="valor">
      <p>Recebemos da <strong>Congregação {d.congregacao}</strong>{d.area ? ` (${d.area})` : ""}{#if d.quem}, pelas mãos de <strong>{d.quem}</strong>{/if}, os dízimos e as ofertas de <strong>{d.periodo}</strong>.</p>
      <div class="rec"><span>recebido</span><strong>{emReais(recebido)}</strong></div>
    </div>
    <div>
      {@render l(`Lançado: dízimos ${emReais(d.dizimos)} · oferta de culto ${emReais(d.ofertaCulto)} · voluntária ${emReais(d.ofertaVoluntaria)}`, emReais(lancado))}
      {@render l(`em Pix, achado no extrato da conta geral (${d.nPix} Pix)`, emReais(d.pix))}
      {@render l("em espécie, entregue nesta data", emReais(d.entregue))}
      {@render l("Total recebido", emReais(recebido), true)}
      {#if fica > 0}{@render l("Ficou com a congregação, em espécie", emReais(fica), true, true)}{/if}
    </div>
    <p class="folhas"><strong>Recibos do período:</strong> {d.folhas}.</p>
    {#if d.ultimo && d.fechamento}
      <div class="rel">
        <strong>O último de {d.mesNome}: o relatório fecha</strong>
        {@render l(`Arrecadado em ${d.mesNome} (${d.nRepasses} ${d.nRepasses === 1 ? "repasse" : "repasses"})`, emReais(d.fechamento.arrecadado))}
        {@render l("(−) Despesas congregacionais", emReais(d.fechamento.despesas))}
        {@render l("(=) Líquido", emReais(d.fechamento.liquido))}
        {@render l("A parte da Geral do mês (60%)", emReais(d.fechamento.parteGeral), true)}
        {#if d.fechamento.provisorio}<span class="prov"><strong>Fechamento provisório:</strong> as despesas congregacionais ainda não entram no sistema; ele é refeito quando entrarem.</span>{/if}
      </div>
    {:else}
      <p class="rel nota">O relatório de {d.mesNome} ainda não fecha: fecha no último repasse do mês. {#if d.fixas}Antes de dividir, saíram deste repasse {emReais(d.fixas)} de despesas congregacionais.{" "}{/if}A parte da Geral deste repasse (60% do que {d.fixas ? "sobrou" : "ele trouxe"}) saiu do saldo de {d.congregacao} na conferência.</p>
    {/if}
    <div class="mes">
      <strong>{d.mesTitulo} de {d.congregacao}</strong>
      {#each d.doMes as x, i (i)}<div class="lm"><span class="p">{x.periodo}</span><strong>{x.valor === null ? "—" : emReais(x.valor)}</strong><span class="s">{x.nota}</span></div>{/each}
    </div>
    <div class="assin">
      <div class="a"><span class="traco"></span><strong>{d.aceitoPor ?? ""}</strong><span>Tesouraria Geral</span></div>
      <div class="a"><span class="traco"></span><strong>{d.quem ?? ""}</strong><span>quem entregou · {d.congregacao}</span></div>
    </div>
    <span class="vao"></span>
    <div class="qr">
      {#if d.qr}
        <svg viewBox="0 0 {d.qr.lado} {d.qr.lado}" width="54" height="54" shape-rendering="crispEdges" role="img" aria-label="QR para conferir o recibo">
          <rect width={d.qr.lado} height={d.qr.lado} fill="#FFFFFF" /><path d={d.qr.caminho} fill="#0A2342" />
        </svg>
      {:else}<span class="qr-vazio">o QR sai ao aceitar</span>{/if}
      <p><strong>Este papel é verdadeiro?</strong><br />Aponte a câmera do celular para o código, ou abra {d.endereco} e digite <strong class="cod">{d.codigo ?? "····-····"}</strong>.</p>
    </div>
    <p class="rodape">Emitido pelo sistema {d.emitido}{d.aceitoPor ? `, por ${d.aceitoPor}` : ""} · uma via só</p>
  </div>
</div>

<style>
  .moldura { position: relative; flex: none; }
  .moldura.mini { overflow: hidden; border-radius: 4px; box-shadow: 0 1px 2px rgba(10, 35, 66, .08), 0 10px 28px rgba(10, 35, 66, .18); }
  .papel {
    width: 420px; height: 594px; background: #FFFFFF; color: #0A2342; border: 1px solid #D5DBE5; display: flex; flex-direction: column; gap: 5px; padding: 14px 22px 10px;
    box-sizing: border-box; overflow: hidden; font-size: 9.2px; line-height: 1.3; transform-origin: top left;
  }
  .mini .papel { position: absolute; left: 0; top: 0; }
  .cab { display: flex; align-items: center; gap: 9px; border-bottom: 2px solid #0A2342; padding-bottom: 7px; }
  .logo { width: 26px; height: 26px; border-radius: 50%; background: #FFFFFF; border: 2px solid #FFB800; display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; }
  .logo img { width: 20px; height: 20px; object-fit: contain; }
  .cab-txt { flex: 1; min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .cab-txt strong { font-size: 11.5px; font-weight: 800; }
  .cab-txt span { font-size: 9px; color: #5B6678; }
  .num { text-align: right; line-height: 1.2; display: flex; flex-direction: column; }
  .num span { font-size: 8.5px; color: #5B6678; }
  .num strong { font-size: 12.5px; font-weight: 800; color: #B91C1C; font-variant-numeric: tabular-nums; }
  .valor { display: flex; align-items: center; gap: 12px; }
  .valor p { flex: 1; min-width: 0; font-size: 9.4px; line-height: 1.4; }
  .rec { text-align: right; flex: none; display: flex; flex-direction: column; }
  .rec span { font-size: 8.2px; color: #5B6678; }
  .rec strong { font-size: 21px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .l { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; border-top: 1px solid #E6EAF0; }
  .l.forte { font-weight: 800; }
  .l.ouro { color: #8A5A00; }
  .n { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .folhas { font-size: 8.6px; color: #3B4A63; line-height: 1.35; }
  .folhas strong { color: #0A2342; }
  .rel { background: #F3F6FA; border-radius: 5px; padding: 4px 8px; display: flex; flex-direction: column; }
  .rel > strong { font-size: 9.4px; padding-bottom: 1px; }
  .rel.nota { padding: 5px 8px; font-size: 8.8px; line-height: 1.35; }
  .rel .prov { font-size: 8.4px; line-height: 1.35; padding-top: 2px; color: #5B6472; }
  .mes { display: flex; flex-direction: column; gap: 2px; }
  .mes > strong { font-size: 9.4px; }
  .lm { display: flex; gap: 8px; font-size: 8.6px; line-height: 1.3; }
  .lm .p { width: 56px; }
  .lm strong { width: 64px; font-variant-numeric: tabular-nums; }
  .lm .s { color: #5B6678; }
  .assin { display: flex; gap: 18px; }
  .a { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; }
  .traco { align-self: stretch; height: 24px; border-bottom: 1px solid #0A2342; }
  .a strong { font-size: 9.5px; }
  .a span:last-child { font-size: 8.5px; color: #5B6678; }
  .vao { flex: 1; }
  .qr { display: flex; align-items: center; gap: 10px; border: 1.5px solid #0A2342; border-radius: 7px; padding: 5px 8px; }
  .qr svg { flex: none; }
  .qr-vazio { width: 54px; height: 54px; flex: none; border: 1px dashed #8A96A8; border-radius: 4px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 7px; color: #5B6678; padding: 3px; box-sizing: border-box; }
  .qr p { font-size: 8.8px; line-height: 1.38; }
  .qr p > strong:first-child { font-size: 10px; }
  .cod { letter-spacing: .04em; }
  .rodape { font-size: 7.6px; color: #5B6678; text-align: center; }
</style>
