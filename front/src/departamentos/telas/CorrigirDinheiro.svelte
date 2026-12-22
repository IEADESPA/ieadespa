<!-- O comprovante não bateu e o líder local ainda está no prazo (r39CompCorrige): só o dinheiro se corrige. Dois jeitos de acertar: mudar o que digitou, ou
     mandar a foto que falta. O motivo da trilha é sempre o mesmo: o comprovante não bateu com a conta. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { emReais } from "../../financeiro/lancamentos";
  import { corrigir } from "../acoes";
  import { ir, nav, voltar } from "../estado.svelte";
  import { antigos, contaDoMes, diaDaSemana, digitadosDaCorrecao, faltaNaCorrecao, lerDigitado, mostrar, problemas, problemaTexto } from "../relatorio";
  import type { RelatorioDoMes } from "../tipos";
  import Acertar from "../partes/Acertar.svelte";
  import Divisao from "../partes/Divisao.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  import Numero from "../partes/Numero.svelte";

  let { r, celular, ontitulo, onmudou }: { r: RelatorioDoMes; celular: boolean; ontitulo: (t: string) => void; onmudou: (r: RelatorioDoMes) => void } = $props();
  $effect(() => ontitulo(`${r.congregacao.nome} · ${mesLongo(r.mes)}`));
  const MOTIVO = "o comprovante não bateu com a conta";

  let jeito = $state<"numero" | "foto">("numero");
  let textos = $state<Record<string, string>>({});
  let mandando = $state(false), erro = $state("");
  const presos = $derived(problemas(r));
  const dinheiro = $derived(r.campos.filter((c) => c.grupo === "FINANCEIRO"));
  const velhos = $derived(antigos(r));
  const conta = $derived(contaDoMes(r.campos, Object.fromEntries(r.campos.map((c) => { const t = textos[c.nome]; return [c.nome, t === undefined ? c.valor : lerDigitado(c, t) ?? c.valor]; })), r.dinheiro));
  const mudancas = $derived(dinheiro.flatMap((c) => { const t = textos[c.nome], v = t === undefined ? null : lerDigitado(c, t); return v === null || v === c.valor ? [] : [`${c.rotulo.toLowerCase()}: ${mostrar(c.tipo, v)}, não ${mostrar(c.tipo, c.valor)}`]; }));
  const falta = $derived(faltaNaCorrecao(r, textos, MOTIVO));
  const daFoto = $derived(presos.map((p) => (p.completa ? `${emReais(p.falta)} ${p.destino === "GERAL" ? "para a Geral" : "do local"}, com a foto` : `a foto certa ${p.destino === "GERAL" ? "da Geral" : "do local"}`)).join("; "));
  async function reenviar() {
    mandando = true;
    const x = await corrigir({ departamento: r.departamento.id, congregacao: r.congregacao.id, mes: r.mes }, MOTIVO, digitadosDaCorrecao(r, textos));
    mandando = false;
    if (!x.ok) { erro = x.mensagem; avisarFalha(x); return; }
    erro = ""; textos = {};
    ponte().avisar("Reenviado: a Tesouraria Geral confere de novo.");
    onmudou(x.dados.relatorio);
  }
</script>

{#snippet avisos()}{#each presos as p (p.destino)}{@const [forte, resto] = problemaTexto(p)}<Aviso tom="alerta"><strong>{forte}</strong> {resto} Corrija até {diaDaSemana(r.limites.local)}.</Aviso>{/each}{/snippet}
{#snippet jeitos()}
  <div class="jeitos" role="radiogroup" aria-label="Como acertar">
    {#each [["numero", "Corrigir o que digitei", mudancas.join("; ") || "um número do dinheiro está errado"], ["foto", presos.some((p) => p.completa) ? "Mandar o Pix que falta" : "Mandar a foto certa", daFoto]] as const as [k, titulo, sub] (k)}
      <button type="button" role="radio" aria-checked={jeito === k} onclick={() => (jeito = k)}><span class="bola"></span><span><strong>{titulo}</strong><small>{sub}</small></span></button>
    {/each}
  </div>
{/snippet}
{#snippet oDinheiro()}
  <Cartao titulo="Dinheiro do mês">
    {#snippet direita()}<span class="total">Total <strong>{emReais(conta.total)}</strong></span>{/snippet}
    <div class="g">{#each dinheiro as c (c.nome)}<Numero rotulo={c.rotulo} tipo={c.tipo} valor={c.nome === "mensalidades" ? conta.mensalidades : c.valor} travado={c.origem === "CONTA" || jeito === "foto"} de={c.origem === "CONTA" ? "calc" : c.origem === "MES_ANTERIOR" ? "ant" : undefined}
      texto={textos[c.nome] ?? null} antes={textos[c.nome] === undefined ? velhos[c.nome] : c.valor} ondigitar={(t) => (textos[c.nome] = t)} />{/each}</div>
    <Divisao d={r.dinheiro} {conta} estreita={celular} edita={false} />
  </Cartao>
{/snippet}
{#snippet fim()}
  {#if jeito === "numero"}<Botao tipo="ouro" icone="check" tam="grande" largo desligado={!!falta} ocupado={mandando} onclick={() => void reenviar()}>{celular ? "Reenviar corrigido" : "Reenviar o relatório corrigido"}</Botao>
  {:else}{#each presos as p (p.destino)}<Acertar {r} {p} {onmudou} />{/each}{/if}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
{/snippet}
{#snippet nota()}<p class="nota">O líder geral da {r.departamento.sigla} e a Secretaria Geral receberam o mesmo aviso. A correção fica na trilha; só entra na Geral o que bater.</p>{/snippet}

{#if celular}
  {@render avisos()}{@render jeitos()}{@render oDinheiro()}{@render fim()}{@render nota()}
{:else}
  <Cabecalho titulo="Relatório de {mesLongo(r.mes)} · {r.departamento.sigla} · {r.congregacao.nome}" sub="o comprovante não bateu: corrija dentro do prazo · hoje, {diaDaSemana(r.hoje)}/{r.hoje.slice(0, 4)}">
    {#snippet acoes()}<Etiqueta tom="verm">para corrigir</Etiqueta><Botao icone="voltar" onclick={() => (nav.pilha.length ? voltar() : ir({ tela: "painel" }, true))}>Painel</Botao>{/snippet}
  </Cabecalho>
  <div class="duas">
    {@render oDinheiro()}
    <div class="col">{@render avisos()}<Cartao titulo="Como acertar">{@render jeitos()}</Cartao>{@render nota()}{@render fim()}</div>
  </div>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .g { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
  .total { font-size: 13px; color: var(--sv-suave); white-space: nowrap; }
  .total strong { color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .jeitos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .jeitos button { display: flex; gap: 9px; align-items: flex-start; text-align: left; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); padding: 9px 11px; cursor: pointer; line-height: 1.3; }
  .jeitos button[aria-checked="true"] { background: var(--sv-alerta-fundo); border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  .bola { width: 18px; height: 18px; border-radius: 9px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); flex: none; margin-top: 1px; }
  [aria-checked="true"] .bola { border: 6px solid var(--sv-escolha); }
  .jeitos strong { display: block; font-size: 13.5px; color: var(--sv-titulo); }
  .jeitos small { font-size: 12px; color: var(--sv-suave); }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  .erro { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 640px) { .g { grid-template-columns: minmax(0, 1fr); } }
</style>
