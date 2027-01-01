<!-- A lista de relatórios (r38Lista): o ícone da situação, o nome (o departamento ou a congregação), a linha de baixo e a etiqueta. -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { emReais } from "../../financeiro/lancamentos";
  import { quando } from "../relatorio";
  import type { ItemDoPainel } from "../tipos";
  import Situacao from "./Situacao.svelte";
  let { itens, nome, onabrir }: { itens: readonly ItemDoPainel[]; nome: "departamento" | "congregacao"; onabrir: (i: ItemDoPainel) => void } = $props();
  const sub = (i: ItemDoPainel) => !i.comecou ? (i.lider ? `${i.lider} · ainda não começou` : "sem líder local") : i.enviadoEm ? `enviado em ${quando(i.enviadoEm).slice(0, 5)} · ${emReais(i.total)}` : i.lider ?? "sem líder local";
</script>

<ul>
  {#each itens as i (`${i.departamento}/${i.congregacao}`)}
    <li><button type="button" onclick={() => onabrir(i)}>
      <span class="ic" class:falta={!i.comecou || i.naoBate}><Icone nome={i.naoBate ? "alerta" : i.situacao === "ACEITO" ? "check" : "doc"} tam={17} traco={2} /></span>
      <span class="tx"><strong>{nome === "departamento" ? i.sigla : i.congregacaoNome}</strong><small>{sub(i)}</small></span>
      <Situacao {i} /><span class="seta"><Icone nome="seta" tam={16} traco={2} /></span>
    </button></li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0 14px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  li + li { border-top: 1px solid var(--sv-linha); }
  button { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 0; border: 0; background: transparent; text-align: left; cursor: pointer; }
  .ic { width: 32px; height: 32px; border-radius: 8px; flex: none; display: flex; align-items: center; justify-content: center; background: var(--sv-ok-fundo); color: var(--sv-ok); }
  .falta { background: var(--sv-atr-fundo); color: var(--sv-atr); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  small { font-size: 12.5px; color: var(--sv-suave); }
  .seta { color: var(--sv-suave); display: flex; }
</style>
