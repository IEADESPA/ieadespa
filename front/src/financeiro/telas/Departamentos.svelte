<!-- Os centros de custo dos departamentos e das secretarias (issue #86, aprovado por ele em 03/12/2026). O dinheiro está todo na conta geral; o
     livro de cada centro separa quanto é de cada departamento e secretaria. Só a Tesouraria Geral e o Conselho Fiscal veem; só a Geral lança.
     - O PAINEL do mês, como o tesouro do r21 (opção 1): os 3 números, as entradas e as saídas do mês (à esquerda) e cada centro com o saldo e a
       barra (à direita). Tocar num centro abre o livro dele. No celular, os números e os centros.
     - O LIVRO de um centro, como o extrato do r27 (o saldo de abertura é a 1ª linha; depois, cada entrada e saída, com o saldo depois dela), e à
       direita o cartão de lançar a entrada ou a saída, como o do r21-caixa, passo 3 (a saída sempre com a foto da nota ou do recibo); estornar
       abre o cartão do motivo. No celular, o livro e o botão "Lançar", que abre o cartão.
     O servidor confere tudo de novo; os textos estão em ../departamentos.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Paginas from "../partes/Paginas.svelte";
  import Quadro from "../partes/Quadro.svelte";
  import { barra, ir, nivelDaSessao, soVeOFinanceiro } from "../estado.svelte";
  import type { CategoriaEntrada, LinhaLivroCentro, LivroCentro, PainelDepartamentos } from "../tipos";
  import { lerArquivo, type Comprovante } from "../caixa";
  import { emReais, nomeDoMes, soValor } from "../lancamentos";
  import { dm, horaAgora, saldoTexto } from "../saldos";
  import { avisoDaLista, barrasDosCentros, botaoDoCartao, CATEGORIAS_DA_ENTRADA, dicaDaFoto, estornarNoCentro, iconeDoCentro, lancarNoCentro, lerComprovanteDoMovimento, lerLivroDoCentro,
    lerPainelDepartamentos, linhaDaEntrada, linhaDaSaida, linhaParaEstornar, notaDoCentro, POR_PAGINA, precisaDaFoto, quantasLinhas, rotuloDaDescricao, rotuloDoSaldoDoCentro,
    subDaLinhaDoLivro, subDoSaldoDoCentro, subDoTituloDepartamentos, tituloDoCartao, tomDoValor, valorComSinal, type TipoDoLancamento } from "../departamentos";

  interface Props { celular: boolean; /** o livro de um centro; null: o painel do mês */ centro: number | null }
  let { celular, centro }: Props = $props();

  // só a Tesouraria Geral lança e estorna (o Conselho Fiscal e quem só vê o Financeiro, #142, veem); o servidor confere de novo
  const soVe = soVeOFinanceiro();
  const lancaEEstorna = nivelDaSessao() === "geral" && !soVe;

  let painel = $state.raw<PainelDepartamentos | null>(null);
  let livro = $state.raw<LivroCentro | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let pedido = 0;
  let pagina = $state<number | null>(null);
  // o cartão de lançar
  let tipo = $state<TipoDoLancamento>("ENTRADA");
  let categoria = $state<CategoriaEntrada | null>(null);
  let valor = $state("");
  let dia = $state("");
  let descricao = $state("");
  let comprovante = $state.raw<Comprovante | null>(null);
  let lendo = $state(false);
  let gravando = $state(false);
  let erro = $state("");
  /** no celular: o cartão de lançar aberto (no notebook ele fica ao lado do livro) */
  let cartaoAberto = $state(false);
  // o estorno: a linha escolhida e o motivo
  let estornando = $state.raw<LinhaLivroCentro | null>(null);
  let motivo = $state("");
  let erroEstorno = $state("");
  /** o "Ver todas" do painel (as entradas e as saídas do mês além das 20 mais novas) */
  let lendoTodas = $state(false);

  const mes = $derived(painel ? nomeDoMes(painel.mes) : "");
  const barras = $derived(painel ? barrasDosCentros(painel.centros) : []);
  const nota = $derived(livro ? notaDoCentro({ saldo: livro.saldo, ativo: livro.centro.ativo, total: livro.total }) : "");
  const podeLancar = $derived(lancaEEstorna && !!livro?.centro.ativo);
  const descricaoDoCartao = $derived(rotuloDaDescricao(tipo, categoria));
  const paraEstornar = $derived(estornando ? linhaParaEstornar(estornando) : null);

  // a barra do alto: o título no celular e, no livro, o passo a mais (volta ao painel; o cartão aberto no celular volta ao livro)
  $effect(() => {
    barra.tituloCelular = "Deptos. e secretarias";
    const nome = livro?.centro.nome ?? "";
    barra.passo = centro === null ? null
      : celular && (cartaoAberto || estornando) ? { rotulo: estornando ? "Estornar" : "Lançar", voltar: () => { cartaoAberto = false; estornando = null; } }
      : { rotulo: nome || "O livro", voltar: () => ir({ tela: "departamentos" }) };
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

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
    const r = await lerLivroDoCentro(centro, pagina);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    livro = r.dados;
    pagina = r.dados.pagina;
    if (!dia) dia = r.dados.hoje;
  }
  // ao abrir e ao trocar de centro: lê de novo (o livro começa na última página, a de agora)
  $effect(() => {
    void centro;
    untrack(() => {
      livro = null;
      pagina = null;
      estornando = null;
      cartaoAberto = false;
      erro = "";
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

  function trocarTipo(t: TipoDoLancamento): void {
    tipo = t;
    erro = "";
    if (t === "SAIDA") categoria = null;
  }

  async function escolherArquivo(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    lendo = true;
    const r = await lerArquivo(f);
    lendo = false;
    if (typeof r === "string") { erro = r; return; }
    erro = "";
    comprovante = r;
  }

  async function lancar(): Promise<void> {
    if (!livro || gravando || lendo) return;
    if (tipo === "ENTRADA" && !categoria) { erro = "Escolha o tipo da entrada: oferta de culto, mensalidades ou outra."; return; }
    if (!valor.trim()) { erro = tipo === "ENTRADA" ? "Digite o valor da entrada, como 300,00." : "Digite o valor da saída, como 120,00."; return; }
    if (descricaoDoCartao.obrig && !descricao.trim()) { erro = tipo === "SAIDA" ? "Diga o que foi pago (a nota ou o recibo)." : "Diga de onde veio a entrada."; return; }
    if (precisaDaFoto(tipo) && !comprovante) { erro = "Anexe a foto da nota ou do recibo."; return; }
    gravando = true;
    erro = "";
    const r = await lancarNoCentro(tipo, { centro: livro.centro.id, dia, categoria, valor, descricao: descricao.trim(), comprovante });
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) erro = r.mensagem; else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    categoria = null;
    valor = "";
    descricao = "";
    comprovante = null;
    cartaoAberto = false;
    pagina = null;
    await carregar();
  }

  function abrirEstorno(l: LinhaLivroCentro): void {
    estornando = l;
    motivo = "";
    erroEstorno = "";
  }

  async function estornar(): Promise<void> {
    if (!estornando || gravando) return;
    if (!motivo.trim()) { erroEstorno = "Diga o motivo do estorno."; return; }
    gravando = true;
    erroEstorno = "";
    const r = await estornarNoCentro(estornando.id, motivo.trim());
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erroEstorno = r.mensagem; if (r.status === 409) await carregar(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    estornando = null;
    motivo = "";
    pagina = null;
    await carregar();
  }

  async function verComprovante(id: number): Promise<void> {
    const r = await lerComprovanteDoMovimento(id);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
</script>

<!-- os 3 números do alto (o r17Quadros): o que está nos centros, o que entrou e o que saiu no mês -->
{#snippet numeros(p: PainelDepartamentos)}
  <div class="numeros" class:cel={celular}>
    {#each p.numeros as x (x.rotulo)}
      <section class="numero {x.tom}" aria-label={x.rotulo}><span class="rot">{x.rotulo}</span><strong>{saldoTexto(x.valor)}</strong>{#if !celular}<span class="sub">{x.sub}</span>{/if}</section>
    {/each}
  </div>
{/snippet}

<!-- cada centro: o ícone, o nome, a sigla, o que entrou no mês, o saldo e a barra; tocar abre o livro -->
{#snippet centros(p: PainelDepartamentos)}
  <Quadro titulo="Cada centro de custo" nota={`o saldo e o que entrou em ${mes}`} {celular} rotulo="Cada centro de custo">
    <ul class="centros">
      {#each p.centros as x, i (x.id)}
        <li>
          <button type="button" class="centro" onclick={() => ir({ tela: "departamentos", centro: x.id })} aria-label={`Abrir o livro de ${x.nome}`}>
            <span class="c-lin">
              <span class="tile" aria-hidden="true"><Icone nome={iconeDoCentro(x.sub)} tam={15} traco={2} /></span>
              <span class="oq"><span class="t">{x.nome}</span><span class="s">{x.sub}</span></span>
              {#if !celular && x.entrou}<span class="mais"><Icone nome="tendencia" tam={12} traco={2.4} />+ {emReais(x.entrou)} em {mes}</span>{/if}
              <strong class="val" class:verm={x.saldo < 0}>{saldoTexto(x.saldo)}</strong>
            </span>
            <span class="trilho" aria-hidden="true"><span class="cheio" style:width={`${barras[i] ?? 3}%`}></span></span>
          </button>
        </li>
      {:else}<li class="vazio">Nenhum departamento nem secretaria no catálogo.</li>{/each}
    </ul>
  </Quadro>
{/snippet}

<!-- as entradas e as saídas do mês (a lista das saídas de hoje do tesouro) -->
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
    <div class="l-cab"><h2>O livro</h2><span>começa no saldo de abertura</span></div>
    <!-- a caixa do saldo, como a "É dela, na Geral" do extrato do r27 -->
    <div class="caixas"><section class="cx" aria-label={rotuloDoSaldoDoCentro(l.centro.tipo)}><span class="rot"><Icone nome="banco" tam={15} traco={2} />{rotuloDoSaldoDoCentro(l.centro.tipo)}</span>
      <strong class:verm={l.saldo < 0}>{saldoTexto(l.saldo)}</strong><span class="sub">{subDoSaldoDoCentro(celular)}</span></section></div>
    <div class="tab" role="table" aria-label="As linhas do livro">
      {#if !celular}<div class="fila cab" role="row"><span role="columnheader">Dia</span><span role="columnheader">O que aconteceu</span><span role="columnheader" class="dir">Entrou / saiu</span><span role="columnheader" class="dir">Saldo</span></div>{/if}
      {#each l.linhas as x (x.id)}
        {@const st = subDaLinhaDoLivro(x, celular)}
        {@const estorna = lancaEEstorna && x.estornavel && l.centro.ativo}
        <div class="fila" class:abr={x.tipo === "ABERTURA"} class:riscada={x.estornado} class:sel={estornando?.id === x.id} role="row">
          {#if !celular}<span role="cell" class="dia">{dm(x.dia)}</span>{/if}
          <span role="cell" class="oq"><span class="t">{x.titulo}</span>
            <span class="s">{st}{#if x.arquivo}{st ? " · " : ""}<button type="button" class="link" onclick={() => void verComprovante(x.id)}>comprovante</button>{/if}{#if estorna}{st || x.arquivo ? " · " : ""}<button
              type="button" class="link" onclick={() => abrirEstorno(x)}>estornar</button>{/if}</span></span>
          <span role="cell" class="dir val {tomDoValor(x.valor, x.tipo)}">{valorComSinal(x.valor, x.tipo)}</span>
          {#if !celular}<span role="cell" class="dir val" class:verm={x.saldo < 0}>{saldoTexto(x.saldo)}</span>{/if}
        </div>
      {:else}<p class="vazio">Nada no livro ainda.</p>{/each}
    </div>
    {#if l.paginas > 1}<Paginas texto={quantasLinhas({ pagina: l.pagina, paginas: l.paginas, total: l.total, porPagina: POR_PAGINA })} pagina={l.pagina} paginas={l.paginas} onir={irPagina} quantos={celular ? 3 : 5} />{/if}
    {#if nota}<p class="nota-l">{nota}</p>{/if}
  </section>
{/snippet}

<!-- o cartão de lançar (o r21-caixa, passo 3): entrada ou saída, o tipo, o valor, o dia, a descrição e a foto -->
{#snippet cartaoLancar(l: LivroCentro, cats: PainelDepartamentos["categorias"])}
  <section class="cartao acao" aria-label="Lançar no livro">
    <div class="ac-cab"><h2>{tituloDoCartao(tipo, l.centro.nome)}</h2></div>
    <div class="campo">
      <span class="rotulo" id="dp-tipo">É</span>
      <div class="pilulas" role="radiogroup" aria-labelledby="dp-tipo">
        {#each [["ENTRADA", "Uma entrada"], ["SAIDA", "Uma saída"]] as [v, t] (v)}
          <button type="button" role="radio" aria-checked={tipo === v} class:marcada={tipo === v} onclick={() => trocarTipo(v as TipoDoLancamento)}>{t}</button>
        {/each}
      </div>
    </div>
    {#if tipo === "ENTRADA"}
      <div class="campo">
        <span class="rotulo" id="dp-cat">O tipo da entrada<span class="obrig" aria-hidden="true">*</span></span>
        <div class="pilulas" role="radiogroup" aria-labelledby="dp-cat">
          {#each cats as x (x.chave)}
            <button type="button" role="radio" aria-checked={categoria === x.chave} class:marcada={categoria === x.chave} onclick={() => { categoria = x.chave; erro = ""; }}>{x.nome}</button>
          {/each}
        </div>
      </div>
    {/if}
    <div class="duas">
      <label class="campo"><span class="rotulo">Valor<span class="obrig" aria-hidden="true">*</span></span>
        <span class="valor"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14" value={valor}
          oninput={(e) => { valor = soValor(e.currentTarget.value); e.currentTarget.value = valor; }} /></span>
      </label>
      <label class="campo"><span class="rotulo">Dia</span><input class="data" type="date" max={l.hoje} bind:value={dia} /></label>
    </div>
    <label class="campo"><span class="rotulo">{descricaoDoCartao.rotulo}{#if descricaoDoCartao.obrig}<span class="obrig" aria-hidden="true">*</span>{/if}</span>
      <input class="texto" type="text" maxlength="300" autocomplete="off" bind:value={descricao}
        placeholder={tipo === "SAIDA" ? "o aluguel do ônibus do congresso" : "o culto de sábado, as mensalidades de janeiro"} /></label>
    <div class="campo">
      <span class="rotulo">{tipo === "SAIDA" ? "Foto da nota ou do recibo" : "O comprovante"}{#if precisaDaFoto(tipo)}<span class="obrig" aria-hidden="true">*</span>{/if}</span>
      <label class="arquivo">
        <Icone nome="camera" tam={16} traco={2} />
        <span class="nome" class:vazio={!comprovante}>{lendo ? "lendo…" : comprovante ? `${comprovante.nome} · anexado` : dicaDaFoto(tipo)}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="escondido" aria-label={tipo === "SAIDA" ? "Foto da nota ou do recibo" : "O comprovante"}
          onchange={(e) => void escolherArquivo(e)} />
      </label>
    </div>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <button type="button" class="ouro" disabled={gravando} aria-busy={gravando} onclick={() => void lancar()}><Icone nome="check" tam={18} traco={2.2} />{botaoDoCartao(tipo)}</button>
    <p class="nota">Lança na conta geral, no livro de {l.centro.nome}. Um erro se corrige com estorno, com o motivo.</p>
  </section>
{/snippet}

<!-- o cartão do motivo: a linha, o que o estorno faz e o motivo -->
{#snippet cartaoEstornar(l: LivroCentro)}
  {#if estornando && paraEstornar}
    <section class="cartao acao" aria-label="Estornar">
      <div class="ac-cab"><h2>Estornar</h2>{#if !celular}<span>{l.centro.nome}</span>{/if}</div>
      <div class="esta"><span class="oq"><span class="t">{paraEstornar.titulo}</span><span class="s">{paraEstornar.sub}</span></span><strong class="val {tomDoValor(estornando.valor, estornando.tipo)}">{paraEstornar.valor}</strong></div>
      <p class="volta">{paraEstornar.volta}</p>
      <label class="campo"><span class="rotulo">O motivo<span class="obrig" aria-hidden="true">*</span></span>
        <textarea rows="3" maxlength="300" bind:value={motivo} placeholder="lançada em dobro; a nota era de outro departamento"></textarea></label>
      {#if erroEstorno}<p class="erro" role="alert">{erroEstorno}</p>{/if}
      <div class="botoes">
        <button type="button" class="contorno verm-b" disabled={gravando} aria-busy={gravando} onclick={() => void estornar()}>Estornar com o motivo</button>
        <button type="button" class="contorno" disabled={gravando} onclick={() => { estornando = null; motivo = ""; erroEstorno = ""; }}>Cancelar</button>
      </div>
      <p class="nota">Nada se apaga: a linha fica, riscada, e o estorno entra hoje, com o motivo, na trilha.</p>
    </section>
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
    {@render numeros(painel)}
    {#if celular}
      {@render centros(painel)}
    {:else}
      <div class="dois pn">
        <div class="pilha">{@render movimentos(painel, "entradas")}{@render movimentos(painel, "saidas")}</div>
        <div class="pilha">
          {@render centros(painel)}
          <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>O dinheiro está na conta geral.</strong> O livro de cada departamento e secretaria separa quanto é dele: a Geral não gasta o que é deles.{#if lancaEEstorna}{" Toque num centro para lançar."}{/if}</p></div>
        </div>
      </div>
    {/if}
  {:else if centro !== null && livro}
    <!-- ===== o livro de um centro ===== -->
    {#if celular && (cartaoAberto || estornando) && podeLancar}
      {#if estornando}{@render cartaoEstornar(livro)}{:else}{@render cartaoLancar(livro, painel?.categorias ?? CATEGORIAS_DA_ENTRADA)}{/if}
    {:else}
      {#if !celular}
        <header class="cab-pag"><div class="textos"><h1>{livro.centro.nome}</h1><p>{livro.centro.sub} · o livro do centro de custo · na conta geral</p></div>
          <button type="button" class="contorno vlt" onclick={() => ir({ tela: "departamentos" })}><Icone nome="voltar" tam={15} traco={2.4} />Todos os departamentos</button></header>
      {/if}
      {#if celular}
        {@render tabela(livro)}
        {#if podeLancar}<button type="button" class="ouro largo" onclick={() => { cartaoAberto = true; erro = ""; }}><Icone nome="mais" tam={17} traco={2.4} />Lançar uma entrada ou uma saída</button>{/if}
      {:else}
        <div class="dois lv">
          {@render tabela(livro)}
          {#if podeLancar}
            {#if estornando}{@render cartaoEstornar(livro)}{:else}{@render cartaoLancar(livro, painel?.categorias ?? CATEGORIAS_DA_ENTRADA)}{/if}
          {:else}
            <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>{lancaEEstorna ? "Este centro está fechado: o livro fica, e não recebe lançamento." : "Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral. O Conselho Fiscal confere."}</p></div>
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
  /* os 3 números (o r17Quadros): o fundo do tom, o rótulo na cor do tom */
  .numeros { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .numeros.cel { grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .numero { border-radius: 14px; padding: 12px 15px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .cel .numero { padding: 9px 11px; }
  .numero .rot { font-size: 12.5px; font-weight: 600; }
  .cel .numero .rot { font-size: 11.5px; }
  .numero strong { font-size: 22px; font-weight: 800; color: #0A2342; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .numero strong { font-size: 17px; }
  .numero .sub { font-size: 12px; }
  .numero.verde { background: #DDF3EF; color: #0F766E; }
  .numero.azul { background: #E3ECFD; color: #1D4ED8; }
  .numero.ouro { background: #FFF4D1; color: #8A5A00; }
  .numero.verm { background: #FDE4E4; color: #B91C1C !important; }
  :global(html[data-tema="escuro"]) .numero strong { color: #FFFFFF; }
  :global(html[data-tema="escuro"]) .numero.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .numero.azul { background: #13294A; color: #93C5FD; }
  :global(html[data-tema="escuro"]) .numero.ouro { background: #3A2E0B; color: #FCD34D; }
  :global(html[data-tema="escuro"]) .numero.verm { background: #4C1717; color: #FCA5A5 !important; }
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
  /* cada centro: a linha e a barra (o "barras" do tesouro) */
  .centros, .movs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .centro { width: 100%; border: 0; background: none; padding: 6px 0; display: flex; flex-direction: column; gap: 4px; text-align: left; color: inherit; border-radius: 8px; }
  .centro:hover .t { text-decoration: underline; text-underline-offset: 2px; }
  .centro:focus-visible, .link:focus-visible, .pilulas button:focus-visible, button.ouro:focus-visible, .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .c-lin { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .c-lin .val { width: 116px; text-align: right; font-size: 13.5px; }
  .cel .c-lin .val { width: 100px; }
  .mais { align-self: center; display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 11px; background: #DCFCE7; color: #166534;
    font-size: 11.5px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
  :global(html[data-tema="escuro"]) .mais { background: #14532D; color: #BBF7D0; }
  .trilho { display: flex; height: 7px; border-radius: 4px; background: var(--sv-linha); overflow: hidden; }
  .cheio { height: 100%; background: var(--fin-forte); }
  /* as entradas e as saídas do mês */
  .mov { display: flex; align-items: center; gap: 10px; min-height: 44px; border-top: 1px solid var(--sv-linha); }
  .mov:first-child { border-top: 0; }
  .mov .val { font-size: 13.5px; }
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
  /* o cartão de lançar (o r21-caixa, passo 3) e o do motivo */
  .acao { padding: 12px 16px; display: flex; flex-direction: column; gap: 9px; }
  .cel .acao { padding: 10px 13px; gap: 8px; }
  .ac-cab { display: flex; align-items: baseline; gap: 8px; }
  .ac-cab h2 { flex: 1; min-width: 0; }
  .ac-cab span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .duas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  .pilulas { display: flex; gap: 8px; flex-wrap: wrap; }
  .pilulas button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  .valor { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); }
  .valor span { font-size: 14px; color: var(--sv-suave); }
  .valor input, .texto, .data { border: 0; background: transparent; font: inherit; font-size: 15px; color: var(--sv-titulo); min-width: 0; width: 100%; }
  .valor input { font-weight: 700; font-variant-numeric: tabular-nums; outline: none; }
  .texto, .data { height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); font-size: 14px; }
  .valor:focus-within, .texto:focus, .data:focus, textarea:focus { outline: none; box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  textarea { font: inherit; font-size: 14px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); color: var(--sv-titulo); resize: vertical; }
  .arquivo { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo);
    font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .arquivo:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo :global(svg) { color: var(--sv-suave); }
  .arquivo .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo .nome.vazio { color: var(--sv-suave); }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  /* o botão dourado: só o botão (o quadro "ouro" dos números usa o mesmo nome e não pode pegar a altura nem o centro dele) */
  button.ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; }
  button.ouro[disabled], .contorno[disabled] { opacity: .6; cursor: default; }
  button.ouro.largo { width: 100%; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13.5px;
    font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .contorno.vlt { flex: none; }
  .verm-b { border-color: #B91C1C; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .verm-b { border-color: #FCA5A5; color: #FCA5A5; }
  .botoes { display: flex; gap: 8px; flex-wrap: wrap; }
  .botoes .contorno { flex: 1 1 auto; white-space: nowrap; }
  .esta { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 12px; background: var(--sv-fundo); }
  .volta { font-size: 13px; font-weight: 700; color: var(--sv-titulo); }
  .erro { font-size: 13px; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .erro { color: #FCA5A5; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
</style>
