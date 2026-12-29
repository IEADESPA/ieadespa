<!-- Uma linha com a caixinha de marcar no lugar do ícone (r36Marca dentro do r28Pes): a caixinha azul-escura com o ✓ quando marcada (a virada, r33Caixa:
     verde, tom="verde"), o título
     ("40 · Novo Horizonte") e a linha de baixo ("hoje na Área 9"). A linha inteira marca e desmarca; a que não pode vem apagada. `fim`: o que fica à direita, fora da marca (a virada: o
     "Pôr o novo ›"). No celular, o título e a linha de baixo quebram em vez de cortar com "…" (#204, como na Linha): "Pb. Caio Pereira dos Santos não continua ·
     sai em 31/12" não cabe numa linha a 360 px. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../comum/Icone.svelte";
  import { tela } from "../../comum/tela.svelte";

  interface Props {
    titulo: string; sub?: string; marcada: boolean; desligada?: boolean; alt?: number; tom?: "azul" | "verde"; onmudar: (marcada: boolean) => void; fim?: Snippet;
  }
  let { titulo, sub = "", marcada, desligada = false, alt = 42, tom = "azul", onmudar, fim }: Props = $props();
</script>

<li class="linha" class:desligada style:min-height="{alt}px">
  <label>
    <input type="checkbox" checked={marcada} disabled={desligada} onchange={(e) => onmudar(e.currentTarget.checked)} />
    <span class="marca" class:on={marcada} class:verde={tom === "verde"} aria-hidden="true">{#if marcada}<Icone nome="check" tam={13} traco={3} />{/if}</span>
    <span class="txt" class:quebra={tela.celular}><strong>{titulo}</strong>{#if sub}<small>{sub}</small>{/if}</span>
  </label>
  {#if fim}{@render fim()}{/if}
</li>

<style>
  .linha { list-style: none; display: flex; align-items: center; }
  .linha + :global(.linha) { border-top: 1px solid var(--sv-linha); }
  label { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 4px 0; cursor: pointer; align-self: stretch; }
  .desligada label { cursor: not-allowed; opacity: .55; }
  input { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none; }
  .marca { width: 20px; height: 20px; border-radius: 6px; flex: none; box-sizing: border-box; display: flex; align-items: center; justify-content: center;
    border: 1.5px solid var(--sv-campo-borda); color: #FFFFFF; }
  .marca.on { background: #0A2342; border-color: #0A2342; }
  .marca.on.verde { background: #15803D; border-color: #15803D; }
  input:focus-visible + .marca { outline: 3px solid #FFB800; outline-offset: 2px; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quebra strong, .quebra small { white-space: normal; overflow-wrap: anywhere; }
</style>
