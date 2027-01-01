<!-- O painel de quem vê os 8 em muitas congregações (r39-painel, "miriam" e "pres"): primeiro escolhe qual ver; cada um mostra quantos já enviaram. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { mesLongo } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import { foco, passosDoMes, prazoDeAgora } from "../painel";
  import { dia, diaDaSemana } from "../relatorio";
  import type { GrupoDoPainel, PainelDoMes } from "../tipos";
  import EscolhaDoMes from "./EscolhaDoMes.svelte";
  import Etiqueta from "./Etiqueta.svelte";
  import Faixa from "./Faixa.svelte";
  import Numeros from "./Numeros.svelte";
  import Progresso from "./Progresso.svelte";
  import Secao from "./Secao.svelte";
  import Sigla from "./Sigla.svelte";

  let { d, celular }: { d: PainelDoMes; celular: boolean } = $props();
  const congs = $derived(d.congregacoes.length), n = $derived(d.numeros), prazo = $derived(prazoDeAgora(d));
  const grupos = $derived((["DEPARTAMENTO", "SECRETARIA"] as const).map((tipo) => ({ tipo, itens: d.departamentos.filter((x) => x.tipo === tipo).flatMap((x) => d.porDepartamento.filter((g) => g.id === x.id)) })).filter((g) => g.itens.length));
  const abrir = (g: GrupoDoPainel) => ir({ tela: "painel", departamento: g.id });
</script>

{#if !celular}
  <Cabecalho titulo="Os relatórios de {mesLongo(d.mes)} · escolha qual ver" sub="{grupos.map((g) => (g.tipo === 'DEPARTAMENTO' ? `os ${g.itens.length} departamentos` : `as ${g.itens.length} secretarias`)).join(' e ')} nas {congs} congregações · hoje, {diaDaSemana(d.hoje)}/{d.hoje.slice(0, 4)}">
    {#snippet acoes()}<EscolhaDoMes />{/snippet}
  </Cabecalho>
{/if}
<Numeros {celular} itens={[
  { rotulo: "Enviados", valor: `${n.enviados} de ${n.de}`, nota: `os ${d.departamentos.length} nas ${congs} congregações` },
  { rotulo: "Em rascunho", valor: String(n.rascunhos), tom: n.rascunhos ? "ouro" : "" },
  { rotulo: "Não começaram", valor: String(n.naoComecaram), nota: n.semLider ? `${n.semLider} sem líder local` : "", tom: n.naoComecaram ? "verm" : "" },
  { rotulo: prazo.rotulo, valor: prazo.valor, nota: d.vezDe === "LOCAL" ? `depois, até ${dia(d.limites.secretaria)}, o resto` : prazo.nota }]} />
{#each grupos as g (g.tipo)}
  {@const dep = g.tipo === "DEPARTAMENTO"}
  <Secao titulo={celular ? (dep ? "Departamentos · as pessoas" : "Secretarias · as ações") : dep ? "Departamentos · focados nas pessoas" : "Secretarias · focadas nas ações"} nota={celular ? "" : dep ? "quantos são, quem entrou, quem saiu" : "o que fizeram no mês"} />
  {#if celular}
    <ul class="lista">{#each g.itens as x (x.id)}<li><button type="button" onclick={() => abrir(x)}><span class="tx"><strong>{x.nome}</strong><small>{x.enviados} de {x.de} enviados · {x.naoComecaram} sem começar</small></span><span class="ver">Ver</span></button></li>{/each}</ul>
  {:else}
    <div class="cartoes">
      {#each g.itens as x (x.id)}
        <button type="button" class="cartao" onclick={() => abrir(x)}>
          <span class="alto"><Sigla sigla={x.nome} tam={36} /><span class="tx"><strong>{x.nome}</strong><small>{foco(x.nome)}</small></span><span class="seta"><Icone nome="seta" tam={17} traco={2.2} /></span></span>
          <Progresso n={x.enviados} de={x.de} />
          <span class="etiquetas">{#if x.rascunhos}<Etiqueta tom="ouro">{x.rascunhos} rascunho</Etiqueta>{/if}{#if x.naoComecaram}<Etiqueta tom="verm">{x.naoComecaram} sem começar</Etiqueta>{/if}{#if x.aceitos}<Etiqueta tom="verde">{x.aceitos} {x.aceitos === 1 ? "aceito" : "aceitos"}</Etiqueta>{/if}</span>
        </button>
      {/each}
    </div>
  {/if}
{/each}
{#if !celular}<Faixa passos={passosDoMes(d)} />{/if}

<style>
  .cartoes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; min-width: 0; text-align: left; cursor: pointer; transition: border-color .15s ease, transform .12s ease; }
  .cartao:active { transform: scale(.985); }
  @media (hover: hover) { .cartao:hover { border-color: var(--sv-mod); } }
  .alto { display: flex; align-items: center; gap: 10px; }
  .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; flex: 1; }
  strong { font-size: 15px; font-weight: 700; color: var(--sv-titulo); overflow-wrap: anywhere; }
  small { font-size: 12.5px; color: var(--sv-suave); }
  .seta { color: var(--sv-link); display: flex; }
  .etiquetas { display: flex; flex-wrap: wrap; gap: 6px; }
  .lista { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista button { width: 100%; min-height: 52px; border: 0; padding: 6px 0; background: transparent; text-align: left; cursor: pointer; display: flex; align-items: center; gap: 8px; }
  .lista strong { font-size: 14px; font-weight: 600; }
  .ver { font-size: 13px; font-weight: 700; color: var(--sv-link); flex: none; }
</style>
