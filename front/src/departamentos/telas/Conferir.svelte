<!-- Para conferir (r39-chancelas): a fila do que espera a área, a Geral do departamento ou a Secretaria Geral, e o relatório aberto ao lado. Quem conferiu um
     passa ao seguinte. A área vê um de cada vez e troca de congregação no alto; a Secretaria Geral aceita de uma vez os que não têm nada para olhar. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import { avisarFalha, pedir, qs } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { aceitarLote, lerRelatorio } from "../acoes";
  import { base, mes } from "../estado.svelte";
  import { diaDaSemana, quando } from "../relatorio";
  import type { Fila, ItemDaFila, RelatorioDoMes } from "../tipos";
  import Abas from "../partes/Abas.svelte";
  import Dialogo from "../partes/Dialogo.svelte";
  import EscolhaDoMes from "../partes/EscolhaDoMes.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  import ListaDaFila from "../partes/ListaDaFila.svelte";
  import Ler from "./Ler.svelte";

  let { celular, ontitulo }: { celular: boolean; ontitulo: (t: string) => void } = $props();
  const papel = $derived(base.dados?.papel ?? "VE");
  const deps = $derived(base.dados?.departamentos ?? []);
  const sigla = $derived(deps.length === 1 ? deps[0]?.sigla ?? "" : "");
  const nomeMes = $derived(mesLongo(mes.agora));
  $effect(() => { if (papel !== "AREA" || !r) ontitulo(papel === "SECRETARIA" ? `Conferir · ${nomeMes}` : `${papel === "GERAL" ? "Confirmar" : "Conferir"} · ${sigla || nomeMes}`); });

  const chaveDe = (i: { departamento: number; congregacao: number }) => `${i.departamento}/${i.congregacao}`;
  let fila = $state.raw<Fila | null>(null), erro = $state("");
  let departamento = $state<number | null>(null), area = $state<string | null>(null);
  let trocando = $state(false);   // o painel da troca, que no celular cobre a tela
  let aberto = $state(""), r = $state.raw<RelatorioDoMes | null>(null), erroDoAberto = $state("");
  // a Geral do departamento confere por área; a Secretaria Geral, tudo de uma vez
  const areas = $derived([...new Set((fila?.itens ?? []).map((i) => i.area))].map((nome) => ({ nome, n: fila?.itens.filter((i) => i.area === nome).length ?? 0 })));
  const naArea = $derived(papel === "GERAL" ? areas.find((a) => a.nome === area)?.nome ?? areas[0]?.nome ?? null : null);
  const itens = $derived((fila?.itens ?? []).filter((i) => naArea === null || i.area === naArea));

  let vez = 0;
  async function lerFila(): Promise<void> {
    erro = "";
    const x = await pedir<Fila>(`/departamentos/fila${qs({ mes: mes.agora, departamento })}`);
    if (!x.ok) { erro = x.mensagem || "Não deu para ler a fila agora."; avisarFalha(x); return; }
    fila = x.dados;
    const atual = itens.find((i) => chaveDe(i) === aberto) ?? itens[0];
    if (!atual) { aberto = ""; r = null; } else if (chaveDe(atual) !== aberto) void abrir(atual);
  }
  async function abrir(i: ItemDaFila): Promise<void> {
    const meu = ++vez;
    aberto = chaveDe(i); r = null; erroDoAberto = "";
    if (celular) document.querySelector(".conteudo")?.scrollTo({ top: 0 });
    const x = await lerRelatorio({ departamento: i.departamento, congregacao: i.congregacao, mes: mes.agora });
    if (meu !== vez) return;
    if (x.ok) r = x.dados; else { erroDoAberto = x.mensagem; avisarFalha(x); }
  }
  function escolherArea(a: string | null) { area = a; const i = itens[0]; if (i) void abrir(i); }
  // conferiu: a fila de novo; o que saiu dela dá lugar ao seguinte
  function conferiu(novo: RelatorioDoMes) { r = novo; void lerFila(); }
  void lerFila();

  let lote = $state(false), aceitando = $state(false);
  async function aceitarTodos() {
    aceitando = true;
    const x = await aceitarLote(mes.agora, departamento);
    aceitando = false; lote = false;
    if (x.ok) ponte().avisar(x.dados.mensagem); else avisarFalha(x);
    await lerFila();
  }
</script>

