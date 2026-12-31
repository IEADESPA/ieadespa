<!-- O fechamento do mês pelo Conselho Fiscal (parte 11b, issue #135; rodada 28, "r28-fechamento", versão única, com o "reabrir" da r27).
     - O Conselho Fiscal CONFERE: os 4 números, a fila do que espera o voto dele (Todas, Entradas, Despesas) e, à direita, a nota aberta com o
       comprovante e as 3 conferências (no celular, a nota da vez). O pedido de correção abre o "antes e depois" com a trilha. Depois do fim do
       mês, o fechamento final (os 5 passos, a lista e o voto); o último mês fechado reabre com a maioria e o Ministério.
     - A despesa da congregação (#218; rodada 38, "depois", o Conselho Fiscal): entra na fila quando a Geral paga ou repõe, com o ícone, a nota e o
       comprovante no cartão. Sem a nota, espera na fila e só é conferida quando a nota chegar.
     - A Tesouraria Geral e a congregação ACOMPANHAM as notas delas numa tabela (a marca da conferência e o que fazer: corrigir o problema; a
       Geral pede a correção da nota travada). A área vê cada congregação dela em números.
     - No celular, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), também os filtros da fila, o comprovante da nota no
       pedido de correção, a trilha da nota (no pedido e na correção, embaixo) e a data da prestação de contas no voto final.
     O servidor diz o nível e confere tudo de novo; os textos estão em ../fechamento.ts. -->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import Bola from "./repasses/Bola.svelte";
  import { barra, soVeOFinanceiro, temConselhoFiscal } from "../estado.svelte";
  import type { DespesaNaFila, NotaComTrilha, NotaFech, PainelFechamento } from "../tipos";
  import { lerArquivo, type Comprovante } from "../caixa";
  import { centavos, emReais, nomeDoMes, NomeDoMes, soValor } from "../lancamentos";
  import { horaAgora } from "../saldos";
  import { acaoDaLinha, botoesDaReabertura, notasDaTabela, anexoDaNota, avisoDoFinal, avisoDoLocal, conferirNota, conferirPedido, dataBr, diferencaTexto, estadoDoPassoFinal, etiquetaDaCorrecao,
    etiquetaDaReabertura, etiquetaDasTravadas, etiquetaDoMes, etiquetaDoVotoFinal, etiquetaTravada, fatosDaNota, fatosDoPedido, filaDoConselho, FILTROS,
    anexosDaDespesa, avisoSemNota, fatosDaDespesa, informarPrestacao, atalhoDaCorrecao, lerAtaReabertura, linhasDasCorrigidas, lerComprovanteNota, lerFechamento, lerNotaFechamento, linhasDaTrilha, marcaDaNota, notaDaConferencia, notaSemConferir,
    notaSemVotoFinal, numerosDaArea, numerosDaAreaCelular, numerosDoConselho, numerosDoLocalCelular, PASSOS_FINAL, passosDaReabertura, pedidoDaReabertura, pedirCorrecaoNota,
    pedirReabertura, prestacaoTexto, problemaTexto, registrarMinisterio, responderNota, subDaAuditoria, subDaCorrecao, subDaLinhaArea, subDaReabertura,
    subDoFinal, subDoPedido, tituloDaAuditoria, tituloDaCorrecao, tituloDaReabertura, tituloDoFinal, tituloNaTabela, travadaTexto, tresTexto, trilhaDaReabertura,
    vistaInicial, votarCorrecaoNota, votarFechamento, votarReabertura, votosDaConferencia, votosDaCorrecao, votosDaReabertura, votosDoFinal,
    type FiltroDaFila, type LinhaDeVoto, type Tom, type VistaDoConselho } from "../fechamento";

  /** vistaPedida "reabrir": a tela abre em reabrir o último mês fechado (o Relatório do mês do Conselho Fiscal leva para lá) */
  interface Props { celular: boolean; vistaPedida?: "reabrir" | null }
  let { celular, vistaPedida = null }: Props = $props();

  type Vista = VistaDoConselho | "correcao" | "pedido";
  let painel = $state.raw<PainelFechamento | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let pedido = 0;
  let vista = $state<Vista>("auditoria");
  /** a nota com a trilha (o pedido de correção da Geral e o Conselho que confere o pedido) */
  let detalhe = $state.raw<NotaComTrilha | null>(null);
  let hora = $state(horaAgora());
  // o conselheiro: a fila, a nota aberta (no celular, a da vez) e o problema
  let filtro = $state<FiltroDaFila>("Todas");
  let escolhida = $state<string | null>(null);
  let listaCelular = $state(false);
  let escrevendo = $state(false);
  let motivo = $state("");
  let enviando = $state(false);
  let erroAcao = $state("");
  // a tesouraria: o problema corrigido
  let respostas = $state<Record<string, string>>({});
  // a Geral: o pedido de correção
  let valorCerto = $state("");
  let justificativa = $state("");
  // o voto final e a prestação de contas
  let prestacao = $state("");
  // a reabertura
  let motivoReabertura = $state("");
  let dataMinisterio = $state("");
  let ata = $state.raw<Comprovante | null>(null);
  // a área
  let atual = $state<number | null>(null);
  let seletorAberto = $state(false);

  const conselho = $derived(painel?.nivel === "conselho");
  /** quem só vê o Financeiro (#142) acompanha o fechamento da tesouraria: sem corrigir a nota nem pedir correção */
  const soVe = soVeOFinanceiro();
  const nivel = $derived(painel?.nivel ?? "local");
  const hoje = $derived(painel?.hoje ?? "");
  const mes = $derived(painel?.mes ?? "");
  const fila = $derived(painel ? filaDoConselho(painel, filtro, celular ? 99 : 6) : { vistas: [], resto: "", total: 0 });
  const filaToda = $derived(painel ? filaDoConselho(painel, filtro, 999).vistas : []);
  /** a nota do cartão: a escolhida, ou a 1ª da fila que já posso conferir (a despesa sem a nota espera) */
  const aberta = $derived.by((): NotaFech | null => {
    if (!painel) return null;
    const id = escolhida ?? (filaToda.find((x) => x.posso) ?? filaToda[0])?.id ?? null;
    return painel.notas.find((n) => n.id === id) ?? null;
  });
  const posicao = $derived(aberta ? filaToda.findIndex((x) => x.id === aberta.id) + 1 : 0);
  const semNota = $derived(painel ? avisoSemNota(painel, celular) : null);
  const problemas = $derived(painel ? painel.notas.filter((n) => n.estado === "problema") : []);
  const final = $derived(painel?.final ?? null);
  const ultimo = $derived(painel?.ultimoFechado ?? null);
  const reab = $derived(ultimo?.reabertura && ultimo.reabertura.situacao === "PEDIDA" ? ultimo.reabertura : null);
  const eu = $derived(painel ? (painel.final?.votos.find((v) => v.eu)?.id ?? painel.notas[0]?.votos.find((v) => v.eu)?.id ?? 0) : 0);
  const congsArea = $derived(painel?.congregacoes ?? []);
  const vistasArea = $derived(atual === null ? congsArea : congsArea.filter((c) => c.id === atual));

  $effect(() => { untrack(() => void carregar(false)); });
  // a barra do alto: o passo a mais (o fechamento final, a reabertura, o pedido de correção) volta para a auditoria
  $effect(() => {
    const v = vista, m = mes, d = detalhe;
    const passo = v === "final" ? { rotulo: "Fechamento final", voltar: () => irPara("auditoria") }
      : v === "reabrir" && ultimo ? { rotulo: `Reabrir ${nomeDoMes(ultimo.mes)}`, voltar: () => irPara("auditoria") }
      : v === "correcao" && d ? { rotulo: "Pedido de correção", voltar: () => irPara("auditoria") }
      : v === "pedido" && d ? { rotulo: "Pedir correção", voltar: () => irPara("auditoria") }
      : celular && listaCelular ? { rotulo: "Esperando você", voltar: () => { listaCelular = false; } } : null;
    barra.passo = passo;
    // o título do celular: o do passo (o desenho: "Pedido de correção"), ou o da auditoria
    barra.tituloCelular = passo && v !== "auditoria" && v !== "final" ? passo.rotulo : v === "auditoria" && painel && nivel !== "geral" ? `Auditoria de ${nomeDoMes(m)}` : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(manter: boolean): Promise<void> {
    const meu = ++pedido;
    if (!manter) carregando = true;
    const r = await lerFechamento(null, temConselhoFiscal());
    if (meu !== pedido) return;
    carregando = false;
    hora = horaAgora();
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    falha = "";
    painel = r.dados;
    if (!manter) vista = untrack(() => vistaPedida) === "reabrir" && r.dados.ultimoFechado && r.dados.nivel === "conselho" ? "reabrir" : vistaInicial(r.dados);
  }
  function irPara(v: Vista): void {
    vista = v;
    detalhe = null;
    erroAcao = "";
    escrevendo = false;
    motivo = "";
    const c = document.querySelector(".conteudo");
    if (c) c.scrollTop = 0;
  }
  async function abrirDetalhe(id: string, v: "correcao" | "pedido"): Promise<void> {
    erroAcao = "";
    const r = await lerNotaFechamento(id, v === "correcao");
    if (!r.ok) { avisarFalha(r); return; }
    irPara(v);
    detalhe = r.dados;
    valorCerto = "";
    justificativa = "";
  }
  async function recarregarDetalhe(): Promise<void> {
    if (!detalhe) return;
    const r = await lerNotaFechamento(detalhe.nota.id, vista === "correcao");
    if (r.ok) detalhe = r.dados;
  }
  /** cada ação: grava, recarrega o painel (e a nota aberta) e limpa o formulário; a recusa fica escrita no cartão */
  async function agir(fazer: () => Promise<{ ok: boolean; mensagem?: string; jaAvisado?: boolean }>, depois?: () => void): Promise<void> {
    if (enviando) return;
    enviando = true;
    erroAcao = "";
    const r = await fazer();
    enviando = false;
    if (!r.ok) { erroAcao = r.mensagem ?? "Não deu certo. Tente de novo."; return; }
    escrevendo = false;
    motivo = "";
    depois?.();
    await carregar(true);
    await recarregarDetalhe();
  }
  function conferir(n: NotaFech, voto: "CONFERE" | "PROBLEMA"): void {
    if (voto === "PROBLEMA" && !motivo.trim()) { erroAcao = "Escreva qual é o problema: a tesouraria corrige antes de travar."; return; }
    void agir(() => conferirNota(n.id, voto, motivo.trim()), () => { escolhida = null; });
  }
  function escolher(id: string): void {
    escolhida = id;
    escrevendo = false;
    motivo = "";
    erroAcao = "";
    listaCelular = false;
  }
  function responder(n: NotaFech): void {
    const t = (respostas[n.id] ?? "").trim();
    if (!t) { erroAcao = "Conte o que foi corrigido: o Conselho Fiscal confere de novo."; return; }
    void agir(() => responderNota(n.id, t), () => { respostas = { ...respostas, [n.id]: "" }; });
  }
  function mandarPedido(n: NotaFech): void {
    const e = conferirPedido({ antes: n.valor, valor: valorCerto, justificativa });
    if (e) { erroAcao = e; return; }
    void agir(() => pedirCorrecaoNota(n.id, valorCerto, justificativa.trim()), () => { valorCerto = ""; justificativa = ""; });
  }
  function votarCorrecao(id: number, voto: "ACEITA" | "RECUSA"): void {
    if (voto === "RECUSA" && !motivo.trim()) { erroAcao = "Escreva por que não aceita: a Tesouraria Geral vê o motivo."; return; }
    void agir(() => votarCorrecaoNota(id, voto, motivo.trim()));
  }
  function votarFinal(voto: "FECHAR" | "AINDA_NAO"): void {
    if (voto === "AINDA_NAO" && !motivo.trim()) { erroAcao = "Escreva por que ainda não: os outros conselheiros veem o motivo."; return; }
    void agir(() => votarFechamento(mes, voto, motivo.trim()));
  }
  function guardarPrestacao(): void {
    if (!prestacao) { erroAcao = "Escolha o dia da prestação de contas."; return; }
    void agir(() => informarPrestacao(mes, prestacao), () => { prestacao = ""; });
  }
  function pedirAReabertura(m: string): void {
    if (!motivoReabertura.trim()) { erroAcao = "Escreva o motivo: o que precisa ser corrigido e por quê."; return; }
    void agir(() => pedirReabertura(m, motivoReabertura.trim()), () => { motivoReabertura = ""; });
  }
  function registrar(id: number): void {
    if (!dataMinisterio) { erroAcao = "Escolha a data da reunião do Ministério."; return; }
    void agir(() => registrarMinisterio(id, dataMinisterio, ata), () => { dataMinisterio = ""; ata = null; });
  }
  async function escolherAta(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    const r = await lerArquivo(f);
    if (typeof r === "string") { erroAcao = r; return; }
    erroAcao = "";
    ata = r;
  }
  async function abrirEndereco(fazer: () => Promise<{ ok: true; dados: { url: string } } | { ok: false; mensagem: string; jaAvisado: boolean; cancelado: boolean }>): Promise<void> {
    const r = await fazer();
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }

  /** "Ana Lúcia Ramos" → "AL"; "Paulo Mendes (você)" → "PM" */
  const iniciais = (nome: string): string => nome.replace(/\(.*\)/, "").trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÁÉÍÓÚ]/.test(p)).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const tom = (t: Tom): string => t || "cinza";
</script>

{#snippet etiqueta(texto: string, t: Tom | "cinza")}<span class="etiqueta {t || 'cinza'}">{texto}</span>{/snippet}

{#snippet ajuda(forte: string, resto: string, alerta = false)}
  <div class="aviso-info" class:alerta><Icone nome={alerta ? "alerta" : "ajudaQ"} tam={17} traco={2} /><p>{#if forte}<strong>{forte}</strong>{" "}{/if}{resto}</p></div>
{/snippet}

{#snippet cabeca(titulo: string, sub: string, direita?: Snippet)}
  {#if !celular}
    <div class="cab-pag">
      <div class="textos"><h1>{titulo}</h1><p>{sub}</p></div>
      {#if direita}{@render direita()}{/if}
    </div>
  {/if}
{/snippet}

<!-- as 3 bolinhas da conferência e o "1 de 3" -->
{#snippet tres(n: number, sem = false)}
  <span class="tres" aria-label={`${tresTexto(n)} conferiram`}>{#each [0, 1, 2] as i (i)}<span class="bol" class:cheia={i < n}></span>{/each}{#if !sem}<span class="tx">{tresTexto(n)}</span>{/if}</span>
{/snippet}

{#snippet marca(n: NotaFech)}
  {@const m = marcaDaNota(n)}
  {#if m.tipo === "travada"}<span class="etiqueta verde com-ic"><Icone nome="cadeado" tam={12} traco={2.4} />travada</span>
  {:else if m.tipo === "problema"}{@render etiqueta("com problema", "verm")}
  {:else if m.tipo === "semNota"}<span class="etiqueta verm com-ic"><Icone nome="camera" tam={12} traco={2.4} />falta a nota</span>
  {:else if m.tipo === "correcao"}{@render etiqueta("correção pedida", "roxo")}
  {:else}{@render tres(m.confere)}{/if}
{/snippet}

{#snippet numeros(itens: readonly { valor: string; rotulo: string; sub?: string; tom: Tom }[], abrir?: (rotulo: string) => (() => void) | null)}
  <div class="numeros" style:--colunas={itens.length}>
    {#each itens as x (x.rotulo)}
      {@const fazer = abrir?.(x.rotulo) ?? null}
      {#if fazer}
        <button type="button" class="numero abre" onclick={fazer}><span class="rot">{x.rotulo}</span><strong class={x.tom}>{x.valor}</strong>{#if x.sub && !celular}<span class="sub">{x.sub} ›</span>{/if}</button>
      {:else}
        <div class="numero"><span class="rot">{x.rotulo}</span><strong class={x.tom}>{x.valor}</strong>{#if x.sub && !celular}<span class="sub">{x.sub}</span>{/if}</div>
      {/if}
    {/each}
  </div>
{/snippet}

{#snippet votos(linhas: readonly LinhaDeVoto[], rotulo: string)}
  <ul class="votos" aria-label={rotulo}>
    {#each linhas as v (v.id)}
      <li>
        <span class="av {v.estado}" aria-hidden="true">{#if v.estado === "sim"}<Icone nome="check" tam={15} traco={3} />{:else if v.estado === "nao"}<Icone nome="fechar" tam={14} traco={3} />{:else}{iniciais(v.nome)}{/if}</span>
        <span class="oq"><span class="t">{v.nome}</span><span class="s">conselheiro</span></span>
        <span class="v-tx {v.estado}">{v.texto}</span>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet fatos(linhas: readonly [string, string][], largos = false)}
  <dl class="fatos" class:largos>{#each linhas as [r, v] (r)}<div><dt>{r}</dt><dd>{#each v.split("\n") as x, i (i)}<span>{x}</span>{/each}</dd></div>{/each}</dl>
{/snippet}

{#snippet anexo(n: NotaFech)}
  {@const a = anexoDaNota(n)}
  {#if a}
    <div class="anexo"><Icone nome="doc" tam={17} traco={2} /><span class="oq"><span class="t">{a.nome}</span><span class="s">{a.sub}</span></span>
      <button type="button" class="link" onclick={() => void abrirEndereco(() => lerComprovanteNota(n.id))}>Abrir ›</button></div>
  {/if}
{/snippet}

<!-- a nota e o comprovante da despesa da congregação -->
{#snippet anexosDespesa(n: NotaFech, d: DespesaNaFila)}
  {#each anexosDaDespesa(n, d) as a (a.qual)}
    <div class="anexo"><span class="quadro azul"><Icone nome="doc" tam={17} traco={2} /></span><span class="oq"><span class="t">{a.nome}</span><span class="s">{a.sub}</span></span>
      <button type="button" class="link" onclick={() => void abrirEndereco(() => lerComprovanteNota(n.id, a.qual))}>Abrir ›</button></div>
  {/each}
{/snippet}

{#snippet trilha(linhas: readonly { quando: string; quem: string; resto: string }[])}
  <ol class="trilha">{#each linhas as x, i (i)}<li><strong class="q">{x.quando}</strong><span>{#if x.quem}<strong>{x.quem}</strong>{/if}{x.resto}</span></li>{/each}</ol>
{/snippet}

<!-- a trilha da nota (no celular, embaixo dos cartões: a regra dele de 11/12, o celular tem o que o notebook tem) -->
{#snippet cartaoTrilha(d: NotaComTrilha, fim = "")}
  <section class="cartao bloco" aria-label="A trilha desta nota"><div class="c-cab"><h2>A trilha desta nota</h2></div>{@render trilha(linhasDaTrilha(d.trilha))}
    {#if fim}<p class="nota">{fim}</p>{/if}</section>
{/snippet}

{#snippet erro()}{#if erroAcao}<p class="erro" role="alert">{erroAcao}</p>{/if}{/snippet}

{#snippet motivoCampo(rotulo: string, dica: string)}
  <label class="campo"><span class="rotulo">{rotulo}<span class="obrig" aria-hidden="true">*</span></span>
    <textarea rows="3" maxlength="300" bind:value={motivo} placeholder={dica}></textarea></label>
{/snippet}

<!-- o cartão da nota que o conselheiro confere -->
{#snippet cartaoNota(n: NotaFech)}
  <section class="cartao conferir" aria-label={`Conferir: ${n.titulo}`}>
    <div class="c-cab"><h2>{n.titulo}</h2>{@render marca(n)}</div>
    {#if n.despesa}
      <strong class="grande">{emReais(n.valor)}</strong>
      {@render fatos(fatosDaDespesa(n, n.despesa, celular), !celular)}
      {@render anexosDespesa(n, n.despesa)}
    {:else}
      <div class="grande-l"><strong class="grande">{emReais(n.valor)}</strong><span class="peq">{n.natureza}</span></div>
      {@render fatos(fatosDaNota(n, celular))}
      {@render anexo(n)}
      {@render votos(votosDaConferencia(n), "As conferências do Conselho Fiscal")}
    {/if}
    {#if n.possoConferir}
      {#if escrevendo}
        {@render motivoCampo("Qual é o problema?", "A tesouraria vê o que você escreveu e corrige antes de travar.")}
        {@render erro()}
        <div class="botoes">
          <button type="button" class="contorno verm-b" disabled={enviando} aria-busy={enviando} onclick={() => conferir(n, "PROBLEMA")}>Mandar o problema à tesouraria</button>
          <button type="button" class="contorno" disabled={enviando} onclick={() => { escrevendo = false; motivo = ""; erroAcao = ""; }}>Cancelar</button>
        </div>
      {:else}
        {@render erro()}
        <div class="botoes" class:desp={!!n.despesa}>
          <button type="button" class="ouro" disabled={enviando} aria-busy={enviando} onclick={() => conferir(n, "CONFERE")}><Icone nome="check" tam={17} traco={2.4} />Conferi: está certa</button>
          <button type="button" class="contorno" disabled={enviando} onclick={() => { escrevendo = true; erroAcao = ""; }}><Icone nome="alerta" tam={16} traco={2.2} />{n.despesa ? (celular ? "Problema" : "Achei um problema") : "Tem um problema"}</button>
        </div>
      {/if}
      {#if !n.despesa}<p class="nota">{notaDaConferencia(n, celular)}</p>{/if}
    {:else}
      <p class="nota">{notaSemConferir(n)}</p>
    {/if}
  </section>
{/snippet}

<!-- a fila do conselheiro (no celular, a lista que o "voltar" abre) -->
{#snippet filaConselho(p: PainelFechamento)}
  <section class="cartao lista" aria-label="Esperando você">
    <div class="l-cab">
      <h2>Esperando você ({fila.total})</h2>
      <div class="chips" role="group" aria-label="Mostrar">
        {#each FILTROS as f (f)}<button type="button" class="chip" class:marcado={filtro === f} aria-pressed={filtro === f} onclick={() => { filtro = f; }}>{f}{#if filtro === f && f !== "Todas"}<Icone nome="fechar" tam={12} traco={2.6} />{/if}</button>{/each}
      </div>
    </div>
    {#each fila.vistas as x (x.id)}
      <button type="button" class="lin-fila" class:sel={aberta?.id === x.id} aria-current={aberta?.id === x.id ? "true" : undefined} onclick={() => escolher(x.id)}>
        {#if x.icone}<span class="dia"><span class="quadro" class:falta={x.icone === "camera"}><Icone nome={x.icone} tam={16} traco={2} /></span></span>
        {:else if !celular}<span class="dia">{x.dia}</span>{/if}
        <span class="oq"><span class="t">{x.titulo}</span><span class="s">{celular || x.icone ? `${x.dia} · ` : ""}{x.sub}</span></span>
        <span class="val">{x.valor}</span>
        <span class="mk">{@render tres(x.confere, celular)}</span>
      </button>
    {:else}
      <p class="vazio">Nenhuma nota espera a sua conferência agora.</p>
    {/each}
    {#if fila.resto}<p class="resto">{fila.resto}</p>{/if}
  </section>
{/snippet}

<!-- os atalhos do conselheiro: o fechamento final e, só no celular (sem os números do alto), o pedido de correção que espera o voto. Sem o
     "reabrir" (ele, 10/12: como o desenho): o Relatório do mês leva para lá, e o pedido de reabertura abre sozinho -->
{#snippet atalhos(p: PainelFechamento)}
  {@const meus = celular ? p.correcoesPedidas.filter((c) => c.possoVotar) : []}
  {#if (p.final?.acabou && p.estado !== "fechado") || meus.length}
    <div class="atalhos">
      {#each meus as c (c.id)}<button type="button" class="link atalho roxo" onclick={() => void abrirDetalhe(c.nota, "correcao")}><Icone nome="lapis" tam={14} traco={2.2} />{atalhoDaCorrecao(c)}</button>{/each}
      {#if p.final?.acabou && p.estado !== "fechado"}<button type="button" class="link atalho" onclick={() => irPara("final")}><Icone nome="calendario" tam={14} traco={2.2} />Fechamento final de {nomeDoMes(p.mes)} ›</button>{/if}
    </div>
  {/if}
{/snippet}

<!-- a tabela das notas (a congregação e a Geral) -->
{#snippet tabelaNotas(p: PainelFechamento)}
  {#if celular}
    <section class="cartao lista" aria-label="As notas">
      {#each notasDaTabela(p.notas, celular) as n (n.id)}
        {@const a = soVe ? "" : acaoDaLinha(n)}
        <div class="lin-cel">
          <span class="oq"><span class="t">{tituloNaTabela(n, p.nivel)} · {emReais(n.valor)}</span>
            <span class="s">{n.dia ? `${n.dia.slice(8, 10)}/${n.dia.slice(5, 7)} · ` : ""}{n.estado === "travada" ? "travada" : n.estado === "problema" && n.problema ? `${n.problema.nome.split(" ")[0]}: ${n.problema.motivo}` : `${n.confere} de 3 conferiram`}</span></span>
          {#if a === "Pedir correção"}<button type="button" class="link" onclick={() => void abrirDetalhe(n.id, "pedido")}>{a}</button>{:else}{@render marca(n)}{/if}
        </div>
      {:else}<p class="vazio">Nenhuma nota em {nomeDoMes(p.mes)} ainda.</p>{/each}
    </section>
  {:else}
    <section class="cartao tabela" aria-label="As notas">
      <div class="fila-t cab" role="row"><span>Dia</span><span>Nota</span><span>Valor</span><span>Conferência</span><span></span></div>
      {#each notasDaTabela(p.notas, celular) as n (n.id)}
        {@const a = soVe ? "" : acaoDaLinha(n)}
        <div class="fila-t" role="row">
          <span class="t">{n.dia ? `${n.dia.slice(8, 10)}/${n.dia.slice(5, 7)}` : "—"}</span>
          <span class="corta">{tituloNaTabela(n, p.nivel)}</span>
          <span class="val esq">{emReais(n.valor)}</span>
          <span>{@render marca(n)}</span>
          <span>{#if a === "Pedir correção"}<button type="button" class="link" onclick={() => void abrirDetalhe(n.id, "pedido")}>{a}</button>{:else if a}<a class="link" href={`#prob-${n.id}`}>{a}</a>{/if}</span>
        </div>
      {:else}<p class="vazio">Nenhuma nota em {nomeDoMes(p.mes)} ainda.</p>{/each}
    </section>
  {/if}
{/snippet}

<!-- o problema que a tesouraria corrige (a nota ainda não travou) -->
{#snippet cartaoProblema(p: PainelFechamento, n: NotaFech)}
  {@const t = problemaTexto(n)}
  <section class="cartao bloco" id={`prob-${n.id}`} aria-label={`Com problema: ${n.titulo}`}>
    <div class="c-cab"><h2 class="corta">Com problema: {tituloNaTabela(n, p.nivel)}</h2>{@render etiqueta("ainda não travada", "ouro")}</div>
    {#if t}<p class="texto"><strong>{t.quem}</strong> {t.motivo}</p>{/if}
    <p class="nota">Como ainda não travou, a tesouraria corrige direto: conte o que fez e a nota volta para a conferência.</p>
    {#if n.possoResponder && !soVe}
      <label class="campo"><span class="rotulo">O que foi corrigido<span class="obrig" aria-hidden="true">*</span></span>
        <textarea rows="2" maxlength="300" value={respostas[n.id] ?? ""} oninput={(e) => { respostas = { ...respostas, [n.id]: (e.currentTarget as HTMLTextAreaElement).value }; }}
          placeholder="Ex.: anexei a foto da conta no repasse."></textarea></label>
      {@render erro()}
      <button type="button" class="contorno largo" disabled={enviando} aria-busy={enviando} onclick={() => responder(n)}><Icone nome="check" tam={16} traco={2.4} />Corrigido: volta para a conferência</button>
    {/if}
  </section>
{/snippet}

<!-- ===================== as vistas ===================== -->

{#snippet auditoriaConselho(p: PainelFechamento)}
  {@const et = etiquetaDoMes(p.mes, p.estado)}
  {#snippet dir()}{@render etiqueta(et.texto, et.tom)}{/snippet}
  {@render cabeca(tituloDaAuditoria(p), subDaAuditoria({ nivel: p.nivel, hoje, hora }), dir)}
  {#if celular}
    {#if listaCelular || !aberta}
      {@render filaConselho(p)}
      {@render atalhos(p)}
    {:else}
      {#if painel?.notas.some((n) => n.despesa)}
        <div class="pils" role="group" aria-label="Mostrar">
          {#each ["Todas", "Despesas"] as const as f (f)}<button type="button" class="pil" class:marcado={filtro === f} aria-pressed={filtro === f} onclick={() => { filtro = f; escolhida = null; }}>{f}<span>{filaDoConselho(p, f, 0).total}</span></button>{/each}
        </div>
      {/if}
      <div class="vez">
        <button type="button" class="volta" aria-label="Ver a lista" onclick={() => { listaCelular = true; }}><Icone nome="voltar" tam={16} traco={2.2} /></button>
        <span class="tx">{#if posicao}<strong>{posicao} de {filaToda.length}</strong> esperando você{:else}<strong>{filaToda.length}</strong> esperando você{/if}</span>
        {@render etiqueta(et.texto, et.tom)}
      </div>
      {@render cartaoNota(aberta)}
      {#if semNota}{@render ajuda(semNota.forte, semNota.resto)}{/if}
      {@render atalhos(p)}
    {/if}
  {:else}
    {@const meu = p.correcoesPedidas.find((c) => c.possoVotar) ?? p.correcoesPedidas[0]}
    {@render numeros(numerosDoConselho(p), (r) => (/^Pedidos? de correção$/.test(r) && meu ? () => void abrirDetalhe(meu.nota, "correcao") : null))}
    <div class="dois fila-c">
      <div class="pilha">
        {@render filaConselho(p)}
        {#if semNota}{@render ajuda(semNota.forte, semNota.resto)}
        {:else}{@render ajuda("Cada nota trava quando 2 dos 3 conselheiros conferem.", "O mês continua recebendo lançamentos: a nota nova entra nesta fila.")}{/if}
        {@render atalhos(p)}
      </div>
      {#if aberta}{@render cartaoNota(aberta)}{:else}<section class="cartao conferir vazio-c"><p class="vazio">Nenhuma nota espera a sua conferência agora.</p></section>{/if}
    </div>
  {/if}
{/snippet}

{#snippet tesouraria(p: PainelFechamento)}
  {#snippet dir()}
    {#if p.nivel === "local"}
      <SeletorCongregacao nivel="local" rotulo="A sua congregação" congregacoes={[]} atual={null} semEscolha={p.congregacao ?? "A sua congregação"} {celular} bind:aberto={seletorAberto} onescolher={() => { seletorAberto = false; }} />
    {:else}{@const et = etiquetaDoMes(p.mes, p.estado)}{@render etiqueta(et.texto, et.tom)}{/if}
  {/snippet}
  {@const av = avisoDoLocal(p, celular)}
  {@render cabeca(tituloDaAuditoria(p), subDaAuditoria({ nivel: p.nivel, hoje, hora }), dir)}
  {#if celular}
    {@render numeros(numerosDoLocalCelular(p.notas))}
    {@render tabelaNotas(p)}
    {#each problemas as n (n.id)}{@render cartaoProblema(p, n)}{/each}
    {@render ajuda(av.forte, av.resto)}
  {:else}
    {@render ajuda(av.forte, av.resto)}
    <div class="dois tes">
      {@render tabelaNotas(p)}
      <div class="pilha">
        {#each problemas as n (n.id)}{@render cartaoProblema(p, n)}{/each}
        <section class="cartao bloco" aria-label="E a nota travada?"><div class="c-cab"><h2>E a nota travada?</h2></div><p class="texto">{travadaTexto(p.nivel)}</p></section>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet areaVista(p: PainelFechamento)}
  {#snippet dir()}
    <SeletorCongregacao nivel="area" rotulo="Vendo" congregacoes={congsArea.map((c) => ({ id: c.id, nome: c.nome, numero: c.numero, area: c.area }))} {atual} {celular} bind:aberto={seletorAberto}
      semEscolha={`As ${congsArea.length} da ${p.area ?? "área"}`} onescolher={(id) => { seletorAberto = false; atual = id; }} />
  {/snippet}
  {@render cabeca(tituloDaAuditoria(p), subDaAuditoria({ nivel: p.nivel, hoje, hora }), dir)}
  {#if celular}
    <!-- no celular, sem o seletor (o desenho): a lista mostra as congregações da área, uma embaixo da outra -->
    {@render numeros(numerosDaAreaCelular(vistasArea))}
    <section class="cartao lista" aria-label="As congregações da área">
      {#each vistasArea as c (c.id)}
        <div class="lin-cel"><span class="oq"><span class="t">{c.nome}</span><span class="s">{subDaLinhaArea(c)}</span></span>
          {#if c.notas && c.travadas === c.notas}<span class="etiqueta verde com-ic"><Icone nome="cadeado" tam={12} traco={2.4} />todas</span>{:else}{@render tres(c.notas ? Math.max(0, Math.round((c.travadas / c.notas) * 3) - 1) : 0, true)}{/if}</div>
      {:else}<p class="vazio">Nenhuma congregação no seu alcance.</p>{/each}
    </section>
  {:else}
    {@render numeros(numerosDaArea(p.mes, vistasArea))}
    <section class="cartao tabela" aria-label="As congregações da área">
      <div class="fila-a cab" role="row"><span>Congregação</span><span>Notas</span><span>Travadas</span><span>Em conferência</span><span>Com problema</span><span>Correção</span></div>
      {#each vistasArea.slice(0, atual === null ? 6 : 1) as c (c.id)}
        <div class="fila-a" role="row"><span class="t">{c.nome}</span><span>{c.notas}</span><span class="verde-n">{c.travadas}</span><span>{c.conferencia}</span>
          <span>{#if c.problema}<strong class="verm">{c.problema}</strong>{:else}<span class="suave">—</span>{/if}</span>
          <span>{#if c.correcoes}{@render etiqueta(`${c.correcoes} pedida${c.correcoes > 1 ? "s" : ""}`, "roxo")}{:else}<span class="suave">—</span>{/if}</span></div>
      {:else}<p class="vazio">Nenhuma congregação no seu alcance.</p>{/each}
    </section>
    {#if atual === null && vistasArea.length > 6}<p class="resto fora">+ {vistasArea.length - 6} congregações da {p.area ?? "área"}</p>{/if}
    {@render ajuda("A área acompanha.", "Quem confere é o Conselho Fiscal, nota por nota, durante o mês. O mês fecha de vez no voto final, perto da prestação de contas.")}
  {/if}
{/snippet}

<!-- o pedido de correção da Tesouraria Geral (a nota travada) -->
{#snippet pedidoVista(d: NotaComTrilha)}
  {@const n = d.nota}
  {@const depois = valorCerto ? centavos(valorCerto) : null}
  {@const dif = diferencaTexto(n.valor, depois)}
  {@const desc = n.titulo.split(" · ").slice(1).join(" · ") || n.titulo}
  {#snippet dir()}<button type="button" class="contorno" onclick={() => irPara("auditoria")}><Icone nome="voltar" tam={15} traco={2.4} />Voltar às notas</button>{/snippet}
  {@render cabeca("Pedir a correção de uma nota travada", subDoPedido({ mes: d.mes, hoje, hora }), dir)}
  {#snippet notaComo()}
    <section class="cartao bloco" aria-label="A nota, como está">
      <div class="c-cab"><h2 class="corta">{celular ? "A nota, como está" : `A nota, como está: ${desc}`}</h2><span class="etiqueta verde com-ic"><Icone nome="cadeado" tam={12} traco={2.4} />{etiquetaTravada(n)}</span></div>
      <div class="grande-l"><strong class="grande">{emReais(n.valor)}</strong><span class="peq">{n.natureza} · {n.centro}</span></div>
      {@render fatos(fatosDoPedido(n, celular))}
      {@render anexo(n)}
      <p class="nota">Travada: ninguém muda. Só pelo pedido de correção, que o Conselho Fiscal confere de novo.</p>
    </section>
  {/snippet}
  {#snippet formulario()}
    <section class="cartao bloco form" aria-label="O pedido de correção">
      <div class="c-cab"><h2>O pedido de correção</h2>{#if d.correcao}{@render etiqueta("esperando o Conselho Fiscal", "roxo")}{:else if dif}{@render etiqueta(dif, "azul")}{/if}</div>
      {#if d.correcao}
        <div class="troca">
          <div><span class="peq">Antes</span><s class="antes">{emReais(d.correcao.antes)}</s></div><Icone nome="seta" tam={18} traco={2.2} />
          <div><span class="peq">Depois</span><strong class="depois">{emReais(d.correcao.depois)}</strong></div>
        </div>
        <p class="nota">O pedido foi ao Conselho Fiscal: com 2 dos 3 aceites, a própria nota fica corrigida. Até lá, ela continua travada com o valor de agora.</p>
      {:else if n.possoPedirCorrecao && !soVe}
        <div class="campos3">
          <label class="campo"><span class="rotulo">O que está errado<span class="obrig" aria-hidden="true">*</span></span><select disabled><option>O valor</option></select></label>
          <label class="campo"><span class="rotulo">Valor de agora</span><span class="valor auto"><input value={emReais(n.valor).slice(3)} readonly /></span></label>
          <label class="campo"><span class="rotulo">Valor certo<span class="obrig" aria-hidden="true">*</span></span>
            <span class="valor"><input inputmode="decimal" bind:value={() => valorCerto, (v) => { valorCerto = soValor(v); }} placeholder="0,00" /></span></label>
        </div>
        <label class="campo"><span class="rotulo">A justificativa<span class="obrig" aria-hidden="true">*</span></span>
          <textarea rows="3" maxlength="300" bind:value={justificativa} placeholder="Ex.: erro de digitação; a conta anexada mostra o valor certo."></textarea></label>
        {@render erro()}
        <button type="button" class="ouro largo" disabled={enviando} aria-busy={enviando} onclick={() => mandarPedido(n)}><Icone nome="check" tam={17} traco={2.4} />Mandar o pedido ao Conselho Fiscal</button>
        <p class="nota">{celular ? "Nada de estorno: se 2 dos 3 aceitarem, a própria nota fica corrigida." : "Nada de estorno nem de nota nova: se 2 dos 3 conselheiros aceitarem, a própria nota fica corrigida. Até lá, ela continua travada com o valor de agora."}</p>
      {:else}
        <p class="nota">{d.mesFechado ? `${NomeDoMes(d.mes)} está fechado: a nota não muda mais.` : "Esta nota não recebe pedido de correção agora."}</p>
      {/if}
    </section>
  {/snippet}
  {#if celular}
    {@render notaComo()}{@render formulario()}{@render cartaoTrilha(d)}
  {:else}
    <div class="dois ped">
      <div class="pilha">{@render notaComo()}{@render cartaoTrilha(d)}</div>
      {@render formulario()}
    </div>
  {/if}
{/snippet}

<!-- o Conselho confere o pedido de correção -->
{#snippet correcaoVista(d: NotaComTrilha)}
  {@const c = d.correcao}
  {@const n = d.nota}
  {@render cabeca(tituloDaCorrecao(n.titulo), c ? subDaCorrecao(c, { hoje, hora }) : `${n.centro} · ${dataBr(n.dia)}`)}
  {#if !c}
    <section class="cartao bloco"><p class="texto">Este pedido de correção já foi decidido.</p>{@render trilha(linhasDaTrilha(d.trilha))}</section>
  {:else}
    {@const et = etiquetaDaCorrecao(c)}
    {@const fim = `Com o 2º aceite, a nota fica com ${emReais(c.depois)}. A trilha guarda para sempre o valor antigo, o novo, o motivo, quem pediu e quem aceitou. Nada de estorno.`}
    {#snippet muda()}
      <section class="cartao bloco" aria-label="O que muda na nota">
        <div class="c-cab"><h2>{celular ? "O que muda" : "O que muda na nota"}</h2>{@render etiqueta("correção pedida", "roxo")}</div>
        <div class="troca">
          <div><span class="peq">Antes</span><s class="antes">{emReais(c.antes)}</s></div><Icone nome="seta" tam={18} traco={2.2} />
          <div><span class="peq">Depois</span><strong class="depois">{emReais(c.depois)}</strong></div>
          {#if !celular}<span class="dir">{@render etiqueta(diferencaTexto(c.antes, c.depois).replace("diferença ", ""), "azul")}</span>{/if}
        </div>
        <p class="just"><strong>A justificativa de {c.pedidaPor.nome}:</strong> “{c.justificativa}”</p>
        {@render anexo(n)}
      </section>
    {/snippet}
    {#snippet conferirDeNovo()}
      <section class="cartao bloco" aria-label="Conferir de novo">
        <div class="c-cab"><h2>{celular ? "Conferir de novo" : "Conferir de novo: 2 dos 3"}</h2>{@render etiqueta(et.texto, et.tom)}</div>
        {@render votos(votosDaCorrecao(c), "Os votos do Conselho Fiscal")}
        {#if c.possoVotar}
          {#if escrevendo}
            {@render motivoCampo("Por que não aceita?", "A Tesouraria Geral vê o motivo.")}
            {@render erro()}
            <div class="botoes">
              <button type="button" class="contorno verm-b" disabled={enviando} aria-busy={enviando} onclick={() => votarCorrecao(c.id, "RECUSA")}>Mandar: não aceito</button>
              <button type="button" class="contorno" disabled={enviando} onclick={() => { escrevendo = false; motivo = ""; erroAcao = ""; }}>Cancelar</button>
            </div>
          {:else}
            {@render erro()}
            <div class="botoes auto">
              <button type="button" class="ouro" disabled={enviando} aria-busy={enviando} onclick={() => votarCorrecao(c.id, "ACEITA")}><Icone nome="check" tam={17} traco={2.4} />Aceito a correção</button>
              <button type="button" class="contorno" disabled={enviando} onclick={() => { escrevendo = true; erroAcao = ""; }}><Icone nome="lapis" tam={15} traco={2.2} />Não aceito: escrever o motivo</button>
            </div>
          {/if}
        {/if}
      </section>
    {/snippet}
    {#if celular}
      {@render muda()}{@render conferirDeNovo()}{@render cartaoTrilha(d, fim)}
    {:else}
      <div class="dois cor">
        <div class="pilha">{@render muda()}{@render conferirDeNovo()}</div>
        {@render cartaoTrilha(d, fim)}
      </div>
    {/if}
  {/if}
{/snippet}

<!-- o fechamento final (o voto da maioria) -->
{#snippet caminho(estado: PainelFechamento["estado"])}
  {#if celular}
    {@const agora = estado === "fechado" ? 4 : 3}
    {@const [tA, sA] = PASSOS_FINAL[agora] ?? ["", ""]}
    <div class="passos-cel">
      <ol aria-label="Os 5 passos do fechamento">
        {#each PASSOS_FINAL as [t], i (t)}
          {#if i}<li class="traco" class:feito={i <= agora} aria-hidden="true"></li>{/if}
          <li aria-current={i === agora ? "step" : undefined}><Bola n={i + 1} estado={estadoDoPassoFinal(i, estado)} tam={22} /><span class="so-leitor">{t}</span></li>
        {/each}
      </ol>
      <p><strong>Passo {agora + 1} de 5:</strong> {tA} · {sA}</p>
    </div>
  {:else}
    <ol class="passos cinco" aria-label="Os 5 passos do fechamento">
      {#each PASSOS_FINAL as [t, s], i (t)}
        {@const e = estadoDoPassoFinal(i, estado)}
        <li class="passo {e}" aria-current={e === "agora" ? "step" : undefined}><Bola n={i + 1} estado={e} tam={24} /><span class="tx"><strong>{t}</strong><span>{s}</span></span></li>
      {/each}
    </ol>
  {/if}
{/snippet}

{#snippet finalVista(p: PainelFechamento)}
  {#if p.final}
    {@const f = p.final}
    {@const et = etiquetaDasTravadas(p.notas)}
    {@const ev = etiquetaDoVotoFinal(f, p.estado)}
    {@const av = avisoDoFinal(p.mes, celular)}
    {@const semVoto = notaSemVotoFinal(f, { mes: p.mes, estado: p.estado, souConselheiro: p.souConselheiro })}
    {#snippet dir()}{@render etiqueta(et.texto, et.tom)}{/snippet}
    {@render cabeca(tituloDoFinal(p.mes), subDoFinal({ hoje, hora }), dir)}
    {@render caminho(p.estado)}
    {#snippet lista()}
      <section class="cartao bloco" aria-label="A lista do fechamento">
        <div class="c-cab"><h2>{celular ? "Tudo conferido?" : `${NomeDoMes(p.mes)}, conferido nota por nota`}</h2>{@render etiqueta(f.lista.pronto ? "pronto para fechar" : "falta conferir", f.lista.pronto ? "verde" : "ouro")}</div>
        <ul class="checks">
          {#each f.lista.itens as x (x.titulo)}
            <li>{#if x.ok && !x.alerta}<span class="ok-ic"><Icone nome="check" tam={13} traco={3} /></span>{:else}<span class="al-ic"><Icone nome="alerta" tam={18} traco={2} /></span>{/if}
              <span class="oq"><span class="t">{x.titulo}</span><span class="s">{x.detalhe}</span></span></li>
          {/each}
        </ul>
        {#if !f.lista.pronto && p.notas.some((n) => n.possoConferir)}<button type="button" class="link" onclick={() => irPara("auditoria")}>Conferir as notas ›</button>{/if}
      </section>
    {/snippet}
    {#snippet voto()}
      <section class="cartao bloco" aria-label="O voto final">
        <div class="c-cab"><h2>{celular ? "O voto final" : `O voto: fechar ${nomeDoMes(p.mes)} de vez`}</h2>{@render etiqueta(ev.texto, ev.tom)}</div>
        {#if f.prestacaoEm}
          <p class="linha-ic"><Icone nome="calendario" tam={15} traco={2} /><span>A prestação de contas de {nomeDoMes(p.mes)}: <strong>{prestacaoTexto(f.prestacaoEm)}</strong></span></p>
        {:else if p.souConselheiro && p.estado !== "fechado"}
          <div class="linha-ic prest"><Icone nome="calendario" tam={15} traco={2} /><label for="prest">A prestação de contas de {nomeDoMes(p.mes)}:</label>
            <input id="prest" type="date" bind:value={prestacao} /><button type="button" class="link" disabled={enviando} onclick={guardarPrestacao}>Guardar</button></div>
        {/if}
        {@render votos(votosDoFinal(f), "Os votos do fechamento")}
        {#if f.possoVotar}
          {#if escrevendo}
            {@render motivoCampo("Por que ainda não?", "Os outros conselheiros veem o motivo.")}
            {@render erro()}
            <div class="botoes">
              <button type="button" class="contorno" disabled={enviando} aria-busy={enviando} onclick={() => votarFinal("AINDA_NAO")}>Mandar: ainda não</button>
              <button type="button" class="contorno" disabled={enviando} onclick={() => { escrevendo = false; motivo = ""; erroAcao = ""; }}>Cancelar</button>
            </div>
          {:else}
            {@render erro()}
            <div class="botoes">
              <button type="button" class="ouro" disabled={enviando} aria-busy={enviando} onclick={() => votarFinal("FECHAR")}><Icone nome="check" tam={17} traco={2.4} />Voto pelo fechamento</button>
              <button type="button" class="contorno" disabled={enviando} onclick={() => { escrevendo = true; erroAcao = ""; }}><Icone nome="lapis" tam={15} traco={2.2} />Ainda não: escrever o motivo</button>
            </div>
          {/if}
        {:else if !semVoto}
          {@render erro()}
        {/if}
        {#if semVoto}<p class="nota">{semVoto}</p>{/if}
        {#if !celular}{@render ajuda(av.forte, av.resto, true)}{/if}
      </section>
    {/snippet}
    {#snippet corrigidas()}
      {#if f.corrigidas?.length}
        <section class="cartao bloco corr" aria-label="Corrigido na reabertura">
          <div class="c-cab"><h2>Corrigido na reabertura</h2>{@render etiqueta(f.corrigidas.length === 1 ? "1 folha" : `${f.corrigidas.length} folhas`, "roxo")}</div>
          <ul class="checks">
            {#each linhasDasCorrigidas(f.corrigidas) as x, i (i)}
              <li><span class="oq"><span class="t">{x.titulo}</span><span class="s">{x.muda}</span><span class="s">{x.quem}</span></span></li>
            {/each}
          </ul>
        </section>
      {/if}
    {/snippet}
    {#if celular}{@render voto()}{@render corrigidas()}{@render lista()}{:else}<div class="dois meio">{@render lista()}{@render voto()}</div>{@render corrigidas()}{/if}
  {/if}
{/snippet}

<!-- reabrir o último mês fechado (a maioria do Conselho Fiscal e o Ministério) -->
{#snippet reabrirVista(p: PainelFechamento)}
  {#if p.ultimoFechado}
    {@const u = p.ultimoFechado}
    {@const r = u.reabertura && u.reabertura.situacao === "PEDIDA" ? u.reabertura : null}
    {@const meuVoto = r?.votos.find((v) => v.membro === eu)}
    {@render cabeca(tituloDaReabertura(u.mes), subDaReabertura({ hoje, hora }))}
    {#snippet estado()}
      <section class="cartao bloco" aria-label="O mês continua fechado">
        <div class="c-cab"><h2>{NomeDoMes(u.mes)} continua fechado</h2>{@render etiqueta("Fechado", "verm")}</div>
        {#each passosDaReabertura(r ?? { votos: [], ministerio: null }, celular) as x (x.texto)}
          <p class="reg">{#if x.ok}<span class="ok-ic"><Icone nome="check" tam={13} traco={3} /></span>{:else}<span class="vazio-ic" aria-hidden="true"></span>{/if}<span>{x.texto}</span></p>
        {/each}
        <p class="nota">{celular ? `Com os dois, ${nomeDoMes(u.mes)} reabre. A trilha guarda tudo.` : `Com os dois, ${nomeDoMes(u.mes)} reabre sozinho. Depois da correção, o Conselho Fiscal fecha ${nomeDoMes(u.mes)} de novo, pelo voto. A trilha guarda tudo.`}</p>
      </section>
    {/snippet}
    {#snippet pedidoCard()}
      <section class="cartao bloco" aria-label="O pedido de reabertura">
        <div class="c-cab"><h2>O pedido de reabertura</h2></div>
        {#if r}
          {@const x = pedidoDaReabertura(r)}
          <p class="texto">Aberto por <strong>{x.quem}</strong> em {x.quando}. Motivo: {x.motivo}</p>
        {:else if p.souConselheiro}
          <label class="campo"><span class="rotulo">O motivo<span class="obrig" aria-hidden="true">*</span></span>
            <textarea rows="3" maxlength="300" bind:value={motivoReabertura} placeholder="O que precisa ser corrigido e por quê."></textarea></label>
          {@render erro()}
          <button type="button" class="ouro largo" disabled={enviando} aria-busy={enviando} onclick={() => pedirAReabertura(u.mes)}><Icone nome="cadeado" tam={16} traco={2.2} />Pedir a reabertura de {nomeDoMes(u.mes)}</button>
        {:else}
          <p class="nota">Quem pede a reabertura são os 3 titulares do Conselho Fiscal.</p>
        {/if}
      </section>
    {/snippet}
    {#snippet votosCard()}
      {#if r}
        {@const e = etiquetaDaReabertura(r)}
        <section class="cartao bloco" aria-label="Os votos do Conselho Fiscal">
          <div class="c-cab"><h2>{celular ? "Os votos" : "Os votos do Conselho Fiscal"}</h2>{@render etiqueta(e.texto, e.tom)}</div>
          {@render votos(votosDaReabertura(r, p.conselheiros, eu), "Os votos da reabertura")}
          {#if p.souConselheiro && !meuVoto && botoesDaReabertura(r, celular)}
            {@render erro()}
            <div class="botoes">
              <button type="button" class="ouro" disabled={enviando} aria-busy={enviando} onclick={() => void agir(() => votarReabertura(r.id, "REABRIR"))}><Icone nome="check" tam={17} traco={2.4} />Voto pela reabertura</button>
              <button type="button" class="contorno" disabled={enviando} onclick={() => void agir(() => votarReabertura(r.id, "NAO"))}><Icone nome="fechar" tam={15} traco={2.4} />Não reabrir</button>
            </div>
          {/if}
        </section>
      {/if}
    {/snippet}
    {#snippet ministerioCard()}
      {#if r}
        <section class="cartao bloco form" aria-label="A autorização do Ministério">
          <div class="c-cab"><h2>A autorização do Ministério</h2>{@render etiqueta(r.ministerio ? "Registrada" : "Falta registrar", r.ministerio ? "verde" : "ouro")}</div>
          {#if r.ministerio}
            <p class="texto">Reunião do Ministério de <strong>{dataBr(r.ministerio)}</strong>.{#if r.ata}{" "}<button type="button" class="link" onclick={() => void abrirEndereco(() => lerAtaReabertura(r.id))}>Abrir a ata ›</button>{/if}</p>
          {:else if p.souConselheiro}
            {#if !celular}<p class="texto">O Ministério (o órgão colegiado dos obreiros) autoriza em reunião. Registre a data e, se houver, a ata.</p>{/if}
            <div class="campos2">
              <label class="campo"><span class="rotulo">Data da reunião do Ministério<span class="obrig" aria-hidden="true">*</span></span><input class="data" type="date" bind:value={dataMinisterio} max={hoje} /></label>
              <div class="campo"><span class="rotulo" aria-hidden="true">A ata (foto ou PDF)</span>
                <label class="arquivo"><Icone nome="doc" tam={16} traco={2} /><span class="nome" class:vazio={!ata}>{ata ? ata.nome : "Escolher o arquivo"}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="escondido" aria-label="A ata (foto ou PDF)" onchange={(e) => void escolherAta(e)} /></label></div>
            </div>
            {@render erro()}
            <button type="button" class="ouro largo" disabled={enviando} aria-busy={enviando} onclick={() => registrar(r.id)}><Icone nome="check" tam={17} traco={2.4} />Registrar a autorização</button>
          {/if}
        </section>
      {/if}
    {/snippet}
    {#if celular}
      {@render estado()}{#if r}{@render votosCard()}{@render ministerioCard()}{:else}{@render pedidoCard()}{/if}
    {:else}
      <div class="dois meio">
        <div class="pilha">{@render estado()}{@render pedidoCard()}{@render votosCard()}</div>
        <div class="pilha">{@render ministerioCard()}
          <section class="cartao bloco" aria-label="A trilha"><div class="c-cab"><h2>A trilha de {nomeDoMes(u.mes)}</h2></div>{@render trilha(trilhaDaReabertura(u, u.reabertura))}</section></div>
      </div>
    {/if}
  {/if}
{/snippet}

<div class="fech" class:cel={celular}>
  {#if carregando}
    <Estado tipo="carregando" linhas={4} />
  {:else if falha}
    <Estado tipo="erro" texto={falha} ontentar={() => void carregar(false)} />
  {:else if painel}
    {#if vista === "pedido" && detalhe}{@render pedidoVista(detalhe)}
    {:else if vista === "correcao" && detalhe}{@render correcaoVista(detalhe)}
    {:else if vista === "final" && conselho}{@render finalVista(painel)}
    {:else if vista === "reabrir" && conselho}{@render reabrirVista(painel)}
    {:else if conselho}{@render auditoriaConselho(painel)}
    {:else if painel.nivel === "area"}{@render areaVista(painel)}
    {:else}{@render tesouraria(painel)}{/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .fech { display: flex; flex-direction: column; gap: 12px; }
  .fech.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .bloco { padding: 11px 14px; display: flex; flex-direction: column; gap: 8px; }
  .cel .bloco { padding: 10px 12px; gap: 7px; }
  .c-cab { display: flex; align-items: center; gap: 8px; min-height: 24px; }
  .vazio { padding: 14px; font-size: 13px; color: var(--sv-suave); }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.fila-c { grid-template-columns: 1.15fr 1fr; }
  .dois.tes { grid-template-columns: 1.75fr 1fr; }
  .dois.ped { grid-template-columns: 1fr 1.1fr; }
  .dois.cor { grid-template-columns: 1.1fr 1fr; }
  .dois.meio { grid-template-columns: 1fr 1fr; }
  .cel .dois { display: flex; flex-direction: column; gap: 10px; }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .corta { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .texto { font-size: 12.5px; color: var(--sv-texto); line-height: 1.45; }
  .texto strong { color: var(--sv-titulo); }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .erro { font-size: 13px; color: #B91C1C; }
  .suave { color: var(--sv-suave); }
  .verm { color: #B91C1C !important; }
  :global(html[data-tema="escuro"]) .verm { color: #FCA5A5 !important; }
  /* os números */
  .numeros { display: grid; grid-template-columns: repeat(var(--colunas), 1fr); gap: 10px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12.5px; color: var(--sv-suave); }
  .numero strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .numero strong.verde { color: #166534; }
  .numero strong.ouro { color: #8A5A00; }
  .numero strong.roxo { color: #6D28D9; }
  .numero .sub { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .numero.abre { text-align: left; font: inherit; cursor: pointer; }
  .numero.abre:hover { border-color: var(--sv-campo-borda); }
  .numero.abre:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  /* as etiquetas */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .etiqueta.verde { background: #DCFCE7; color: #166534; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.verm { background: #FEE2E2; color: #B91C1C; }
  .etiqueta.roxo { background: #EDE9FE; color: #6D28D9; }
  .etiqueta.azul { background: #E8EEFF; color: #1D4ED8; }
  .etiqueta.cinza { background: var(--sv-sup); border: 1px solid var(--sv-borda); color: var(--sv-texto); }
  /* as 3 bolinhas */
  .tres { display: inline-flex; align-items: center; gap: 3px; flex: none; }
  .bol { width: 10px; height: 10px; border-radius: 5px; border: 1.5px solid var(--sv-campo-borda); box-sizing: border-box; }
  .bol.cheia { background: #166534; border-color: #166534; }
  .tres .tx { font-size: 12px; font-weight: 700; color: var(--sv-suave); margin-left: 4px; white-space: nowrap; }
  /* a fila do conselheiro */
  .l-cab { display: flex; align-items: center; gap: 8px; padding: 10px 14px; }
  .chips { display: flex; gap: 6px; }
  /* no celular, o título numa linha e os filtros embaixo */
  .cel .l-cab { flex-wrap: wrap; }
  .cel .l-cab h2 { flex-basis: 100%; }
  .chip { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600;
    display: inline-flex; align-items: center; gap: 6px; }
  .chip.marcado { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .chip.marcado { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  .lin-fila { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 46px; padding: 0 14px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; }
  .lin-fila:hover { background: var(--sv-fundo); }
  .lin-fila.sel { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .lin-fila:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .cel .lin-fila { min-height: 48px; padding: 0 12px; }
  /* a despesa da congregação: o recibo no verde; sem a nota, a câmera no vermelho */
  .quadro { width: 32px; height: 32px; border-radius: 8px; flex: none; display: flex; align-items: center; justify-content: center; background: #DCFCE7; color: #166534; }
  .quadro.falta { background: #FEE2E2; color: #B91C1C; }
  .quadro.azul { background: #E8EEFF; color: #1D4ED8; }
  .pils { display: flex; gap: 6px; }
  .pil { flex: 1; min-width: 0; height: 40px; border-radius: 20px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-texto); font-size: 12.5px;
    font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 4px; }
  .pil span { font-size: 11px; font-weight: 800; color: var(--sv-suave); }
  .pil.marcado { background: #0A2342; border-color: #0A2342; color: #FFFFFF; }
  .pil.marcado span { color: #FFB800; }
  .pil:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .lin-fila .dia { width: 40px; flex: none; font-size: 12px; color: var(--sv-suave); font-variant-numeric: tabular-nums; }
  .lin-fila .oq { flex: 1; }
  .lin-fila .val { font-size: 13px; }
  .lin-fila .mk { width: 82px; flex: none; display: flex; justify-content: flex-end; }
  .cel .lin-fila .mk { width: auto; min-width: 40px; }
  .resto { padding: 0 14px; min-height: 34px; display: flex; align-items: center; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-suave); }
  .resto.fora { border: 0; padding: 0 4px; min-height: 0; }
  .oq { min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .oq .t { font-size: 13px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; text-align: right; }
  .val.esq { text-align: left; }
  /* os atalhos (o pedido de correção, o fechamento final, o reabrir): links leves, fora do que o desenho mostra */
  .atalhos { display: flex; flex-wrap: wrap; gap: 4px 18px; padding: 0 2px; }
  .cel .atalhos { flex-direction: column; align-items: flex-start; gap: 2px; }
  .link.atalho { display: inline-flex; align-items: center; gap: 6px; white-space: normal; text-align: left; font-size: 13px; }
  .link.atalho.roxo { color: #6D28D9; }
  .vez { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--sv-texto); }
  .vez .tx { flex: 1; }
  .vez strong { color: var(--sv-titulo); }
  .volta { border: 0; background: transparent; color: var(--sv-icone, var(--sv-suave)); padding: 4px; display: flex; }
  /* o cartão da nota */
  .conferir { padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; }
  .cel .conferir { padding: 10px 12px; gap: 7px; }
  /* no celular, o texto comprido quebra em vez de sumir em reticências (a regra dele de 11/12) */
  .cel .conferir h2, .cel .anexo .t, .cel .anexo .s { white-space: normal; overflow-wrap: anywhere; }
  .grande-l { display: flex; align-items: baseline; gap: 10px; }
  .grande { font-size: 24px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .peq { font-size: 12px; color: var(--sv-suave); }
  .fatos { margin: 0; display: flex; flex-direction: column; }
  .fatos div { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 10px; align-items: center; min-height: 28px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; }
  .fatos div:first-child { border-top: 0; }
  .fatos dd span { display: block; line-height: 1.5; }
  /* a despesa no notebook: o valor é longo, e o desenho o mostra numa linha só */
  .fatos.largos div { grid-template-columns: 84px minmax(0, 1fr); align-items: start; padding: 5px 0; font-size: 12px; }
  .fatos dt { color: var(--sv-suave); }
  .fatos dd { margin: 0; min-width: 0; color: var(--sv-titulo); font-weight: 600; overflow-wrap: anywhere; }
  .anexo { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-campo); color: var(--sv-icone, var(--sv-suave)); }
  .anexo .oq { flex: 1; }
  .link { border: 0; background: transparent; color: var(--sv-link); font-size: 12.5px; font-weight: 700; padding: 4px 2px; white-space: nowrap; text-decoration: none; }
  .votos { list-style: none; margin: 0; padding: 0; }
  .votos li { display: flex; align-items: center; gap: 10px; min-height: 39px; border-top: 1px solid var(--sv-linha); }
  .votos li:first-child { border-top: 0; }
  .votos .oq { flex: 1; }
  .av { width: 28px; height: 28px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; }
  .av.sim { background: #166534; color: #FFFFFF; }
  .av.nao { background: #B91C1C; color: #FFFFFF; }
  .av.voce { background: #FFB800; color: #0A2342; }
  .av.falta { border: 1.5px dashed var(--sv-campo-borda); color: var(--sv-suave); }
  .v-tx { font-size: 12.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 55%; }
  .v-tx.sim { color: #166534; }
  .v-tx.nao { color: #B91C1C; }
  .v-tx.voce { color: #8A5A00; }
  .v-tx.falta { color: var(--sv-suave); }
  .botoes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .botoes.auto { grid-template-columns: auto auto; justify-content: start; }
  .cel .botoes { grid-template-columns: 1fr; }
  .botoes.desp, .cel .botoes.desp { grid-template-columns: 1fr auto; }
  .botoes.desp button { white-space: nowrap; }
  button.ouro { height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex;
    align-items: center; justify-content: center; gap: 8px; }
  .cel button.ouro { height: 44px; }
  button.ouro.largo, .contorno.largo { width: 100%; }
  button.ouro.largo { height: 42px; }
  button.ouro[disabled], .contorno[disabled] { opacity: .6; cursor: default; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .cel .contorno { height: 44px; }
  .contorno.verm-b { color: #B91C1C; border-color: #FCA5A5; }
  button.ouro:focus-visible, .contorno:focus-visible, .chip:focus-visible, .link:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .vazio-c { min-height: 120px; display: flex; align-items: center; justify-content: center; }
  /* os campos */
  .campo { display: flex; flex-direction: column; gap: 4px; }
  .rotulo { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  select, .valor, textarea, .data { border: 1.5px solid var(--sv-campo-borda); background: var(--sv-campo); border-radius: 9px; font: inherit; font-size: 14px; color: var(--sv-titulo); box-sizing: border-box; }
  select { height: 40px; padding: 0 10px; }
  select:disabled { color: var(--sv-titulo); opacity: 1; } /* "O que está errado": hoje só o valor (o desenho mostra o texto escuro) */
  .data { height: 40px; padding: 0 10px; }
  .valor { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 12px; }
  .valor.auto { border-style: dashed; }
  .valor.auto input { font-weight: 400; }
  .valor input { flex: 1; min-width: 0; border: 0; padding: 0; background: transparent; font: inherit; font-weight: 700; color: inherit; outline: none; }
  textarea { padding: 8px 11px; resize: vertical; line-height: 1.4; }
  select:focus-visible, .valor:focus-within, textarea:focus-visible, .data:focus-visible { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); outline: none; }
  .campos3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .cel .campos3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cel .campos3 > :last-child { grid-column: 1 / -1; }
  .campos2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: end; }
  .cel .campos2 { grid-template-columns: 1fr; }
  .arquivo { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 9px; border: 1.5px solid var(--sv-campo-borda); background: var(--sv-campo);
    font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .arquivo:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo .nome.vazio { color: var(--sv-suave); padding: 0; }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  /* o antes e o depois */
  .troca { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; color: var(--sv-suave); }
  .cel .troca { gap: 8px; }
  .troca > div { display: flex; flex-direction: column; line-height: 1.2; }
  .antes { font-size: 20px; font-weight: 700; color: var(--sv-suave); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .depois { font-size: 22px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .antes { font-size: 17px; }
  .cel .depois { font-size: 19px; }
  .troca .dir { margin-left: auto; }
  .just { font-size: 12.5px; color: var(--sv-texto); line-height: 1.45; padding: 8px 10px; border-radius: 10px; background: var(--sv-fundo); }
  .just strong { color: var(--sv-titulo); }
  /* a trilha */
  .trilha { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .trilha li { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 5px 0; border-top: 1px solid var(--sv-linha); font-size: 12.5px; line-height: 1.35; color: var(--sv-texto); }
  .trilha li:first-child { border-top: 0; }
  .trilha .q { color: var(--sv-titulo); white-space: nowrap; }
  .trilha strong { color: var(--sv-titulo); }
  /* a tabela */
  .fila-t, .fila-a { display: grid; gap: 12px; padding: 0 16px; min-height: 45px; align-items: center; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); }
  .fila-t { grid-template-columns: 50px minmax(0, 1.4fr) 100px 130px 110px; }
  .fila-a { grid-template-columns: minmax(0, 1.3fr) 80px 96px 130px 120px minmax(0, 1fr); }
  .fila-t.cab, .fila-a.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  .fila-t .t, .fila-a .t { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .verde-n { color: #166534; font-weight: 700; }
  .lin-cel { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 12px; border-top: 1px solid var(--sv-linha); }
  .lin-cel:first-child { border-top: 0; }
  .lin-cel .oq { flex: 1; }
  .com-ic :global(svg) { flex: none; }
  /* o fechamento final */
  .passos { list-style: none; display: grid; gap: 8px; margin: 0; padding: 0; }
  .passos.cinco { grid-template-columns: repeat(5, 1fr); }
  .passo { display: flex; align-items: center; gap: 10px; padding: 7px 12px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); min-width: 0; }
  .passo.agora { background: #FFF4D1; border-color: #FFB800; }
  :global(html[data-tema="escuro"]) .passo.agora { background: #3A2E0B; }
  .passo .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
  .passo strong { font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .passo .tx span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .passos-cel { display: flex; flex-direction: column; gap: 6px; }
  .passos-cel ol { list-style: none; display: flex; align-items: center; margin: 0; padding: 0; }
  .passos-cel li { display: flex; }
  .passos-cel .traco { flex: 1; height: 2px; background: var(--sv-campo-borda); margin: 0 4px; }
  .passos-cel .traco.feito { background: #166534; }
  .passos-cel p { font-size: 13px; color: var(--sv-texto); line-height: 1.35; }
  .passos-cel p strong { color: var(--sv-titulo); }
  .checks { list-style: none; margin: 0; padding: 0; }
  .checks li { display: flex; align-items: center; gap: 10px; min-height: 42px; border-top: 1px solid var(--sv-linha); }
  .cel .checks li { min-height: 38px; }
  .corr .checks li { padding: 6px 0; }
  .corr .oq .t, .corr .oq .s { white-space: normal; }
  .checks li:first-child { border-top: 0; }
  .checks .oq { flex: 1; }
  .ok-ic { width: 20px; height: 20px; border-radius: 10px; background: #166534; color: #FFFFFF; display: flex; align-items: center; justify-content: center; flex: none; }
  .al-ic { color: #8A5A00; display: flex; flex: none; width: 20px; justify-content: center; }
  .vazio-ic { width: 20px; height: 20px; border-radius: 10px; flex: none; border: 1.5px dashed var(--sv-campo-borda); box-sizing: border-box; }
  .reg { display: flex; align-items: center; gap: 9px; min-height: 30px; font-size: 13px; color: var(--sv-texto); line-height: 1.3; }
  .linha-ic { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--sv-texto); }
  .linha-ic strong { color: var(--sv-titulo); }
  .linha-ic.prest input { height: 32px; border: 1.5px solid var(--sv-campo-borda); border-radius: 8px; background: var(--sv-campo); color: var(--sv-titulo); font: inherit; font-size: 13px; padding: 0 8px; }
  /* no celular: o rótulo numa linha; o dia (16 px, sem o zoom do telefone) e o Guardar embaixo */
  .cel .linha-ic.prest { flex-wrap: wrap; }
  .cel .linha-ic.prest label { flex: 1 1 calc(100% - 30px); }
  .cel .linha-ic.prest input { height: 40px; font-size: 16px; flex: 1; min-width: 0; }
  .cel .linha-ic.prest .link { min-height: 40px; padding: 0 6px; }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info.alerta { background: #FFF8E1; border-color: #F5D68A; }
  .aviso-info.alerta :global(svg) { color: #8A5A00; }
  :global(html[data-tema="escuro"]) .aviso-info.alerta { background: #3A2E0B; border-color: #6B5310; }
  .aviso-info strong { color: var(--sv-titulo); }
</style>
