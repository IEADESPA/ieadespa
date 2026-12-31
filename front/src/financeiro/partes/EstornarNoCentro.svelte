<!-- O cartão do motivo: estornar uma entrada ou uma saída do livro de um centro de custo (os departamentos, o tesouro ou o caixa da congregação, #339).
     Mostra a linha, o que o estorno faz no livro, avisa se o saldo fica negativo (sem travar) e pede o motivo. Só a tela que deixa lançar o abre; o servidor confere tudo de novo. -->
<script lang="ts">
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import type { LinhaLivroCentro } from "../tipos";
  import { avisoDoEstorno, CARTOES, estornarNoCentro, linhaParaEstornar, tomDoValor, type ConjuntoDoCartao } from "../departamentos";

  interface Props { celular: boolean; conjunto: ConjuntoDoCartao; nome: string; linha: Pick<LinhaLivroCentro, "id" | "dia" | "tipo" | "titulo" | "sub" | "valor">;
    /** o saldo do centro agora */ saldo: number;
    onestornar: () => void | Promise<void>; /** a linha mudou no servidor (já estornada, a nota travada): ler o livro de novo */ onmudou: () => void | Promise<void>; oncancelar: () => void }
  let { celular, conjunto, nome, linha, saldo, onestornar, onmudou, oncancelar }: Props = $props();

  const l = $derived(linhaParaEstornar(linha));
  const aviso = $derived(avisoDoEstorno(saldo, linha.valor));
  let motivo = $state("");
  let gravando = $state(false);
  let erro = $state("");
  // outra linha escolhida com o cartão aberto: o motivo recomeça
  $effect.pre(() => { void linha.id; motivo = ""; erro = ""; });

  async function estornar(): Promise<void> {
    if (gravando) return;
    if (!motivo.trim()) { erro = "Diga o motivo do estorno."; return; }
    gravando = true;
    erro = "";
    const r = await estornarNoCentro(linha.id, motivo.trim(), CARTOES[conjunto].base);
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erro = r.mensagem; if (r.status === 409) await onmudou(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    await onestornar();
  }
</script>

<section class="cartao acao" class:cel={celular} aria-label="Estornar">
  <div class="ac-cab"><h2>Estornar</h2>{#if !celular}<span>{nome}</span>{/if}</div>
  <div class="esta"><span class="oq"><span class="t">{l.titulo}</span><span class="s">{l.sub}</span></span><strong class="val {tomDoValor(linha.valor, linha.tipo)}">{l.valor}</strong></div>
  <p class="volta">{l.volta}</p>
  {#if aviso}<p class="aviso" role="status">{aviso}</p>{/if}
  <label class="campo"><span class="rotulo">O motivo<span class="obrig" aria-hidden="true">*</span></span>
    <textarea rows="3" maxlength="300" bind:value={motivo} placeholder={CARTOES[conjunto].exemploDoMotivo}></textarea></label>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <div class="botoes">
    <button type="button" class="contorno verm-b" disabled={gravando} aria-busy={gravando} onclick={() => void estornar()}>Estornar com o motivo</button>
    <button type="button" class="contorno" disabled={gravando} onclick={oncancelar}>Cancelar</button>
  </div>
  <p class="nota">Nada se apaga: a linha fica, riscada, e o estorno entra hoje, com o motivo, na trilha.</p>
</section>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; min-width: 0; }
  .acao { padding: 12px 16px; display: flex; flex-direction: column; gap: 9px; }
  .acao.cel { padding: 10px 13px; gap: 8px; }
  .ac-cab { display: flex; align-items: baseline; gap: 8px; }
  .ac-cab h2 { flex: 1; min-width: 0; }
  .ac-cab span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  textarea:focus { outline: none; box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  textarea { font: inherit; font-size: 14px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); color: var(--sv-titulo); resize: vertical; }
  .contorno[disabled] { opacity: .6; cursor: default; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13.5px;
    font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .verm-b { border-color: #B91C1C; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .verm-b { border-color: #FCA5A5; color: #FCA5A5; }
  .botoes { display: flex; gap: 8px; flex-wrap: wrap; }
  .botoes .contorno { flex: 1 1 auto; white-space: nowrap; }
  .esta { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 12px; background: var(--sv-fundo); }
  .volta { font-size: 13px; font-weight: 700; color: var(--sv-titulo); }
  .aviso { font-size: 13px; line-height: 1.4; color: #8A5A00; background: #FFF4D1; border-radius: 10px; padding: 8px 12px; }
  :global(html[data-tema="escuro"]) .aviso { background: #3A2E0B; color: #FFE08A; }
  .erro { font-size: 13px; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .erro { color: #FCA5A5; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .oq { min-width: 0; line-height: 1.3; display: flex; flex-direction: column; flex: 1; }
  .oq .t { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; }
  .val.entra { color: #166534; }
  .val.sai { color: #B91C1C; }
  :global(html[data-tema="escuro"]) .val.entra { color: #86EFAC; }
  :global(html[data-tema="escuro"]) .val.sai { color: #FCA5A5; }
  .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
