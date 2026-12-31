<!-- Dízimos por Pix dos membros (incremento 4; rodada 22, "r22-dizimo-digital", opção 1; a área é a do r20, "uma lista própria, em 3 passos").
     - A congregação liga primeiro; a Tesouraria Geral liga por ela quando ela não fez e trouxe o bloco (fica registrado). Quem liga escolhe a
       folha em branco do bloco de papel e DIGITA o número: o sistema confere na hora ("livre · bloco 1.401") e, ao ligar, a folha fica reservada
       para o Pix e vem preenchida na planilha. Só o lançar (salvar) e o fechar ficam impedidos até ligar todos; a planilha abre para ver.
     - Excluir com o motivo (o membro é avisado do porquê): não tem desenho próprio; usa o cartão de motivo das outras telas (para conferir).
     - Desligar o Pix ligado, com o motivo (a decisão dele de 03/12: a folha ligada não se corrige; desliga, corrige e liga de novo à folha certa):
       o mesmo cartão de motivo.
     - A área acompanha: a tabela das congregações dela (os Pix do mês e os que esperam o recibo de papel).
     - O comprovante que o membro manda (o "ver" do desenho) fica para quando o servidor guardar o arquivo (ponto de encaixe; ✘ nos pares).
     O servidor confere tudo de novo (api/FinDizimoDigital); os textos e os pedidos estão em ../../dizimoDigital.ts. -->
