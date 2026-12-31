<!-- O cartão de lançar à mão no livro de um centro de custo (o do r21-caixa, passo 3): entrada ou saída, o tipo, o valor, o dia, a descrição e a foto
     (obrigatória só na saída). Serve aos departamentos, ao tesouro e ao caixa da congregação, que só recebe entrada (#339): CARTOES, em
     ../departamentos.ts. O saldo anterior não pede de onde veio, e a tela avisa quando o centro já tem um; escrito em
     "Outra entrada", entra como saldo anterior, e a tela diz. Só a tela que deixa lançar o abre
     (soVeOFinanceiro), e o servidor confere tudo de novo. -->
<script lang="ts">
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Icone from "../../comum/Icone.svelte";
  import type { SaldoAnterior } from "../tipos";
  import { lerArquivo } from "../caixa";
  import { soValor } from "../lancamentos";
  import { avisoDoAnterior, botaoDoCartao, CARTOES, dicaDaFoto, lancarNoCentro, notaDoCartao, precisaDaFoto, rotuloDaDescricao, tipoQueVale, tituloDoCartao, VAI_COMO_ANTERIOR, type ConjuntoDoCartao,
    type RascunhoDoCartao, type TipoDoLancamento } from "../departamentos";

  interface Props { celular: boolean; conjunto: ConjuntoDoCartao; centro: { readonly id: number; readonly nome: string }; hoje: string; anterior: SaldoAnterior | null;
    rascunho: RascunhoDoCartao; onlancar: () => void | Promise<void>; /** o "Cancelar" (o cartão que abre sobre o extrato, no notebook) */ oncancelar?: () => void }
  let { celular, conjunto, centro, hoje, anterior, rascunho = $bindable(), onlancar, oncancelar }: Props = $props();

  const cfg = $derived(CARTOES[conjunto]);
  const descricao = $derived(rotuloDaDescricao(rascunho.tipo, rascunho.categoria));
  const vale = $derived(rascunho.tipo === "ENTRADA" ? tipoQueVale(rascunho.categoria, rascunho.descricao) : null);
  const viraAnterior = $derived(vale !== rascunho.categoria && vale === "ANTERIOR");
  const aviso = $derived(avisoDoAnterior(anterior, vale));
  let lendo = $state(false);
  let gravando = $state(false);
  let erro = $state("");

  function trocarTipo(t: TipoDoLancamento): void {
    rascunho.tipo = t;
    erro = "";
    if (t === "SAIDA") rascunho.categoria = null;
  }

  async function escolherArquivo(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    lendo = true;
    const r = await lerArquivo(f);
    lendo = false;
    if (typeof r === "string") { erro = r; return; }
    erro = "";
    rascunho.comprovante = r;
  }

  async function lancar(): Promise<void> {
    if (gravando || lendo) return;
    const { tipo, categoria, valor, dia, comprovante } = rascunho;
    const texto = descricao ? rascunho.descricao.trim() : "";
    if (tipo === "ENTRADA" && !categoria) { erro = "Escolha o tipo da entrada."; return; }
    if (!valor.trim()) { erro = tipo === "ENTRADA" ? "Digite o valor da entrada, como 300,00." : "Digite o valor da saída, como 120,00."; return; }
    if (descricao?.obrig && !texto) { erro = tipo === "SAIDA" ? "Diga o que foi pago (a nota ou o recibo)." : "Diga de onde veio a entrada."; return; }
    if (precisaDaFoto(tipo) && !comprovante) { erro = "Anexe a foto da nota ou do recibo."; return; }
    gravando = true;
    erro = "";
    const r = await lancarNoCentro(tipo, { centro: centro.id, dia, categoria, valor, descricao: texto, comprovante }, cfg.base);
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) erro = r.mensagem; else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    rascunho = { ...rascunho, categoria: null, valor: "", descricao: "", comprovante: null };
    await onlancar();
  }
</script>

