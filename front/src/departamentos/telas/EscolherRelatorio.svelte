<!-- Qual relatório abrir: quem tem mais de um departamento ou mais de uma congregação escolhe aqui, com a situação de cada um no mês. -->
<script lang="ts">
  import { pedir, qs } from "../../comum/api";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { base, ir, mes } from "../estado.svelte";
  import type { ItemDoPainel, PainelDoMes } from "../tipos";
  import EscolhaDoMes from "../partes/EscolhaDoMes.svelte";
  import ListaDeRelatorios from "../partes/ListaDeRelatorios.svelte";

  let { celular }: { celular: boolean } = $props();
  const congs = $derived(base.dados?.congregacoes ?? []), deps = $derived(base.dados?.departamentos ?? []);
  // com muitos dos dois (a Secretaria Geral), primeiro a congregação; com um departamento só, a lista é a das congregações
  let congregacao = $state<number | null>(null);
  const precisa = $derived(congs.length > 1 && deps.length > 1 && congregacao === null);
  let itens = $state.raw<readonly ItemDoPainel[] | null>(null), erro = $state("");
  let vez = 0;
  async function ler() {
    const meu = ++vez;
    itens = null; erro = "";
    const x = await pedir<PainelDoMes>(`/departamentos/painel${qs({ mes: mes.agora, congregacao, itens: 1 })}`);
    if (meu !== vez) return;
    if (x.ok) itens = x.dados.itens ?? []; else erro = x.mensagem;
  }
  $effect(() => { void congregacao; if (!precisa) void ler(); });
</script>

<Cabecalho titulo="Relatório do mês" sub="Escolha o relatório para abrir">
  {#snippet acoes()}<EscolhaDoMes />{/snippet}
</Cabecalho>
{#if congs.length > 1 && deps.length > 1}
  <Escolha rotulo="Escolha a congregação" icone="igreja" estilo="campo" larga={celular} opcoes={congs.map((c) => ({ valor: c.id, rotulo: c.nome, sub: c.area }))} valor={congregacao} onescolher={(v) => (congregacao = v)} />
{/if}
{#if precisa}<Estado tipo="vazio" texto="Escolha a congregação para ver os relatórios dela." />
{:else if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !itens}<Estado tipo="carregando" linhas={5} />
{:else}<ListaDeRelatorios {itens} nome={congs.length > 1 && deps.length === 1 ? "congregacao" : "departamento"} onabrir={(i) => ir({ tela: "relatorio", departamento: i.departamento, congregacao: i.congregacao })} />{/if}
