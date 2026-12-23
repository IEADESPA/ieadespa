<!-- PEDIR O ABANDONO (r29-abandono, a secretaria da congregação): os fatos da pessoa, o que acontece ao pedir e o botão. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Fatos from "./Fatos.svelte";
  import OQueAcontece from "./OQueAcontece.svelte";
  import { lerPrevia, pedirAbandono, fatosDoPedido, aoPedir, deQuem, doPrimeiroNome, type PreviaDoPedido } from "../abandono";

  interface Props { membroId: number; celular: boolean; onpedido: (id: number) => void }
  let { membroId, celular, onpedido }: Props = $props();
  const quem = untrack(() => membroId);   // a tela remonta este cartão a cada pessoa escolhida

  let previa = $state<PreviaDoPedido | null>(null);
  let erro = $state("");
  let enviando = $state(false);
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerPrevia(quem);
    if (r.ok) previa = r.dados; else erro = r.mensagem;
  }
  void ler();
  async function pedir(): Promise<void> {
    if (enviando || !previa) return;
    enviando = true; erro = "";
    const r = await pedirAbandono(quem);
    enviando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    const aviso = r.dados.aviso === "SEM_EMAIL" ? " A ficha não tem e-mail: o aviso ficou só no aplicativo." : r.dados.aviso === "NAO_SAIU" ? " O e-mail não saiu: o aviso ficou só no aplicativo." : "";
    ponte().avisar(`Pedido registrado. O prazo para se manifestar vai até ${dataBr(r.dados.prazoAte)}.${aviso}`, "sucesso");
    onpedido(r.dados.id);
  }
</script>

{#snippet botao(p: PreviaDoPedido)}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="seta" largo ocupado={enviando} onclick={() => void pedir()}>Pedir o abandono {doPrimeiroNome(p.pessoa.nome, p.pessoa.sexo)}</Botao>
{/snippet}

{#if !previa}
  <Cartao titulo="Pedir o abandono">{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />{:else}<Estado tipo="carregando" linhas={4} />{/if}</Cartao>
{:else if celular}
  <Cartao titulo="Pedir o abandono {doPrimeiroNome(previa.pessoa.nome, previa.pessoa.sexo)}"><OQueAcontece itens={aoPedir(previa)} {celular} /></Cartao>
  {@render botao(previa)}
{:else}
  <Cartao titulo="Pedir o abandono {deQuem(previa.pessoa.nome, previa.pessoa.sexo)}">
    {#snippet direita()}<Chip tom="pendente">você pede</Chip>{/snippet}
    <Fatos fatos={fatosDoPedido(previa)} />
    <strong class="ao">Ao pedir</strong>
    <OQueAcontece itens={aoPedir(previa)} />
    {@render botao(previa)}
  </Cartao>
{/if}

<style>
  .ao { font-size: 13px; color: var(--sv-titulo); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
