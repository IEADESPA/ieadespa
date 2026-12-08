<!-- O rateio dos 60% da Geral (parte 8, issue #125; rodada 21, "r21-rateio", opção 1, versão única: "do rateio, já vai para cada um, seu próprio
     centro de custo"). Só divide os 60% da Geral: os 40% da congregação ficaram com ela no repasse.
     - A Tesouraria Geral, PÁGINA 1 (escolher): o período, os relatórios fechados (o último repasse aceito do mês) ainda não rateados, marcados um
       a um, o que não aparece e o cartão "Vai dividir", com o botão de ratear.
     - PÁGINA 2 (o rateio feito): os 60% divididos (Presidente, Tesouro Geral e Convenção, com o dízimo do pastor), cada repasse com a parte de cada
       um e o último estorno. Não se desfaz: "Corrigir com estorno", com o motivo (as linhas marcadas saem e voltam para a página 1).
     - A congregação e a área veem para onde foram os 60% delas, por mês (a área escolhe uma congregação no "Vendo · Trocar").
     No celular, as mesmas peças em coluna ("Rateio · 1 de 2", "Rateio · 2 de 2"). O servidor confere tudo de novo; os textos estão em ../rateio.ts. -->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import Bola from "./repasses/Bola.svelte";
  import { barra, ir, irItem, nivelDaTesouraria } from "../estado.svelte";
  import type { DivisaoRateio, LinhaDoRateio, PaginaUmRateio, PercentuaisRateio, RateioDaCongregacao, RateioFeito } from "../tipos";
  import { emReais, nomeDoMes, reais } from "../lancamentos";
  import { dm, horaAgora } from "../saldos";
  import { avisoDoRateio, blocosDaDivisao, botaoEstornar, botaoRatear, celulasDaCongregacao, colunasDaCongregacao, estornarLinhas, lerPaginaUm, lerRateio,
    lerRateioDaCongregacao, linhaCelularDaCongregacao, marcadosCelular, marcadosTexto, mesesVizinhos, periodosDoRateio, PROVISORIO, QUARENTA, quandoConferido,
    quantosRepasses, ratearRepasses, subDaPaginaDois, subDaPaginaUm, subDoCandidatoCelular, subDoTituloDaCongregacao, textoDosParametros, tituloDaDivisao,
    vaiDividir, voltaDoEstorno, type ChavePeriodo } from "../rateio";

  interface Props { celular: boolean; /** a página 2 de um rateio (a Geral); null: a página 1 (ou a congregação e a área) */ id: number | null }
  let { celular, id }: Props = $props();

  const nivel = nivelDaTesouraria();
  const PADRAO: PercentuaisRateio = { presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 };

  let carregando = $state(true);
  let falha = $state("");
  let pedido = 0;
  // a página 1
  let um = $state.raw<PaginaUmRateio | null>(null);
  let periodo = $state<ChavePeriodo>("hoje");
  let outroDe = $state("");
  let outroAte = $state("");
  let marcados = $state.raw<ReadonlySet<number>>(new Set());
  let gravando = $state(false);
  let erro = $state("");
  // a página 2
  let dois = $state.raw<RateioFeito | null>(null);
  let estornando = $state(false);
  let paraEstornar = $state.raw<ReadonlySet<number>>(new Set());
  let motivo = $state("");
  let erroEstorno = $state("");
  // a congregação e a área
  let doLocal = $state.raw<RateioDaCongregacao | null>(null);
  let mes = $state<string | null>(null);
  let escolhida = $state<number | null>(null);
  let seletorAberto = $state(false);

  const hojeAgora = $derived(um?.hoje ?? dois?.hoje ?? doLocal?.hoje ?? "");
  const periodos = $derived(hojeAgora ? periodosDoRateio(hojeAgora, celular) : []);
  const marcadosLista = $derived(um ? um.repasses.filter((x) => marcados.has(x.id)) : []);
  const totalMarcado = $derived(marcadosLista.reduce((t, x) => t + x.parteGeral, 0));
  const todosMarcados = $derived(!!um && um.repasses.length > 0 && marcadosLista.length === um.repasses.length);
  const temProvisorio = $derived(!!um && marcadosLista.some((x) => x.provisorio));
  const linhasAtivas = $derived(dois ? dois.linhas.filter((x) => !x.estornado) : []);
  const vizinhos = $derived(doLocal ? mesesVizinhos(doLocal.meses, doLocal.mes) : { antes: null, depois: null });
  const congregacoesDoSeletor = $derived<readonly CongregacaoDoSeletor[]>(!doLocal ? [] : doLocal.nivel === "local"
    ? (doLocal.congregacaoId ? [{ id: doLocal.congregacaoId, nome: doLocal.congregacao ?? "", area: null }] : [])
    : doLocal.congregacoes.map((x) => ({ id: x.id, nome: x.nome, area: doLocal?.area ?? null })));
  const nomeLocal = $derived(doLocal ? (doLocal.nivel === "local" ? doLocal.congregacao
    : escolhida !== null ? (doLocal.congregacoes.find((x) => x.id === escolhida)?.nome ?? null) : doLocal.area) : null);

  // a barra do alto: o título no celular ("Rateio · 1 de 2"); na página 2 do celular, o voltar para a página 1
  $effect(() => {
    barra.tituloCelular = nivel !== "geral" ? "Rateio" : id === null ? "Rateio · 1 de 2" : "Rateio · 2 de 2";
    barra.passo = celular && nivel === "geral" && id !== null ? { rotulo: "Rateio feito", voltar: () => ir({ tela: "rateio" }) } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  function periodoEscolhido(): { de: string; ate: string } | null {
    if (!hojeAgora) return { de: "", ate: "" };
    if (periodo === "outro") return outroDe && outroAte ? { de: outroDe, ate: outroAte } : null;
    const p = periodos.find((x) => x.chave === periodo);
    return p && p.de && p.ate ? { de: p.de, ate: p.ate } : null;
  }

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    if (nivel !== "geral") {
      const r = await lerRateioDaCongregacao(mes, escolhida);
      if (n !== pedido) return;
      carregando = false;
      if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
      doLocal = r.dados;
      return;
    }
    if (id !== null) {
      const r = await lerRateio(id);
      if (n !== pedido) return;
      carregando = false;
      if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
      dois = r.dados;
      return;
    }
    const p = periodoEscolhido();
    if (!p) { carregando = false; return; }
    const r = await lerPaginaUm(p.de, p.ate);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { if (r.status === 422) erro = r.mensagem; else { falha = r.mensagem; avisarFalha(r); } return; }
    um = r.dados;
    erro = "";
    // o desenho: tudo marcado; desmarca-se o que não vai agora
    marcados = new Set(r.dados.repasses.map((x) => x.id));
    if (!outroDe) { outroDe = r.dados.de; outroAte = r.dados.ate; }
  }
  // ao abrir e ao trocar de página (a 1 e a 2 de um rateio): lê de novo
  $effect(() => {
    void id;
    untrack(() => {
      dois = null;
      estornando = false;
      paraEstornar = new Set();
      motivo = "";
      erroEstorno = "";
      void carregar();
    });
  });

  function escolherPeriodo(c: ChavePeriodo): void {
    periodo = c;
    if (c !== "outro") void carregar();
  }
  function trocarOutro(): void {
    if (outroDe && outroAte) void carregar();
  }
  function marcar(idRepasse: number): void {
    const s = new Set(marcados);
    if (s.has(idRepasse)) s.delete(idRepasse); else s.add(idRepasse);
    marcados = s;
    erro = "";
  }
  function marcarTodos(): void {
    marcados = todosMarcados || !um ? new Set() : new Set(um.repasses.map((x) => x.id));
    erro = "";
  }

  async function ratear(): Promise<void> {
    if (!um || gravando) return;
    if (!marcadosLista.length) { erro = "Marque o que vai ratear."; return; }
    gravando = true;
    erro = "";
    const r = await ratearRepasses(marcadosLista.map((x) => x.id));
    gravando = false;
    if (!r.ok) {
      // o 409 (outro rateio levou um dos repasses): lê a lista de novo e a mensagem fica depois da leitura (que limpa o erro)
      if (r.status === 409) { await carregar(); erro = r.mensagem; } else if (r.status === 422) erro = r.mensagem; else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    ir({ tela: "rateio", id: r.dados.id });
  }

  function abrirEstorno(): void {
    estornando = !estornando;
    paraEstornar = new Set();
    motivo = "";
    erroEstorno = "";
  }
  function marcarEstorno(l: LinhaDoRateio): void {
    if (l.estornado) return;
    const s = new Set(paraEstornar);
    if (s.has(l.id)) s.delete(l.id); else s.add(l.id);
    paraEstornar = s;
    erroEstorno = "";
  }
  async function estornar(): Promise<void> {
    if (!dois || gravando) return;
    if (!paraEstornar.size) { erroEstorno = "Marque o que vai estornar."; return; }
    if (!motivo.trim()) { erroEstorno = "Diga o motivo do estorno."; return; }
    gravando = true;
    erroEstorno = "";
    const r = await estornarLinhas(dois.rateio.id, [...paraEstornar], motivo.trim());
    gravando = false;
    if (!r.ok) {
      if (r.status === 409) { await carregar(); erroEstorno = r.mensagem; } else if (r.status === 422) erroEstorno = r.mensagem; else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    estornando = false;
    paraEstornar = new Set();
    motivo = "";
    await carregar();
  }

  /** a página 2 de um rateio (o último feito, o do último estorno) */
  function abrirRateio(n: number | null): void {
    if (n) ir({ tela: "rateio", id: n });
  }

  function trocarMes(m: string | null): void {
    if (!m) return;
    mes = m;
    void carregar();
  }
  function escolherCongregacao(c: number | null): void {
    escolhida = c;
    mes = null;
    seletorAberto = false;
    void carregar();
  }
</script>

<!-- a bolinha de cada página ("1 Escolher › 2 Rateio feito"): a outra página se abre por ela -->
{#snippet paginas(agora: 1 | 2)}
  <nav class="paginas" aria-label="As duas páginas do rateio">
    {#if agora === 1}
      <span class="pag atual" aria-current="step"><Bola n={1} estado="agora" tam={22} />Escolher</span>
      <Icone nome="seta" tam={13} traco={2} />
      {#if um?.ultimo}<button type="button" class="pag" onclick={() => abrirRateio(um?.ultimo ?? null)} aria-label="Abrir o último rateio feito"><Bola n={2} estado="depois" tam={22} />Rateio feito</button>
      {:else}<span class="pag"><Bola n={2} estado="depois" tam={22} />Rateio feito</span>{/if}
    {:else}
      <button type="button" class="pag" onclick={() => ir({ tela: "rateio" })} aria-label="Voltar a escolher o que vai ratear"><Bola n={1} estado="ok" marca tam={22} />Escolher</button>
      <Icone nome="seta" tam={13} traco={2} />
      <span class="pag atual" aria-current="step"><Bola n={2} estado="agora" tam={22} />Rateio feito</span>
    {/if}
  </nav>
{/snippet}

<!-- os 60% divididos (o r21Divide): o título e o valor, a barra das 3 partes e os 3 blocos -->
{#snippet divisao(titulo: string, t: DivisaoRateio, p: PercentuaisRateio, extra?: Snippet)}
  <section class="cartao divide" class:cel={celular} aria-label={titulo}>
    <div class="d-cab"><span class="d-tit">{titulo}</span><strong class="d-val">{emReais(t.parteGeral)}</strong>{#if extra}{@render extra()}{/if}</div>
    <div class="barra" aria-hidden="true">
      <span class="b1" style:flex-grow={t.presidente || (t.parteGeral ? 0 : 3)}></span><span class="b2" style:flex-grow={t.tesouro || (t.parteGeral ? 0 : 6)}></span><span class="b3" style:flex-grow={t.convencao || (t.parteGeral ? 0 : 1)}></span>
    </div>
    <div class="blocos">
      {#each blocosDaDivisao(t, p, celular) as b, i (b.chave)}
        <div class="bloco b-{b.chave}">
          <span class="b-rot">{#if !celular}<span class="tile" aria-hidden="true"><Icone nome={["pessoa", "banco", "igreja"][i] ?? "pessoa"} tam={14} traco={2} /></span>{/if}<span class="b-nome">{b.rotulo}</span></span>
          <strong>{emReais(b.valor)}</strong>
          <span class="b-sub">{b.sub}</span>
        </div>
      {/each}
    </div>
  </section>
{/snippet}

{#snippet caixinhaDoCheck(marcado: boolean)}
  <span class="caixa" class:on={marcado} aria-hidden="true">{#if marcado}<Icone nome="check" tam={12} traco={3} />{/if}</span>
{/snippet}

{#snippet quarenta(texto: string)}
  <div class="quarenta"><Icone nome="casa" tam={14} traco={2} /><span><strong>40% da congregação: separado no repasse.</strong> {texto}</span></div>
{/snippet}

<div class="rateio" class:cel={celular}>
  {#if carregando && !um && !dois && !doLocal}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !um && !dois && !doLocal}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />

  {:else if nivel === "geral" && id === null && um}
    <!-- ===== a página 1: escolher o que vai ratear ===== -->
    {#if !celular}
      <header class="cab-pag">
        <div class="textos"><h1>Fazer o rateio</h1><p>{subDaPaginaUm(um.hoje, horaAgora())}</p></div>
        {@render paginas(1)}
        <button type="button" class="contorno" onclick={() => irItem("parametros")}><Icone nome="engrenagem" tam={17} traco={2} />Percentuais nos Parâmetros</button>
      </header>
    {/if}
    <section class={celular ? "periodo-cel" : "cartao periodo"} aria-label="O período">
      <div class="per-lin">
        <span class="rot-per" id="rt-per">Período</span>
        <div class="pilulas" role="radiogroup" aria-labelledby="rt-per">
          {#each periodos as x (x.chave)}
            <button type="button" role="radio" aria-checked={periodo === x.chave} class:marcada={periodo === x.chave} onclick={() => escolherPeriodo(x.chave)}>{x.rotulo}</button>
          {/each}
        </div>
      </div>
      {#if periodo === "outro"}
        <div class="outro">
          <label><span>de</span><input type="date" max={um.hoje} bind:value={outroDe} onchange={trocarOutro} /></label>
          <label><span>até</span><input type="date" max={um.hoje} bind:value={outroAte} onchange={trocarOutro} /></label>
        </div>
      {/if}
      {#if !celular}<p class="dica">Aparecem os repasses conferidos no período e ainda não rateados. Desmarque o que não quer ratear agora.</p>{/if}
    </section>

    {#if celular}
      <section class="cartao lista-cel" aria-label="Repasses conferidos">
        <h2>Repasses conferidos</h2>
        <ul>
          {#each um.repasses as x (x.id)}
            <li><button type="button" class="linha-cel" role="checkbox" aria-checked={marcados.has(x.id)} onclick={() => marcar(x.id)}>
              {@render caixinhaDoCheck(marcados.has(x.id))}
              <span class="oq"><span class="t">{x.congregacao}</span><span class="s">{subDoCandidatoCelular(x)}</span></span>
              <strong class="val">{emReais(x.parteGeral)}</strong>
            </button></li>
          {:else}<li class="vazio">Nenhum repasse conferido e ainda não rateado neste período.</li>{/each}
        </ul>
      </section>
      <div class="soma-cel"><span>{marcadosCelular(marcadosLista.length)}</span><strong>{emReais(totalMarcado)}</strong></div>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      <button type="button" class="ouro largo" disabled={gravando || !marcadosLista.length} aria-busy={gravando} onclick={() => void ratear()}><Icone nome="balanca" tam={18} traco={2} />{botaoRatear(marcadosLista.length)}</button>
    {:else}
      <div class="tab t1" role="table" aria-label="Os repasses conferidos e ainda não rateados">
        <div class="fila cab" role="row">
          <span role="columnheader"><button type="button" class="chk" role="checkbox" aria-checked={todosMarcados} aria-label="Marcar todos" onclick={marcarTodos} disabled={!um.repasses.length}>{@render caixinhaDoCheck(todosMarcados)}</button></span>
          <span role="columnheader">Repasse conferido</span><span role="columnheader">Período</span><span role="columnheader">Conferido em</span><span role="columnheader">Recibo</span>
          <span role="columnheader" class="dir">Os 60% da Geral</span>
        </div>
        {#each um.repasses as x (x.id)}
          <div class="fila" role="row">
            <span role="cell"><button type="button" class="chk" role="checkbox" aria-checked={marcados.has(x.id)} aria-label={`Ratear ${x.congregacao}, ${nomeDoMes(x.mes)}`} onclick={() => marcar(x.id)}>{@render caixinhaDoCheck(marcados.has(x.id))}</button></span>
            <span role="cell" class="nome">{x.congregacao}</span><span role="cell">{x.periodo}</span><span role="cell">{quandoConferido(x.conferidoEm)}</span>
            <span role="cell" class="suave">nº {x.recibo}</span><span role="cell" class="dir forte">{reais(x.parteGeral)}</span>
          </div>
        {:else}<p class="vazio pad">Nenhum repasse conferido e ainda não rateado neste período.</p>{/each}
        <div class="fila total" role="row">
          <span role="cell"></span><span role="cell">{marcadosTexto(marcadosLista.length, um.repasses.length)}</span><span role="cell"></span><span role="cell"></span><span role="cell"></span>
          <span role="cell" class="dir">{reais(totalMarcado)}</span>
        </div>
      </div>
      {#if um.alem}<p class="nota">Aparecem os {um.repasses.length} mais antigos de {um.quantos}: rateie estes, e os outros aparecem.</p>{/if}
      <div class="dois d1">
        <div class="pilha">
          <div class="fora"><Icone nome="relogio" tam={16} traco={2} /><span><strong>Não aparecem:</strong> {um.naoAparecem}</span></div>
          {@render quarenta(QUARENTA.pagina1)}
          {#if temProvisorio}<div class="prov"><Icone nome="alerta" tam={15} traco={2} /><span><strong>Provisório:</strong> {PROVISORIO}</span></div>{/if}
        </div>
        <section class="cartao vai" aria-label="O que vai dividir">
          <div class="v-cab"><h2>{vaiDividir(totalMarcado)}</h2><span>pelos Parâmetros</span></div>
          <p>{textoDosParametros(um.percentuais)}</p>
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <button type="button" class="ouro" disabled={gravando || !marcadosLista.length} aria-busy={gravando} onclick={() => void ratear()}><Icone nome="balanca" tam={18} traco={2} />{botaoRatear(marcadosLista.length)}</button>
        </section>
      </div>
    {/if}

  {:else if nivel === "geral" && id !== null && dois}
    <!-- ===== a página 2: o rateio feito ===== -->
    {#if celular}
      <p class="sub-cel">{subDaPaginaDois(dois, true)}</p>
      {@render divisao(tituloDaDivisao({ nivel: "geral" }), dois.total, dois.rateio.percentuais)}
      <section class="cartao lista-cel l2" aria-label="Os repasses deste rateio">
        <ul>
          {#each dois.linhas as x (x.id)}
            <li class="linha-cel" class:riscada={x.estornado}><span class="oq"><span class="t">{x.congregacao}</span><span class="s">{x.estornado ? `estornado · ${x.motivo ?? ""}` : `os 60%: ${emReais(x.parteGeral)}`}</span></span>
              <span class="per">{x.periodo}</span></li>
          {/each}
        </ul>
      </section>
      {@render quarenta(QUARENTA.celular)}
    {:else}
      <header class="cab-pag">
        <div class="textos"><h1>Rateio feito</h1><p>{subDaPaginaDois(dois, false)}</p></div>
        {@render paginas(2)}
        <button type="button" class="contorno" class:ativo={estornando} aria-pressed={estornando} onclick={abrirEstorno} disabled={!linhasAtivas.length}><Icone nome="voltar" tam={16} traco={2} />Corrigir com estorno</button>
        <button type="button" class="contorno" onclick={() => irItem("situacao-tesouro")}><Icone nome="banco" tam={17} traco={2} />Ver no tesouro</button>
      </header>
      {@render divisao(tituloDaDivisao({ nivel: "geral" }), dois.total, dois.rateio.percentuais)}
      <div class="tab t2" class:estorno={estornando} role="table" aria-label="Os repasses deste rateio">
        <div class="fila cab" role="row">
          {#if estornando}<span role="columnheader"></span>{/if}
          <span role="columnheader">Os repasses deste rateio</span><span role="columnheader">Recibo</span><span role="columnheader" class="dir">Os 60%</span>
          <span role="columnheader" class="dir">Presidente</span><span role="columnheader" class="dir">Tesouro Geral</span><span role="columnheader" class="dir">Convenção</span>
        </div>
        {#each dois.linhas as x (x.id)}
          <div class="fila" class:riscada={x.estornado} class:sel={paraEstornar.has(x.id)} role="row">
            {#if estornando}<span role="cell">{#if !x.estornado}<button type="button" class="chk" role="checkbox" aria-checked={paraEstornar.has(x.id)} aria-label={`Estornar ${x.congregacao}`} onclick={() => marcarEstorno(x)}>{@render caixinhaDoCheck(paraEstornar.has(x.id))}</button>{/if}</span>{/if}
            <span role="cell" class="quem"><strong>{x.congregacao}</strong><span class="peq">{` · ${x.periodo}`}</span>{#if x.estornado}<span class="motivo">estornado {dm(x.estornadoEm)}{x.estornadoPor ? `, ${x.estornadoPor}` : ""}: {x.motivo}</span>{/if}</span>
            <span role="cell" class="suave">{x.recibo}</span><span role="cell" class="dir forte">{reais(x.parteGeral)}</span>
            <span role="cell" class="dir">{reais(x.presidente)}</span><span role="cell" class="dir">{reais(x.tesouro)}</span><span role="cell" class="dir">{reais(x.convencao)}</span>
          </div>
        {/each}
        <div class="fila total" role="row">
          {#if estornando}<span role="cell"></span>{/if}
          <span role="cell">{quantosRepasses(dois.ativas)}</span><span role="cell"></span><span role="cell" class="dir">{reais(dois.total.parteGeral)}</span>
          <span role="cell" class="dir">{reais(dois.total.presidente)}</span><span role="cell" class="dir">{reais(dois.total.tesouro)}</span><span role="cell" class="dir">{reais(dois.total.convencao)}</span>
        </div>
      </div>
      {#if estornando}
        <section class="cartao acao" aria-label="Corrigir com estorno">
          <div class="ac-cab"><h2>Corrigir com estorno</h2><span>{dois.rateio.numero}</span></div>
          <p class="volta">{paraEstornar.size ? voltaDoEstorno(paraEstornar.size) : "Marque na tabela as linhas que vão sair deste rateio."}</p>
          <label class="campo"><span class="rotulo">O motivo<span class="obrig" aria-hidden="true">*</span></span>
            <textarea rows="2" maxlength="300" bind:value={motivo} placeholder="R$ 90,00 digitados a mais no relatório; o relatório vai ser refeito"></textarea></label>
          {#if erroEstorno}<p class="erro" role="alert">{erroEstorno}</p>{/if}
          <div class="botoes">
            <button type="button" class="contorno verm-b" disabled={gravando || !paraEstornar.size} aria-busy={gravando} onclick={() => void estornar()}>{botaoEstornar(paraEstornar.size)}</button>
            <button type="button" class="contorno" disabled={gravando} onclick={abrirEstorno}>Cancelar</button>
          </div>
          <p class="nota">Nada se apaga: a linha fica, riscada, com o motivo, e cada centro de custo recebe o estorno hoje, na trilha.</p>
        </section>
      {:else}
        <div class="dois d2">
          {@render quarenta(QUARENTA.pagina2)}
          <div class="estorno-ult">
            <Icone nome="voltar" tam={15} traco={2} />
            <span class="e-txt">{#if dois.ultimoEstorno}<strong>Último estorno:</strong> {dois.ultimoEstorno.texto}{:else}<strong>Nenhum estorno</strong> até hoje.{/if}</span>
            {#if dois.ultimoEstorno}<button type="button" class="link" onclick={() => abrirRateio(dois?.ultimoEstorno?.rateio ?? null)}>Ver a trilha ›</button>{/if}
          </div>
        </div>
      {/if}
    {/if}

  {:else if nivel !== "geral" && doLocal}
    <!-- ===== a congregação e a área: para onde foram os 60% ===== -->
    {@const lado = doLocal.nivel}
    {@const nome = nomeLocal}
    {#snippet seletor()}
      <SeletorCongregacao nivel={lado} rotulo="Vendo" congregacoes={congregacoesDoSeletor} atual={lado === "local" ? doLocal?.congregacaoId ?? null : escolhida} {celular}
        bind:aberto={seletorAberto} semEscolha={lado === "local" ? (doLocal?.congregacao ?? "A sua congregação") : celular ? `As ${doLocal?.congregacoes.length ?? 0} da ${doLocal?.area ?? "área"}` : `As ${doLocal?.congregacoes.length ?? 0} da área`}
        onescolher={escolherCongregacao} />
    {/snippet}
    {#snippet setas()}
      {#if vizinhos.antes || vizinhos.depois}
        <span class="setas">
          <button type="button" class="seta-mes" disabled={!vizinhos.antes} onclick={() => trocarMes(vizinhos.antes)} aria-label={vizinhos.antes ? `Ver ${nomeDoMes(vizinhos.antes)}` : "Nenhum mês antes"}><Icone nome="voltar" tam={14} traco={2.4} />{#if !celular && vizinhos.antes}{nomeDoMes(vizinhos.antes)}{/if}</button>
          <button type="button" class="seta-mes" disabled={!vizinhos.depois} onclick={() => trocarMes(vizinhos.depois)} aria-label={vizinhos.depois ? `Ver ${nomeDoMes(vizinhos.depois)}` : "Nenhum mês depois"}>{#if !celular && vizinhos.depois}{nomeDoMes(vizinhos.depois)}{/if}<Icone nome="seta" tam={14} traco={2.4} /></button>
        </span>
      {/if}
    {/snippet}
    {#if celular}
      {#if lado === "area"}{@render seletor()}{/if}
    {:else}
      <header class="cab-pag"><div class="textos"><h1>Rateio</h1><p>{subDoTituloDaCongregacao({ nivel: lado, nome: lado === "local" ? doLocal.congregacao : (doLocal.area ?? null) })}</p></div>{@render seletor()}</header>
    {/if}
    {#if !(celular && seletorAberto)}
      {@const aviso = avisoDoRateio({ nivel: lado, nome: lado === "local" ? doLocal.congregacao : doLocal.area })}
      <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>{aviso.forte}</strong>{aviso.resto}</p></div>
      {@render divisao(tituloDaDivisao({ nivel: lado, nome, mes: doLocal.mes }), doLocal.total, PADRAO, setas)}
      {#if celular}
        <section class="cartao lista-cel l2" aria-label="Para onde foram os 60%">
          <ul>
            {#each doLocal.linhas as x (x.id)}
              {@const l = linhaCelularDaCongregacao(x, lado)}
              <li class="linha-cel"><span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}</span></span><strong class="val">{emReais(x.parteGeral)}</strong></li>
            {:else}<li class="vazio">Nenhum rateio dos 60% em {nomeDoMes(doLocal.mes)}.</li>{/each}
          </ul>
        </section>
        {@render quarenta(lado === "local" ? QUARENTA.localCelular : QUARENTA.areaCelular)}
      {:else}
        <div class="tab t3" role="table" aria-label="Para onde foram os 60%">
          <div class="fila cab" role="row">{#each colunasDaCongregacao(lado) as col (col)}<span role="columnheader">{col}</span>{/each}</div>
          {#each doLocal.linhas as x (x.id)}
            {@const cs = celulasDaCongregacao(x, lado)}
            <div class="fila" role="row"><span role="cell" class="nome">{cs[0]}</span><span role="cell">{cs[1]}</span><span role="cell">{cs[2]}</span><span role="cell" class="forte">{emReais(x.parteGeral)}</span></div>
          {:else}<p class="vazio pad">Nenhum rateio dos 60% em {nomeDoMes(doLocal.mes)}.</p>{/each}
        </div>
        {@render quarenta(lado === "local" ? QUARENTA.local(doLocal.congregacao ?? "a sua congregação") : QUARENTA.area)}
      {/if}
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:disabled { cursor: default; }
  .rateio { display: flex; flex-direction: column; gap: 12px; }
  .rateio.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 12px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; min-width: 0; }
  .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.d1 { grid-template-columns: 1.1fr 1fr; }
  .dois.d2 { grid-template-columns: 1fr 1.2fr; }
  .vazio { font-size: 13px; color: var(--sv-suave); list-style: none; padding: 10px 0; }
  .vazio.pad { padding: 12px 16px; border-top: 1px solid var(--sv-linha); }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .suave { color: var(--sv-suave); }
  .forte { font-weight: 700; color: var(--sv-titulo); }
  .dir { text-align: right; }
  /* as duas páginas (o r21Pag) */
  .paginas { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; white-space: nowrap; flex: none; color: var(--sv-suave); }
  .pag { display: flex; align-items: center; gap: 6px; color: var(--sv-suave); border: 0; background: none; padding: 0; font-size: inherit; font-weight: inherit; min-height: 32px; }
  .pag.atual { color: var(--sv-titulo); }
  button.pag:hover { text-decoration: underline; text-underline-offset: 2px; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: none; }
  .contorno :global(svg) { color: var(--sv-suave); }
  .contorno.ativo { background: var(--sv-mod-fundo); border-color: var(--sv-mod); }
  .contorno[disabled] { opacity: .6; }
  .verm-b { border-color: #B91C1C; color: #B91C1C; font-weight: 700; }
  :global(html[data-tema="escuro"]) .verm-b { border-color: #FCA5A5; color: #FCA5A5; }
  .pag:focus-visible, .contorno:focus-visible, .chk:focus-visible, .linha-cel:focus-visible, .pilulas button:focus-visible, button.ouro:focus-visible, .link:focus-visible,
  .seta-mes:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  /* o período (o r18Escolha) */
  .periodo { padding: 10px 16px; display: flex; flex-direction: column; gap: 6px; }
  .periodo-cel { display: flex; flex-direction: column; gap: 6px; }
  .per-lin { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .rot-per { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .pilulas { display: flex; gap: 6px; flex-wrap: wrap; }
  .pilulas button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .cel .pilulas button { height: 34px; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .outro { display: flex; gap: 10px; flex-wrap: wrap; }
  .outro label { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--sv-suave); }
  .outro input { height: 34px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); color: var(--sv-titulo); font: inherit; font-size: 13.5px; }
  .dica { font-size: 12.5px; color: var(--sv-suave); }
  /* a caixinha marcada (o caixa do desenho) */
  .caixa { width: 18px; height: 18px; border-radius: 5px; flex: none; display: flex; align-items: center; justify-content: center; box-shadow: inset 0 0 0 1.5px var(--sv-campo-borda); color: #FFFFFF; }
  .caixa.on { background: var(--fin-forte); box-shadow: none; color: var(--fin-forte-texto); }
  .chk { border: 0; background: none; padding: 0; width: 30px; height: 30px; display: flex; align-items: center; justify-content: flex-start; }
  /* as tabelas (o desenho: 34 px de cabeçalho, linhas de 32 px, o total com a borda de 2 px) */
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .fila { display: grid; gap: 10px; padding: 0 16px; align-items: center; border-top: 1px solid var(--sv-linha); font-size: 13px; color: var(--sv-texto); font-variant-numeric: tabular-nums; }
  .fila > :global(*) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fila.cab { border-top: 0; height: 34px; background: var(--sv-fundo); font-size: 12px; font-weight: 700; color: var(--sv-suave); }
  .fila.total { min-height: 38px; border-top: 2px solid var(--sv-borda); font-size: 13.5px; font-weight: 800; color: var(--sv-titulo); }
  .t1 .fila { grid-template-columns: 30px 1.5fr 1fr 1fr 1fr 1.1fr; min-height: 32px; }
  .t2 .fila { grid-template-columns: 1.6fr .95fr 1fr 1fr 1fr 1fr; min-height: 27px; }
  .t2.estorno .fila { grid-template-columns: 30px 1.6fr .95fr 1fr 1fr 1fr 1fr; min-height: 32px; }
  .t2 .fila.cab { height: 32px; }
  .t2 .fila.total { min-height: 34px; font-size: 13px; }
  .t3 .fila { grid-template-columns: 1.4fr 1.2fr 1.2fr 1fr; min-height: 44px; font-size: 13.5px; font-variant-numeric: normal; }
  .t3 .fila.cab { height: 38px; font-size: 12.5px; }
  .nome { color: var(--sv-titulo); font-weight: 600; }
  .t1 .nome { font-weight: 700; }
  .quem strong { color: var(--sv-titulo); }
  .quem .peq { font-size: 11.5px; color: var(--sv-suave); }
  .quem .motivo { display: block; font-size: 11.5px; color: #B91C1C; white-space: normal; text-decoration: none; }
  :global(html[data-tema="escuro"]) .quem .motivo { color: #FCA5A5; }
  .fila.riscada strong, .fila.riscada .forte, .fila.riscada .dir { text-decoration: line-through; color: var(--sv-suave); }
  .fila.sel { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  /* as caixas tracejadas de baixo */
  .fora { display: flex; align-items: flex-start; gap: 10px; padding: 9px 14px; border-radius: 12px; border: 1.5px dashed var(--sv-campo-borda); font-size: 12.5px; color: var(--sv-texto); line-height: 1.4; }
  .fora :global(svg) { color: var(--sv-suave); margin-top: 1px; }
  .fora strong, .prov strong { color: var(--sv-titulo); }
  .quarenta { display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 10px; border: 1px dashed var(--sv-campo-borda); font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  .quarenta :global(svg) { flex: none; }
  .quarenta strong { color: var(--sv-texto); }
  .prov { display: flex; align-items: flex-start; gap: 8px; padding: 8px 12px; border-radius: 10px; background: #FFF8E1; border: 1px solid #F2D27A; font-size: 12.5px; color: var(--sv-texto); line-height: 1.4; }
  .prov :global(svg) { color: #7A5800; flex: none; margin-top: 1px; }
  :global(html[data-tema="escuro"]) .prov { background: #2A2410; border-color: #5C4A12; }
  /* o cartão "Vai dividir" */
  .vai { padding: 11px 16px; display: flex; flex-direction: column; gap: 8px; }
  .v-cab { display: flex; align-items: baseline; gap: 8px; }
  .v-cab h2 { flex: 1; }
  .v-cab span { font-size: 12px; color: var(--sv-suave); }
  .vai p { font-size: 12.5px; color: var(--sv-texto); line-height: 1.45; }
  button.ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; }
  button.ouro[disabled] { opacity: .6; }
  button.ouro.largo { width: 100%; }
  .erro { font-size: 13px; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .erro { color: #FCA5A5; }
  /* a divisão dos 60% (o r21Divide) */
  .divide { padding: 12px 16px; display: flex; flex-direction: column; gap: 8px; }
  .divide.cel { padding: 10px 12px; }
  .d-cab { display: flex; align-items: baseline; gap: 10px; }
  .d-tit { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .cel .d-tit { font-size: 12.5px; }
  .d-val { font-size: 22px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; flex: 1; white-space: nowrap; }
  .cel .d-val { font-size: 18px; }
  .barra { display: flex; height: 8px; border-radius: 4px; overflow: hidden; gap: 2px; }
  .barra span { flex-basis: 0; min-width: 0; }
  .b1 { background: #0F766E; }
  .b2 { background: #14B8A6; }
  .b3 { background: #115E59; }
  :global(html[data-tema="escuro"]) .b1 { background: #5EEAD4; }
  :global(html[data-tema="escuro"]) .b2 { background: #2DD4BF; }
  :global(html[data-tema="escuro"]) .b3 { background: #99F6E4; }
  .blocos { display: flex; gap: 10px; }
  .cel .blocos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .bloco { min-width: 0; border-radius: 12px; padding: 10px 13px; background: #DDF3EF; display: flex; flex-direction: column; gap: 2px; line-height: 1.3; }
  .cel .bloco { padding: 8px 10px; }
  .b-presidente { flex: 4.6 1 0; }
  .b-tesouro { flex: 7.6 1 0; }
  .b-convencao { flex: 2.6 1 0; }
  :global(html[data-tema="escuro"]) .bloco { background: #0F3D3A; }
  .b-rot { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .b-nome { font-size: 12.5px; font-weight: 700; color: #0F766E; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cel .b-nome { font-size: 11.5px; }
  :global(html[data-tema="escuro"]) .b-nome { color: #5EEAD4; }
  .bloco strong { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .bloco strong { font-size: 15px; }
  .b-sub { font-size: 11.5px; color: var(--sv-suave); }
  .cel .b-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile { width: 26px; height: 26px; border-radius: 7px; background: var(--sv-mod-fundo); color: var(--sv-mod); display: flex; align-items: center; justify-content: center; flex: none; }
  .setas { display: flex; gap: 6px; flex: none; }
  .seta-mes { height: 30px; padding: 0 10px; border-radius: 15px; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); font-size: 12.5px; font-weight: 600;
    display: inline-flex; align-items: center; gap: 4px; }
  .seta-mes[disabled] { opacity: .45; }
  /* o último estorno */
  .estorno-ult { display: flex; align-items: center; gap: 10px; padding: 7px 14px; border-radius: 12px; border: 1px solid var(--sv-borda); font-size: 12.5px; color: var(--sv-texto); }
  .estorno-ult :global(svg) { color: var(--sv-suave); flex: none; }
  .e-txt { flex: 1; min-width: 0; line-height: 1.35; }
  .e-txt strong { color: var(--sv-titulo); }
  .link { border: 0; background: none; padding: 0; color: var(--sv-link); font-size: inherit; font-weight: 700; white-space: nowrap; min-height: 32px; }
  /* o cartão do estorno */
  .acao { padding: 12px 16px; display: flex; flex-direction: column; gap: 9px; }
  .ac-cab { display: flex; align-items: baseline; gap: 8px; }
  .ac-cab h2 { flex: 1; }
  .ac-cab span { font-size: 12.5px; color: var(--sv-suave); }
  .volta { font-size: 13px; font-weight: 700; color: var(--sv-titulo); }
  .campo { display: flex; flex-direction: column; gap: 5px; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  textarea { font: inherit; font-size: 14px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); color: var(--sv-titulo); resize: vertical; }
  textarea:focus { outline: none; box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .botoes { display: flex; gap: 8px; flex-wrap: wrap; }
  /* o aviso azul (o r16aAviso) */
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
  /* o celular */
  .sub-cel { font-size: 12.5px; color: var(--sv-suave); }
  .lista-cel { padding: 6px 12px; }
  .lista-cel h2 { font-size: 15px; padding: 4px 0 2px; }
  .lista-cel ul { list-style: none; margin: 0; padding: 0; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .linha-cel { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 42px; border: 0; background: none; padding: 0; text-align: left; color: inherit; }
  .l2 { padding: 0 12px; }
  .l2 .linha-cel { min-height: 52px; }
  .oq { display: flex; flex-direction: column; flex: 1; min-width: 0; line-height: 1.25; }
  .oq .t { font-size: 13px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .l2 .oq .t { font-size: 14px; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .l2 .oq .s { font-size: 12px; }
  .val { font-size: 13px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .per { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .linha-cel.riscada .t { text-decoration: line-through; color: var(--sv-suave); }
  .soma-cel { display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 800; color: var(--sv-titulo); }
  .soma-cel span { flex: 1; }
</style>
