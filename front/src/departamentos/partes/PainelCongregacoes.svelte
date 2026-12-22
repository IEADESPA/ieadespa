<!-- O painel de um departamento numa área (r39-painel, "tiago"): uma congregação por linha, com quem preenche, a situação, o dia e o que vai para a Geral. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import { mesLongo } from "../../comum/formato";
  import { emReais } from "../../financeiro/lancamentos";
  import { ir, nav, voltar } from "../estado.svelte";
  import { faltaNoRascunho, passosDoMes, quais } from "../painel";
  import { dia, diaDaSemana, quando } from "../relatorio";
  import type { ItemDoPainel, PainelDoMes } from "../tipos";
  import EscolhaDoMes from "./EscolhaDoMes.svelte";
  import Faixa from "./Faixa.svelte";
  import Numeros from "./Numeros.svelte";
  import Situacao from "./Situacao.svelte";

  let { d, celular }: { d: PainelDoMes; celular: boolean } = $props();
  const itens = $derived(d.itens ?? []), n = $derived(d.numeros), sigla = $derived(d.departamentos[0]?.sigla ?? ""), area = $derived(d.congregacoes[0]?.area ?? "");
  const enviado = (i: ItemDoPainel) => i.situacao !== "RASCUNHO";
  const data = (i: ItemDoPainel) => (enviado(i) ? quando(i.enviadoEm).slice(0, 5) : i.comecou ? faltaNoRascunho(i) : "");
  const abrir = (i: ItemDoPainel) => ir({ tela: "relatorio", departamento: i.departamento, congregacao: i.congregacao });
  const regra = $derived(d.papel === "AREA" && d.vezDe === "LOCAL" ? ` · confira assim que cada uma envia, até ${dia(d.limites.area)} · quem não mandar até ${dia(d.limites.local)}, a área preenche` : d.papel === "AREA" && d.vezDe === "AREA" ? ` · quem não mandou, a área preenche até ${dia(d.limites.area)}` : "");
</script>

{#if !celular}
  <Cabecalho titulo="A {sigla} {area.startsWith('Área') ? `da ${area}` : `em ${area}`} · {mesLongo(d.mes)}" sub="as {itens.length}{regra} · hoje, {diaDaSemana(d.hoje)}/{d.hoje.slice(0, 4)}">
    {#snippet acoes()}{#if nav.pilha.length}<Botao icone="voltar" onclick={voltar}>As áreas</Botao>{/if}<EscolhaDoMes />{/snippet}
  </Cabecalho>
{/if}
<Numeros {celular} itens={[
  { rotulo: "Enviados", valor: `${n.enviados} de ${n.de}`, nota: `até hoje, ${dia(d.hoje)}` },
  { rotulo: "Em rascunho", valor: String(n.rascunhos), nota: quais(itens.filter((i) => i.comecou && !enviado(i)).map((i) => i.congregacaoNome)), tom: n.rascunhos ? "ouro" : "" },
  { rotulo: "Não começaram", valor: String(n.naoComecaram), nota: n.semLider ? `${n.semLider} sem líder local` : "", tom: n.naoComecaram ? "verm" : "" },
  { rotulo: "Para a Geral", valor: emReais(n.paraGeral), nota: n.enviados === 1 ? "no enviado" : `nos ${n.enviados} enviados` }]} />
{#if celular}
  <ul class="lista">
    {#each itens as i (i.congregacao)}<li><button type="button" onclick={() => abrir(i)}><span class="tx"><strong>{i.congregacaoNome}</strong><small>{i.lider ?? "sem líder local"}{data(i) ? ` · ${data(i)}` : ""}</small></span><Situacao {i} /></button></li>{/each}
  </ul>
  {#if d.papel === "AREA" && (d.vezDe === "LOCAL" || d.vezDe === "AREA")}<p class="pe">{d.vezDe === "LOCAL" ? `Confira até ${dia(d.limites.area)}, sem esperar. Quem não mandar até ${dia(d.limites.local)}, a área preenche.` : `Quem não mandou, a área preenche até ${dia(d.limites.area)}.`}</p>{/if}
{:else}
  <div class="quadro">
    <table>
      <thead><tr><th scope="col">Congregação</th><th scope="col">Quem preenche</th><th scope="col">Situação</th><th scope="col">Enviado em</th><th scope="col">Para a Geral</th></tr></thead>
      <tbody>
        {#each itens as i (i.congregacao)}
          <tr onclick={() => abrir(i)}><th scope="row"><button type="button" onclick={(e) => { e.stopPropagation(); abrir(i); }}>{i.congregacaoNome}</button></th><td class:verm={!i.lider}>{i.lider ?? "sem líder local"}</td><td><Situacao {i} /></td><td>{data(i) || "—"}</td><td class="v">{enviado(i) ? emReais(i.paraGeral) : "—"}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <Faixa passos={passosDoMes(d)} />
{/if}

<style>
  .quadro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; color: var(--sv-texto); }
  th, td { padding: 4px 14px; text-align: left; height: 35px; }
  thead th { font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  tbody tr { border-top: 1px solid var(--sv-linha); cursor: pointer; }
  @media (hover: hover) { tbody tr:hover { background: var(--sv-fundo); } }
  .v { font-variant-numeric: tabular-nums; }
  .verm { color: var(--sv-atr); }
  tbody button { border: 0; background: transparent; padding: 0; font-weight: 600; color: var(--sv-titulo); cursor: pointer; text-align: left; }
  .lista { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista button { width: 100%; min-height: 52px; border: 0; padding: 6px 0; background: transparent; text-align: left; cursor: pointer; display: flex; align-items: center; gap: 8px; }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  small { font-size: 12.5px; color: var(--sv-suave); overflow-wrap: anywhere; }
  .pe { font-size: 12.5px; color: var(--sv-suave); }
</style>
