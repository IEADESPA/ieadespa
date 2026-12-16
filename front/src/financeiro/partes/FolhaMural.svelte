<!-- Uma folha do mural, como sai da impressora (o r25MuralPag do desenho, sem o quadro do fim: rodada 26, "r26-folha-mural"): o alto com a
     congregação, o mês, os blocos e as folhas e o "folha 1 de 3"; a lista (bloco, folha e o nome do dizimista, sem valor; a folha de outro mês só
     com a tarja); embaixo, o QR e o código desta folha. Na última, as contas do mês, as 3 assinaturas e o QR maior.
     É papel: branco e com as letras escuras também no tema escuro. `largura` encolhe a folha inteira (420 × 594) para a miniatura da tela; na
     impressão (../impressaoMural.ts) ela sai inteira, aumentada para o A4. -->
<script lang="ts">
  import { emReais } from "../lancamentos";
  import { fechoDaFolha, seloDaFolha, type PedacoDoPapel } from "../mural";
  import type { FolhaDoMural, MuralDoMes } from "../tipos";

  interface Props { mural: MuralDoMes; folha: FolhaDoMural; endereco: string; largura?: number }
  let { mural, folha, endereco, largura = 420 }: Props = $props();

  const escala = $derived(largura / 420);
  const ultima = $derived(folha.n === mural.total);
  /** com mais de 40 linhas, as linhas ficam mais juntas (o desenho: 8,6 px; senão 9,6 px) */
  const altura = $derived(folha.quantas > 40 ? 8.6 : 9.6);
  const pe = $derived<readonly PedacoDoPapel[]>((ultima ? fechoDaFolha : seloDaFolha)({ folha, total: mural.total, endereco }));
</script>

