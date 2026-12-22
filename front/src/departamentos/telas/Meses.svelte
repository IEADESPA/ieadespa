<!-- O mês a mês (r39-consolidado, "meses"; #194): o dinheiro, a integração e a tabela dos relatórios aceitos, até 12 meses, com a planilha. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { avisarFalha, pedir, qs } from "../../comum/api";
  import { mesCurto, mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { emReais } from "../../financeiro/lancamentos";
  import { filtrosDaVista, hojeAqui, vista } from "../estado.svelte";
  import { gente } from "../painel";
  import { diaDaSemana } from "../relatorio";
  import { linhasDosMeses, maiuscula, notaDosMeses, planilhaDosMeses } from "../resultados";
  import type { MesAMes } from "../tipos";
  import { baixarPlanilha } from "../planilha";
  import Colunas from "../partes/Colunas.svelte";
  import EscolhaDaVista from "../partes/EscolhaDaVista.svelte";
  import Linha from "../partes/Linha.svelte";
  import Numeros from "../partes/Numeros.svelte";
  import Tabela from "../partes/Tabela.svelte";

  let { celular, ontitulo }: { celular: boolean; ontitulo: (t: string) => void } = $props();
  let d = $state.raw<MesAMes | null>(null), erro = $state("");
  let vez = 0;
  async function ler() {
    const meu = ++vez;
    erro = "";
    const x = await pedir<MesAMes>(`/departamentos/meses${qs(filtrosDaVista())}`);
    if (meu !== vez) return;
    if (x.ok) d = x.dados; else { d = null; erro = x.mensagem || "Não deu para abrir o mês a mês agora."; avisarFalha(x); }
  }
  $effect(() => { void vista.departamento; void vista.lugar; void ler(); });

  const quem = $derived(!d ? "" : d.departamentos.length === 1 ? d.departamentos[0]?.sigla ?? "" : `os ${d.departamentos.length}`), lugar = $derived(!d ? "" : d.nivel === "geral" ? "a Igreja toda" : d.nivel === "area" ? d.congregacoes[0]?.area ?? "" : d.congregacoes[0]?.nome ?? "");
  $effect(() => { if (d) ontitulo(`${maiuscula(quem)} · mês a mês`); });
  const meses = $derived(d?.meses ?? []), primeiro = $derived(meses[0]), ultimo = $derived(meses.at(-1)), hoje = hojeAqui();
  const nome = $derived(!d || !meses.some((m) => m.pessoas) ? null : d.departamentos.length === 1 ? gente(quem) : "Pessoas");
  const periodo = $derived(!primeiro || !ultimo ? "" : primeiro === ultimo ? `${mesLongo(ultimo.mes)} de ${ultimo.mes.slice(0, 4)}` : `${mesLongo(primeiro.mes)}${primeiro.mes.slice(0, 4) === ultimo.mes.slice(0, 4) ? "" : ` de ${primeiro.mes.slice(0, 4)}`} a ${mesLongo(ultimo.mes)} de ${ultimo.mes.slice(0, 4)}`);
  // o último mês que já tem relatório aceito
  const cheio = $derived(meses.filter((m) => m.relatorios).at(-1)), nota = $derived(d ? notaDosMeses(meses, d.de) : "");
  const celula = (v: number, dinheiro: boolean) => (dinheiro ? emReais(v) : v.toLocaleString("pt-BR"));
  function baixar() {
    const r = baixarPlanilha(planilhaDosMeses(meses, nome, `${maiuscula(quem)} · ${lugar}`), `Mês a mês - ${maiuscula(quem)} - ${lugar}`);
    ponte().avisar(r.ok ? "Planilha baixada." : r.motivo);
  }
</script>

{#snippet acoes()}<EscolhaDaVista /><Botao icone="planilha" desligado={!cheio} onclick={baixar}>Baixar a planilha</Botao>{/snippet}
{#if !celular}<Cabecalho titulo={d ? `Mês a mês · ${maiuscula(quem)} · ${lugar}` : "Mês a mês"} sub={d ? `${periodo} · só os aceitos · emitido ${/domingo|sábado/.test(diaDaSemana(hoje)) ? "no" : "na"} ${diaDaSemana(hoje)}/${hoje.slice(0, 4)}` : ""} {acoes} />{/if}
{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !d}<Estado tipo="carregando" linhas={5} />
{:else if !cheio}<Estado tipo="vazio" texto="Nenhum relatório aceito ainda. O mês a mês começa quando a Secretaria Geral aceita o primeiro." />
{:else}
  {#if celular}
    <Numeros {celular} itens={[{ rotulo: `Integração em ${mesLongo(cheio.mes)}`, valor: cheio.integracao.toLocaleString("pt-BR"), nota: meses.length > 1 && cheio.integracao > 0 && meses.every((m) => m.integracao <= cheio.integracao) ? "o maior até agora" : "" },
      { rotulo: maiuscula(mesLongo(cheio.mes)), valor: emReais(cheio.total), nota: `${emReais(cheio.geral)} para a Geral` }]} />
  {/if}
  <div class:duas={!celular} class="graficos">
    <Cartao titulo="O dinheiro, mês a mês"><Colunas empilhadas nomes={["Para a Geral", "No local"]} texto={emReais} itens={meses.map((m) => ({ nome: mesCurto(m.mes), valores: [m.geral, m.local], alto: Math.round(m.total / 100).toLocaleString("pt-BR") }))} /></Cartao>
    <Cartao titulo="Integração, mês a mês" nota={celular ? undefined : "conversão, reconciliação, de outra igreja"}><Linha nome="Integração, mês a mês" itens={meses.map((m) => ({ nome: mesCurto(m.mes), valor: m.integracao }))} /></Cartao>
  </div>
  <Tabela rotulo="Os meses em números" colunas={meses.map((m) => `${mesCurto(m.mes)}/${m.mes.slice(0, 4)}`)} linhas={linhasDosMeses(meses, nome).map((l) => ({ nome: l.rotulo, valores: l.valores.map((v) => celula(v, l.dinheiro)) }))} />
  {#if nota}<p>{nota}</p>{/if}
{/if}
{#if celular}<div class="escolhas">{@render acoes()}</div>{/if}

<style>
  .graficos { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .escolhas { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  p { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
</style>
