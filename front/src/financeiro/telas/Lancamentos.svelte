<!-- Lançar dízimos e ofertas (incremento 3; rodada 24, "r24-lancamento", opção 1, sem "marcada em novembro"; a área é o r20LancArea).
     - A congregação lança (o cadeado "A sua congregação"); a Tesouraria Geral lança por uma congregação de cada vez ("Lançando por · Trocar",
       o seletor comum da r20); a área acompanha ("Vendo · As 12 da área") e abre a planilha de uma congregação só para consultar.
     - Duas vistas: a Planilha (muitas folhas; "Salvar (Ctrl + S)" grava tudo de uma vez, tudo ou nada) e a Linha de lançar (poucas entradas;
       "Lançar (Enter)" grava a folha). No celular, a linha de lançar em cartão e, desde a #163 (a regra dele de 11/12/2026: toda função do
       notebook vai ao celular), a tira com o "Dia do lançamento", a folha clicada na lista (abre embaixo dela), a nota e os totais.
     - O "Dia do lançamento" vem com hoje e pode ser outro dia do mês de agora ou do anterior (enquanto o relatório dele não foi mandado), nunca
       depois de hoje: escolher um dia do mês anterior abre a planilha dele. O servidor confere tudo de novo.
     - Com mais de um bloco com recibo em branco (#316), a tesouraria escolhe em qual lança ("Trocar de bloco", na tira e na linha de lançar); vem o
       usado por último.
     - Do Salvar (ou do corrigir, ou do desfazer) até a planilha nova chegar, a tela fica travada, com "Salvando…": ninguém digita numa planilha que
       vai ser trocada, e o cursor só vai para a próxima folha no fim (#326).
     - O que se digitou e não se salvou não se perde sem aviso: trocar de congregação, de mês ou de bloco pede para salvar ou descartar antes.
     - O dízimo digital (incremento 4, r22 e r24): com Pix esperando, a planilha abre para ver e não se salva ("Salvar: ligue antes"); o aviso
       amarelo fica no lugar da faixa do bloco e o "Ligar agora" abre os Dízimos por Pix dos membros (Digitais), dentro de Lançamentos. A folha
       reservada para um Pix vem preenchida e vai junto ao salvar.
     - A busca do alto (#321) abre a folha achada, no mês e na congregação dela; o caminho do topo (e o ← no celular) volta à planilha de agora.
     A regra pura está em api/shared/finLancamentos.js; os textos e o pedido, em ../lancamentos.ts. -->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { avisarFalha, pedir, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import Vazio from "../partes/Vazio.svelte";
  import { dataBr } from "../../comum/formato";
  import { comecoDosLancamentos, vazioDoLancar } from "../vazios";
  import { barra, nivelDaTesouraria, soVeOFinanceiro, type Rota } from "../estado.svelte";
  import { hojeBrasilia } from "../blocos";
  import type { AreaLancamentos, DestinoFolha, HistoricoFolha, HistoricoLancamento, LinhaPlanilha, PlanilhaMes } from "../tipos";
  import {
    diaComSemana, folhaDaRecusa, lerArea, mesVizinho, lerCongregacoes, lerHistoricoLancamento, lerPlanilha, nomeDoMes, paraGravar, paraSalvar, podeCorrigirFolha,
    rascunhoNovo, rascunhoVazio, folhaTxt, salvarLinhas, semFolhaEmBranco, totaisComRascunhos, type Rascunho
  } from "../lancamentos";
  import Tira from "./lancamentos/Tira.svelte";
  import Planilha from "./lancamentos/Planilha.svelte";
  import LinhaDeLancar from "./lancamentos/LinhaDeLancar.svelte";
  import Avisos from "./lancamentos/Avisos.svelte";
  import Totais from "./lancamentos/Totais.svelte";
  import FolhaLancada from "./lancamentos/FolhaLancada.svelte";
  import FolhaMarcada from "./blocos/FolhaMarcada.svelte";
  import Area from "./lancamentos/Area.svelte";
  import AvisoDigital from "./lancamentos/AvisoDigital.svelte";
  import Digitais from "./lancamentos/Digitais.svelte";

  /** rota: a congregação que o Painel abre direto (#323) ou a folha que a busca do alto achou (#321); sem elas, a tela de sempre */
  interface Props { celular: boolean; rota: Extract<Rota, { tela: "lancamentos" }> }
  let { celular, rota }: Props = $props();

  const nivel = nivelDaTesouraria();
  const mesDe = (d: string): string => `${d.slice(0, 7)}-01`;

  let congregacoes = $state.raw<readonly CongregacaoDoSeletor[]>([]);
  let atual = $state<number | null>(untrack(() => rota.congregacao ?? null));
  /** o mês pedido ("AAAA-MM"); null = o de agora */
  let mesPedido = $state<string | null>(untrack(() => rota.mes ?? null));
  /** a folha que a busca do alto achou (#321): aberta ao chegar a planilha dela; null = a tela de sempre */
  let achada = $state<number | null>(untrack(() => rota.folha ?? null));
  /** o bloco em que se lança (o primeiro recibo dele); null = o usado por último (o servidor diz) */
  let blocoPedido: number | null = null;
  let planilha = $state.raw<PlanilhaMes | null>(null);
  let area = $state.raw<AreaLancamentos | null>(null);
  let carregando = $state(true);
  let falhaCarga = $state("");
  let rascunhos = $state.raw<Readonly<Record<number, Rascunho>>>({});
  /** a última folha nova que aparece (a vazia, "a próxima folha") */
  let ate = $state<number | null>(null);
  let dia = $state("");
  /** o dia que a pessoa escolheu: vale até ela mudar, trocar de congregação ou sair da tela (#329); null = o de hoje */
  let diaEscolhido: string | null = null;
  let modo = $state<"planilha" | "linha">("planilha");
  let gravando = $state(false);
  let recusa = $state<{ folha: number | null; mensagem: string } | null>(null);
  let seletorAberto = $state(false);
  let trocaPendente = $state<(() => void) | null>(null);
  let clicada = $state.raw<LinhaPlanilha | null>(null);
  let historicoLanc = $state.raw<HistoricoLancamento | null>(null);
  let historicoFolha = $state.raw<HistoricoFolha | null>(null);
  let motivoDesfazer = $state("");
  let faltaDesfazer = $state("");
  let desfazendo = $state(false);
  let corrigindo = $state(false);
  let linhaDeLancar = $state<{ focar: () => void; campo: () => HTMLInputElement | null } | null>(null);
  /** a planilha ou os Dízimos por Pix dos membros (o "Ligar agora"; a área, pelo botão dela) */
  let vista = $state<"planilha" | "pix">("planilha");
  /** um Pix foi ligado ou excluído: a planilha lê de novo ao voltar */
  let pixMudou = false;
  let pedido = 0;

  /** #326: do pedido de gravar até a planilha nova chegar; o <fieldset> da tela trava tudo o que está nela, e as funções conferem de novo */
  const ocupado = $derived(gravando || desfazendo || corrigindo);
  // solta o cursor antes de travar: no campo já desligado o navegador não avisa a tela das teclas, e o Tab iria para o menu (veja segurar)
  $effect.pre(() => {
    const a = ocupado ? document.activeElement : null;
    if (a instanceof HTMLElement && a.closest(".lancamentos")) a.blur();
  });

  /** quem só vê o Financeiro (#142, o Secretário Geral) abre a planilha para consultar, como a área: nada se digita nem se desfaz */
  const soVe = soVeOFinanceiro();
  const lancavel = $derived(planilha?.lancavel === true && !soVe);
  /** a Geral que só vê acompanha, como a área: "Vendo" no seletor e o título de quem consulta */
  /** #265: quem é da área e também é o tesoureiro da congregação aberta lança por ela (o servidor diz, em podeLancar); as outras, acompanha */
  const soAcompanha = $derived((nivel === "area" && planilha?.podeLancar !== true) || soVe);
  /** as folhas reservadas para um Pix (vêm preenchidas) e os Pix esperando a tesouraria (a trava do salvar) */
  const ligadas = $derived(new Map((planilha?.ligadas ?? []).map((x) => [x.folha, x] as const)));
  const paraLigar = $derived(planilha?.paraLigar ?? 0);
  const travado = $derived(lancavel && paraLigar > 0);
  const hoje = $derived(planilha?.hoje ?? hojeBrasilia());
  const mesAgora = $derived(mesDe(hoje));
  /** o primeiro dia que ainda se lança: o que o servidor diz (o mês mais antigo sem o relatório, quando há: todo mês tem de vir); senão o 1º do
   *  mês anterior, ou do mês de agora depois de mandado o relatório do anterior */
  const minimo = $derived(planilha?.lancaDesde ?? (planilha?.mandouAnterior ? mesAgora : mesVizinho(mesAgora, -1)));
  const mesSeguinte = $derived(planilha ? mesVizinho(planilha.mes, 1) : mesVizinho(mesAgora, 1));
  const congregacao = $derived(planilha?.congregacao ?? null);
  const marcadas = $derived(planilha?.marcadasNoAnterior ?? []);
  const limite = $derived.by(() => {
    const p = planilha?.proxima, t = planilha?.tira;
    if (!p) return 0;
    return t && t.numero === p.bloco ? t.ultimaFolha : p.folha + 49;
  });
  /** as folhas novas da planilha: da próxima até a vazia depois da última digitada */
  const novas = $derived.by((): number[] => {
    const p = planilha?.proxima;
    if (!p || !lancavel) return [];
    const digitadas = Object.values(rascunhos).filter((r) => r.como === "nova" && r.folha >= p.folha && !rascunhoVazio(r)).map((r) => r.folha);
    const fim = Math.min(limite, Math.max(ate ?? p.folha, (digitadas.length ? Math.max(...digitadas) : p.folha - 1) + 1));
    const lista: number[] = [];
    for (let f = p.folha; f <= fim; f++) lista.push(f);
    return lista;
  });
  /** as folhas que se digitam, na ordem da tela */
  const ordem = $derived.by((): { folha: number; como: Rascunho["como"] }[] => [
    ...(lancavel ? (planilha?.linhas ?? []).filter((l) => l.situacao === "preencher" || l.situacao === "pendente").map((l) => ({ folha: l.folha, como: (l.situacao === "preencher" ? "preencher" : "nova") as Rascunho["como"] })) : []),
    ...novas.map((f) => ({ folha: f, como: "nova" as const }))
  ]);
  /** a folha de um bloco que se pode escolher e não é o de agora: a sem destino dele espera a troca (#316) */
  const deOutroBloco = (f: number): boolean => (planilha?.blocos ?? []).some((b) => b.primeiraFolha !== planilha?.tira?.primeiraFolha && f >= b.primeiraFolha && f <= b.ultimaFolha);
  /** a folha de agora na linha de lançar e no celular: a primeira que se digita */
  const folhaDaLinha = $derived(ordem.find((o) => o.como === "preencher" || !deOutroBloco(o.folha)) ?? ordem[0] ?? null);
  const rascunhoDaLinha = $derived(folhaDaLinha ? (rascunhos[folhaDaLinha.folha] ?? rascunhoNovo(folhaDaLinha.folha, folhaDaLinha.como, ligadas.get(folhaDaLinha.folha) ?? null)) : null);
  /** o que vai ao servidor ao salvar: as digitadas e as do Pix que aparecem na planilha */
  const aGravar = $derived(paraGravar(rascunhos, ordem, ligadas));
  const digitadas = $derived(Object.values(rascunhos).filter((r) => !rascunhoVazio(r)).length);
  /** #187: por que não se lança, antes da digitação. Na produção antes da virada, o servidor manda o dia em que se começa (a planilha não é
   *  lançável); sem folha em branco a digitar (#202: nem a próxima, nem a que ficou para trás), a congregação está sem bloco (nenhum entregue, ou o
   *  que tinha acabou): o recado de cada nível, com o caminho (quem só vê o Financeiro, #142, recebe o de quem acompanha) */
  const comecaEm = $derived(planilha?.lancaAPartirDe ?? null);
  const virada = $derived(comecaEm ? comecoDosLancamentos(comecaEm) : null);
  const semBloco = $derived(planilha?.congregacao && semFolhaEmBranco(planilha) ? vazioDoLancar(nivel === "area" && !soAcompanha ? "local" : nivel, planilha.congregacao.nome, soVe) : null);
  /** sem bloco e sem nenhuma linha no mês: o recado fica no lugar da planilha */
  const soORecado = $derived(!!semBloco && !planilha?.linhas?.length);

  const titulo = $derived(soAcompanha ? (congregacao ? `Lançamentos de ${congregacao.nome}` : nivel === "area" ? "Lançamentos da área" : "Lançamentos") : "Lançar dízimos e ofertas");
  const subtitulo = $derived.by(() => {
    if (nivel === "area" && !congregacao) {
      const n = congregacoes.length;
      return `${congregacoes[0]?.area ? `${congregacoes[0].area} · ` : ""}${n} ${n === 1 ? "congregação" : "congregações"} · ${nomeDoMes(area?.mes ?? mesAgora)} de ${(area?.mes ?? mesAgora).slice(0, 4)}`;
    }
    if (!congregacao) return `${diaComSemana(hoje)} · escolha a congregação`;
    if (!lancavel) {
      const quem = nivel === "area" && soAcompanha ? "a área acompanha" : comecaEm && !soVe ? `lança a partir de ${dataBr(comecaEm)}` : "só consulta";
      return `${nomeDoMes(planilha?.mes ?? mesAgora)} de ${(planilha?.mes ?? mesAgora).slice(0, 4)} · ${congregacao.nome} · ${quem}`;
    }
    return `${diaComSemana(dia || hoje)} · ${congregacao.nome} · ${nivel === "geral" ? "fica registrado que a Geral lançou" : "a hora entra sozinha ao salvar"}`;
  });

  // a barra do alto: "Lançar" no celular (a área: "Lançamentos"; os Dízimos por Pix com o menu, como no r22: a volta à planilha é o "Ver a
  // planilha" embaixo); a área dentro de uma congregação volta para a lista
  $effect(() => {
    barra.tituloCelular = vista === "pix" ? "Dízimos por Pix" : nivel === "area" && soAcompanha ? "Lançamentos" : "Lançar";
    barra.passo = vista === "planilha" && achada && nivel !== "area" ? { rotulo: `Recibo nº ${folhaTxt(achada)}`, voltar: voltarParaAgora }
      : !(vista === "pix" && celular) && nivel === "area" && congregacao ? { rotulo: congregacao.nome, voltar: () => pedirTroca(() => { atual = null; achada = null; mesPedido = null; blocoPedido = null; diaEscolhido = null; void carregar(); }) } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falhaCarga = "";
    clicada = null;
    recusa = null;
    if (nivel === "area" && atual === null) {
      planilha = null;
      const r = await lerArea();
      if (n !== pedido) return;
      carregando = false;
      if (!r.ok) { falhaCarga = r.mensagem; avisarFalha(r); return; }
      area = r.dados;
      return;
    }
    if (nivel === "geral" && atual === null) { planilha = null; carregando = false; return; }
    const r = await lerPlanilha(atual, mesPedido, blocoPedido);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falhaCarga = r.mensagem; avisarFalha(r); return; }
    planilha = r.dados;
    if (r.dados.congregacao) atual = r.dados.congregacao.id;
    ate = r.dados.proxima?.folha ?? null;
    blocoPedido = r.dados.proxima ? (r.dados.tira?.primeiraFolha ?? null) : null;
    if (diaEscolhido && mesDe(diaEscolhido) !== r.dados.mes) diaEscolhido = null;
    dia = diaEscolhido ?? r.dados.diaPadrao ?? r.dados.hoje ?? hojeBrasilia();
  }

  onMount(() => {
    void (async () => {
      const r = await lerCongregacoes();
      if (r.ok) congregacoes = r.dados.congregacoes;
    })();
    void carregar().then(abrirAchada);
  });

  /** a folha da busca: a lançada abre o quadro dela; a que veio marcada recebe o cursor; as outras só aparecem */
  async function abrirAchada(): Promise<void> {
    const l = achada ? planilha?.linhas?.find((x) => x.folha === achada) : null;
    if (!l) return;
    if (l.situacao === "lancada" || l.situacao === "excecao") await clicar(l);
    await tick();
    const na = document.querySelector<HTMLElement>(`.lancamentos [data-folha="${l.folha}"]`) ?? document.querySelector<HTMLElement>(`.lancamentos [data-quem="${l.folha}"]`);
    na?.scrollIntoView({ block: "center" });
    na?.focus({ preventScroll: true });
  }
  /** da folha achada para a planilha de sempre, no mês de agora */
  function voltarParaAgora(): void {
    pedirTroca(() => { achada = null; mesPedido = null; blocoPedido = null; diaEscolhido = null; void carregar(); });
  }
  // a busca do alto com esta tela já aberta (#321), ou o menu, que volta da folha achada para a planilha de agora
  let rotaAberta = untrack(() => rota);
  $effect(() => {
    const r = rota;
    untrack(() => {
      if (r === rotaAberta) return;
      rotaAberta = r;
      if (!r.folha) { if (achada) voltarParaAgora(); return; }
      pedirTroca(() => {
        atual = r.congregacao ?? null; mesPedido = r.mes ?? null; achada = r.folha ?? null; blocoPedido = null; diaEscolhido = null;
        vista = "planilha"; modo = "planilha"; seletorAberto = false;
        void carregar().then(abrirAchada);
      });
    });
  });

  /** trocar de congregação, de mês ou de bloco com folhas digitadas e não salvas: pergunta antes */
  function pedirTroca(acao: () => void): void {
    if (ocupado) return;
    if (digitadas) { trocaPendente = acao; return; }
    acao();
  }
  function descartarETrocar(): void {
    const acao = trocaPendente;
    trocaPendente = null;
    rascunhos = {};
    acao?.();
  }

  function escolherCongregacao(id: number | null): void {
    if (id === atual) return;
    pedirTroca(() => { atual = id; achada = null; mesPedido = null; blocoPedido = null; diaEscolhido = null; void carregar(); });
  }
  function trocarBloco(primeiraFolha: number): void { pedirTroca(() => { blocoPedido = primeiraFolha; void carregar(); }); }
  function trocarDia(d: string): void {
    if (ocupado || !planilha || d < minimo || d > hoje) return;
    if (mesDe(d) === planilha.mes) { dia = diaEscolhido = d; return; }
    pedirTroca(() => { diaEscolhido = d; achada = null; mesPedido = d.slice(0, 7); void carregar(); });
  }

  function mudar(folha: number, como: Rascunho["como"], patch: Partial<Rascunho>): void {
    if (ocupado) return;
    const base = rascunhos[folha] ?? rascunhoNovo(folha, como, ligadas.get(folha) ?? null);
    rascunhos = { ...rascunhos, [folha]: { ...base, ...patch } };
    if (recusa?.folha === folha) recusa = null;
  }

  /** Enter numa linha: a próxima folha que se digita (a vazia do fim abre a seguinte) */
  async function proximaLinha(folha: number): Promise<void> {
    const i = ordem.findIndex((o) => o.folha === folha);
    if (ocupado || i < 0) return;
    let seguinte = ordem[i + 1]?.folha;
    if (seguinte === undefined) {
      if (folha + 1 > limite) return;
      ate = folha + 1;
      seguinte = folha + 1;
    }
    await tick();
    document.querySelector<HTMLElement>(`.lancamentos [data-quem="${seguinte}"]`)?.focus();
  }

  /** o cursor só se mexe por conta da tela quando está nela ou em lugar nenhum: quem foi para a busca do alto enquanto salvava continua lá */
  function porCursor(campo: () => HTMLElement | null | undefined): void {
    const a = document.activeElement;
    if (!a || a === document.body || a.closest(".lancamentos")) campo()?.focus();
  }

  /** a folha que o servidor recusou; sem ela, o campo em que a pessoa estava */
  async function focarRecusa(estava: HTMLElement | null): Promise<void> {
    await tick();
    const f = recusa?.folha;
    if (!f) { porCursor(() => estava); return; }
    const linha = document.querySelector<HTMLElement>(`.lancamentos [data-folha="${f}"]`);
    linha?.scrollIntoView({ block: "center" });
    porCursor(() => linha?.querySelector<HTMLElement>("input, select, button") ?? document.querySelector<HTMLElement>(`.lancamentos [data-quem="${f}"]`));
  }

  /** grava as folhas digitadas (a planilha: todas de uma vez; a linha de lançar: só a de agora) */
  async function gravar(lista: readonly Rascunho[]): Promise<boolean> {
    if (ocupado || !congregacao || !lancavel || travado) return false;
    const estava = document.activeElement as HTMLElement | null;
    gravando = true;
    recusa = null;
    const r = await salvarLinhas(congregacao.id, dia, lista.map(paraSalvar));
    if (!r.ok) {
      gravando = false;
      if (r.status === 422 || r.status === 409) recusa = { folha: folhaDaRecusa(r.corpo), mensagem: r.mensagem };
      else avisarFalha(r);
      void focarRecusa(estava);
      return false;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    // #326: o que se digitou só sai quando a planilha nova chega, e só aí a tela destrava
    await carregar();
    const salvas = new Set(r.dados.folhas);
    rascunhos = Object.fromEntries(Object.entries(rascunhos).filter(([f]) => !salvas.has(Number(f))));
    gravando = false;
    return true;
  }
  async function salvarTudo(): Promise<void> {
    if (ocupado) return;
    const lista = aGravar;
    if (!lista.length) { recusa = { folha: null, mensagem: "Nada para salvar: digite as folhas primeiro." }; return; }
    if (await gravar(lista)) {
      await tick();
      const p = planilha?.proxima?.folha;
      if (p) porCursor(() => document.querySelector<HTMLElement>(`.lancamentos [data-quem="${p}"]`));
    }
  }
  async function lancarUma(): Promise<void> {
    if (!rascunhoDaLinha) return;
    if (await gravar([rascunhoDaLinha])) { await tick(); porCursor(() => linhaDeLancar?.campo()); }
  }

  /** enquanto trava, as teclas não fazem nada: sem isto, o Tab de quem digita depressa ia para o menu e o Enter saía da tela */
  function segurar(e: KeyboardEvent): boolean {
    const digita = e.key === "Tab" || e.key === "Enter" || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey);
    const alvo = e.target as Element | null;
    return ocupado && digita && (!alvo || alvo === document.body || !!alvo.closest?.(".lancamentos"));
  }

  function teclas(e: KeyboardEvent): void {
    if (segurar(e)) { e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (lancavel && !celular && !travado && vista === "planilha") void (modo === "planilha" ? salvarTudo() : lancarUma());
    }
  }

  // a folha clicada: o histórico e o Corrigir (a lançada) ou o desfazer (a marcada), no quadro embaixo da planilha
  async function clicar(l: LinhaPlanilha): Promise<void> {
    if (ocupado) return;
    if (clicada?.folha === l.folha) { clicada = null; return; }
    clicada = l; historicoLanc = null; historicoFolha = null; motivoDesfazer = ""; faltaDesfazer = "";
    if (l.situacao === "lancada") {
      const r = await lerHistoricoLancamento(l.folha);
      if (clicada?.folha === l.folha && r.ok) historicoLanc = r.dados;
    } else {
      const r = await pedir<HistoricoFolha>("/financeiro/blocos/historico" + qs({ folha: l.folha }));
      if (clicada?.folha === l.folha && r.ok) historicoFolha = r.dados;
    }
  }
  async function desfazer(): Promise<void> {
    const l = clicada;
    if (!l || ocupado) return;
    if (!motivoDesfazer.trim()) { faltaDesfazer = "Escreva o motivo para desfazer."; return; }
    desfazendo = true;
    const r = await pedir<{ mensagem: string }>("/financeiro/blocos/desfazer-folha", { metodo: "POST", corpo: { folha: l.folha, motivo: motivoDesfazer.trim() } });
    if (!r.ok) { desfazendo = false; if (r.status === 422) faltaDesfazer = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    await carregar();
    desfazendo = false;
  }
  function verPix(): void { vista = "pix"; seletorAberto = false; }
  function verPlanilha(): void {
    vista = "planilha";
    if (pixMudou) { pixMudou = false; void carregar(); }
  }

  async function corrigido(): Promise<void> {
    const f = clicada?.folha;
    await carregar();
    corrigindo = false;
    const l = planilha?.linhas?.find((x) => x.folha === f);
    if (l) await clicar(l);
  }
</script>

<svelte:window onkeydown={teclas} />

{#snippet seletor()}
  <SeletorCongregacao {nivel} rotulo={soAcompanha ? "Vendo" : "Lançando por"} {congregacoes} {atual} {celular} bind:aberto={seletorAberto}
    semEscolha={nivel === "area" ? `As ${congregacoes.length} da ${celular && congregacoes[0]?.area ? congregacoes[0].area : "área"}` : "Escolha a congregação"} onescolher={escolherCongregacao} />
{/snippet}

{#snippet trocaComRascunho()}
  {#if trocaPendente}
    <div class="aviso-troca" role="alert">
      <Icone nome="alerta" tam={17} traco={2} />
      <p><strong>{digitadas === 1 ? "Há 1 folha digitada e não salva." : `Há ${digitadas} folhas digitadas e não salvas.`}</strong> Salve antes de trocar, ou descarte o que foi digitado.</p>
      <button type="button" class="texto" onclick={() => (trocaPendente = null)}>Continuar aqui</button>
      <button type="button" class="linha-botao" onclick={descartarETrocar}>Descartar e trocar</button>
    </div>
  {/if}
{/snippet}

{#snippet entradaPixArea()}
  <!-- a área chega aos Dízimos por Pix das congregações dela (o r20 da área); o desenho não mostra o botão: para conferir -->
  <button type="button" class="linha-botao pix-area" onclick={verPix}><Icone nome="recibo" tam={16} traco={2} />Dízimos por Pix</button>
{/snippet}

{#snippet modos()}
  <div class="seg" role="group" aria-label="Como lançar">
    <button type="button" class:ativo={modo === "planilha"} aria-pressed={modo === "planilha"} onclick={() => (modo = "planilha")}>Planilha</button>
    <button type="button" class:ativo={modo === "linha"} aria-pressed={modo === "linha"} onclick={() => { modo = "linha"; void tick().then(() => linhaDeLancar?.focar()); }}>Linha de lançar</button>
  </div>
{/snippet}

{#snippet avisoVirada()}
  {#if virada}
    <div class="aviso-inicio" role="status"><Icone nome="calendario" tam={17} traco={2} /><p><strong>{virada.titulo}</strong> {virada.texto}</p></div>
  {/if}
{/snippet}

{#snippet recusaSnip()}
  {#if recusa}
    <div class="recusa" role="alert"><Icone nome="alerta" tam={17} traco={2} /><p>{recusa.mensagem}</p></div>
  {/if}
{/snippet}

{#snippet folhaClicada()}
  {#if clicada && clicada.situacao === "lancada"}
    {#key clicada.folha}
      <FolhaLancada {celular} linha={clicada} historico={historicoLanc} pode={!soVe && podeCorrigirFolha(clicada, lancavel)} ongravar={(sim) => (corrigindo = sim)} oncorrigido={() => void corrigido()} />
    {/key}
  {:else if clicada && clicada.situacao === "excecao"}
    <FolhaMarcada {celular} blocoNumero={clicada.bloco} folha={clicada.folha} posicao={clicada.folha - clicada.bloco * 50}
      destino={(clicada.destino ?? "").toLowerCase() as DestinoFolha} historico={historicoFolha} pode={nivel === "geral" && !soVe}
      trava="Marcou errado? Só a Tesouraria Geral desfaz, com o motivo. Fale com ela." nota={nivel === "geral" && !soVe ? "desfazer pede o motivo" : "só a Tesouraria Geral desfaz"}
      gravando={desfazendo} falta={faltaDesfazer} bind:motivo={motivoDesfazer} ondesfazer={() => void desfazer()} oneditar={() => (faltaDesfazer = "")} />
  {/if}
{/snippet}

<fieldset class="lancamentos" class:cel={celular} disabled={ocupado} aria-busy={ocupado}>
  {#if vista === "pix"}
    <Digitais {celular} {nivel} congregacaoId={atual} areaNome={congregacoes[0]?.area ?? null} {seletor} onplanilha={verPlanilha} onmudou={() => (pixMudou = true)} />
  {:else if celular}
    {#if nivel !== "local"}{@render seletor()}{/if}
    {#if !seletorAberto}
      {@render trocaComRascunho()}
      {#if carregando && !planilha && !area}<Estado tipo="carregando" linhas={4} />
      {:else if falhaCarga}<Estado tipo="erro" texto={falhaCarga} ontentar={() => void carregar()} />
      {:else if nivel === "area" && !congregacao && area}{@render entradaPixArea()}<Area {celular} {area} onver={escolherCongregacao} />
      {:else if !congregacao}<Vazio titulo="Escolha a congregação" texto={soVe ? "Escolha em “Vendo” a congregação que quer consultar." : "A Tesouraria Geral lança por uma congregação de cada vez. Fica registrado que a Geral lançou."} {celular} />
      {:else if planilha}
        {@render avisoVirada()}
        {#if travado}<AvisoDigital n={paraLigar} celular congregacao={congregacao.nome} geral={nivel === "geral"} onligar={verPix} />{/if}
        {#if !travado}<Tira tira={planilha.tira ?? null} dia={dia || hoje} {hoje} {minimo} desligado={!lancavel} ondia={trocarDia} blocos={planilha.blocos} ontrocarbloco={trocarBloco} celular />{/if}
        {#if soORecado && semBloco}<Vazio titulo={semBloco.titulo} texto={semBloco.texto} celular />
        {:else}
          <Avisos tipo="comeco" mes={planilha.mes} {marcadas} celular />
          {@render recusaSnip()}
          <LinhaDeLancar bind:this={linhaDeLancar} {celular} {planilha} r={rascunhoDaLinha} {lancavel} {travado} gravando={ocupado} erro="" {mesSeguinte}
            onmudar={(patch) => folhaDaLinha && mudar(folhaDaLinha.folha, folhaDaLinha.como, patch)} onlancar={() => void lancarUma()}
            clicada={clicada?.folha ?? null} onclicar={(l) => void clicar(l)} folha={folhaClicada} />
          {#if semBloco}<Vazio titulo={semBloco.titulo} texto={semBloco.texto} celular />{/if}
          <Avisos tipo="nota" mes={planilha.mes} {marcadas} celular />
          {#if planilha.totais}<Totais totais={totaisComRascunhos(planilha.totais, aGravar)} mes={planilha.mes} {marcadas} celular />{/if}
        {/if}
      {/if}
    {/if}
  {:else}
    <header class="cab-pag">
      <div class="textos"><h1>{titulo}</h1><p>{subtitulo}</p></div>
      <div class="acoes">
        {#if nivel === "area" && !congregacao && area}{@render entradaPixArea()}{/if}
        {@render seletor()}
        {#if congregacao && lancavel && !soORecado}
          {@render modos()}
          {#if modo === "planilha"}
            {#if travado}<button type="button" class="desligado" disabled><Icone nome="cadeado" tam={14} traco={2.2} />Salvar: ligue antes</button>
            {:else}<button type="button" class="ouro" disabled={ocupado} aria-busy={ocupado} onclick={() => void salvarTudo()}>{ocupado ? "Salvando…" : "Salvar (Ctrl + S)"}</button>{/if}
          {/if}
        {/if}
      </div>
    </header>
    {@render trocaComRascunho()}

    {#if carregando && !planilha && !area}<Estado tipo="carregando" linhas={6} />
    {:else if falhaCarga}<Estado tipo="erro" texto={falhaCarga} ontentar={() => void carregar()} />
    {:else if nivel === "area" && !congregacao && area}<Area {celular} {area} onver={escolherCongregacao} />
    {:else if !congregacao}<Vazio titulo="Escolha a congregação" texto={soVe ? "Escolha em “Vendo” a congregação que quer consultar." : "A Tesouraria Geral lança por uma congregação de cada vez: escolha em “Lançando por”. Fica registrado que a Geral lançou."} />
    {:else if planilha}
      {@render avisoVirada()}
      {#if soORecado && semBloco}
        {#if travado}<AvisoDigital n={paraLigar} celular={false} congregacao={congregacao.nome} geral={nivel === "geral"} onligar={verPix} />
        {:else}<Tira tira={null} dia={dia || hoje} {hoje} {minimo} desligado={!lancavel} ondia={trocarDia} />{/if}
        <Vazio titulo={semBloco.titulo} texto={semBloco.texto} />
      {:else if modo === "linha" && lancavel}
        {#if travado}<AvisoDigital n={paraLigar} celular={false} congregacao={congregacao.nome} geral={nivel === "geral"} onligar={verPix} />{/if}
        <Avisos tipo="comeco" mes={planilha.mes} {marcadas} />
        <LinhaDeLancar bind:this={linhaDeLancar} {celular} {planilha} r={rascunhoDaLinha} {lancavel} {travado} gravando={ocupado} erro={recusa?.mensagem ?? ""} {mesSeguinte}
          onmudar={(patch) => folhaDaLinha && mudar(folhaDaLinha.folha, folhaDaLinha.como, patch)} onlancar={() => void lancarUma()} ontrocarbloco={trocarBloco} />
        {#if semBloco}<Vazio titulo={semBloco.titulo} texto={semBloco.texto} />{/if}
        <Avisos tipo="nota" mes={planilha.mes} {marcadas} />
      {:else}
        {#if travado}<AvisoDigital n={paraLigar} celular={false} congregacao={congregacao.nome} geral={nivel === "geral"} onligar={verPix} />
        {:else}<Tira tira={planilha.tira ?? null} dia={dia || hoje} {hoje} {minimo} desligado={!lancavel} ondia={trocarDia} blocos={planilha.blocos} ontrocarbloco={trocarBloco} />{/if}
        {@render recusaSnip()}
        <Planilha {planilha} {rascunhos} {novas} {lancavel} erroFolha={recusa?.folha ?? null} clicada={clicada?.folha ?? null} {mesSeguinte} {ligadas}
          onmudar={mudar} onenter={(f) => void proximaLinha(f)} onclicar={(l) => void clicar(l)} />
        {@render folhaClicada()}
        {#if semBloco}<Vazio titulo={semBloco.titulo} texto={semBloco.texto} />{/if}
        <Avisos tipo="nota" mes={planilha.mes} {marcadas} />
        {#if planilha.totais}<Totais totais={totaisComRascunhos(planilha.totais, aGravar)} mes={planilha.mes} {marcadas} />{/if}
      {/if}
    {/if}
  {/if}
</fieldset>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .lancamentos { display: flex; flex-direction: column; gap: 12px; margin: 0; padding: 0; border: 0; min-width: 0; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  /* "Planilha | Linha de lançar" (o segModo do desenho) */
  .seg { display: flex; padding: 3px; gap: 3px; border-radius: 10px; background: #E8ECF2; border: 1px solid var(--sv-borda); }
  :global(html[data-tema="escuro"]) .seg { background: #0A1F3D; }
  .seg button { height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; font-size: 13.5px; font-weight: 700; color: var(--sv-texto); white-space: nowrap; }
  .seg button.ativo { background: #0A2342; color: #FFFFFF; }
  :global(html[data-tema="escuro"]) .seg button.ativo { background: #FFB800; color: #0A2342; }
  /* o botão dourado do desenho (m8Ouro): 40 px, 16 px de cada lado, a letra 14 */
  .ouro { height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; white-space: nowrap; }
  .ouro:disabled { opacity: .6; cursor: default; }
  /* "Salvar: ligue antes" (o r22Desligado do desenho): o cadeado e o fundo cinza, desligado */
  .desligado { height: 40px; padding: 0 14px; border: 0; border-radius: 10px; background: #E8ECF2; color: var(--sv-suave); display: flex; align-items: center; gap: 7px;
    font-size: 13.5px; font-weight: 700; white-space: nowrap; cursor: default; }
  :global(html[data-tema="escuro"]) .desligado { background: #1A3557; }
  .pix-area { display: flex; align-items: center; gap: 7px; }
  .cel .pix-area { align-self: flex-start; }
  .recusa, .aviso-troca, .aviso-inicio { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; font-size: 13.5px; line-height: 1.4; }
  .recusa { background: var(--sv-atr-fundo); color: var(--sv-atr); font-weight: 600; }
  .recusa :global(svg) { flex: none; }
  .aviso-troca, .aviso-inicio { background: #FFF8E1; border: 1px solid #F2D27A; color: var(--sv-texto); }
  :global(html[data-tema="escuro"]) .aviso-troca, :global(html[data-tema="escuro"]) .aviso-inicio { background: #2A2410; border-color: #5C4A12; }
  .aviso-troca > :global(svg), .aviso-inicio > :global(svg) { color: #7A5800; flex: none; }
  .aviso-troca p, .aviso-inicio p { flex: 1; min-width: 0; }
  .aviso-troca strong, .aviso-inicio strong { color: var(--sv-titulo); }
  .texto { border: 0; background: transparent; color: var(--sv-link); font-weight: 600; font-size: 13.5px; white-space: nowrap; }
  .linha-botao { height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-weight: 600; font-size: 13.5px; white-space: nowrap; }
  .cel .aviso-troca { flex-wrap: wrap; }
</style>
