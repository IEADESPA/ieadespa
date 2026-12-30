<!-- A chegada do lote da gráfica com os números pulados (#155; rodada 28, "r28-lote-chegada", a chegada, aprovada sem mudança). A Tesouraria
     Geral confere a 1ª e a última folha de cada pacote e digita o que veio de verdade, uma faixa para cada sequência. À direita, o que o sistema
     vê: a régua (o que veio em verde, o fora do pedido em azul, os pulados em vermelho), a conta dos blocos criados e o botão. Só os blocos que
     vieram são criados; os pulados não existem. Nada vem preenchido (I1 do portão de 11/12/2026): o botão só liga depois de digitar. A trava do
     pedido (decisão dele de 11/12/2026) avisa antes de salvar, com o texto do servidor: nada antes do pedido nem acima do tanto pedido, fora dele só
     o que continua logo depois, e a data antes do cadastro do lote. Os números que a gráfica pulou numa chegada anterior entram depois, na chegada
     marcada de novo no mesmo lote (a nota (2) da r28). No celular (#163, a regra dele de 11/12/2026: toda função do notebook vai ao celular), a
     mesma chegada, um cartão embaixo do outro: a data e quem recebeu empilhados, a conta e onde começa o próximo lote; só o aviso amarelo fica no
     notebook (o sistema avisa do mesmo jeito antes de salvar). -->
<script lang="ts">
  import { numero } from "../../../comum/formato";
  import { ponte } from "../../../comum/ponte";
  import Icone from "../../../comum/Icone.svelte";
  import Aviso from "../../../comum/Aviso.svelte";
  import Estado from "../../../comum/Estado.svelte";
  import { ir, soVeOFinanceiro } from "../../estado.svelte";
  import { hojeBrasilia } from "../../blocos";
  import {
    avisoDosPulados, blocoDe, blocosNovos, conferirFaixas, cruzamentoDasFaixas, erroDaData, FAIXA_VAZIA, lerLote, lerLotes, marcarChegada, proximaFolhaCom,
    travaDaChegada, trechosDaRegua, type LinhaFaixa
  } from "../../lotes";
  import type { DetalheLote, Faixa, ListaLotes } from "../../tipos";
  import Quadro from "../../partes/Quadro.svelte";
  import Conta, { type LinhaConta } from "../repasses/Conta.svelte";
  import TituloLote from "./TituloLote.svelte";
  import Regua from "./Regua.svelte";

  interface Props { id: number; celular: boolean }
  let { id, celular }: Props = $props();

  const soVe = soVeOFinanceiro();
  const quem = ponte().sessao().nome;
  const MAX_LINHAS = 10;
  let detalhe = $state.raw<DetalheLote | null>(null);
  let lista = $state.raw<ListaLotes | null>(null);
  let erroLeitura = $state("");
  let linhas = $state<LinhaFaixa[]>([{ de: "", ate: "" }]);
  let data = $state(hojeBrasilia());
  let gravando = $state(false);
  let erroServidor = $state("");

  async function carregar(): Promise<void> {
    const [d, l] = await Promise.all([lerLote(id), lerLotes()]);
    if (!d.ok) { if (!d.cancelado) erroLeitura = d.mensagem; return; }
    if (!l.ok) { if (!l.cancelado) erroLeitura = l.mensagem; return; }
    erroLeitura = "";
    detalhe = d.dados;
    lista = l.dados;
  }
  void carregar();

  const lote = $derived(detalhe?.lote ?? null);
  const pedido = $derived<Faixa | null>(lote ? { primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha } : null);
  const conf = $derived(conferirFaixas(linhas));
  const cruza = $derived(conf.faixas.length && detalhe ? cruzamentoDasFaixas(conf.faixas, id, detalhe.ilhas, lista?.lotes ?? []) : "");
  // os que já estavam com as congregações (#316) não chegam de novo: ficam como estão
  const jaEstavam = $derived(detalhe?.jaEstavam ?? []);
  const trava = $derived(conf.faixas.length && !cruza && lote ? travaDaChegada(lote, conf.faixas, jaEstavam) : "");
  const erroFaixas = $derived(conf.erro || cruza || trava);
  const erroData = $derived(erroDaData(data, lote?.cadastro ?? null, hojeBrasilia()));
  // a régua: o que já tinha chegado mais as faixas de agora
  const trechos = $derived(pedido && conf.faixas.length && !erroFaixas ? trechosDaRegua(pedido, [...(detalhe?.ilhas ?? []).filter((i) => i.chegou), ...conf.faixas, ...jaEstavam.filter((b) => !fora(b))]) : []);
  const pulados = $derived(avisoDosPulados(trechos));
  const novos = $derived(blocosNovos(conf.faixas, jaEstavam).length);
  const repetidos = $derived(conf.faixas.reduce((s, f) => s + (f.ultimaFolha - f.primeiraFolha + 1) / 50, 0) - novos);
  const pronto = $derived(trechos.length > 0 && !erroData);
  const fora = (f: Faixa): boolean => !!pedido && (f.primeiraFolha < pedido.primeiraFolha || f.ultimaFolha > pedido.ultimaFolha);
  const temFora = $derived(!erroFaixas && conf.faixas.some(fora));
  const qtdBlocos = (n: number): string => (n === 1 ? "1 bloco" : `${numero(n)} blocos`);
  const conta = $derived<LinhaConta[]>([
    ...conf.faixas.map((f, i): LinhaConta => ({ op: i ? "+" : "", rotulo: `Da ${numero(f.primeiraFolha)} à ${numero(f.ultimaFolha)}`, texto: qtdBlocos((f.ultimaFolha - f.primeiraFolha + 1) / 50), fraco: true })),
    ...(repetidos ? [{ op: "−", rotulo: "Já estavam nas congregações", texto: qtdBlocos(repetidos), fraco: true } satisfies LinhaConta] : []),
    { op: "=", rotulo: "Blocos criados", texto: numero(novos) }
  ]);
  const rotuloBotao = $derived(novos === 1 ? (celular ? "Confirmar e criar o bloco" : "Confirmar a chegada e criar o bloco")
    : celular ? `Confirmar e criar os ${numero(novos)} blocos` : `Confirmar a chegada e criar os ${numero(novos)} blocos`);

  const mudou = (): void => { erroServidor = ""; };
  function mudar(i: number, lado: "de" | "ate", v: string): void {
    linhas = linhas.map((x, k) => (k === i ? { ...x, [lado]: v } : x));
    mudou();
  }

  async function confirmar(): Promise<void> {
    if (!pronto || gravando || soVe) return;
    gravando = true;
    erroServidor = "";
    const r = await marcarChegada(id, conf.faixas, data);
    gravando = false;
    if (!r.ok) { if (!r.cancelado) erroServidor = r.mensagem; return; }
    ir({ tela: "blocos", aba: "blocos", lote: { parte: "blocos", id, feito: r.dados.mensagem } });
  }
</script>

{#snippet faixa(x: LinhaFaixa, i: number)}
  {@const f = conferirFaixas([x]).faixas[0]}
  <div class="faixa">
    <label class="campo"><span class="rot">Da folha<span class="obr" aria-hidden="true">*</span></span>
      <span class="caixa"><Icone nome="recibo" tam={15} traco={2} /><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" required placeholder="60.001"
        value={x.de} oninput={(e) => mudar(i, "de", e.currentTarget.value)} /></span></label>
    <label class="campo"><span class="rot">Até a folha<span class="obr" aria-hidden="true">*</span></span>
      <span class="caixa"><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" required placeholder="65.000"
        value={x.ate} oninput={(e) => mudar(i, "ate", e.currentTarget.value)} /></span></label>
    <div class="res">
      {#if f}
        <span class="bola" aria-hidden="true"><Icone nome="check" tam={11} traco={3} /></span>
        <span class="txt"><strong>{qtdBlocos((f.ultimaFolha - f.primeiraFolha + 1) / 50)}</strong> · {numero(blocoDe(f.primeiraFolha))} a {numero(blocoDe(f.ultimaFolha))}{#if fora(f)} <span class="etiqueta azul">fora do pedido</span>{/if}</span>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet etiquetaPedido()}{#if lote}<span class="etiqueta ouro">pedido: {numero(lote.primeiraFolha)} a {numero(lote.ultimaFolha)}</span>{/if}{/snippet}
{#snippet confere()}{#if pronto}<span class="etiqueta verde">confere</span>{/if}{/snippet}

{#snippet form()}
  <Quadro titulo={celular ? "As folhas que vieram" : "As folhas que vieram de verdade"} {celular} extra={etiquetaPedido}>
    <p class="texto">{celular ? "Confira na 1ª e na última folha de cada pacote." : "Confira na 1ª folha do 1º bloco e na última folha do último bloco de cada pacote, e digite o que veio. Uma faixa para cada sequência."}</p>
    {#each linhas as x, i (i)}{@render faixa(x, i)}{/each}
    {#if linhas.length < MAX_LINHAS}<button type="button" class="link" onclick={() => (linhas = [...linhas, { de: "", ate: "" }])}>+ outra faixa</button>{/if}
    <div class="dois-campos">
      <label class="campo"><span class="rot">Quando chegaram<span class="obr" aria-hidden="true">*</span></span>
        <span class="caixa data"><Icone nome="calendario" tam={15} traco={2} /><input type="date" required max={hojeBrasilia()} bind:value={data} oninput={mudou} /></span>
        {#if erroData}<span class="erro">{erroData}</span>{/if}</label>
      <div class="campo"><span class="rot">Quem recebeu</span><span class="caixa auto"><Icone nome="pessoa" tam={15} traco={2} />{quem}</span></div>
    </div>
  </Quadro>
{/snippet}

{#snippet ve()}
  <Quadro titulo="O que o sistema vê" {celular} extra={confere}>
    {#if trechos.length && pedido}
      <Regua {trechos} {pedido} {celular} />
      {#if pulados}
        <div class="pulo"><Icone nome="alerta" tam={18} traco={2.2} /><p><strong>{pulados.titulo}</strong> {celular ? pulados.textoCelular : pulados.texto}</p></div>
      {/if}
      <Conta fs={celular ? 12.5 : 13} alt={celular ? 24 : 26} linhas={conta} />
      <p class="nota">{temFora ? "A faixa fora do pedido não repete nenhuma folha de outro lote. " : ""}O próximo lote começa na <strong>{numero(proximaFolhaCom(detalhe?.proximaFolha ?? 1, conf.faixas))}</strong>.</p>
    {:else if erroFaixas}
      <p class="erro" role="alert">{erroFaixas}</p>
    {:else}
      <p class="nota">{FAIXA_VAZIA}</p>
    {/if}
    {#if erroServidor}<p class="erro" role="alert">{erroServidor}</p>{/if}
    <button type="button" class="dourado" disabled={!pronto || gravando || soVe} aria-busy={gravando} onclick={() => void confirmar()}><Icone nome="check" tam={18} traco={2.2} />{pronto ? rotuloBotao : "Confirmar a chegada"}</button>
  </Quadro>
{/snippet}

<div class="pagina" class:cel={celular}>
  <TituloLote titulo={lote ? `Lote ${lote.serie}: a chegada` : "A chegada do lote"} tituloCelular="Lote da gráfica" {celular} />
  {#if erroLeitura && !detalhe}
    <Estado tipo="erro" texto={erroLeitura} ontentar={() => void carregar()} />
  {:else if !detalhe || !lote}
    <Estado tipo="carregando" linhas={4} />
  {:else if celular}
    {@render form()}
    {@render ve()}
  {:else}
    <div class="dois">
      <div class="col">
        {@render form()}
        <Aviso tom="alerta"><strong>Se a faixa não começa no início de um bloco</strong> (folha terminada em 001 ou 051), o sistema avisa antes de salvar: a
          {numero(lote.ultimaFolha)} é a última folha do bloco {numero(blocoDe(lote.ultimaFolha))}; o bloco {numero(blocoDe(lote.ultimaFolha) + 1)} começa na
          {numero(lote.ultimaFolha + 1)}.</Aviso>
      </div>
      {@render ve()}
    </div>
  {/if}
</div>

<style>
  .pagina { display: flex; flex-direction: column; gap: 12px; min-width: 0; --verm: #B91C1C; --verde: #166534; --verm-f: #FDE4E4; }
  :global(html[data-tema="escuro"]) .pagina { --verm: #FCA5A5; --verde: #86EFAC; --verm-f: #3A1414; }
  .pagina.cel { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .texto { font-size: 12.5px; color: var(--sv-texto); line-height: 1.4; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .nota strong { color: var(--sv-titulo); }
  .erro { font-size: 12.5px; font-weight: 600; line-height: 1.4; color: var(--verm); }

  /* uma faixa: da folha, até a folha e os blocos que ela cria (o r28Faixa) */
  .faixa { display: grid; grid-template-columns: .8fr .8fr minmax(0, 1.4fr); gap: 8px; align-items: end; }
  .cel .faixa { grid-template-columns: 1fr 1fr; }
  .cel .res { grid-column: span 2; }
  .res { min-height: 38px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--sv-texto); line-height: 1.3; min-width: 0; }
  .cel .res:empty { display: none; }
  .res .txt { min-width: 0; }
  .res .etiqueta { margin-left: 4px; }
  .res strong { color: var(--sv-titulo); }
  .bola { width: 18px; height: 18px; border-radius: 9px; flex: none; background: var(--verde); color: #FFFFFF; display: flex; align-items: center; justify-content: center; }
  :global(html[data-tema="escuro"]) .bola { color: #0B1F3A; }
  .dois-campos { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .cel .dois-campos { grid-template-columns: minmax(0, 1fr); }

  /* os campos (o r17Campo) */
  .campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .obr { color: var(--verm); }
  .caixa {
    min-height: 38px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); display: flex; align-items: center; gap: 8px; padding: 0 11px;
    font-size: 13.5px; color: var(--sv-texto); min-width: 0;
  }
  .caixa :global(svg) { color: var(--sv-suave); flex: none; }
  .caixa:focus-within { border-color: var(--sv-mod); }
  .caixa.auto { border-style: dashed; background: transparent; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .caixa input { flex: 1; min-width: 0; height: 36px; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; padding: 0; margin: 0; font-variant-numeric: tabular-nums; }
  .caixa input::placeholder { color: var(--sv-suave); opacity: 1; }
  .caixa.data input { position: relative; }
  .caixa.data input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: auto; height: auto; opacity: 0; cursor: pointer; }

  /* os pulados, em vermelho */
  .pulo { display: flex; align-items: flex-start; gap: 10px; padding: 9px 12px; border-radius: 12px; background: var(--verm-f); border: 1px solid var(--verm); }
  .pulo :global(svg) { color: var(--verm); flex: none; }
  .pulo p { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-texto); }
  .pulo strong { color: var(--verm); }

  /* o botão dourado (o r21Ouro) e o link */
  .dourado {
    height: 42px; padding: 0 16px; border-radius: 10px; border: 0; background: #FFB800; color: #0A2342; display: flex; align-items: center; justify-content: center; gap: 8px;
    font-size: 14px; font-weight: 700; white-space: nowrap; transition: transform .12s ease, box-shadow .15s ease;
  }
  .cel .dourado { height: 44px; }
  .dourado:active:not(:disabled) { transform: scale(.97); }
  .dourado:disabled { opacity: .6; cursor: default; }
  @media (hover: hover) { .dourado:hover:not(:disabled) { box-shadow: 0 2px 6px rgba(10, 35, 66, .18); } }
  .link { align-self: flex-start; border: 0; background: transparent; padding: 2px 0; font-size: 12.5px; font-weight: 700; color: var(--sv-link); }
  .dourado:focus-visible, .link:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }

  /* as etiquetas (o r18Etiq) */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; vertical-align: middle; }
  .etiqueta.verde { background: #DDF3EF; color: #0F766E; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.azul { background: #E3ECFD; color: #1D4ED8; }
  :global(html[data-tema="escuro"]) .etiqueta.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .etiqueta.ouro { background: #3A2E0B; color: #FCD34D; }
  :global(html[data-tema="escuro"]) .etiqueta.azul { background: #13294A; color: #93C5FD; }
</style>
