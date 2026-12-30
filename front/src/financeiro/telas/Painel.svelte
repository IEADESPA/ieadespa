<!-- O PAINEL DE FINANÇAS (issue #323, pedido dele de 30/12/2026): a primeira tela do módulo, no modelo dos Painéis de Membros e da Estrutura. No alto,
     quatro números; embaixo, "o que falta fazer" (a área vê congregação por congregação) e os atalhos para o trabalho do dia. Cada nível vê só o que
     já via nas outras telas: tudo vem das mesmas rotas, lidas juntas, e a que falhar fica com um traço e o "Tentar de novo", sem derrubar o resto.
     Quem só vê o Financeiro (#142) recebe os atalhos com o nome da tela, sem verbo de gravar. Os textos e as contagens estão em ../painel.ts. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { pedir } from "../../comum/api";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { plural } from "../../comum/formato";
  import type { TomChip } from "../../comum/tipos";
  import { acessoDespesas, escopo, ir, nivelDaSessao, soVeOFinanceiro, temConselhoFiscal, textoEscopoModulo, type Rota } from "../estado.svelte";
  import type { AreaLancamentos, AreaRepasses, PaginaBlocos, PainelAberturas, PainelFechamento, PainelRepasses, TomDoRelatorio } from "../tipos";
  import { hojeBrasilia } from "../blocos";
  import { lerAberturas } from "../aberturas";
  import { lerFila, type Fila } from "../despesas";
  import { lerFechamento } from "../fechamento";
  import { diaComSemana, lerArea, nomeDoMes } from "../lancamentos";
  import { lerAreaRepasses, lerRepasses } from "../repasses";
  import { enumerar, linhasDaArea, numerosDaArea, numerosDaCongregacao, numerosDaGeral, numerosDoFechamento, tarefasDaCongregacao, tarefasDaGeral, tarefasDoConselho,
    type NumeroDoPainel, type Peca, type Tarefa } from "../painel";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const nivel = nivelDaSessao();
  const soVe = soVeOFinanceiro();
  const hoje = hojeBrasilia();
  const LIMITE = 6, LIMITE_AREA = 12;
  const TOM: Record<TomDoRelatorio, TomChip> = { verde: "ok", ouro: "pendente", azul: "info", verm: "atrasado", neutro: "neutro" };

  // ---- as leituras: juntas, e cada uma por si ----
  const LENDO = { dados: null, erro: "" } as const;
  let lanc = $state.raw<Peca<AreaLancamentos>>(LENDO);
  let rep = $state.raw<Peca<PainelRepasses>>(LENDO);
  let repArea = $state.raw<Peca<AreaRepasses>>(LENDO);
  let blocos = $state.raw<Peca<PaginaBlocos>>(LENDO);
  let desp = $state.raw<Peca<Fila>>(LENDO);
  let aber = $state.raw<Peca<PainelAberturas>>(LENDO);
  let fech = $state.raw<Peca<PainelFechamento>>(LENDO);

  type Resposta<T> = { readonly ok: true; readonly dados: T } | { readonly ok: false; readonly mensagem: string };
  async function ler<T>(pedido: Promise<Resposta<T>>, guardar: (p: Peca<T>) => void): Promise<void> {
    guardar(LENDO);
    const r = await pedido;
    guardar(r.ok ? { dados: r.dados, erro: "" } : { dados: null, erro: r.mensagem });
  }
  interface Leitura { readonly nome: string; readonly agora: () => Peca<unknown>; readonly ler: () => Promise<void> }
  const osRepassesDaArea: Leitura = { nome: "os repasses", agora: () => repArea, ler: () => ler(lerAreaRepasses(), (p) => { repArea = p; }) };
  /** quem é "da congregação" mas cuida de mais de uma vê a lista delas, como a área */
  const porCongregacao = $derived(nivel === "area" || (nivel === "local" && (lanc.dados?.congregacoes.length ?? 0) > 1));
  const osLancamentos: Leitura = { nome: "os lançamentos", agora: () => lanc, ler: () => ler(lerArea(), (p) => {
    lanc = p;
    if (nivel === "local" && (p.dados?.congregacoes.length ?? 0) > 1) void osRepassesDaArea.ler();
  }) };
  // a primeira página dos blocos traz os recibos em branco da congregação e o alcance de quem vê (o cabeçalho do módulo)
  const osBlocos: Leitura = { nome: "os blocos de recibo", agora: () => blocos, ler: () => ler(pedir<PaginaBlocos>("/financeiro/blocos"), (p) => {
    blocos = p;
    if (p.dados) escopo.tela = p.dados.escopo;
  }) };
  const oFechamento: Leitura = { nome: "o fechamento do mês", agora: () => fech, ler: () => ler(lerFechamento(null, true), (p) => { fech = p; }) };
  /** a tesoureira (ou quem é da área) que também é do Conselho Fiscal: as notas e o voto dela entram no que falta fazer */
  const tambemConselho = (nivel === "local" || nivel === "area") && temConselhoFiscal();
  const LEITURAS: readonly Leitura[] =
    nivel === "conselho" ? [oFechamento]
    : nivel === "geral" ? [osLancamentos, osRepassesDaArea,
      { nome: "as despesas", agora: () => desp, ler: () => ler(lerFila(), (p) => { desp = p; }) },
      { nome: "os saldos de abertura", agora: () => aber, ler: () => ler(lerAberturas(), (p) => { aber = p; }) }]
    : [...(nivel === "area" ? [osLancamentos, osRepassesDaArea, osBlocos] : [osLancamentos, { nome: "os repasses", agora: () => rep, ler: () => ler(lerRepasses(null), (p) => { rep = p; }) }, osBlocos]), ...(tambemConselho ? [oFechamento] : [])];
  onMount(() => { for (const l of LEITURAS) void l.ler(); });

  const lendo = $derived(LEITURAS.some((l) => { const p = l.agora(); return !p.dados && !p.erro; }));
  const falhas = $derived(LEITURAS.filter((l) => l.agora().erro));

  // ---- o que se mostra ----
  const livres = $derived<Peca<number>>(blocos.dados ? { dados: blocos.dados.resumo.tipo === "seus" ? blocos.dados.resumo.folhasLivres : 0, erro: "" } : { dados: null, erro: blocos.erro });
  const numeros = $derived.by((): NumeroDoPainel[] => {
    if (nivel === "conselho") return numerosDoFechamento(fech);
    if (nivel === "geral") return numerosDaGeral({ lanc, rep: repArea, desp });
    return porCongregacao ? numerosDaArea({ lanc, rep: repArea }) : numerosDaCongregacao({ rep, livres });
  });
  const tarefas = $derived.by((): Tarefa[] => {
    if (lendo) return [];
    const doConselho = fech.dados ? tarefasDoConselho(fech.dados) : [];
    if (nivel === "conselho" || porCongregacao) return doConselho;
    if (nivel === "geral") return tarefasDaGeral({ lanc: lanc.dados, rep: repArea.dados, desp: desp.dados, aber: aber.dados?.nivel === "geral" ? aber.dados : null });
    const l = tarefasDaCongregacao({ lanc: lanc.dados?.congregacoes[0] ?? null, rep: rep.dados, livres: livres.dados, hoje: rep.dados?.hoje ?? hoje });
    return [...(soVe ? l.filter((t) => t.chave !== "comecar") : l), ...doConselho];
  });
  let todos = $state(false);
  const tarefasVisiveis = $derived(todos ? tarefas : tarefas.slice(0, LIMITE));
  const linhas = $derived(porCongregacao && lanc.dados ? linhasDaArea(lanc.dados, repArea.dados) : []);
  const pendentes = $derived(linhas.filter((l) => !l.emDia));
  const linhasVisiveis = $derived(todos ? linhas : pendentes.slice(0, LIMITE_AREA));
  /** no começo do mês, com o anterior aberto, a situação do repasse ainda é a do anterior: a coluna diz de que mês é */
  const mesDoRepasse = $derived(repArea.dados ? `Repasse de ${nomeDoMes(repArea.dados.mes)}` : "Repasse");
  const quantas = $derived(pendentes.length + tarefas.length);

  // ---- os atalhos (o primeiro é o principal) ----
  interface Atalho { readonly rotulo: string; readonly icone: string; readonly rota: Rota }
  const at = (rotulo: string, icone: string, rota: Rota): Atalho => ({ rotulo, icone, rota });
  const saidas = at("Saídas", "maleta", { tela: "saidas" }), fechamento = at("Fechamento do mês", "calendario", { tela: "fechamento" });
  const ATALHOS: readonly Atalho[] =
    nivel === "conselho" ? [fechamento, at("Relatório do mês", "doc", { tela: "relatorio-mes" }), at("Saldos de abertura", "balanca", { tela: "saldos-abertura" }),
      at("Deptos. e secretarias", "pessoas", { tela: "departamentos" })]
    : nivel === "geral" ? [at(soVe ? "Repasses" : "Receber repasse", "dinheiro", { tela: "repasses" }), at(soVe ? "Lançamentos" : "Lançar por uma congregação", "planilha", { tela: "lancamentos" }),
      at(soVe ? "Blocos de recibo" : "Entregar bloco de recibo", "livro", { tela: "blocos", aba: soVe ? "blocos" : "livro" }), at("Caixa único", "bandeja", { tela: "caixa" }), saidas,
      at("Saldos de abertura", "balanca", { tela: "saldos-abertura" })]
    : [...(nivel === "area"
      ? [at("Lançamentos da área", "planilha", { tela: "lancamentos" }), at("Repasses da área", "dinheiro", { tela: "repasses" }), at("Blocos de recibo", "livro", { tela: "blocos", aba: "blocos" }),
        at("Saldo das congregações", "banco", { tela: "saldo-congregacoes" })]
      : [at(soVe ? "Lançamentos" : "Lançar dízimo e oferta", "planilha", { tela: "lancamentos" }), at("Repasses", "dinheiro", { tela: "repasses" }), at("Blocos de recibo", "livro", { tela: "blocos", aba: "blocos" }),
        at("Caixa da congregação", "banco", { tela: "saldo-geral" })]),
      ...(acessoDespesas() === "tambem" ? [saidas] : []), ...(temConselhoFiscal() ? [fechamento] : [])];
</script>

{#snippet principal()}
  {#each ATALHOS.slice(0, 1) as a (a.rotulo)}
    <button type="button" class="principal" onclick={() => ir(a.rota)}><Icone nome={a.icone} tam={21} traco={2} /><span>{a.rotulo}</span></button>
  {/each}
{/snippet}
{#snippet outros()}
  <div class="atalhos">
    {#each ATALHOS.slice(1) as a (a.rotulo)}
      <button type="button" class="atalho" onclick={() => ir(a.rota)}><span class="ic mod" aria-hidden="true"><Icone nome={a.icone} tam={17} traco={2} /></span><span>{a.rotulo}</span></button>
    {/each}
  </div>
{/snippet}

{#snippet falta()}
  <Cartao titulo={porCongregacao ? "O que está pendente em cada congregação" : soVe ? "O que está pendente" : "O que falta fazer"}>
    {#snippet direita()}{#if quantas}<span class="qtd sv-num">{quantas}</span>{/if}{/snippet}
    {#if lendo}
      <Estado tipo="carregando" linhas={4} />
    {:else}
      {#if falhas.length}
        <Estado tipo="erro" texto={`Não deu para ler ${enumerar(falhas.map((f) => f.nome))} agora.`} ontentar={() => { for (const f of falhas) void f.ler(); }} />
      {/if}
      {#if !quantas && !falhas.length}
        <p class="vazio"><span class="ic verde" aria-hidden="true"><Icone nome="check" tam={17} traco={2.2} /></span>
          {porCongregacao ? `Tudo em dia: ${linhas.length} ${plural(linhas.length, "congregação", "congregações")}, nada pendente.` : soVe ? "Tudo em dia: nada pendente agora." : "Tudo em dia: nada esperando por você agora."}</p>
      {/if}
      {#if tarefas.length}
        <ul class="avisos">
          {#each tarefasVisiveis as t (t.chave)}
            <li><button type="button" class="aviso" onclick={() => ir(t.rota)}>
              <span class="ic {t.tom}" aria-hidden="true"><Icone nome={t.icone} tam={17} traco={2} /></span>
              <span class="txt"><strong>{t.titulo}</strong><small>{t.sub}</small></span>
              <span class="acao" aria-hidden="true">{celular ? "›" : "Abrir ›"}</span>
            </button></li>
          {/each}
        </ul>
      {/if}
      {#if porCongregacao}
        {#if linhasVisiveis.length && !celular}
          <table class="tab">
            <thead><tr><th class="c-cong">Congregação</th><th>O que falta</th><th class="c-rep">{mesDoRepasse}</th></tr></thead>
            <tbody>
              {#each linhasVisiveis as l (l.id)}
                <tr>
                  <td><button type="button" class="link" onclick={() => ir(l.rota)}>{l.nome}</button></td>
                  <td class:suave={l.emDia}>{l.pendente}</td>
                  <td class="c-rep">{#if l.repasse}<Chip tom={TOM[l.repasse.tom]}>{l.repasse.texto}</Chip>{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else if linhasVisiveis.length}
          <ul class="avisos">
            {#each linhasVisiveis as l (l.id)}
              <li><button type="button" class="aviso" onclick={() => ir(l.rota)}>
                <span class="txt"><strong>{l.nome}</strong><small>{l.pendente}</small>{#if l.repasse}<small>{mesDoRepasse.toLowerCase()}: {l.repasse.texto}</small>{/if}</span><span class="acao" aria-hidden="true">›</span>
              </button></li>
            {/each}
          </ul>
        {/if}
      {/if}
      {#if !todos && (porCongregacao ? linhas.length > linhasVisiveis.length : tarefas.length > LIMITE)}
        <button type="button" class="mais" onclick={() => { todos = true; }}>{porCongregacao ? `Ver as ${linhas.length} congregações` : `Ver todos (${tarefas.length})`} ›</button>
      {/if}
    {/if}
  </Cartao>
{/snippet}

<div class="painel" class:celular>
  {#if !celular}<Cabecalho titulo="Finanças" sub={[textoEscopoModulo(escopo.tela), diaComSemana(hoje)].filter(Boolean).join(" · ")} />{/if}
  <div class="nums">
    {#each numeros as n, i (i)}
      {@const rota = n.rota}
      <svelte:element this={rota ? "button" : "div"} type={rota ? "button" : undefined} role={rota ? undefined : "group"} class="num" class:abre={rota} onclick={rota ? () => ir(rota) : undefined}>
        {#if n.valor === null}<strong class="espera" aria-label="Carregando"></strong>{:else}<strong class="sv-num {n.tom}">{n.valor}</strong>{/if}<span>{n.rotulo}</span>
      </svelte:element>
    {/each}
  </div>
  {#if celular}
    {@render principal()}
    {@render falta()}
    {@render outros()}
  {:else}
    <div class="dois">
      {@render falta()}
      <Cartao titulo="Atalhos">{@render principal()}{@render outros()}</Cartao>
    </div>
  {/if}
</div>

<style>
  .painel { display: flex; flex-direction: column; gap: 14px; }
  .celular.painel { gap: 10px; }
  button { font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .nums { display: grid; gap: 10px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; text-align: left; }
  .num.abre:hover { border-color: var(--sv-mod); }
  .num strong { font-size: 24px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; min-height: 30px; }
  .num strong.verm { color: #B91C1C; }
  .num strong.ouro { color: #8A5A00; }
  .num span { font-size: 12.5px; color: var(--sv-suave); }
  .espera { width: 62%; border-radius: 7px; background: var(--sv-linha); }
  .celular .nums { gap: 8px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .celular .num { border-radius: 12px; padding: 8px 10px; line-height: 1.2; }
  .celular .num strong { font-size: 19px; min-height: 23px; }
  .celular .num span { font-size: 11.5px; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1.7fr) minmax(240px, 0.8fr); }
  .principal { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 54px; padding: 0 16px; border: 0; border-radius: 12px; background: var(--fin-forte); color: var(--fin-forte-texto);
    font-size: 15.5px; font-weight: 700; text-align: left; }
  .principal:hover { filter: brightness(1.08); }
  .atalhos { display: flex; flex-direction: column; gap: 8px; }
  .celular .atalhos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .atalho { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 12px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-sup); color: var(--sv-titulo);
    font-size: 13.5px; font-weight: 600; line-height: 1.25; text-align: left; }
  .atalho:hover { border-color: var(--sv-mod); }
  .celular .atalho { padding: 6px 10px; }
  .qtd { font-size: 12px; font-weight: 700; color: #8A5A00; background: #FFF4D1; border-radius: 12px; height: 24px; min-width: 24px; padding: 0 8px; display: inline-flex; align-items: center; justify-content: center; }
  .avisos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .avisos li + li { border-top: 1px solid var(--sv-linha); }
  .aviso { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 4px 0; background: transparent; border: 0; text-align: left; }
  .aviso:hover .acao { text-decoration: underline; }
  .ic { width: 32px; height: 32px; border-radius: 9px; flex: none; display: flex; align-items: center; justify-content: center; }
  .ic.verm { background: #FDE4E4; color: #B91C1C; }
  .ic.ouro { background: #FFF4D1; color: #8A5A00; }
  .ic.verde { background: #DCFCE7; color: #15803D; }
  .ic.mod { background: var(--sv-mod-fundo); color: var(--sv-mod); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; overflow-wrap: anywhere; }
  .txt strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  .acao { font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .celular .acao { font-size: 16px; }
  .mais { font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; padding: 4px 0; min-height: 32px; align-self: flex-start; text-align: left; }
  .celular .mais { min-height: 44px; }
  .vazio { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--sv-texto); margin: 0; min-height: 44px; }
  /* a tabela vai de ponta a ponta do cartão */
  .tab { width: calc(100% + 32px); margin: 0 -16px; border-collapse: collapse; font-size: 13.5px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); padding: 0 16px; height: 38px; background: var(--sv-fundo); }
  .tab td { padding: 6px 16px; height: 44px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; }
  .tab td.suave { color: var(--sv-suave); }
  .tab .c-cong { width: 30%; }
  .tab .c-rep { width: 196px; }
  .link { font-weight: 600; color: var(--sv-titulo); background: transparent; border: 0; padding: 6px 0; text-align: left; max-width: 100%; }
  .link:hover { color: var(--sv-link); text-decoration: underline; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } .painel:not(.celular) .atalhos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 900px) { .nums { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
