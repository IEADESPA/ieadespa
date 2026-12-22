<!-- A foto de um comprovante, dentro da tela (r39-dinheiro): tocar abre grande, noutra aba. O PDF não se mostra aqui: só o botão de abrir. O endereço é
     assinado e curto: pede-se quando a foto aparece. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { lerFoto } from "../comprovantesDeptos";
  let { id, nome, nota = "" }: { id: number; nome: string; nota?: string } = $props();
  let url = $state(""), pdf = $state(false), erro = $state("");
  $effect(() => {
    const meu = id;
    url = ""; erro = "";
    void lerFoto(meu).then((r) => {
      if (meu !== id) return;
      if (!r.ok) { erro = r.mensagem || "Não deu para abrir a foto agora."; return; }
      pdf = r.dados.tipo === "application/pdf"; url = r.dados.url;
    });
  });
</script>

<figure>
  {#if erro}<p>{erro}</p>
  {:else if !url}<p>Abrindo a foto…</p>
  {:else}
    <a href={url} target="_blank" rel="noopener" aria-label="Abrir grande: {nome}">
      {#if pdf}<Icone nome="doc" tam={26} traco={1.8} /><span>Abrir o PDF: {nome}</span>
      {:else}<img src={url} alt="O comprovante {nome}" onerror={() => (erro = "A foto não abriu. Confira a internet e abra o comprovante de novo.")} />{/if}
    </a>
  {/if}
  {#if nota}<figcaption>{nota}</figcaption>{/if}
</figure>

<style>
  figure { margin: 0; min-height: 150px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-linha); padding: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
  a { display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--sv-link); font-size: 13px; font-weight: 700; border-radius: 8px; max-width: 100%; overflow-wrap: anywhere; }
  img { display: block; max-width: 100%; max-height: 260px; object-fit: contain; border-radius: 8px; box-shadow: 0 2px 8px rgba(10, 35, 66, .18); }
  p, figcaption { font-size: 12.5px; color: var(--sv-suave); text-align: center; }
</style>
