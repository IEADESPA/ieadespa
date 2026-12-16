<!-- O aviso amarelo da planilha com dízimos por Pix esperando (r24-lancamento, a Geral; o r20AvisoDig): "Há 2 dízimos digitais para ligar. A
     planilha fica aberta; só não se salva antes de ligar." e o "Ligar agora", que abre os Dízimos por Pix. No lugar da faixa do bloco.
     - A Geral lê também "Vila Nova não ligou e trouxe o bloco." (o desenho); a congregação, sem essa frase (para conferir: o r24 não mostra a
       congregação com Pix esperando).
     - No celular, o texto curto e o "Ligar" (o r20AvisoDig do celular; o r24 do celular não mostra a trava: para conferir). -->
<script lang="ts">
  import Icone from "../../../comum/Icone.svelte";
  import { haParaLigar } from "../../dizimoDigital";

  interface Props { n: number; celular: boolean; congregacao: string | null; geral: boolean; onligar: () => void }
  let { n, celular, congregacao, geral, onligar }: Props = $props();
</script>

<div class="aviso-dig" class:cel={celular} role="status">
  <Icone nome="alerta" tam={20} traco={2.2} />
  <p><strong>{haParaLigar(n)}</strong>
    {celular ? "Só não se lança antes de ligar." : `A planilha fica aberta; só não se salva antes de ligar.${geral && congregacao ? ` ${congregacao} não ligou e trouxe o bloco.` : ""}`}</p>
  <button type="button" class="ouro" onclick={onligar}><Icone nome="check" tam={16} traco={2.4} />{celular ? "Ligar" : "Ligar agora"}</button>
</div>

<style>
  .aviso-dig { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; background: #FFF4D1; border: 1.5px solid #F2C94C; }
  .aviso-dig.cel { padding: 9px 12px; }
  .aviso-dig > :global(svg) { color: #8A5A00; flex: none; }
  .aviso-dig p { flex: 1; min-width: 0; font-size: 13px; color: var(--sv-texto); line-height: 1.4; }
  .aviso-dig strong { color: var(--sv-titulo); }
  :global(html[data-tema="escuro"]) .aviso-dig { background: #3A2E0B; border-color: #8A6A14; }
  :global(html[data-tema="escuro"]) .aviso-dig > :global(svg) { color: #FCD34D; }
  .ouro { height: 38px; padding: 0 14px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font: inherit; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    gap: 7px; white-space: nowrap; flex: none; cursor: pointer; }
  .cel .ouro { height: 36px; }
</style>
