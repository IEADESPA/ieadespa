<!-- "Vendo: Vila Nova ▾" (r37FichaCab): a congregação aberta e a troca por outra do alcance (a lista mostra o número de abertura). O select de verdade
     fica por cima, transparente: o teclado, o leitor de tela e a lista do sistema continuam. `compacto`: a versão do celular, embaixo do nome (#163),
     que ocupa o que sobra da fileira. Usado pela ficha da congregação e pelos cultos e pontos. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";

  interface Opcao { readonly id: number; readonly nome: string; readonly numero: number | null }
  interface Props { nome: string; valor: number | null; opcoes: readonly Opcao[]; onescolher: (id: number) => void; compacto?: boolean }
  let { nome, valor, opcoes, onescolher, compacto = false }: Props = $props();
</script>

<label class="vendo" class:compacto>
  <Icone nome="igreja" tam={16} traco={2} /><span class="suave">Vendo:</span><strong>{nome}</strong><Icone nome="setaBaixo" tam={14} traco={2} />
  <select aria-label="Ver outra congregação" value={valor} onchange={(e) => onescolher(Number(e.currentTarget.value))}>
    {#each opcoes as o (o.id)}<option value={o.id}>{o.numero ? `${o.numero} · ` : ""}{o.nome}</option>{/each}
  </select>
</label>

<style>
  .vendo { position: relative; display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda);
    font-size: 13.5px; color: var(--sv-titulo); white-space: nowrap; background: var(--sv-sup); cursor: pointer; }
  .vendo :global(svg) { color: var(--sv-icone, var(--sv-suave)); }
  .suave { color: var(--sv-suave); }
  strong { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 16px; }
  .vendo:focus-within { outline: 3px solid #FFB800; outline-offset: 2px; }
  .compacto { height: 36px; font-size: 13px; flex: 1 1 auto; min-width: 0; }
  .compacto strong { max-width: none; flex: 1; min-width: 0; white-space: nowrap; }
</style>
