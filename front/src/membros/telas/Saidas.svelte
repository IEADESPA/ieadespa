<!-- SAÍDAS (r29-saida): a secretaria, a área e a Geral acompanham quem saiu do rol no mês; ninguém confirma. A congregação vê os nomes, a carta de cada um
     e os cargos que ficaram vagos; a área filtra as congregações dela; a Geral vê por área e abre "quem pediu". -->
<script lang="ts">
  import { mesCurto, mesLongo, dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import OQueAcontece from "../partes/OQueAcontece.svelte";
  import { ir, cuidaDoCadastro, veCargosVagos, presoNaCongregacao, nomeDaCongregacao } from "../estado.svelte";
  import { lerSaidas, recadoDeHoje, diaCurto, nomeDoMes, ultimosMeses, type ComoSaiu, type SaidaNaLista, type SaidasDoMes } from "../saidas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const agir = cuidaDoCadastro();
  const local = presoNaCongregacao();
  let dados = $state<SaidasDoMes | null>(null);
  let erro = $state("");
  let como = $state("");           // "" = todas
  let congregacao = $state("");

  let seq = 0;
  async function ler(mes: string | null = null): Promise<void> {
    const meu = ++seq;
    erro = "";
    const r = await lerSaidas(mes);
    if (meu !== seq) return;
    if (r.ok) dados = r.dados; else erro = r.mensagem;
  }
  void ler();

  const n = (v: number, um: string, varios: string): readonly [number, string] => [v, v === 1 ? um : varios];
  const numeros = $derived.by<readonly (readonly [number, string, boolean?])[]>(() => {
    if (!dados) return [];
    const q = dados.numeros;
    const saidas: readonly [number, string] = [q.total, celular ? `saídas · ${mesCurto(dados.mes)}` : `${q.total === 1 ? "saída" : "saídas"} em ${mesLongo(dados.mes)}`];
    if (local) return [saidas, [...n(dados.vagos?.length ?? 0, "cargo vago", "cargos vagos"), true]];
    const todos = [saidas, [q.aplicativo, "pelo aplicativo"] as const, [q.secretaria, "pela secretaria"] as const,
      ...(q.abandono === null ? [] : [n(q.abandono, "abandono", "abandonos")]), n(q.falecimento, "falecimento", "falecimentos")];
    return celular ? todos.slice(0, 3) : todos;
  });
  const COMO: readonly { valor: string; rotulo: string; inclui: readonly ComoSaiu[] }[] = [
    { valor: "app", rotulo: "Pelo aplicativo", inclui: ["APLICATIVO"] }, { valor: "sec", rotulo: "Pela secretaria", inclui: ["SECRETARIA"] },
    { valor: "ab", rotulo: "Abandono", inclui: ["ABANDONO"] }, { valor: "fal", rotulo: "Falecimento", inclui: ["FALECIMENTO"] }, { valor: "out", rotulo: "De outro jeito", inclui: ["OUTRA"] }];
  const opcoesComo = $derived([{ valor: "", rotulo: "Como saiu: todas" }, ...COMO.filter((c) => c.valor !== "ab" || dados?.numeros.abandono !== null)]);
  // na área, os filhos que saem junto aparecem na linha de quem os levou ("+ 2 filhos menores")
  const daArea = $derived((dados?.itens ?? []).filter((i) => i.como !== "JUNTO" && (!congregacao || i.congregacao === congregacao)
    && (!como || COMO.find((c) => c.valor === como)?.inclui.includes(i.como))));
  const congregacoes = $derived(dados?.congregacoes ?? []);
  const nomeArea = $derived(congregacoes.length && congregacoes.every((c) => c.area && c.area === congregacoes[0]?.area) ? congregacoes[0]?.area ?? "" : "");
  const opcoesCongregacao = $derived([{ valor: "", rotulo: `As ${congregacoes.length}${nomeArea ? ` da ${nomeArea}` : " congregações"}` },
    ...congregacoes.map((c) => ({ valor: c.nome, rotulo: nomeDaCongregacao(c.nome) }))]);
  const textoArea = (i: SaidaNaLista): string => i.texto.replace("carta pedida pela secretaria", "pela secretaria");
  const subArea = (i: SaidaNaLista): string => i.sub.replace(/^com (?:os? )/, "+ ").replace("+ filho menor", "+ 1 filho menor");
  const recado = $derived(dados && local ? recadoDeHoje(dados, celular) : "");
  const vazio = $derived(dados ? `Ninguém saiu do rol em ${mesLongo(dados.mes)}.` : "");
</script>

{#snippet nums()}
  <div class="nums">{#each numeros as [v, rotulo, azul] (rotulo)}<div class="num"><strong class:azul class="sv-num">{v}</strong><span>{rotulo}</span></div>{/each}</div>
{/snippet}
{#snippet pedirCarta()}
  {#if agir}<Botao tipo="linha" icone="livro" largo={celular} onclick={() => ir({ tela: "falecimento", membroId: null })}>Registrar um falecimento</Botao>
    <Botao tipo="ouro" icone="mais" largo={celular} onclick={() => ir({ tela: "pedirPorAlguem", membroId: null })}>Pedir a carta por alguém</Botao>{/if}
{/snippet}
{#snippet mes(d: SaidasDoMes)}
  <Escolha rotulo="Mês" estilo="campo" valor={d.mes} opcoes={ultimosMeses(d.hoje).map((m) => ({ valor: m, rotulo: nomeDoMes(m) }))} onescolher={(m) => void ler(m)} />
{/snippet}
<!-- o nome de quem faleceu abre a ficha guardada -->
{#snippet nomeLocal(i: SaidaNaLista)}
  {#if i.como === "FALECIMENTO"}<button type="button" class="abre" onclick={() => ir({ tela: "falecido", id: i.membroId })}><strong>{i.nome}</strong></button>{:else}<strong>{i.nome}</strong>{/if}
{/snippet}
{#snippet carta(i: SaidaNaLista)}
  {#if i.cartaId}{@const id = i.cartaId}<button type="button" class="link" aria-label="Abrir a carta de {i.nome}" onclick={() => ir({ tela: "cartaDaSaida", id })}>Carta ›</button>{:else}<span class="sem">—</span>{/if}
{/snippet}

<div class="saidas" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const d = dados}
    {#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
    {#if d.areas}
      {#if !celular}<Cabecalho titulo="Saídas da Igreja toda" sub={`ninguém confirma: a Geral acompanha por área · ${dataBr(d.hoje)}`}>{#snippet acoes()}{@render mes(d)}{/snippet}</Cabecalho>
      {:else}<div class="filtros">{@render mes(d)}</div>{/if}
      {@render nums()}
      <div class="duas">
        {#if !d.areas.length}<Estado tipo="vazio" texto={vazio} />
        {:else if celular}
          <ul class="lista">{#each d.areas as a (a.nome)}<li><span class="quem"><strong>{a.nome}</strong><small>{a.aplicativo} pelo aplicativo · {a.secretaria} pela secretaria{a.abandono === null ? "" : ` · ${a.abandono} abandono${a.abandono > 1 ? "s" : ""}`}</small></span><strong class="total sv-num">{a.total}</strong></li>{/each}</ul>
        {:else}
          {@const comAbandono = d.numeros.abandono !== null}
          <table class="tab geral"><thead><tr><th>Área</th><th>Pelo aplicativo</th><th>Pela secretaria</th>{#if comAbandono}<th>Abandono</th>{/if}<th>Falecimento</th><th>Total</th></tr></thead>
            <tbody>{#each d.areas as a (a.nome)}<tr><td class="nome">{a.nome}</td><td>{a.aplicativo}</td><td>{a.secretaria}</td>{#if comAbandono}<td>{a.abandono}</td>{/if}<td>{a.falecimento}</td><td><strong>{a.total}</strong></td></tr>{/each}</tbody></table>
        {/if}
        <div class="coluna">
          <Cartao titulo="Cartas pedidas pela secretaria">
            {#snippet direita()}<Chip tom="pendente">{d.numeros.secretaria}</Chip>{/snippet}
            <p class="nota">Quem não sabe usar o aplicativo pede na secretaria. Aqui fica quem pediu e quando: se alguém disser que não pediu, a trilha mostra.</p>
            <button type="button" class="link" onclick={() => ir({ tela: "pedidas" })}>Ver quem pediu ›</button>
          </Cartao>
          <p class="nota">O abandono é o único caso em que alguém confirma: a Geral confere, e a Câmara de liderança decide.</p>
        </div>
      </div>
    {:else if local}
      {#if !celular}
        <Cabecalho titulo={`Saídas de ${nomeDaCongregacao(congregacoes[0]?.nome ?? "")}`} sub={`pelo aplicativo, na hora; aqui você acompanha · ${dataBr(d.hoje)}`}>{#snippet acoes()}{@render pedirCarta()}{/snippet}</Cabecalho>
      {/if}
      {#if recado}<Aviso tom="info"><strong>{celular ? "Hoje:" : `Hoje, ${diaCurto(d.hoje)}:`}</strong> {recado}</Aviso>{/if}
      {@render nums()}
      <div class="duas">
        {#if !d.itens?.length}<Estado tipo="vazio" texto={vazio} />
        {:else if celular}
          <ul class="lista">{#each d.itens as i (i.membroId)}<li><span class="quem">{@render nomeLocal(i)}<small>{i.texto} · {diaCurto(i.dia)}</small></span>{#if i.cartaId}{@render carta(i)}{/if}</li>{/each}</ul>
        {:else}
          <table class="tab local"><thead><tr><th>Nome</th><th>Como saiu</th><th>Data</th><th><span class="oculto">Carta</span></th></tr></thead>
            <tbody>{#each d.itens as i (i.membroId)}<tr><td class="nome">{@render nomeLocal(i)}</td><td><span class="dupla">{i.texto}{#if i.sub}<small>{i.sub}</small>{/if}</span></td><td class="sv-num">{diaCurto(i.dia)}</td><td>{@render carta(i)}</td></tr>{/each}</tbody></table>
        {/if}
        <div class="coluna">
          {#if d.vagos?.length}
            <Cartao titulo="Ficaram vagos">
              {#snippet direita()}<Chip tom="info">{d.vagos?.length}</Chip>{/snippet}
              <OQueAcontece itens={d.vagos.map((v) => ({ icone: "maleta", texto: v.cargo }))} {celular} />
              {#if veCargosVagos()}<button type="button" class="link" onclick={() => ir({ tela: "cargosVagos" })}>Ver os cargos vagos ›</button>{/if}
            </Cartao>
          {/if}
          {#if agir}<p class="nota">A secretaria só faz alguma coisa em dois casos: quando a pessoa não sabe usar o aplicativo (você pede a carta por ela) e no abandono.</p>{/if}
          {#if celular}{@render pedirCarta()}{/if}
        </div>
      </div>
    {:else}
      {#if !celular}<Cabecalho titulo={nomeArea ? `Saídas da ${nomeArea}` : "Saídas"} sub={`a área acompanha as ${congregacoes.length} congregações; ninguém confirma · ${dataBr(d.hoje)}`} />{/if}
      {@render nums()}
      <div class="filtros">
        <Escolha rotulo="Como saiu: todas" estilo="campo" valor={como} opcoes={opcoesComo} onescolher={(v) => (como = v ?? "")} />
        <Escolha rotulo="Congregação" estilo="campo" valor={congregacao} opcoes={opcoesCongregacao} onescolher={(v) => (congregacao = v ?? "")} />
        {@render mes(d)}
        {#if !celular}<span class="vao"></span>{@render pedirCarta()}{/if}
      </div>
      {#if !daArea.length}<Estado tipo="vazio" texto={d.itens?.length ? "Ninguém com esses filtros." : vazio} />
      {:else if celular}
        <ul class="lista">{#each daArea as i (i.membroId)}<li>{@render nomeDaArea(i, `${textoArea(i)} · ${i.congregacao ?? ""} · ${diaCurto(i.dia)}`)}</li>{/each}</ul>
      {:else}
        <table class="tab area"><thead><tr><th>Nome</th><th>Congregação</th><th>Como saiu</th><th>Data</th></tr></thead>
          <tbody>{#each daArea as i (i.membroId)}<tr><td class="nome">{@render nomeDaArea(i, "")}</td><td>{i.congregacao ?? ""}</td><td><span class="dupla">{textoArea(i)}{#if i.sub}<small>{subArea(i)}</small>{/if}</span></td><td class="sv-num">{diaCurto(i.dia)}</td></tr>{/each}</tbody></table>
      {/if}
      {#if celular}{@render pedirCarta()}{/if}
    {/if}
  {/if}
</div>

<!-- na área o nome abre a carta, para imprimir de novo a que a área pediu (o desenho não tem a coluna "Carta ›"); o de quem faleceu, a ficha guardada -->
{#snippet nomeDaArea(i: SaidaNaLista, embaixo: string)}
  {@const rota = i.como === "FALECIMENTO" ? { tela: "falecido" as const, id: i.membroId } : i.cartaId ? { tela: "cartaDaSaida" as const, id: i.cartaId } : null}
  {#if rota}<button type="button" class="quem abre" onclick={() => ir(rota)}><strong>{i.nome}</strong>{#if embaixo}<small>{embaixo}</small>{/if}</button>
  {:else}<span class="quem"><strong>{i.nome}</strong>{#if embaixo}<small>{embaixo}</small>{/if}</span>{/if}
{/snippet}

<style>
  .saidas { display: flex; flex-direction: column; gap: 14px; }
  .celular.saidas { gap: 10px; }
  .nums { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
  .celular .nums { gap: 8px; }
  .num { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); background: var(--sv-sup); min-width: 0; }
  .celular .num { padding: 7px 10px; }
  .num strong { font-size: 24px; font-weight: 700; line-height: 1.2; color: var(--sv-titulo); }
  .celular .num strong { font-size: 18px; }
  .num strong.azul { color: var(--sv-mod); }
  .num span { font-size: 12.5px; color: var(--sv-suave); }
  .celular .num span { font-size: 11.5px; }
  .duas { display: grid; grid-template-columns: 2.1fr 1fr; gap: 14px; align-items: start; }
  .celular .duas { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .coluna { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .filtros { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .celular .filtros { gap: 8px; }
  .vao { flex: 1; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .tab { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  .tab th { height: 38px; padding: 0 0 0 16px; text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .tab td { height: 44px; padding: 4px 0 4px 16px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); overflow-wrap: anywhere; }
  .tab .nome, .tab .nome strong { font-weight: 600; color: var(--sv-titulo); }
  .local th:nth-child(1) { width: 32%; } .local th:nth-child(3) { width: 66px; } .local th:nth-child(4) { width: 84px; }
  .area th:nth-child(2) { width: 22%; } .area th:nth-child(3) { width: 38%; } .area th:nth-child(4) { width: 70px; }
  .geral th { padding-left: 14px; white-space: nowrap; } .geral td { padding-left: 14px; } .geral th:first-child { width: 90px; } .geral th:last-child { width: 66px; }
  .dupla { display: flex; flex-direction: column; line-height: 1.25; }
  .dupla small { font-size: 11.5px; color: var(--sv-suave); }
  .link { align-self: flex-start; min-height: 36px; padding: 0; border: 0; background: none; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; white-space: nowrap; }
  .celular .link { min-height: 44px; padding: 0 4px; align-self: center; }
  .sem { color: var(--sv-suave); }
  .lista { list-style: none; margin: 0; padding: 2px 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--sv-linha); }
  .lista li:first-child { border-top: 0; }
  .quem { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .quem small { font-size: 12px; color: var(--sv-suave); }
  .abre { width: 100%; min-height: 36px; justify-content: center; padding: 0; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
  .celular .abre { min-height: 44px; }
  .abre:hover strong { text-decoration: underline; }
  .total { font-size: 16px; color: var(--sv-titulo); }
  .oculto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
