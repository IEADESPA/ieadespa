<!-- O relatório só para ler (r39-chancelas): o local que já enviou, quem confere e quem só acompanha. No notebook, o relatório à esquerda e, à direita, o que
     se faz ou onde ele está; no celular, um embaixo do outro. `embutido`: ao lado da fila de quem confere (o que se faz em cima, o relatório embaixo). -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { mesLongo } from "../../comum/formato";
  import { emReais } from "../../financeiro/lancamentos";
  import { Correcao } from "../correcao.svelte";
  import { ir, nav, voltar } from "../estado.svelte";
  import { caminho, dia, diaDaSemana, juntar, problemas, quando, SITUACAO } from "../relatorio";
  import type { RelatorioDoMes } from "../tipos";
  import type { Snippet } from "svelte";
  import { imprimir } from "../imprimir";
  import Caminho from "../partes/Caminho.svelte";
  import Conferencia from "../partes/Conferencia.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  import Leitura from "../partes/Leitura.svelte";
  import Trilha from "../partes/Trilha.svelte";
  import CorrigirDinheiro from "./CorrigirDinheiro.svelte";

  interface Props { r: RelatorioDoMes; celular: boolean; embutido?: boolean; ontitulo?: (t: string) => void; onmudou: (r: RelatorioDoMes) => void; /** no lugar dos botões do título (a área troca de congregação) */ trocar?: Snippet }
  let { r, celular, embutido = false, ontitulo, onmudou, trocar }: Props = $props();
  const nomeMes = $derived(mesLongo(r.mes));
  $effect(() => ontitulo?.(r.papel === "LOCAL" ? `${r.departamento.sigla} · ${nomeMes}` : `${r.congregacao.nome} · ${r.departamento.sigla}`));

  const correcao = new Correcao();
  const confere = $derived(r.acoes.some((a) => a === "CONFIRMAR" || a === "CORRIGIR" || a === "ACEITAR"));
  const rascunho = $derived(r.situacao === "RASCUNHO");
  const sit = $derived(SITUACAO[r.situacao]);
  const conferidos = $derived(r.dinheiro.comprovantes.filter((c) => c.situacao === "CONFERIDO"));
  const oDinheiro = $derived.by((): { rotulo: string; tom: "verde" | "ouro" | "verm"; texto: string } => {
    const L = r.dinheiro, n = L.comprovantes.length;
    if (problemas(r).length) return { rotulo: "não bate", tom: "verm", texto: "O comprovante não bate com a conta ou falta: quem confere já foi avisado." };
    if (conferidos.length && conferidos.length === n) {
      const lancou = [L.geral && L.partes.GERAL === "CONFERIDO" ? `${emReais(L.geral)} entraram na ${r.departamento.sigla} (Geral)` : "", L.local && L.partes.LOCAL === "CONFERIDO" ? `${emReais(L.local)}, na conta da igreja, no saldo da ${r.departamento.sigla} de ${r.congregacao.nome}` : ""].filter(Boolean);
      return { rotulo: "conferido", tom: "verde", texto: `A Tesouraria Geral conferiu ${n === 1 ? "o comprovante" : `os ${n} comprovantes`} em ${quando(conferidos.at(-1)?.conferidoEm ?? null).slice(0, 5)}: ${juntar(lancou)}.` };
    }
    return { rotulo: "na Tesouraria", tom: "ouro", texto: `${n === 1 ? "O comprovante espera" : `Os ${n} comprovantes esperam`} a Tesouraria Geral. O dinheiro só entra depois de conferido.` };
  });
  const temDinheiro = $derived(!rascunho && r.dinheiro.comprovantes.length > 0);
</script>

