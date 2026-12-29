<!-- "Blocos que já estão na congregação" (#316, 29/12/2026): os que as congregações já tinham quando o sistema começou, fora de sequência e alguns pela
     metade. Só a Tesouraria Geral que lança. Com os campos do "Registrar saída": a congregação, quem está com os blocos e uma linha para cada bloco:
     um recibo dele e, se já começou, o próximo em branco. O sistema acha a faixa ("60.151 a 60.200"), que é o que se confere com o papel; o número da
     capa não é pedido. Grava tudo ou nada, com o erro na linha dele. Ao lado, os blocos que ela já tem no sistema e o "Corrigir" (com o motivo),
     enquanto nenhum recibo foi lançado: o registro sai e os números voltam para as linhas. No celular, um quadro embaixo do outro. -->
<script lang="ts">
  import { pedir, qs, avisarFalha } from "../../../comum/api";
  import { dataBr, numero } from "../../../comum/formato";
  import Icone from "../../../comum/Icone.svelte";
  import Aviso from "../../../comum/Aviso.svelte";
  import Estado from "../../../comum/Estado.svelte";
  import { soVeOFinanceiro } from "../../estado.svelte";
  import { rotuloDaPessoa, textoFaixa } from "../../blocos";
  import { comecoDoBloco, conferirRecibos, corrigirJaEntregue, lerBlocosDaCongregacao, linhasParaMandar, MAX_BLOCOS_JUNTOS, registrarJaEntregues, type LinhaRecibo } from "../../jaEntregues";
  import type { BlocoDaCongregacao, CongregacaoSaida, LiderancaSaida } from "../../tipos";
  import Quadro from "../../partes/Quadro.svelte";
  import TituloLote from "./TituloLote.svelte";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const soVe = soVeOFinanceiro();
  const VAZIA: LinhaRecibo = { recibo: "", proximo: "" };

  let congregacoes = $state.raw<readonly CongregacaoSaida[]>([]);
  let congId = $state("");
  let lideranca = $state.raw<LiderancaSaida | null>(null);
  let pessoa = $state("");
  let outroNome = $state("");
  let linhas = $state.raw<readonly LinhaRecibo[]>([VAZIA]);
  let erros = $state({ cong: "", pessoa: "", linhas: "" });
  /** a recusa do servidor, na linha dela */
  let recusa = $state.raw<{ readonly linha: number; readonly mensagem: string } | null>(null);
  let gravando = $state(false);
  let feito = $state("");
  // os blocos que a congregação já tem no sistema, e o cartão da correção
  let tem = $state.raw<readonly BlocoDaCongregacao[] | null>(null);
  let erroTem = $state("");
  let corrigindo = $state<number | null>(null);
  let motivo = $state("");
  let erroMotivo = $state("");

  async function lerCongregacoes(): Promise<void> {
    const r = await pedir<{ congregacoes: readonly CongregacaoSaida[] }>("/financeiro/blocos/para-saida");
    if (r.ok) congregacoes = r.dados.congregacoes; else avisarFalha(r);
  }
  void lerCongregacoes();

  const congregacao = $derived(congregacoes.find((c) => String(c.id) === congId) ?? null);
  const conferidas = $derived(conferirRecibos(linhas));
  const prontas = $derived(conferidas.filter((c) => c.texto).length);

  async function lerTem(id: string): Promise<void> {
    const r = await lerBlocosDaCongregacao(id);
    if (id !== congId) return;   // outra congregação foi escolhida antes desta resposta chegar
    if (!r.ok) { if (!r.cancelado) erroTem = r.mensagem; return; }
    erroTem = "";
    tem = r.dados.blocos;
  }
  async function escolherCongregacao(): Promise<void> {
    const id = congId;
    lideranca = null; pessoa = ""; outroNome = ""; tem = null; erroTem = ""; feito = ""; recusa = null; erros.cong = "";
    fecharCorrecao();
    if (!id) return;
    void lerTem(id);
    const r = await pedir<LiderancaSaida>("/financeiro/blocos/para-saida" + qs({ congregacaoId: id }));
    if (id !== congId) return;
    if (r.ok) lideranca = { congregacao: r.dados.congregacao, pessoas: r.dados.pessoas }; else avisarFalha(r);
  }

  function mudar(i: number, campo: keyof LinhaRecibo, v: string): void {
    linhas = linhas.map((x, k) => (k === i ? { ...x, [campo]: v } : x));
    recusa = null; feito = ""; erros.linhas = "";
  }
  const tirar = (i: number): void => { linhas = linhas.length > 1 ? linhas.filter((_, k) => k !== i) : [VAZIA]; recusa = null; };

  async function registrar(): Promise<void> {
    if (gravando || soVe) return;
    const e = { cong: "", pessoa: "", linhas: "" };
    if (!congId) e.cong = "Escolha a congregação.";
    const p = pessoa.startsWith("p") ? lideranca?.pessoas[Number(pessoa.slice(1))] : undefined;
    const quem = pessoa === "outra" ? (outroNome.trim() ? { nome: outroNome.trim() } : null) : p ? (p.membroId ? { membroId: p.membroId } : { nome: p.nome }) : null;
    if (!quem) e.pessoa = pessoa === "outra" ? "Escreva o nome de quem está com os blocos." : "Escolha quem está com os blocos.";
    // a linha que não fecha: o próximo em branco sem o recibo, ou o número pela metade
    const torta = linhas.findIndex((l, i) => (l.recibo.trim() || l.proximo.trim()) && !conferidas[i]?.texto);
    const semErro = torta >= 0 && !conferidas[torta]?.erro;
    if (!prontas && torta < 0) e.linhas = "Informe um recibo de cada bloco.";
    erros = e;
    recusa = semErro ? { linha: torta, mensagem: linhas[torta]?.recibo.trim() ? "Confira o número do próximo recibo em branco." : "Informe um recibo deste bloco." } : null;
    if (e.cong || e.pessoa || e.linhas || torta >= 0 || !quem) return;
    const m = linhasParaMandar(linhas);
    gravando = true;
    const r = await registrarJaEntregues(Number(congId), quem, m.linhas);
    gravando = false;
    if (!r.ok) {
      const linha = (r.corpo as { linha?: unknown } | null)?.linha;
      if (typeof linha === "number") recusa = { linha: m.posicoes[linha] ?? 0, mensagem: r.mensagem };
      else if (!r.cancelado) erros.linhas = r.mensagem;
      return;
    }
    feito = r.dados.mensagem;
    linhas = [VAZIA];
    await lerTem(congId);
  }

  const abrirCorrecao = (id: number): void => { corrigindo = id; motivo = ""; erroMotivo = ""; };
  function fecharCorrecao(): void { corrigindo = null; motivo = ""; erroMotivo = ""; }
  async function corrigir(b: BlocoDaCongregacao): Promise<void> {
    if (gravando || soVe) return;
    if (!motivo.trim()) { erroMotivo = "Escreva o motivo da correção."; return; }
    gravando = true;
    const r = await corrigirJaEntregue(b.id, motivo.trim());
    gravando = false;
    if (!r.ok) { if (!r.cancelado) erroMotivo = r.mensagem; return; }
    fecharCorrecao();
    feito = r.dados.mensagem;
    recusa = null;
    // os números voltam para as linhas, prontos para acertar
    const linha = { recibo: numero(b.primeiraFolha), proximo: b.inicio > b.primeiraFolha ? numero(b.inicio) : "" };
    linhas = [...linhas.filter((l) => l.recibo.trim() || l.proximo.trim()), linha].slice(-MAX_BLOCOS_JUNTOS);
    await lerTem(congId);
  }
</script>

{#snippet erro(texto: string)}
  {#if texto}<span class="erro-campo" role="alert">{texto}</span>{/if}
{/snippet}

{#snippet linha(l: LinhaRecibo, i: number)}
  {@const c = conferidas[i]}
  {@const erroDaLinha = recusa?.linha === i ? recusa.mensagem : (c?.erro ?? "")}
  <div class="linha" role="group" aria-label="Bloco {i + 1}">
    <div class="par">
      <label class="campo">
        <span class="rot">Um recibo do bloco<span class="obr" aria-hidden="true">*</span></span>
        <span class="caixa" class:invalido={!!erroDaLinha}><Icone nome="recibo" tam={15} traco={2} /><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" required
          placeholder="60.151" value={l.recibo} oninput={(e) => mudar(i, "recibo", e.currentTarget.value)} aria-invalid={erroDaLinha ? true : undefined} /></span>
      </label>
      <label class="campo">
        <span class="rot">{celular ? "O próximo em branco" : "Se já começou, o próximo em branco"}</span>
        <span class="caixa"><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" placeholder={celular ? "se já começou" : "vazio: o bloco inteiro"} value={l.proximo}
          oninput={(e) => mudar(i, "proximo", e.currentTarget.value)} /></span>
      </label>
      <button type="button" class="tirar" aria-label="Tirar o bloco {i + 1}" disabled={linhas.length === 1 && !l.recibo && !l.proximo} onclick={() => tirar(i)}><Icone nome="fechar" tam={16} traco={2.2} /></button>
    </div>
    {#if erroDaLinha}
      <div class="caixa-bloco erro" role="alert">{erroDaLinha}</div>
    {:else if c?.faixa && c.texto}
      <div class="caixa-bloco" aria-live="polite"><strong>{textoFaixa(c.faixa)}</strong> · {c.texto}</div>
    {/if}
  </div>
{/snippet}

{#snippet form()}
  <Quadro titulo="Os blocos que estão com ela" nota="pelo número do recibo, em qualquer ordem" {celular}>
    <div class="dois-campos">
      <label class="campo">
        <span class="rot">Congregação<span class="obr" aria-hidden="true">*</span></span>
        <span class="caixa" class:invalido={!!erros.cong}>
          <select bind:value={congId} onchange={() => void escolherCongregacao()} aria-invalid={erros.cong ? true : undefined}>
            <option value="">Escolha</option>
            {#each congregacoes as c (c.id)}<option value={String(c.id)}>{c.nome}</option>{/each}
          </select>
          <span class="seta" aria-hidden="true">▾</span>
        </span>
        {@render erro(erros.cong)}
      </label>
      <label class="campo">
        <span class="rot">Quem está com os blocos<span class="obr" aria-hidden="true">*</span></span>
        <span class="caixa" class:invalido={!!erros.pessoa}>
          <select bind:value={pessoa} disabled={!lideranca} onchange={() => (erros.pessoa = "")} aria-invalid={erros.pessoa ? true : undefined}>
            <option value="">{lideranca ? "Escolha" : "primeiro, a congregação"}</option>
            {#if lideranca}
              {#each lideranca.pessoas as p, i (i)}<option value={`p${i}`}>{rotuloDaPessoa(p, lideranca.congregacao.nome)}</option>{/each}
              <option value="outra">Outra pessoa (escrever o nome)</option>
            {/if}
          </select>
          <span class="seta" aria-hidden="true">▾</span>
        </span>
        {#if pessoa !== "outra"}{@render erro(erros.pessoa)}{/if}
      </label>
    </div>
    {#if pessoa === "outra"}
      <label class="campo">
        <span class="rot">Nome de quem está com os blocos</span>
        <span class="caixa" class:invalido={!!erros.pessoa}><input type="text" autocomplete="off" maxlength="200" bind:value={outroNome} oninput={() => (erros.pessoa = "")} /></span>
        {@render erro(erros.pessoa)}
      </label>
    {/if}
    <p class="nota">Pegue cada bloco na mão e digite o número de qualquer recibo dele. O sistema mostra do primeiro ao último, para você conferir com o papel. O número da capa não entra.</p>
    {#each linhas as l, i (i)}{@render linha(l, i)}{/each}
    {#if linhas.length < MAX_BLOCOS_JUNTOS}<button type="button" class="link" onclick={() => (linhas = [...linhas, VAZIA])}>+ outro bloco</button>{/if}
    {@render erro(erros.linhas)}
    <div class="fim">
      <button type="button" class="ouro" disabled={gravando || soVe} aria-busy={gravando} onclick={() => void registrar()}><Icone nome="check" tam={18} traco={2.2} />{prontas > 1 ? `Registrar os ${prontas} blocos` : "Registrar o bloco"}</button>
    </div>
  </Quadro>
{/snippet}

{#snippet lado()}
  <Quadro titulo={congregacao ? `No sistema, com ${congregacao.nome}` : "No sistema, com a congregação"} {celular}>
    {#if !congId}
      <p class="nota">Escolha a congregação para ver os blocos que já estão registrados com ela.</p>
    {:else if erroTem}
      <Estado tipo="erro" texto={erroTem} ontentar={() => void lerTem(congId)} />
    {:else if !tem}
      <Estado tipo="carregando" linhas={2} />
    {:else if !tem.length}
      <p class="nota">Nenhum bloco registrado com ela ainda.</p>
    {:else}
      <ul class="tem">
        {#each tem as b (b.id)}
          <li>
            <div class="l1"><strong>{textoFaixa(b)}</strong>{#if b.corrigivel && !soVe && corrigindo !== b.id}<button type="button" class="link" onclick={() => abrirCorrecao(b.id)}>Corrigir</button>{/if}</div>
            <div class="l2">{b.jaEstava ? comecoDoBloco(b, b.inicio) : `entregue em ${dataBr(b.entregueEm)}`} · com {b.pessoa}</div>
            {#if b.jaEstava && !b.corrigivel}<div class="l2">já tem recibo no sistema: não se corrige mais</div>{/if}
            {#if corrigindo === b.id}
              <div class="cartao-motivo">
                <span class="rot">Corrigir o bloco {textoFaixa(b)}?</span>
                <p class="nota">O registro sai e os números voltam para as linhas, para você acertar e registrar de novo.</p>
                <label class="campo"><span class="rot">Motivo<span class="obr" aria-hidden="true">*</span></span>
                  <span class="caixa" class:invalido={!!erroMotivo}><input type="text" autocomplete="off" maxlength="300" placeholder="o que estava errado" bind:value={motivo} oninput={() => (erroMotivo = "")} /></span></label>
                {@render erro(erroMotivo)}
                <div class="acoes-motivo">
                  <button type="button" class="link" onclick={fecharCorrecao}>Cancelar</button>
                  <button type="button" class="perigo" disabled={gravando} aria-busy={gravando} onclick={() => void corrigir(b)}>Tirar e corrigir</button>
                </div>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </Quadro>
{/snippet}

<div class="pagina" class:cel={celular}>
  <TituloLote titulo="Blocos que já estão na congregação" tituloCelular="Blocos na congregação" {celular} />
  {#if feito}<Aviso tom="ok"><strong>{feito}</strong></Aviso>{/if}
  {#if celular}
    {@render form()}
    {@render lado()}
  {:else}
    <div class="dois">{@render form()}{@render lado()}</div>
  {/if}
</div>

<style>
  .pagina { display: flex; flex-direction: column; gap: 12px; min-width: 0; --verm: #B91C1C; --caixa-erro: #FDE4E4; }
  :global(html[data-tema="escuro"]) .pagina { --verm: #FCA5A5; --caixa-erro: #3A1414; }
  .pagina.cel { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }

  /* os campos e a caixa do bloco: os do "Registrar saída" */
  .dois-campos { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 10px; align-items: start; }
  .cel .dois-campos { grid-template-columns: minmax(0, 1fr); }
  .campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .obr { color: var(--verm); }
  .caixa {
    position: relative; min-height: 40px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); display: flex; align-items: center; gap: 8px;
    padding: 0 11px; font-size: 13.5px; color: var(--sv-texto); min-width: 0;
  }
  .caixa :global(svg) { color: var(--sv-suave); flex: none; }
  .caixa:focus-within { border-color: var(--sv-mod); }
  .caixa.invalido { border: 1.5px solid var(--verm); padding: 0 10.5px; }
  .caixa input, .caixa select {
    flex: 1; min-width: 0; height: 38px; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; padding: 0; margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .caixa input::placeholder { color: var(--sv-suave); opacity: 1; }
  .caixa select { appearance: none; cursor: pointer; padding-right: 18px; text-overflow: ellipsis; }
  .caixa select:disabled { color: var(--sv-suave); cursor: default; }
  .caixa select option { color: var(--sv-texto); background: var(--sv-sup); }
  .caixa .seta { position: absolute; right: 12px; font-size: 11px; color: var(--sv-texto); pointer-events: none; }
  .caixa:has(select:disabled) .seta { display: none; }
  .erro-campo { font-size: 12px; font-weight: 600; line-height: 1.35; color: var(--verm); }
  .nota { font-size: 12px; line-height: 1.4; color: var(--sv-suave); }

  /* uma linha para cada bloco: os dois números, o X e a faixa achada */
  .linha { display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid var(--sv-linha); }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 32px; gap: 10px; align-items: end; }
  .cel .par { gap: 8px; }
  .tirar { width: 32px; height: 40px; border: 0; border-radius: 8px; background: transparent; color: var(--sv-suave); display: flex; align-items: center; justify-content: center; padding: 0; }
  .tirar:disabled { opacity: .35; cursor: default; }
  .caixa-bloco { padding: 9px 12px; border-radius: 11px; background: var(--sv-mod-fundo); font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .caixa-bloco strong { font-size: 14.5px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .caixa-bloco.erro { background: var(--caixa-erro); border: 1px solid var(--verm); }

  .link { align-self: flex-start; border: 0; background: transparent; padding: 4px 0; font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .cel .link { padding: 8px 0; }
  .fim { display: flex; justify-content: flex-end; }
  .ouro {
    height: 40px; padding: 0 16px; border-radius: 10px; border: 0; background: #FFB800; color: #0A2342; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    font-size: 14px; font-weight: 700; white-space: nowrap; transition: transform .12s ease, box-shadow .15s ease;
  }
  .cel .fim { display: block; }
  .cel .ouro { width: 100%; height: 44px; }
  .ouro:active:not(:disabled) { transform: scale(.97); }
  .ouro:disabled { opacity: .6; cursor: default; }
  @media (hover: hover) { .ouro:hover:not(:disabled) { box-shadow: 0 2px 6px rgba(10, 35, 66, .18); } }
  .ouro:focus-visible, .link:focus-visible, .tirar:focus-visible, .perigo:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }

  /* os blocos que ela já tem no sistema, e o cartão da correção (o de lancamentos/Digitais) */
  .tem { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .tem li { display: flex; flex-direction: column; gap: 2px; padding: 8px 0; }
  .tem li + li { border-top: 1px solid var(--sv-linha); }
  .l1 { display: flex; align-items: center; gap: 8px; }
  .l1 strong { flex: 1; min-width: 0; font-size: 14px; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .l2 { font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .cartao-motivo { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--sv-borda); background: var(--sv-fundo); margin-top: 4px; }
  .acoes-motivo { display: flex; justify-content: flex-end; align-items: center; gap: 14px; }
  .acoes-motivo .link { align-self: center; }
  .perigo { height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid #B91C1C; background: var(--sv-sup); color: #B91C1C; font-weight: 700; font-size: 13.5px; }
  .cel .perigo { height: 44px; }
  :global(html[data-tema="escuro"]) .perigo { border-color: #FCA5A5; color: #FCA5A5; }
  .perigo:disabled { opacity: .6; cursor: default; }
</style>
