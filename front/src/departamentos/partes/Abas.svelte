<!-- As abas da tela (r37Pils): uma fileira de pílulas brancas, a de agora em azul-escuro; se não couber, rola para o lado. -->
<script lang="ts" generics="K extends string | number">
  let { itens, ativa, onescolher, rotulo, principal = false }: { itens: readonly { readonly chave: K; readonly rotulo: string; readonly nota?: string }[]; ativa: K; onescolher: (k: K) => void; rotulo: string; /** as partes de um formulário: no celular, tomam o lugar das pílulas da casca (app/style.css) */ principal?: boolean } = $props();
  let fileira: HTMLElement | undefined = $state();
  // a marcada fica sempre à vista
  $effect(() => { void ativa; fileira?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); });
</script>

<nav class="abas" class:principal aria-label={rotulo} bind:this={fileira}>
  {#each itens as i (i.chave)}
    <button type="button" aria-current={i.chave === ativa ? "page" : undefined} onclick={() => onescolher(i.chave)}>{i.rotulo}{#if i.nota}<span class="sv-escondido"> ({i.nota})</span>{/if}</button>
  {/each}
</nav>

<style>
  .abas { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; padding: 2px; margin: -2px; }
  .abas::-webkit-scrollbar { display: none; }
  button {
    flex: 1 0 auto; height: 34px; padding: 0 12px; border-radius: 17px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 700;
    white-space: nowrap; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background-color .15s ease, transform .12s ease;
  }
  button:active { transform: scale(.97); }
  button[aria-current] { background: var(--sv-escolha); border-color: var(--sv-escolha); color: var(--sv-escolha-texto); }
  @media (min-width: 641px) { button { flex: 0 0 auto; padding: 0 14px; } }
</style>
