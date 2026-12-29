<!-- "TIRAR DO CARGO" (#271, a construção aprovada pelo responsável em 23/12/2026): a mesma forma do "O 2º passa a 1º". Quem sai (a pessoa, o cargo e a
     situação), o motivo escrito, "O que vai acontecer" e o botão, que pergunta antes de tirar. Abre pela diretoria da congregação e da área, por "Quem tem
     este cargo" (Perfis de acesso) e pelo aviso do painel de quem espera a confirmação. O servidor confere de novo quem pode (GET e POST
     estrutura/tirar/{mandatoId}) e pede a confirmação reforçada (a senha de novo ou a chave de acesso), como o "Dar a posse". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import { voltar } from "../estado.svelte";
  import type { TelaDoTirar, TiradoDoCargo } from "../tipos";

  interface Props { mandatoId: number; celular: boolean; onnome?: (nome: string) => void }
  let { mandatoId, celular, onnome }: Props = $props();

  let t = $state<TelaDoTirar | null>(null);
  let erroTela = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    t = null; erroTela = "";
    void (async () => {
      const r = await pedir<TelaDoTirar>(`/estrutura/tirar/${mandatoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { t = r.dados; if (r.dados.lugar.tipo !== "GLOBAL") onnome?.(r.dados.lugar.nome); }
      else { erroTela = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "");
  let motivo = $state("");
  let erro = $state("");
  // o 1º toque pergunta, o 2º tira; mudar o motivo desfaz a pergunta
  let perguntando = $state(false);
  let enviando = $state(false);
  function perguntar() {
    if (motivo.trim().length < 10) { erro = "Escreva o motivo, com 10 letras ou mais (fica guardado)."; return; }
    erro = ""; perguntando = true;
  }
  async function tirar() {
    if (enviando) return;
    enviando = true; erro = "";
    const r = await pedir<TiradoDoCargo>(`/estrutura/tirar/${mandatoId}`, { metodo: "POST", corpo: { motivo } });
    enviando = false;
    if (!r.ok) { perguntando = false; erro = r.mensagem; return; }
    ponte().avisar(`${r.dados.nome} não está mais no cargo: ${r.dados.rotulo}, ${r.dados.lugar}. O cargo ficou vago.`, "sucesso");
    voltar();
  }
</script>

{#snippet quem(x: TelaDoTirar)}
  <div class="pessoa">
    <Avatar nome={semTitulo(x.pessoa)} tam={34} cor="#15803D" />
    <span class="txt"><strong>{x.pessoa}</strong><small>{x.rotulo} · {x.lugar.nome}</small><small class="sv-num">{x.situacao}</small></span>
  </div>
  <label class="rot" for="tirar-motivo">Motivo (fica guardado)</label>
  <textarea id="tirar-motivo" class="motivo" maxlength="500" rows="3" placeholder="Por que esta pessoa sai do cargo" value={motivo}
    oninput={(e) => { motivo = e.currentTarget.value; perguntando = false; erro = ""; }}></textarea>
{/snippet}

{#snippet vai(x: TelaDoTirar)}
  <ul class="vai">
    {#each x.vai as v, i (i)}
      <li><span class="ic"><Icone nome={v.icone} tam={15} traco={2.2} /></span><span><strong>{v.forte}</strong>{v.texto}</span></li>
    {/each}
  </ul>
{/snippet}

{#snippet botao(x: TelaDoTirar)}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  {#if perguntando}
    <div class="pergunta" role="group" aria-label="Confirmar">
      <p role="status">Tirar <strong>{x.pessoa}</strong> do cargo ({x.rotulo}, {x.lugar.nome})? Confira se é mesmo a pessoa.</p>
      <div class="botoes">
        <Botao tipo="perigo" icone="chave" tam="grande" largo ocupado={enviando} onclick={() => void tirar()}>Sim, tirar do cargo</Botao>
        <Botao tipo="linha" tam="grande" largo desligado={enviando} onclick={() => (perguntando = false)}>Não</Botao>
      </div>
    </div>
  {:else}
    <Botao tipo="ouro" tam="grande" largo onclick={perguntar}>Tirar do cargo</Botao>
  {/if}
{/snippet}

{#if erroTela}
  <Estado tipo="erro" texto={erroTela} ontentar={() => (tentativa += 1)} />
{:else if !t}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const x = t}
  <div class="tirar" class:celular>
    {#if celular}
      <div class="pilha">
        {@render quem(x)}
        <Cartao titulo="O que vai acontecer">{@render vai(x)}</Cartao>
        {@render botao(x)}
      </div>
    {:else}
      <Cabecalho titulo="Tirar do cargo" sub={`${x.rotulo} · ${x.lugar.nome} · ${dataBr(x.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="Quem sai"><div class="pilha">{@render quem(x)}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer">{@render vai(x)}</Cartao>
          {@render botao(x)}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .tirar { display: flex; flex-direction: column; gap: 14px; }
  .pilha { display: flex; flex-direction: column; gap: 10px; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .pessoa { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--sv-fundo); border: 1px solid var(--sv-borda); }
  .celular .pessoa { background: var(--sv-sup); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35; overflow-wrap: anywhere; }
  .txt strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .txt small { font-size: 12.5px; color: var(--sv-suave); }
  .rot { font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); }
  .motivo { font: inherit; font-size: 13.5px; line-height: 1.45; color: var(--sv-texto); background: var(--sv-campo); border: 1px solid var(--sv-campo-borda); border-radius: 10px;
    padding: 8px 12px; min-height: 76px; resize: vertical; outline: none; }
  .motivo:focus { border-color: #FFB800; box-shadow: 0 0 0 3px rgba(255, 184, 0, .25); }
  .celular .motivo { font-size: 16px; }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .vai strong { color: var(--sv-titulo); }
  .ic { width: 22px; height: 22px; flex: none; border-radius: 6px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .pergunta { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 12px; border: 1.5px solid #FFB800; background: #FFF8E1; }
  .pergunta p { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--sv-texto); overflow-wrap: anywhere; }
  .pergunta strong { color: var(--sv-titulo); }
  .botoes { display: grid; grid-template-columns: 2fr 1fr; gap: 10px; }
  .celular .botoes { grid-template-columns: minmax(0, 1fr); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: #B91C1C; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
