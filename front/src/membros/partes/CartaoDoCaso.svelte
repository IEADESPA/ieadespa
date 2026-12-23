<!-- O CASO DE ABANDONO ABERTO (r31-abandono, a Geral e a congregação): os fatos, o que falta e, para a Geral, conferir, devolver com o motivo ou arquivar quando
     a pessoa voltou a frequentar. Quem pediu não confere, e ninguém decide o próprio caso. O caso aprovado abre a tela dele (CasoAbandono). -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Fatos from "./Fatos.svelte";
  import OQueAcontece from "./OQueAcontece.svelte";
  import { decidir, fatosDoCaso, aoConferir, etiqueta, pronome, type Caso } from "../abandono";

  interface Props { caso: Caso; decide: boolean; euId: number; celular: boolean; onmudou: () => void }
  let { caso, decide, euId, celular, onmudou }: Props = $props();

  const aberto = $derived(["PRAZO", "GERAL", "CAMARA"].includes(caso.onde));
  const proprio = $derived(caso.membroId === euId);
  const quemPediu = $derived(caso.pedidoPorId === euId);
  const ele = $derived(pronome(caso.sexo));
  const podeConferir = $derived(caso.onde === "GERAL" && !proprio && !quemPediu && caso.semComunhao);
  const chip = $derived(decide && podeConferir ? { texto: "para você conferir", tom: "pendente" as const } : { texto: etiqueta(caso).curto, tom: etiqueta(caso).tom });

  let parte = $state<"" | "devolver" | "arquivar">("");
  let motivo = $state("");
  let ocupado = $state(false);
  let erro = $state("");
  const FEITO = { conferir: "Conferido: o caso vai para a próxima reunião da Câmara de liderança.", devolver: "Devolvido: a congregação vê o motivo.", arquivar: "Pedido arquivado." };
  async function agir(acao: "conferir" | "devolver" | "arquivar"): Promise<void> {
    if (ocupado) return;
    erro = "";
    if (acao === "devolver" && !motivo.trim()) { erro = "Escreva o motivo: a congregação vai ver."; return; }
    ocupado = true;
    const r = await decidir(acao, caso.id, motivo.trim());
    ocupado = false;
    if (!r.ok) { erro = r.mensagem; return; }
    ponte().avisar(FEITO[acao], "sucesso");
    onmudou();
  }
  function abrir(p: "" | "devolver" | "arquivar"): void { parte = p; erro = ""; }
</script>

<Cartao titulo="{caso.nome} · abandono">
  {#snippet direita()}<Chip tom={chip.tom}>{chip.texto}</Chip>{/snippet}
  <Fatos fatos={fatosDoCaso(caso, decide)} {celular} />
  {#if decide && aberto}
    {#if proprio}<Aviso tom="info">Ninguém decide o próprio caso: outra pessoa da Secretaria Geral faz isso.</Aviso>
    {:else}
      {#if !caso.semComunhao}<Aviso tom="alerta"><strong>{caso.nome.split(" ")[0]} já voltou à comunhão:</strong> arquive o pedido.</Aviso>
      {:else if caso.onde === "GERAL" && quemPediu}<Aviso tom="info">Quem pediu não confere: outra pessoa da Secretaria Geral confere este caso.</Aviso>{/if}
      {#if podeConferir}<strong class="ao">Ao conferir</strong><OQueAcontece itens={aoConferir(caso)} {celular} />{/if}
      {#if parte === "devolver"}
        <label class="motivo"><span>Por que devolver? A congregação vê este motivo.</span><textarea rows="3" maxlength="500" bind:value={motivo}></textarea></label>
        <div class="botoes"><Botao tipo="ouro" icone="voltar" largo ocupado={ocupado} onclick={() => void agir("devolver")}>Devolver</Botao><Botao largo desligado={ocupado} onclick={() => abrir("")}>Cancelar</Botao></div>
      {:else if parte === "arquivar"}
        <p class="pergunta">Arquivar o pedido, porque {ele} voltou a frequentar? {ele.charAt(0).toUpperCase() + ele.slice(1)} continua no rol.</p>
        <div class="botoes"><Botao tipo="ouro" icone="check" largo ocupado={ocupado} onclick={() => void agir("arquivar")}>Arquivar o pedido</Botao><Botao largo desligado={ocupado} onclick={() => abrir("")}>Cancelar</Botao></div>
      {:else}
        {#if caso.onde !== "CAMARA"}
          <div class="botoes" class:um={!podeConferir}>
            {#if podeConferir}<Botao tipo="ouro" icone="check" largo ocupado={ocupado} onclick={() => void agir("conferir")}>Conferido: levar à Câmara</Botao>{/if}
            <Botao icone="voltar" largo desligado={ocupado} onclick={() => abrir("devolver")}>Devolver</Botao>
          </div>
        {/if}
        <div class="arquivar"><Botao tipo="texto" desligado={ocupado} onclick={() => abrir("arquivar")}>Voltou a frequentar? Arquivar o pedido</Botao></div>
      {/if}
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    {/if}
  {:else if aberto}
    <Aviso tom="info"><strong>Até a Câmara aprovar, {ele} continua no rol{caso.congregacao ? ` de ${caso.congregacao}` : ""}.</strong> Se {ele} voltar a frequentar antes da reunião, avise a Secretaria Geral: o pedido é arquivado.</Aviso>
  {/if}
</Cartao>

<style>
  .ao { font-size: 13px; color: var(--sv-titulo); }
  .botoes { display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px; }
  .botoes.um { grid-template-columns: 1fr; }
  .motivo { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .motivo textarea { min-height: 76px; padding: 10px 12px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-sup); color: var(--sv-texto); font: inherit; font-size: 16px; font-weight: 400; resize: vertical; }
  .arquivar :global(button) { min-height: 44px; }
  .pergunta { margin: 0; font-size: 13.5px; line-height: 1.4; color: var(--sv-texto); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
