<!-- O alto das telas do lote da gráfica (#155; o r18Tit da r27 e da r28): o título, "Blocos de recibo · só a Tesouraria Geral · terça, 15/12/2026,
     09h40" e, à direita, "Voltar aos blocos". No celular o título vai para a barra do alto, com o voltar, e o caminho ganha o passo do lote. -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";
  import { barra, ir } from "../../estado.svelte";
  import { diaComSemana } from "../../lancamentos";
  import { horaAgora } from "../../saldos";
  import { hojeBrasilia } from "../../blocos";

  interface Props { titulo: string; tituloCelular: string; celular: boolean }
  let { titulo, tituloCelular, celular }: Props = $props();

  const voltar = (): void => ir({ tela: "blocos", aba: "blocos" });
  $effect(() => { barra.tituloCelular = tituloCelular; barra.passo = { rotulo: tituloCelular, voltar }; });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });
  const sub = `Blocos de recibo · só a Tesouraria Geral · ${diaComSemana(hojeBrasilia())}, ${horaAgora()}`;
</script>

{#if !celular}
  <header class="cab-pag">
    <div class="textos"><h1>{titulo}</h1><p>{sub}</p></div>
    <button type="button" class="contorno" onclick={voltar}><Icone nome="voltar" tam={17} traco={2} />Voltar aos blocos</button>
  </header>
{/if}

<style>
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* o m8Linha do desenho: 40 px, com o contorno do campo */
  .contorno {
    font: inherit; cursor: pointer; height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: transparent; color: var(--sv-titulo);
    display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; white-space: nowrap; flex: none;
  }
  .contorno :global(svg) { color: var(--sv-icone); }
  .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
