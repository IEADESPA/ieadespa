<!-- O que quem confere faz com o relatório (r39-chancelas): a área confere ou corrige; a Geral do departamento lê o que aconteceu e confirma ou corrige; a
     Secretaria Geral faz a conferência simples e aceita, corrige (e trava) ou devolve. Quem só vê, vê a trilha. O servidor diz o que cada um pode (`acoes`). -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { avisarFalha, type Resultado } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { emReais } from "../../financeiro/lancamentos";
  import { aceitar, confirmar, devolver, type Gravou } from "../acoes";
  import type { Correcao } from "../correcao.svelte";
  import { ateQuando, dia, diaDaSemana, foraDoComum, mesDeAntes, PREENCHEU, problemas, problemaTexto, quando } from "../relatorio";
  import type { RelatorioDoMes } from "../tipos";
  import Acertar from "./Acertar.svelte";
  import Corrigir from "./Corrigir.svelte";
  import Dialogo from "./Dialogo.svelte";
  import Etiqueta from "./Etiqueta.svelte";
  import Motivo from "./Motivo.svelte";
  import Trilha from "./Trilha.svelte";

  let { r, correcao, onmudou }: { r: RelatorioDoMes; correcao: Correcao; onmudou: (r: RelatorioDoMes) => void } = $props();
  const pode = $derived(new Set(r.acoes));
  const chave = $derived({ departamento: r.departamento.id, congregacao: r.congregacao.id, mes: r.mes });
  const ate = $derived(diaDaSemana(ateQuando(r)));
  const preso = $derived(problemas(r));

  // ---- a conferência simples: o dinheiro pela regra, os comprovantes, o que saiu do comum e quem mudou ----
  const partes = $derived(Object.values(r.dinheiro.partes));
  const conferidos = $derived(r.dinheiro.comprovantes.filter((c) => c.situacao === "CONFERIDO"));
  const estranhos = $derived(foraDoComum(r));
  const correcoes = $derived(r.trilha.filter((p) => p.acao === "CORRIGIU"));
  const confirmou = $derived(r.trilha.some((p) => p.nivel === "GERAL" && p.acao === "CONFIRMOU"));
  const pronto = $derived(partes.every((s) => s === "CONFERIDO" || s === "NAO_PRECISA"));
  const quemCorrigiu = $derived([...new Set(correcoes.map((p) => (p.nivel === "AREA" ? "da área" : p.nivel === "LOCAL" ? "do local" : p.nivel === "GERAL" ? "da Geral" : "da Secretaria Geral")))].join(" e "));
  const antes = $derived(mesLongo(mesDeAntes(r.mes)));

  let fazendo = $state(""), erro = $state(""), devolvendo = $state(false), motivo = $state("");
  async function agir(qual: string, pedido: Promise<Resultado<Gravou>>) {
    fazendo = qual;
    const x = await pedido;
    fazendo = "";
    if (!x.ok) { erro = x.mensagem; avisarFalha(x); return; }
    erro = ""; devolvendo = false; motivo = "";
    ponte().avisar(x.dados.mensagem);
    onmudou(x.dados.relatorio);
  }
</script>

