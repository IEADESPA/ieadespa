<!-- As despesas da congregação, em "Saídas" (a 2ª leva do Financeiro, issue #137; desenho aprovado: rodada 38, 18/12/2026, versão única).
     - A congregação (a tesoureira, o dirigente, a secretaria; quem tem a permissão "despesas"): o título, os 4 números, a lista do mês (as que
       nasceram e as que andam ou esperam a nota) e, à direita, o caixa dela na Geral e as que repetem. Tocar numa linha abre a despesa à direita
       (anexar a nota, conferir a que nasceu, ou só ver); "Despesa nova" abre o cadastro. No celular, um embaixo do outro (o celular abre a despesa
       sozinha, com o voltar da barra do alto).
     - A área: a tabela das congregações dela; tocar numa abre as despesas dela (com o seletor "Vendo"); "Despesa nova, por uma congregação".
     - A Tesouraria Geral e o Presidente: a fila (telas/despesas/Fila.svelte). Quem só VÊ o Financeiro na Geral e cadastra as despesas de uma
       congregação (o Secretário Geral que também é dirigente) lê a fila e abre, por ela, a tela da congregação (ou da área) dele, com a volta.
     Quem só vê ("despesas_ver") lê tudo, sem os botões; o servidor confere tudo de novo. Os estilos comuns das peças estão aqui (.desp). -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { ponte } from "../../comum/ponte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import { hojeBrasilia } from "../blocos";
  import { barra, nivelDaTesouraria } from "../estado.svelte";
  import { diaComSemana, NomeDoMes, nomeDoMes } from "../lancamentos";
  import { lerArea, lerPainel, negTexto, subConferir, subEsperando, tirarRepeticao, type AreaDespesas, type Despesa, type Minhas, type Nasceu, type PainelDespesas, type Repete } from "../despesas";
  import Abrir from "./despesas/Abrir.svelte";
  import Area from "./despesas/Area.svelte";
  import CaixaCartao from "./despesas/CaixaCartao.svelte";
  import Fila from "./despesas/Fila.svelte";
  import Lista from "./despesas/Lista.svelte";
  import Nova from "./despesas/Nova.svelte";
  import Parametros from "./despesas/Parametros.svelte";
  import Repetem from "./despesas/Repetem.svelte";
  import Tipos from "./despesas/Tipos.svelte";

  /** parte: "saidas" (as despesas), "tipos" (a lista dos tipos) ou "parametros" (o valor do Presidente); as duas últimas só na Geral e usam os
   *  estilos daqui (.desp) */
  interface Props { celular: boolean; parte?: "saidas" | "tipos" | "parametros" }
  let { celular, parte = "saidas" }: Props = $props();

  /** quem só vê a Geral, na congregação (ou nas congregações) em que cadastra; null: a tela do nível dele */
  let minhas = $state.raw<Minhas | null>(null);
  const daTesouraria = nivelDaTesouraria();
  const nivel = $derived(!minhas ? daTesouraria : minhas.pelaArea || minhas.congregacoes.length > 1 ? "area" : "local");
  const sessao = ponte().sessao();
  const hoje = hojeBrasilia();
  type Vista = { readonly k: "lista" } | { readonly k: "nova" } | { readonly k: "despesa"; readonly d: Despesa } | { readonly k: "nasceu"; readonly n: Nasceu };

  let painel = $state.raw<PainelDespesas | null>(null);
  let area = $state.raw<AreaDespesas | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  /** a área: a congregação aberta (null: a tabela de todas) */
  let aberta = $state<number | null>(null);
  let vista = $state.raw<Vista>({ k: "lista" });
  let seletorAberto = $state(false);
  let tirando = $state<number | null>(null);
  /** a área, no cadastro: o caixa da congregação escolhida no campo */
  let caixaEscolhida = $state<number | null>(null);
  let limiteEscolhida = $state<number | null>(null);
  let pedido = 0;

  const congregacoes = $derived(area?.congregacoes ?? []);
  /** as congregações em que a pessoa cadastra (o servidor diz): as do campo "Congregação" da despesa nova */
  const ondeCadastra = $derived(congregacoes.filter((c) => area?.cadastraEm.includes(c.id)));
  const areaNome = $derived(congregacoes[0]?.area ?? "área");
  const cadastra = $derived(painel?.cadastra ?? false);
  const nomeCong = $derived(painel?.congregacao?.nome ?? "");
  const mes = $derived(painel?.mes ?? area?.mes ?? `${hoje.slice(0, 7)}-01`);

  $effect(() => {
    if (parte !== "saidas") return;
    const v = vista;
    barra.tituloCelular = v.k === "nova" ? "Despesa nova" : v.k === "nasceu" ? "Conferir e mandar" : v.k === "despesa" ? (v.d.faltaNota && cadastra ? "Anexar a nota" : "A despesa") : "Despesas";
    barra.passo = v.k !== "lista" ? { rotulo: barra.tituloCelular, voltar: () => voltar() }
      : nivel === "area" && aberta !== null && nomeCong ? { rotulo: nomeCong, voltar: () => fecharCongregacao() }
      : minhas ? { rotulo: nivel === "local" && nomeCong ? nomeCong : "Despesas", voltar: () => trocarMinhas(null) } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(): Promise<void> {
    if (nivel === "geral" || parte !== "saidas") { carregando = false; return; }
    const n = ++pedido;
    carregando = true;
    falha = "";
    if (nivel === "area" && aberta === null) {
      const r = await lerArea(!!minhas);
      if (n !== pedido) return;
      carregando = false;
      if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
      area = r.dados;
      painel = null;
      return;
    }
    const r = await lerPainel(aberta, !!minhas);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    painel = r.dados;
  }
  $effect(() => { untrack(() => void carregar()); });

  /** da fila da Geral para as despesas da congregação dele, e a volta */
  function trocarMinhas(m: Minhas | null): void {
    minhas = m;
    painel = null;
    area = null;
    abrirCongregacao(null);
  }
  function voltar(): void {
    vista = { k: "lista" };
    caixaEscolhida = null;
  }
  function feito(): void {
    vista = { k: "lista" };
    void carregar();
  }
  function abrirCongregacao(id: number | null): void {
    seletorAberto = false;
    aberta = id;
    vista = { k: "lista" };
    void carregar();
  }
  function fecharCongregacao(): void { abrirCongregacao(null); }
  /** a área, no cadastro: escolheu a congregação no campo; o "Como fica" usa o caixa dela */
  async function escolherNoCadastro(id: number): Promise<void> {
    const r = await lerPainel(id, !!minhas);
    caixaEscolhida = r.ok && r.dados.caixa ? r.dados.caixa.saldo : null;
    limiteEscolhida = r.ok ? (r.dados.limite ?? null) : null;
  }
  async function tirar(rep: Repete): Promise<void> {
    if (tirando !== null) return;
    tirando = rep.id;
    const r = await tirarRepeticao(rep.id);
    tirando = null;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    void carregar();
  }
  // a área abre a lista de uma congregação, e o seletor volta à tabela; a congregação vê a dela
  const doSeletor = $derived(nivel === "area"
    ? congregacoes.map((c) => ({ id: c.id, nome: c.nome, numero: c.numero, area: c.area }))
    : painel?.congregacao ? [{ id: painel.congregacao.id, nome: painel.congregacao.nome, area: null }] : []);
</script>

{#snippet seletor()}
  <SeletorCongregacao nivel={nivel === "area" ? "area" : "local"} rotulo={nivel === "area" ? "Vendo" : "A sua congregação"} congregacoes={doSeletor}
    atual={nivel === "area" ? aberta : (painel?.congregacao?.id ?? null)} {celular} bind:aberto={seletorAberto}
    semEscolha={nivel === "area" ? `As ${congregacoes.length} da ${areaNome}` : nomeCong || "A sua congregação"} onescolher={(id) => abrirCongregacao(id)} />
  {#if minhas && !celular && vista.k === "lista"}<button type="button" class="linha-bt" onclick={() => trocarMinhas(null)}><Icone nome="voltar" tam={17} traco={2} />A fila da Geral</button>{/if}
{/snippet}

{#snippet numeros(p: PainelDespesas)}
  {@const nums = [
    { rot: `Caixa de ${nomeCong}`, val: p.caixa ? negTexto(p.caixa.saldo) : "—",
      sub: p.caixa && p.caixa.saldo < 0 ? "a recompor" : "o saldo dos comprovantes", tom: p.caixa && p.caixa.saldo < 0 ? "verm" : "" },
    { rot: "Falta a nota", val: String(p.numeros?.faltaNota ?? 0), sub: "até o fechamento", tom: p.numeros?.faltaNota ? "verm" : "" },
    { rot: "Confira o valor", val: String(p.numeros?.conferir ?? 0), sub: subConferir(p.nasceram ?? []), tom: p.numeros?.conferir ? "ouro" : "" },
    { rot: "Esperando a Geral", val: String(p.numeros?.esperando ?? 0), sub: subEsperando(p.despesas ?? []), tom: "" }
  ].slice(0, celular ? 2 : 4)}
  <div class="numeros" style:grid-template-columns="repeat({nums.length}, minmax(0, 1fr))">
    {#each nums as x (x.rot)}<section class="num" aria-label={x.rot}><span>{x.rot}</span><strong class={x.tom}>{x.val}</strong><em>{x.sub}</em></section>{/each}
  </div>
{/snippet}

{#snippet botaoNova(rotulo: string)}
  <button type="button" class="bt-ouro" onclick={() => (vista = { k: "nova" })}><Icone nome="mais" tam={18} traco={2.2} />{rotulo}</button>
{/snippet}

{#snippet congregacao(p: PainelDespesas)}
  {@const lista = { titulo: celular ? NomeDoMes(mes) : `As despesas de ${nomeDoMes(mes)}`, despesas: p.despesas ?? [], nasceram: p.nasceram ?? [] }}
  {#if vista.k === "nova" && p.congregacao}
    {#if !celular}
      <header class="cab-pag"><div class="textos"><h1>Despesa nova</h1><p>Congregação {nomeCong} · {diaComSemana(hoje)}</p></div>
        <div class="acoes">{@render seletor()}<button type="button" class="linha-bt" onclick={voltar}><Icone nome="voltar" tam={17} traco={2} />As despesas</button></div></header>
    {/if}
    <Nova {celular} congregacao={p.congregacao} congregacoes={[]} caixa={p.caixa?.saldo ?? null} limite={p.limite ?? null} quem={sessao.nome} {hoje}
      onescolher={() => {}} onfeito={feito} oncancelar={voltar} />
  {:else if vista.k === "despesa" || vista.k === "nasceu"}
    {@const alvo = vista.k === "despesa" ? { k: "despesa" as const, d: vista.d } : { k: "nasceu" as const, n: vista.n }}
    {#if celular}
      {#key alvo.k === "despesa" ? `d${alvo.d.id}` : `s${alvo.n.serieId}`}<Abrir {celular} {alvo} congregacao={nomeCong} {cadastra} onfeito={feito} />{/key}
    {:else}
      <header class="cab-pag"><div class="textos"><h1>{vista.k === "nasceu" ? "Conferir e mandar" : vista.d.faltaNota && cadastra ? "Anexar a nota" : `${vista.d.tipo} · ${vista.d.detalhe}`}</h1>
        <p>{vista.k === "nasceu" ? "a despesa que repete nasceu com o último valor" : vista.d.faltaNota && cadastra ? `a nota de uma despesa que já foi ${vista.d.situacao === "PAGA" ? (vista.d.quemPaga === "CONGREGACAO" ? "reposta" : "paga") : "cadastrada"}` : "o que a congregação cadastrou e o que a Geral fez"} · {diaComSemana(hoje)}</p></div>
        <div class="acoes">{@render seletor()}<button type="button" class="linha-bt" onclick={voltar}><Icone nome="voltar" tam={17} traco={2} />As despesas</button></div></header>
      <div class="dois" style:grid-template-columns="minmax(0, 1fr) minmax(0, 1.1fr)">
        <Lista celular={false} curta titulo={`As despesas de ${nomeDoMes(mes)}`} despesas={lista.despesas} nasceram={lista.nasceram} caixa={p.caixa?.saldo}
          aberta={alvo.k === "despesa" ? { id: alvo.d.id } : { serieId: alvo.n.serieId }} onabrir={(d) => (vista = { k: "despesa", d })} onnasceu={(n) => (vista = { k: "nasceu", n })} />
        <div class="col">
          {#key alvo.k === "despesa" ? `d${alvo.d.id}` : `s${alvo.n.serieId}`}<Abrir celular={false} {alvo} congregacao={nomeCong} {cadastra} onfeito={feito} />{/key}
          {#if alvo.k === "nasceu" && cadastra}<div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>Para parar de repetir (mudou de plano, saiu do salão), desligue “Repete todo mês”: o mês que vem não nasce mais.</p></div>{/if}
        </div>
      </div>
    {/if}
  {:else if celular}
    {#if nivel === "area"}{@render seletor()}{/if}
    {@render numeros(p)}
    {#if cadastra}{@render botaoNova("Despesa nova")}{/if}
    <Lista {celular} titulo={lista.titulo} despesas={lista.despesas} nasceram={lista.nasceram} caixa={p.caixa?.saldo} onabrir={(d) => (vista = { k: "despesa", d })} onnasceu={(n) => (vista = { k: "nasceu", n })} />
    {#if p.caixa}<CaixaCartao {celular} congregacao={nomeCong} caixa={p.caixa} {mes} />{/if}
    {#if p.repetem?.length}<Repetem {celular} repetem={p.repetem} nasceram={p.nasceram ?? []} podeTirar={cadastra} {tirando} ontirar={(r) => void tirar(r)} />{/if}
  {:else}
    <header class="cab-pag"><div class="textos"><h1>As despesas de {nomeCong}</h1><p>o que a congregação cadastrou e o que a Geral fez · {diaComSemana(hoje)}</p></div>
      <div class="acoes">{@render seletor()}{#if cadastra}{@render botaoNova("Despesa nova")}{/if}</div></header>
    {@render numeros(p)}
    <div class="dois" style:grid-template-columns="minmax(0, 1.7fr) minmax(0, 1fr)">
      <Lista {celular} titulo={lista.titulo} despesas={lista.despesas} nasceram={lista.nasceram} caixa={p.caixa?.saldo} onabrir={(d) => (vista = { k: "despesa", d })} onnasceu={(n) => (vista = { k: "nasceu", n })} />
      <div class="col">
        {#if p.caixa}<CaixaCartao {celular} congregacao={nomeCong} caixa={p.caixa} {mes} />{/if}
        {#if p.repetem?.length}<Repetem {celular} repetem={p.repetem} nasceram={p.nasceram ?? []} podeTirar={cadastra} {tirando} ontirar={(r) => void tirar(r)} />{/if}
      </div>
    </div>
  {/if}
{/snippet}

<div class="desp" class:cel={celular}>
  {#if parte === "tipos"}<Tipos {celular} />
  {:else if parte === "parametros"}<Parametros {celular} />
  {:else if nivel === "geral"}<Fila {celular} onminhas={trocarMinhas} />
  {:else if carregando && !painel && !area}<Estado tipo="carregando" linhas={5} />
  {:else if falha}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if nivel === "area" && aberta === null && area}
    {#if vista.k === "nova"}
      {#if !celular}
        <header class="cab-pag"><div class="textos"><h1>Despesa nova</h1><p>a área cadastra em nome de uma congregação dela · {diaComSemana(hoje)}</p></div>
          <div class="acoes">{@render seletor()}<button type="button" class="linha-bt" onclick={voltar}><Icone nome="voltar" tam={17} traco={2} />As despesas</button></div></header>
      {/if}
      <Nova {celular} congregacao={null} congregacoes={ondeCadastra} caixa={caixaEscolhida} limite={limiteEscolhida} quem={sessao.nome} {hoje}
        onescolher={(id) => void escolherNoCadastro(id)} onfeito={feito} oncancelar={voltar} />
    {:else if !(celular && seletorAberto)}
      <Area {celular} {mes} {congregacoes} {areaNome} hojeTexto={diaComSemana(hoje)} cadastra={ondeCadastra.length > 0}
        {seletor} onver={(id) => abrirCongregacao(id)} onnova={() => (vista = { k: "nova" })} />
    {:else}{@render seletor()}{/if}
  {:else if painel && !painel.congregacao}
    {@render seletor()}
    <Estado tipo="vazio" texto="Escolha a congregação para ver as despesas dela." />
  {:else if painel}
    {@render congregacao(painel)}
  {/if}
</div>

<style>
  .desp { display: flex; flex-direction: column; gap: 12px; }
  .desp.cel { gap: 10px; }
  /* sem peso (:where): não passa por cima do tamanho e do peso que cada componente dá aos botões dele */
  :where(.desp) :global(button) { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .desp :global(button:disabled) { cursor: default; opacity: .7; }
  /* o título da página (r18Tit) */
  .desp :global(.cab-pag) { display: flex; align-items: center; gap: 14px; }
  .desp :global(.cab-pag .textos) { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  /* com os botões ao lado, o título e a linha de baixo quebram, em vez de sair cortados */
  .desp :global(.cab-pag h1) { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; text-wrap: pretty; }
  .desp :global(.cab-pag p) { font-size: 13.5px; line-height: 1.4; color: var(--sv-suave); text-wrap: pretty; }
  .desp :global(.cab-pag .acoes) { display: flex; gap: 10px; align-items: center; flex: none; }
  /* os números do alto (r16aNum) */
  .desp :global(.numeros) { display: grid; gap: 10px; }
  .desp :global(.num) { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .desp :global(.num span) { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .desp :global(.num strong) { font-size: 18px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .desp :global(.num strong.verm) { color: #B91C1C; }
  .desp :global(.num strong.ouro) { color: #8A5A00; }
  .desp :global(.num strong.roxo) { color: #6D28D9; }
  .desp :global(.num em) { font-style: normal; font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* o nível no alto (m8Nivel: "Sede administrativa", "Igreja toda") */
  .desp :global(.nivel) { height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); display: flex; align-items: center; gap: 8px;
    font-size: 14px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; }
  .desp :global(.nivel svg) { color: var(--sv-icone); }
  /* as abas (r37Abas) e, no celular, as pílulas (r37Pils) */
  .desp :global(.abas) { display: flex; gap: 2px; border-bottom: 1px solid var(--sv-borda); flex: none; }
  .desp :global(.abas button) { height: 38px; padding: 0 14px; display: flex; align-items: center; gap: 7px; white-space: nowrap; font-size: 14px; font-weight: 500; color: var(--sv-suave); border: 0;
    background: transparent; }
  .desp :global(.abas button.on) { font-weight: 700; color: var(--sv-titulo); box-shadow: inset 0 -3px 0 #0F766E; }
  .desp :global(.abas .cont) { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; box-sizing: border-box; font-size: 11.5px; font-weight: 800; display: flex; align-items: center;
    justify-content: center; background: var(--sv-fundo); color: var(--sv-suave); border: 1px solid var(--sv-borda); }
  .desp :global(.abas button.on .cont) { background: #FFB800; color: #0A2342; border-color: #FFB800; }
  .desp :global(.pilulas) { display: flex; gap: 6px; flex: none; }
  .desp :global(.pilulas button) { flex: 1; min-width: 0; height: 32px; border-radius: 16px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 4px;
    font-size: 12.5px; font-weight: 700; white-space: nowrap; border: 1px solid var(--sv-borda); color: var(--sv-texto); background: var(--sv-sup); }
  .desp :global(.pilulas button.on) { background: #0A2342; color: #FFFFFF; border-color: #0A2342; }
  .desp :global(.pilulas .cont) { font-size: 11px; font-weight: 800; color: var(--sv-suave); }
  .desp :global(.pilulas button.on .cont) { color: #FFB800; }
  /* a tabela (r16aTab): o cartão, o cabeçalho e as linhas; as colunas, cada tela põe as suas */
  .desp :global(.tab) { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .desp :global(.fila) { display: grid; gap: 10px; padding: 0 16px; min-height: 44px; align-items: center; width: 100%; border: 0; border-top: 1px solid var(--sv-linha);
    background: transparent; text-align: left; font-size: 13.5px; color: var(--sv-texto); }
  .desp :global(.fila > *) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .desp :global(.fila.cab) { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  /* duas colunas (r17Dois) e a coluna (r18Col) */
  .desp :global(.dois) { display: grid; gap: 14px; align-items: start; }
  .desp :global(.col) { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  /* o cartão (r32Car) */
  .desp :global(.car) { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 11px 14px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .desp.cel :global(.car) { padding: 8px 12px; }
  .desp :global(.car-topo) { display: flex; align-items: center; gap: 8px; min-height: 24px; margin-bottom: 6px; }
  .desp :global(.car-topo h2) { font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* a etiqueta (r18Etiq, com os tons R17_TONS) */
  .desp :global(.etq) { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .desp :global(.etq.verde) { background: #DDF3EF; color: #0F766E; }
  .desp :global(.etq.azul) { background: #E3ECFD; color: #1D4ED8; }
  .desp :global(.etq.ouro) { background: #FFF4D1; color: #8A5A00; }
  .desp :global(.etq.roxo) { background: #EFE7FD; color: #6D28D9; }
  .desp :global(.etq.verm) { background: #FDE4E4; color: #B91C1C; }
  /* a linha da lista (r28Pes) e o ícone do tipo (r32Ic) */
  .desp :global(.pes) { display: flex; align-items: center; gap: 10px; min-height: 44px; width: 100%; border: 0; background: transparent; text-align: left; padding: 0; color: inherit; }
  .desp :global(.pes + .pes) { border-top: 1px solid var(--sv-linha); }
  .desp :global(button.pes:hover) { background: var(--sv-fundo); }
  .desp :global(button.pes:focus-visible) { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .desp :global(.pes.sel), .desp :global(button.pes.sel:hover) { background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; margin: 0 -14px; padding: 0 14px; width: calc(100% + 28px); }
  .desp :global(.pes .t) { flex: 1; min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .desp :global(.pes .t strong) { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .desp :global(.pes .t > span) { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .desp :global(.pes .t > span.inteiro) { white-space: normal; }
  /* no celular, o texto comprido quebra em duas linhas em vez de sumir em reticências (a regra dele de 11/12: nada cortado na tela pequena) */
  .desp.cel :global(.pes .t strong), .desp.cel :global(.pes .t > span), .desp.cel :global(.car-topo h2), .desp.cel :global(.arq .t strong), .desp.cel :global(.arq .t span) { white-space: normal;
    overflow-wrap: anywhere; }
  .desp.cel :global(.pes) { padding-block: 4px; }
  .desp.cel :global(.car-topo) { align-items: flex-start; }
  .desp :global(.ic) { width: 32px; height: 32px; border-radius: 9px; flex: none; background: #DCFCE7; color: #15803D; display: flex; align-items: center; justify-content: center; }
  .desp :global(.ic.verm) { background: #FDE4E4; color: #B91C1C; }
  /* a linha de conta (r38Lin) */
  .desp :global(.lin) { display: flex; align-items: center; gap: 10px; min-height: 30px; font-size: 13px; }
  .desp :global(.lin + .lin) { border-top: 1px solid var(--sv-linha); }
  .desp :global(.lin.soma) { border-top: 1.5px solid var(--sv-borda); }
  .desp :global(.lin .r) { flex: 1; min-width: 0; line-height: 1.3; font-weight: 500; color: var(--sv-titulo); }
  .desp :global(.lin .v) { font-weight: 600; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .desp :global(.lin.soma .r), .desp :global(.lin.falta .r) { font-weight: 700; }
  .desp :global(.lin.soma .v), .desp :global(.lin.falta .v) { font-weight: 800; }
  .desp :global(.lin.falta .r), .desp :global(.lin.falta .v) { color: #B91C1C; }
  /* a caixa de destaque (r38Caixa) e os avisos (r16aAviso) */
  .desp :global(.dest) { display: flex; gap: 10px; align-items: flex-start; padding: 9px 12px; border-radius: 12px; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .desp :global(.dest strong) { color: var(--sv-titulo); }
  .desp :global(.dest > svg) { flex: none; }
  .desp :global(.dest.ouro) { background: #FFF4D1; }
  .desp :global(.dest.ouro > svg) { color: #8A5A00; }
  .desp :global(.dest.verde) { background: #DDF3EF; }
  .desp :global(.dest.verde > svg) { color: #0F766E; }
  .desp :global(.dest.verm) { background: #FDE4E4; }
  .desp :global(.dest.verm > svg) { color: #B91C1C; }
  .desp :global(.aviso-info), .desp :global(.aviso-alerta) { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4;
    color: var(--sv-texto); }
  .desp :global(.aviso-info) { background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .desp :global(.aviso-info > svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .desp :global(.aviso-alerta) { background: #FFF8E1; border: 1px solid #F2D27A; }
  .desp :global(.aviso-alerta > svg) { color: #7A5800; flex: none; margin-top: 1px; }
  .desp :global(.aviso-info strong), .desp :global(.aviso-alerta strong) { color: var(--sv-titulo); }
  .desp :global(.nota) { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  /* os botões (m8Ouro, m8Linha, r37Verm) e o link */
  .desp :global(.bt-ouro) { height: 42px; padding: 0 16px; border-radius: 10px; background: #FFB800; color: #0A2342; border: 0; display: flex; align-items: center; justify-content: center; gap: 8px;
    font-size: 14px; font-weight: 700; white-space: nowrap; }
  .desp.cel :global(.bt-ouro) { height: 44px; }
  .desp :global(.cab-pag .bt-ouro) { height: 42px; }
  .desp :global(.linha-bt) { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: transparent; color: var(--sv-titulo); display: flex;
    align-items: center; justify-content: center; gap: 8px; font-size: 14px; font-weight: 600; white-space: nowrap; }
  .desp :global(.linha-bt > svg) { color: var(--sv-icone); }
  .desp :global(.verm-bt) { height: 42px; padding: 0 14px; border-radius: 10px; border: 1.5px solid #B91C1C; background: transparent; color: #B91C1C; display: flex; align-items: center;
    justify-content: center; gap: 8px; font-size: 14px; font-weight: 700; white-space: nowrap; }
  .desp :global(.link) { color: var(--sv-link); font-weight: 700; font-size: 12.5px; background: none; border: 0; padding: 0; }
  /* o campo (r37Campo) */
  .desp :global(.campo) { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .desp :global(.campo .rot) { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .desp :global(.campo .obrig) { color: #B91C1C; }
  .desp :global(.campo .nt) { font-weight: 400; color: var(--sv-suave); }
  .desp :global(.campo input), .desp :global(.campo select), .desp :global(.campo .caixa) { min-height: 38px; height: 38px; border: 1px solid var(--sv-campo-borda); border-radius: 9px;
    box-sizing: border-box; background: var(--sv-campo); padding: 0 11px; font: inherit; font-size: 13.5px; color: var(--sv-texto); width: 100%; min-width: 0; }
  .desp :global(.campo input:focus), .desp :global(.campo select:focus), .desp :global(.campo .caixa.foco) { border: 2px solid #FFB800; outline: none; padding: 0 10px; }
  .desp :global(.campo input.erro) { border: 1.5px solid #B91C1C; }
  /* o dinheiro com o "R$" na frente, dentro do campo (o desenho: "R$ 180,00") */
  .desp :global(.campo .dinheiro) { position: relative; display: block; min-width: 0; }
  .desp :global(.campo .dinheiro > span) { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); font-size: 13.5px; color: var(--sv-texto); pointer-events: none; }
  .desp :global(.campo .dinheiro > input) { padding-left: 33px; }
  .desp :global(.campo .dinheiro > input:focus) { padding-left: 32px; }
  .desp :global(.campo .dica) { font-size: 11.5px; color: var(--sv-suave); line-height: 1.35; }
  .desp :global(.erro-campo) { display: flex; align-items: center; gap: 5px; font-size: 12px; color: #B91C1C; }
  /* a escolha entre cartões (r38Escolha) */
  .desp :global(.escolha) { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .desp :global(.escolha button) { display: flex; align-items: flex-start; gap: 9px; padding: 8px 11px; border-radius: 10px; box-sizing: border-box; border: 1px solid var(--sv-campo-borda);
    background: var(--sv-campo); text-align: left; min-width: 0; }
  .desp.cel :global(.escolha button) { padding: 7px 10px; }
  .desp :global(.escolha button[aria-checked="true"]) { border: 2px solid #FFB800; background: #FFF8E1; padding: 7px 10px; }
  .desp.cel :global(.escolha button[aria-checked="true"]) { padding: 6px 9px; }
  .desp :global(.escolha .bola) { width: 18px; height: 18px; border-radius: 9px; flex: none; margin-top: 1px; box-sizing: border-box; border: 1.5px solid var(--sv-campo-borda); background: var(--sv-sup); }
  .desp :global(.escolha button[aria-checked="true"] .bola) { border: 5px solid #0A2342; background: #FFFFFF; }
  .desp :global(.escolha .t) { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; }
  .desp :global(.escolha .t strong) { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .desp :global(.escolha .t span) { font-size: 11.5px; color: var(--sv-suave); }
  /* a chave (r38Chave) e a linha "Repete todo mês" (r38Repete) */
  .desp :global(.chave) { width: 38px; height: 22px; border-radius: 11px; flex: none; box-sizing: border-box; padding: 2px; display: flex; justify-content: flex-start; background: var(--sv-campo-borda); }
  .desp :global(.chave.on) { justify-content: flex-end; background: #0F766E; }
  .desp :global(.chave > span) { width: 18px; height: 18px; border-radius: 9px; background: #FFFFFF; }
  .desp :global(.repete) { display: flex; align-items: center; gap: 10px; padding: 7px 11px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); text-align: left; width: 100%; }
  .desp.cel :global(.repete) { padding: 6px 10px; }
  .desp :global(.repete.on) { border-color: #0F766E; }
  .desp :global(.repete .t) { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; }
  .desp :global(.repete .t strong) { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .desp :global(.repete .t > span) { font-size: 11.5px; color: var(--sv-suave); }
  /* a foto ou o arquivo (r38Bt, r38Arq) */
  .desp :global(.bts-foto) { display: flex; gap: 8px; }
  .desp :global(.bt-foto) { height: 38px; flex: 1; min-width: 0; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo);
    display: flex; align-items: center; justify-content: center; gap: 7px; font-size: 13px; font-weight: 600; white-space: nowrap; cursor: pointer; position: relative; }
  .desp :global(.bt-foto > svg) { color: var(--sv-icone); }
  .desp :global(.bt-foto:focus-within) { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  /* o input[type=file] vence a altura mínima do .campo input: o campo escondido fica com 1px de verdade */
  .desp :global(.escondido), .desp :global(.campo input[type="file"].escondido) { position: absolute; width: 1px; min-width: 0; height: 1px; min-height: 0; padding: 0; border: 0; opacity: 0; overflow: hidden; }
  .desp :global(.arq) { display: flex; align-items: center; gap: 10px; padding: 5px 10px 5px 5px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); min-width: 0;
    width: 100%; text-align: left; }
  .desp :global(.arq .doc) { width: 38px; height: 38px; border-radius: 7px; flex: none; background: #E3ECFD; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .desp.cel :global(.arq .doc) { width: 34px; height: 34px; }
  .desp :global(.arq .t) { flex: 1; min-width: 0; line-height: 1.3; display: flex; flex-direction: column; }
  .desp :global(.arq .t strong) { font-size: 13px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .desp :global(.arq .t span) { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