{#snippet onde()}<Cartao titulo={confere ? "Depois" : "Onde está"}>{#snippet direita()}{#if celular}<Etiqueta tom={sit.tom}>{sit.rotulo}</Etiqueta>{/if}{/snippet}<Caminho passos={caminho(r)} /></Cartao>{/snippet}
{#snippet dinheiro()}{#if temDinheiro}<Cartao titulo="O dinheiro">{#snippet direita()}<Etiqueta tom={oDinheiro.tom}>{oDinheiro.rotulo}</Etiqueta>{/snippet}<p class="nota">{oDinheiro.texto}</p></Cartao>{/if}{/snippet}
{#snippet aviso()}
  {#if r.situacao === "ACEITO"}<Aviso><strong>Aceito pela Secretaria Geral em {quando(r.trilha.filter((p) => p.acao === "ACEITOU").at(-1)?.quando ?? null)}. Ninguém muda mais.</strong> {#if r.trilha.some((p) => p.correcoes.length)}O número corrigido mostra o antigo riscado; a trilha diz quem mudou e por quê.{/if}</Aviso>
  {:else if rascunho}<Aviso tom="alerta"><strong>Ainda não foi enviado.</strong> {r.vezDe === "LOCAL" ? `O local preenche até ${diaDaSemana(r.limites.local)}.` : r.vezDe === "AREA" ? `O local não mandou até ${dia(r.limites.local)}: a área preenche até ${dia(r.limites.area)}.` : `Agora quem preenche é a ${r.vezDe === "GERAL" ? "Geral do departamento" : "Secretaria Geral"}.`}</Aviso>
  {:else if r.papel === "LOCAL"}<Aviso><strong>{r.preenchidoPor === "LOCAL" ? `Enviado em ${quando(r.enviadoEm)}, e o local não edita mais.` : `${r.congregacao.nome} não mandou no prazo: outro nível preencheu, em ${quando(r.enviadoEm)}.`}</strong>
      {r.situacao === "NA_AREA" ? `A área já pode conferir e corrigir, até ${dia(r.limites.area)}; o que ela mudar aparece aqui, com o motivo.` : "O que mudar aparece aqui, com o motivo."}</Aviso>{/if}
{/snippet}
{#snippet oRelatorio(estreita: boolean, titulo: string)}
  {#snippet aoLado()}{#if confere && !embutido && r.enviadoEm}<Etiqueta tom="azul">enviado em {quando(r.enviadoEm).slice(0, 5)}</Etiqueta>{/if}{/snippet}
  <Leitura {r} {titulo} {estreita} correcao={r.acoes.includes("CORRIGIR") ? correcao : null} {aoLado} />
{/snippet}

{#if r.acoes.includes("CORRIGIR_DINHEIRO")}<CorrigirDinheiro {r} {celular} ontitulo={(t) => ontitulo?.(t)} {onmudou} />
{:else if embutido}
  <Conferencia {r} {correcao} {onmudou} />
  {@render oRelatorio(true, "O relatório")}
{:else if celular}
  {#if confere}
    {#if r.papel === "GERAL"}<Conferencia {r} {correcao} {onmudou} />{@render oRelatorio(true, "O relatório")}{:else}{@render oRelatorio(true, `${r.congregacao.nome} · ${nomeMes}`)}<Conferencia {r} {correcao} {onmudou} />{/if}
  {:else}
    {@render aviso()}{#if r.situacao !== "ACEITO"}{@render onde()}{/if}{@render dinheiro()}
    {#if r.trilha.length}<Cartao titulo="A trilha"><Trilha {r} /></Cartao>{/if}
    {@render oRelatorio(true, "O relatório")}
  {/if}
{:else}
  <Cabecalho titulo={confere ? `Conferir · ${r.departamento.sigla} de ${r.congregacao.nome}` : `Relatório de ${nomeMes} · ${r.departamento.sigla}`} sub="{confere && r.papel === 'AREA' ? `a área confere e pode corrigir até ${diaDaSemana(r.limites.area)}` : `Congregação ${r.congregacao.nome}`} · hoje, {diaDaSemana(r.hoje)}/{r.hoje.slice(0, 4)}">
    {#snippet acoes()}{#if trocar}{@render trocar()}{:else}<Etiqueta tom={sit.tom}>{sit.rotulo}</Etiqueta>{#if !confere && !rascunho}<Botao icone="impressora" onclick={() => void imprimir()}>Imprimir</Botao>{/if}<Botao icone="voltar" onclick={() => (nav.pilha.length ? voltar() : ir({ tela: "painel" }, true))}>{nav.pilha.at(-1)?.tela === "conferir" ? "Para conferir" : "Painel"}</Botao>{/if}{/snippet}
  </Cabecalho>
  <div class="duas">
    {@render oRelatorio(false, `O relatório de ${nomeMes}`)}
    <div class="col">
      {#if confere}<Conferencia {r} {correcao} {onmudou} />{@render onde()}
      {:else}{@render aviso()}{#if r.situacao !== "ACEITO"}{@render onde()}{/if}{@render dinheiro()}{#if r.trilha.length > 1 || r.situacao === "ACEITO"}<Conferencia {r} {correcao} {onmudou} />{/if}{/if}
    </div>
  </div>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .nota { font-size: 13px; color: var(--sv-suave); line-height: 1.45; }
</style>
