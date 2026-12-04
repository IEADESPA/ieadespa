<!-- MEUS DÍZIMOS (FASE 10, Financeiro, incremento 4): o lado do membro do dízimo digital, na Minha vida na igreja. Tela aprovada: rodada 22,
     "r22-dizimo-digital", opção 1, nível "membro" (o r20 "Meus dízimos").
     - O aviso azul: o normal é entregar à tesouraria; mesmo pelo Pix, ela escreve o recibo de papel no bloco e o membro vê o número aqui.
     - "Informar um dízimo dado por Pix": o valor e o dia e a hora do Pix (já com a hora de agora); a conta vem do servidor. Quem deu e a
       congregação vêm da sessão e do cadastro (a rota confere que a matrícula é a da sessão).
     - "Os meus dízimos por Pix": cada Pix com os 3 passos e, depois do recibo, "recibo nº 70.044 · bloco 1.400".
     - No notebook, o formulário à esquerda e a lista à direita; no celular, a lista em cima e o formulário embaixo.
     Fora do desenho, para conferir: o comprovante não se manda (o servidor não guarda arquivo); o 3º passo, "Conferido no extrato", fica para
     a conciliação (parte 7); o Pix que a tesouraria não confirmou mostra o motivo no lugar dos passos (o membro também é avisado no sininho). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Cartao from "../../comum/Cartao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import PassosPix from "../../comum/PassosPix.svelte";
  import { agoraBrasilia, emReais, informarPix, lerMeusPix, lerPixEm, numeroPapel, quandoPix, textoDoPix, valorParaEnviar, type MeusPix } from "./meusDizimos";

  interface Props { celular: boolean; nome: string }
  let { celular, nome }: Props = $props();

  const mat = ponte().sessao().matricula;
  let meus = $state.raw<MeusPix | null>(null);
  let falha = $state("");
  let valor = $state("");
  let quando = $state(textoDoPix(agoraBrasilia()));
  let erroValor = $state("");
  let erroQuando = $state("");
  let erro = $state("");
  let enviando = $state(false);
  let campoValor = $state<HTMLInputElement | null>(null);
  let campoQuando = $state<HTMLInputElement | null>(null);

  async function carregar(): Promise<void> {
    falha = "";
    const r = await lerMeusPix(mat);
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    meus = r.dados;
  }
  onMount(() => { void carregar(); });

  async function informar(): Promise<void> {
    if (enviando) return;
    erro = "";
    const v = valorParaEnviar(valor);
    const p = lerPixEm(quando, agoraBrasilia());
    erroValor = v ? "" : valor.trim() ? "Escreva o valor como 350,00." : "Informe o valor do Pix.";
    erroQuando = p ? "" : quando.trim() ? "Escreva o dia e a hora como 18/11, 21h12." : "Informe o dia e a hora do Pix.";
    if (!v) { campoValor?.focus(); return; }
    if (!p) { campoQuando?.focus(); return; }
    enviando = true;
    const r = await informarPix(mat, v, p);
    enviando = false;
    if (!r.ok) { if (r.status === 422) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    valor = "";
    quando = textoDoPix(agoraBrasilia());
    await carregar();
  }
  const congregacao = $derived(meus?.congregacao ?? null);
</script>

{#snippet lista()}
  <Cartao titulo="Os meus dízimos por Pix">
    {#if falha && !meus}<Estado tipo="erro" texto={falha} ontentar={carregar} />
    {:else if !meus}<Estado tipo="carregando" linhas={3} />
    {:else if !meus.digitais.length}<Estado tipo="vazio" texto="Nenhum dízimo por Pix informado ainda." />
    {:else}
      <ul class="pix">
        {#each meus.digitais as d (d.id)}
          <li>
            <strong class="sv-num">{emReais(d.valor)} · {quandoPix(d.pixEm)}</strong>
            {#if d.situacao === "EXCLUIDO"}<span class="naoconf"><Icone nome="alerta" tam={14} traco={2.2} />Não confirmado pela tesouraria{d.motivo ? `: ${d.motivo}` : "."}</span>
            {:else}<PassosPix feitos={d.passo} {celular} />{/if}
            {#if d.folha !== null}<span class="recibo sv-num">recibo nº {numeroPapel(d.folha)}{d.bloco !== null ? ` · bloco ${numeroPapel(d.bloco)}` : ""}</span>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </Cartao>
{/snippet}

{#snippet formulario()}
  <Cartao titulo="Informar um dízimo dado por Pix" nota={celular ? undefined : "a tesouraria escreve o recibo de papel"}>
    <form class="form" novalidate onsubmit={(e) => { e.preventDefault(); void informar(); }}>
      <div class="dupla">
        <div class="grupo">
          <label for="mdValor">Valor<span class="obr" aria-hidden="true">*</span></label>
          <span class="caixa" class:invalida={!!erroValor}><span class="pre">R$</span>
            <input id="mdValor" bind:this={campoValor} value={valor} inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14" required
              aria-invalid={erroValor ? true : undefined} aria-describedby={erroValor ? "mdValorErro" : undefined}
              oninput={(e) => { valor = (e.currentTarget as HTMLInputElement).value; erroValor = ""; erro = ""; }} /></span>
          {#if erroValor}<small id="mdValorErro" class="erro-campo">{erroValor}</small>{/if}
        </div>
        <div class="grupo">
          <label for="mdQuando">Dia e hora do Pix<span class="obr" aria-hidden="true">*</span></label>
          <span class="caixa" class:invalida={!!erroQuando}><Icone nome="calendario" tam={16} traco={2} />
            <input id="mdQuando" bind:this={campoQuando} value={quando} autocomplete="off" placeholder="18/11, 21h12" maxlength="22" required
              aria-invalid={erroQuando ? true : undefined} aria-describedby={erroQuando ? "mdQuandoErro" : undefined}
              oninput={(e) => { quando = (e.currentTarget as HTMLInputElement).value; erroQuando = ""; erro = ""; }} /></span>
          {#if erroQuando}<small id="mdQuandoErro" class="erro-campo">{erroQuando}</small>{/if}
        </div>
      </div>
      {#if meus?.conta}
        <div class="grupo">
          <span class="rot">Para a conta</span>
          <span class="conta"><Icone nome="banco" tam={16} traco={2} />{meus.conta}</span>
        </div>
      {/if}
      <button type="submit" class="ouro" disabled={enviando} aria-busy={enviando}><Icone nome="envelope" tam={17} traco={2.2} />Informar à tesouraria</button>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    </form>
  </Cartao>
{/snippet}

<div class="meus" class:cel={celular}>
  {#if !celular}
    <header class="cab-pag">
      <h1>Meus dízimos</h1>
      <p>{nome}{congregacao ? ` · ${congregacao}` : ""} · o que você deu e os recibos</p>
    </header>
  {/if}
  <div class="aviso-info" role="note">
    <Icone nome="ajudaQ" tam={17} traco={2} />
    <p><strong>O normal é entregar à tesouraria.</strong>
      {celular ? "Pelo Pix, a tesouraria também escreve o recibo de papel." : `Mesmo pelo Pix, a tesouraria${congregacao ? ` de ${congregacao}` : ""} escreve o recibo de papel no bloco e você recebe o número dele aqui.`}</p>
  </div>
  {#if celular}
    {@render lista()}
    {@render formulario()}
  {:else}
    <div class="colunas">{@render formulario()}{@render lista()}</div>
  {/if}
</div>

<style>
  .meus { display: flex; flex-direction: column; gap: 14px; }
  .cab-pag h1 { font-size: 24px; font-weight: 800; color: var(--sv-titulo); }
  .cab-pag p { margin-top: 4px; font-size: 14px; color: var(--sv-suave); }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 11px 14px; border-radius: 12px; border: 1px solid #C9D8FB; background: #EEF3FE; color: var(--sv-titulo); font-size: 13.5px; line-height: 1.5; }
  .aviso-info :global(svg) { color: #2952CC; margin-top: 1px; }
  .aviso-info strong { font-weight: 700; }
  .colunas { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: start; }
  .pix { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .pix li { display: flex; flex-direction: column; gap: 9px; padding: 12px 0; border-top: 1px solid var(--sv-linha); }
  .pix li:first-child { border-top: 0; padding-top: 0; }
  .pix li:last-child { padding-bottom: 0; }
  .pix strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .recibo { font-size: 12.5px; color: var(--sv-suave); }
  .naoconf { display: inline-flex; align-items: flex-start; gap: 6px; font-size: 13px; color: var(--sv-atr); font-weight: 600; }
  .naoconf :global(svg) { margin-top: 2px; }
  .form { display: flex; flex-direction: column; gap: 12px; }
  .dupla { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .grupo { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .grupo label, .rot { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .obr { color: var(--sv-atr); margin-left: 1px; }
  .caixa { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); color: var(--sv-suave); }
  .caixa:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  .caixa.invalida { border-color: var(--sv-atr); }
  .caixa input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; color: var(--sv-titulo); font: inherit; font-size: 15px; outline: none; padding: 0; }
  .pre { font-size: 15px; color: var(--sv-titulo); }
  .conta { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 8px 12px; border: 1px dashed var(--sv-campo-borda); border-radius: 10px; font-size: 14px; color: var(--sv-titulo); }
  .conta :global(svg) { color: var(--sv-suave); }
  .erro-campo { font-size: 12.5px; color: var(--sv-atr); font-weight: 600; }
  .ouro { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 42px; border: 0; border-radius: 10px; background: var(--sv-ouro); color: #0A2342; font: inherit; font-size: 14.5px; font-weight: 700; cursor: pointer; }
  .ouro:disabled { opacity: .7; cursor: progress; }
  .ouro:focus-visible { outline: 3px solid rgba(255, 184, 0, .45); outline-offset: 2px; }
  .erro { font-size: 13px; color: var(--sv-atr); font-weight: 600; }
  @media (max-width: 380px) { .dupla { grid-template-columns: 1fr; } }
</style>
