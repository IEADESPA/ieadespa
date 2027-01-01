<!-- "Monte o seu gráfico", como ele pediu ao aprovar a r39: o que ver, por quem, o jeito, e se compara com o mês passado. A escolha fica neste aparelho. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { avisarFalha, pedir, qs } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { filtrosDaVista } from "../estado.svelte";
  import { acertar, diferenca, escrever, lerMontagem, maiuscula, MEDIDAS, NOME_DO_POR, opcoesDoPor, pontosDoGrafico, type Jeito, type Medida, type Montagem } from "../resultados";
  import type { Consolidado, MesAMes } from "../tipos";
  import Chave from "./Chave.svelte";
  import Colunas from "./Colunas.svelte";
  import Linha from "./Linha.svelte";
  import Par from "./Par.svelte";

  let { d, celular }: { d: Consolidado; celular: boolean } = $props();
  const GUARDADO = "ieadespaDepartamentosGrafico";
  const guardado = () => { try { return localStorage.getItem(GUARDADO); } catch { return null; } };
  let escolhida = $state.raw<Montagem>(lerMontagem(guardado())), meses = $state.raw<MesAMes | null>(null), erro = $state(""), todas = $state(false);
  const m = $derived(acertar(escolhida, d)), pontos = $derived(pontosDoGrafico(m, d, meses)), poucos = $derived(todas || m.por === "mes" ? pontos : pontos.slice(0, 15));
  const nomes = $derived<[string, string]>([m.por === "mes" ? MEDIDAS[m.medida].rotulo : maiuscula(mesLongo(d.mes)), maiuscula(mesLongo(d.mesAnterior))]);
  function montar(x: Partial<Montagem>) { escolhida = { ...m, ...x }; todas = false; try { localStorage.setItem(GUARDADO, JSON.stringify(escolhida)); } catch { /* vale só nesta visita */ } }
  async function lerMeses() {
    erro = "";
    const r = await pedir<MesAMes>(`/departamentos/meses${qs({ ate: d.mes, ...filtrosDaVista() })}`);
    if (r.ok) meses = r.dados; else { erro = r.mensagem || "Não deu para ler os meses agora."; avisarFalha(r); }
  }
  // outra vista (d novo): os meses de antes não servem mais
  $effect(() => { void d; meses = null; });
  $effect(() => { if (m.por === "mes" && !meses && !erro) void lerMeses(); });
  const JEITOS = $derived<{ valor: Jeito; rotulo: string }[]>([{ valor: "barras", rotulo: "Barras" }, { valor: "colunas", rotulo: "Colunas" }, ...(m.por === "mes" ? [{ valor: "linha" as const, rotulo: "Linha" }] : [])]);
  const curto = (v: number) => (MEDIDAS[m.medida].dinheiro ? Math.round(v / 100).toLocaleString("pt-BR") : v.toLocaleString("pt-BR"));
</script>

<Cartao titulo="{MEDIDAS[m.medida].rotulo} · {m.por === 'mes' ? 'mês a mês' : `por ${NOME_DO_POR[m.por].toLowerCase()}`}">
  <div class="escolhas">
    <Escolha rotulo="O que ver" icone="grafico" valor={m.medida} opcoes={(Object.keys(MEDIDAS) as Medida[]).map((k) => ({ valor: k, rotulo: MEDIDAS[k].rotulo }))} onescolher={(v) => { if (v) montar({ medida: v }); }} />
    <Escolha rotulo="Por quem" icone="pessoas" valor={m.por} opcoes={opcoesDoPor(d).map((k) => ({ valor: k, rotulo: NOME_DO_POR[k] }))} onescolher={(v) => { if (v) montar({ por: v }); }} />
    <Escolha rotulo="O jeito" icone="engrenagem" valor={m.jeito} opcoes={JEITOS} onescolher={(v) => { if (v) montar({ jeito: v }); }} />
    {#if m.por !== "mes" && d.antes}<Chave rotulo="Comparar com {mesLongo(d.mesAnterior)}" ligada={m.comparar} onmudar={(v) => montar({ comparar: v })} />{/if}
  </div>
  {#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void lerMeses()} />
  {:else if m.por === "mes" && !meses}<Estado tipo="carregando" linhas={3} />
  {:else if !pontos.length}<Estado tipo="vazio" texto="Nada anotado neste mês para este gráfico." />
  {:else if m.jeito === "linha"}<Linha nome="{MEDIDAS[m.medida].rotulo}, mês a mês" itens={poucos.map((p) => ({ nome: p.nome, valor: p.agora }))} texto={(v) => escrever(m.medida, v)} marca={curto} />
  {:else if m.jeito === "colunas"}<Colunas nomes={poucos.some((p) => p.antes !== null) ? nomes : [nomes[0]]} itens={poucos.map((p) => ({ nome: p.nome, valores: p.antes === null ? [p.agora] : [p.agora, p.antes], alto: curto(p.agora) }))} texto={(v) => escrever(m.medida, v)} />
  {:else}<Par {nomes} itens={poucos} texto={(v) => escrever(m.medida, v)} dif={(a, b) => diferenca(m.medida, a, b)} />{/if}
  {#if m.por !== "mes" && pontos.length > 15}<div><Botao tipo="texto" onclick={() => (todas = !todas)}>{todas ? "Só as 15 primeiras" : `Ver todas as ${pontos.length}`}</Botao></div>{/if}
  <p>{celular ? "A sua escolha fica guardada neste aparelho." : "Escolha o que ver, por quem e o jeito do gráfico. A sua escolha fica guardada neste aparelho."}</p>
</Cartao>

<style>
  .escolhas { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  p { font-size: 12.5px; color: var(--sv-suave); }
</style>
