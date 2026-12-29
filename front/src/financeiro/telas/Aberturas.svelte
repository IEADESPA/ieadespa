<!-- Os saldos de abertura (parte 7; rodada 27, "r27-saldos-abertura", opção 1, versão única): o que cada centro de custo tinha em 31/12/2026.
     - A Tesouraria Geral LANÇA, e vale na hora (#313, decisão dele de 29/12/2026: sem o voto do Conselho Fiscal): os gerais e as congregações que já
       começaram (a escolhida no formulário aparece como "Lançando agora") e, à direita, o formulário com o comprovante. No celular, as listas e o
       botão "Lançar um saldo de abertura", que abre o formulário.
     - O valor errado se ESTORNA, com o motivo: o cartão no lugar do formulário; no celular, tocar na linha abre o cartão do saldo.
     - O Conselho Fiscal e quem só vê o Financeiro: as mesmas listas, com o comprovante, sem lançar nem estornar.
     - A área ACOMPANHA: os 2 números e a tabela das congregações dela (no celular, o "Vendo", os 2 números e a lista).
     O servidor diz o nível e confere tudo de novo; os textos estão em ../aberturas.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import { barra, soVeOFinanceiro } from "../estado.svelte";
  import type { AberturasArea, AberturasGeral, CentroAbertura, PainelAberturas, SaldoDoCentro } from "../tipos";
  import { lerArquivo, type Comprovante } from "../caixa";
  import { soValor } from "../lancamentos";
  import { horaAgora, saldoTexto } from "../saldos";
  import { conta, dividirArea, estornarAbertura, lancandoAgora, lancarAbertura, lerAberturas, lerComprovanteAbertura, naoComecadasDaGeral, NOTA_DEPARTAMENTOS,
    notaDoNegativo, numerosCelular, quaisGerais, restoDaArea, restoDaGeral, rotuloDoCentro, subCelularDoCentro, subDaLinhaArea, subDoTituloAbertura, valorDigitado,
    valorTexto, type Sinal } from "../aberturas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let painel = $state.raw<PainelAberturas | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let pedido = 0;
  // o formulário da Tesouraria Geral: um centro por vez, também o departamento e a secretaria (#313)
  let centro = $state<number | null>(null);
  let valor = $state("");
  let sinal = $state<Sinal>("POSITIVO");
  let comprovante = $state.raw<Comprovante | null>(null);
  let lendo = $state(false);
  let gravando = $state(false);
  let erro = $state("");
  /** o formulário aberto no celular (no notebook ele está sempre ao lado) */
  let formAberto = $state(false);
  // o saldo escolhido: no notebook, o que se estorna; no celular, o que a pessoa tocou na lista (o cartão com o voltar)
  let escolhido = $state<number | null>(null);
  let motivo = $state("");
  let erroEstorno = $state("");
  // a área
  let atual = $state<number | null>(null);
  let seletorAberto = $state(false);

  const geral = $derived(painel && painel.nivel !== "area" ? (painel as AberturasGeral) : null);
  /** o Conselho Fiscal e quem só vê o Financeiro (#142): as listas, sem lançar nem estornar */
  const soVe = $derived(soVeOFinanceiro() || geral?.nivel === "conselho");
  const area = $derived(painel?.nivel === "area" ? (painel as AberturasArea) : null);
  const hoje = $derived(painel?.hoje ?? "");
  const saldoEm = $derived(painel?.saldoEm ?? "31/12/2026");

  // a Geral: a linha "Lançando agora" e a opção escolhida
  const opcao = $derived(geral?.opcoes.find((o) => o.centro === centro) ?? null);
  const digitado = $derived(valorDigitado(valor, sinal));
  const lancando = $derived(geral ? lancandoAgora({ centro, valor, sinal }, geral.opcoes, geral.congregacoes) : null);
  // as que ainda não começaram completam a lista até 3 linhas (pelo nome); o resto fica na linha de baixo
  const naoComecadas = $derived(geral ? naoComecadasDaGeral(geral, lancando?.centro ?? null) : { vistas: [], resto: 0 });
  const noCartao = $derived.by((): { nome: string; saldo: SaldoDoCentro } | null => {
    const x = geral && [...geral.gerais, ...geral.congregacoes, ...geral.departamentos].find((y) => y.saldo?.id === escolhido);
    return x?.saldo ? { nome: x.nome, saldo: x.saldo } : null;
  });
  // a área: a congregação escolhida no seletor, ou todas (6 à vista)
  const listaArea = $derived(area ? (atual === null ? dividirArea(area.lista) : { vistas: area.lista.filter((x) => x.id === atual), resto: 0 }) : null);
  const negativoDaArea = $derived(area?.lista.find((x) => x.valor !== null && x.valor < 0) ?? null);

  // a barra do alto (o celular) e o passo a mais: o formulário aberto, ou o saldo tocado na lista, voltam
  $effect(() => {
    barra.tituloCelular = "Saldos de abertura";
    barra.passo = celular && formAberto ? { rotulo: "Lançar", voltar: () => { formAberto = false; } }
      : celular && noCartao ? { rotulo: noCartao.nome, voltar: () => escolher(null) } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerAberturas();
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    painel = r.dados;
    if (r.dados.nivel !== "area" && centro !== null && !r.dados.opcoes.some((o) => o.centro === centro)) centro = null;
  }

  // ao abrir: lê
  $effect(() => { untrack(() => void carregar()); });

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
    if (gravando || lendo) return;
    if (centro === null) { erro = "Escolha o centro de custo."; return; }
    if (!valor.trim()) { erro = `Digite quanto tinha em ${saldoEm}, como 2.450,00.`; return; }
    if (!comprovante) { erro = "Anexe o comprovante (o extrato ou a planilha do fechamento de 2026)."; return; }
    gravando = true;
    erro = "";
    const r = await lancarAbertura({ centro, valor, sinal, comprovante });
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erro = r.mensagem; if (r.status === 409) await carregar(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    centro = null;
    valor = "";
    sinal = "POSITIVO";
    comprovante = null;
    formAberto = false;
    await carregar();
  }

  function escolher(id: number | null): void {
    escolhido = id;
    motivo = "";
    erroEstorno = "";
  }

  async function estornar(id: number): Promise<void> {
    if (gravando) return;
    if (!motivo.trim()) { erroEstorno = "Diga o motivo do estorno."; return; }
    gravando = true;
    erroEstorno = "";
    const r = await estornarAbertura(id, motivo.trim());
    gravando = false;
    if (!r.ok) {
      if (r.status === 422) { erroEstorno = r.mensagem; return; }
      avisarFalha(r);
      // outra pessoa já estornou, ou grava agora: a lista de novo
      if (r.status === 409) { escolher(null); await carregar(); }
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    escolher(null);
    await carregar();
  }

  async function verComprovante(id: number): Promise<void> {
    const r = await lerComprovanteAbertura(id);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
</script>

{#snippet ajuda(forte: string, resto: string)}
  <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>{#if forte}<strong>{forte}</strong>{" "}{/if}{resto}</p></div>
{/snippet}

<!-- a área: o "Vendo" (escolher uma congregação), no alto do celular e no cabeçalho do notebook -->
{#snippet vendo(a: AberturasArea)}
  <SeletorCongregacao nivel="area" rotulo="Vendo" congregacoes={a.congregacoes} {atual} {celular} bind:aberto={seletorAberto}
    semEscolha={`As ${a.congregacoes.length} da ${a.area ?? "área"}`} onescolher={(id) => { seletorAberto = false; atual = id; }} />
{/snippet}

{#snippet etiqueta(texto: string, tom: string)}<span class="etiqueta {tom}">{texto}</span>{/snippet}

{#snippet valorDoSaldo(s: SaldoDoCentro | null)}
  <span class="val" class:verm={conta(s) && s.valor < 0} class:sem={!conta(s)}>{conta(s) ? saldoTexto(s.valor) : "—"}</span>
{/snippet}

<!-- uma linha da lista da Geral: o nome e o comprovante, o valor, a situação, o detalhe e o estorno; no celular, tocar abre o cartão do saldo -->
{#snippet linhaCentro(x: Pick<CentroAbertura, "nome" | "saldo">)}
  {@const s = x.saldo}
  {#if celular && s}
    <button type="button" class="lin-cel" onclick={() => escolher(s.id)}><span class="oq"><span class="t">{x.nome}</span><span class="s {s.tom}">{subCelularDoCentro(s)}</span></span>
      {@render valorDoSaldo(s)}</button>
  {:else if celular}
    <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s">{subCelularDoCentro(null)}</span></span>{@render valorDoSaldo(null)}</div>
  {:else}
    <div class="lin-centro" class:estornando={!!s && s.id === escolhido} role="row">
      <span class="oq" role="cell"><span class="t">{x.nome}</span>
        {#if s}<button type="button" class="s com-ic abre" aria-label={`Abrir o comprovante de ${x.nome}: ${s.arquivo}`} onclick={() => void verComprovante(s.id)}><Icone nome="doc" tam={12} traco={2} /><span class="corta">{s.arquivo}</span></button>
        {:else}<span class="s">ainda sem o comprovante</span>{/if}</span>
      <span role="cell" class="cel-val">{@render valorDoSaldo(s)}</span>
      <span class="sit" role="cell"><span class="sit-alto">{@render etiqueta(s ? s.etiqueta : "Ainda não começou", s ? s.tom : "cinza")}{#if s?.situacao === "VALE" && !soVe}<button type="button" class="link" aria-label={`Estornar o saldo de ${x.nome}`} onclick={() => escolher(s.id)}>Estornar</button>{/if}</span>
        {#if s?.detalhe}<span class="det" title={s.detalhe}>{s.detalhe}</span>{/if}</span>
    </div>
  {/if}
{/snippet}

<!-- o cartão do saldo: no notebook, o estorno; no celular, também o que a linha não mostra (o detalhe e o comprovante) -->
{#snippet cartaoDoSaldo(nome: string, s: SaldoDoCentro)}
  {@const estorna = s.situacao === "VALE" && !soVe}
  <section class="cartao form" aria-label={`${estorna ? "Estornar o saldo" : "O saldo"} de ${nome}`}>
    <div class="f-cab"><h2>{celular ? nome : `Estornar: ${nome}`}</h2>{@render etiqueta(s.etiqueta, s.tom)}</div>
    <span class="peq">Saldo em {saldoEm}</span>
    <strong class="grande" class:verm={s.valor < 0}>{saldoTexto(s.valor)}</strong>
    <span class="peq">{s.detalhe}</span>
    <button type="button" class="contorno" onclick={() => void verComprovante(s.id)}><Icone nome="doc" tam={16} traco={2} />Abrir o comprovante</button>
    {#if estorna}
      <label class="campo"><span class="rotulo">O motivo do estorno<span class="obrig" aria-hidden="true">*</span></span>
        <textarea rows="3" maxlength="300" bind:value={motivo} placeholder="O valor foi digitado errado."></textarea></label>
      {#if erroEstorno}<p class="erro" role="alert">{erroEstorno}</p>{/if}
      <div class="botoes">
        <button type="button" class="contorno verm-b" disabled={gravando} aria-busy={gravando} onclick={() => void estornar(s.id)}>Estornar com o motivo</button>
        <button type="button" class="contorno" disabled={gravando} onclick={() => escolher(null)}>Cancelar</button>
      </div>
      <p class="nota">Nada se apaga: este saldo fica guardado, com o motivo, e deixa de valer. Depois, lance o saldo certo.</p>
    {/if}
  </section>
{/snippet}

<!-- o formulário da Tesouraria Geral -->
{#snippet formulario(g: AberturasGeral)}
  {@const nada = !g.opcoes.length}
  <section class="cartao form" aria-label="Lançar um saldo de abertura">
    <div class="f-cab"><h2>{opcao ? `Lançar: ${opcao.nome}` : "Lançar um saldo de abertura"}</h2>{#if opcao?.tipo === "CONGREGACAO"}<span class="etiqueta azul">começa hoje</span>{/if}</div>
    <label class="campo"><span class="rotulo">Centro de custo<span class="obrig" aria-hidden="true">*</span></span>
      <select bind:value={centro} disabled={nada} onchange={() => (erro = "")}>
        <option value={null}>{nada ? "Todos já têm o saldo lançado" : "Escolha o centro de custo"}</option>
        {#each g.opcoes as o (o.centro)}<option value={o.centro}>{rotuloDoCentro(o)}</option>{/each}
      </select>
    </label>
    <label class="campo"><span class="rotulo">Quanto tinha em {g.saldoEm}<span class="obrig" aria-hidden="true">*</span></span>
      <span class="valor"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14" value={valor}
        oninput={(e) => { valor = soValor(e.currentTarget.value); e.currentTarget.value = valor; }} /></span>
    </label>
    <div class="campo">
      <span class="rotulo" id="ab-sinal">O saldo é</span>
      <div class="pilulas" role="radiogroup" aria-labelledby="ab-sinal">
        {#each [["POSITIVO", "Positivo (tinha)"], ["NEGATIVO", "Negativo (devia)"]] as [v, t] (v)}
          <button type="button" role="radio" aria-checked={sinal === v} class:marcada={sinal === v} onclick={() => (sinal = v as Sinal)}>{t}</button>
        {/each}
      </div>
      <span class="nota-campo">{notaDoNegativo([...g.gerais, ...g.congregacoes])}</span>
    </div>
    <div class="campo">
      <span class="rotulo">O comprovante<span class="obrig" aria-hidden="true">*</span></span>
      <label class="arquivo">
        <Icone nome="doc" tam={16} traco={2} />
        <span class="nome" class:vazio={!comprovante}>{lendo ? "lendo…" : comprovante ? `${comprovante.nome} · anexado` : "Anexar o extrato ou a planilha (foto ou PDF)"}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="escondido" aria-label="O comprovante" onchange={(e) => void escolherArquivo(e)} />
      </label>
    </div>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <button type="button" class="ouro" disabled={gravando || nada} aria-busy={gravando} onclick={() => void lancar()}><Icone nome="check" tam={17} traco={2.2} />Lançar o saldo</button>
    <p class="nota">Vale na hora: entra no tesouro, no extrato da congregação ou no livro do departamento ou da secretaria. Um erro se corrige com estorno, com o motivo.</p>
  </section>
{/snippet}

<div class="aberturas" class:cel={celular}>
  {#if carregando && !painel}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !painel}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if geral}
    <!-- ===== a Tesouraria Geral lança; o Conselho Fiscal vê ===== -->
    {#if celular && formAberto && !soVe}
      {@render formulario(geral)}
    {:else if celular && noCartao}
      {@render cartaoDoSaldo(noCartao.nome, noCartao.saldo)}
    {:else}
      {#if !celular}
        <header class="cab-pag"><div class="textos"><h1>Saldos de abertura</h1><p>{subDoTituloAbertura({ nivel: geral.nivel, hoje, hora: horaAgora(), saldoEm })}</p></div></header>
      {/if}
      <div class="dois ab" class:um={soVe}>
        <div class="pilha">
          <section class="cartao lista" aria-label="Primeiro, os gerais">
            <div class="l-cab"><h2>Primeiro, os gerais</h2>{#if !celular}<span>{quaisGerais(geral.gerais)}</span>{/if}</div>
            {#each geral.gerais as x (x.centro)}{@render linhaCentro(x)}{/each}
          </section>
          <section class="cartao lista" aria-label="As congregações">
            <div class="l-cab"><h2>As congregações</h2>{#if !celular}<span>cada uma quando começar no sistema</span>{/if}</div>
            {#if lancando && celular}
              <div class="lin-cel"><span class="oq"><span class="t">{lancando.nome}</span><span class="s">Lançando agora</span></span>
                <span class="val" class:verm={(lancando.valor ?? 0) < 0}>{valorTexto(lancando.valor)}</span></div>
            {:else if lancando}
              <div class="lin-centro lancando" role="row">
                <span class="oq" role="cell"><span class="t">{lancando.nome}</span><span class="s">começa hoje no sistema</span></span>
                <span class="val" class:verm={(lancando.valor ?? 0) < 0} role="cell">{valorTexto(lancando.valor)}</span>
                <span class="sit" role="cell">{@render etiqueta("Lançando agora", "azul")}</span>
              </div>
            {/if}
            {#each geral.congregacoes as x (x.centro)}{@render linhaCentro(x)}{/each}
            {#each naoComecadas.vistas as x (x.centro)}
              {#if celular}
                <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s">Ainda não começou</span></span><span class="val sem">—</span></div>
              {:else}
                <div class="lin-centro" role="row">
                  <span class="oq" role="cell"><span class="t">{x.nome}</span><span class="s">ainda sem data</span></span>
                  <span class="val sem" role="cell">—</span>
                  <span class="sit" role="cell">{@render etiqueta("Ainda não começou", "cinza")}</span>
                </div>
              {/if}
            {/each}
            {#if !lancando && !geral.congregacoes.length && !naoComecadas.vistas.length}<p class="vazio">Nenhuma congregação começou no sistema ainda.</p>{/if}
            {#if naoComecadas.resto}<p class="resto">{restoDaGeral(naoComecadas.resto)}</p>{/if}
          </section>
          {#if geral.departamentos.length}
            <!-- issue #86: os centros gerais dos departamentos e das secretarias (#313: um por vez; o escolhido no formulário: "Lançando agora") -->
            <section class="cartao lista" aria-label="Os departamentos e as secretarias">
              <div class="l-cab"><h2>Os departamentos e as secretarias</h2>{#if !celular}<span>{NOTA_DEPARTAMENTOS}</span>{/if}</div>
              {#each geral.departamentos as x (x.centro)}
                {@const agora = x.centro === centro}
                {#if agora && celular}
                  <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s">Lançando agora</span></span>
                    <span class="val" class:verm={(digitado ?? 0) < 0}>{valorTexto(digitado)}</span></div>
                {:else if agora}
                  <div class="lin-centro lancando" role="row">
                    <span class="oq" role="cell"><span class="t">{x.nome}</span><span class="s">{x.sub}</span></span>
                    <span class="val" class:verm={(digitado ?? 0) < 0} class:sem={digitado === null} role="cell">{valorTexto(digitado)}</span>
                    <span class="sit" role="cell">{@render etiqueta("Lançando agora", "azul")}</span>
                  </div>
                {:else}{@render linhaCentro(x)}{/if}
              {/each}
            </section>
          {/if}
          {#if celular}
            {@render ajuda("", soVe ? "Toque num saldo para abrir o comprovante. O negativo fica em vermelho." : "Vale assim que é lançado. Para abrir o comprovante ou estornar, toque no saldo. O negativo fica em vermelho.")}
            {#if !soVe && geral.opcoes.length}<button type="button" class="ouro largo" onclick={() => { formAberto = true; erro = ""; }}><Icone nome="mais" tam={17} traco={2.4} />Lançar um saldo de abertura</button>{/if}
          {/if}
        </div>
        {#if !celular && !soVe}{#if noCartao?.saldo.situacao === "VALE"}{@render cartaoDoSaldo(noCartao.nome, noCartao.saldo)}{:else}{@render formulario(geral)}{/if}{/if}
      </div>
    {/if}
  {:else if area && listaArea}
    <!-- ===== a área acompanha ===== -->
    {#if celular}
      {@render vendo(area)}
      {#if !seletorAberto}
        <div class="caixas">
          {#each numerosCelular(area.numeros) as n (n.rotulo)}<section class="cx"><span class="rot">{n.rotulo}</span><strong>{n.valor}</strong></section>{/each}
        </div>
        <section class="cartao lista" aria-label="As congregações da área">
          {#each listaArea.vistas as x (x.id)}
            <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s">{subDaLinhaArea(x)}</span></span>
              {#if x.valor !== null}<span class="val" class:verm={x.valor < 0}>{saldoTexto(x.valor)}</span>{/if}</div>
          {:else}<p class="vazio">Nenhuma congregação.</p>{/each}
          {#if listaArea.resto}<p class="resto">{restoDaArea(listaArea.resto, area.area)}</p>{/if}
        </section>
      {/if}
    {:else}
      <header class="cab-pag">
        <div class="textos"><h1>Saldos de abertura{area.area ? `: ${area.area}` : ""}</h1><p>{subDoTituloAbertura({ nivel: "area", hoje, hora: "", saldoEm })}</p></div>
        {@render vendo(area)}
      </header>
      <div class="numeros">
        {#each area.numeros as n (n.rotulo)}<section class="numero" aria-label={n.rotulo}><span class="rot">{n.rotulo}</span><strong>{n.valor}</strong><span class="sub">{n.sub}</span></section>{/each}
      </div>
      <section class="cartao tabela" aria-label="As congregações da área">
        <div class="fila cab" role="row"><span>Congregação</span><span>No sistema</span><span>Saldo de abertura</span><span>Situação</span></div>
        {#each listaArea.vistas as x (x.id)}
          <div class="fila" role="row">
            <span class="t">{x.nome}</span><span>{x.noSistema}</span>
            <span class="val" class:verm={x.valor !== null && x.valor < 0} class:sem={x.valor === null}>{valorTexto(x.valor)}</span>
            <span>{@render etiqueta(x.etiqueta, x.tom)}</span>
          </div>
        {:else}<p class="vazio">Nenhuma congregação na área.</p>{/each}
      </section>
      {#if listaArea.resto}<p class="resto fora">{restoDaArea(listaArea.resto, area.area)}</p>{/if}
      {@render ajuda("A área acompanha.", `Quem lança o saldo de abertura é a Tesouraria Geral, com o comprovante, e vale na hora. O negativo${negativoDaArea ? `, como o de ${negativoDaArea.nome},` : ""} fica em vermelho.`)}
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .aberturas { display: flex; flex-direction: column; gap: 12px; }
  .aberturas.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .vazio { padding: 14px; font-size: 13px; color: var(--sv-suave); }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.ab { grid-template-columns: 1.3fr 1fr; }
  .dois.ab.um { grid-template-columns: 1fr; }
  .cel .dois { display: flex; flex-direction: column; gap: 10px; }
  /* as listas */
  .l-cab { display: flex; align-items: baseline; gap: 8px; padding: 11px 14px 8px; }
  .l-cab h2 { flex: 1; }
  .l-cab span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .lin-centro { display: grid; grid-template-columns: minmax(0, 1fr) 118px 190px; gap: 12px; align-items: center; min-height: 53px; padding: 6px 14px; border-top: 1px solid var(--sv-linha); }
  .lin-centro.lancando, .lin-centro.estornando { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .oq { min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .oq .t { font-size: 14px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .abre { border: 0; padding: 0; background: transparent; text-align: left; max-width: 100%; }
  .abre:hover { text-decoration: underline; }
  .cel-val { text-align: right; }
  .com-ic { display: flex; align-items: center; gap: 4px; }
  .com-ic :global(svg) { flex: none; }
  .corta { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; text-align: right; }
  .val.sem { color: var(--sv-suave); font-weight: 400; }
  .verm { color: #B91C1C !important; }
  :global(html[data-tema="escuro"]) .verm { color: #FCA5A5 !important; }
  .sit { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; }
  .sit-alto { display: flex; align-items: center; gap: 8px; }
  .det { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .resto { padding: 9px 14px 10px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-suave); }
  .resto.fora { border: 0; padding: 0 4px; }
  .lin-cel { display: flex; align-items: center; gap: 10px; min-height: 53px; padding: 0 13px; border-top: 1px solid var(--sv-linha); }
  button.lin-cel { width: 100%; border-width: 1px 0 0; background: transparent; color: inherit; text-align: left; }
  .lin-cel:first-child, .l-cab + .lin-cel { border-top: 0; }
  .lin-cel .val { font-size: 14.5px; }
  .lin-cel .oq { flex: 1; }
  /* a linha de baixo quebra em vez de cortar ("começou em 11/01 · Vale" a 360 px) */
  .lin-cel .oq .s { white-space: normal; }
  .lin-cel { padding-block: 6px; }
  .lin-cel .s.verde { color: #166534; }
  .lin-cel .s.ouro { color: #8A5A00; }
  .lin-cel .s.verm { color: #B91C1C; }
  /* as etiquetas */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .etiqueta.verde { background: #DCFCE7; color: #166534; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.verm { background: #FEE2E2; color: #B91C1C; }
  .etiqueta.cinza { background: var(--sv-sup); border: 1px solid var(--sv-borda); color: var(--sv-texto); }
  .etiqueta.azul { background: #E8EEFF; color: #1D4ED8; }
  /* o formulário */
  .form { padding: 12px 16px; display: flex; flex-direction: column; gap: 9px; overflow: visible; }
  .f-cab { display: flex; align-items: center; gap: 8px; }
  .f-cab h2 { flex: 1; }
  .campo { display: flex; flex-direction: column; gap: 5px; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  select, .valor, textarea { border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); border-radius: 10px; font: inherit; font-size: 14px; color: var(--sv-titulo); }
  select { height: 40px; padding: 0 10px; }
  .valor { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 12px; }
  .valor input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; color: inherit; outline: none; }
  .valor span { color: var(--sv-suave); }
  textarea { padding: 8px 10px; resize: vertical; }
  select:focus-visible, .valor:focus-within, textarea:focus-visible { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); outline: none; }
  .pilulas { display: flex; gap: 8px; flex-wrap: wrap; }
  .pilulas button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  .nota-campo { font-size: 12px; color: var(--sv-suave); }
  .arquivo { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo);
    font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .arquivo:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo :global(svg) { color: var(--sv-suave); flex: none; }
  .arquivo .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo .nome.vazio { color: var(--sv-suave); }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  .erro { font-size: 13px; color: #B91C1C; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  /* o botão dourado: só o botão (a etiqueta "ouro" e o texto dourado do celular usam o mesmo nome e não podem pegar a altura nem o espaço dele) */
  button.ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex;
    align-items: center; justify-content: center; gap: 8px; }
  button.ouro.largo { width: 100%; height: 48px; font-size: 15px; }
  button.ouro[disabled], .contorno[disabled] { opacity: .6; cursor: default; }
  .contorno { height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .contorno.verm-b { color: #B91C1C; border-color: #FCA5A5; }
  button.ouro:focus-visible, .contorno:focus-visible, .pilulas button:focus-visible, .link:focus-visible, .abre:focus-visible, button.lin-cel:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .peq { font-size: 12.5px; color: var(--sv-suave); }
  .grande { font-size: 26px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; line-height: 1.15; }
  .link { border: 0; background: transparent; color: var(--sv-link); font-size: 13px; font-weight: 700; padding: 4px 2px; white-space: nowrap; }
  .botoes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .cel .botoes { grid-template-columns: 1fr; }
  /* a área */
  .numeros { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 14px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12.5px; color: var(--sv-suave); }
  .numero strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); }
  .numero .sub { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fila { display: grid; grid-template-columns: minmax(150px, 1.3fr) minmax(0, 1fr) 150px 190px; gap: 12px; padding: 0 16px; min-height: 45px; align-items: center;
    border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); }
  .fila .val { text-align: left; }
  .fila.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  .fila .t { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .caixas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .cx { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; }
  .cx .rot { font-size: 12.5px; color: var(--sv-suave); }
  .cx strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
</style>
