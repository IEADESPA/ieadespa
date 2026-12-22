<!-- O painel do mês (r39-painel): quem mandou, quem falta e o prazo. Cada um abre no que é dele: o líder local, no relatório dele; o dirigente, nos 8 da
     congregação; a área, nas congregações dela; a Geral do departamento, nas áreas; a Secretaria Geral e o Presidente escolhem primeiro qual dos 8 ver. -->
<script lang="ts">
  import Estado from "../../comum/Estado.svelte";
  import { avisarFalha, pedir, qs } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { base, mes } from "../estado.svelte";
  import type { PainelDoMes } from "../tipos";
  import EscolhaDoMes from "../partes/EscolhaDoMes.svelte";
  import PainelAreas from "../partes/PainelAreas.svelte";
  import PainelCongregacoes from "../partes/PainelCongregacoes.svelte";
  import PainelEscolher from "../partes/PainelEscolher.svelte";
  import PainelLocal from "../partes/PainelLocal.svelte";
  import PainelOito from "../partes/PainelOito.svelte";

  let { departamento = null, area = null, celular, ontitulo }: { departamento?: number | null; area?: number | null; celular: boolean; ontitulo: (t: string) => void } = $props();

  let d = $state.raw<PainelDoMes | null>(null), erro = $state("");
  // a lista dos relatórios só vai quando a tela vai mostrar um por um (360 na Igreja toda)
  // svelte-ignore state_referenced_locally — a tela é outra a cada rota e mês (o {#key} do App)
  const poucos = departamento !== null || base.dados?.departamentos.length === 1 || base.dados?.congregacoes.length === 1;
  async function ler() {
    erro = "";
    const x = await pedir<PainelDoMes>(`/departamentos/painel${qs({ mes: mes.agora, departamento, area, itens: poucos ? 1 : null })}`);
    if (x.ok) d = x.dados; else { erro = x.mensagem || "Não deu para abrir o painel agora."; avisarFalha(x); }
  }
  void ler();

  const vista = $derived(!d ? null : !d.congregacoes.length ? "vazio" : d.congregacoes.length === 1 ? (d.departamentos.length === 1 ? "local" : "oito") : d.departamentos.length > 1 ? "escolher" : d.porArea.length > 1 ? "areas" : "congregacoes");
  $effect(() => {
    if (!d) return;
    const sigla = d.departamentos[0]?.sigla ?? "", nomeMes = mesLongo(d.mes);
    ontitulo(vista === "local" ? `${sigla} · ${d.congregacoes[0]?.nome ?? ""}` : vista === "congregacoes" ? `${sigla} · ${d.congregacoes[0]?.area ?? ""}` : vista === "areas" ? (d.papel === "GERAL" ? `${sigla} · a Igreja toda` : `${sigla} · ${nomeMes}`)
      : vista === "escolher" ? "Escolha o que ver" : `Relatórios de ${nomeMes}`);
  });
</script>

{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !d}<Estado tipo="carregando" linhas={5} />
{:else if vista === "vazio"}<Estado tipo="vazio" texto="Nenhuma congregação para acompanhar." />
{:else if vista === "local"}<PainelLocal {d} {celular} />
{:else if vista === "oito"}<PainelOito {d} {celular} />
{:else if vista === "escolher"}<PainelEscolher {d} {celular} />
{:else if vista === "areas"}<PainelAreas {d} {celular} />
{:else}<PainelCongregacoes {d} {celular} />{/if}
{#if d && celular}<div class="outro"><EscolhaDoMes /></div>{/if}

<style>
  .outro { padding-top: 2px; }
</style>
