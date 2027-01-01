<!-- O relatório só para ler (r39Leitura): Quantos são, Ações, Eventos · Integração, os domingos da EBD e o Dinheiro do mês, com os comprovantes. O número que
     alguém corrigiu mostra o antigo riscado. Para quem está corrigindo, o número é um botão: toca-se nele e ele vai para a correção. `estreita` (no celular
     e ao lado da fila): duas colunas e só o principal; o resto abre em "Ver o relatório inteiro". -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { emReais } from "../../financeiro/lancamentos";
  import type { Correcao } from "../correcao.svelte";
  import { antigos, dia, lerDigitado, mostrar, naCaixa, numerosParaCorrigir, semOGrupo } from "../relatorio";
  import type { CampoDoMes, Domingo, RelatorioDoMes } from "../tipos";
  import Comprovante from "./Comprovante.svelte";
  import Origem from "./Origem.svelte";

  interface Props { r: RelatorioDoMes; titulo: string; estreita?: boolean; correcao?: Correcao | null; aoLado?: Snippet }
  let { r, titulo, estreita = false, correcao = null, aoLado }: Props = $props();

  const velhos = $derived(antigos(r));
  const doMes = $derived(r.campos.filter((c) => !c.porDomingo || c.origem === "CONTA"));
  const semanais = $derived(r.campos.filter((c) => c.porDomingo && c.origem !== "CONTA"));
  const quantos = $derived(doMes.filter((c) => c.grupo === "CONTAGEM"));
  const doCadastro = $derived(quantos.filter((c) => c.origem === "CADASTRO"));
  const acoes = $derived(doMes.filter((c) => c.grupo === "ACOES"));
  const dinheiro = $derived(doMes.filter((c) => c.grupo === "FINANCEIRO"));
  const numeros = $derived(new Map(numerosParaCorrigir(r).map((n) => [n.chave, n])));
  let abriu = $state(false);
  const inteiro = $derived(!estreita || abriu || !!correcao?.ligada);
  /** o domingo sem EBD: para corrigir, os matriculados e os presentes vão juntos */
  function tocarDomingo(d: Domingo, nome: string) {
    correcao?.tocar(`${nome}@${d.numero}`, d.naoTeve ? "" : String(d.valores?.[nome] ?? 0));
    if (d.naoTeve) for (const n of ["alunosMatriculados", "alunosPresentes"]) correcao?.tocar(`${n}@${d.numero}`, "");
  }
</script>

