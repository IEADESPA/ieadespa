<!-- A busca de uma pessoa pelo nome (r17Campo com a lupa): a partir de 2 letras, depois de uma pausa curta, a lista aparece embaixo; escolher põe o nome
     na caixa (com a linha de baixo do desenho, "· membro desde 2005"); mexer no texto desfaz a escolha. A pessoa que ainda não pode vem com o cadeado e
     o motivo, sem escolher. Usada no responsável do ponto de culto e no pastor de área (a área nova, trocar o pastor). -->
<script lang="ts">
  import CampoCaixa from "./CampoCaixa.svelte";
  import Icone from "../../comum/Icone.svelte";
  import type { PessoaDaBusca } from "../igrejas";
  interface Props {
    id: string;
    rotulo: string;
    icone?: string;
    nota?: string;
    placeholder?: string;
    /** o nome da lista para o leitor de tela ("Membros da congregação") */
    lista: string;
    /** o que aparece quando ninguém tem o nome */
    vazio: string;
    escolhido: PessoaDaBusca | null;
    buscar: (texto: string, sinal: AbortSignal) => Promise<readonly PessoaDaBusca[]>;
    onescolher: (p: PessoaDaBusca | null) => void;
  }
  let { id, rotulo, icone = "busca", nota, placeholder = "Digite o nome", lista, vazio, escolhido, buscar, onescolher }: Props = $props();

  const rotuloDe = (p: PessoaDaBusca) => (p.sub ? `${p.nome} · ${p.sub}` : p.nome);
  let texto = $state("");
  let achados = $state<readonly PessoaDaBusca[]>([]);
  let buscando = $state(false);
  // a escolha que vem de fora (a ficha que abre com o responsável de antes) aparece na caixa
  $effect(() => {
    if (escolhido && texto !== rotuloDe(escolhido)) texto = rotuloDe(escolhido);
  });
  $effect(() => {
    const t = texto.trim();
    if (escolhido && t === rotuloDe(escolhido)) { achados = []; return; }
    if (t.length < 2) { achados = []; return; }
    const ctl = new AbortController();
    const espera = setTimeout(() => {
      buscando = true;
      void (async () => {
        const r = await buscar(t, ctl.signal);
        if (ctl.signal.aborted) return;
        buscando = false;
        achados = r;
      })();
    }, 250);
    return () => { clearTimeout(espera); ctl.abort(); };
  });
  function digitar(t: string) {
    texto = t;
    if (escolhido && t !== rotuloDe(escolhido)) onescolher(null);
  }
  function escolher(p: PessoaDaBusca) {
    if (p.bloqueio) return;
    texto = rotuloDe(p);
    achados = [];
    onescolher(p);
  }
</script>

<div class="busca">
  <CampoCaixa {rotulo} para={id} {icone} {nota}>
    <input {id} type="text" maxlength="80" autocomplete="off" {placeholder} role="combobox" aria-expanded={achados.length > 0}
      aria-controls={`${id}-lista`} aria-autocomplete="list" value={texto} oninput={(e) => digitar(e.currentTarget.value)} />
  </CampoCaixa>
  {#if achados.length}
    <ul class="achados" id={`${id}-lista`} role="listbox" aria-label={lista}>
      {#each achados as p (p.membroId)}
        <li role="option" aria-selected="false" aria-disabled={p.bloqueio ? "true" : undefined}>
          <button type="button" disabled={!!p.bloqueio} onclick={() => escolher(p)}>
            <span class="nome">{p.nome}{#if p.sub}<small>{` · ${p.sub}`}</small>{/if}</span>
            {#if p.bloqueio}<span class="bloq"><Icone nome="cadeado" tam={13} traco={2} />{p.bloqueio}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {:else if texto.trim().length >= 2 && !escolhido && !buscando}
    <p class="dica">{vazio}</p>
  {/if}
</div>

<style>
  .busca { position: relative; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .achados { list-style: none; margin: 0; padding: 4px; border: 1px solid var(--sv-borda); border-radius: 10px; background: var(--sv-sup); box-shadow: 0 6px 18px rgba(10, 35, 66, .08); }
  .achados button { font: inherit; width: 100%; text-align: left; padding: 8px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--sv-titulo); font-size: 13.5px; cursor: pointer; min-height: 40px;
    display: flex; flex-direction: column; gap: 2px; }
  .achados button:hover:not(:disabled), .achados button:focus-visible { background: #FFF8E1; outline: none; }
  .achados button:disabled { cursor: not-allowed; color: var(--sv-suave); }
  .nome small { font-size: 12px; color: var(--sv-suave); }
  .bloq { display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--sv-suave); }
  .dica { margin: 0; font-size: 12.5px; color: var(--sv-suave); }
</style>
