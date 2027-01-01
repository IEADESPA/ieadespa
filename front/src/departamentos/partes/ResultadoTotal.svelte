<!-- "O total" do consolidado (r39Total): os números do alto, o mês × o mês passado no centro, as pessoas de cada um, o que as secretarias contam e o dinheiro.
     Na congregação, também os cultos e as ações dos 8, porque lá não há outra aba. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { mesLongo } from "../../comum/formato";
  import { emReais } from "../../financeiro/lancamentos";
  import { mudou } from "../painel";
  import { asSecretarias, COLUNAS_DAS_ACOES, linhasDaVista, maiuscula, NOME_DO_POR, numerosDoAlto, tabelaDasAcoes, temPessoas } from "../resultados";
  import type { Consolidado } from "../tipos";
  import Crescimento from "./Crescimento.svelte";
  import Numeros from "./Numeros.svelte";
  import Par from "./Par.svelte";
  import Pilha from "./Pilha.svelte";
  import Sigla from "./Sigla.svelte";
  import Tabela, { type LinhaDaTabela } from "./Tabela.svelte";

  let { d, celular, onver, onpainel }: { d: Consolidado; celular: boolean; onver: (id: number) => void; onpainel: () => void } = $props();
  const n = (v: number) => v.toLocaleString("pt-BR"), ou = (v: number | null) => (v === null ? "—" : n(v));
  const passado = $derived(mesLongo(d.mesAnterior)), v = $derived(linhasDaVista(d)), local = $derived(d.nivel === "congregacao"), um = $derived(d.departamentos.length === 1);
  const por = $derived(NOME_DO_POR[v.por].toLowerCase()), comGente = $derived(v.itens.filter((x) => x.agora.pessoas > 0).sort((a, b) => (v.por === "congregacao" ? b.agora.pessoas - a.agora.pessoas : 0)));
  // a área mostra as ações de cada congregação; o campo, os três números das pessoas (o pedido dele na r39) e quanto mudou do mês passado
  const colunas = $derived(v.por === "congregacao" ? ["Em comunhão", "Congregados", "Cultos", "Casas", "Integração"] : ["Em comunhão", "Congregados", "Sem comunhão", "Total", ...(d.antes ? [`×\u00a0${passado}`] : [])]);
  const valores = (x: Pick<Consolidado, "agora" | "antes">, total = false) => (v.por === "congregacao" ? [x.agora.emComunhao, x.agora.congregados, x.agora.cultos, x.agora.casas, x.agora.integracao].map(n)
    : [x.agora.emComunhao || total ? n(x.agora.emComunhao) : "—", n(x.agora.congregados), x.agora.semComunhao || total ? n(x.agora.semComunhao) : "—", n(x.agora.pessoas), ...(d.antes ? [x.antes ? mudou(x.agora.pessoas, x.antes.pessoas) : "—"] : [])]);
  const secretarias = $derived(asSecretarias(d)), cultos = $derived(v.itens.filter((x) => x.agora.cultos || x.antes?.cultos).map((x) => ({ nome: x.nome, agora: x.agora.cultos, antes: x.antes ? x.antes.cultos : null })));
  const acoes = $derived(tabelaDasAcoes(d)), somas = $derived(COLUNAS_DAS_ACOES.map((_, i) => acoes.reduce((s, l) => s + (l.valores[i] ?? 0), 0)));
  // no notebook, como no desenho: as ações nas linhas e os 8 nas colunas; no celular, um por linha
  const deitada = $derived<LinhaDaTabela[]>(COLUNAS_DAS_ACOES.map((nome, i) => ({ nome, valores: [...acoes.map((a) => ou(a.valores[i] ?? null)), ...(um ? [] : [n(somas[i] ?? 0)])] })));
  // à esquerda, as pessoas e as secretarias; à direita, a tabela e os cultos (na área, os cultos já estão na tabela)
  const gente = $derived(comGente.length > 0 && !(local && um)), verCultos = $derived(cultos.length > 0 && (local ? !um : v.por !== "congregacao" || !comGente.length));
  const esquerda = $derived(gente || secretarias.length > 0), direita = $derived(verCultos || (gente && !local && !celular));
  let verDinheiro = $state(false);
  const doDinheiro = $derived(um ? v.itens : d.porDepartamento);
</script>