{#snippet valor(chave: string, tipo: CampoDoMes["tipo"], v: number)}
  {@const t = correcao?.textos[chave]}
  {@const agora = (t === undefined ? null : lerDigitado({ tipo }, t)) ?? v}
  {@const antes = agora !== v ? v : velhos[chave]}
  {#if antes !== undefined && antes !== agora}<s>{mostrar(tipo, antes)}</s> <strong class="novo">{mostrar(tipo, agora)}</strong>{:else}<strong>{mostrar(tipo, agora)}</strong>{/if}
{/snippet}
{#snippet numero(rotulo: string, chave: string, tipo: CampoDoMes["tipo"], v: number)}
  {@const n = numeros.get(chave)}
  {#if correcao && n}
    <button type="button" class="n" class:na={correcao.textos[chave] !== undefined} aria-label="Corrigir: {n.rotulo}, {mostrar(tipo, v)}" onclick={() => correcao.tocar(chave, naCaixa(tipo, v))}><span>{rotulo}</span><span class="v">{@render valor(chave, tipo, v)}</span></button>
  {:else}<div class="n"><span>{rotulo}</span><span class="v">{@render valor(chave, tipo, v)}</span></div>{/if}
{/snippet}

<Cartao {titulo} {...(aoLado ? { direita: aoLado } : {})}>
  <div class="corpo" class:estreita>
  {#if quantos.length || r.domingos}
    <div class="rot"><div class="tit" role="heading" aria-level="3">Quantos são</div>{#if doCadastro.length}<Origem de="cad" curta={estreita} />{:else if r.domingos}<Origem de="dom" curta={estreita} />{/if}</div>
    <div class="g g4">{#each quantos as c (c.nome)}{@render numero(c.rotulo, c.nome, c.tipo, c.valor)}{/each}
      {#if doCadastro.length > 1}{@render numero("Total do local", "", "INTEIRO", doCadastro.reduce((s, c) => s + c.valor, 0))}{/if}
      {#each semanais as c (c.nome)}{@render numero(c.rotulo, "", c.tipo, c.valor)}{/each}</div>
  {/if}
  {#if r.domingos && inteiro}
    <div class="rolagem"><table>
      <thead><tr><th scope="col">Domingo a domingo</th>{#each r.domingos as d (d.numero)}<th scope="col">{dia(d.dia)}</th>{/each}</tr></thead>
      <tbody>{#each semanais as c (c.nome)}<tr><th scope="row">{c.rotulo}</th>{#each r.domingos as d (d.numero)}
        {@const k = `${c.nome}@${d.numero}`}
        <td>{#if correcao}<button type="button" class:na={correcao.textos[k] !== undefined} aria-label="Corrigir: {c.rotulo} de {dia(d.dia)}" onclick={() => tocarDomingo(d, c.nome)}>{#if d.naoTeve && correcao.textos[k] === undefined}—{:else}{@render valor(k, c.tipo, d.valores?.[c.nome] ?? 0)}{/if}</button>
        {:else if d.naoTeve}—{:else}{@render valor(k, c.tipo, d.valores?.[c.nome] ?? 0)}{/if}</td>{/each}</tr>{/each}</tbody>
    </table></div>
  {/if}
  {#if acoes.length}<div class="rot"><div class="tit" role="heading" aria-level="3">Ações</div></div><div class="g g4">{#each acoes as c (c.nome)}{@render numero(c.rotulo, c.nome, c.tipo, c.valor)}{/each}</div>{/if}
  {#if inteiro}
    <div class="rot"><div class="tit" role="heading" aria-level="3">Eventos · Integração</div></div>
    <div class="g g6">{#each r.eventosEIntegracao as e (e.nome)}{@render numero(e.nome.startsWith("eventos") ? `Eventos ${semOGrupo(e.rotulo).toLowerCase()}` : semOGrupo(e.rotulo), e.nome, "INTEIRO", e.valor)}{/each}</div>
  {/if}
  {#if dinheiro.length}
    <div class="rot"><div class="tit" role="heading" aria-level="3">Dinheiro do mês</div><strong class="total">{emReais(r.dinheiro.total)}</strong></div>
    {#if inteiro}<div class="g g5">{#each dinheiro as c (c.nome)}{@render numero(c.rotulo, c.nome, c.tipo, c.valor)}{/each}</div>{/if}
    {#if estreita || !r.dinheiro.comprovantes.length}<div class="g g4">{@render numero("Para a Geral", "", "MOEDA", r.dinheiro.geral ?? 0)}{@render numero(r.dinheiro.naContaDaIgreja ? "No local, na conta" : "No local, fora da conta", "", "MOEDA", r.dinheiro.local ?? 0)}</div>{/if}
    {#if inteiro && r.dinheiro.comprovantes.length}<div class="g g2">{#each r.dinheiro.comprovantes as c (c.id)}<Comprovante {c} parte={c.destino === "GERAL" ? r.dinheiro.geral : r.dinheiro.local} />{/each}</div>{/if}
  {/if}
  {#if !inteiro}<div><Botao tipo="texto" onclick={() => (abriu = true)}>Ver o relatório inteiro</Botao></div>{/if}
  </div>
</Cartao>

<style>
  .corpo { display: flex; flex-direction: column; gap: 10px; }
  .rot { display: flex; align-items: center; gap: 8px; min-height: 20px; margin-top: 2px; }
  .tit { flex: 1; font-size: 12px; font-weight: 800; letter-spacing: .02em; text-transform: uppercase; color: var(--sv-suave); }
  .total { font-size: 13px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .g { display: grid; gap: 8px; }
  .g2 { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
  .g4 { grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); }
  .g5 { grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); }
  .g6 { grid-template-columns: repeat(auto-fill, minmax(78px, 1fr)); gap: 8px 6px; }
  .estreita .g:not(.g2) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .n { display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; min-width: 0; text-align: left; font-size: 12px; color: var(--sv-suave); line-height: 1.3; }
  .v { font-size: 15px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .v strong { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .v .novo, td .novo { color: var(--sv-mod); }
  s { font-size: 12.5px; color: var(--sv-suave); }
  button.n, td button { border: 1px solid transparent; background: transparent; border-radius: 8px; margin: -5px -7px; padding: 4px 6px; cursor: pointer; font-family: inherit; }
  button.n:hover, td button:hover { background: var(--sv-campo); border-color: var(--sv-campo-borda); }
  button.na { background: var(--sv-alerta-fundo); border-color: var(--sv-ouro); }
  .rolagem { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 4px 6px; text-align: right; font-variant-numeric: tabular-nums; }
  th:first-child { text-align: left; padding-left: 0; }
  thead th { font-size: 12px; color: var(--sv-suave); font-weight: 600; }
  tbody th { font-weight: 400; color: var(--sv-suave); }
  tbody tr { border-top: 1px solid var(--sv-linha); }
  td, td strong { color: var(--sv-titulo); font-weight: 600; }
  td button { margin: 0; min-height: 28px; min-width: 40px; text-align: right; font-size: 13px; color: inherit; }
  @media (max-width: 640px) { button.n { min-height: 44px; } td button { min-height: 40px; } .g4, .g5, .g6 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
