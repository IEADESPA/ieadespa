<!-- A frase que fica no termo (r35Frase): a pessoa marca que aceita assinar pelo sistema, com a senha. Sem marcar, o botão de assinar não aparece
     (a tela decide). O texto vem do servidor (a mesma frase que entra no texto assinado e no resumo). -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";

  interface Props { texto: string; marcada: boolean; celular?: boolean; onmudar: (v: boolean) => void }
  let { texto, marcada, celular = false, onmudar }: Props = $props();
</script>

<label class="frase" class:celular class:marcada>
  <input type="checkbox" checked={marcada} onchange={(e) => onmudar(e.currentTarget.checked)} />
  <span class="caixa" aria-hidden="true">{#if marcada}<Icone nome="check" tam={14} traco={3} />{/if}</span>
  <span class="txt">{texto}</span>
</label>

<style>
  .frase { position: relative; display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; border: 2px solid #FFB800; background: #FFF8E1;
    font-size: 13px; line-height: 1.45; color: #3B2F0B; cursor: pointer; }
  .celular { padding: 8px 10px; font-size: 12.5px; }
  input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
  .caixa { width: 20px; height: 20px; border-radius: 6px; flex: none; box-sizing: border-box; display: flex; align-items: center; justify-content: center;
    border: 1.5px solid #B8A46A; background: #FFFFFF; color: #FFFFFF; margin-top: 1px; }
  .marcada .caixa { background: var(--sv-ok); border-color: var(--sv-ok); }
  .frase:has(input:focus-visible) { outline: 3px solid #0A2342; outline-offset: 2px; }
</style>
