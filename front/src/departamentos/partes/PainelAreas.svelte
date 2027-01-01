<!-- O painel de um departamento na Igreja toda, por área (r39-painel, "daniel" e "sguma"): a Geral do departamento vê o dinheiro e o limite dela; a
     Secretaria Geral e o Presidente trocam de departamento nas pílulas. Toque numa área para ver as congregações dela. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import { mesLongo } from "../../comum/formato";
  import { emReais } from "../../financeiro/lancamentos";
  import { base, ir, nav } from "../estado.svelte";
  import { gente, marca, passosDoLimite, passosDoMes } from "../painel";
  import { dia, diaDaSemana } from "../relatorio";
  import type { PainelDoMes } from "../tipos";
  import Abas from "./Abas.svelte";
  import Caminho from "./Caminho.svelte";
  import EscolhaDoMes from "./EscolhaDoMes.svelte";
  import Etiqueta from "./Etiqueta.svelte";
  import Faixa from "./Faixa.svelte";
  import Numeros from "./Numeros.svelte";
  import Progresso from "./Progresso.svelte";

  let { d, celular }: { d: PainelDoMes; celular: boolean } = $props();
  const dep = $derived(d.departamentos[0]), sigla = $derived(dep?.sigla ?? ""), n = $derived(d.numeros), congs = $derived(d.congregacoes.length), areas = $derived(d.porArea);
  const doDepartamento = $derived(d.papel === "GERAL"), todos = $derived(base.dados?.departamentos ?? []);
  const quantas = (area: number) => d.congregacoes.filter((c) => c.areaId === area).length;
  const abrir = (area: number) => ir({ tela: "painel", departamento: dep?.id ?? 0, area });
  // trocar de departamento não empilha: o "voltar" volta aos 8
  const trocar = (id: number) => { nav.rota = { tela: "painel", departamento: id }; };
  const pior = $derived([...areas].sort((a, b) => b.naoComecaram - a.naoComecaram)[0]);
</script>

