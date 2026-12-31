<!-- O repasse e o recibo do repasse (parte 5; rodada 27, "r27-repasse", opção 1, versão única). Dois itens do menu:
     - "Repasses": a congregação manda o repasse (Mandar); a Tesouraria Geral escolhe em "Recebendo de" e recebe o que espera por ela (Receber) ou,
       sem nada esperando, manda pela congregação que trouxe o dinheiro (Mandar, fica registrado); a área vê a tabela e abre uma congregação só
       para acompanhar.
     - "Repasses da área": a tabela da área (a Geral: a Igreja toda); clicar abre a congregação.
     O recibo inteiro abre por cima da tela (VerRecibo): a prévia antes de aceitar e o de verdade depois (com o QR). O servidor confere tudo de
     novo; os textos e os pedidos estão em ../repasses.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Estado from "../../comum/Estado.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import type { CongregacaoDoSeletor } from "../../comum/tipos";
  import Vazio from "../partes/Vazio.svelte";
  import { barra, nivelDaTesouraria, soVeOFinanceiro } from "../estado.svelte";
  import type { AreaRepasses as TipoArea, DadosDoRecibo, PainelRepasses } from "../tipos";
  import { diaComSemana, lerCongregacoes } from "../lancamentos";
  import { hojeBrasilia } from "../blocos";
  import { aceitarRepasse, lerAreaRepasses, lerRecibo, lerRepasses, mandarRepasse, reciboDoServidor } from "../repasses";
  import Receber from "./repasses/Receber.svelte";
  import Mandar from "./repasses/Mandar.svelte";
  import AreaRepasses from "./repasses/AreaRepasses.svelte";
  import VerRecibo from "./repasses/VerRecibo.svelte";

  /** congregacao: a que o Painel abre direto (#323); sem ela, a tela de sempre */
  interface Props { celular: boolean; vista: "repasses" | "repasses-area"; congregacao: number | null }
  let { celular, vista, congregacao }: Props = $props();

  const nivel = nivelDaTesouraria();
  const sessao = ponte().sessao();
  /** quem só vê o Financeiro (#142) acompanha os repasses, como a área: nem recebe nem manda */
  const soVe = soVeOFinanceiro();

  let congregacoes = $state.raw<readonly CongregacaoDoSeletor[]>([]);
  let atual = $state<number | null>(null);
  let painel = $state.raw<PainelRepasses | null>(null);
  let area = $state.raw<TipoArea | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let gravando = $state(false);
  let erro = $state("");
  let seletorAberto = $state(false);
  let recibo = $state.raw<{ d: DadosDoRecibo; previa: boolean } | null>(null);
  let pedido = 0;

  /** a tabela: o item "Repasses da área", ou a área sem congregação escolhida */
  const mostraArea = $derived(atual === null && (vista === "repasses-area" || nivel === "area"));
  const hoje = $derived(painel?.hoje ?? area?.hoje ?? hojeBrasilia());
  const areaNome = $derived(nivel === "geral" ? null : (congregacoes[0]?.area ?? null));

  function horaAgora(): string {
    try {
      const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
      return `${p.find((x) => x.type === "hour")?.value ?? ""}h${p.find((x) => x.type === "minute")?.value ?? ""}`;
    } catch { return ""; }
  }
  const quando = $derived(`${diaComSemana(hoje)}, ${horaAgora()}`);

  // a barra do alto (o celular) e o passo a mais do caminho: quem abriu uma congregação pela tabela volta para ela
  $effect(() => {
    barra.tituloCelular = vista === "repasses-area" || (nivel === "area" && atual === null) ? "Repasses da área" : nivel === "geral" && !soVe ? "Receber o repasse" : "Repasses";
    const c = painel?.congregacao;
    barra.passo = atual !== null && c && (vista === "repasses-area" || nivel === "area") ? { rotulo: c.nome, voltar: () => escolher(null) } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    if (nivel !== "local" && !congregacoes.length) {
      const r = await lerCongregacoes();
      if (n !== pedido) return;
      if (r.ok) congregacoes = r.dados.congregacoes;
    }
    // a tabela (e, para a Geral, a situação de cada congregação no seletor: as que esperam a Geral primeiro)
    if (mostraArea || nivel === "geral") {
      const r = await lerAreaRepasses();
      if (n !== pedido) return;
      if (!r.ok) { carregando = false; falha = r.mensagem; avisarFalha(r); return; }
      area = r.dados;
      if (nivel === "geral") marcarSeletor(r.dados);
      if (mostraArea) { painel = null; carregando = false; return; }
    }
    const r = await lerRepasses(atual);
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    painel = soVe ? { ...r.dados, podeReceber: false, podeMandar: false } : r.dados;
  }
  function marcarSeletor(a: TipoArea): void {
    const sit = new Map(a.congregacoes.map((c) => [c.id, c.situacao] as const));
    congregacoes = congregacoes.map((c) => {
      const s = sit.get(c.id);
      if (s?.tom === "ouro") return { ...c, situacao: { texto: "repasse esperando a Geral", tom: "pend" as const } };
      if (s?.tom === "verm") return { ...c, situacao: { texto: "relatório atrasado", tom: "atraso" as const } };
      return { ...c, situacao: { texto: s?.texto ?? "", tom: "ok" as const } };
    });
  }
  // ao abrir e ao trocar de item no menu: lê de novo
  $effect(() => { void vista; const pedida = congregacao; untrack(() => { atual = pedida; erro = ""; void carregar(); }); });

  function escolher(id: number | null): void {
    seletorAberto = false;
    erro = "";
    atual = id;
    void carregar();
  }

  async function aceitar(entregue: string): Promise<void> {
    const e = painel?.esperando;
    if (!e || gravando) return;
    gravando = true;
    erro = "";
    const r = await aceitarRepasse(e.id, entregue);
    gravando = false;
    if (!r.ok) { if (r.status === 422 || r.status === 409 || r.status === 404) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    await carregar();
    await verRecibo(r.dados.id);
  }
  async function mandar(vaiLevar: string, ultimo: boolean | null): Promise<void> {
    const c = painel?.congregacao;
    if (!c || gravando) return;
    gravando = true;
    erro = "";
    const r = await mandarRepasse(c.id, vaiLevar, ultimo);
    gravando = false;
    if (!r.ok) { if (r.status === 422 || r.status === 409 || r.status === 404) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    await carregar();
  }
  async function verRecibo(id: number): Promise<void> {
    const r = await lerRecibo(id);
    if (!r.ok) { avisarFalha(r); return; }
    recibo = { d: reciboDoServidor(r.dados), previa: false };
  }
</script>

{#snippet seletor()}
  <SeletorCongregacao {nivel} rotulo={(nivel === "area" && painel?.podeMandar !== true) || soVe ? "Vendo" : nivel === "geral" ? "Recebendo de" : "Repasses de"} {congregacoes} {atual} {celular} bind:aberto={seletorAberto}
    semEscolha={nivel === "area" ? `As ${congregacoes.length} da ${areaNome ?? "área"}` : nivel === "geral" ? (mostraArea ? "A Igreja toda" : "Escolha a congregação") : (painel?.congregacao?.nome ?? "A sua congregação")}
    onescolher={escolher} />
{/snippet}

<div class="repasses" class:cel={celular}>
  {#if carregando && !painel && !area}<Estado tipo="carregando" linhas={4} />
  {:else if falha}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if mostraArea && area}
    {#if !(celular && seletorAberto)}<AreaRepasses {celular} {area} {areaNome} hojeTexto={diaComSemana(area.hoje)} {seletor} onver={(id) => escolher(id)} />
    {:else}{@render seletor()}{/if}
  {:else if painel && !painel.congregacao}
    {#if nivel !== "local" || !celular}{@render seletor()}{/if}
    {#if !seletorAberto}<Vazio titulo="Escolha a congregação" texto="A Tesouraria Geral recebe o repasse de uma congregação de cada vez: as que têm repasse esperando aparecem primeiro." {celular} />{/if}
  {:else if painel && painel.esperando && painel.podeReceber}
    {#key painel.esperando.id}
      <Receber {celular} {painel} {quando} quem={sessao.nome} {seletor} {gravando} {erro} onaceitar={(v) => void aceitar(v)} onprevia={(d) => (recibo = { d, previa: true })} />
    {/key}
  {:else if painel}
    {#key `${painel.congregacao?.id}-${painel.proximo?.numero ?? painel.esperando?.id ?? "x"}`}
      <Mandar {celular} {painel} pelaGeral={nivel === "geral"} {quando} {seletor} {gravando} {erro} onmandar={(v, u) => void mandar(v, u)} onrecibo={(id) => void verRecibo(id)} />
    {/key}
  {/if}
</div>

{#if recibo}<VerRecibo d={recibo.d} previa={recibo.previa} {celular} onfechar={() => (recibo = null)} />{/if}

<style>
  .repasses { display: flex; flex-direction: column; gap: 12px; }
  .cel { gap: 10px; }
</style>
