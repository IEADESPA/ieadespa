<!-- A ESCOLHA DO BAIRRO NA LISTA (r33EscolhaBairro, aprovada na rodada 33): a caixa de busca com a borda dourada, as opções (o nome e, à direita,
     "bairro" ou "zona rural"; a escolhida com o fundo dourado e o ✓) e, no fim, "O bairro não está na lista: pedir à Geral". Usada na ficha do membro (o
     endereço) e na Geral ("É o mesmo que…", "Passar ›"). A busca não liga para acento nem maiúscula ("vila" acha "Vila Sansão"). -->
<script lang="ts">
  import Icone from "./Icone.svelte";

  interface Bairro { readonly bairroId: number; readonly nome: string; readonly rural?: boolean }
  interface Props {
    bairros: readonly Bairro[];
    valor: number | null;
    onescolher: (b: Bairro) => void;
    /** o texto da busca (a tela guarda: é o nome que vai no pedido à Geral) */
    busca: string;
    onbuscar: (t: string) => void;
    rotulo?: string;
    nota?: string;
    /** sem `onpedir`, a última linha não aparece */
    onpedir?: (nome: string) => void;
    /** o texto da última linha (r37: "Não achei o bairro: pedir à Geral") */
    textoPedir?: string;
    celular?: boolean;
    maximo?: number;
    id?: string;
  }
  let { bairros, valor, onescolher, busca, onbuscar, rotulo = "Bairro", nota = "escolha na lista de Parauapebas", onpedir, textoPedir = "O bairro não está na lista: pedir à Geral", celular = false, maximo = 5, id }: Props = $props();
  const reserva = `b-${Math.random().toString(36).slice(2, 9)}`;
  const uid = $derived(id ?? reserva);

  const limpo = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const opcoes = $derived.by(() => {
    const t = limpo(busca);
    const achados = t ? bairros.filter((b) => limpo(b.nome).includes(t)) : bairros;
    // o escolhido vem primeiro quando a busca o acha (ou quando não há busca)
    const escolhido = achados.find((b) => b.bairroId === valor);
    const resto = achados.filter((b) => b.bairroId !== valor);
    return (escolhido ? [escolhido, ...resto] : resto).slice(0, maximo);
  });
</script>

<div class="escolha" class:celular>
  <label class="rot" for={uid}>{rotulo}{#if nota}<span> · {nota}</span>{/if}</label>
  <div class="caixa">
    <div class="busca"><Icone nome="busca" tam={15} traco={2} />
      <input id={uid} type="search" value={busca} oninput={(e) => onbuscar(e.currentTarget.value)} placeholder="Procurar bairro ou vila" autocomplete="off" maxlength={150} />
    </div>
    <ul role="listbox" aria-label={rotulo}>
      {#each opcoes as b (b.bairroId)}
        <li role="option" aria-selected={b.bairroId === valor}>
          <button type="button" class="op" class:sel={b.bairroId === valor} onclick={() => onescolher(b)}>
            <span class="nome">{b.nome}</span><small>{b.rural ? "zona rural" : "bairro"}</small>
            {#if b.bairroId === valor}<Icone nome="check" tam={15} traco={2.6} />{/if}
          </button>
        </li>
      {/each}
      {#if !opcoes.length}<li class="nada">Nenhum bairro da lista com “{busca.trim()}”.</li>{/if}
    </ul>
    {#if onpedir}
      <button type="button" class="pedir" disabled={busca.trim().length < 2} onclick={() => onpedir?.(busca.trim())}>
        <Icone nome="mais" tam={14} traco={2.4} />{textoPedir}
      </button>
    {/if}
  </div>
</div>

<style>
  .escolha { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .rot span { font-weight: 400; color: var(--sv-suave); }
  .caixa { border: 2px solid #FFB800; border-radius: 10px; background: var(--sv-campo, var(--sv-sup)); overflow: hidden; }
  .busca { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 11px; color: var(--sv-suave); }
  .busca input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; height: 100%; }
  ul { list-style: none; margin: 0; padding: 0; }
  .op { font: inherit; width: 100%; display: flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 11px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; cursor: pointer; text-align: left; color: #8A5A00; }
  .celular .op { min-height: 36px; }
  .op.sel { background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; }
  .nome { flex: 1; min-width: 0; font-size: 13.5px; font-weight: 500; color: var(--sv-titulo); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sel .nome { font-weight: 700; }
  small { font-size: 11.5px; color: var(--sv-suave); flex: none; }
  .op:focus-visible, .pedir:focus-visible { outline: 3px solid #FFB800; outline-offset: -3px; }
  @media (hover: hover) { .op:hover { background: var(--sv-linha); } .op.sel:hover { background: #FFF1C2; } }
  .nada { padding: 9px 11px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-suave); }
  .pedir { font: inherit; width: 100%; display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 11px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent;
    font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; text-align: left; }
  .pedir:disabled { opacity: .55; cursor: default; }
</style>
