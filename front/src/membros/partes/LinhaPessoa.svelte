<!-- Uma pessoa na lista de um cartão (r28Pes do desenho): o círculo do departamento, o nome, a linha de baixo e o que vem à direita. A linha inteira é o botão;
     a escolhida fica em dourado, com o traço à esquerda. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import { corDoDepartamento } from "../../comum/arrolamento";

  interface Props { nome: string; sub: string; departamento: string | null; escolhida?: boolean; onclick?: (() => void) | undefined; direita?: Snippet }
  let { nome, sub, departamento, escolhida = false, onclick, direita }: Props = $props();
</script>

{#snippet miolo()}
  <Avatar {nome} tam={30} cor={corDoDepartamento(departamento)} />
  <span class="txt"><strong>{nome}</strong><small>{sub}</small></span>
  {#if direita}{@render direita()}{/if}
{/snippet}

{#if onclick}<button type="button" class="linha" class:escolhida aria-pressed={escolhida} {onclick}>{@render miolo()}</button>
{:else}<div class="linha">{@render miolo()}</div>{/if}

<style>
  .linha { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 5px 8px; border: 0; border-left: 3px solid transparent; background: none; font: inherit; text-align: left; color: inherit; }
  button.linha { cursor: pointer; }
  button.linha:hover { background: var(--sv-fundo); }
  button.linha.escolhida { background: var(--sv-ouro-tinta); border-left-color: var(--sv-ouro); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
</style>