<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";
  import { avisarFalha } from "../../../comum/api";
  import { ponte } from "../../../comum/ponte";
  import Icone from "../../../comum/Icone.svelte";
  import Estado from "../../../comum/Estado.svelte";
  import PassosPix from "../../../comum/PassosPix.svelte";
  import { soVeOFinanceiro, type Nivel } from "../../estado.svelte";
  import type { AreaDigitais, DizimoDigital, FolhaParaLigar, ListaDigitais } from "../../tipos";
  import { faixaDoBloco } from "../../blocos";
  import { diaComSemana, emReais, folhaTxt, nomeDoMes } from "../../lancamentos";
  import { conferirFolha, desligarPix, dicaDaFolha, excluirPix, haParaLigar, lerAreaDigitais, lerDigitais, lerFolha, ligarOs, ligarPix, ordemDaArea, quandoPix } from "../../dizimoDigital";

  interface Props {
    celular: boolean;
    nivel: Nivel;
    /** a congregação de agora (null: a área vê todas as suas) */
    congregacaoId: number | null;
    /** o nome da área de quem vê ("Área 2"), no subtítulo da área */
    areaNome: string | null;
    /** o "Lançando por · Trocar" (ou "Vendo"), o mesmo da planilha */
    seletor: Snippet;
    onplanilha: () => void;
    /** um Pix foi ligado ou excluído (a planilha lê de novo ao voltar) */
    onmudou: () => void;
  }
  let { celular, nivel, congregacaoId, areaNome, seletor, onplanilha, onmudou }: Props = $props();

  let lista = $state.raw<ListaDigitais | null>(null);
  let area = $state.raw<AreaDigitais | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let escolhido = $state<number | null>(null);
  let digitada = $state("");
  let conferencia = $state.raw<FolhaParaLigar | null>(null);
  let conferindo = $state(false);
  let gravando = $state(false);
  let erro = $state("");
  let excluindo = $state(false);
  let desligando = $state(false);
  let motivo = $state("");
  let campo = $state<HTMLInputElement | null>(null);
  let pedido = 0;
  let controle: AbortController | null = null;
  let espera: ReturnType<typeof setTimeout> | null = null;

  const geral = $derived(nivel === "geral");
  const digitais = $derived(lista?.digitais ?? []);
  const paraLigar = $derived(lista?.paraLigar ?? 0);
  /** quem só vê o Financeiro (#142) consulta: não liga, não exclui nem desliga */
  const soVe = soVeOFinanceiro();
  const podeLigar = $derived(lista?.podeLigar === true && !soVe);
  const cong = $derived(lista?.congregacao ?? null);
  const mes = $derived(lista?.mes ?? area?.mes ?? "");
  const pix = $derived(digitais.find((d) => d.id === escolhido) ?? null);
  const folha = $derived(lerFolha(digitada));
  /**
   * "Ao lançar, a 70.097 já vem preenchida (Helena Prado · dízimo · Pix · R$ 350,00)": a folha digitada e livre para o Pix escolhido (o r22) ou,
   * sem ela, a folha já ligada e ainda não lançada
   */
  const reservada = $derived.by((): { folha: number | null; membro: string; valor: number } | null => {
    if (pix && pix.situacao === "INFORMADO" && conferencia?.livre && folha) return { folha, membro: pix.membro, valor: pix.valor };
    return digitais.find((d) => d.situacao === "LIGADO" && !d.lancada && d.folha !== null) ?? null;
  });
  const blocosTxt = $derived.by(() => {
    const b = lista?.blocos ?? [];
    if (!b.length) return "A planilha";
    if (b.length === 1) return `A planilha do bloco ${faixaDoBloco(b[0] ?? 0)}`;
    return `A planilha dos blocos ${b.slice(0, -1).map(faixaDoBloco).join(", ")} e ${faixaDoBloco(b[b.length - 1] ?? 0)}`;
  });
  const primeiroNome = $derived(pix ? pix.membro.split(" ")[0] : "");
  const raro = $derived.by(() => {
    if (nivel === "area" && !congregacaoId) {
      if (!area) return "";
      return area.noMesNaIgreja !== undefined ? `raro: ${area.noMesNaIgreja} em ${nomeDoMes(area.mes)}, na Igreja toda` : `raro: ${area.resumo.noMes} em ${nomeDoMes(area.mes)}, na área`;
    }
    return lista && lista.noMesNaIgreja !== undefined && lista.mes ? `raro: ${lista.noMesNaIgreja} em ${nomeDoMes(lista.mes)}, na Igreja toda` : "";
  });

  function horaAgora(): string {
    try {
      const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
      return `${p.find((x) => x.type === "hour")?.value ?? ""}h${p.find((x) => x.type === "minute")?.value ?? ""}`;
    } catch { return ""; }
  }
  const dica = $derived(dicaDaFolha(lista?.ultimoLancamento, conferencia?.livre ? folha : null, celular));
  const subtitulo = $derived.by(() => {
    if (nivel === "area" && !congregacaoId) return area ? `${areaNome ? `${areaNome} · ` : ""}${nomeDoMes(area.mes)} de ${area.mes.slice(0, 4)} · a área acompanha` : "";
    if (!lista?.hoje || !cong) return "";
    const quando = `${diaComSemana(lista.hoje)}, ${horaAgora()}`;
    if (!podeLigar) return `${quando} · ${cong.nome} · ${soVe ? "só consulta" : "a área acompanha"}`;
    return geral && paraLigar ? `${quando} · ${cong.nome} trouxe o bloco · a Geral liga por ela` : `${quando} · ${cong.nome} · cada Pix em 3 passos`;
  });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    if (nivel === "area" && !congregacaoId) {
      const r = await lerAreaDigitais();
      if (n !== pedido) return;
      carregando = false;
      if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
      area = r.dados;
      return;
    }
    const r = await lerDigitais(congregacaoId);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    lista = r.dados;
    const d = r.dados.digitais ?? [];
    if (!d.some((x) => x.id === escolhido)) escolher(d.find((x) => x.situacao === "INFORMADO") ?? d[0] ?? null);
  }
  onMount(() => { void carregar(); });
  // trocou de congregação no seletor: lê de novo
  $effect(() => { void congregacaoId; untrack(() => { void carregar(); }); });

  function escolher(d: DizimoDigital | null): void {
    escolhido = d?.id ?? null;
    digitada = ""; conferencia = null; erro = ""; excluindo = false; desligando = false; motivo = "";
  }

  // a conferência da folha enquanto se digita (o servidor diz se ela é do bloco e se ninguém a usou), sem gravar nada
  function digitar(v: string): void {
    digitada = v.replace(/[^\d.]/g, "").slice(0, 11);
    erro = "";
    conferencia = null;
    controle?.abort();
    if (espera) clearTimeout(espera);
    const f = lerFolha(digitada);
    if (!f || !cong) { conferindo = false; return; }
    conferindo = true;
    espera = setTimeout(async () => {
      controle = new AbortController();
      const r = await conferirFolha(cong.id, f, controle.signal);
      if (lerFolha(digitada) !== f) return;
      conferindo = false;
      if (r.ok) conferencia = r.dados;
      else if (!r.cancelado) erro = r.mensagem;
    }, 300);
  }

  async function ligar(): Promise<void> {
    if (!pix || gravando) return;
    if (!folha) { erro = "Digite o número da folha do recibo de papel."; campo?.focus(); return; }
    gravando = true;
    erro = "";
    const r = await ligarPix(pix.id, folha);
    gravando = false;
    if (!r.ok) { if (r.status === 422 || r.status === 409 || r.status === 404) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onmudou();
    escolhido = null;
    await carregar();
  }
  async function excluir(): Promise<void> {
    if (!pix || gravando) return;
    if (!motivo.trim()) { erro = "Escreva o motivo da exclusão: o membro é avisado do porquê."; return; }
    gravando = true;
    erro = "";
    const r = await excluirPix(pix.id, motivo.trim());
    gravando = false;
    if (!r.ok) { if (r.status === 422 || r.status === 409 || r.status === 404) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onmudou();
    escolhido = null;
    await carregar();
  }
  async function desligar(): Promise<void> {
    if (!pix || gravando) return;
    if (!motivo.trim()) { erro = "Escreva o motivo para desligar: o membro é avisado do porquê."; return; }
    gravando = true;
    erro = "";
    const r = await desligarPix(pix.id, motivo.trim());
    gravando = false;
    if (!r.ok) { if (r.status === 422 || r.status === 409 || r.status === 404) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onmudou();
    escolhido = null;
    await carregar();
  }
</script>

{#snippet passos(d: DizimoDigital)}
  {#if d.situacao === "EXCLUIDO"}<span class="excluido">excluído · {d.motivo ?? ""}</span>{:else}<PassosPix feitos={d.passo} {celular} />{/if}
{/snippet}

{#snippet listaPix()}
  <section class="cartao lista" aria-label="Dízimos por Pix">
    <div class="topo"><h2>Dízimos por Pix</h2>{#if cong && mes}<span>{cong.nome} · {nomeDoMes(mes)}</span>{/if}</div>
    {#each digitais as d (d.id)}
      <button type="button" class="item" class:ativo={d.id === escolhido} aria-pressed={d.id === escolhido} onclick={() => escolher(d)}>
        <span class="l1"><strong>{d.membro} · {emReais(d.valor)}</strong><span class="quando">{quandoPix(d.pixEm)}</span></span>
        {@render passos(d)}
      </button>
    {:else}
      <p class="vazio">Nenhum dízimo por Pix {mes ? `em ${nomeDoMes(mes)} nem no mês anterior` : "por enquanto"}.</p>
    {/each}
  </section>
{/snippet}

{#snippet campoFolha()}
  <label class="grupo">
    <span class="rot">{celular ? `Folha do recibo de papel ${primeiroNome ? `de ${primeiroNome}` : ""}` : "2. A folha do recibo de papel: digite o número"}</span>
    <span class="caixa-folha" class:recusa={conferencia && !conferencia.livre}>
      <Icone nome="livro" tam={17} traco={2} />
      <input bind:this={campo} value={digitada} inputmode="numeric" autocomplete="off" placeholder="o número da folha" aria-label="O número da folha do recibo de papel"
        oninput={(e) => digitar((e.currentTarget as HTMLInputElement).value)} onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); void ligar(); } }} />
      {#if conferencia?.livre}<span class="ok"><Icone nome="check" tam={14} traco={2.6} />{celular ? "livre" : `livre · bloco ${faixaDoBloco(conferencia.bloco ?? 0)}`}</span>
      {:else if conferindo}<span class="conf">conferindo…</span>{/if}
    </span>
    {#if conferencia && !conferencia.livre}<span class="msg-recusa" role="alert">{conferencia.mensagem}</span>{/if}
    <span class="dica">{dica.antes}{#if dica.forte}<strong>{dica.forte}</strong>{/if}{dica.depois}</span>
  </label>
{/snippet}

{#snippet botaoLigar()}
  <button type="button" class="ouro largo" disabled={gravando} aria-busy={gravando} onclick={() => void ligar()}>
    <Icone nome="check" tam={17} traco={2.4} />{folha ? `Ligar à folha ${folhaTxt(folha)}` : "Ligar à folha"}</button>
  {#if erro && !excluindo}<p class="erro" role="alert">{erro}</p>{/if}
{/snippet}

{#snippet excluirSnip()}
  {#if excluindo}
    <div class="cartao-motivo">
      <span class="rot">O motivo da exclusão <span class="nota-rot">· o membro é avisado do porquê</span></span>
      <textarea bind:value={motivo} maxlength="300" rows="2" placeholder="por exemplo: no mesmo dia, entregou o dízimo também em espécie" aria-label="O motivo da exclusão"
        oninput={() => (erro = "")}></textarea>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      <div class="acoes-motivo">
        <button type="button" class="texto" onclick={() => { excluindo = false; motivo = ""; erro = ""; }}>Cancelar</button>
        <button type="button" class="perigo" disabled={gravando} aria-busy={gravando} onclick={() => void excluir()}>Excluir o Pix</button>
      </div>
    </div>
  {:else}
    <button type="button" class="link-excluir" onclick={() => { excluindo = true; erro = ""; }}>O membro entregou também em espécie? Excluir com o motivo</button>
  {/if}
{/snippet}

{#snippet desligarSnip()}
  {#if desligando}
    <div class="cartao-motivo">
      <span class="rot">O motivo para desligar <span class="nota-rot">· o membro é avisado do porquê</span></span>
      <textarea bind:value={motivo} maxlength="300" rows="2" placeholder="por exemplo: liguei na folha errada" aria-label="O motivo para desligar"
        oninput={() => (erro = "")}></textarea>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      <div class="acoes-motivo">
        <button type="button" class="texto" onclick={() => { desligando = false; motivo = ""; erro = ""; }}>Cancelar</button>
        <button type="button" class="perigo" disabled={gravando} aria-busy={gravando} onclick={() => void desligar()}>Desligar o Pix</button>
      </div>
    </div>
  {:else}
    <button type="button" class="link-excluir" onclick={() => { desligando = true; erro = ""; }}>Ligou na folha errada? Desligar com o motivo</button>
  {/if}
{/snippet}

{#snippet detalhe(d: DizimoDigital)}
  <section class="cartao det" aria-label="O Pix escolhido">
    <div class="topo"><h2>{d.membro} · {emReais(d.valor)}</h2><span>Pix de {quandoPix(d.pixEm)}</span></div>
    {@render passos(d)}
    {#if d.situacao === "INFORMADO" && podeLigar}
      {@render campoFolha()}
      {@render botaoLigar()}
      <p class="nota">Nada se apaga: o Pix fica ligado à folha digitada. Se a folha já estiver lançada ou for de outro bloco, o sistema avisa na hora.{geral ? " Fica registrado que a Geral ligou." : ""}</p>
      {@render excluirSnip()}
    {:else if d.situacao === "LIGADO"}
      <p class="lig"><Icone nome="recibo" tam={15} traco={2} />Recibo de papel nº {folhaTxt(d.folha ?? 0)}{d.bloco ? ` · bloco ${faixaDoBloco(d.bloco)}` : ""}</p>
      <p class="nota">{d.lancada ? "Já lançada na planilha." : "Ao lançar, a folha vem preenchida com o Pix."}{d.pelaGeral ? " A Tesouraria Geral ligou." : ""}</p>
      {#if podeLigar}{@render desligarSnip()}{/if}
    {:else if d.situacao === "EXCLUIDO"}
      <p class="nota">Excluído com o motivo: {d.motivo ?? "—"}. O membro foi avisado.</p>
    {:else}
      <p class="nota">Quem escreve o recibo de papel e liga ao Pix é a tesouraria da congregação. A Tesouraria Geral só liga quando a congregação não fez e trouxe o bloco.</p>
    {/if}
  </section>
{/snippet}

{#snippet trava()}
  {#if podeLigar}
    <div class="trava" class:livre={!paraLigar}>
      <Icone nome={paraLigar ? "cadeado" : "check"} tam={18} traco={2.2} />
      <p>
        {#if celular}
          {#if paraLigar}<strong>Lançar e fechar: depois de {ligarOs(paraLigar)}.</strong> <button type="button" class="link" onclick={onplanilha}>Ver a planilha</button> pode.
          {:else}<strong>Todos ligados: a planilha se lança.</strong> <button type="button" class="link" onclick={onplanilha}>Ver a planilha</button>{/if}
        {:else}
          <strong>{paraLigar ? `${blocosTxt} fica aberta para ver. Lançar e fechar o mês: só depois de ${ligarOs(paraLigar)}.` : "Todos os dízimos por Pix estão ligados: a planilha se lança."}</strong>
          {#if reservada}Ao lançar, a {folhaTxt(reservada.folha ?? 0)} já vem preenchida ({reservada.membro} · dízimo · Pix · {emReais(reservada.valor)}).{/if}
        {/if}
      </p>
      {#if !celular}<button type="button" class="linha-botao" onclick={onplanilha}><Icone nome="planilha" tam={17} traco={2} />Ver a planilha</button>{/if}
      {#if paraLigar}<button type="button" class="desligado" disabled><Icone nome="cadeado" tam={14} traco={2.2} />Lançar</button>{/if}
    </div>
  {/if}
{/snippet}

{#snippet aviso()}
  {#if podeLigar && paraLigar}
    <div class="aviso" role="status">
      <Icone nome="alerta" tam={20} traco={2.2} />
      <p><strong>{haParaLigar(paraLigar)}</strong>
        {celular ? "Escolha a folha em branco do bloco e digite o número." : `Para cada um, escreva o recibo na próxima folha em branco do bloco de papel e digite o número dela.${geral && cong ? ` ${cong.nome} não ligou e trouxe o bloco.` : ""} Sem ligar, não se lança nem se fecha o mês.`}</p>
    </div>
  {/if}
{/snippet}

{#snippet tabelaArea(a: AreaDigitais)}
  {#if celular}
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>Raro.</strong> A área só acompanha.</p></div>
    <div class="cartao lista-cel">
      {#each ordemDaArea(a.congregacoes) as c (c.id)}
        <div class="linha-cel"><span class="txt"><strong>{c.nome}</strong><span>{c.paraLigar ? `${c.paraLigar} esperando o recibo de papel` : c.noMes ? `${c.noMes} em ${nomeDoMes(a.mes)}` : `nenhum em ${nomeDoMes(a.mes)}`}</span></span>
          {#if c.paraLigar}<span class="etq-ouro">{c.paraLigar}</span>{/if}</div>
      {/each}
    </div>
  {:else}
    <div class="tab" role="table" aria-label="Os dízimos por Pix das congregações da área">
      <div class="fila cab" role="row"><span role="columnheader">Congregação</span><span role="columnheader">Em {nomeDoMes(a.mes)}</span><span role="columnheader">Situação</span></div>
      {#each ordemDaArea(a.congregacoes) as c (c.id)}
        <div class="fila" role="row"><span role="cell" class="nome-c">{c.nome}</span><span role="cell">{c.noMes}</span>
          <span role="cell" class:suave={!c.paraLigar}>{c.paraLigar ? `${c.paraLigar} esperando o recibo de papel` : "nenhum"}</span></div>
      {/each}
    </div>
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>Quem escreve o recibo de papel e liga ao Pix é a tesouraria da congregação. A Tesouraria Geral só liga quando a congregação não fez e trouxe o bloco.</p></div>
  {/if}
{/snippet}

<div class="digitais" class:cel={celular}>
  {#if celular}
    {#if nivel !== "local"}{@render seletor()}{/if}
  {:else}
    <header class="cab-pag">
      <div class="textos"><h1>Dízimos por Pix dos membros</h1><p>{subtitulo}</p></div>
      <div class="acoes">{#if raro}<span class="raro"><Icone nome="alerta" tam={13} traco={2} />{raro}</span>{/if}{@render seletor()}</div>
    </header>
  {/if}

  {#if carregando && !lista && !area}<Estado tipo="carregando" linhas={4} />
  {:else if falha}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if nivel === "area" && !congregacaoId && area}{@render tabelaArea(area)}
  {:else if lista && !cong}
    <p class="vazio">Escolha a congregação em {soVe ? "“Vendo”" : "“Lançando por”"}.</p>
  {:else if lista}
    {@render aviso()}
    {#if celular}
      {@render listaPix()}
      {#if pix && pix.situacao === "INFORMADO" && podeLigar}
        {@render campoFolha()}
        {@render botaoLigar()}
        {@render excluirSnip()}
      {:else if pix}{@render detalhe(pix)}{/if}
    {:else}
      <div class="dois">{@render listaPix()}{#if pix}{@render detalhe(pix)}{:else}<span></span>{/if}</div>
    {/if}
    {@render trava()}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .digitais { display: flex; flex-direction: column; gap: 12px; }
  .cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  .raro { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px dashed var(--sv-campo-borda); font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .aviso { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; background: #FFF4D1; border: 1.5px solid #F2C94C; }
  .cel .aviso { padding: 9px 12px; }
  .aviso > :global(svg) { color: #8A5A00; }
  .aviso p { flex: 1; min-width: 0; font-size: 13px; color: var(--sv-texto); line-height: 1.4; }
  .aviso strong { color: var(--sv-titulo); }
  :global(html[data-tema="escuro"]) .aviso { background: #3A2E0B; border-color: #8A6A14; }
  :global(html[data-tema="escuro"]) .aviso > :global(svg) { color: #FCD34D; }
  .dois { display: grid; grid-template-columns: 1fr 1.05fr; gap: 14px; align-items: start; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; display: flex; flex-direction: column; }
  .lista { padding: 12px 14px; gap: 2px; }
  .cel .lista { padding: 8px 10px; }
  .det { padding: 12px 16px; gap: 8px; }
  .topo { display: flex; align-items: baseline; gap: 10px; margin-bottom: 4px; }
  .topo h2 { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .topo span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .item { display: flex; flex-direction: column; gap: 6px; padding: 9px 10px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; border-radius: 0; }
  .cel .item { padding: 7px 9px; }
  .item:first-of-type { border-top: 0; }
  .item.ativo { border-radius: 10px; background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--fin-forte); border-top-color: transparent; }
  .item.ativo + .item { border-top-color: transparent; }
  .item:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 1px; }
  .l1 { display: flex; align-items: baseline; gap: 8px; }
  .l1 strong { flex: 1; min-width: 0; font-size: 13.5px; color: var(--sv-titulo); }
  .quando { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; }
  .excluido { font-size: 12px; color: var(--sv-suave); font-style: italic; }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 8px 2px; }
  .grupo { display: flex; flex-direction: column; gap: 5px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .nota-rot { font-weight: 400; color: var(--sv-suave); }
  .caixa-folha { height: 44px; border: 2px solid var(--fin-forte); border-radius: 10px; background: var(--sv-campo); display: flex; align-items: center; gap: 9px; padding: 0 12px; color: var(--fin-forte); }
  .caixa-folha.recusa { border-color: var(--sv-atr); }
  .caixa-folha input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; padding: 0; font: inherit; font-size: 17px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .caixa-folha input::placeholder { font-size: 14px; font-weight: 500; color: var(--sv-suave); }
  .ok { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--sv-ok); white-space: nowrap; }
  .conf { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .msg-recusa { font-size: 12.5px; font-weight: 600; color: var(--sv-atr); line-height: 1.4; }
  .dica, .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .dica strong { color: var(--sv-titulo); }
  .lig { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; }
  .ouro:disabled { opacity: .6; cursor: default; }
  .erro { font-size: 12.5px; font-weight: 600; color: var(--sv-atr); background: var(--sv-atr-fundo); padding: 8px 10px; border-radius: 10px; line-height: 1.4; }
  .link-excluir, .texto, .link { border: 0; background: transparent; padding: 0; color: var(--sv-link); font-weight: 600; font-size: 12.5px; text-align: left; }
  .link { font-size: inherit; text-decoration: underline; }
  .cartao-motivo { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--sv-borda); background: var(--sv-fundo); }
  .cartao-motivo textarea { border: 2px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); padding: 8px 10px; font: inherit; font-size: 13.5px; color: var(--sv-titulo); resize: vertical; outline: none; }
  .cartao-motivo textarea:focus { border-color: var(--fin-forte); }
  .acoes-motivo { display: flex; justify-content: flex-end; align-items: center; gap: 14px; }
  .perigo { height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid #B91C1C; background: var(--sv-sup); color: #B91C1C; font-weight: 700; font-size: 13.5px; }
  :global(html[data-tema="escuro"]) .perigo { border-color: #FCA5A5; color: #FCA5A5; }
  .trava { display: flex; align-items: center; gap: 12px; padding: 9px 14px; border-radius: 12px; border: 1.5px dashed var(--sv-campo-borda); }
  .cel .trava { padding: 8px 11px; }
  .trava > :global(svg) { color: var(--sv-suave); }
  .trava.livre > :global(svg) { color: var(--sv-ok); }
  .trava p { flex: 1; min-width: 0; font-size: 12.5px; color: var(--sv-texto); line-height: 1.4; }
  .trava strong { color: var(--sv-titulo); }
  .linha-botao { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-weight: 600; font-size: 13.5px; display: flex; align-items: center; gap: 8px; white-space: nowrap; flex: none; }
  .desligado { height: 40px; padding: 0 14px; border: 0; border-radius: 10px; background: #E8ECF2; color: var(--sv-suave); display: flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 700; white-space: nowrap; flex: none; cursor: default; }
  .cel .desligado { height: 34px; }
  :global(html[data-tema="escuro"]) .desligado { background: #1A3557; }
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .fila { display: grid; grid-template-columns: 1.3fr .6fr 2fr; gap: 12px; align-items: center; min-height: 45px; padding: 0 16px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); }
  .fila .nome-c { color: var(--sv-titulo); font-weight: 700; }
  .fila.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  .suave { color: var(--sv-suave); }
  .aviso-info { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; background: #F5F8FF; border: 1px solid #C9DAFB; }
  .aviso-info > :global(svg) { color: #1D4ED8; }
  .aviso-info p { flex: 1; font-size: 13px; color: var(--sv-texto); line-height: 1.4; }
  :global(html[data-tema="escuro"]) .aviso-info { background: #0F2340; border-color: #2B4A7A; }
  .lista-cel { padding: 4px 13px; }
  .linha-cel { display: flex; align-items: center; gap: 10px; min-height: 52px; border-top: 1px solid var(--sv-linha); }
  .linha-cel:first-child { border-top: 0; }
  .linha-cel .txt { flex: 1; display: flex; flex-direction: column; line-height: 1.3; }
  .linha-cel strong { font-size: 13.5px; color: var(--sv-titulo); }
  .linha-cel .txt span { font-size: 12px; color: var(--sv-suave); }
  .etq-ouro { height: 22px; min-width: 22px; padding: 0 7px; border-radius: 11px; background: var(--sv-pend-fundo); color: var(--sv-pend); font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }
</style>
