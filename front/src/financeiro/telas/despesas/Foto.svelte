<!-- A nota, o boleto ou o comprovante (o r38Foto do desenho): sem arquivo, "Tirar a foto" (a câmera do celular) e "Escolher o arquivo"; com ele, o
     nome, o tamanho e "Trocar". A foto (JPEG, PNG ou WebP) ou o PDF, até 5 MB, como o servidor confere. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { lerArquivo, type Comprovante } from "../../caixa";

  interface Props {
    rotulo: string;
    /** a nota depois do rótulo ("a foto; pode mandar depois"); vazia, nenhuma */
    nota?: string;
    arquivo: Comprovante | null;
    onarquivo: (a: Comprovante | null) => void;
    onerro: (m: string) => void;
    aviso?: Snippet;
  }
  let { rotulo, nota = "", arquivo, onarquivo, onerro, aviso }: Props = $props();
  let lendo = $state(false);
  let tamanho = $state(0);

  const ACEITA = "image/jpeg,image/png,image/webp,application/pdf";
  const tamanhoTexto = (b: number): string => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

  async function escolher(ev: Event): Promise<void> {
    const input = ev.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    lendo = true;
    const r = await lerArquivo(f);
    lendo = false;
    if (typeof r === "string") { onerro(r); return; }
    tamanho = f.size;
    onerro("");
    onarquivo(r);
  }
</script>

<div class="campo">
  <span class="rot">{rotulo}{#if nota}<span class="nt">&nbsp;· {nota}</span>{/if}</span>
  {#if arquivo}
    <div class="arq">
      <span class="doc"><Icone nome={arquivo.tipo === "application/pdf" ? "doc" : "camera"} tam={18} traco={2} /></span>
      <span class="t"><strong>{arquivo.nome}</strong><span>{arquivo.tipo === "application/pdf" ? "o PDF" : "a foto"} · {tamanhoTexto(tamanho)}</span></span>
      <button type="button" class="link" onclick={() => onarquivo(null)}>Trocar</button>
    </div>
  {:else}
    <div class="bts-foto">
      <label class="bt-foto"><Icone nome="camera" tam={16} traco={2} />{lendo ? "lendo…" : "Tirar a foto"}
        <input type="file" accept="image/*" capture="environment" class="escondido" aria-label="{rotulo}: tirar a foto" onchange={(e) => void escolher(e)} /></label>
      <label class="bt-foto"><Icone nome="doc" tam={16} traco={2} />Escolher o arquivo
        <input type="file" accept={ACEITA} class="escondido" aria-label="{rotulo}: escolher o arquivo" onchange={(e) => void escolher(e)} /></label>
    </div>
    {#if aviso}{@render aviso()}{/if}
  {/if}
</div>
