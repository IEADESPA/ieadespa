<!-- O ANTES E O DEPOIS DA NUMERAÇÃO (r35Numeros, aprovada): cada congregação que desce um número; as 6 primeiras, "… e mais N …" e a última. Usam "Fechar ou
     juntar" e "Excluir" (#333, que mostra a lista inteira com `todas`). -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import type { FormJuntar } from "../igrejas";

  interface Props { lista: FormJuntar["numeracao"]; celular: boolean; todas?: boolean }
  let { lista, celular, todas = false }: Props = $props();
  const curta = $derived(todas || lista.length <= 7 ? { primeiras: lista, ultima: null } : { primeiras: lista.slice(0, 6), ultima: lista.at(-1) ?? null });
</script>

{#snippet linha(x: FormJuntar["numeracao"][number])}
  <span class="num">{x.de}</span><span class="seta" aria-hidden="true"><Icone nome="seta" tam={16} traco={2} /></span><span class="num novo">{x.para}</span><strong>{x.nome}</strong>
{/snippet}

<ul class="num-lista" class:celular>
  {#each curta.primeiras as x (x.id)}<li>{@render linha(x)}</li>{/each}
  {#if curta.ultima}
    <li class="mais-n">… e mais {lista.length - 7} …</li>
    <li class="sem-borda">{@render linha(curta.ultima)}</li>
  {/if}
</ul>
{#if lista.length === 0}<p class="vazio">Nenhuma congregação vem depois desta: a numeração não muda.</p>{/if}

<style>
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .num-lista { list-style: none; margin: 0; padding: 0; }
  .num-lista li { display: flex; align-items: center; gap: 10px; min-height: 40px; }
  .num-lista li + li:not(.sem-borda) { border-top: 1px solid var(--sv-linha); }
  .num-lista.celular li { min-height: 38px; }
  /* r35Numeros (o r35Num do desenho): o número de antes em verde e o novo em ouro, 46 × 28 */
  .num { min-width: 46px; height: 28px; padding: 0 6px; border-radius: 8px; box-sizing: border-box; background: #DCFCE7; color: #15803D; font-size: 12.5px; font-weight: 800;
    display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .num.novo { background: #FFF4D1; color: #8A5A00; }
  .seta { color: var(--sv-suave); display: flex; }
  .num-lista strong { flex: 1; min-width: 0; font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .num-lista li.mais-n { font-size: 12px; color: var(--sv-suave); min-height: 0; padding: 4px 0; }
</style>