<Numeros {celular} colunas={temPessoas(d) ? 6 : 5} itens={numerosDoAlto(d)} />
<Crescimento {d} {onver} {onpainel} />
<div class="linha" class:duas={!celular && esquerda && direita}>
  {#if esquerda}<div class="linha">
    {#if gente}<Cartao titulo="Pessoas por {por}"><Pilha nomes={["Em comunhão", "Congregados", "Sem comunhão"]} itens={comGente.map((x) => ({ rotulo: x.nome, partes: [x.agora.emComunhao, x.agora.congregados, x.agora.semComunhao] }))} /></Cartao>{/if}
    {#if celular}{@render emNumeros()}{/if}
    {#if secretarias.length}
      <Cartao titulo={secretarias.length > 1 ? "As secretarias contam" : "A secretaria conta"} nota={secretarias.some((s) => s.mudou) ? `sobre ${passado}` : undefined}>
        <ul>{#each secretarias as s (s.id)}<li><Sigla sigla={s.sigla} tam={28} /><span class="tx"><strong>{s.valor}</strong><small>{s.sigla}{s.nota ? ` · ${s.nota}` : ""}</small></span>{#if s.mudou}<strong class="m">{s.mudou}</strong>{/if}</li>{/each}</ul>
      </Cartao>
    {/if}
  </div>{/if}
  {#if direita}<div class="linha">
    {#if !celular}{@render emNumeros()}{/if}
    {#if verCultos}<Cartao titulo="Cultos realizados por {por}"><Par nomes={[maiuscula(mesLongo(d.mes)), maiuscula(passado)]} itens={cultos} /></Cartao>{/if}
  </div>{/if}
</div>
{#snippet emNumeros()}{#if gente && !local}<Tabela rotulo="Pessoas por {por}, em números" {colunas} linhas={comGente.map((x) => ({ nome: x.nome, valores: valores(x) }))} total={{ nome: v.por === "congregacao" ? d.congregacoes[0]?.area ?? "" : v.por === "area" ? "O campo" : `Os ${comGente.length}`, valores: valores(d, true) }} />{/if}{/snippet}
{#if local && !um}
  {#if celular}<Tabela rotulo="As ações dos {d.departamentos.length}" canto="As ações" colunas={COLUNAS_DAS_ACOES} linhas={acoes.map((a) => ({ nome: a.nome, valores: a.valores.map(ou) }))} total={{ nome: `Os ${d.departamentos.length}`, valores: somas.map(n) }} />
  {:else}<Tabela rotulo="As ações dos {d.departamentos.length}" canto="As ações dos {d.departamentos.length}" colunas={[...acoes.map((a) => a.nome), `Os ${d.departamentos.length}`]} linhas={deitada} forte />{/if}
{/if}
<div class="dinheiro"><span class="ic"><Icone nome="recibo" tam={17} traco={2} /></span><span class="frase"><strong>O dinheiro do mês</strong> {emReais(d.agora.total)}{um ? "" : ` nos ${d.departamentos.length}`} · {emReais(d.agora.geral)} para a Geral · {emReais(d.agora.local)} no local{um ? "" : ", pela regra de cada um"}</span>
  {#if doDinheiro.length > 1}<button type="button" aria-expanded={verDinheiro} onclick={() => (verDinheiro = !verDinheiro)}>{verDinheiro ? "Fechar" : "Ver o dinheiro de cada um"}</button>{/if}</div>
{#if verDinheiro && doDinheiro.length > 1}
  <Tabela rotulo="O dinheiro de cada um" canto="O dinheiro do mês" colunas={["Entradas", "Para a Geral", "No local"]} linhas={doDinheiro.map((x) => ({ nome: x.nome, valores: [x.agora.total, x.agora.geral, x.agora.local].map(emReais) }))} total={{ nome: "Total", valores: [d.agora.total, d.agora.geral, d.agora.local].map(emReais) }} />
{/if}

<style>
  .linha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 14px; align-items: start; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 42px; padding: 5px 0; } li + li { border-top: 1px solid var(--sv-linha); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  li strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; } small { font-size: 12.5px; color: var(--sv-suave); }
  .dinheiro { display: flex; align-items: center; gap: 10px; border: 1px dashed var(--sv-borda); border-radius: var(--sv-raio); padding: 8px 14px; font-size: 13px; color: var(--sv-texto); line-height: 1.45; flex-wrap: wrap; }
  .ic { display: flex; color: var(--sv-titulo); } .frase { flex: 1; min-width: 200px; } .frase strong { color: var(--sv-titulo); margin-right: 6px; }
  .dinheiro button { border: 0; background: transparent; color: var(--sv-link); font-size: 13.5px; font-weight: 700; padding: 10px 0; margin: -6px 0; cursor: pointer; }
</style>
