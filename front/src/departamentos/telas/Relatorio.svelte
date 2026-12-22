<!-- O relatório do mês (r39-relatorio): de quem tem um só, abre direto; de quem tem mais, primeiro se escolhe. Quem pode preencher agora vê o formulário;
     os outros, o relatório só para ler, com onde ele está. -->
<script lang="ts">
  import Estado from "../../comum/Estado.svelte";
  import { avisarFalha } from "../../comum/api";
  import { lerRelatorio } from "../acoes";
  import { base, mes } from "../estado.svelte";
  import type { RelatorioDoMes } from "../tipos";
  import EscolherRelatorio from "./EscolherRelatorio.svelte";
  import Preencher from "./Preencher.svelte";
  import Ler from "./Ler.svelte";

  let { departamento, congregacao, celular, ontitulo }: { departamento: number | null; congregacao: number | null; celular: boolean; ontitulo: (t: string) => void } = $props();

  // quem só tem um departamento e uma congregação não escolhe nada
  const so = (l: readonly { readonly id: number }[] | undefined) => (l?.length === 1 ? l[0]?.id ?? null : null);
  // svelte-ignore state_referenced_locally — a tela é outra a cada rota e mês (o {#key} do App)
  const dep = departamento ?? so(base.dados?.departamentos), cong = congregacao ?? so(base.dados?.congregacoes);

  let r = $state.raw<RelatorioDoMes | null>(null);
  let erro = $state("");
  async function ler() {
    if (dep === null || cong === null) return;
    erro = "";
    const x = await lerRelatorio({ departamento: dep, congregacao: cong, mes: mes.agora });
    if (x.ok) r = x.dados;
    else { erro = x.mensagem || "Não deu para abrir o relatório agora."; avisarFalha(x); }
  }
  void ler();
</script>

{#if dep === null || cong === null}<EscolherRelatorio {celular} />
{:else if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !r}<Estado tipo="carregando" linhas={5} />
{:else if r.acoes.includes("GUARDAR")}<Preencher {r} {celular} {ontitulo} onmudou={(x) => (r = x)} />
{:else}<Ler {r} {celular} {ontitulo} onmudou={(x) => (r = x)} />{/if}
