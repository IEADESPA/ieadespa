<!-- O consolidado do mês (r39-consolidado; #194): só os relatórios aceitos, ao lado do mês passado. Cada um vê o que alcança: a congregação, a área ou o campo
     todo; quem alcança mais escolhe o departamento e o lugar. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { avisarFalha, pedir, qs } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { filtrosDaVista, ir, mes, vista } from "../estado.svelte";
  import { imprimir } from "../imprimir";
  import { linhasDaVista } from "../resultados";
  import type { Consolidado } from "../tipos";
  import Abas from "../partes/Abas.svelte";
  import EscolhaDaVista from "../partes/EscolhaDaVista.svelte";
  import EscolhaDoMes from "../partes/EscolhaDoMes.svelte";
  import ResultadoAcoes from "../partes/ResultadoAcoes.svelte";
  import ResultadoGrafico from "../partes/ResultadoGrafico.svelte";
  import ResultadoLugares from "../partes/ResultadoLugares.svelte";
  import ResultadoTotal from "../partes/ResultadoTotal.svelte";

  let { celular, ontitulo }: { celular: boolean; ontitulo: (t: string) => void } = $props();
  let d = $state.raw<Consolidado | null>(null), erro = $state("");
  let vez = 0;
  async function ler() {
    const meu = ++vez;
    erro = "";
    const x = await pedir<Consolidado>(`/departamentos/consolidado${qs({ mes: mes.agora, ...filtrosDaVista() })}`);
    if (meu !== vez) return;
    if (x.ok) d = x.dados; else { d = null; erro = x.mensagem || "Não deu para abrir o consolidado agora."; avisarFalha(x); }
  }
  $effect(() => { void vista.departamento; void vista.lugar; void ler(); });

  const deps = $derived(d?.departamentos.length ?? 0), sigla = $derived(d && deps === 1 ? d.departamentos[0]?.sigla ?? "" : ""), congs = $derived(d?.congregacoes.length ?? 0);
  const lugar = $derived(!d ? "" : d.nivel === "congregacao" ? d.congregacoes[0]?.nome ?? "" : d.nivel === "area" ? d.congregacoes[0]?.area ?? "" : "o campo todo");
  const abas = $derived([{ chave: "total", rotulo: "O total" }, ...(d && d.nivel !== "congregacao" ? [{ chave: "acoes", rotulo: "Cultos e ações" }, { chave: "lugares", rotulo: d.nivel === "geral" ? "As áreas" : "As congregações" }] : []), { chave: "grafico", rotulo: "Monte o seu gráfico" }]);
  const aba = $derived(abas.some((a) => a.chave === vista.aba) ? vista.aba : "total");
  const nomeMes = $derived(d ? mesLongo(d.mes) : ""), comparado = $derived(d?.antes ? ` · comparado com ${mesLongo(d.mesAnterior)}` : "");
  const titulo = $derived(!d ? "" : `Consolidado de ${nomeMes}${sigla ? ` · ${sigla}` : ""} · ${aba === "acoes" ? `os cultos e as ações${d.nivel === "geral" ? "" : ` · ${lugar}`}` : aba === "lugares" && d.nivel === "geral" ? `as ${d.porArea.length || 4} áreas lado a lado` : lugar}`);
  const aceitos = $derived(!d ? "" : d.agora.relatorios === d.de ? (d.de === 1 ? "o relatório aceito" : `os ${d.de} aceitos`) : `${d.agora.relatorios.toLocaleString("pt-BR")} de ${d.de.toLocaleString("pt-BR")} aceitos`);
  const sub = $derived(!d ? "" : aba === "lugares" && d.nivel === "geral" ? `${sigla || `os ${deps} juntos`} · as áreas têm tamanhos diferentes: compare também “por congregação”` : d.nivel === "congregacao" ? `${aceitos}${comparado}`
    : `${d.nivel === "area" ? `as ${congs}` : congs} congregações${sigla ? "" : `, os ${deps} juntos`} · ${aceitos}${comparado}`);
  $effect(() => { if (d) ontitulo(`${sigla ? `${sigla} · ` : ""}${d.nivel === "geral" ? (sigla ? nomeMes : `O campo · ${nomeMes}`) : `${lugar} · ${nomeMes}`}`); });

  /** quem mais caiu: filtra por ele; se já é um relatório só, abre o relatório */
  function ver(id: number) {
    if (!d) return;
    const { por } = linhasDaVista(d);
    if (por === "area") vista.lugar = `area:${id}`;
    else if (por === "departamento" && d.nivel !== "congregacao") vista.departamento = id;
    else if (por === "congregacao" && deps > 1) vista.lugar = `congregacao:${id}`;
    else ir({ tela: "relatorio", departamento: por === "departamento" ? id : d.departamentos[0]?.id ?? null, congregacao: por === "congregacao" ? id : d.congregacoes[0]?.id ?? null });
  }
</script>

{#if !celular}
  <Cabecalho titulo={titulo || "Consolidado"} {sub}>{#snippet acoes()}<EscolhaDoMes /><Botao icone="impressora" desligado={!d} onclick={() => void imprimir()}>Imprimir</Botao>{/snippet}</Cabecalho>
{/if}
{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !d}<Estado tipo="carregando" linhas={5} />
{:else}
  <div class="alto" class:cel={celular}><Abas rotulo="O consolidado" itens={abas} ativa={aba} onescolher={(k) => (vista.aba = k)} />{#if !celular}<div class="escolhas"><EscolhaDaVista /></div>{/if}</div>
  {#if celular}<p>{sub}</p>{/if}
  {#if !d.agora.relatorios && !d.antes}<Estado tipo="vazio" texto="Nenhum relatório de {nomeMes} foi aceito ainda. O resultado aparece aqui assim que a Secretaria Geral aceita o primeiro." />
  {:else if aba === "acoes"}<ResultadoAcoes {d} {celular} />
  {:else if aba === "lugares"}<ResultadoLugares {d} {celular} onlugar={(l) => { vista.lugar = l; vista.aba = "total"; }} />
  {:else if aba === "grafico"}<ResultadoGrafico {d} {celular} />
  {:else}<ResultadoTotal {d} {celular} onver={ver} onpainel={() => ir({ tela: "painel" })} />{/if}
{/if}
{#if celular}<div class="escolhas"><EscolhaDaVista /><EscolhaDoMes /><Botao icone="impressora" desligado={!d} onclick={() => void imprimir()}>Imprimir</Botao></div>{/if}

<style>
  .escolhas { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .alto { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; } .alto .escolhas { flex: none; flex-wrap: nowrap; }
  .alto :global(.abas) { min-width: 0; } .cel { display: block; }
  p { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
</style>
