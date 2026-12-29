<!-- O quadro "Monte o seu gráfico" (parte 12, issue #128; rodada 20, "r20-relatorios", opção 3): 1. os números (em reais), até 4; 2. o jeito
     (barras, linhas, faixas); 3. o período (o mês, 6 meses, o ano); 4. por quem (a Geral: a Igreja toda, por área, por congregação; a área: ela
     toda ou por congregação; a congregação não tem). Por área ou por congregação, um número de cada vez (a caixinha vira escolha única). As contas
     estão em ../graficos.ts; quem chama guarda a montagem. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { JEITOS, marcarNumero, PERIODOS, podeMarcar, trocarPor } from "../graficos";
  import type { ChaveDoNumero, MontagemDoGrafico, PorDoGrafico } from "../tipos";

  interface Props {
    numeros: readonly { readonly chave: ChaveDoNumero; readonly rotulo: string }[];
    montagem: MontagemDoGrafico;
    opcoesPor: readonly { readonly chave: PorDoGrafico; readonly rotulo: string }[];
    celular: boolean;
    onmudar: (m: MontagemDoGrafico) => void;
  }
  let { numeros, montagem, opcoesPor, celular, onmudar }: Props = $props();

  const umSo = $derived(montagem.por !== "total");
  const nome = `numeros-${Math.random().toString(36).slice(2, 8)}`;
  /** a caixinha segue a montagem: o último marcado que não sai volta marcado na hora (sem mudança, o Svelte não mexe no elemento) */
  function mudarNumero(e: Event, chave: ChaveDoNumero): void {
    const novo = marcarNumero(montagem, chave);
    onmudar(novo);
    (e.currentTarget as HTMLInputElement).checked = novo.numeros.includes(chave);
  }
</script>

<section class="cartao montar" class:cel={celular} aria-label="Monte o seu gráfico">
  <h2>Monte o seu gráfico</h2>
  <fieldset>
    <legend>1. Os números (em reais)</legend>
    <!-- a caixinha e a escolha única são elementos diferentes: trocar o "por" monta de novo -->
    {#key umSo}
      {#each numeros as n (n.chave)}
        {@const marcado = montagem.numeros.includes(n.chave)}
        {@const pode = podeMarcar(montagem, n.chave)}
        <label class="marca" class:on={marcado} class:off={!pode}>
          <input type={umSo ? "radio" : "checkbox"} name={nome} checked={marcado} disabled={!pode} onchange={(e) => mudarNumero(e, n.chave)} />
          <span class="caixa" aria-hidden="true">{#if marcado}<Icone nome="check" tam={12} traco={3} />{/if}</span>
          <span class="rot">{n.rotulo}</span>
        </label>
      {/each}
    {/key}
  </fieldset>
  <div class="grupo" role="radiogroup" aria-label="2. O jeito">
    <span class="leg">2. O jeito</span>
    <div class="pilulas">
      {#each JEITOS as j (j.chave)}
        <button type="button" role="radio" aria-checked={montagem.jeito === j.chave} class:marcada={montagem.jeito === j.chave}
          onclick={() => onmudar({ ...montagem, jeito: j.chave })}>{j.rotulo}</button>
      {/each}
    </div>
  </div>
  <div class="grupo" role="radiogroup" aria-label="3. O período">
    <span class="leg">3. O período</span>
    <div class="pilulas">
      {#each PERIODOS as p (p.chave)}
        <button type="button" role="radio" aria-checked={montagem.periodo === p.chave} class:marcada={montagem.periodo === p.chave}
          onclick={() => onmudar({ ...montagem, periodo: p.chave })}>{p.rotulo}</button>
      {/each}
    </div>
  </div>
  {#if opcoesPor.length}
    <div class="grupo" role="radiogroup" aria-label="4. Por">
      <span class="leg">4. Por</span>
      <div class="pilulas">
        {#each opcoesPor as p (p.chave)}
          <button type="button" role="radio" aria-checked={montagem.por === p.chave} class:marcada={montagem.por === p.chave}
            onclick={() => onmudar(trocarPor(montagem, p.chave))}>{p.rotulo}</button>
        {/each}
      </div>
    </div>
  {/if}
</section>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .montar { padding: 12px 16px; display: flex; flex-direction: column; gap: 2px; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); line-height: 1.3; margin-bottom: 2px; }
  fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; min-width: 0; }
  legend, .leg { padding: 0; font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); }
  .marca { display: flex; align-items: center; gap: 9px; min-height: 27px; cursor: pointer; position: relative; }
  .cel .marca { min-height: 36px; }
  .marca input { position: absolute; opacity: 0; width: 18px; height: 18px; margin: 0; cursor: pointer; }
  .marca.off { cursor: not-allowed; opacity: .55; }
  .caixa { width: 18px; height: 18px; border-radius: 6px; flex: none; display: flex; align-items: center; justify-content: center; border: 1.5px solid var(--sv-campo-borda);
    color: var(--fin-forte-texto); }
  .marca.on .caixa { background: var(--fin-forte); border-color: var(--fin-forte); }
  .rot { flex: 1; min-width: 0; font-size: 13px; font-weight: 500; color: var(--sv-texto); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .marca.on .rot { font-weight: 700; color: var(--sv-titulo); }
  .marca input:focus-visible + .caixa { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .grupo { display: flex; flex-direction: column; gap: 5px; padding-top: 6px; }
  .pilulas { display: flex; gap: 6px; flex-wrap: wrap; }
  .pilulas button { height: 30px; padding: 0 12px; border-radius: 15px; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .cel .pilulas button { height: 34px; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .pilulas button:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
