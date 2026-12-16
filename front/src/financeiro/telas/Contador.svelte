<!-- Para o contador (parte 13, issue #129; rodada 21, "r21-contador", versão única: o ano numa linha e, ao mandar, o resumo; com as respostas dele
     de 08/12/2026).
     - A Tesouraria Geral: o ano numa linha (os 12 meses pelo fechamento do Conselho Fiscal e os 3 marcos: o pacote, a ECD e a ECF), o pacote do
       ano (o que está pronto até o mês; o que ainda não está no sistema), o escritório (ela cadastra e troca), o ano passado (ela anota o dia da
       ECD, da ECF e das demonstrações) e o botão de mandar, que abre o resumo: a prévia do resultado do período, o que vai no pacote e "Mandar ao
       contador", que baixa a planilha e anota "mandado em dd/mm por fulano" (sem e-mail: ela mesma manda ao escritório). "Baixar o que já está
       pronto" baixa a planilha sem anotar nada.
     - A área: o que falta de cada congregação no ano (o seletor e a linha abrem uma); a congregação: o que falta dela. Só o que o sistema guarda
       (os relatórios e os repasses); as notas das despesas, a conta e os bens dizem "ainda não no sistema" (a #137).
     No celular, o que o notebook tem, empilhado (a regra dele de 11/12, #163: toda função do notebook vai ao celular): o ano no alto; na Geral,
     depois de mandar, o baixar, o escritório e o ano passado; o resumo com as abas em pílulas. Os textos e a planilha estão em
     ../contador.ts; o servidor monta os números. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Campo from "../../comum/Campo.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import { barra, soVeOFinanceiro } from "../estado.svelte";
  import { ABA_DO_RESULTADO, ABAS_DO_RESUMO, AVISO_DO_RESUMO, abaAindaNao, anotarEntrega, anotarMandado, avisoDasCongregacoes, baixarPlanilha, barraDoMes, botaoMandar,
    ehDaGeral, etiquetaDoPacote, guardarEscritorio, ITENS_DO_PACOTE, lerContador, lerPacote, lerResumo, linhaDaArea, linhasDaCongregacao, linhasDoAnoPassado, mandadoTexto,
    marcosDoAno, notaDaArea, notaDosRefeitos, ordemDaArea, subDaDemonstracao, subDoAno, subDoPacote, subDoResumo, textoDoEscritorio, tituloDaFalta, tituloDoAno, tituloDoResultadoCelular,
    totalDoResultado, type TomDoContador } from "../contador";
  import { emReais } from "../lancamentos";
  import type { AnoDoContador, ContadorDaGeral, ContadorDasCongregacoes, ItemEntregue, ResultadoDoPeriodo, ResumoDoContador, SituacaoDoPacote } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const VISIVEIS = 6;

  let dados = $state.raw<ContadorDaGeral | ContadorDasCongregacoes | null>(null);
  let resumo = $state.raw<ResumoDoContador | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let aviso = $state<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  let ano = $state<number | null>(null);
  let congregacao = $state<number | null>(null);
  let seletorAberto = $state(false);
  let todas = $state(false);
  let aba = $state(ABA_DO_RESULTADO);
  /** quem só vê o Financeiro (#142) acompanha o ano e baixa o que está pronto: não manda ao contador nem anota */
  const soVe = soVeOFinanceiro();
  let ocupado = $state<"" | "baixar" | "mandar" | "resumo" | "escritorio" | "anotar">("");
  let editandoEscritorio = $state(false);
  let campoEscritorio = $state("");
  let campoContador = $state("");
  let erroEscritorio = $state("");
  let anotando = $state<ItemEntregue | null>(null);
  let diaAnotado = $state("");
  let erroAnotar = $state("");
  /** a situação de cada congregação no seletor da área (da última lista inteira) */
  let situacoes = $state.raw<ReadonlyMap<number, CongregacaoDoSeletor["situacao"]>>(new Map());
  let pedido = 0;

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerContador({ ano, congregacao });
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    dados = r.dados;
    if (!ehDaGeral(r.dados) && r.dados.nivel === "area" && !r.dados.umaSo) {
      situacoes = new Map(r.dados.congregacoes.map((x) => [x.id, x.pendentes.length ? { texto: `${x.pendentes.length} sem fechar`, tom: "pend" as const } : { texto: "em dia", tom: "ok" as const }]));
    }
  }
  $effect(() => { untrack(() => void carregar()); });

  function escolherAno(v: number | null): void {
    if (v === null || v === ano) return;
    ano = v;
    resumo = null;
    void carregar();
  }
  function escolherCongregacao(id: number | null): void {
    seletorAberto = false;
    congregacao = id;
    todas = false;
    void carregar();
  }

  $effect(() => {
    const r = resumo, d = dados;
    // o resumo não muda o caminho do alto (o desenho): volta-se pelo "Voltar"
    if (r) barra.passo = null;
    else if (d && !ehDaGeral(d) && d.nivel === "area" && d.umaSo) barra.passo = { rotulo: d.congregacoes[0]?.nome ?? "", voltar: () => escolherCongregacao(null) };
    else barra.passo = null;
  });
  $effect(() => () => { barra.passo = null; });

  // ---- a Geral: o resumo, a planilha e mandar ----
  async function abrirResumo(): Promise<void> {
    if (!dados || ocupado) return;
    ocupado = "resumo";
    aviso = null;
    const r = await lerResumo(dados.ano);
    ocupado = "";
    if (!r.ok) { aviso = { tipo: "erro", texto: r.mensagem }; return; }
    aba = ABA_DO_RESULTADO;
    resumo = r.dados;
    const conteudo = document.querySelector(".conteudo");
    if (conteudo) conteudo.scrollTop = 0;
  }
  /** baixa a planilha do pacote; mandando, anota "mandado em dd/mm por fulano" depois de baixar */
  async function baixar(mandando: boolean): Promise<void> {
    if (!dados || ocupado) return;
    ocupado = mandando ? "mandar" : "baixar";
    aviso = null;
    const p = await lerPacote(dados.ano);
    if (!p.ok) { ocupado = ""; aviso = { tipo: "erro", texto: p.mensagem }; return; }
    const b = baixarPlanilha(p.dados);
    if (!b.ok) { ocupado = ""; aviso = { tipo: "erro", texto: b.motivo }; return; }
    if (!mandando) { ocupado = ""; aviso = { tipo: "ok", texto: "A planilha do que já está pronto foi baixada. Ela não conta como mandada ao contador." }; return; }
    const m = await anotarMandado(p.dados.ano);
    ocupado = "";
    if (!m.ok) { aviso = { tipo: "erro", texto: `A planilha foi baixada, mas não deu para anotar o envio: ${m.mensagem}` }; return; }
    aviso = { tipo: "ok", texto: `Pacote ${mandadoTexto(m.dados.entrega)}. A planilha foi baixada: mande-a ao escritório.` };
    resumo = null;
    await carregar();
  }

  // ---- a Geral: o escritório e o ano passado ----
  function editarEscritorio(): void {
    const e = dados && ehDaGeral(dados) ? dados.escritorio : null;
    campoEscritorio = e?.escritorio ?? "";
    campoContador = e?.contador ?? "";
    erroEscritorio = "";
    editandoEscritorio = true;
  }
  async function salvarEscritorio(ev: SubmitEvent): Promise<void> {
    ev.preventDefault();
    if (ocupado) return;
    if (campoEscritorio.trim().length < 2) { erroEscritorio = "Escreva o nome do escritório (de 2 a 120 letras)."; return; }
    ocupado = "escritorio";
    const r = await guardarEscritorio({ escritorio: campoEscritorio, contador: campoContador });
    ocupado = "";
    if (!r.ok) { erroEscritorio = r.mensagem; return; }
    editandoEscritorio = false;
    aviso = { tipo: "ok", texto: `Escritório guardado: ${r.dados.escritorio.escritorio}.` };
    await carregar();
  }
  function abrirAnotar(item: ItemEntregue): void {
    anotando = item;
    diaAnotado = "";
    erroAnotar = "";
  }
  async function salvarAnotacao(ev: SubmitEvent): Promise<void> {
    ev.preventDefault();
    if (!dados || !ehDaGeral(dados) || !anotando || ocupado) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(diaAnotado)) { erroAnotar = "Escolha o dia."; return; }
    ocupado = "anotar";
    const r = await anotarEntrega({ ano: dados.anoPassado.ano, item: anotando, dia: diaAnotado });
    ocupado = "";
    if (!r.ok) { erroAnotar = r.mensagem; return; }
    anotando = null;
    await carregar();
  }

  const anos = $derived(dados ? dados.anos.map((a) => ({ valor: a, rotulo: `Ano de ${a}` })) : []);
