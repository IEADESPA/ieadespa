<!-- Os centros de custo dos departamentos e das secretarias (issue #86, aprovado por ele em 03/12/2026). O dinheiro está todo na conta geral; o
     livro de cada centro separa quanto é de cada departamento e secretaria. Só a Tesouraria Geral e o Conselho Fiscal veem; só a Geral lança.
     - O PAINEL do mês, como o tesouro do r21 (opção 1): os 3 números, as entradas e as saídas do mês (à esquerda) e cada centro com o saldo e a
       barra (à direita). Tocar num centro abre o livro dele. No celular, os números, os centros e, embaixo, as entradas e as saídas do mês e o
       aviso (#163, a regra dele de 11/12/2026: toda função do notebook vai ao celular).
     - O LIVRO de um centro, como o extrato do r27 (o saldo de abertura é a 1ª linha; depois, cada entrada e saída, com o saldo depois dela), e à
       direita o cartão de lançar a entrada ou a saída (partes/LancarNoCentro.svelte); estornar abre o do motivo (partes/EstornarNoCentro.svelte).
       No celular, o livro e o botão "Lançar", que abre o cartão.
     O LIVRO serve também aos 3 centros do tesouro (parte 9, issue #126; `conjunto="tesouro"`); o painel deles é a tela Tesouro.svelte.
     O servidor confere tudo de novo; os textos estão em ../departamentos.ts (LIVROS). -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import CentrosDoPainel from "../partes/CentrosDoPainel.svelte";
  import EstornarNoCentro from "../partes/EstornarNoCentro.svelte";
  import LancarNoCentro from "../partes/LancarNoCentro.svelte";
  import NumerosDoPainel from "../partes/NumerosDoPainel.svelte";
  import Paginas from "../partes/Paginas.svelte";
  import Quadro from "../partes/Quadro.svelte";
  import { barra, ir, nivelDaSessao, soVeOFinanceiro } from "../estado.svelte";
  import type { LinhaCentroDoPainel, LinhaLivroCentro, LivroCentro, PainelDepartamentos } from "../tipos";
  import { emReais, nomeDoMes } from "../lancamentos";
  import { dm, horaAgora, saldoTexto } from "../saldos";
  import { avisoDaLista, barrasDosCentros, iconeDoCentro, lerComprovanteDoMovimento, lerLivroDoCentro, lerPainelDepartamentos, linhaDaEntrada, LIVROS, linhaDaSaida, notaDoCentro,
    POR_PAGINA, quantasLinhas, rascunhoNovo, rotuloDoSaldoDoCentro, subDaLinhaDoLivro, subDoSaldoDoCentro, subDoTituloDepartamentos, tomDoValor, valorComSinal,
    type ConjuntoDoLivro } from "../departamentos";

  interface Props { celular: boolean; /** o livro de um centro; null: o painel do mês */ centro: number | null; /** de que centros é o livro (os departamentos ou o tesouro) */ conjunto?: ConjuntoDoLivro }
  let { celular, centro, conjunto = "departamentos" }: Props = $props();
  const cfg = $derived(LIVROS[conjunto]);

  // só a Tesouraria Geral lança e estorna (o Conselho Fiscal e quem só vê o Financeiro, #142, veem); o servidor confere de novo
  const soVe = soVeOFinanceiro();
  const lancaEEstorna = nivelDaSessao() === "geral" && !soVe;

  let painel = $state.raw<PainelDepartamentos | null>(null);
  let livro = $state.raw<LivroCentro | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let pedido = 0;
  let pagina = $state<number | null>(null);
  let rascunho = $state(rascunhoNovo());
  /** no celular: o cartão de lançar aberto (no notebook ele fica ao lado do livro) */
  let cartaoAberto = $state(false);
  /** a linha escolhida para estornar */
  let estornando = $state.raw<LinhaLivroCentro | null>(null);
  /** o "Ver todas" do painel (as entradas e as saídas do mês além das 20 mais novas) */
  let lendoTodas = $state(false);

  const mes = $derived(painel ? nomeDoMes(painel.mes) : "");
  const barras = $derived(painel ? barrasDosCentros(painel.centros) : []);
  const linhasDosCentros = $derived<readonly LinhaCentroDoPainel[]>(painel ? painel.centros.map((x) => ({ id: x.id, nome: x.nome, sub: x.sub, icone: iconeDoCentro(x.sub),
    saldo: x.saldo, mais: x.entrou ? `+ ${emReais(x.entrou)} em ${mes}` : null })) : []);
  const nota = $derived(livro ? notaDoCentro({ saldo: livro.saldo, ativo: livro.centro.ativo, total: livro.total }) : "");
  const podeLancar = $derived(lancaEEstorna && !!livro?.centro.ativo);

  // a barra do alto: o título no celular e, no livro, o passo a mais (volta ao painel; o cartão aberto no celular volta ao livro)
  $effect(() => {
    barra.tituloCelular = cfg.tituloCelular;
    const nome = livro?.centro.nome ?? "";
    barra.passo = centro === null ? null
      : celular && (cartaoAberto || estornando) ? { rotulo: estornando ? "Estornar" : "Lançar", voltar: () => { cartaoAberto = false; estornando = null; } }
      : { rotulo: nome || "O livro", voltar: voltarAoPainel };
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  function voltarAoPainel(): void {
    ir(conjunto === "tesouro" ? { tela: "situacao-tesouro" } : { tela: "departamentos" });
  }

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    if (centro === null) {
      const r = await lerPainelDepartamentos();
      if (n !== pedido) return;
      carregando = false;
      if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
      painel = r.dados;
      return;
    }
    const r = await lerLivroDoCentro(centro, pagina, cfg.base);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    livro = r.dados;
    pagina = r.dados.pagina;
    if (!rascunho.dia) rascunho.dia = r.dados.hoje;
  }
  // ao abrir e ao trocar de centro: lê de novo (o livro começa na última página, a de agora)
  $effect(() => {
    void centro;
    untrack(() => {
      livro = null;
      pagina = null;
      estornando = null;
      cartaoAberto = false;
      void carregar();
    });
  });

  // "Ver todas": o painel de novo, com todas as entradas e as saídas do mês (M5 do portão)
  async function verTodas(): Promise<void> {
    if (lendoTodas) return;
    const n = ++pedido;
    lendoTodas = true;
    const r = await lerPainelDepartamentos(true);
    lendoTodas = false;
    if (n !== pedido) return;
    if (!r.ok) { avisarFalha(r); return; }
    painel = r.dados;
  }

  function irPagina(p: number): void {
    pagina = p;
    void carregar();
  }

  // depois de lançar ou de estornar: o livro de novo, na última página
  async function lancou(): Promise<void> {
    cartaoAberto = false;
    estornando = null;
    pagina = null;
    await carregar();
  }

  async function verComprovante(id: number): Promise<void> {
    const r = await lerComprovanteDoMovimento(id, cfg.base);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
</script>

<!-- cada centro: o ícone, o nome, a sigla, o que entrou no mês, o saldo e a barra; tocar abre o livro -->
{#snippet centros()}
  <Quadro titulo="Cada centro de custo" nota={`o saldo e o que entrou em ${mes}`} {celular} rotulo="Cada centro de custo">
    <CentrosDoPainel linhas={linhasDosCentros} {barras} {celular} vazio="Nenhum departamento nem secretaria no catálogo." onabrir={(id) => ir({ tela: "departamentos", centro: id })} />
  </Quadro>
{/snippet}

<!-- as entradas e as saídas do mês (a lista das saídas de hoje do tesouro) -->
{#snippet avisoDoPainel()}
  <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>O dinheiro está na conta geral.</strong> O livro de cada departamento e secretaria separa quanto é dele: a Geral não gasta o que é deles.{#if lancaEEstorna}{" Toque num centro para lançar."}{/if}</p></div>
{/snippet}

{#snippet movimentos(p: PainelDepartamentos, quais: "entradas" | "saidas")}
  {@const lista = quais === "entradas" ? p.entradas : p.saidas}
  {@const aviso = avisoDaLista(lista.length, quais === "entradas" ? p.totais.entradas : p.totais.saidas)}
  <Quadro titulo={quais === "entradas" ? `As entradas de ${mes}` : `As saídas de ${mes}`} nota={quais === "entradas" ? "na conta geral" : "com a nota ou o recibo"} {celular}
    rotulo={quais === "entradas" ? "As entradas do mês" : "As saídas do mês"}>
    <ul class="movs">
      {#each lista as m (m.id)}
        {@const l = quais === "entradas" ? linhaDaEntrada(m) : linhaDaSaida(m)}
        <li class="mov" class:estornado={l.estornado}>
          <span class="tile" aria-hidden="true"><Icone nome={quais === "entradas" ? "tendencia" : "saida"} tam={15} traco={2} /></span>
          <span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}{#if l.estornado}{" · estornada"}{/if}</span></span>
          <strong class="val" class:entra={quais === "entradas"}>{l.valor}</strong>
        </li>
      {:else}<li class="vazio">{quais === "entradas" ? `Nenhuma entrada em ${mes}.` : `Nenhuma saída em ${mes}.`}</li>{/each}
    </ul>
    {#if aviso}<p class="mais-lista">{aviso}{" "}<button type="button" class="link" disabled={lendoTodas} aria-busy={lendoTodas} onclick={() => void verTodas()}>Ver todas</button></p>{/if}
  </Quadro>
{/snippet}

<!-- o livro (o extrato do r27): dia, o que aconteceu, entrou ou saiu e o saldo depois -->
{#snippet tabela(l: LivroCentro)}
  <section class="cartao livro" aria-label={`O livro de ${l.centro.nome}`}>
    <div class="l-cab"><h2>O livro</h2><span>desde o primeiro lançamento</span></div>
    <!-- a caixa do saldo, como a "É dela, na Geral" do extrato do r27 -->
    <div class="caixas"><section class="cx" aria-label={rotuloDoSaldoDoCentro(l.centro.tipo)}><span class="rot"><Icone nome="banco" tam={15} traco={2} />{rotuloDoSaldoDoCentro(l.centro.tipo)}</span>
      <strong class:verm={l.saldo < 0}>{saldoTexto(l.saldo)}</strong><span class="sub">{subDoSaldoDoCentro(celular, l.centro.tipo)}</span></section></div>
    <div class="tab" role="table" aria-label="As linhas do livro">
      {#if !celular}<div class="fila cab" role="row"><span role="columnheader">Dia</span><span role="columnheader">O que aconteceu</span><span role="columnheader" class="dir">Entrou / saiu</span><span role="columnheader" class="dir">Saldo</span></div>{/if}
      {#each l.linhas as x (x.id)}
        {@const st = subDaLinhaDoLivro(x, celular)}
        {@const estorna = lancaEEstorna && x.estornavel && l.centro.ativo}
        <div class="fila" class:abr={x.tipo === "ABERTURA"} class:riscada={x.estornado} class:sel={estornando?.id === x.id} role="row">
          {#if !celular}<span role="cell" class="dia">{dm(x.dia)}</span>{/if}
          <span role="cell" class="oq"><span class="t">{x.titulo}</span>
            <span class="s">{st}{#if x.arquivo}{st ? " · " : ""}<button type="button" class="link" onclick={() => void verComprovante(x.id)}>comprovante</button>{/if}{#if estorna}{st || x.arquivo ? " · " : ""}<button
              type="button" class="link" onclick={() => (estornando = x)}>estornar</button>{/if}</span></span>
          <span role="cell" class="dir val {tomDoValor(x.valor, x.tipo)}">{valorComSinal(x.valor, x.tipo)}</span>
          {#if !celular}<span role="cell" class="dir val" class:verm={x.saldo < 0}>{saldoTexto(x.saldo)}</span>{/if}
        </div>
      {:else}<p class="vazio">Nada no livro ainda.</p>{/each}
    </div>
    {#if l.paginas > 1}<Paginas texto={quantasLinhas({ pagina: l.pagina, paginas: l.paginas, total: l.total, porPagina: POR_PAGINA })} pagina={l.pagina} paginas={l.paginas} onir={irPagina} quantos={celular ? 3 : 5} />{/if}
    {#if nota}<p class="nota-l">{nota}</p>{/if}
  </section>
{/snippet}

<!-- à direita (no celular, a tela inteira): o cartão de lançar ou o do motivo do estorno -->
{#snippet cartao(l: LivroCentro)}
  {#if estornando}
    <EstornarNoCentro {celular} {conjunto} nome={l.centro.nome} linha={estornando} saldo={l.saldo} onestornar={lancou} onmudou={carregar} oncancelar={() => (estornando = null)} />
  {:else}
    <LancarNoCentro {celular} {conjunto} centro={l.centro} hoje={l.hoje} anterior={l.anterior} bind:rascunho onlancar={lancou} />
  {/if}
{/snippet}

<div class="departamentos" class:cel={celular}>
  {#if carregando && !(centro === null ? painel : livro)}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !(centro === null ? painel : livro)}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if centro === null && painel}
    <!-- ===== o painel do mês ===== -->
    {#if !celular}
      <header class="cab-pag"><div class="textos"><h1>Departamentos e secretarias</h1><p>{subDoTituloDepartamentos(painel.hoje, horaAgora())}</p></div></header>
    {/if}
    <NumerosDoPainel itens={painel.numeros} {celular} />
    {#if celular}
      {@render centros()}
      {@render movimentos(painel, "entradas")}
      {@render movimentos(painel, "saidas")}
      {@render avisoDoPainel()}
    {:else}
      <div class="dois pn">
        <div class="pilha">{@render movimentos(painel, "entradas")}{@render movimentos(painel, "saidas")}</div>
        <div class="pilha">
          {@render centros()}
          {@render avisoDoPainel()}
        </div>
      </div>
    {/if}
  {:else if centro !== null && livro}
    <!-- ===== o livro de um centro ===== -->
    {#if celular && (cartaoAberto || estornando) && podeLancar}
      {@render cartao(livro)}
    {:else}
      {#if !celular}
        <header class="cab-pag"><div class="textos"><h1>{livro.centro.nome}</h1><p>{livro.centro.sub} · o livro do centro de custo · na conta geral</p></div>
          <button type="button" class="contorno vlt" onclick={voltarAoPainel}><Icone nome="voltar" tam={15} traco={2.4} />{cfg.voltar}</button></header>
      {/if}
      {#if celular}
        {@render tabela(livro)}
        {#if podeLancar}<button type="button" class="ouro largo" onclick={() => (cartaoAberto = true)}><Icone nome="mais" tam={17} traco={2.4} />{cfg.botaoCelular}</button>{/if}
      {:else}
        <div class="dois lv">
          {@render tabela(livro)}
          {#if podeLancar}
            {@render cartao(livro)}
          {:else}
            <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>{lancaEEstorna ? "Este centro está fechado: o livro fica, e não recebe lançamento." : cfg.naoLanca}</p></div>
          {/if}
        </div>
      {/if}
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .departamentos { display: flex; flex-direction: column; gap: 12px; }
  .departamentos.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.pn { grid-template-columns: 1fr 1.15fr; }
  .dois.lv { grid-template-columns: 1.45fr 1fr; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; min-width: 0; }
  .vazio { padding: 10px 0; font-size: 13px; color: var(--sv-suave); list-style: none; }
  .verm { color: #B91C1C !important; }
  :global(html[data-tema="escuro"]) .verm { color: #FCA5A5 !important; }
  /* o ícone de cada linha (o "tile" do desenho, na cor do módulo) */
  .tile { width: 28px; height: 28px; border-radius: 8px; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; flex: none; }
  .oq { min-width: 0; line-height: 1.3; display: flex; flex-direction: column; flex: 1; }
  .oq .t { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; }
  .val.entra { color: #166534; }
  .val.sai { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .val.entra { color: #86EFAC; }
  :global(html[data-tema="escuro"]) .val.sai { color: #FCA5A5; }
  .movs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .link:focus-visible, button.ouro:focus-visible, .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  /* as entradas e as saídas do mês */
  .mov { display: flex; align-items: center; gap: 10px; min-height: 44px; border-top: 1px solid var(--sv-linha); }
  .mov:first-child { border-top: 0; }
  .mov .val { font-size: 13.5px; }
  /* no celular (#163), o que aconteceu quebra em vez de sumir em reticências */
  .cel .mov { padding: 5px 0; }
  .cel .mov .oq .t, .cel .mov .oq .s { white-space: normal; }
  .mov.estornado .t, .mov.estornado .val { text-decoration: line-through; color: var(--sv-suave); }
  .mais-lista { display: flex; align-items: center; gap: 6px; min-height: 44px; border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-suave); }
  .mais-lista .link { min-height: 44px; }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
  /* o livro (o extrato do r27) */
  .livro { overflow: hidden; padding-bottom: 6px; }
  .l-cab { display: flex; align-items: baseline; gap: 8px; padding: 10px 14px 6px; }
  .l-cab h2 { flex: 1; }
  .l-cab span { font-size: 12px; color: var(--sv-suave); }
  /* a caixa do saldo (a "É nosso, na Geral" do r26/r27): metade da largura no notebook, como as duas caixas do desenho */
  .caixas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 0 14px 8px; }
  .cel .caixas { grid-template-columns: 1fr; padding: 0 12px 8px; }
  .cx { border-radius: 12px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; background: #DDF3EF; }
  .cx .rot { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .cx strong { font-size: 20px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .cx strong { font-size: 19px; }
  .cx .sub { font-size: 11.5px; color: var(--sv-suave); }
  :global(html[data-tema="escuro"]) .cx { background: #0F3D3A; }
  .fila { display: grid; grid-template-columns: 70px minmax(0, 1fr) 112px 110px; gap: 10px; padding: 0 14px; min-height: 40px; align-items: center;
    border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); }
  .cel .fila { grid-template-columns: minmax(0, 1fr) 96px; gap: 8px; padding: 0 12px; min-height: 44px; }
  .fila.cab { min-height: 28px; border-top: 0; background: var(--sv-fundo); font-size: 12px; font-weight: 700; color: var(--sv-suave); }
  .fila.abr { background: #EEF4FF; }
  .fila.abr .t { font-weight: 800; }
  :global(html[data-tema="escuro"]) .fila.abr { background: #13294A; }
  .fila.sel { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .fila.riscada .t, .fila.riscada .val:not(.verm) { text-decoration: line-through; color: var(--sv-suave); }
  .fila .oq .s { white-space: normal; display: block; }
  .dia { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .dir { text-align: right; }
  .link { border: 0; background: none; padding: 0; color: var(--sv-link); font-size: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
  .nota-l { padding: 8px 14px 4px; font-size: 12.5px; color: var(--sv-suave); }
  /* o botão dourado: só o botão (o quadro "ouro" dos números usa o mesmo nome e não pode pegar a altura nem o centro dele) */
  button.ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; }
  button.ouro.largo { width: 100%; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13.5px;
    font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .contorno.vlt { flex: none; }
</style>
