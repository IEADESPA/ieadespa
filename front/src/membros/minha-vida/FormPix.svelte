<!-- "Informar um dízimo dado por Pix" (FASE 10, Financeiro: o formulário aprovado na rodada 22, "r22-dizimo-digital", sem mudança; desde a parte 11a,
     #134, mora na página do Pix de "Minhas contribuições", rodada 37, "r37-contribuicoes"). O aviso azul dentro do cartão (r37), o valor e o dia e a
     hora do Pix (já com a hora de agora), a conta (do servidor) e "Informar à tesouraria". Quem deu e a congregação vêm da sessão e do cadastro (a rota
     meu-dizimo-digital confere que a matrícula é a da sessão). -->
<script lang="ts">
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Icone from "../../comum/Icone.svelte";
  import { avisoDoPix } from "./contribuicoes";
  import { agoraBrasilia, informarPix, lerPixEm, textoDoPix, valorParaEnviar } from "./meusDizimos";

  interface Props { celular: boolean; conta: string | null; oninformado: () => void }
  let { celular, conta, oninformado }: Props = $props();

  const mat = ponte().sessao().matricula;
  let valor = $state("");
  let quando = $state(textoDoPix(agoraBrasilia()));
  let erroValor = $state("");
  let erroQuando = $state("");
  let erro = $state("");
  let enviando = $state(false);
  let campoValor = $state<HTMLInputElement | null>(null);
  let campoQuando = $state<HTMLInputElement | null>(null);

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
    oninformado();
  }
</script>

<section class="cartao" class:cel={celular} aria-labelledby="fpTitulo">
  <h2 id="fpTitulo">Informar um dízimo dado por Pix</h2>
  <div class="aviso" role="note"><Icone nome="ajudaQ" tam={18} traco={2} /><p>{avisoDoPix(celular)}</p></div>
  <form class="form" novalidate onsubmit={(e) => { e.preventDefault(); void informar(); }}>
    <div class="dupla">
      <div class="grupo">
        <label for="fpValor">Valor<span class="obr" aria-hidden="true">*</span></label>
        <span class="caixa" class:invalida={!!erroValor}><span class="pre">R$</span>
          <input id="fpValor" bind:this={campoValor} value={valor} inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14" required
            aria-invalid={erroValor ? true : undefined} aria-describedby={erroValor ? "fpValorErro" : undefined}
            oninput={(e) => { valor = (e.currentTarget as HTMLInputElement).value; erroValor = ""; erro = ""; }} /></span>
        {#if erroValor}<small id="fpValorErro" class="erro-campo">{erroValor}</small>{/if}
      </div>
      <div class="grupo">
        <label for="fpQuando">Dia e hora do Pix<span class="obr" aria-hidden="true">*</span></label>
        <span class="caixa" class:invalida={!!erroQuando}><Icone nome="calendario" tam={16} traco={2} />
          <input id="fpQuando" bind:this={campoQuando} value={quando} autocomplete="off" placeholder="18/11, 21h12" maxlength="22" required
            aria-invalid={erroQuando ? true : undefined} aria-describedby={erroQuando ? "fpQuandoErro" : undefined}
            oninput={(e) => { quando = (e.currentTarget as HTMLInputElement).value; erroQuando = ""; erro = ""; }} /></span>
        {#if erroQuando}<small id="fpQuandoErro" class="erro-campo">{erroQuando}</small>{/if}
      </div>
    </div>
    {#if conta}
      <div class="grupo">
        <span class="rot">Para a conta</span>
        <span class="conta"><Icone nome="banco" tam={16} traco={2} />{conta}</span>
      </div>
    {/if}
    <button type="submit" class="ouro" disabled={enviando} aria-busy={enviando}><Icone nome="check" tam={18} traco={2.2} />Informar à tesouraria</button>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  </form>
</section>

<style>
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 11px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .cartao.cel { padding: 8px 12px; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); line-height: 1.6; }
  .aviso { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: #EEF4FF; border: 1px solid #C7D7FB; font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .aviso :global(svg) { color: #2952CC; }
  :global(html[data-tema="escuro"]) .aviso { background: #13294A; border-color: #2B4A7A; }
  .aviso p { flex: 1; margin: 0; }
  .form { display: flex; flex-direction: column; gap: 6px; }
  .dupla { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .grupo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .grupo label, .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .obr { color: var(--sv-atr); margin-left: 1px; }
  .caixa { display: flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); color: var(--sv-suave); }
  .caixa:focus-within { border: 2px solid var(--sv-ouro); padding: 0 10px; }
  .caixa.invalida { border-color: var(--sv-atr); }
  .caixa input { flex: 1; min-width: 0; height: 36px; border: 0; background: transparent; color: var(--sv-texto); font: inherit; font-size: 13.5px; outline: none; padding: 0; }
  .pre { font-size: 13.5px; color: var(--sv-texto); }
  .conta { display: flex; align-items: center; gap: 8px; min-height: 38px; padding: 6px 11px; border: 1px dashed var(--sv-campo-borda); border-radius: 9px; font-size: 13.5px; color: var(--sv-titulo); }
  .conta :global(svg) { color: var(--sv-suave); }
  .erro-campo { font-size: 12px; color: var(--sv-atr); font-weight: 600; }
  .ouro { display: flex; align-items: center; justify-content: center; gap: 8px; height: 42px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font: inherit;
    font-size: 14px; font-weight: 700; cursor: pointer; }
  .cel .ouro { height: 44px; }
  .ouro:disabled { opacity: .7; cursor: progress; }
  .ouro:focus-visible { outline: 3px solid rgba(255, 184, 0, .45); outline-offset: 2px; }
  .erro { font-size: 13px; color: var(--sv-atr); font-weight: 600; margin: 0; }
  @media (max-width: 340px) { .dupla { grid-template-columns: 1fr; } }
</style>
