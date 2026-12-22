<!-- "As áreas" lado a lado (r39Areas), ou as congregações de uma área: três gráficos em par com o mês passado e a tabela, com os cultos por congregação. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { mesLongo } from "../../comum/formato";
  import { maiuscula, MEDIDAS, temPessoas, type Medida } from "../resultados";
  import type { Consolidado, Lado } from "../tipos";
  import Par from "./Par.svelte";
  import Tabela from "./Tabela.svelte";

  let { d, celular, onlugar }: { d: Consolidado; celular: boolean; onlugar: (lugar: string) => void } = $props();
  const geral = $derived(d.nivel === "geral"), lados = $derived(geral ? d.porArea : d.porCongregacao), gente = $derived(temPessoas(d));
  const medidas = $derived<Medida[]>(gente ? ["emComunhao", "cultos", "integracao"] : ["cultos", "casas", "integracao"]);
  const n = (v: number) => v.toLocaleString("pt-BR"), media = (cultos: number, congs: number) => (cultos / Math.max(1, congs)).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const colunas = $derived([...(geral ? ["Congregações"] : []), ...(gente ? ["Pessoas", "Em comunhão", "Congregados"] : []), "Cultos", ...(geral ? ["Por congregação"] : []), "Casas", "Relatórios"]);
  const linha = (nome: string, congs: number, s: Lado["agora"], de: number) => ({ nome, valores: [...(geral ? [n(congs)] : []), ...(gente ? [s.pessoas, s.emComunhao, s.congregados].map(n) : []), n(s.cultos), ...(geral ? [media(s.cultos, congs)] : []), n(s.casas), `${n(s.relatorios)} de ${n(de)}`] });
  const congsDe = (x: Lado) => (geral ? d.congregacoes.filter((c) => c.areaId === x.id).length : 1), deps = $derived(d.departamentos.length);
  const faltam = $derived(lados.filter((x) => x.agora.relatorios < congsDe(x) * deps));
  const nota = $derived([geral && faltam.length && faltam.length < 5 ? `${faltam.map((x) => `${x.nome}: ${n(x.agora.relatorios)} de ${n(congsDe(x) * deps)} aceitos`).join("; ")} (contam em ${mesLongo(d.mes)} quando forem aceitos).` : "", geral ? "“Por congregação” = os cultos da área divididos pelas congregações dela." : ""].filter(Boolean).join(" "));
  // muitas congregações: as que têm mais primeiro, e o resto a um toque
  let todas = $state(false);
  const doGrafico = (m: Medida) => { const l = lados.map((x) => ({ nome: x.nome, agora: x.agora[m], antes: x.antes ? x.antes[m] : null })); return geral ? l : l.sort((a, b) => b.agora - a.agora).slice(0, todas ? l.length : 15); };
</script>

<div class="tres" class:cel={celular}>
  {#each medidas as m (m)}<Cartao titulo="{MEDIDAS[m].rotulo} por {geral ? 'área' : 'congregação'}"><Par nomes={[maiuscula(mesLongo(d.mes)), maiuscula(mesLongo(d.mesAnterior))]} itens={doGrafico(m)} /></Cartao>{/each}
</div>
{#if !geral && lados.length > 15}<div><Botao tipo="texto" onclick={() => (todas = !todas)}>{todas ? "Só as 15 primeiras" : `Ver todas as ${lados.length}`}</Botao></div>{/if}
<Tabela rotulo={geral ? "As áreas em números" : "As congregações em números"} {colunas} linhas={lados.map((x) => ({ ...linha(x.nome, congsDe(x), x.agora, congsDe(x) * deps), abrir: () => onlugar(`${geral ? "area" : "congregacao"}:${x.id}`) }))}
  total={linha(geral ? "O campo" : d.congregacoes[0]?.area ?? "Total", d.congregacoes.length, d.agora, d.de)} />
{#if nota}<p>{nota}</p>{/if}

<style>
  .tres { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; align-items: start; } .cel { grid-template-columns: minmax(0, 1fr); }
  p { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
</style>
