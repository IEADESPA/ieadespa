<!-- O saldo de cada congregação na Geral (parte 7; rodada 26, "r26-saldo-congregacoes", opção 1, versão única; a tela da congregação é a da
     rodada 27, "r27-saldos-abertura", com o saldo de abertura como a 1ª linha do extrato e o cartão dele). Como um extrato de banco, sem mês.
     - A Geral: os 3 números da Igreja toda, "Vendo · Trocar" a área, a lista das congregações dela e, à direita, o extrato da escolhida. No celular,
       os 3 números (a conta geral e o caixa no alto, desde a #163) e a lista; tocar numa congregação abre o extrato dela, com o lado direito embaixo.
     - A área: os 3 números, a tabela com o último movimento e a observação; trocar para uma congregação abre o extrato dela.
     - A congregação: o extrato dela e o cartão do saldo de abertura (no celular, um embaixo do outro, desde a #163; a regra dele de 11/12/2026:
       toda função do notebook vai ao celular). A área, no celular, também vê os 3 números e, na lista, o último movimento e a observação.
     A Geral lança a entrada no caixa da congregação (#339: o saldo anterior ou outra, fora da folha e da divisão 60/40) e a estorna, com os mesmos
     cartões dos departamentos: no notebook, em cima do extrato; no celular, a tela inteira. Quem só vê não lança.
     O servidor confere tudo de novo; os textos estão em ../saldos.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import NoCaixa from "./despesas/NoCaixa.svelte";
  import EstornarNoCentro from "../partes/EstornarNoCentro.svelte";
  import LancarNoCentro from "../partes/LancarNoCentro.svelte";
  import { CARTOES, lerComprovanteDoMovimento, rascunhoNovo } from "../departamentos";
  import { barra, nivelDaTesouraria, soVeOFinanceiro } from "../estado.svelte";
  import type { ExtratoCongregacao, ItemSaldo, LinhaExtrato, NumeroSaldo, PainelSaldos, SaldosArea, SaldosGeral } from "../tipos";
  import { diaComSemana, emReais } from "../lancamentos";
  import { chaveDaLinha, comElaTexto, destaqueDaLinha, dividirLista, horaAgora, lerExtrato, lerSaldos, linhaDeBaixo, linhasDoCartao, saldoTexto, subDaLista, subDoTitulo, textoDoResto, tomDaLinha, valorDaLinha } from "../saldos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const nivel = nivelDaTesouraria();
  const AJUDA_EXTRATO = "Entra o Pix na conta geral e a espécie entregue. Quando a Geral confere um repasse, sai só a parte da Geral dele: o resto já é da congregação. Se faltar, a congregação cobre com a espécie. O que ficou com ela em cada repasse é só informação: não entra neste saldo. A despesa comum (paga pela Geral ou reposta) também sai daqui; a fixa sai do repasse, antes de dividir.";
  // a despesa comum paga pela Geral (ou reposta) sai daqui desde a #137 (a rodada 38: no menu, "Caixa da congregação"; a linha "despesa" do extrato)
  let painel = $state.raw<PainelSaldos | null>(null);
  let extrato = $state.raw<ExtratoCongregacao | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let areaId = $state<number | null>(null);
  /** a congregação do lado direito (a Geral, no notebook) */
  let escolhida = $state<number | null>(null);
  /** a congregação aberta sozinha (o celular da Geral e da área; a área que trocou para uma) */
  let aberta = $state<number | null>(null);
  let seletorAberto = $state(false);
  /** a lista inteira (quem tocou em "+ 6 congregações da Área 2, …") */
  let todas = $state(false);
  let pedido = 0;
  // #339: a Geral lança a entrada no caixa da congregação e a estorna (o Conselho Fiscal não abre esta tela; quem só vê, não lança)
  const soVe = soVeOFinanceiro();
  const lanca = nivel === "geral" && !soVe;
  let rascunho = $state(rascunhoNovo());
  let lancando = $state(false);
  let estornando = $state.raw<LinhaExtrato | null>(null);
  const comCartao = $derived(lanca && (lancando || estornando !== null) && !!extrato?.centro);

  const geral = $derived(painel?.nivel === "geral" ? (painel as SaldosGeral) : null);
  const area = $derived(painel?.nivel === "area" ? (painel as SaldosArea) : null);
  const local = $derived(painel?.nivel === "local" ? painel.congregacao : null);
  const congregacoes = $derived<readonly CongregacaoDoSeletor[]>(geral?.congregacoes ?? area?.congregacoes ?? (local ? [{ id: local.id, nome: local.nome, area: local.area }] : []));
  const areaNome = $derived(geral ? (geral.areas.find((a) => a.id === geral.area)?.nome ?? "") : (congregacoes[0]?.area ?? null));
  const hoje = $derived(painel?.hoje ?? "");
  /** a lista do r26: 6 à vista e o resto numa linha (a que precisa de atenção sempre à vista) */
  const dividida = $derived.by(() => {
    const l = geral?.lista ?? area?.lista ?? [];
    return todas ? { vistas: l, resto: null } : dividirLista(l);
  });

  // a barra do alto (o celular) e o passo a mais do caminho: quem abriu uma congregação volta para a lista
  $effect(() => {
    barra.tituloCelular = nivel === "local" ? "Caixa da congregação" : "Saldo das congregações";
    barra.passo = celular && comCartao ? { rotulo: estornando ? "Estornar" : "Lançar", voltar: fecharCartao }
      : aberta !== null && extrato ? { rotulo: extrato.nome, voltar: () => fechar() } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerSaldos(nivel === "geral" ? areaId : null);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    painel = r.dados;
    if (r.dados.nivel === "local") { extrato = r.dados.congregacao; return; }
    if (r.dados.nivel === "geral") {
      areaId = r.dados.area;
      const lista = r.dados.lista;
      if (escolhida === null || !lista.some((x) => x.id === escolhida)) escolhida = lista[0]?.id ?? null;
      if (!celular && escolhida !== null && aberta === null) await abrirExtrato(escolhida, n);
    }
  }
  async function abrirExtrato(id: number, n = ++pedido): Promise<void> {
    if (extrato?.id !== id) fecharCartao();
    const r = await lerExtrato(id);
    if (n !== pedido) return;
    if (!r.ok) { avisarFalha(r); return; }
    extrato = r.dados.congregacao;
  }
  function fecharCartao(): void {
    lancando = false;
    estornando = null;
  }
  function abrirLancar(): void {
    rascunho = rascunhoNovo(hoje);
    estornando = null;
    lancando = true;
  }
  /** depois de lançar ou de estornar: os números, a lista e o extrato de novo */
  async function gravou(): Promise<void> {
    const id = extrato?.id ?? null;
    fecharCartao();
    await carregar();
    if (id !== null && (celular || escolhida !== id)) await abrirExtrato(id);
  }
  async function verComprovante(id: number): Promise<void> {
    const r = await lerComprovanteDoMovimento(id, CARTOES.congregacoes.base);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
  // ao abrir: lê
  $effect(() => { untrack(() => void carregar()); });

  /** a Geral escolhe na lista (o lado direito); no celular, abre o extrato sozinho */
  function verNaLista(id: number): void {
    if (celular || nivel === "area") { void abrir(id); return; }
    escolhida = id;
    void abrirExtrato(id);
  }
  async function abrir(id: number): Promise<void> {
    aberta = id;
    extrato = null;
    await abrirExtrato(id);
  }
  function fechar(): void {
    aberta = null;
    if (nivel === "geral" && !celular && escolhida !== null) void abrirExtrato(escolhida); else extrato = null;
  }
  /** o seletor: a Geral troca a área (a da congregação escolhida); a área abre uma congregação ou volta para a lista */
  function escolher(id: number | null): void {
    seletorAberto = false;
    if (nivel === "area") { if (id === null) fechar(); else void abrir(id); return; }
    if (nivel !== "geral" || id === null || !geral) return;
    const c = geral.congregacoes.find((x) => x.id === id);
    const a = geral.areas.find((x) => x.nome === (c?.area ?? "Sem área"));
    escolhida = id;
    aberta = celular ? id : null;
    if (a && a.id !== geral.area) { areaId = a.id; todas = false; void carregar().then(() => { if (celular) void abrirExtrato(id); }); }
    else void abrirExtrato(id);
  }
</script>

{#snippet seletor()}
  <SeletorCongregacao {nivel} rotulo={nivel === "local" ? "A sua congregação" : "Vendo"} {congregacoes} atual={nivel === "local" ? (local?.id ?? null) : nivel === "area" ? aberta : null}
    {celular} bind:aberto={seletorAberto} semEscolha={nivel === "geral" ? (areaNome || "Escolha a área") : `As ${congregacoes.length} da ${areaNome ?? "área"}`}
    onescolher={escolher} />
{/snippet}

{#snippet linhaDoResto()}
  {#if dividida.resto}<button type="button" class="resto" onclick={() => (todas = true)}>{textoDoResto(dividida.resto, areaNome)}</button>{/if}
{/snippet}

{#snippet ajuda(forte: string, resto: string)}
  <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>{forte}</strong> {resto}</p></div>
{/snippet}

{#snippet numeros3(itens: readonly NumeroSaldo[])}
  <div class="numeros">
    {#each itens as x (x.rotulo)}
      <section class="numero" aria-label={x.rotulo}><span class="rot">{x.rotulo}</span><strong class={x.tom}>{saldoTexto(x.valor)}</strong><span class="sub">{x.sub}</span></section>
    {/each}
  </div>
{/snippet}

{#snippet duasCaixas(e: ExtratoCongregacao, nosso: boolean, curto: boolean)}
  <div class="caixas">
    <section class="cx geral-cx" aria-label={nosso ? "É nosso, na Geral" : "É dela, na Geral"}>
      <span class="rot"><Icone nome="banco" tam={15} traco={2} />{nosso ? "É nosso, na Geral" : "É dela, na Geral"}</span>
      <strong class:verm={e.naGeral < 0}>{saldoTexto(e.naGeral)}</strong><span class="sub">{curto ? "a Geral não gasta" : "a Geral não pode gastar"}</span>
    </section>
    <section class="cx ela-cx" aria-label="A entregar à Geral">
      <span class="rot"><Icone nome="dinheiro" tam={15} traco={2} />A entregar à Geral</span>
      <strong class:verm={e.comEla < 0}>{comElaTexto(e.comEla)}</strong><span class="sub">{curto ? "espécie, sem recibo" : "espécie lançada, ainda sem recibo"}</span>
    </section>
  </div>
{/snippet}

<!-- o que a Geral faz na linha da entrada que ela lançou (#339): abrir o comprovante e estornar -->
{#snippet acoes(l: LinhaExtrato)}
  {#if l.movimento?.arquivo}{" · "}<button type="button" class="link" onclick={() => void verComprovante(l.movimento?.id ?? 0)}>comprovante</button>{/if}{#if lanca && l.movimento?.estornavel && extrato?.centro?.ativo}{" · "}<button
    type="button" class="link" onclick={() => (estornando = l)}>estornar</button>{/if}
{/snippet}
{#snippet botaoLancar(e: ExtratoCongregacao)}
  {#if lanca && e.centro?.ativo && !comCartao}<button type="button" class="contorno" onclick={abrirLancar}><Icone nome="mais" tam={16} traco={2.2} />Lançar uma entrada</button>{/if}
{/snippet}
{#snippet cartao(e: ExtratoCongregacao)}
  {#if estornando?.movimento}
    <EstornarNoCentro {celular} conjunto="congregacoes" nome={e.nome} saldo={e.naGeral} onestornar={gravou} onmudou={() => abrirExtrato(e.id)} oncancelar={fecharCartao}
      linha={{ id: estornando.movimento.id, dia: estornando.de, tipo: "ENTRADA", titulo: estornando.titulo, sub: estornando.detalhe, valor: estornando.valor }} />
  {:else if e.centro}
    <LancarNoCentro {celular} conjunto="congregacoes" centro={{ id: e.centro.id, nome: e.nome }} {hoje} anterior={e.centro.anterior} bind:rascunho onlancar={gravou} oncancelar={fecharCartao} />
  {/if}
{/snippet}

<!-- o extrato no lado direito da Geral: o que aconteceu (com o dia embaixo), o que entrou ou saiu e o saldo -->
{#snippet extratoGeral(e: ExtratoCongregacao)}
  <section class="cartao extrato" aria-label={`O extrato de ${e.nome}`}>
    <div class="ex-cab"><h2>{e.nome}</h2><span>o extrato, sem mês</span></div>
    <div class="ex-caixas">{@render duasCaixas(e, false, false)}{@render botaoLancar(e)}</div>
    <div class="tab" role="table" aria-label="O que aconteceu">
      <div class="fila g cab" role="row"><span role="columnheader">O que aconteceu</span><span role="columnheader" class="dir">Entrou/saiu</span><span role="columnheader" class="dir">Saldo</span></div>
      {#each e.linhas as l (chaveDaLinha(l))}
        <div class="fila g {destaqueDaLinha(l)}" class:riscada={l.movimento?.estornado} role="row">
          <span role="cell" class="oq"><span class="t">{l.titulo}</span><span class="s">{linhaDeBaixo(l, "geral")}{@render acoes(l)}</span></span>
          <span role="cell" class="dir val {tomDaLinha(l)}">{valorDaLinha(l)}</span>
          <span role="cell" class="dir val">{saldoTexto(l.saldo)}</span>
        </div>
      {:else}<p class="vazio">Nenhum movimento ainda.</p>{/each}
    </div>
  </section>
{/snippet}

<!-- o extrato da congregação (o r27): no notebook, a tabela com a coluna do dia; no celular, a lista com o dia embaixo -->
{#snippet extratoLocal(e: ExtratoCongregacao, nosso: boolean)}
  {#if celular}
    {@render duasCaixas(e, nosso, true)}
    <section class="cartao extrato" aria-label={`O extrato de ${e.nome}`}>
      <div class="ex-cab"><h2>{e.nome} · o extrato</h2></div>
      {#each e.linhas as l (chaveDaLinha(l))}
        <div class="lc-ex {destaqueDaLinha(l)}" class:riscada={l.movimento?.estornado}>
          <span class="oq"><span class="t">{l.titulo}</span><span class="s">{linhaDeBaixo(l, "local")}{@render acoes(l)}</span></span>
          <span class="val {tomDaLinha(l)}">{valorDaLinha(l)}</span>
        </div>
      {:else}<p class="vazio">Nenhum movimento ainda.</p>{/each}
    </section>
  {:else}
    <section class="cartao extrato" aria-label={`O extrato de ${e.nome}`}>
      <div class="ex-cab"><h2>O extrato de {e.nome} na Geral</h2><span>{e.abertura ? "começa no saldo anterior" : "sem mês"}</span></div>
      <div class="ex-caixas">{@render duasCaixas(e, nosso, false)}</div>
      <div class="tab" role="table" aria-label="O que aconteceu">
        <div class="fila l cab" role="row"><span role="columnheader">Dia</span><span role="columnheader">O que aconteceu</span><span role="columnheader" class="dir">Entrou / saiu</span><span role="columnheader" class="dir">Saldo</span></div>
        {#each e.linhas as l (chaveDaLinha(l))}
          <div class="fila l {destaqueDaLinha(l)}" class:riscada={l.movimento?.estornado} role="row">
            <span role="cell" class="dia">{l.dia}</span>
            <span role="cell" class="oq"><span class="t">{l.titulo}</span><span class="s">{linhaDeBaixo(l, "tabela")}</span></span>
            <span role="cell" class="dir val {tomDaLinha(l)}">{valorDaLinha(l)}</span>
            <span role="cell" class="dir val">{saldoTexto(l.saldo)}</span>
          </div>
        {:else}<p class="vazio">Nenhum movimento ainda.</p>{/each}
      </div>
    </section>
  {/if}
{/snippet}

<!-- o cartão do saldo de abertura (o r27, a tela da congregação no notebook) -->
{#snippet cartaoAbertura(e: ExtratoCongregacao)}
  {@const a = e.abertura}
  <section class="cartao abertura" aria-label={`O saldo anterior de ${e.nome}`}>
    <div class="ab-cab"><h2>O saldo anterior de {e.nome}</h2>{#if a}<span class="etiqueta {a.tom}">{a.etiqueta}</span>{/if}</div>
    {#if a}<strong class="grande" class:verm={a.valor < 0}>{saldoTexto(a.valor)}</strong>{/if}
    {#each linhasDoCartao(a) as [rot, v] (rot)}<div class="lin"><span>{rot}</span><span class="v">{v}</span></div>{/each}
    <p class="nota">{a?.situacao === "VALE" ? "É a 1ª linha do extrato." : "Não vale: não entra no extrato."} Dali para a frente, entra o Pix e a espécie; quando a Geral confere um repasse, sai só a parte da Geral.</p>
  </section>
{/snippet}

<!-- o lado direito da congregação: o cartão do saldo de abertura (o r27) ou, antes dele, a ajuda do extrato (o r26) -->
{#snippet ladoDireito(e: ExtratoCongregacao)}
  {#if e.abertura}{@render cartaoAbertura(e)}{:else}{@render ajuda("Como um extrato de banco, sem mês.", AJUDA_EXTRATO)}{/if}
{/snippet}

<!-- a lista das congregações: a tabela da Geral (no notebook) e a lista do celular -->
{#snippet listaGeral(lista: readonly ItemSaldo[])}
  <section class="cartao lista" aria-label="As congregações">
    <div class="fila lg cab" role="row"><span>Congregação</span><span class="dir">Na Geral</span><span class="dir">A entregar</span><span></span></div>
    {#each lista as x (x.id)}
      <button type="button" class="fila lg linha" class:sel={x.id === escolhida} aria-current={x.id === escolhida ? "true" : undefined} onclick={() => verNaLista(x.id)}>
        <span class="oq"><span class="t">{x.nome}</span><span class="s" class:falta={x.falta}>{x.sub}</span></span>
        <span class="dir val" class:verm={x.naGeral < 0}>{saldoTexto(x.naGeral)}</span>
        <span class="dir val" class:zero={!x.comEla} class:verm={x.comEla < 0}>{comElaTexto(x.comEla)}</span>
        <Icone nome="seta" tam={15} traco={2} />
      </button>
    {:else}<p class="vazio">Nenhuma congregação nesta área.</p>{/each}
    {@render linhaDoResto()}
  </section>
{/snippet}
{#snippet listaCelular(lista: readonly ItemSaldo[])}
  <section class="cartao lista-cel" aria-label="As congregações">
    {#each lista as x (x.id)}
      <button type="button" class="lc" onclick={() => void abrir(x.id)}>
        <span class="oq"><span class="t">{x.nome}</span><span class="s" class:falta={x.falta}>{subDaLista(x)}</span>
          {#if nivel === "area"}<span class="s">{x.ultimo}{#if x.obs && !x.falta}{" · "}{x.obs}{/if}</span>{/if}</span>
        <span class="val" class:verm={x.naGeral < 0}>{saldoTexto(x.naGeral)}</span>
      </button>
    {:else}<p class="vazio">Nenhuma congregação.</p>{/each}
    {@render linhaDoResto()}
  </section>
{/snippet}

<div class="saldos" class:cel={celular}>
  {#if carregando && !painel}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !painel}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if painel}
    {#if local}
      <!-- a congregação -->
      {#snippet oExtrato()}{@render extratoLocal(local, true)}{/snippet}
      {#snippet aoLado()}{@render ladoDireito(local)}{/snippet}
      {#if !celular}
        <header class="cab-pag">
          <div class="textos"><h1>O caixa de {local.nome}</h1><p>o saldo dos comprovantes na Geral, antes do repasse, como um extrato de banco · {diaComSemana(hoje)}</p></div>
          {@render seletor()}
        </header>
      {/if}
      {#if local.despesas}<NoCaixa {celular} congregacao={local.nome} despesas={local.despesas} esquerda={oExtrato} direita={aoLado} />{/if}
    {:else if aberta !== null}
      <!-- uma congregação aberta sozinha (o celular; a área que trocou para uma) -->
      {#if !celular}
        <header class="cab-pag">
          <div class="textos"><h1>Quanto {extrato?.nome ?? ""} tem na Geral</h1><p>{subDoTitulo({ nivel: "local", hoje, hora: horaAgora(), comAbertura: !!extrato?.abertura })}</p></div>
          {@render seletor()}
        </header>
      {/if}
      {#if extrato}
        {#if celular && comCartao}{@render cartao(extrato)}
        {:else if celular}{@render extratoLocal(extrato, false)}{@render botaoLancar(extrato)}{@render ladoDireito(extrato)}{:else}<div class="dois l">{@render extratoLocal(extrato, false)}{@render ladoDireito(extrato)}</div>{/if}
      {:else}<Estado tipo="carregando" linhas={3} />{/if}
    {:else if geral}
      {#if celular}
        <div class="caixas">
          <section class="cx geral-cx toda"><span class="rot"><Icone nome="banco" tam={15} traco={2} />{geral.numeros[0]?.rotulo ?? ""}</span><strong class:verm={(geral.numeros[0]?.valor ?? 0) < 0}>{saldoTexto(geral.numeros[0]?.valor ?? 0)}</strong><span class="sub">{geral.numeros[0]?.sub ?? ""}</span></section>
          <section class="cx geral-cx"><span class="rot"><Icone nome="banco" tam={15} traco={2} />Das congregações</span><strong>{emReais(geral.numeros[1]?.valor ?? 0)}</strong><span class="sub">a Geral não gasta</span></section>
          <section class="cx geral-cx"><span class="rot"><Icone nome="dinheiro" tam={15} traco={2} />Da Geral</span><strong class:verm={(geral.numeros[2]?.valor ?? 0) < 0}>{saldoTexto(geral.numeros[2]?.valor ?? 0)}</strong><span class="sub">pode usar</span></section>
        </div>
        {@render seletor()}
        {#if !seletorAberto}{@render listaCelular(dividida.vistas)}{/if}
      {:else}
        <header class="cab-pag">
          <div class="textos"><h1>Quanto cada congregação tem na Geral</h1><p>{subDoTitulo({ nivel: "geral", hoje, hora: horaAgora() })}</p></div>
          {@render seletor()}
        </header>
        {@render numeros3(geral.numeros)}
        <div class="dois g">
          <div class="pilha">
            {@render listaGeral(dividida.vistas)}
            {@render ajuda("Como um extrato de banco, sem mês.", AJUDA_EXTRATO)}
          </div>
          {#if extrato}<div class="pilha">{#if comCartao}{@render cartao(extrato)}{/if}{@render extratoGeral(extrato)}</div>{/if}
        </div>
      {/if}
    {:else if area}
      {#if celular}
        {@render seletor()}
        {#if !seletorAberto}
          {@render numeros3(area.numeros)}
          {@render ajuda("Como um extrato, sem mês.", "Repasse conferido: sai só a parte da Geral; o resto é da congregação.")}
          {@render listaCelular(dividida.vistas)}
        {/if}
      {:else}
        <header class="cab-pag">
          <div class="textos"><h1>Quanto cada congregação tem na Geral</h1><p>{subDoTitulo({ nivel: "area", hoje, area: areaNome })}</p></div>
          {@render seletor()}
        </header>
        {@render numeros3(area.numeros)}
        <section class="cartao tabela-area" aria-label="As congregações da área">
          <div class="fila a cab" role="row"><span>Congregação</span><span class="dir">Na Geral</span><span class="dir">A entregar</span><span>Último movimento</span><span>Observação</span></div>
          {#each dividida.vistas as x (x.id)}
            <div class="fila a" role="row">
              <span class="t">{x.nome}</span>
              <span class="dir val" class:verm={x.naGeral < 0}>{saldoTexto(x.naGeral)}</span>
              <span class="dir val" class:zero={!x.comEla} class:verm={x.comEla < 0}>{comElaTexto(x.comEla)}</span>
              <span class="mov">{x.ultimo}</span>
              <span class="obs" class:falta={x.falta}>{x.obs || "—"}</span>
            </div>
          {:else}<p class="vazio">Nenhuma congregação na área.</p>{/each}
          {@render linhaDoResto()}
        </section>
        {@render ajuda("Como um extrato de banco, sem mês.", AJUDA_EXTRATO)}
      {/if}
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .saldos { display: flex; flex-direction: column; gap: 12px; }
  .saldos.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .vazio { padding: 14px; font-size: 13px; color: var(--sv-suave); }
  /* os 3 números (o r26Num) */
  .numeros { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 14px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12.5px; color: var(--sv-suave); }
  .numero strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .numero .sub { font-size: 12px; color: var(--sv-suave); }
  .verde { color: #166534 !important; }
  .verm { color: #B91C1C !important; }
  :global(html[data-tema="escuro"]) .verde { color: #86EFAC !important; }
  :global(html[data-tema="escuro"]) .verm { color: #FCA5A5 !important; }
  /* as duas caixas do extrato (o r20Contas) */
  .caixas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .cel .caixas { gap: 8px; }
  .cx.toda { grid-column: 1 / -1; }
  /* os 3 números no celular (#163): o primeiro na largura inteira, os outros dois lado a lado */
  .cel .numeros { grid-template-columns: 1fr 1fr; gap: 8px; }
  .cel .numero:first-child { grid-column: 1 / -1; }
  .cel .numero { padding: 9px 12px; min-width: 0; }
  .cx { border-radius: 12px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .cx .rot { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .cx strong { font-size: 20px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .cx strong { font-size: 19px; }
  .cx .sub { font-size: 11.5px; color: var(--sv-suave); }
  .geral-cx { background: #DDF3EF; }
  .ela-cx { background: #FFF4D1; }
  :global(html[data-tema="escuro"]) .geral-cx { background: #0F3D3A; }
  :global(html[data-tema="escuro"]) .ela-cx { background: #3A2E0B; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.g { grid-template-columns: 1fr 1.08fr; }
  .dois.l { grid-template-columns: 1.44fr 1fr; }
  /* as tabelas */
  .fila { display: grid; gap: 10px; padding: 0 14px; min-height: 40px; align-items: center; border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); }
  .fila.cab { min-height: 32px; border-top: 0; background: var(--sv-fundo); font-size: 12px; font-weight: 700; color: var(--sv-suave); }
  .fila.lg { grid-template-columns: minmax(0, 1fr) 108px 92px 16px; }
  .fila.g { grid-template-columns: minmax(0, 1fr) 96px 104px; min-height: 31px; }
  .fila.l { grid-template-columns: 74px minmax(0, 1fr) 96px 104px; min-height: 40px; }
  .fila.a { grid-template-columns: minmax(150px, 1fr) 110px 100px minmax(0, 1.75fr) minmax(0, 1.15fr); min-height: 43px; }
  .linha { width: 100%; border-left: 0; border-right: 0; border-bottom: 0; background: transparent; text-align: left; min-height: 47px; }
  .linha:hover { background: var(--sv-fundo); }
  .linha.sel { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .linha:focus-visible, .lc:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .linha :global(svg) { color: var(--sv-suave); }
  .fila.rel, .lc-ex.rel { background: var(--sv-mod-fundo); }
  .fila.abr, .lc-ex.abr { background: #EEF4FF; }
  :global(html[data-tema="escuro"]) .fila.abr, :global(html[data-tema="escuro"]) .lc-ex.abr { background: #13294A; }
  .oq { min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .oq .t, .fila .t { font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rel .oq .t { white-space: normal; text-wrap: balance; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .s.falta, .obs.falta { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .s.falta, :global(html[data-tema="escuro"]) .obs.falta { color: #FCA5A5; }
  .dia { font-size: 13px; color: var(--sv-texto); }
  .dir { text-align: right; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; }
  .val.entra { color: #166534; }
  .val.sai { color: #B91C1C; }
  .val.zero { color: var(--sv-suave); }
  :global(html[data-tema="escuro"]) .val.entra { color: #86EFAC; }
  :global(html[data-tema="escuro"]) .val.sai { color: #FCA5A5; }
  .mov, .obs { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* o extrato */
  .ex-cab { display: flex; align-items: baseline; gap: 8px; padding: 11px 14px 8px; }
  .ex-cab h2 { flex: 1; }
  .ex-cab span { font-size: 12px; color: var(--sv-suave); }
  .ex-caixas { padding: 0 14px 10px; display: flex; flex-direction: column; gap: 10px; }
  /* a linha de baixo quebra: "ficou com ela R$ 2.700,00" (#354) não pode sumir em reticências */
  .extrato .fila:not(.cab), .extrato .lc-ex { padding-top: 5px; padding-bottom: 5px; }
  .extrato .oq .s { white-space: normal; text-wrap: pretty; }
  .riscada .t, .riscada .val:not(.dir:last-child) { text-decoration: line-through; color: var(--sv-suave); }
  .link { border: 0; background: none; padding: 0; color: var(--sv-link); font-size: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13.5px;
    font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .link:focus-visible, .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .lc-ex { display: flex; align-items: center; gap: 10px; min-height: 50px; padding: 0 12px; border-top: 1px solid var(--sv-linha); }
  .lc-ex .oq { flex: 1; }
  .lc-ex .oq .t { white-space: normal; }
  /* o cartão do saldo de abertura */
  .abertura { padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; }
  .ab-cab { display: flex; align-items: center; gap: 8px; }
  .ab-cab h2 { flex: 1; }
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .etiqueta.verde { background: #DCFCE7; color: #166534 !important; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.verm { background: #FEE2E2; color: #B91C1C !important; }
  .grande { font-size: 24px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .lin { display: flex; align-items: center; gap: 10px; min-height: 33px; border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); }
  .lin span:first-child { flex: 1; min-width: 0; }
  .lin .v { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60%; }
  /* no celular (#163), o nome do comprovante quebra em vez de sumir */
  .cel .lin { padding: 5px 0; }
  .cel .lin .v { white-space: normal; overflow-wrap: anywhere; text-align: right; }
  .nota { font-size: 12.5px; color: var(--sv-texto); line-height: 1.45; padding-top: 4px; }
  /* a lista do celular */
  .lista-cel { padding: 0 12px; }
  .lc { display: flex; align-items: center; gap: 10px; min-height: 53px; width: 100%; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; padding: 0; }
  .lc:first-child { border-top: 0; }
  .lc .oq { flex: 1; }
  .lc .t { font-size: 14px; }
  .lc .s { font-size: 12px; white-space: normal; }
  .lc .val { font-size: 14px; }
  /* a linha do resto ("+ 6 congregações da Área 2, …"): toca e mostra todas */
  .resto { display: block; width: 100%; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; padding: 8px 14px 9px;
    font-size: 12.5px; color: var(--sv-suave); line-height: 1.35; }
  .resto:hover { color: var(--sv-texto); background: var(--sv-fundo); }
  .resto:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .lista-cel .resto { padding: 8px 0 9px; }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
</style>
