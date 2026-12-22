<!-- A correção (r39ChTiago, r39SgCorr): cada número que está errado, com o valor de antes no rótulo, o motivo obrigatório e o botão. O número se escolhe
     tocando nele no relatório ou na lista daqui. A conta do dinheiro muda sozinha. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { emReais } from "../../financeiro/lancamentos";
  import { corrigir } from "../acoes";
  import type { Correcao } from "../correcao.svelte";
  import { ateQuando, contaDoMes, dia, digitadosDaCorrecao, faltaNaCorrecao, foraDoComum, lerDigitado, mesDeAntes, mostrar, naCaixa, numerosParaCorrigir, quando } from "../relatorio";
  import type { RelatorioDoMes } from "../tipos";
  import Etiqueta from "./Etiqueta.svelte";
  import Fatos from "./Fatos.svelte";
  import Motivo from "./Motivo.svelte";
  import Numero from "./Numero.svelte";

  interface Props { r: RelatorioDoMes; correcao: Correcao; titulo: string; trava: boolean; onmudou: (r: RelatorioDoMes) => void; outro?: Snippet }
  let { r, correcao, titulo, trava, onmudou, outro }: Props = $props();

  const numeros = $derived(numerosParaCorrigir(r));
  const escolhidos = $derived(numeros.filter((n) => correcao.textos[n.chave] !== undefined));
  const falta = $derived(faltaNaCorrecao(r, correcao.textos, correcao.motivo));
  const conta = $derived(contaDoMes(r.campos, Object.fromEntries(r.campos.map((c) => { const t = correcao.textos[c.nome]; return [c.nome, t === undefined ? c.valor : lerDigitado(c, t) ?? c.valor]; })), r.dinheiro));
  // o número fora do comum, com o mês de antes e o que a Geral do departamento disse dele
  const estranho = $derived(foraDoComum(r).find((x) => escolhidos.some((n) => n.chave.split("@")[0] === x.nome)));
  const daGeral = $derived(r.trilha.filter((p) => p.nivel === "GERAL" && (p.acao === "CONFIRMOU" || p.acao === "CORRIGIU")).at(-1));
  const fatos = $derived.by((): [string, string][] => (estranho ? [["O relatório diz", `${estranho.rotulo}: ${estranho.agora}`], [`Em ${mesLongo(mesDeAntes(r.mes))}`, `${estranho.antes} ${estranho.rotulo.toLowerCase()}`],
    ...(daGeral ? [["A Geral", `${daGeral.acao === "CONFIRMOU" ? "confirmou" : "corrigiu"} em ${quando(daGeral.quando).slice(0, 5)}${daGeral.acao === "CONFIRMOU" ? ", sem mudança" : ""}`] as [string, string]] : [])] : []));

  let guardando = $state(false), erro = $state("");
  async function guardar() {
    guardando = true;
    const x = await corrigir({ departamento: r.departamento.id, congregacao: r.congregacao.id, mes: r.mes }, correcao.motivo.trim(), digitadosDaCorrecao(r, correcao.textos));
    guardando = false;
    if (!x.ok) { erro = x.mensagem; avisarFalha(x); return; }
    correcao.zerar();
    ponte().avisar(x.dados.mensagem);
    onmudou(x.dados.relatorio);
  }
</script>

<Cartao {titulo}>
  {#snippet direita()}<Etiqueta tom="ouro">até {dia(ateQuando(r))}</Etiqueta>{/snippet}
  {#if trava && fatos.length}<Fatos linhas={fatos} />{/if}
  {#each escolhidos as n (n.chave)}
    <div class="um"><Numero rotulo="{n.rotulo} (era {mostrar(n.tipo, n.valor)})" tipo={n.tipo} valor={n.valor} texto={correcao.textos[n.chave] ?? null} ondigitar={(t) => (correcao.textos[n.chave] = t)} />
      {#if escolhidos.length > 1}<Botao tam="pequeno" icone="fechar" rotulo="Não corrigir {n.rotulo}" onclick={() => correcao.tirar(n.chave)} />{/if}</div>
  {/each}
  <Escolha rotulo={escolhidos.length ? "Corrigir outro número" : "Qual número está errado?"} estilo={escolhidos.length ? "chip" : "campo"} larga={!escolhidos.length} valor={null}
    opcoes={numeros.filter((n) => correcao.textos[n.chave] === undefined).map((n) => ({ valor: n.chave, rotulo: n.rotulo, sub: mostrar(n.tipo, n.valor) }))}
    onescolher={(k) => { const n = numeros.find((x) => x.chave === k); if (n) correcao.tocar(n.chave, naCaixa(n.tipo, n.valor)); }} />
  {#if conta.total !== r.dinheiro.total}<p class="nota">O total passa a <strong>{emReais(conta.total)}</strong>: <strong>{emReais(conta.geral)}</strong> para a Geral e {emReais(conta.local)} no local. O comprovante tem de bater com a conta nova.</p>{/if}
  <Motivo rotulo={trava ? "O motivo (fica na trilha)" : "O motivo"} valor={correcao.motivo} oninput={(v) => (correcao.motivo = v)} />
  <div class="botoes">
    <Botao tipo="ouro" icone={trava ? "cadeado" : "check"} largo desligado={!!falta} ocupado={guardando} onclick={() => void guardar()}>{trava ? "Corrigir e travar" : "Guardar a correção"}</Botao>
    {#if outro}{@render outro()}{/if}
    <Botao onclick={() => { correcao.zerar(); erro = ""; }}>Desfazer</Botao>
  </div>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <p class="nota">{falta && escolhidos.length ? `${falta} ` : ""}{trava ? "O local e a Geral do departamento veem o número antigo riscado e o motivo." : `O local e a ${r.papel === "GERAL" ? "Secretaria Geral" : "Geral do departamento"} veem o que mudou e o motivo.`}</p>
</Cartao>

<style>
  .um { display: flex; align-items: flex-end; gap: 8px; }
  .um > :global(.n) { flex: 1; }
  .botoes { display: flex; gap: 10px; flex-wrap: wrap; }
  .botoes > :global(.largo) { flex: 1 1 170px; width: auto; }
  .botoes > :global(.b) { padding: 0 12px; font-size: 14px; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  .nota strong { color: var(--sv-titulo); }
  .erro { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
