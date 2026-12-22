<!-- O painel do dirigente (r39-painel, "abel"): os 8 da congregação, os departamentos e as secretarias, com quem preenche, a situação e o que fazer. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { lembrar } from "../acoes";
  import { ir } from "../estado.svelte";
  import { faltaNoRascunho, prazoDeAgora, quais, passosDoMes } from "../painel";
  import { dia, diaDaSemana, quando } from "../relatorio";
  import type { ItemDoPainel, PainelDoMes } from "../tipos";
  import EscolhaDoMes from "./EscolhaDoMes.svelte";
  import Faixa from "./Faixa.svelte";
  import Numeros from "./Numeros.svelte";
  import Secao from "./Secao.svelte";
  import Sigla from "./Sigla.svelte";
  import Situacao from "./Situacao.svelte";

  let { d, celular }: { d: PainelDoMes; celular: boolean } = $props();
  const itens = $derived(d.itens ?? []);
  const grupos = $derived((["DEPARTAMENTO", "SECRETARIA"] as const).map((tipo) => ({ tipo, itens: itens.filter((i) => d.departamentos.find((x) => x.id === i.departamento)?.tipo === tipo) })).filter((g) => g.itens.length));
  const nomes = (l: readonly ItemDoPainel[]) => quais(l.map((i) => i.sigla));
  const prazo = $derived(prazoDeAgora(d));

  const embaixo = (i: ItemDoPainel) => i.enviadoEm && i.situacao !== "RASCUNHO" ? `enviado em ${quando(i.enviadoEm).slice(0, 5)}` : i.comecou ? faltaNoRascunho(i) : i.lider ? "ninguém abriu ainda" : i.acoes.includes("GUARDAR") ? "o senhor preenche" : "sem líder local";
  const vazia = (i: ItemDoPainel) => !i.comecou;
  const fazer = (i: ItemDoPainel) => (i.comecou && i.podeLembrar ? "Lembrar" : i.acoes.includes("GUARDAR") ? "Preencher" : "Ver");
  const abrir = (i: ItemDoPainel) => ir({ tela: "relatorio", departamento: i.departamento, congregacao: i.congregacao });
  let ocupado = $state(0);
  async function agir(i: ItemDoPainel) {
    if (fazer(i) !== "Lembrar") { abrir(i); return; }
    ocupado = i.departamento;
    const x = await lembrar({ departamento: i.departamento, congregacao: i.congregacao, mes: d.mes });
    ocupado = 0;
    if (x.ok) ponte().avisar(x.dados.mensagem); else avisarFalha(x);
  }
</script>

{#if !celular}
  <Cabecalho titulo="Os relatórios de {mesLongo(d.mes)} · {d.congregacoes[0]?.nome}" sub="{grupos.map((g) => (g.tipo === 'DEPARTAMENTO' ? `os ${g.itens.length} departamentos` : `as ${g.itens.length} secretarias`)).join(' e ')} · {prazo.frase} · hoje, {diaDaSemana(d.hoje)}/{d.hoje.slice(0, 4)}">
    {#snippet acoes()}<EscolhaDoMes />{/snippet}
  </Cabecalho>
{/if}
<Numeros {celular} itens={[
  { rotulo: "Enviados", valor: `${d.numeros.enviados} de ${d.numeros.de}`, nota: d.numeros.aceitos ? `${d.numeros.aceitos} já ${d.numeros.aceitos === 1 ? "aceito" : "aceitos"}` : d.numeros.enviados ? "nenhum muda mais no local" : "" },
  { rotulo: "Em rascunho", valor: String(d.numeros.rascunhos), nota: nomes(itens.filter((i) => i.comecou && i.situacao === "RASCUNHO")), tom: d.numeros.rascunhos ? "ouro" : "" },
  { rotulo: "Não começaram", valor: String(d.numeros.naoComecaram), nota: nomes(itens.filter(vazia)), tom: d.numeros.naoComecaram ? "verm" : "" },
  { rotulo: prazo.rotulo, valor: prazo.valor, nota: prazo.nota }]} />
{#each grupos as g (g.tipo)}
  <Secao titulo={celular ? (g.tipo === "DEPARTAMENTO" ? "Departamentos · as pessoas" : "Secretarias · as ações") : g.tipo === "DEPARTAMENTO" ? "Departamentos · focados nas pessoas" : "Secretarias · focadas nas ações"} />
  {#if celular}
    <ul class="lista">
      {#each g.itens as i (i.departamento)}
        <li><button type="button" class="linha" onclick={() => abrir(i)}><span class="tx"><strong>{i.sigla}</strong><small>{i.lider ?? "cargo vago"} · {embaixo(i)}</small></span></button>
          <span class="dir"><Situacao {i} />{#if fazer(i) === "Lembrar"}<button type="button" class="acao" disabled={ocupado === i.departamento} aria-label="Lembrar {i.lider} · {i.sigla}" onclick={() => void agir(i)}>Lembrar</button>{/if}</span></li>
      {/each}
    </ul>
  {:else}
    <div class="cartoes">
      {#each g.itens as i (i.departamento)}
        <section class="cartao" class:falta={vazia(i)} aria-label={i.sigla}>
          <div class="alto"><Sigla sigla={i.sigla} /><span class="tx"><strong>{i.sigla}</strong><small>{i.lider ?? "cargo vago"}</small></span></div>
          <div class="meio"><Situacao {i} /><button type="button" class="acao" disabled={ocupado === i.departamento} aria-label="{fazer(i)}{fazer(i) === 'Lembrar' ? ` ${i.lider}` : ''} · {i.sigla}" onclick={() => void agir(i)}>{fazer(i)}</button></div>
          <span class="nota" class:verm={vazia(i)}>{embaixo(i)}</span>
        </section>
      {/each}
    </div>
  {/if}
{/each}
{#if !celular}<Faixa passos={passosDoMes(d)} />{:else}<p class="pe">O prazo do local é {dia(d.limites.local)}.</p>{/if}

<style>
  .cartoes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); padding: 11px 13px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .falta { border-color: color-mix(in srgb, var(--sv-atr) 35%, var(--sv-borda)); }
  .alto { display: flex; align-items: center; gap: 9px; }
  .meio { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; flex: 1; }
  strong { font-size: 14.5px; font-weight: 700; color: var(--sv-titulo); overflow-wrap: anywhere; }
  small, .nota { font-size: 12.5px; color: var(--sv-suave); overflow-wrap: anywhere; }
  .verm { color: var(--sv-atr); }
  .acao { border: 0; background: transparent; color: var(--sv-link); font-size: 13.5px; font-weight: 700; padding: 4px 0; min-height: 28px; cursor: pointer; position: relative; }
  .acao::after { content: ""; position: absolute; inset: -8px; }
  .acao:disabled { opacity: .5; }
  .lista { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li { display: flex; align-items: center; gap: 8px; min-height: 52px; }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .linha { flex: 1; min-width: 0; min-height: 52px; border: 0; padding: 6px 0; background: transparent; text-align: left; cursor: pointer; display: flex; align-items: center; }
  .linha strong { font-size: 14px; font-weight: 600; }
  .dir { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex: none; padding: 6px 0; }
  .pe { font-size: 12.5px; color: var(--sv-suave); }
</style>
