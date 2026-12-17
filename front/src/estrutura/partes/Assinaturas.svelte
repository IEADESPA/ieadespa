<!-- As quatro assinaturas do termo (r34Assin): quem tomou posse, quem deu a posse, o Presidente e o Secretário Geral; a feita com o ✓ verde e o quando,
     a que falta com o círculo tracejado em ouro. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import type { AssinaturaTermo } from "../tipos";

  interface Props { lista: readonly AssinaturaTermo[]; celular?: boolean; faltaTexto?: (a: AssinaturaTermo) => string }
  let { lista, celular = false, faltaTexto }: Props = $props();
  const linha = (a: AssinaturaTermo) => (a.feita ? [a.quando, a.como].filter(Boolean).join(", ") : (faltaTexto?.(a) ?? "ainda não assinou"));
</script>

<ul class="ass" class:celular>
  {#each lista as a (a.papel)}
    <li>
      {#if a.feita}<span class="ok" aria-hidden="true"><Icone nome="check" tam={13} traco={3} /></span>{:else}<span class="falta" aria-hidden="true"></span>{/if}
      <div class="txt">
        <span class="quem"><strong>{a.papel}</strong>{a.nome ? ` · ${a.nome}` : ""}</span>
        <span class="sub">{linha(a)}</span>
      </div>
    </li>
  {/each}
</ul>

<style>
  .ass { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
  .celular li { padding: 5px 0; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .ok, .falta { width: 22px; height: 22px; border-radius: 11px; flex: none; box-sizing: border-box; display: flex; align-items: center; justify-content: center; }
  .celular .ok, .celular .falta { width: 20px; height: 20px; }
  .ok { background: var(--sv-ok); color: #FFFFFF; }
  .falta { border: 2px dashed #E0A800; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .quem { font-size: 13px; color: var(--sv-titulo); }
  .celular .quem { font-size: 12.5px; }
  .sub { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