{#snippet ponto(certo: boolean, forte: string, resto: string)}
  <li class:alerta={!certo}><Icone nome={certo ? "check" : "alerta"} tam={17} traco={2.4} /><span><strong>{forte}</strong> {resto}</span></li>
{/snippet}
{#snippet devolverBotao()}<Botao tipo="perigo" icone="voltar" desligado={!!fazendo} onclick={() => (devolvendo = true)}>Devolver à Geral</Botao>{/snippet}

{#each preso as p (p.destino)}
  {@const [forte, resto] = problemaTexto(p)}
  <Aviso tom="alerta"><strong>{forte}</strong> {resto} Nada é lançado até bater.{#if pode.has("CORRIGIR") && r.papel !== "SECRETARIA"}<div class="acertar"><Acertar {r} {p} {onmudou} /></div>{/if}</Aviso>
{/each}

{#if correcao.ligada && pode.has("CORRIGIR")}
  <Corrigir {r} {correcao} {onmudou} trava={r.papel === "SECRETARIA"} titulo={r.papel === "SECRETARIA" ? `Corrigir e travar · ${r.departamento.sigla} · ${r.congregacao.nome}` : "A sua correção"} {...(pode.has("DEVOLVER") ? { outro: devolverBotao } : {})} />
{:else if pode.has("ACEITAR")}
  <Cartao titulo="A conferência simples · {r.congregacao.nome}">
    {#snippet direita()}<Etiqueta tom="roxo">na Secretaria Geral</Etiqueta>{/snippet}
    <ul class="pontos">
      {@render ponto(true, "O dinheiro, pela regra:", r.dinheiro.total ? `${emReais(r.dinheiro.total)} no mês; ${r.dinheiro.regra?.replace(" do total", "") ?? "sem regra"} (${emReais(r.dinheiro.geral)}) para a Geral` : "nada entrou no mês")}
      {#if partes.every((s) => s === "NAO_PRECISA")}{@render ponto(true, "Sem comprovante:", "não houve dinheiro para conferir")}
      {:else if pronto}{@render ponto(true, conferidos.length === 1 ? "O comprovante:" : `Os ${conferidos.length} comprovantes:`, `${conferidos.length === 1 ? "conferido" : "conferidos"} pela Tesouraria Geral em ${quando(conferidos.at(-1)?.conferidoEm ?? null).slice(0, 5)} e ${conferidos.length === 1 ? "lançado" : "lançados"}`)}
      {:else}{@render ponto(false, "O comprovante", preso.length ? "não bate com a conta: o aceite espera" : "ainda espera a Tesouraria Geral conferir")}{/if}
      {#each estranhos as x (x.nome)}{@render ponto(false, `${x.rotulo} ${x.agora}:`, `em ${antes} ${x.antes === 1 ? "foi" : "foram"} ${x.antes}`)}{:else}{@render ponto(true, "Nenhum número fora do comum", `perto de ${antes}`)}{/each}
      {#if r.preenchidoPor && r.preenchidoPor !== "LOCAL"}{@render ponto(true, `${PREENCHEU[r.preenchidoPor].charAt(0).toUpperCase()}${PREENCHEU[r.preenchidoPor].slice(1)}:`, "o local não mandou no prazo")}{/if}
      {#if correcoes.length}{@render ponto(true, `${correcoes.length} ${correcoes.length === 1 ? "correção" : "correções"} ${quemCorrigiu},`, `com o motivo${confirmou ? "; a Geral do departamento confirmou" : ""}`)}{/if}
    </ul>
    <div class="botoes tres">
      <Botao tipo="ouro" icone="cadeado" largo desligado={!pronto || !!fazendo} ocupado={fazendo === "aceitar"} onclick={() => void agir("aceitar", aceitar(chave))}>Aceitar e travar</Botao>
      <Botao icone="lapis" desligado={!!fazendo} onclick={() => (correcao.ligada = true)}>Corrigir</Botao>
      {@render devolverBotao()}
    </div>
    {#if erro && !devolvendo}<p class="erro" role="alert">{erro}</p>{/if}
    <p class="nota">Aceito, ninguém muda mais. Corrigir: com o motivo na trilha, e trava. Devolver: com o motivo, 3 dias à Geral do departamento.</p>
  </Cartao>
{:else if pode.has("CONFIRMAR") && r.papel === "AREA"}
  <Cartao titulo="A sua conferência">
    {#snippet direita()}<Etiqueta tom="ouro">até {dia(r.limites.area)}</Etiqueta>{/snippet}
    <p class="nota">Está tudo certo? Confirme, e vai à Geral do departamento. Algum número errado? Toque nele, no relatório.</p>
    <div class="botoes">
      <Botao tipo="ouro" icone="check" largo desligado={!!fazendo} ocupado={fazendo === "confirmar"} onclick={() => void agir("confirmar", confirmar(chave))}>Conferido, está certo</Botao>
      <Botao icone="lapis" desligado={!!fazendo} onclick={() => (correcao.ligada = true)}>Corrigir</Botao>
    </div>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  </Cartao>
{:else}
  <Cartao titulo={pode.has("CONFIRMAR") ? `${r.congregacao.nome} · o que aconteceu` : "A trilha"}>
    {#snippet direita()}
      {#if r.situacao === "ACEITO"}<Etiqueta tom="verde"><Icone nome="cadeado" tam={12} traco={2.4} />aceito</Etiqueta>
      {:else if r.situacao === "DEVOLVIDO"}<Etiqueta tom="verm">devolvido · até {dia(r.devolvidoAte)}</Etiqueta>
      {:else if r.situacao === "NA_GERAL"}<Etiqueta tom="roxo">na Geral</Etiqueta>{/if}
    {/snippet}
    <Trilha {r} />
    {#if pode.has("CONFIRMAR") || pode.has("CORRIGIR")}
      <div class="botoes">
        {#if pode.has("CONFIRMAR")}<Botao tipo="ouro" icone="check" largo desligado={!!fazendo} ocupado={fazendo === "confirmar"} onclick={() => void agir("confirmar", confirmar(chave))}>Confirmar</Botao>{/if}
        <Botao icone="lapis" desligado={!!fazendo} onclick={() => (correcao.ligada = true)}>Corrigir</Botao>
      </div>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      <p class="nota">{`Até ${ate}.${pode.has("CONFIRMAR") ? " O que o senhor não confirmar segue assim mesmo à Secretaria Geral." : ""}`}</p>
    {/if}
  </Cartao>
{/if}

{#if devolvendo}
  <Dialogo titulo="Devolver à Geral do departamento?" onfechar={() => (devolvendo = false)}>
    <p class="nota">{r.departamento.sigla} · {r.congregacao.nome} · {mesLongo(r.mes)}. A Geral do departamento tem 3 dias para corrigir.</p>
    <Motivo rotulo="O motivo (fica na trilha)" valor={motivo} oninput={(v) => (motivo = v)} />
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    {#snippet botoes()}<Botao onclick={() => (devolvendo = false)}>Voltar</Botao><Botao tipo="perigo" icone="voltar" desligado={!motivo.trim()} ocupado={fazendo === "devolver"} onclick={() => void agir("devolver", devolver(chave, motivo.trim()))}>Devolver</Botao>{/snippet}
  </Dialogo>
{/if}

<style>
  .pontos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .pontos li { display: flex; gap: 9px; align-items: flex-start; padding: 6px 0; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .pontos li > :global(svg) { flex: none; color: var(--dep-verde); }
  .pontos .alerta > :global(svg) { color: var(--sv-atr); }
  .pontos strong { color: var(--sv-titulo); }
  .botoes { display: flex; gap: 10px; flex-wrap: wrap; }
  .botoes > :global(.b) { flex: 1 1 auto; }
  .botoes > :global(.largo) { flex: 1.3 1 170px; width: auto; }
  .tres { gap: 8px; }
  .tres > :global(.b) { flex: 1 1 auto; padding: 0 10px; font-size: 14px; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  .erro { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .acertar { margin-top: 8px; }
  @media (max-width: 640px) { .tres > :global(.largo) { flex: 1 1 100%; } }
</style>
