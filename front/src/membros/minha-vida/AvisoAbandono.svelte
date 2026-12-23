<!-- "Um aviso da sua congregação" (r29-abandono, membro): a congregação pediu o registro de abandono, e a pessoa tem 15 dias para se manifestar: quer voltar, quer
     conversar com o pastor ou quer a carta de mudança (que abre "Pedir a minha carta"). O sino abre esta tela, na Minha vida. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import { tela } from "../../comum/tela.svelte";
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { lerMeuAviso, responderAviso, type MeuAviso } from "../abandono";
  import { diaCurto } from "../saidas";

  interface Props { abrirCarta: () => void }
  let { abrirCarta }: Props = $props();
  type Resposta = "VOLTAR" | "PASTOR" | "CARTA";

  let aviso = $state<MeuAviso | null>(null);
  let lido = $state(false);
  let hoje = $state("");
  let erro = $state("");
  let escolha = $state<Resposta>("VOLTAR");
  let enviando = $state(false);
  let respondeu = $state("");
  const celular = $derived(tela.celular);
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerMeuAviso();
    if (!r.ok) { erro = r.mensagem; return; }
    aviso = r.dados.aviso; hoje = r.dados.hoje; lido = true;
  }
  void ler();
  $effect(() => { const p = ponte(); p.trilha([{ rotulo: "Minha vida", ir: () => p.irMeuPainel("minhavida") }, { rotulo: "Avisos" }], "Avisos", null); });

  const opcoes = $derived<readonly (readonly [Resposta, string, string])[]>([
    ["VOLTAR", "Quero voltar a frequentar", "o pedido é arquivado, e a secretaria fala com você"],
    ["PASTOR", "Quero conversar com o pastor", aviso?.pastor ? `o ${aviso.pastor} recebe o seu recado` : "a secretaria recebe o seu recado"],
    ["CARTA", "Quero a minha carta de mudança", "você sai na hora, com a carta, como qualquer membro"]]);

  async function responder(): Promise<void> {
    if (enviando) return;
    if (escolha === "CARTA") { abrirCarta(); return; }
    erro = ""; enviando = true;
    const r = await responderAviso(escolha);
    enviando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    respondeu = escolha === "VOLTAR" ? "Que bom! O pedido foi arquivado, e a secretaria vai falar com você." : "Pronto: o seu recado foi enviado. A sua congregação vai falar com você.";
    ponte().avisar("Resposta enviada.", "sucesso");
  }
</script>

{#snippet depois(a: MeuAviso)}
  <p class="nota">{celular ? `Sem resposta até ${diaCurto(a.prazoAte ?? "")}, a Geral confere e a Câmara de liderança pode aprovar o abandono. Depois disso, não há carta.`
    : `Se você não se manifestar até ${dataBr(a.prazoAte)}, a Secretaria Geral confere e a Câmara de liderança pode aprovar o abandono. Depois de aprovado, não há carta: a volta é pela secretaria, como qualquer um que volta.`}</p>
{/snippet}

<div class="sv meu-aviso" class:celular>
  {#if erro && !lido}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !lido}
    <Estado tipo="carregando" linhas={4} />
  {:else}
    {#if !celular}<Cabecalho titulo="Avisos" sub={`Minha vida · ${aviso && !respondeu ? "um aviso que pede a sua resposta · " : ""}${dataBr(hoje)}`} />{/if}
    {#if respondeu}<Aviso tom="ok">{respondeu}</Aviso>
    {:else if !aviso}<Estado tipo="vazio" texto="Este aviso não está mais aberto. Não precisa fazer nada." />
    {:else}
      {@const a = aviso}
      <div class="duas">
        <div class="coluna">
          <Cartao titulo="Um aviso da {a.pedidoOnde ?? 'sua congregação'}">
            {#snippet direita()}<Chip tom="pendente">até {dataBr(a.prazoAte)}</Chip>{/snippet}
            <p class="texto">A {#if a.pedidoOnde}<strong>{a.pedidoOnde}</strong>{:else}congregação <strong>{a.congregacao}</strong>{/if} pediu o registro de abandono, porque você está há mais de 90 dias sem comunhão. <strong>Você tem 15 dias, até {dataBr(a.prazoAte)}, para se manifestar.</strong> Sentimos a sua falta.</p>
          </Cartao>
          {#if a.resposta === "PASTOR"}<Aviso tom="ok">Em {diaCurto(a.respondidoEm ?? "")}, você pediu para conversar com o pastor. O recado foi enviado.</Aviso>{/if}
          {#if !celular}{@render depois(a)}{/if}
        </div>
        <div class="coluna">
          <div class="opcoes" role="radiogroup" aria-label="A sua resposta">
            {#each opcoes as [valor, titulo, sub] (valor)}
              <label class="opcao" class:on={escolha === valor}><input type="radio" name="resposta-do-aviso" value={valor} bind:group={escolha} />
                <span class="txt"><strong>{titulo}</strong><small>{sub}</small></span></label>
            {/each}
          </div>
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <Botao tipo="ouro" icone="seta" largo ocupado={enviando} onclick={() => void responder()}>Responder</Botao>
          {#if celular}{@render depois(a)}{/if}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .meu-aviso { display: flex; flex-direction: column; gap: 14px; }
  .celular.meu-aviso { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .celular .duas { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .coluna { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .texto { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--sv-texto); }
  .texto strong { color: var(--sv-titulo); }
  .opcoes { display: flex; flex-direction: column; gap: 8px; }
  .opcao { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; margin: 0; padding: 8px 11px; border: 1px solid var(--sv-borda); border-radius: 11px; background: var(--sv-sup); cursor: pointer; }
  .opcao.on { border: 2px solid var(--sv-ouro); padding: 7px 10px; background: var(--sv-alerta-fundo); }
  .opcao input { width: 18px; height: 18px; margin: 2px 0 0; flex: none; accent-color: var(--sv-titulo); }
  .txt { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); }
  .txt small { font-size: 12px; font-weight: 400; color: var(--sv-suave); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
