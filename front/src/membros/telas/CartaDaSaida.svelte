<!-- A CARTA DA SAÍDA, NA SECRETARIA (r31-carta, "balcão"): o papel, quem pediu e quando, e imprimir de novo ou baixar, nos 30 dias. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import OQueAcontece from "../partes/OQueAcontece.svelte";
  import PapelDaCarta from "../minha-vida/PapelDaCarta.svelte";
  import CartaNoCelular from "../minha-vida/CartaNoCelular.svelte";
  import { baixarCarta, imprimirCarta } from "../minha-vida/saida";
  import { lerCartaDaSaida, diaEHora, type CartaDaSecretaria } from "../saidas";

  interface Props { id: number; celular: boolean; onnome: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();

  let carta = $state<CartaDaSecretaria | null>(null);
  let erro = $state("");
  let ocupado = $state(false);
  async function ler(saidaId: number): Promise<void> {
    erro = "";
    const r = await lerCartaDaSaida(saidaId);
    if (!r.ok) { erro = r.mensagem; return; }
    carta = r.dados;
    onnome(r.dados.nome);
  }
  $effect(() => { void ler(id); });
  async function entregar(como: typeof baixarCarta, c: CartaDaSecretaria): Promise<void> {
    if (ocupado) return;
    ocupado = true;
    const falha = await como(c.saidaId, c.arquivo, "secretaria");
    ocupado = false;
    if (falha) ponte().avisar(falha, "erro");
  }
  const oQueLeva = (c: CartaDaSecretaria) => [
    ...(c.pedida.pelaSecretaria ? [{ icone: "pessoa", texto: "A carta pedida pela secretaria diz no rodapé quem pediu" }] : []),
    { icone: "livro", texto: "O histórico da pessoa, como em todas as cartas" },
    ...(c.pedida.pelaSecretaria ? [{ icone: "doc", texto: "Sai impressa na hora, para a pessoa levar" }] : []),
    { icone: "qr", texto: "O QR vale do mesmo jeito" }];
</script>

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => void ler(id)} />
{:else if !carta}
  <Estado tipo="carregando" linhas={6} />
{:else if celular}
  <CartaNoCelular {carta} porta="secretaria" />
{:else}
  {@const c = carta}
  <div class="duas">
    <PapelDaCarta carta={c} />
    <div class="coluna">
      <Cartao titulo={c.arquivo}>
        {#snippet direita()}<Chip tom="verde">{c.pedida.pelaSecretaria ? "impressa" : "em PDF"}</Chip>{/snippet}
        <dl class="fatos">
          <div><dt>Pedida por</dt><dd>{c.pedida.por}</dd></div>
          <div><dt>Quando</dt><dd>{diaEHora(c.pedida.quando)}</dd></div>
          <div><dt>Protocolo</dt><dd>{c.protocolo} · código {c.codigo}</dd></div>
        </dl>
        <div class="botoes">
          <Botao tipo="ouro" icone="doc" largo ocupado={ocupado} onclick={() => void entregar(imprimirCarta, c)}>Imprimir de novo</Botao>
          <Botao tipo="linha" icone="doc" largo onclick={() => void entregar(baixarCarta, c)}>Baixar o PDF</Botao>
        </div>
      </Cartao>
      <Cartao titulo="O que a carta leva"><OQueAcontece itens={oQueLeva(c)} /></Cartao>
    </div>
  </div>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 470px) minmax(0, 1fr); gap: 22px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .fatos { margin: 0; }
  .fatos div { display: grid; grid-template-columns: 105px minmax(0, 1fr); gap: 10px; padding: 7px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .fatos div:first-child { border-top: 0; }
  .fatos dt { color: var(--sv-suave); }
  .fatos dd { margin: 0; font-weight: 700; color: var(--sv-titulo); }
  .botoes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
</style>
