<!-- O relatório do mês fechado na impressora, para a prestação de contas (parte 11b, issue #135; rodada 37, "Baixar para a prestação de contas"):
     montado direto no body só enquanto imprime (../impressaoMural.ts), uma folha A4 em retrato, com o que a tela mostra: o dinheiro do mês, os
     repasses e como fechou. Na tela nunca aparece (tokens.css, ".sv-impressao"); o navegador oferece imprimir ou salvar em PDF. -->
<script lang="ts">
  import { comoFechou, linhaDoRepasse, linhasDoDinheiro, marcaDoRefeito, passosDoRelatorio, rodapeDoRelatorio, subDoRelatorio, tituloDoDinheiro,
    tituloDoRelatorio } from "../relatorioSistema";
  import { nomeDoMes } from "../lancamentos";
  import type { RelatorioDoSistema } from "../tipos";

  interface Props { relatorio: RelatorioDoSistema }
  let { relatorio: r }: Props = $props();
</script>

<div class="sv-impressao relatorio" aria-hidden="true">
  <div class="pagina">
    <p class="igreja">IEADESPA · Tesouraria</p>
    <h1>{tituloDoRelatorio(r)}</h1>
    <p class="sub">{subDoRelatorio(r, false)}</p>
    <ol class="passos">{#each passosDoRelatorio(r) as p, i (p.titulo)}<li class={p.estado}><strong>{i + 1}. {p.titulo}</strong> {p.sub}</li>{/each}</ol>
    <h2>{tituloDoDinheiro(r, false)}</h2>
    {#if marcaDoRefeito(r)}<p class="sub refeito">{marcaDoRefeito(r)}</p>{/if}
    <table>
      <tbody>
        {#each linhasDoDinheiro(r, false) as l (l.rotulo)}
          <tr class={l.tipo}><td>{l.rotulo}{#if l.sub}<span>{l.sub}</span>{/if}</td><td class="v">{l.valor}</td></tr>
        {/each}
      </tbody>
    </table>
    <h2>Os repasses de {nomeDoMes(r.mes)}</h2>
    <table>
      <tbody>
        {#each r.repasses as x (x.numero)}{@const l = linhaDoRepasse(x)}<tr><td>{l.titulo}<span>{l.sub}</span></td><td class="v">{l.valor}</td></tr>{/each}
      </tbody>
    </table>
    <h2>Como fechou</h2>
    <table>
      <tbody>{#each comoFechou(r) as [rotulo, texto] (rotulo)}<tr><td class="r">{rotulo}</td><td>{texto}</td></tr>{/each}</tbody>
    </table>
    <p class="rodape">{rodapeDoRelatorio(r, false)}</p>
  </div>
</div>

<style>
  .pagina { page: svfolha; font-family: "Inter", system-ui, sans-serif; color: #0A2342; font-size: 10.5pt; line-height: 1.35; }
  .igreja { font-size: 9pt; color: #475569; text-transform: uppercase; letter-spacing: .06em; }
  h1 { font-size: 16pt; margin: 2mm 0 0; }
  .sub { font-size: 9.5pt; color: #475569; margin: 1mm 0 4mm; }
  .sub.refeito { color: #8A5A00; font-weight: 700; margin: -1mm 0 2mm; }
  h2 { font-size: 11.5pt; margin: 5mm 0 1.5mm; }
  .passos { list-style: none; display: flex; flex-wrap: wrap; gap: 1.5mm 5mm; margin: 0; padding: 0; font-size: 9pt; }
  .passos li.depois { color: #94a3b8; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 1.4mm 0; border-bottom: 0.2mm solid #dbe1ea; vertical-align: top; }
  td span { display: block; font-size: 8.5pt; color: #64748b; }
  td.v { text-align: right; white-space: nowrap; font-weight: 600; padding-left: 4mm; }
  td.r { width: 42mm; color: #475569; }
  tr.soma td, tr.resto td { font-weight: 700; }
  tr.geral td { background: #fff7db; font-weight: 700; }
  .rodape { margin-top: 5mm; font-size: 9pt; color: #475569; }
</style>