{#snippet qr(tam: number)}
  {#if folha.qr}
    <svg viewBox="0 0 {folha.qr.lado} {folha.qr.lado}" width={tam} height={tam} shape-rendering="crispEdges" role="img" aria-label="QR para conferir a folha {folha.n}">
      <rect width={folha.qr.lado} height={folha.qr.lado} fill="#FFFFFF" /><path d={folha.qr.caminho} fill="#0A2342" />
    </svg>
  {/if}
{/snippet}
{#snippet pedacos()}{#each pe as p, i (i)}{#if p.forte}<strong class:t={p.titulo} class:cod={p.codigo}>{p.texto}</strong>{:else}{p.texto}{/if}{/each}{/snippet}

<div class="moldura" class:mini={largura < 420} style:width="{largura}px" style:height="{Math.round(594 * escala)}px">
  <div class="papel" style:transform={largura < 420 ? `scale(${escala})` : null} role="document" aria-label="Folha do mural {folha.n} de {mural.total}">
    <div class="cab">
      <span class="logo"><img src="/icones/icone-192.png" alt="" /></span>
      <div class="cab-txt"><strong>{mural.cabecalho.titulo}</strong><span>{mural.cabecalho.sub}</span></div>
      <span class="de">folha {folha.n} de {mural.total}</span>
    </div>
    {#if folha.linhas.length}
      <div class="lista" style:line-height="{altura}px">
        <span class="h">Bloco</span><span class="h">Folha</span><span class="h">Nome do dizimista (sem valor)</span>
        {#each folha.linhas as l, i (l.folha)}
          {@const z = l.marca === "anterior" ? "ant" : l.marca === "posterior" ? "pos" : i % 2 ? "zebra" : ""}
          <span class={z}>{l.bloco}</span><span class="num {z}">{l.folha}</span>
          <span class="nome {z}" class:tarja={l.marca === "anterior" || l.marca === "posterior"} class:apagado={l.marca === "semNome" || l.marca === "folha"}>{l.texto}</span>
        {/each}
      </div>
    {/if}
    <span class="vao"></span>
    {#if ultima}
      <div class="contas">
        <strong class="tit">{mural.contas.titulo}</strong>
        {#if mural.contas.refeito}<span class="refeito">{mural.contas.refeito}</span>{/if}
        {#each mural.contas.linhas as c (c.rotulo)}<div class="l" class:forte={c.forte}><span>{c.rotulo}</span><span class="n">{emReais(c.valor)}</span></div>{/each}
      </div>
      <div class="assin">
        {#each mural.assinaturas as a (a.papel)}<div class="a"><span class="traco"></span><strong>{a.nome}</strong><span>{a.papel}</span></div>{/each}
      </div>
      <div class="qr grande">{@render qr(42)}<p>{@render pedacos()}</p></div>
    {:else}
      <div class="qr">{@render qr(30)}<p>{@render pedacos()}</p></div>
    {/if}
  </div>
</div>

<style>
  .moldura { position: relative; flex: none; }
  .moldura.mini { overflow: hidden; border-radius: 4px; box-shadow: 0 1px 2px rgba(10, 35, 66, .08), 0 10px 28px rgba(10, 35, 66, .18); }
  .papel {
    width: 420px; height: 594px; background: #FFFFFF; color: #0A2342; border: 1px solid #D5DBE5; display: flex; flex-direction: column; gap: 9px; padding: 14px 18px;
    box-sizing: border-box; overflow: hidden; font-size: 10px; line-height: 1.35; transform-origin: top left;
  }
  .mini .papel { position: absolute; left: 0; top: 0; }
  .cab { display: flex; align-items: center; gap: 9px; border-bottom: 2px solid #0A2342; padding-bottom: 7px; }
  .logo { width: 26px; height: 26px; border-radius: 50%; background: #FFFFFF; border: 2px solid #FFB800; display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; }
  .logo img { width: 20px; height: 20px; object-fit: contain; }
  .cab-txt { flex: 1; min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .cab-txt strong { font-size: 11.5px; font-weight: 800; }
  .cab-txt span { font-size: 9px; color: #5B6678; }
  .de { font-size: 9px; font-weight: 800; white-space: nowrap; padding: 2px 6px; border: 1px solid #0A2342; border-radius: 4px; flex: none; }
  /* a lista: bloco, folha e o nome, sem valor; a zebra, as tarjas (roxa: o mês anterior; azul: o posterior) e a folha sem nome em cinza */
  .lista { display: grid; grid-template-columns: 36px 46px 1fr; font-size: 8.1px; }
  .h { font-weight: 800; border-bottom: 1px solid #0A2342; padding-bottom: 1px; }
  .num { font-variant-numeric: tabular-nums; }
  .nome { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .zebra { background: #F3F6FA; }
  .ant { background: #F1EAFE; }
  .pos { background: #E6EEFD; }
  .tarja { font-weight: 800; font-style: italic; }
  .nome.ant { color: #6D28D9; }
  .nome.pos { color: #1D4ED8; }
  .apagado { color: #5B6678; font-style: italic; }
  .vao { flex: 1; min-height: 2px; }
  /* as contas do mês (o quadro do r25: até os 40% do centro de custo da congregação) */
  .contas { border: 1.5px solid #0A2342; border-radius: 6px; padding: 6px 9px; display: flex; flex-direction: column; font-size: 9.2px; }
  .contas .tit { font-size: 10.5px; padding-bottom: 3px; }
  .contas .refeito { font-weight: 700; font-style: italic; color: #6D28D9; padding-bottom: 3px; }
  .l { display: flex; justify-content: space-between; gap: 8px; padding: 2.5px 0; border-top: 1px solid #E6EAF0; }
  .l.forte { font-weight: 800; font-size: 10px; }
  .n { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .assin { display: flex; gap: 12px; }
  .a { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; }
  .traco { align-self: stretch; height: 24px; border-bottom: 1px solid #0A2342; }
  .a strong { font-size: 9.5px; min-height: 12px; }
  .a span:last-child { font-size: 8.5px; color: #5B6678; }
  /* o QR e o código: pequeno nas folhas do meio, maior na última */
  .qr { display: flex; align-items: center; gap: 8px; border: 1px solid #D5DBE5; border-radius: 6px; padding: 4px 7px; }
  .qr svg { flex: none; }
  .qr p { flex: 1; min-width: 0; font-size: 7.8px; color: #3B4A63; line-height: 1.35; }
  .qr p strong { color: #0A2342; }
  .qr .t { font-size: 8.8px; }
  .qr .cod { font-size: 8.8px; letter-spacing: .04em; }
  .qr.grande { gap: 10px; padding: 6px 8px; }
  .qr.grande p { font-size: 8.8px; }
  .qr.grande .cod { font-size: 10px; }
</style>
