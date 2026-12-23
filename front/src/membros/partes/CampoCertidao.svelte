<!-- A certidão de óbito, opcional: a caixa que escolhe a foto ou o PDF. Quem usa recebe o arquivo já lido. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { lerCertidao, type Certidao } from "../falecimento";

  interface Props { certidao: Certidao | null; ocupado?: boolean; onescolher: (c: Certidao | null) => void }
  let { certidao, ocupado = false, onescolher }: Props = $props();
  let erro = $state("");

  async function escolher(ev: Event): Promise<void> {
    const alvo = ev.currentTarget as HTMLInputElement;
    const f = alvo.files?.[0];
    alvo.value = "";
    if (!f) return;
    const r = await lerCertidao(f);
    erro = typeof r === "string" ? r : "";
    if (typeof r !== "string") onescolher(r);
  }
</script>

<div class="certidao">
  <span class="rotulo">Certidão de óbito <span class="nota">· não é obrigatória</span></span>
  <label class="caixa" class:tem={!!certidao} aria-busy={ocupado}><Icone nome="clipe" tam={16} traco={2} /><span>{ocupado ? "Enviando…" : certidao ? certidao.nome : "Anexar, só se a família entregar"}</span>
    <input class="sv-escondido" type="file" accept="image/jpeg,image/png,application/pdf" aria-label="Certidão de óbito" disabled={ocupado} onchange={(e) => void escolher(e)} /></label>
  {#if erro}<small class="erro" role="alert">{erro}</small>{/if}
  {#if certidao}<button type="button" onclick={() => onescolher(null)}>Tirar o anexo</button>{/if}
</div>

<style>
  .certidao { display: flex; flex-direction: column; gap: 6px; }
  .rotulo { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .nota { font-weight: 400; font-size: 12.5px; color: var(--sv-suave); }
  .caixa { position: relative; display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 14px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); color: var(--sv-suave); font-size: 14px; cursor: pointer; }
  .caixa span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .caixa.tem { color: var(--sv-titulo); }
  .caixa:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  button { align-self: flex-start; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); cursor: pointer; }
  .erro { font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
</style>