<section class="cartao acao" class:cel={celular} aria-label="Lançar no livro">
  <div class="ac-cab"><h2>{tituloDoCartao(rascunho.tipo, centro.nome)}</h2></div>
  {#if cfg.tipos.length > 1}
    <div class="campo">
      <span class="rotulo" id="dp-tipo">É</span>
      <div class="pilulas" role="radiogroup" aria-labelledby="dp-tipo">
        {#each [["ENTRADA", "Uma entrada"], ["SAIDA", "Uma saída"]] as [v, t] (v)}
          <button type="button" role="radio" aria-checked={rascunho.tipo === v} class:marcada={rascunho.tipo === v} onclick={() => trocarTipo(v as TipoDoLancamento)}>{t}</button>
        {/each}
      </div>
    </div>
  {/if}
  {#if rascunho.tipo === "ENTRADA"}
    <div class="campo">
      <span class="rotulo" id="dp-cat">O tipo da entrada<span class="obrig" aria-hidden="true">*</span></span>
      <div class="pilulas" role="radiogroup" aria-labelledby="dp-cat">
        {#each cfg.categorias as x (x.chave)}
          <button type="button" role="radio" aria-checked={rascunho.categoria === x.chave} class:marcada={rascunho.categoria === x.chave}
            onclick={() => { rascunho.categoria = x.chave; erro = ""; }}>{x.nome}</button>
        {/each}
      </div>
    </div>
    {#if aviso && !viraAnterior}<p class="aviso" role="status">{aviso}</p>{/if}
  {/if}
  <div class="duas">
    <label class="campo"><span class="rotulo">Valor<span class="obrig" aria-hidden="true">*</span></span>
      <span class="valor"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14" value={rascunho.valor}
        oninput={(e) => { rascunho.valor = soValor(e.currentTarget.value); e.currentTarget.value = rascunho.valor; }} /></span>
    </label>
    <label class="campo"><span class="rotulo">Dia</span><input class="data" type="date" max={hoje} bind:value={rascunho.dia} /></label>
  </div>
  {#if descricao}
    <label class="campo"><span class="rotulo">{descricao.rotulo}{#if descricao.obrig}<span class="obrig" aria-hidden="true">*</span>{/if}</span>
      <input class="texto" type="text" maxlength="300" autocomplete="off" bind:value={rascunho.descricao}
        placeholder={rascunho.tipo === "SAIDA" ? cfg.exemploDaSaida : cfg.exemploDaEntrada} /></label>
    <!-- debaixo do campo, para nada pular acima enquanto a pessoa digita -->
    {#if viraAnterior}<p class="aviso" role="status">{VAI_COMO_ANTERIOR}{aviso ? ` ${aviso}` : ""}</p>{/if}
  {/if}
  <div class="campo">
    <span class="rotulo">{rascunho.tipo === "SAIDA" ? "Foto da nota ou do recibo" : "O comprovante"}{#if precisaDaFoto(rascunho.tipo)}<span class="obrig" aria-hidden="true">*</span>{/if}</span>
    <label class="arquivo">
      <Icone nome="camera" tam={16} traco={2} />
      <span class="nome" class:vazio={!rascunho.comprovante}>{lendo ? "lendo…" : rascunho.comprovante ? `${rascunho.comprovante.nome} · anexado` : dicaDaFoto(rascunho.tipo)}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="escondido" aria-label={rascunho.tipo === "SAIDA" ? "Foto da nota ou do recibo" : "O comprovante"}
        onchange={(e) => void escolherArquivo(e)} />
    </label>
  </div>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <button type="button" class="ouro" disabled={gravando} aria-busy={gravando} onclick={() => void lancar()}><Icone nome="check" tam={18} traco={2.2} />{botaoDoCartao(rascunho.tipo)}</button>
  {#if oncancelar}<button type="button" class="contorno" disabled={gravando} onclick={oncancelar}>Cancelar</button>{/if}
  <p class="nota">{notaDoCartao(conjunto, centro.nome)}</p>
</section>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; min-width: 0; }
  .acao { padding: 12px 16px; display: flex; flex-direction: column; gap: 9px; }
  .acao.cel { padding: 10px 13px; gap: 8px; }
  .ac-cab { display: flex; align-items: baseline; gap: 8px; }
  .ac-cab h2 { flex: 1; min-width: 0; }
  .campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .duas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  .pilulas { display: flex; gap: 8px; flex-wrap: wrap; }
  .pilulas button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  .valor { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); }
  .valor span { font-size: 14px; color: var(--sv-suave); }
  .valor input, .texto, .data { border: 0; background: transparent; font: inherit; font-size: 15px; color: var(--sv-titulo); min-width: 0; width: 100%; }
  .valor input { font-weight: 700; font-variant-numeric: tabular-nums; outline: none; }
  .texto, .data { height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); font-size: 14px; }
  .valor:focus-within, .texto:focus, .data:focus { outline: none; box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo);
    font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .arquivo:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo :global(svg) { color: var(--sv-suave); }
  .arquivo .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo .nome.vazio { color: var(--sv-suave); white-space: normal; line-height: 1.15; }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  button.ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; }
  button.ouro[disabled], .contorno[disabled] { opacity: .6; cursor: default; }
  .contorno { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13.5px;
    font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .erro { font-size: 13px; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .erro { color: #FCA5A5; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .aviso { font-size: 13px; line-height: 1.4; color: #8A5A00; background: #FFF4D1; border-radius: 10px; padding: 8px 12px; }
  :global(html[data-tema="escuro"]) .aviso { background: #3A2E0B; color: #FFE08A; }
  .pilulas button:focus-visible, button.ouro:focus-visible, .contorno:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
