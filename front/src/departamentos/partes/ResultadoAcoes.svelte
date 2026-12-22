<!-- "Cultos e ações" do consolidado (r39Acoes): os cultos em par com o mês passado, a tabela dos departamentos e das secretarias, e as ações uma a uma. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import { mesLongo } from "../../comum/formato";
  import { mudou } from "../painel";
  import { acoesUmaAUma, COLUNAS_DAS_ACOES, linhasDaVista, maiuscula, NOME_DO_POR, numerosDasAcoes, tabelaDasAcoes } from "../resultados";
  import type { Consolidado } from "../tipos";
  import Numeros from "./Numeros.svelte";
  import Par from "./Par.svelte";
  import Tabela, { type LinhaDaTabela } from "./Tabela.svelte";

  let { d, celular }: { d: Consolidado; celular: boolean } = $props();
  const n = (v: number) => v.toLocaleString("pt-BR"), ou = (v: number | null) => (v === null ? "—" : n(v));
  const v = $derived(linhasDaVista(d)), um = $derived(d.departamentos.length === 1);
  // na área com vários, os cultos também se veem por departamento, como a tabela ao lado
  const lados = $derived(um ? v.itens : d.porDepartamento), por = $derived(um ? NOME_DO_POR[v.por].toLowerCase() : "departamento");
  const cultos = $derived(lados.filter((x) => x.agora.cultos || x.antes?.cultos).map((x) => ({ nome: x.nome, agora: x.agora.cultos, antes: x.antes ? x.antes.cultos : null })));
  const linhas = $derived(tabelaDasAcoes(d)), acoes = $derived(acoesUmaAUma(d));
  const grupo = (secretaria: boolean): LinhaDaTabela[] => { const l = linhas.filter((x) => x.secretaria === secretaria); return l.length ? [{ nome: secretaria ? "Secretarias" : "Departamentos", valores: [], grupo: true }, ...l.map((x) => ({ nome: x.nome, valores: x.valores.map(ou) }))] : []; };
  const daTabela = $derived(um ? linhas.map((x) => ({ nome: x.nome, valores: x.valores.map(ou) })) : [...grupo(false), ...grupo(true)]);
  const total = $derived({ nome: um ? "Total" : `Os ${d.departamentos.length}`, valores: COLUNAS_DAS_ACOES.map((_, i) => n(linhas.reduce((s, l) => s + (l.valores[i] ?? 0), 0))) });
</script>

<Numeros {celular} colunas={5} itens={numerosDasAcoes(d)} />
<div class="linha" class:duas={!celular}>
  <div class="col">
    <Cartao titulo="Cultos realizados por {por}">{#if cultos.length}<Par nomes={[maiuscula(mesLongo(d.mes)), maiuscula(mesLongo(d.mesAnterior))]} itens={cultos} />{:else}<p>Nenhum culto anotado neste mês.</p>{/if}</Cartao>
    {#if acoes.length}
      <Cartao titulo="As ações uma a uma" nota={d.antes ? `sobre ${mesLongo(d.mesAnterior)}` : undefined}>
        <ul>{#each acoes as a (a.rotulo)}<li><span class="tx"><strong>{a.rotulo}</strong><small>{a.quem}</small></span><strong>{n(a.agora)}</strong>{#if a.antes !== null}<span class="m" class:caiu={a.agora < a.antes}>{mudou(a.agora, a.antes)}</span>{/if}</li>{/each}</ul>
      </Cartao>
    {/if}
  </div>
  {#if linhas.length > 1}<Tabela rotulo="As ações de cada um" colunas={["Cultos", "Casas", "Evangelizados", "Integração", "Idas"]} linhas={daTabela} {total} />{/if}
</div>

<style>
  .linha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  p { font-size: 13px; color: var(--sv-suave); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 4px 0; } li + li { border-top: 1px solid var(--sv-linha); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  strong { font-size: 13px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; } small { font-size: 12.5px; color: var(--sv-suave); }
  .m { font-size: 12.5px; color: var(--sv-suave); min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; } .caiu { color: var(--sv-atr); font-weight: 700; }
</style>