{#if !celular}
  <Cabecalho titulo={doDepartamento ? `A ${sigla} na Igreja toda · ${mesLongo(d.mes)}` : `${sigla} · ${d.papel === "SECRETARIA" ? "a Igreja toda" : "as áreas"} · ${mesLongo(d.mes)}`}
    sub="{doDepartamento ? `as ${congs} congregações, por área` : dep?.tipo === 'SECRETARIA' ? `uma das ${todos.filter((x) => x.tipo === 'SECRETARIA').length} secretarias` : `um dos ${todos.filter((x) => x.tipo === 'DEPARTAMENTO').length} departamentos`} · hoje, {diaDaSemana(d.hoje)}/{d.hoje.slice(0, 4)}">
    {#snippet acoes()}
      {#if todos.length > 1}<Botao icone="voltar" onclick={() => ir({ tela: "painel" }, true)}>Os {todos.length}</Botao>
        <Escolha rotulo="O departamento" icone="mapa" valor={dep?.id ?? null} opcoes={todos.map((x) => ({ valor: x.id, rotulo: x.sigla }))} onescolher={(v) => { if (v) trocar(v); }} />{/if}
      <EscolhaDoMes />
    {/snippet}
  </Cabecalho>
{/if}
{#if todos.length > 1}<Abas rotulo="Os {todos.length}" itens={todos.map((x) => ({ chave: x.id, rotulo: celular ? marca(x.sigla) : x.sigla, ...(celular ? { nota: x.sigla } : {}) }))} ativa={dep?.id ?? 0} onescolher={trocar} cabem={celular ? 4 : 0} />{/if}
<Numeros {celular} itens={[
  { rotulo: "Enviados", valor: `${n.enviados} de ${n.de}`, nota: `nas ${areas.length} áreas` },
  { rotulo: "Em rascunho", valor: String(n.rascunhos), tom: n.rascunhos ? "ouro" : "" },
  { rotulo: "Não começaram", valor: String(n.naoComecaram), nota: n.semLider ? `${n.semLider} sem líder local` : "", tom: n.naoComecaram ? "verm" : "" },
  doDepartamento || d.pessoas === null ? { rotulo: "Para a Geral", valor: emReais(n.paraGeral), nota: n.enviados === 1 ? "no enviado" : `nos ${n.enviados} enviados` } : { rotulo: gente(sigla), valor: d.pessoas.toLocaleString("pt-BR"), nota: `do cadastro, nas ${congs}` }]} />

{#if celular}
  <ul class="lista">
    {#each areas as a (a.id)}<li><button type="button" onclick={() => abrir(a.id)}><span class="tx"><strong>{a.nome}</strong><small>{a.enviados} de {a.de} enviados · {a.naoComecaram} não começaram</small></span>{#if doDepartamento}<Etiqueta tom="azul">{emReais(a.paraGeral)}</Etiqueta>{:else}<span class="ver">Ver</span>{/if}</button></li>{/each}
  </ul>
  {#if doDepartamento}<Cartao titulo="O seu limite">{#snippet direita()}<Etiqueta tom="ouro">até {dia(d.limites.geral)}</Etiqueta>{/snippet}<p class="nota">Assim que a área confere, o senhor confirma ou corrige; não precisa esperar.</p></Cartao>{/if}
{:else}
  <div class:duas={doDepartamento}>
    <div class="col">
      <div class="quadro">
        <table>
          <thead><tr><th scope="col">Área</th><th scope="col" class="n">Congregações</th><th scope="col" class:n={doDepartamento}>Enviados</th><th scope="col" class="n">Rascunho</th><th scope="col" class="n">Não começaram</th><th scope="col" class="n">{#if doDepartamento}Para a Geral{:else}<span class="sv-escondido">Abrir</span>{/if}</th></tr></thead>
          <tbody>
            {#each areas as a (a.id)}
              <tr onclick={() => abrir(a.id)}>
                <th scope="row">{#if doDepartamento}<button type="button" class="nome" onclick={(e) => { e.stopPropagation(); abrir(a.id); }}>{a.nome}</button>{:else}{a.nome}{/if}</th><td class="n">{quantas(a.id)}</td>
                {#if doDepartamento}<td class="n">{a.enviados}</td>{:else}<td class="barra"><Progresso n={a.enviados} de={a.de} texto="" /></td>{/if}
                <td class="n">{a.rascunhos}</td><td class="n" class:verm={a.naoComecaram > 0}>{a.naoComecaram}</td>
                <td class="n">{#if doDepartamento}{emReais(a.paraGeral)}{:else}<button type="button" class="ver" aria-label="Ver as congregações da {a.nome}" onclick={(e) => { e.stopPropagation(); abrir(a.id); }}>Ver as congregações</button>{/if}</td>
              </tr>
            {/each}
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td class="n">{congs}</td><td class:n={doDepartamento}>{doDepartamento ? n.enviados : `${n.enviados} de ${n.de}`}</td><td class="n">{n.rascunhos}</td><td class="n">{n.naoComecaram}</td><td class="n">{doDepartamento ? emReais(n.paraGeral) : ""}</td></tr></tfoot>
        </table>
      </div>
      {#if doDepartamento}<Aviso>{pior && pior.naoComecaram ? `Quem mais falta: ${pior.nome} (${pior.naoComecaram})${n.semLider ? ` e as congregações sem líder local da ${sigla}` : ""}. ` : ""}Toque numa área para ver as congregações dela.</Aviso>{/if}
    </div>
    {#if doDepartamento}
      <div class="col">
        <Cartao titulo="O seu limite">{#snippet direita()}<Etiqueta tom="ouro">até {dia(d.limites.geral)}</Etiqueta>{/snippet}<Caminho passos={passosDoLimite(d)} /></Cartao>
        <Aviso>O dinheiro de cada relatório só entra na {sigla} (Geral) depois que a Tesouraria Geral confere o comprovante.</Aviso>
      </div>
    {/if}
  </div>
  {#if !doDepartamento}<Faixa passos={passosDoMes(d)} />{/if}
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .quadro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; color: var(--sv-texto); }
  th, td { padding: 8px 14px; text-align: left; height: 42px; }
  thead th { height: 35px; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  tbody tr { border-top: 1px solid var(--sv-linha); cursor: pointer; }
  @media (hover: hover) { tbody tr:hover { background: var(--sv-fundo); } }
  tbody th { font-weight: 600; color: var(--sv-titulo); }
  tfoot tr { border-top: 1px solid var(--sv-borda); background: var(--sv-fundo); }
  tfoot th, tfoot td { font-weight: 800; color: var(--sv-titulo); }
  .n { text-align: right; font-variant-numeric: tabular-nums; }
  .barra { width: 200px; }
  .verm { color: var(--sv-atr); font-weight: 700; }
  .nome, .ver { border: 0; background: transparent; padding: 0; cursor: pointer; font-weight: 600; color: var(--sv-titulo); }
  .ver { color: var(--sv-link); font-size: 13px; font-weight: 700; flex: none; }
  .lista { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista button { width: 100%; min-height: 52px; border: 0; padding: 6px 0; background: transparent; text-align: left; cursor: pointer; display: flex; align-items: center; gap: 8px; }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .tx strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); }
  .tx small, .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
</style>