</script>

{#snippet etiqueta(texto: string, tom: TomDoContador)}
  <span class="etiqueta {tom || 'cinza'}">{texto}</span>
{/snippet}

{#snippet escolhaAno(d: AnoDoContador)}
  <Escolha rotulo="O ano" opcoes={anos} valor={d.ano} icone="calendario" estilo="campo" larga={celular} onescolher={escolherAno} />
{/snippet}

{#snippet baixarPronto(d: ContadorDaGeral)}
  <button type="button" class="contorno" class:larga={celular} disabled={!d.ateMes || !!ocupado} aria-busy={ocupado === "baixar"} title={d.ateMes ? undefined : "Nenhum mês fechado ainda"}
    onclick={() => void baixar(false)}><Icone nome="doc" tam={17} traco={2} />Baixar o que já está pronto</button>
{/snippet}

{#snippet itensDoPacote(d: AnoDoContador & { pacote: SituacaoDoPacote }, vai: boolean)}
  {#each ITENS_DO_PACOTE as it (it.chave)}
    {@const x = d.pacote.itens.find((y) => y.chave === it.chave)}
    {#if x}
      {@const et = etiquetaDoPacote(x, d, celular)}
      <div class="item" class:vai><span class="tile"><Icone nome={it.icone} tam={13} traco={1.9} /></span><span class="rot">{it.rotulo}</span>{@render etiqueta(et.texto, et.tom)}</div>
    {/if}
  {/each}
{/snippet}

{#snippet anoGeral(d: ContadorDaGeral)}
  {@const bm = botaoMandar(d)}
  {@const linhaDoAno = marcosDoAno(d, celular)}
  {#if !celular}
    <header class="cab-pag">
      <div class="textos"><h1>O que o contador precisa</h1><p>{subDoAno(d)}</p></div>
      <div class="acoes">{@render escolhaAno(d)}{@render baixarPronto(d)}</div>
    </header>
  {:else}
    {@render escolhaAno(d)}
  {/if}
  <section class="cartao linha-ano" aria-label={tituloDoAno(d)}>
    <div class="c-cab"><h2>{tituloDoAno(d)}</h2>{#if !celular}<span class="c-sub">o verde é o mês fechado pelo Conselho Fiscal</span>{/if}</div>
    <ol class="meses">
      {#each d.meses as m (m.mes)}
        {@const b = barraDoMes(m)}
        <li class="mes" aria-label={b.leitura}><span class="barra {m.estado}">{#if b.visto && !celular}<Icone nome="check" tam={13} traco={3} />{/if}</span><span class="curto" aria-hidden="true">{b.curto}</span></li>
      {/each}
    </ol>
    <div class="marcos">
      {#each linhaDoAno as mc (mc.titulo)}
        <div class="marco {mc.tom}"><span class="dia">{mc.dia}</span><strong>{mc.titulo}</strong>{#if mc.sub}<span class="sub">{mc.sub}</span>{/if}</div>
      {/each}
    </div>
  </section>
  {#snippet pacoteDoAno()}
    <section class="cartao lista-pac" aria-label="O pacote de {d.ano}">
      <div class="c-cab"><h2>O pacote de {d.ano}</h2>{#if !celular}<span class="c-sub">{subDoPacote(d)}</span>{/if}</div>
      {@render itensDoPacote(d, false)}
    </section>
  {/snippet}
  {#snippet mandar()}
    <div class="mandar" class:empilhado={celular}>
      <button type="button" class="ouro" class:grande={celular} disabled={!bm.ativo || !!ocupado} aria-busy={ocupado === "resumo"} onclick={() => void abrirResumo()}>
        <Icone nome="envelope" tam={18} traco={2.2} />{bm.texto}</button>
      <span class="nota-mandar">{bm.nota}</span>
    </div>
  {/snippet}
  {#snippet escritorioEPassado()}
    {@const esc = textoDoEscritorio(d.escritorio)}
    {#if soVe}
      <div class="escritorio" class:vazio-esc={!esc.cadastrado}>{@render escritorioTexto(esc)}</div>
    {:else if editandoEscritorio}
      <form class="cartao form-esc" aria-label="O escritório de contabilidade" onsubmit={(ev) => void salvarEscritorio(ev)}>
        <div class="c-cab"><h2>O escritório de contabilidade</h2></div>
        <Campo rotulo="Escritório" obrigatorio valor={campoEscritorio} oninput={(v) => { campoEscritorio = v; erroEscritorio = ""; }} maxlength={120} erro={erroEscritorio || undefined} />
        <Campo rotulo="Contador" opcional valor={campoContador} oninput={(v) => (campoContador = v)} maxlength={120} />
        <div class="botoes">
          <button type="button" class="contorno" onclick={() => (editandoEscritorio = false)}>Cancelar</button>
          <button type="submit" class="ouro" disabled={ocupado === "escritorio"} aria-busy={ocupado === "escritorio"}><Icone nome="check" tam={18} traco={2.2} />Guardar</button>
        </div>
      </form>
    {:else}
      <button type="button" class="escritorio" class:vazio-esc={!esc.cadastrado} aria-label={esc.cadastrado ? `Trocar o escritório: ${esc.titulo}` : "Cadastrar o escritório de contabilidade"} onclick={editarEscritorio}>{@render escritorioTexto(esc)}</button>
    {/if}
    <section class="cartao passado" aria-label="O ano passado ({d.anoPassado.ano})">
      <div class="c-cab"><h2>O ano passado ({d.anoPassado.ano})</h2></div>
      {#each linhasDoAnoPassado(d.anoPassado) as l (l.item)}
        <div class="lin-passado">
          {#if l.feito}<span class="ic-ok"><Icone nome="check" tam={16} traco={2.6} /></span>{:else}<span class="ic-falta" aria-hidden="true"></span>{/if}
          <span class="rot">{l.rotulo}</span>
          {#if l.anotavel && !soVe}<button type="button" class="link" onclick={() => abrirAnotar(l.item)} aria-label="Anotar: {l.rotulo}">{l.texto} ›</button>
          {:else}<span class="quando">{l.texto}</span>{/if}
        </div>
        {#if anotando === l.item}
          <form class="anotar" onsubmit={(ev) => void salvarAnotacao(ev)}>
            <Campo rotulo="O dia" tipo="date" obrigatorio valor={diaAnotado} oninput={(v) => { diaAnotado = v; erroAnotar = ""; }} erro={erroAnotar || undefined} />
            <div class="botoes">
              <button type="button" class="contorno" onclick={() => (anotando = null)}>Cancelar</button>
              <button type="submit" class="ouro" disabled={ocupado === "anotar"} aria-busy={ocupado === "anotar"}><Icone nome="check" tam={18} traco={2.2} />Anotar</button>
            </div>
          </form>
        {/if}
      {/each}
    </section>
  {/snippet}
  {#if celular}
    {@render pacoteDoAno()}
    {#if !soVe}{@render mandar()}{/if}
    {@render baixarPronto(d)}
    {@render escritorioEPassado()}
  {:else}
    <div class="dois">
      {@render pacoteDoAno()}
      <div class="pilha">
        {@render escritorioEPassado()}
        {#if !soVe}{@render mandar()}{/if}
      </div>
    </div>
  {/if}
{/snippet}

{#snippet escritorioTexto(esc: ReturnType<typeof textoDoEscritorio>)}
  <span class="tile grande"><Icone nome="maleta" tam={18} traco={1.9} /></span>
  <span class="oq"><span class="t">{esc.titulo}</span><span class="s">{esc.sub}</span></span>
  {@render etiqueta(esc.etiqueta, esc.cadastrado ? "azul" : "")}
{/snippet}

{#snippet linhaDoResultado(rotulo: string, valor: number)}
  <div class="res"><span class="r">{rotulo}</span><span class="v">{emReais(valor)}</span></div>
{/snippet}

{#snippet demonstracao(r: ResultadoDoPeriodo)}
  {@const t = totalDoResultado(r)}
  <div class="cab-grupo">RECEITAS</div>
  {#each r.receitas as x (x.rotulo)}{@render linhaDoResultado(x.rotulo, x.valor)}{:else}<p class="peq">Nenhuma receita nos meses fechados.</p>{/each}
  <div class="cab-grupo">DESPESAS</div>
  {#each r.despesas as x (x.rotulo)}{@render linhaDoResultado(x.rotulo, x.valor)}{:else}<p class="peq">Nenhuma despesa nos meses fechados.</p>{/each}
  <div class="res total"><span class="r">{t.rotulo}</span><span class="v">{t.valor}</span></div>
{/snippet}

{#snippet refeitos(r: ResumoDoContador)}
  {@const nota = notaDosRefeitos(r)}
  {#if nota}<p class="peq refeito">{nota}</p>{/if}
{/snippet}

{#snippet resumoVista(r: ResumoDoContador)}
  {@const aindaNao = aba !== ABA_DO_RESULTADO}
  {#snippet abasResumo()}
    <nav class={celular ? "abas-cel" : "abas"} aria-label="As demonstrações">
      {#each ABAS_DO_RESUMO as rot, i (rot)}
        <button type="button" class:ativa={aba === i} aria-current={aba === i ? "page" : undefined} onclick={() => (aba = i)}>{rot}</button>
      {/each}
    </nav>
  {/snippet}
  {#snippet botoes()}
    <div class="botoes-res">
      <button type="button" class="contorno voltar" onclick={() => (resumo = null)}><Icone nome="voltar" tam={17} traco={2.2} />Voltar</button>
      {#if !soVe}<button type="button" class="ouro mandar-ja" disabled={!!ocupado} aria-busy={ocupado === "mandar"} onclick={() => void baixar(true)}><Icone nome="envelope" tam={18} traco={2.2} />Mandar ao contador</button>{/if}
    </div>
  {/snippet}
  {#snippet avisoResumo()}
    <div class="aviso-info alerta"><Icone nome="alerta" tam={17} traco={2} /><p><strong>{AVISO_DO_RESUMO.forte}</strong> {AVISO_DO_RESUMO.texto}</p></div>
  {/snippet}
  {#if celular}
    {@render abasResumo()}
    <section class="cartao bloco-res" aria-label={tituloDoResultadoCelular(r)}>
      {#if aindaNao}<p class="ainda">{abaAindaNao(ABAS_DO_RESUMO[aba] ?? "")}</p>
      {:else}<div class="c-cab"><h2>{tituloDoResultadoCelular(r)}</h2></div>{@render demonstracao(r.resultado)}{@render refeitos(r)}{/if}
    </section>
    {@render avisoResumo()}
    {@render botoes()}
  {:else}
    <header class="cab-pag">
      <div class="textos"><h1>Mandar o pacote ao contador</h1><p>{subDoResumo(r)}</p></div>
    </header>
    {@render abasResumo()}
    <div class="dois resumo">
      <section class="cartao tabela-res" aria-label={ABAS_DO_RESUMO[aba]}>
        {#if aindaNao}<p class="ainda">{abaAindaNao(ABAS_DO_RESUMO[aba] ?? "")}</p>
        {:else}
          <div class="cab-tab"><h2>Demonstração do resultado do período</h2><span class="c-sub">{subDaDemonstracao(r)}</span></div>
          {@render demonstracao(r.resultado)}{@render refeitos(r)}
        {/if}
      </section>
      <div class="pilha">
        <section class="cartao lista-pac vai-no" aria-label="Vai no pacote">
          <div class="c-cab"><h2>Vai no pacote</h2><span class="c-sub">{r.ateMes} de 12 meses</span></div>
          {@render itensDoPacote(r, true)}
        </section>
        {@render avisoResumo()}
        {@render botoes()}
      </div>
    </div>
  {/if}
{/snippet}

{#snippet seletor(d: ContadorDasCongregacoes)}
  {#if d.nivel === "local"}
    {@const c = d.congregacoes[0]}
    {#if c}<SeletorCongregacao nivel="local" rotulo="A sua congregação" congregacoes={[{ id: c.id, nome: c.nome, area: c.area }]} atual={c.id} semEscolha={c.nome} {celular} bind:aberto={seletorAberto} onescolher={() => (seletorAberto = false)} />{/if}
  {:else}
    <SeletorCongregacao nivel="area" rotulo="Vendo" congregacoes={d.todas.map((x) => ({ ...x, situacao: situacoes.get(x.id) }))} atual={d.umaSo ? (d.congregacoes[0]?.id ?? null) : null}
      semEscolha={`As ${d.total} da ${d.area ?? "área"}`} {celular} bind:aberto={seletorAberto} onescolher={escolherCongregacao} />
  {/if}
{/snippet}

{#snippet congregacoesVista(d: ContadorDasCongregacoes)}
  {@const uma = d.nivel === "local" || d.umaSo ? (d.congregacoes[0] ?? null) : null}
  {@const av = avisoDasCongregacoes(uma ? "local" : "area", uma?.nome ?? null)}
  {#if !celular}
    <header class="cab-pag">
      <div class="textos"><h1>O que o contador precisa</h1><p>{subDoAno(d, uma ? uma.nome : d.area)}</p></div>
      <div class="acoes">{@render escolhaAno(d)}{@render seletor(d)}</div>
    </header>
  {:else}
    {@render escolhaAno(d)}
    {#if d.nivel === "area"}{@render seletor(d)}{/if}
  {/if}
  {#if !(celular && seletorAberto)}
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>{av.forte}</strong> {av.texto}</p></div>
    {#if uma}
      <section class="cartao faltas" aria-label={tituloDaFalta(d.ano, "local", uma.nome)}>
        <div class="c-cab"><h2>{tituloDaFalta(d.ano, "local", uma.nome)}</h2></div>
        {#each linhasDaCongregacao(uma, d.ano) as l (l.titulo)}
          <div class="falta"><span class="ic {l.icone}"><Icone nome={l.icone} tam={18} traco={l.icone === "check" ? 2.6 : 2.2} /></span><span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}</span></span></div>
        {/each}
      </section>
    {:else}
      {@const ordem = ordemDaArea(d.congregacoes)}
      {@const vistas = todas ? ordem : ordem.slice(0, VISIVEIS)}
      <section class="cartao faltas" aria-label={tituloDaFalta(d.ano, "area", d.area)}>
        <div class="c-cab"><h2>{tituloDaFalta(d.ano, "area", d.area)}</h2></div>
        {#each vistas as c (c.id)}
          {@const l = linhaDaArea(c)}
          <button type="button" class="falta botao-falta" onclick={() => escolherCongregacao(c.id)}>
            <span class="ic {l.pend ? 'alerta' : 'check'}"><Icone nome={l.pend ? "alerta" : "check"} tam={18} traco={l.pend ? 2.2 : 2.6} /></span>
            <span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}</span></span>
            {#if l.pend}<span class="ver">Ver ›</span>{/if}
          </button>
        {:else}<p class="vazio">Nenhuma congregação no seu alcance.</p>{/each}
      </section>
      {#if !todas && ordem.length > VISIVEIS}
        <button type="button" class="ver-mais" onclick={() => (todas = true)}>+ {ordem.length - VISIVEIS} {ordem.length - VISIVEIS === 1 ? "congregação" : "congregações"} da {d.area ?? "área"}</button>
      {/if}
      <p class="nota">{notaDaArea}</p>
    {/if}
  {/if}
{/snippet}

<div class="contador" class:cel={celular}>
  {#if aviso}
    <div class={aviso.tipo === "ok" ? "aviso-ok" : "aviso-erro"} role={aviso.tipo === "ok" ? "status" : "alert"}>
      <Icone nome={aviso.tipo === "ok" ? "check" : "alerta"} tam={17} traco={2.2} /><p>{aviso.texto}</p>
      <button type="button" class="fechar-aviso" aria-label="Fechar o aviso" onclick={() => (aviso = null)}><Icone nome="fechar" tam={15} traco={2.2} /></button>
    </div>
  {/if}
  {#if resumo}
    {@render resumoVista(resumo)}
  {:else if dados}
    {#if ehDaGeral(dados)}{@render anoGeral(dados)}{:else}{@render congregacoesVista(dados)}{/if}
  {:else if falha}
    <Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if !carregando}
    <p class="vazio">Nada para mostrar.</p>
  {:else}
    <Estado tipo="carregando" linhas={4} />
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .contador { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .dois.resumo { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; min-width: 0; }
  .c-cab { display: flex; align-items: baseline; gap: 8px; }
  .c-sub { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .vazio, .peq { font-size: 13px; color: var(--sv-suave); line-height: 1.4; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  /* as etiquetas */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .etiqueta.verde { background: #DDF3EF; color: #0F766E; }
  .etiqueta.azul { background: #E3ECFD; color: #1D4ED8; }
  .etiqueta.cinza { background: #EEF1F5; color: #5B6575; font-weight: 600; }
  :global(html[data-tema="escuro"]) .etiqueta.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .etiqueta.azul { background: #13294A; color: #93C5FD; }
  :global(html[data-tema="escuro"]) .etiqueta.cinza { background: #1E2A3B; color: #A9B4C4; }
  /* o ano numa linha */
  .linha-ano { padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
  .cel .linha-ano { padding: 10px 12px; gap: 8px; }
  .meses { list-style: none; margin: 0; padding: 0; display: flex; gap: 6px; }
  .cel .meses { gap: 3px; }
  .mes { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .barra { width: 100%; height: 26px; border-radius: 6px; display: flex; align-items: center; justify-content: center; color: #FFFFFF; box-shadow: inset 0 0 0 1px var(--sv-campo-borda); }
  .cel .barra { height: 18px; }
  .barra.fechado { background: #166534; box-shadow: none; }
  .barra.agora { background: #FFB800; box-shadow: none; }
  .barra.aberto { background: #FFF4D1; box-shadow: inset 0 0 0 1px #FFB800; }
  :global(html[data-tema="escuro"]) .barra.fechado { background: #86EFAC; color: #0B1F3A; }
  :global(html[data-tema="escuro"]) .barra.aberto { background: #3A2E0B; }
  .curto { font-size: 11.5px; color: var(--sv-suave); }
  .cel .curto { font-size: 10.5px; }
  .marcos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding-top: 4px; }
  .cel .marcos { grid-template-columns: 1fr; gap: 6px; }
  .marco { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding-left: 10px; border-left: 3px solid var(--fin-forte); }
  .marco.azul { border-left-color: #1D4ED8; }
  .marco .dia { font-size: 11.5px; font-weight: 700; color: var(--fin-forte); white-space: nowrap; }
  .marco.azul .dia { color: #1D4ED8; }
  :global(html[data-tema="escuro"]) .marco.azul { border-left-color: #93C5FD; }
  :global(html[data-tema="escuro"]) .marco.azul .dia { color: #93C5FD; }
  .marco strong { font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .marco .sub { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* o pacote */
  .lista-pac { padding: 12px 16px; display: flex; flex-direction: column; }
  .cel .lista-pac { padding: 8px 13px; }
  .lista-pac .c-cab { padding-bottom: 6px; }
  .item { display: flex; align-items: center; gap: 10px; min-height: 38px; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .c-cab + .item { border-top: 0; }
  .cel .item { min-height: 36px; }
  .item.vai { min-height: 33px; }
  .item .rot { flex: 1; min-width: 0; color: var(--sv-titulo); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile { width: 24px; height: 24px; border-radius: 7px; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; flex: none; }
  .tile.grande { width: 34px; height: 34px; border-radius: 10px; }
  /* o escritório */
  .escritorio { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); width: 100%; text-align: left; }
  .escritorio:hover { border-color: var(--sv-campo-borda); }
  .escritorio.vazio-esc { border-style: dashed; border-color: var(--sv-campo-borda); }
  .cel .escritorio .oq .s { white-space: normal; }
  .oq { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; }
  .oq .t { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .oq .s { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .form-esc { padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
  .botoes { display: flex; gap: 10px; justify-content: flex-end; }
  /* o ano passado */
  .passado { padding: 12px 16px; display: flex; flex-direction: column; }
  .passado .c-cab { padding-bottom: 4px; }
  .lin-passado { display: flex; align-items: center; gap: 10px; min-height: 36px; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .c-cab + .lin-passado { border-top: 0; }
  .lin-passado .rot { flex: 1; min-width: 0; color: var(--sv-titulo); font-weight: 600; }
  .lin-passado .quando { color: var(--sv-suave); white-space: nowrap; }
  .ic-ok { color: #166534; display: flex; }
  :global(html[data-tema="escuro"]) .ic-ok { color: #86EFAC; }
  .ic-falta { width: 14px; height: 14px; margin: 0 1px; border-radius: 7px; border: 1.5px dashed var(--sv-campo-borda); flex: none; }
  .link { border: 0; background: transparent; padding: 0; font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .anotar { display: flex; flex-direction: column; gap: 8px; padding: 4px 0 10px; }
  /* mandar */
  .mandar { display: flex; align-items: center; gap: 10px; }
  .mandar.empilhado { flex-direction: column; align-items: stretch; gap: 4px; }
  .nota-mandar { font-size: 12px; color: var(--sv-suave); line-height: 1.35; }
  /* o resumo */
  .abas { display: flex; gap: 24px; border-bottom: 1px solid var(--sv-borda); }
  .abas button { border: 0; background: transparent; padding: 0 2px 10px; font-size: 14.5px; font-weight: 500; color: var(--sv-suave); white-space: nowrap; }
  .abas button.ativa { font-weight: 700; color: var(--sv-titulo); box-shadow: inset 0 -3px 0 #FFB800; }
  .abas-cel { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; flex: none; margin-right: -14px; }
  .abas-cel::-webkit-scrollbar { display: none; }
  .abas-cel button { flex: none; height: 34px; padding: 0 14px; border-radius: 17px; border: 1px solid var(--sv-borda); background: transparent; font-size: 13.5px; font-weight: 600;
    color: var(--sv-texto); white-space: nowrap; }
  .abas-cel button.ativa { background: var(--fin-forte); border-color: var(--fin-forte); color: var(--fin-forte-texto); font-weight: 700; }
  .tabela-res { overflow: hidden; display: flex; flex-direction: column; }
  .cab-tab { display: flex; align-items: baseline; gap: 8px; padding: 10px 14px 4px; }
  .cab-tab .c-sub { white-space: normal; text-align: right; }
  .cab-grupo { padding: 8px 14px 3px; font-size: 11.5px; font-weight: 700; letter-spacing: .06em; color: var(--sv-suave); }
  .res { display: flex; align-items: center; gap: 10px; min-height: 31px; padding: 0 14px; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .res .r { flex: 1; min-width: 0; color: var(--sv-texto); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .res .v { font-variant-numeric: tabular-nums; color: var(--sv-titulo); font-weight: 600; white-space: nowrap; }
  .res.total { min-height: 36px; border-top: 2px solid var(--sv-borda); font-size: 13.5px; font-weight: 800; }
  .res.total .r, .res.total .v { color: var(--sv-titulo); font-weight: 800; }
  .tabela-res .peq { padding: 4px 14px 6px; }
  /* #159: o mês refeito no novo fechamento de um mês reaberto */
  .refeito { color: #8A5A00; font-weight: 600; margin-top: 6px; }
  :global(html[data-tema="escuro"]) .refeito { color: #FFC933; }
  .bloco-res { padding: 8px 13px; display: flex; flex-direction: column; }
  .bloco-res .cab-grupo { padding: 6px 0 2px; }
  .bloco-res .res { padding: 0; min-height: 30px; }
  .bloco-res .res.total { min-height: 34px; }
  .ainda { padding: 14px 16px; font-size: 13px; color: var(--sv-suave); line-height: 1.45; }
  .bloco-res .ainda { padding: 6px 0; }
  .vai-no { padding: 10px 16px; }
  .cel .vai-no { padding: 8px 13px; }
  .botoes-res { display: flex; gap: 10px; }
  .botoes-res .voltar { flex: 1; height: 42px; }
  .botoes-res .mandar-ja { flex: 1.6; height: 42px; }
  .cel .botoes-res .voltar, .cel .botoes-res .mandar-ja { height: 44px; }
  /* o que falta (a congregação e a área) */
  /* o cartão do desenho (m9Cartao): 10 px entre o título e cada linha */
  .faltas { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
  .falta { display: flex; align-items: center; gap: 10px; min-height: 50px; border-top: 1px solid var(--sv-linha); }
  .cel .falta { min-height: 48px; }
  .c-cab + .falta { border-top: 0; }
  .botao-falta { border: 0; border-top: 1px solid var(--sv-linha); background: transparent; width: 100%; text-align: left; padding: 0; }
  .c-cab + .botao-falta { border-top: 0; }
  .botao-falta:hover .t { color: var(--sv-link); }
  .falta .oq .t { font-weight: 600; }
  .ic { display: flex; flex: none; }
  .ic.check { color: #166534; }
  .ic.alerta { color: #B45309; }
  .ic.calendario { color: #1D4ED8; }
  :global(html[data-tema="escuro"]) .ic.check { color: #86EFAC; }
  :global(html[data-tema="escuro"]) .ic.alerta { color: #FCD34D; }
  :global(html[data-tema="escuro"]) .ic.calendario { color: #93C5FD; }
  .ver { font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .ver-mais { border: 0; background: transparent; padding: 0 4px; text-align: left; font-size: 12.5px; color: var(--sv-suave); align-self: flex-start; }
  .ver-mais:hover { color: var(--sv-link); }
  /* os botões */
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; }
  .contorno[disabled] { opacity: .6; cursor: default; }
  .contorno.larga { width: 100%; height: 44px; }
  button.ouro { height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: inline-flex;
    align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: none; }
  button.ouro.grande { height: 44px; width: 100%; font-size: 15px; }
  button.ouro[disabled] { opacity: .6; cursor: default; }
  /* os avisos */
  .aviso-info, .aviso-erro, .aviso-ok { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .aviso-info { background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info.alerta { background: #FFF8E1; border-color: #F2D27A; }
  .aviso-info.alerta :global(svg) { color: #7A5800; }
  :global(html[data-tema="escuro"]) .aviso-info.alerta { background: #2A2410; border-color: #5C4A12; }
  :global(html[data-tema="escuro"]) .aviso-info.alerta :global(svg) { color: #FFC933; }
  .aviso-info strong { color: var(--sv-titulo); }
  .aviso-info p, .aviso-erro p, .aviso-ok p { flex: 1; min-width: 0; }
  .aviso-ok { background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; }
  .aviso-ok :global(svg) { color: #047857; flex: none; margin-top: 1px; }
  :global(html[data-tema="escuro"]) .aviso-ok { background: #0B2E24; border-color: #065F46; color: #A7F3D0; }
  .aviso-erro { background: #FEF2F2; border: 1px solid #FECACA; color: #7F1D1D; }
  .aviso-erro :global(svg) { color: #B91C1C; flex: none; margin-top: 1px; }
  :global(html[data-tema="escuro"]) .aviso-erro { background: #3B1212; border-color: #7F1D1D; color: #FECACA; }
  .fechar-aviso { border: 0; background: transparent; padding: 2px; color: inherit; display: flex; }
  .contorno:focus-visible, button.ouro:focus-visible, .escritorio:focus-visible, .link:focus-visible, .botao-falta:focus-visible, .abas button:focus-visible,
  .abas-cel button:focus-visible, .ver-mais:focus-visible, .fechar-aviso:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
