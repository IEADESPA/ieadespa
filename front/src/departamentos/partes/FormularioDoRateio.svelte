<!-- A mensalidade e o rateio de um dos 8 (r39-campos-rateio, "Mudar"): quanto é a mensalidade e quanto do total do mês vai para a Geral. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { centavos } from "../relatorio";
  import { CONTRIBUINTES_DO_EXEMPLO, exemplo, faltaNoRateio, guardarRateio, valeDesde, type RateioDigitado, type RegrasDoDepartamento } from "../regras";
  import Cartoes from "./Cartoes.svelte";
  import Folha from "./Folha.svelte";
  import Texto from "./Texto.svelte";
  let { d, celular, onfechar, onguardou }: { d: RegrasDoDepartamento; celular: boolean; onfechar: () => void; onguardou: () => void } = $props();
  const naCaixa = (v: number | null | undefined) => (v ? (v / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, useGrouping: false }) : "");
  // svelte-ignore state_referenced_locally — o formulário nasce com o que vale hoje
  const r = d.rateios[0];
  let x = $state<RateioDigitado>({ mensalidade: naCaixa(r?.mensalidade), tipo: r?.tipo ?? "PERCENTUAL", percentual: r?.percentual ? (r.percentual / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "", valor: naCaixa(r?.valorPorContribuinte) });
  let tentou = $state(false), mandando = $state(false);
  const falta = $derived(faltaNoRateio(x)), vale = $derived(valeDesde(d.rateioDe));
  const doExemplo = $derived(falta ? "" : exemplo({ tipo: x.tipo, percentual: Math.round(Number(x.percentual.replace(",", ".")) * 100) || null, valorPorContribuinte: centavos(x.valor || "0") }).split(" · "));
  async function guardar() {
    tentou = true;
    if (falta) return;
    mandando = true;
    const z = await guardarRateio(d.id, { mensalidade: x.mensalidade.trim(), tipo: x.tipo, ...(x.tipo === "PERCENTUAL" ? { percentual: x.percentual.trim() } : {}), ...(x.tipo === "POR_CONTRIBUINTE" ? { valorPorContribuinte: x.valor.trim() } : {}) });
    mandando = false;
    if (!z.ok) { avisarFalha(z); return; }
    ponte().avisar(z.dados.mensagem);
    onguardou();
  }
</script>

<Folha titulo="O rateio da {d.sigla}" tituloCelular="Rateio · {d.sigla}" {celular} {onfechar}>
  <Texto rotulo="A mensalidade de cada contribuinte" antes="R$" numero maximo={12} valor={x.mensalidade} oninput={(v) => (x.mensalidade = v)} nota="Vazio: este não tem mensalidade." ruim={tentou && falta.includes("mensalidade.") } />
  <Cartoes rotulo="Vai para a Geral" colunas={celular ? 1 : 3} valor={x.tipo} onescolher={(v) => (x.tipo = v)} opcoes={[{ valor: "PERCENTUAL", rotulo: "Uma porcentagem", nota: "do total do mês" }, { valor: "POR_CONTRIBUINTE", rotulo: "Um valor", nota: "por contribuinte" }, { valor: "TUDO_NO_LOCAL", rotulo: "Nada", nota: "tudo fica no local" }]} />
  {#if x.tipo === "PERCENTUAL"}<Texto rotulo="A porcentagem do total do mês" obrigatorio depois="%" numero maximo={6} valor={x.percentual} oninput={(v) => (x.percentual = v)} ruim={tentou && !!falta} />
  {:else if x.tipo === "POR_CONTRIBUINTE"}<Texto rotulo="O valor de cada contribuinte" obrigatorio antes="R$" numero maximo={12} valor={x.valor} oninput={(v) => (x.valor = v)} ruim={tentou && !!falta} />{/if}
  {#if tentou && falta}<p class="falta" role="alert">{falta}</p>
  {:else if doExemplo}<p>De R$ 200,00{x.tipo === "POR_CONTRIBUINTE" ? `, com ${CONTRIBUINTES_DO_EXEMPLO} contribuintes` : ""}: <strong>{doExemplo[0]}</strong> para a Geral e <strong>{doExemplo[1]}</strong> no local.</p>{/if}
  <Aviso><strong>{vale[0]}</strong> {vale[1]}</Aviso>
  {#snippet botoes()}{#if !celular}<Botao onclick={onfechar}>Cancelar</Botao>{/if}<Botao tipo="ouro" icone="check" ocupado={mandando} onclick={() => void guardar()}>Guardar</Botao>{/snippet}
</Folha>

<style>
  p { font-size: 13.5px; line-height: 1.45; color: var(--sv-suave); }
  p strong { color: var(--sv-titulo); }
  .falta { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
