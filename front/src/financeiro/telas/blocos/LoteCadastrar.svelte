<!-- Cadastrar lote da gráfica (#155; rodada 27, "r27-lote-grafica", versão única, aprovada sem mudança): o formulário que abre do botão "Cadastrar
     lote da gráfica" da tela dos blocos. Só a Tesouraria Geral. Três campos (o ano, quantos blocos e a primeira folha); os blocos são sempre de 50
     folhas e o número de cada um sai sozinho da primeira folha (80.001 → 1.600). À esquerda os campos e os lotes já cadastrados; à direita a conta
     que o sistema faz e o botão. No celular, o formulário e a conta, um embaixo do outro, e os lotes por último (o desenho do celular não traz os
     lotes; #163, a regra dele de 11/12/2026, toda função do notebook vai ao celular: a prévia dos blocos e o "Os blocos ›", este só no celular: no notebook ficou fora pelo m4 da #155). Quem só vê o Financeiro (#142) não chega aqui: o botão não aparece para ele. Em cada lote, o "Desfazer a chegada" (fora do desenho,
     decisão dele de 11/12/2026): um link discreto e o cartão que pergunta antes, com o Cancelar e o botão vermelho, como em lancamentos/Digitais;
     só enquanto nenhum bloco do lote foi entregue (o servidor confere também as folhas registradas e diz o porquê da recusa). -->
<script lang="ts">
  import { numero } from "../../../comum/formato";
  import Icone from "../../../comum/Icone.svelte";
  import Aviso from "../../../comum/Aviso.svelte";
  import Estado from "../../../comum/Estado.svelte";
  import { ir, soVeOFinanceiro } from "../../estado.svelte";
  import { hojeBrasilia } from "../../blocos";
  import { cadastrarLote, conferirCadastro, contaDoCadastro, desfazerChegada, lerLotes, situacaoDoLote } from "../../lotes";
  import type { ListaLotes } from "../../tipos";
  import Quadro from "../../partes/Quadro.svelte";
  import Conta from "../repasses/Conta.svelte";
  import TituloLote from "./TituloLote.svelte";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const soVe = soVeOFinanceiro();
  let ano = $state(hojeBrasilia().slice(0, 4));
  let blocos = $state("");
  let primeira = $state("");
  let lista = $state.raw<ListaLotes | null>(null);
  let erroLista = $state("");
  let gravando = $state(false);
  let erroServidor = $state("");
  let feito = $state("");
  // o desfazer da chegada: o lote com o cartão aberto, a recusa do servidor e o aviso de feito
  let desfazendo = $state<number | null>(null);
  let erroDesfazer = $state("");
  let desfeito = $state("");

  async function carregar(): Promise<void> {
    const r = await lerLotes();
    if (!r.ok) { if (!r.cancelado) erroLista = r.mensagem; return; }
    erroLista = "";
    lista = r.dados;
  }
  void carregar();

  const conf = $derived(conferirCadastro({ ano, blocos, primeira }, lista?.lotes ?? []));
  const conta = $derived(conf.lote ? contaDoCadastro(conf.lote) : null);
  // o exemplo de baixo da conta: os dois primeiros blocos ("80.001 → bloco 1.600, 80.051 → 1.601")
  const exemplo = $derived.by(() => {
    const [a, b] = conta?.primeiros ?? [];
    return a && b ? { a: a.numero, b: b.numero } : null;
  });

  async function cadastrar(): Promise<void> {
    if (!conf.lote || gravando || soVe) return;
    gravando = true;
    erroServidor = "";
    const r = await cadastrarLote(conf.lote);
    gravando = false;
    if (!r.ok) { if (!r.cancelado) erroServidor = r.mensagem; return; }
    feito = r.dados.mensagem;
    desfeito = "";
    blocos = "";
    primeira = "";
    await carregar();
  }
  const mudou = (): void => { erroServidor = ""; feito = ""; desfeito = ""; };

  async function desfazer(id: number): Promise<void> {
    if (gravando || soVe) return;
    gravando = true;
    erroDesfazer = "";
    const r = await desfazerChegada(id);
    gravando = false;
    if (!r.ok) { if (!r.cancelado) erroDesfazer = r.mensagem; return; }
    desfazendo = null;
    feito = "";
    desfeito = r.dados.mensagem;
    await carregar();
  }
  const abrirDesfazer = (id: number): void => { desfazendo = id; erroDesfazer = ""; };
  const fecharDesfazer = (): void => { desfazendo = null; erroDesfazer = ""; };
</script>

{#snippet campo(rot: string, icone: string, valor: string, mudar: (v: string) => void, largo: boolean, dica: string)}
  <label class="campo" class:largo>
    <span class="rot">{rot}<span class="obr" aria-hidden="true">*</span></span>
    <span class="caixa"><Icone nome={icone} tam={15} traco={2} /><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" required placeholder={dica}
      value={valor} oninput={(e) => { mudar(e.currentTarget.value); mudou(); }} /></span>
  </label>
{/snippet}

{#snippet campos()}
  <div class="campos">
    {@render campo("Ano (série)", "calendario", ano, (v) => (ano = v), false, "2027")}
    {@render campo("Quantos blocos", "livro", blocos, (v) => (blocos = v), false, "200")}
    {@render campo("A primeira folha", "recibo", primeira, (v) => (primeira = v), celular, "80.001")}
  </div>
  <p class="nota">{celular ? "Uma folha não repete de um lote para outro: o sistema avisa." : "O número da primeira folha está impresso na 1ª folha do 1º bloco. Uma folha nunca repete de um lote para outro: se repetir, o sistema avisa antes de salvar."}</p>
  {#if conf.aviso || erroServidor}<p class="erro" role="alert">{conf.aviso || erroServidor}</p>{/if}
{/snippet}

{#snippet calcula()}
  <Conta fs={celular ? 12.5 : 13} alt={celular ? 24 : 26} linhas={[
    { op: "", rotulo: "Blocos que vieram", texto: conf.lote ? numero(conf.lote.blocos) : "—" },
    { op: "×", rotulo: "Folhas em cada bloco", texto: "50" },
    { op: "=", rotulo: "Folhas do lote", texto: conta ? numero(conta.folhas) : "—" }
  ]} />
  <div class="faixas">
    <div><span>Folhas</span><strong>{conta?.faixaFolhas ?? "—"}</strong></div>
    <div><span>Blocos</span><strong>{conta?.faixaBlocos ?? "—"}</strong></div>
  </div>
  <p class="nota">O número do bloco sai da primeira folha{#if exemplo}: <strong>{numero(exemplo.a * 50 + 1)} → bloco {numero(exemplo.a)}</strong>, {numero(exemplo.b * 50 + 1)} → {numero(exemplo.b)}{/if}. Ninguém digita.</p>
  {#if conta}
    <div class="blocos">
      {#each conta.primeiros as b (b.numero)}<div class="bl"><strong>Bloco {numero(b.numero)}</strong><span>folhas {b.folhas}</span></div>{/each}
      {#if conta.meio > 0}<div class="bl mais">+ {numero(conta.meio)} {conta.meio === 1 ? "bloco" : "blocos"}, um depois do outro</div>{/if}
      {#if conta.ultimo}<div class="bl"><strong>Bloco {numero(conta.ultimo.numero)}</strong><span>folhas {conta.ultimo.folhas}</span></div>{/if}
    </div>
  {/if}
{/snippet}

{#snippet botao()}
  <button type="button" class="dourado" disabled={!conf.lote || gravando || soVe} aria-busy={gravando} onclick={() => void cadastrar()}><Icone nome="check" tam={18} traco={2.2} />Cadastrar o lote</button>
{/snippet}

{#snippet confere()}{#if conf.lote}<span class="etiqueta verde">confere</span>{/if}{/snippet}

{#snippet lotes()}
  {#if erroLista && !lista}
    <Estado tipo="erro" texto={erroLista} ontentar={() => void carregar()} />
  {:else if !lista}
    <Estado tipo="carregando" linhas={3} />
  {:else if !lista.lotes.length}
    <p class="nota">Nenhum lote cadastrado ainda.</p>
  {:else}
    <ul class="lotes">
      {#each lista.lotes as l (l.id)}
        {@const s = situacaoDoLote(l)}
        <li>
          <div class="l1"><strong>{s.titulo}</strong><span class="etiqueta {s.tom}">{s.etiqueta}</span></div>
          <div class="l2">{s.folhas}</div>
          <div class="l3"><span>{s.linha}</span>
            {#if s.blocos && celular}<button type="button" class="link" onclick={() => ir({ tela: "blocos", aba: "blocos", lote: { parte: "blocos", id: l.id } })}>Os blocos ›</button>{/if}
            {#if s.chegada && !soVe}<button type="button" class="link" onclick={() => ir({ tela: "blocos", aba: "blocos", lote: { parte: "chegada", id: l.id } })}>Marcar a chegada ›</button>{/if}
            {#if s.desfazer && !soVe && desfazendo !== l.id}<button type="button" class="link-excluir" onclick={() => abrirDesfazer(l.id)}>Desfazer a chegada</button>{/if}
          </div>
          {#if desfazendo === l.id}
            <div class="cartao-motivo">
              <span class="rot">Desfazer a chegada do lote {l.serie}?</span>
              <p class="nota">Os blocos que chegaram voltam a esperar a gráfica, como no cadastro: os que vieram fora do pedido saem e os pulados voltam a existir. Depois, marque a chegada de novo, com todas as faixas.</p>
              {#if erroDesfazer}<p class="erro" role="alert">{erroDesfazer}</p>{/if}
              <div class="acoes-motivo">
                <button type="button" class="texto" onclick={fecharDesfazer}>Cancelar</button>
                <button type="button" class="perigo" disabled={gravando} aria-busy={gravando} onclick={() => void desfazer(l.id)}>Desfazer a chegada</button>
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<div class="pagina" class:cel={celular}>
  <TituloLote titulo="Cadastrar lote da gráfica" tituloCelular="Lote da gráfica" {celular} />
  {#if feito}<Aviso tom="ok"><strong>{feito}</strong> Os blocos entram “esperando a gráfica”: quando chegarem, marque a chegada.</Aviso>{/if}
  {#if desfeito}<Aviso tom="ok"><strong>{desfeito}</strong> Marque a chegada de novo, com todas as faixas que vieram.</Aviso>{/if}
  {#if celular}
    <Quadro titulo="Cadastrar lote da gráfica" celular>{@render campos()}</Quadro>
    <Quadro titulo="O sistema calcula" celular>{@render calcula()}</Quadro>
    {@render botao()}
    <Quadro titulo="Os lotes" celular>{@render lotes()}</Quadro>
  {:else}
    <div class="dois">
      <div class="col">
        <Quadro titulo="O lote que a gráfica mandou" nota="três campos; o resto sai sozinho">
          {@render campos()}
          <div class="fixo"><Icone nome="cadeado" tam={15} traco={2} /><span>Folhas por bloco: <strong>50</strong>, sempre. Não se escolhe.</span></div>
        </Quadro>
        <Quadro titulo="Os lotes">{@render lotes()}</Quadro>
      </div>
      <Quadro titulo="O sistema calcula" extra={confere}>
        {@render calcula()}
        {@render botao()}
        <p class="nota">{conf.lote ? `Os ${numero(conf.lote.blocos)} blocos` : "Os blocos"} entram “esperando a gráfica”. Quando chegarem, marque a chegada; depois, entregue cada bloco a uma congregação.</p>
      </Quadro>
    </div>
  {/if}
</div>

<style>
  .pagina { display: flex; flex-direction: column; gap: 12px; min-width: 0; --verm: #B91C1C; }
  :global(html[data-tema="escuro"]) .pagina { --verm: #FCA5A5; }
  .pagina.cel { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }

  /* os campos (o r17Campo: o rótulo de 12,5 e a caixa de 38) */
  .campos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .cel .campos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .campo.largo { grid-column: span 2; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .obr { color: var(--verm); }
  .caixa {
    min-height: 38px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); display: flex; align-items: center; gap: 8px; padding: 0 11px;
    font-size: 13.5px; color: var(--sv-texto); min-width: 0;
  }
  .caixa :global(svg) { color: var(--sv-suave); flex: none; }
  .caixa:focus-within { border-color: var(--sv-mod); }
  .caixa input { flex: 1; min-width: 0; height: 36px; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; padding: 0; margin: 0; font-variant-numeric: tabular-nums; }
  .caixa input::placeholder { color: var(--sv-suave); opacity: 1; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .nota strong { color: var(--sv-titulo); }
  .erro { font-size: 12.5px; font-weight: 600; line-height: 1.4; color: var(--verm); }
  .fixo { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; border: 1px dashed var(--sv-campo-borda); font-size: 12.5px; color: var(--sv-texto); }
  .fixo :global(svg) { color: var(--sv-suave); flex: none; }
  .fixo strong { color: var(--sv-titulo); }

  /* a conta: as duas caixas (folhas e blocos) e os blocos, um depois do outro */
  .faixas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .faixas div { border-radius: 10px; background: var(--sv-mod-fundo); padding: 7px 10px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; }
  .faixas span { font-size: 11.5px; font-weight: 700; color: var(--sv-texto); }
  .faixas strong { font-size: 15px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cel .faixas strong { font-size: 14px; }
  .blocos { display: flex; flex-direction: column; }
  .bl { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 27px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-texto); }
  .bl strong { color: var(--sv-titulo); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bl span { font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bl.mais { display: flex; min-height: 22px; font-size: 12px; color: var(--sv-suave); }

  /* o botão dourado (o r21Ouro: 42 px, o texto no meio) */
  .dourado {
    height: 42px; padding: 0 16px; border-radius: 10px; border: 0; background: #FFB800; color: #0A2342; display: flex; align-items: center; justify-content: center; gap: 8px;
    font-size: 14px; font-weight: 700; white-space: nowrap; transition: transform .12s ease, box-shadow .15s ease;
  }
  .cel .dourado { height: 44px; }
  .dourado:active:not(:disabled) { transform: scale(.97); }
  .dourado:disabled { opacity: .6; cursor: default; }
  @media (hover: hover) { .dourado:hover:not(:disabled) { box-shadow: 0 2px 6px rgba(10, 35, 66, .18); } }
  .dourado:focus-visible, .link:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }

  /* a etiqueta (o r18Etiq) */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .etiqueta.verde { background: #DDF3EF; color: #0F766E; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.verm { background: #FDE4E4; color: #B91C1C; }
  :global(html[data-tema="escuro"]) .etiqueta.verde { background: #0F3D3A; color: #5EEAD4; }
  :global(html[data-tema="escuro"]) .etiqueta.ouro { background: #3A2E0B; color: #FCD34D; }
  :global(html[data-tema="escuro"]) .etiqueta.verm { background: #4C1717; color: #FCA5A5; }

  /* os lotes (o r27Lotes) */
  .lotes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .lotes li { display: flex; flex-direction: column; gap: 3px; padding: 8px 0; }
  .lotes li + li { border-top: 1px solid var(--sv-linha); }
  .l1 { display: flex; align-items: center; gap: 8px; }
  .l1 strong { flex: 1; min-width: 0; font-size: 13.5px; color: var(--sv-titulo); }
  .l2 { font-size: 11.5px; color: var(--sv-suave); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .l3 { display: flex; align-items: center; gap: 12px; font-size: 12px; color: var(--sv-texto); }
  .l3 span { flex: 1; min-width: 0; }
  .link { border: 0; background: transparent; padding: 4px 0; font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }

  /* o desfazer da chegada (fora do desenho): o link discreto e o cartão de lancamentos/Digitais (o Cancelar e o botão vermelho) */
  .link-excluir, .texto { border: 0; background: transparent; padding: 0; color: var(--sv-link); font-weight: 600; font-size: 12.5px; text-align: left; white-space: nowrap; }
  .cartao-motivo { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--sv-borda); background: var(--sv-fundo); margin-top: 4px; }
  .cartao-motivo .rot { white-space: normal; }
  .acoes-motivo { display: flex; justify-content: flex-end; align-items: center; gap: 14px; }
  .perigo { height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid #B91C1C; background: var(--sv-sup); color: #B91C1C; font-weight: 700; font-size: 13.5px; }
  :global(html[data-tema="escuro"]) .perigo { border-color: #FCA5A5; color: #FCA5A5; }
  .perigo:disabled { opacity: .6; cursor: default; }
  .link-excluir:focus-visible, .texto:focus-visible, .perigo:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
</style>
