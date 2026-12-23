<!-- A carta no celular (r31-carta): o nome do arquivo com "Baixar" e "Compartilhar", e o papel do notebook encolhido para caber na largura (a carta inteira à
     vista). Usada por quem saiu ("Minhas cartas") e pela secretaria (a carta da saída). -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import PapelDaCarta from "./PapelDaCarta.svelte";
  import { baixarCarta, compartilharCarta, type Carta, type Porta } from "./saida";

  interface Props { carta: Carta; porta?: Porta }
  let { carta, porta = "membro" }: Props = $props();
  const LARGURA_PAPEL = 420;
  let largura = $state(0);
  async function baixar(): Promise<void> {
    const falha = await baixarCarta(carta.saidaId, carta.arquivo, porta);
    if (falha) ponte().avisar(falha, "erro");
  }
  async function compartilhar(): Promise<void> {
    const falha = await compartilharCarta(carta.saidaId, carta.arquivo, carta.nome, porta);
    if (falha) ponte().avisar(falha, "erro");
  }
</script>

<div class="arquivo">
  <strong>{carta.arquivo}</strong>
  <button type="button" onclick={baixar}>Baixar</button>
  <span aria-hidden="true">·</span>
  <button type="button" onclick={compartilhar}>Compartilhar</button>
</div>
<div class="papel" bind:clientWidth={largura}><div class="encolhido" style:zoom={largura ? largura / LARGURA_PAPEL : 1}><PapelDaCarta {carta} /></div></div>

<style>
  .arquivo { display: flex; align-items: center; gap: 8px; }
  .arquivo strong { flex: 1; min-width: 0; font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo span { color: var(--sv-suave); }
  button { flex: none; min-height: 44px; background: none; border: 0; padding: 8px 0; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; white-space: nowrap; }
  .papel { box-shadow: 0 2px 10px rgba(0, 0, 0, .18); border-radius: 6px; overflow: hidden; }
  .encolhido { width: 420px; }
</style>