{#snippet oAberto(embutido: boolean)}
  {#if erroDoAberto}<Estado tipo="erro" texto={erroDoAberto} ontentar={() => { const i = itens.find((x) => chaveDe(x) === aberto); if (i) void abrir(i); }} />
  {:else if !r}<Cartao><Estado tipo="carregando" linhas={5} /></Cartao>
  {:else}{#key aberto}<Ler {r} {celular} {embutido} onmudou={conferiu} {...(papel === "AREA" ? { trocar, ontitulo } : {})} />{/key}{/if}
{/snippet}
{#snippet trocar()}
  {#if deps.length === 1}
  {@const atual = itens.find((i) => chaveDe(i) === aberto)}
  <SeletorCongregacao nivel="area" rotulo="Congregação da {atual?.area ?? 'área'}" semEscolha="Escolha a congregação" {celular} bind:aberto={trocando} atual={atual?.congregacao ?? null}
    congregacoes={itens.map((i) => ({ id: i.congregacao, nome: i.congregacaoNome, area: i.area, situacao: { tom: "pend" as const, texto: `enviado em ${quando(i.enviadoEm).slice(0, 5)}` } }))}
    onescolher={(id) => { const i = itens.find((x) => x.congregacao === id); if (i) void abrir(i); }} />
  {:else}
  <Escolha rotulo="Trocar a congregação" prefixo={itens.length > 1 ? `${itens.findIndex((i) => chaveDe(i) === aberto) + 1} de ${itens.length} · ` : ""} icone="igreja" valor={aberto} opcoes={itens.map((i) => ({ valor: chaveDe(i), rotulo: `${i.sigla} · ${i.congregacaoNome}` }))}
    onescolher={(k) => { const i = itens.find((x) => chaveDe(x) === k); if (i) void abrir(i); }} />
  {/if}
{/snippet}
{#snippet botaoDoLote()}
  {#if papel === "SECRETARIA" && fila && fila.semNadaParaOlhar > 0}<Botao icone="cadeado" largo onclick={() => (lote = true)}>{fila.semNadaParaOlhar === 1 ? "Aceitar o que não tem nada para olhar" : `Aceitar os ${fila.semNadaParaOlhar} sem nada para olhar`}</Botao>{/if}
{/snippet}
{#snippet lista(titulo: string, menos = "")}
  <Cartao {titulo}>
    {#snippet direita()}<Etiqueta tom="azul">{itens.length - (menos ? 1 : 0)}</Etiqueta>{/snippet}
    <ListaDaFila itens={itens.filter((i) => chaveDe(i) !== menos)} mes={mes.agora} {aberto} comSigla={deps.length > 1} onabrir={(i) => void abrir(i)} />
    {@render botaoDoLote()}
  </Cartao>
{/snippet}
{#snippet nada()}
  <Aviso tom="ok">{#if fila && fila.aceitos === fila.de && fila.de > 0}<strong>O mês está fechado:</strong> os {fila.de} relatórios foram aceitos.{:else}<strong>Nada espera a sua conferência agora.</strong> {papel === "AREA" ? "O relatório chega aqui assim que o local envia." : papel === "GERAL" ? "O relatório chega aqui assim que a área confere." : "O relatório chega aqui assim que a Geral do departamento confirma."}{/if}</Aviso>
{/snippet}
{#snippet titulo()}
  <Cabecalho titulo={papel === "SECRETARIA" ? `A conferência simples · ${nomeMes}` : `${papel === "GERAL" ? "Confirmar" : "Conferir"} · ${sigla ? `${sigla} · ` : ""}${nomeMes}`}
    sub="{papel === 'SECRETARIA' ? `o dinheiro e os erros, assim que a Geral confirma · até ${diaDaSemana(base.dados?.limites.secretaria ?? '')}` : papel === 'GERAL' ? `a Geral do departamento confirma ou corrige até ${diaDaSemana(base.dados?.limites.geral ?? '')}` : `a área confere e pode corrigir até ${diaDaSemana(base.dados?.limites.area ?? '')}`} · hoje, {diaDaSemana(base.dados?.hoje ?? '')}/{base.dados?.hoje.slice(0, 4)}">
    {#snippet acoes()}
      <EscolhaDoMes />
      {#if papel === "GERAL" && areas.length}<Escolha rotulo="A área" icone="mapa" valor={naArea} opcoes={areas.map((a) => ({ valor: a.nome, rotulo: `${a.nome} · ${a.n} para confirmar` }))} onescolher={escolherArea} />
      {:else if papel === "SECRETARIA"}<Escolha rotulo="Os {deps.length} · a Igreja toda" icone="mapa" limpavel valor={departamento} opcoes={deps.map((d) => ({ valor: d.id, rotulo: d.sigla }))} onescolher={(v) => { departamento = v; void lerFila(); }} />{/if}
    {/snippet}
  </Cabecalho>
{/snippet}

{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void lerFila()} />
{:else if !fila}<Estado tipo="carregando" linhas={5} />
{:else if !fila.itens.length}{#if !celular}{@render titulo()}{:else}<EscolhaDoMes />{/if}{@render nada()}
{:else if papel === "AREA"}{#if celular}{@render trocar()}{/if}{#if !celular || !trocando}{@render oAberto(false)}{/if}
{:else if celular}
  {#if papel === "GERAL"}<Abas itens={areas.map((a) => ({ chave: a.nome, rotulo: `${a.nome} · ${a.n}` }))} ativa={naArea ?? ""} onescolher={escolherArea} rotulo="As áreas" />{/if}
  {@render oAberto(false)}
  {#if itens.length > 1}{@render lista("Os outros", aberto)}{:else}{@render botaoDoLote()}{/if}
{:else}
  {@render titulo()}
  <div class="duas" class:sg={papel === "SECRETARIA"}>{@render lista(papel === "GERAL" ? naArea ?? "Para confirmar" : "Para conferir")}<div class="col">{@render oAberto(true)}</div></div>
{/if}

{#if lote && fila}
  <Dialogo titulo={fila.semNadaParaOlhar === 1 ? "Aceitar 1 relatório?" : `Aceitar ${fila.semNadaParaOlhar} relatórios?`} onfechar={() => (lote = false)}>
    <p class="nota">O dinheiro bate, os comprovantes foram conferidos e nenhum número saiu do comum. Aceitos, ninguém muda mais.</p>
    {#snippet botoes()}<Botao onclick={() => (lote = false)}>Voltar</Botao><Botao tipo="ouro" icone="cadeado" ocupado={aceitando} onclick={() => void aceitarTodos()}>Aceitar e travar</Botao>{/snippet}
  </Dialogo>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 14px; align-items: start; }
  .sg { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .nota { font-size: 13.5px; color: var(--sv-suave); line-height: 1.45; }
</style>
