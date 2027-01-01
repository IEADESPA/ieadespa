<!-- OS CAMPOS DE COMPLETAR A FICHA (r28): a situação e como e quando a pessoa entrou. Os mesmos em "Completar o arrolamento" (Membros) e em "Preencher o cargo"
     (Estrutura, #325). Sem caixa em volta: quem usa dá o espaço. As regras em arrolamento.ts; o servidor confere tudo de novo (api/shared/arrolamento.js). -->
<script lang="ts">
  import Escolha from "./Escolha.svelte";
  import Icone from "./Icone.svelte";
  import { FORMAS, SITUACOES, type CampoComErro, type FormCompletar } from "./arrolamento";

  interface Props {
    form: FormCompletar;
    erroCampo: { campo: CampoComErro; mensagem: string } | null;
    /** AAAA-MM-DD: a entrada não passa de hoje */
    hoje: string;
    /** as opções uma embaixo da outra (o celular e o quadro estreito) */
    empilhado: boolean;
    ontrocar: (form: FormCompletar) => void;
  }
  let { form, erroCampo, hoje, empilhado, ontrocar }: Props = $props();

  let entrada: HTMLInputElement | undefined = $state();
  const erroDe = (c: CampoComErro): string => (erroCampo?.campo === c ? erroCampo.mensagem : "");
  function abrirCalendario() { try { entrada?.showPicker(); } catch { entrada?.focus(); } }
</script>

<div class="grupo">
  <span class="rot" id="rot-sit">Situação<span class="obr" aria-hidden="true">*</span></span>
  <div class="ops" class:col={empilhado} role="radiogroup" aria-labelledby="rot-sit">
    {#each SITUACOES as s (s.valor)}
      <button type="button" class="op" class:sel={form.situacao === s.valor} role="radio" aria-checked={form.situacao === s.valor} onclick={() => ontrocar({ ...form, situacao: s.valor })}>
        <span class="radio" class:on={form.situacao === s.valor} aria-hidden="true"></span>
        <span class="op-t"><strong>{s.rotulo}</strong><small>{s.sub}</small></span>
      </button>
    {/each}
  </div>
  {#if erroDe("situacao")}<small class="erro">{erroDe("situacao")}</small>{/if}
</div>
{#if form.situacao !== "CONGREGADO"}
  <div class="dois" class:col={empilhado}>
    <div class="grupo">
      <span class="rot">Como entrou<span class="obr" aria-hidden="true">*</span></span>
      <Escolha rotulo="Escolha" estilo="campo" larga valor={form.formaAdmissao || null} opcoes={FORMAS} onescolher={(v) => ontrocar({ ...form, formaAdmissao: v ?? "" })} />
      {#if erroDe("forma")}<small class="erro">{erroDe("forma")}</small>{/if}
    </div>
    <div class="grupo">
      <label class="rot" for="quando">Quando entrou<span class="obr" aria-hidden="true">*</span></label>
      <div class="data" class:invalida={!!erroDe("data")}>
        <button type="button" class="cal" aria-label="Abrir o calendário" tabindex="-1" onclick={abrirCalendario}><Icone nome="calendario" tam={16} traco={2} /></button>
        <input id="quando" bind:this={entrada} type="date" min="1900-01-01" max={hoje} value={form.dataAdmissao} required aria-invalid={erroDe("data") ? true : undefined}
          oninput={(e) => ontrocar({ ...form, dataAdmissao: e.currentTarget.value })} />
      </div>
      {#if erroDe("data")}<small class="erro">{erroDe("data")}</small>{/if}
    </div>
  </div>
{/if}

<style>
  .grupo { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .rot { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .obr { color: var(--sv-atr); margin-left: 1px; }
  .erro { font-size: 12.5px; color: var(--sv-atr); font-weight: 600; }
  .ops { display: flex; gap: 8px; }
  .ops.col { flex-direction: column; }
  .op { flex: 1; min-width: 0; display: flex; align-items: flex-start; gap: 9px; padding: 9px 12px; border-radius: 11px; border: 1px solid var(--sv-borda); background: var(--sv-sup); text-align: left; cursor: pointer; }
  .op.sel { border: 2px solid var(--sv-ouro); background: #FFF8E1; padding: 8px 11px; }
  :global(html[data-tema="escuro"]) .op.sel { background: #3A2E0B; }
  .radio { width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--sv-campo-borda); flex: none; margin-top: 1px; box-sizing: border-box; }
  .radio.on { border: 5px solid var(--sv-titulo); }
  :global(html[data-tema="escuro"]) .radio.on { border-color: var(--sv-ouro); }
  .op-t { min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .op-t strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .op-t small { font-size: 12.5px; color: var(--sv-suave); }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .dois.col { grid-template-columns: 1fr; gap: 14px; }
  .data { display: flex; align-items: center; height: 46px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); }
  .data:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  .data.invalida { border-color: var(--sv-atr); }
  .cal { border: 0; background: transparent; color: var(--sv-suave); padding: 0 4px 0 14px; height: 100%; display: flex; align-items: center; cursor: pointer; }
  .data input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; color: var(--sv-titulo); font: inherit; font-size: 16px; padding: 0 14px 0 6px; color-scheme: light; }
  :global(html[data-tema="escuro"]) .data input { color-scheme: dark; }
  .data input:focus { outline: none; }
  .data input::-webkit-calendar-picker-indicator { display: none; }
</style>
