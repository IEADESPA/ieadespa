<!-- As abas da tela (r37Pils): uma fileira de pílulas brancas, a de agora em azul-escuro; se não couber, rola para o lado. Com `cabem`
     (r39-painel, "sguma"), ficam essas e o "mais", que abre todas; a de agora está sempre entre elas. -->
<script lang="ts" generics="K extends string | number">
  let { itens, ativa, onescolher, rotulo, principal = false, cabem = 0 }: { itens: readonly { readonly chave: K; readonly rotulo: string; readonly nota?: string }[]; ativa: K; onescolher: (k: K) => void; rotulo: string; /** as partes de um formulário: no celular, tomam o lugar das pílulas da casca (app/style.css) */ principal?: boolean; cabem?: number } = $props();
  let todas = $state(false);
  const guarda = $derived(cabem > 0 && !todas && itens.length > cabem + 1);
  const aVista = $derived.by(() => {
    if (!guarda) return itens;
    const primeiras = itens.slice(0, cabem), agora = itens.find((i) => i.chave === ativa);
    return !agora || primeiras.includes(agora) ? primeiras : [...primeiras.slice(0, -1), agora];
  });
  let fileira: HTMLElement | undefined = $state();
  // a marcada fica sempre à vista
  $effect(() => { void ativa; fileira?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); });
</script>

<nav class="abas" class:principal class:quebra={cabem > 0 && todas} aria-label={rotulo} bind:this={fileira}>
  {#each aVista as i (i.chave)}
    <button type="button" aria-current={i.chave === ativa ? "page" : undefined} onclick={() => { todas = false; onescolher(i.chave); }}>{i.rotulo}{#if i.nota}<span class="sv-escondido"> ({i.nota})</span>{/if}</button>
  {/each}
  {#if guarda}<button type="button" aria-expanded="false" onclick={() => (todas = true)}>mais<span class="sv-escondido"> (mostrar todos)</span></button>{/if}
</nav>

<style>
  .abas { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; padding: 2px; margin: -2px; }
  .abas::-webkit-scrollbar { display: none; }
  .quebra { flex-wrap: wrap; }
  .quebra button { flex: 1 0 20%; }
  button {
    flex: 1 0 auto; height: 34px; padding: 0 12px; border-radius: 17px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 700;
    white-space: nowrap; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background-color .15s ease, transform .12s ease;
  }
  button:active { transform: scale(.97); }
  button[aria-current] { background: var(--sv-escolha); border-color: var(--sv-escolha); color: var(--sv-escolha-texto); }
  @media (min-width: 641px) { button { flex: 0 0 auto; padding: 0 14px; } }
</style>
